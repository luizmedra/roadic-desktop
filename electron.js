// electron.js - Versão Final com Logs Limpos, Reconexão Robusta e Acesso Nativo a Arquivos
import { app, BrowserWindow, dialog, Menu, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';
import http from 'http';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUDIO_EXTENSIONS = [ 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'aif', 'aiff' ];

let mainWindow = null;
let tcpSocket = null;
let streamReady = false;
let bufferQueue = [];
let currentConfig = null;
let isManualStop = false;
let keepAliveTimeout = null;
let reconnectTimeout = null;
let bytesStreamedTotal = 0;
let lastLogTime = 0;
let reconnectAttempts = 0;
let currentMetadata = '';

// Frame MP3 de silêncio válido para manter a conexão viva se não houver áudio.
const MP3_SILENCE_FRAME = Buffer.from([
    0xFF, 0xFB, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
]);

function resetStreamingState() {
    streamReady = false;
    bufferQueue = [];
    bytesStreamedTotal = 0;
    lastLogTime = 0;
    currentMetadata = '';
    if (keepAliveTimeout) {
        clearTimeout(keepAliveTimeout);
        keepAliveTimeout = null;
    }
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1200,
        minHeight: 720,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: false,
            preload: path.join(__dirname, 'preload.js'),
        },
        icon: path.join(__dirname, 'build/icon.ico'),
    });

    if (app.isPackaged) {
        mainWindow.loadFile(path.join(__dirname, 'dist/index.html'));
    } else {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    }

    Menu.setApplicationMenu(null);

    mainWindow.on('close', (e) => {
        const choice = dialog.showMessageBoxSync(mainWindow, {
            type: 'question',
            buttons: ['Sim', 'Não'],
            defaultId: 1,
            title: 'Confirmar Saída',
            message: 'Você tem certeza que deseja fechar o ROADIC Automation?',
            cancelId: 1,
        });
        if (choice === 1) e.preventDefault();
    });
}

function stopStreaming(userTriggered = false) {
    console.log(`[Electron] Parando streaming (Manual: ${userTriggered})`);
    isManualStop = userTriggered;

    if (userTriggered) {
        currentConfig = null;
        reconnectAttempts = 0;
    }

    if (tcpSocket) {
        const s = tcpSocket;
        tcpSocket = null;
        try {
            s.removeAllListeners();
            s.end(() => s.destroy());
        } catch (e) {
            console.log('[Electron] Erro (menor) ao fechar socket:', e.message);
        }
    }

    resetStreamingState();

    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('streaming-status', {
            status: 'inactive',
            message: userTriggered ? 'Streaming parado' : 'Conexão perdida'
        });
    }
}

function scheduleKeepAlive() {
    if (keepAliveTimeout) clearTimeout(keepAliveTimeout);

    keepAliveTimeout = setTimeout(() => {
        if (tcpSocket && tcpSocket.writable && streamReady && !isManualStop) {
            try {
                tcpSocket.write(MP3_SILENCE_FRAME);
                bytesStreamedTotal += MP3_SILENCE_FRAME.length;
                scheduleKeepAlive();
            } catch (e) {
                console.error('[Electron] Erro no envio do keep-alive:', e.message);
            }
        }
    }, 200);
}

function startStreaming(config) {
    console.log(`[Electron] Iniciando conexão para: ${config.address}:${config.port}${config.mountOrSid}`);
    
    isManualStop = false;
    currentConfig = { ...config };
    if (reconnectAttempts === 0) { // Only clear buffer on first attempt
        resetStreamingState();
    }

    if (tcpSocket) {
        stopStreaming(false);
    }
    
    const sock = new net.Socket();
    tcpSocket = sock;

    sock.setTimeout(15000);
    sock.setNoDelay(true);

    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('streaming-status', {
            status: 'connecting',
            message: reconnectAttempts > 0 ? `Reconectando (${reconnectAttempts})...` : 'Conectando...'
        });
    }

    sock.connect(config.port, config.address, () => {
        if (sock !== tcpSocket || isManualStop) return;
        sock.setTimeout(0);
        console.log('[Electron] Conexão TCP estabelecida, enviando headers.');
        reconnectAttempts = 0; // Reset on successful connect

        let auth;
        let sourceCommand;
        
        if (config.serverType === 'shoutcast1') {
            auth = `${config.password}\r\n`;
            sourceCommand = `Content-Type: audio/mpeg\r\nicy-name:${config.stationName||'ROADIC Radio'}\r\nicy-genre:${config.stationGenre||'Various'}\r\nicy-pub:1\r\nicy-br:${config.bitrate||128}\r\n\r\n`;
            sock.write(auth);
            sock.write(sourceCommand);
        } else { // Icecast 2 and Shoutcast 2
            auth = Buffer.from(`source:${config.password}`).toString('base64');
            sourceCommand = [`SOURCE ${config.mountOrSid||'/'} HTTP/1.0`,`Authorization: Basic ${auth}`,'Content-Type: audio/mpeg','User-Agent: ROADIC-Stream/1.0',`ice-name: ${config.stationName||'ROADIC Radio'}`,`ice-genre: ${config.stationGenre||'Various'}`,`ice-br: ${config.bitrate||128}`,'ice-public: 1','',''].join('\r\n');
            sock.write(sourceCommand);
        }
    });

    let handshakeComplete = false;
    let responseBuffer = '';

    sock.on('data', (buf) => {
        if (sock !== tcpSocket || isManualStop) return;
        responseBuffer += buf.toString();

        if (!handshakeComplete) {
            if (responseBuffer.includes('\r\n\r\n') || responseBuffer.includes('OK\r\n') || responseBuffer.includes('OK2\r\n')) {
                if (/200 OK/i.test(responseBuffer) || /OK2/i.test(responseBuffer) || /OK/i.test(responseBuffer)) {
                    console.log('[Electron] ✅ Handshake bem-sucedido com o servidor.');
                    handshakeComplete = true;
                    streamReady = true;

                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('streaming-status', { status: 'active', message: '🔴 AO VIVO - Transmitindo' });
                    }

                    if (bufferQueue.length > 0) {
                        console.log(`[Electron] Enviando ${bufferQueue.length} chunks de áudio do buffer inicial.`);
                        bufferQueue.forEach(chunk => tcpSocket && tcpSocket.writable && tcpSocket.write(chunk));
                        bufferQueue = [];
                    }
                    scheduleKeepAlive();
                } else {
                    console.error('[Electron] ❌ Falha no handshake:', responseBuffer);
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('streaming-status', { status: 'error', message: 'Acesso negado ou erro do servidor' });
                    }
                    stopStreaming(true);
                }
            }
        }
    });

    sock.on('timeout', () => {
        if (sock !== tcpSocket || isManualStop) return;
        console.error('[Electron] ⏰ Timeout na conexão.');
        sock.destroy(new Error('Connection timed out'));
    });

    sock.on('error', (err) => {
        if (sock !== tcpSocket || isManualStop) return;
        console.error('[Electron] ❌ Erro de Socket:', err.message);
    });

    sock.on('close', () => {
        console.log(`[Electron] 🔌 Conexão fechada.`);
        if (isManualStop || !currentConfig) return;
        if (sock === tcpSocket) {
            tcpSocket = null;
            resetStreamingState();
            reconnectAttempts++;
            const delay = Math.min(30000, 5000 * reconnectAttempts); // 5s, 10s, 15s... max 30s
            console.log(`[Electron] Conexão perdida. Tentando reconectar em ${delay / 1000} segundos... (Tentativa ${reconnectAttempts})`);
            reconnectTimeout = setTimeout(() => {
                if (!isManualStop && currentConfig) {
                    startStreaming(currentConfig);
                }
            }, delay);
        }
    });
}

// IPC Handlers
ipcMain.on('start-streaming', (_event, config) => {
    reconnectAttempts = 0;
    startStreaming(config);
});

ipcMain.on('stop-streaming', () => {
    stopStreaming(true);
});

ipcMain.on('stream-data', (_event, data) => {
    if (isManualStop || !tcpSocket) return;
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (!streamReady) {
        if (bufferQueue.length < 200) bufferQueue.push(buffer);
        return;
    }
    try {
        if (tcpSocket.writable) {
            tcpSocket.write(buffer);
            bytesStreamedTotal += buffer.length;
            const now = Date.now();
            if (now - lastLogTime > 30000) {
                console.log(`[Electron] Streaming ativo - ${(bytesStreamedTotal / 1024 / 1024).toFixed(2)}MB enviados`);
                lastLogTime = now;
            }
            scheduleKeepAlive();
        }
    } catch (e) {
        console.error('[Electron] Erro ao enviar dados de áudio:', e.message);
    }
});

ipcMain.on('update-metadata', (_event, songTitle) => {
    if (!currentConfig || isManualStop || songTitle === currentMetadata) {
        return;
    }

    console.log(`[Electron] Atualizando metadados para: ${songTitle}`);
    currentMetadata = songTitle;
    const encodedTitle = encodeURIComponent(songTitle);

    let path;
    const options = {
        hostname: currentConfig.address,
        port: currentConfig.port,
        method: 'GET',
        timeout: 5000,
    };

    if (currentConfig.serverType === 'shoutcast1') {
        path = `/admin.cgi?pass=${currentConfig.password}&mode=updinfo&song=${encodedTitle}`;
    } else if (currentConfig.serverType === 'shoutcast2') {
        path = `/admin.cgi?sid=${currentConfig.mountOrSid}&pass=${currentConfig.password}&mode=updinfo&song=${encodedTitle}`;
    } else if (currentConfig.serverType === 'icecast2') {
        path = `/admin/metadata?mount=${currentConfig.mountOrSid}&mode=updinfo&song=${encodedTitle}`;
        options.headers = {
            'Authorization': 'Basic ' + Buffer.from(`source:${currentConfig.password}`).toString('base64'),
        };
    } else {
        console.warn('[Electron] Tipo de servidor desconhecido para atualização de metadados.');
        return;
    }

    options.path = path;

    const req = http.request(options, (res) => {
        if (res.statusCode === 200) {
            console.log('[Electron] Metadados atualizados com sucesso no servidor.');
        } else {
            console.warn(`[Electron] Falha ao atualizar metadados. Servidor respondeu com status: ${res.statusCode}`);
        }
    });

    req.on('error', (e) => {
        console.error(`[Electron] Erro na requisição de atualização de metadados: ${e.message}`);
    });

    req.on('timeout', () => {
        req.destroy();
        console.error('[Electron] Timeout na requisição de atualização de metadados.');
    });

    req.end();
});

// --- NOVO: IPC para acesso ao sistema de arquivos ---
ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    if (result.canceled || result.filePaths.length === 0) {
        return null;
    }
    return result.filePaths[0];
});

async function readDirectory(dirPath) {
    try {
        const dirents = await fs.readdir(dirPath, { withFileTypes: true });
        const files = await Promise.all(dirents.map(async (dirent) => {
            const res = path.resolve(dirPath, dirent.name);
            const normRes = res.replace(/\\/g, '/');
            const isAudio = AUDIO_EXTENSIONS.includes(path.extname(dirent.name).substring(1).toLowerCase());
            
            if (dirent.isDirectory()) {
                return { name: dirent.name, type: 'folder', path: normRes, children: await readDirectory(res) };
            } else if (dirent.isFile() && isAudio) {
                return { name: dirent.name, type: 'file', path: normRes };
            }
            return null;
        }));
        return files.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' }));
    } catch (error) {
        console.error(`Erro ao ler o diretório ${dirPath}:`, error);
        return []; // Retorna array vazio em caso de erro de permissão, etc.
    }
}

ipcMain.handle('read-library-paths', async (event, categorizedPaths) => {
    const libraryTree = {};
    for (const [category, paths] of Object.entries(categorizedPaths)) {
        const rootNodes = await Promise.all(paths.map(async (p) => {
            try {
                const stats = await fs.stat(p);
                if (stats.isDirectory()) {
                    return {
                        name: path.basename(p),
                        type: 'folder',
                        path: p.replace(/\\/g, '/'),
                        children: await readDirectory(p)
                    };
                }
                return null;
            } catch (error) {
                console.warn(`[Electron] Não foi possível acessar a pasta: ${p}. Marcando como offline.`);
                return {
                    name: path.basename(p),
                    type: 'folder',
                    path: p.replace(/\\/g, '/'),
                    children: [],
                    isOffline: true
                };
            }
        }));
        libraryTree[category] = rootNodes.filter(Boolean);
    }
    return libraryTree;
});

// App lifecycle
if (!app.isPackaged) {
    app.commandLine.appendSwitch('allow-insecure-localhost');
    app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors');
}

app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    stopStreaming(true);
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    console.log('[Electron] Aplicação encerrando...');
    stopStreaming(true);
});