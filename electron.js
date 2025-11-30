
// electron.js - Versão Final Estável (Icecast Only + PDF Fix + AutoUpdate)
import { app, BrowserWindow, dialog, Menu, ipcMain, session, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import https from 'https';
import fs from 'fs';
import fsPromises from 'fs/promises'; 
import { spawn } from 'child_process';
import net from 'net'; 

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'aif', 'aiff'];
const PROXY_PORT = 9990; 

// --- CONFIGURAÇÃO DO AUTO-UPDATER ---
autoUpdater.autoDownload = false; // Vamos controlar manualmente para não saturar a rede
autoUpdater.logger = console;

// --- DETECÇÃO INTELIGENTE DO FFMPEG ---
function getFfmpegBinary() {
    const possiblePaths = [
        'C:\\ffmpeg\\bin\\ffmpeg.exe',
        path.join(__dirname, 'ffmpeg.exe'),
        path.join(__dirname, 'bin', 'ffmpeg.exe'),
        path.join(process.resourcesPath, 'ffmpeg.exe'),
        'ffmpeg'
    ];

    for (const p of possiblePaths) {
        if (p === 'ffmpeg') return p; 
        try {
            if (fs.existsSync(p)) {
                console.log(`[MOTOR NATIVO] FFmpeg encontrado em: ${p}`);
                return p;
            }
        } catch (e) {}
    }
    return 'ffmpeg';
}

const FFMPEG_PATH = getFfmpegBinary();

// --- MOTOR DE STREAMING UNIVERSAL (HÍBRIDO - PLAYBACK) ---
function startAudioProxy() {
    const server = http.createServer((req, res) => {
        const urlParams = new URL(req.url, `http://localhost:${PROXY_PORT}`);
        const targetUrl = urlParams.searchParams.get('url');

        if (!targetUrl) {
            res.writeHead(400, { 'Content-Type': 'text/plain' });
            res.end('Falta a URL de destino');
            return;
        }

        res.writeHead(200, {
            'Content-Type': 'audio/mpeg',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': '*',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive'
        });

        const ffmpeg = spawn(FFMPEG_PATH, [
            '-re',
            '-i', targetUrl,
            '-vn',
            '-ar', '44100',
            '-ac', '2',
            '-b:a', '128k',
            '-f', 'mp3',
            'pipe:1'
        ]);

        let ffmpegWorks = false;

        ffmpeg.stdout.on('data', (data) => {
            ffmpegWorks = true;
            res.write(data);
        });

        ffmpeg.on('error', (err) => {
            console.error(`[PROXY] FFmpeg falhou (${err.message}). Ativando Fallback...`);
            if (!ffmpegWorks) {
                fallbackToNodeProxy(targetUrl, res);
            }
        });

        ffmpeg.on('close', (code) => {
            if (!ffmpegWorks) {
                fallbackToNodeProxy(targetUrl, res);
            } else {
                res.end();
            }
        });

        req.on('close', () => {
            try { ffmpeg.kill(); } catch(e) {}
        });
    });

    server.listen(PROXY_PORT, '127.0.0.1', () => {
        console.log(`✅ [MOTOR NATIVO] Servidor de Áudio rodando na porta ${PROXY_PORT}`);
    });
    
    server.on('error', (e) => console.error('[MOTOR NATIVO] Erro no servidor:', e));
}

function fallbackToNodeProxy(originalUrl, clientRes, attempts = 0) {
    if (attempts > 5) return;
    const lib = originalUrl.startsWith('https') ? https : http;
    const request = lib.get(originalUrl, (upstreamRes) => {
        if (upstreamRes.statusCode >= 300 && upstreamRes.statusCode < 400 && upstreamRes.headers.location) {
            fallbackToNodeProxy(upstreamRes.headers.location, clientRes, attempts + 1);
            return;
        }
        upstreamRes.pipe(clientRes);
    });
    request.on('error', (e) => {});
}

// --- MÓDULO DE TRANSMISSÃO ICECAST ROBUSTO ---
let streamSocket = null;
let isStreaming = false;
let isHandshakeComplete = false;
let currentEncoder = null; 
let currentSessionId = 0;

// Configuração de Controle de Fluxo
const MAX_BUFFER_SIZE = 16384; // 16KB - Limite de segurança

ipcMain.on('start-streaming', (event, encoder) => {
    currentSessionId++;
    const mySessionId = currentSessionId;

    stopStreamingInternally();

    console.log(`[STREAM] Iniciando Sessão #${mySessionId} (Icecast Mode)`);

    setTimeout(() => {
        if (currentSessionId !== mySessionId) return;
        startStreamingSession(event, encoder, mySessionId);
    }, 200);
});

function startStreamingSession(event, encoder, sessionId) {
    if (sessionId !== currentSessionId) return;

    isStreaming = true;
    isHandshakeComplete = false;
    currentEncoder = encoder;

    // Sanitização rigorosa
    let rawHost = encoder.address.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (rawHost.includes(':')) rawHost = rawHost.split(':')[0];
    
    const port = parseInt(encoder.port, 10);
    
    event.sender.send('streaming-status', { status: 'connecting', message: `Conectando a ${rawHost}...` });
    console.log(`[STREAM #${sessionId}] Conectando a ${rawHost}:${port}`);

    streamSocket = new net.Socket();
    streamSocket.setTimeout(15000); 

    const socket = streamSocket;

    socket.on('error', (err) => {
        if (sessionId !== currentSessionId) return;
        console.error(`[STREAM #${sessionId}] Erro:`, err.message);
        
        let msg = `Erro de Conexão: ${err.message}`;
        if (err.code === 'ECONNREFUSED') msg = 'Conexão Recusada (Servidor Offline?)';
        if (err.code === 'ENOTFOUND') msg = 'Endereço não encontrado';
        
        event.sender.send('streaming-status', { status: 'error', message: msg });
        stopStreamingInternally();
    });

    socket.on('timeout', () => {
        if (sessionId !== currentSessionId) return;
        socket.destroy();
        event.sender.send('streaming-status', { status: 'error', message: 'Timeout do Servidor' });
        stopStreamingInternally();
    });

    socket.on('close', () => {
        if (sessionId !== currentSessionId) return;
        if (isStreaming) {
            console.log(`[STREAM #${sessionId}] Conexão fechada.`);
            event.sender.send('streaming-status', { status: 'inactive', message: 'Desconectado' });
            stopStreamingInternally();
        }
    });

    // CONEXÃO TCP
    try {
        socket.connect(port, rawHost, () => {
            if (sessionId !== currentSessionId) {
                socket.destroy();
                return;
            }

            console.log(`[STREAM #${sessionId}] TCP Conectado! Enviando Headers Icecast...`);
            
            socket.setNoDelay(true); 
            socket.setKeepAlive(true, 5000);

            const auth = Buffer.from(`source:${encoder.password}`).toString('base64');
            const mount = encoder.mountOrSid || '/live';
            const finalMount = mount.startsWith('/') ? mount : '/' + mount;
            
            // Headers Icecast Padrão
            const headers = [
                `SOURCE ${finalMount} HTTP/1.0`,
                `Host: ${rawHost}`,
                `Authorization: Basic ${auth}`,
                `User-Agent: WinampMPEG/5.55`,
                `Content-Type: audio/mpeg`,
                `ice-name: ${encoder.stationName || 'Roadic Radio'}`,
                `ice-public: 1`,
                `ice-url: ${encoder.stationUrl || 'http://roadic.com'}`,
                `ice-genre: ${encoder.stationGenre || 'Various'}`,
                `ice-bitrate: ${encoder.bitrate}`,
                '',
                '' 
            ].join('\r\n');

            socket.write(headers);
            
            setTimeout(() => {
                if (sessionId === currentSessionId && isStreaming && !socket.destroyed && !isHandshakeComplete) {
                    console.log(`[STREAM #${sessionId}] Estável. Liberando áudio.`);
                    isHandshakeComplete = true;
                    event.sender.send('streaming-status', { status: 'active', message: 'No Ar (Icecast)' });
                }
            }, 1000);
        });
        
        socket.on('data', (data) => {
            const resp = data.toString();
            if (resp.includes('200 OK')) {
                isHandshakeComplete = true;
                event.sender.send('streaming-status', { status: 'active', message: 'No Ar' });
            } else if (resp.includes('401') || resp.includes('403')) {
                event.sender.send('streaming-status', { status: 'error', message: 'Senha/Mount Inválido' });
                stopStreamingInternally();
            }
        });

    } catch (e) {
        console.error(`[STREAM #${sessionId}] Exceção:`, e);
        stopStreamingInternally();
    }
}

ipcMain.on('stop-streaming', () => {
    currentSessionId++; 
    stopStreamingInternally();
});

function stopStreamingInternally() {
    isStreaming = false;
    isHandshakeComplete = false;
    if (streamSocket) {
        try {
            streamSocket.removeAllListeners();
            streamSocket.end();
            streamSocket.destroy();
        } catch(e) {}
        streamSocket = null;
    }
}

// --- FLUXO DE DADOS COM BACKPRESSURE (ANTI-CHIPMUNK) ---
ipcMain.on('stream-data', (event, data) => {
    if (!isStreaming || !isHandshakeComplete || !streamSocket || streamSocket.destroyed) {
        return; 
    }

    if (streamSocket.writableLength > MAX_BUFFER_SIZE) {
        return; // Drop packet to prevent bufferbloat/acceleration
    }

    try {
        streamSocket.write(Buffer.from(data), (err) => {
            if (err) {
                console.error('[STREAM] Erro de escrita:', err.message);
                stopStreamingInternally();
                event.sender.send('streaming-status', { status: 'error', message: 'Erro de Rede' });
            }
        });
    } catch (e) {
    }
});

// 4. Atualizar Metadados
ipcMain.on('update-metadata', (event, title) => {
    if (!currentEncoder || !isStreaming || !isHandshakeComplete) return;

    const { address, port, password, mountOrSid } = currentEncoder;
    let rawHost = address.replace(/^https?:\/\//, '').replace(/\/$/, '').split(':')[0].trim();
    const cleanPort = parseInt(port, 10);
    
    const encodedTitle = encodeURIComponent(title.replace(/[^\w\s\-\.]/gi, ''));
    
    const pathStr = `/admin/metadata?mode=updinfo&song=${encodedTitle}&mount=${mountOrSid}`;
    const auth = 'Basic ' + Buffer.from(`source:${password}`).toString('base64');

    const req = http.request({
        hostname: rawHost,
        port: cleanPort, 
        path: pathStr,
        method: 'GET',
        headers: { 
            'Authorization': auth, 
            'User-Agent': 'WinampMPEG/5.55' 
        }
    }, (res) => { res.resume(); });
    
    req.on('error', () => {});
    req.end();
});

// --- JANELA PRINCIPAL ---
let mainWindow = null;
let isQuitting = false; 

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1200,
        minHeight: 720,
        webPreferences: {
            nodeIntegration: false, 
            contextIsolation: true, 
            preload: path.join(__dirname, 'preload.js'),
            webSecurity: false, 
            allowRunningInsecureContent: true
        },
        icon: path.join(__dirname, 'build/icon.ico'),
    });

    Menu.setApplicationMenu(null);

    if (app.isPackaged) {
        mainWindow.loadFile(path.join(__dirname, 'dist/index.html'));
    } else {
        mainWindow.loadURL('http://localhost:5173');
    }

    mainWindow.on('close', (e) => {
        if (isQuitting) return;
        e.preventDefault();
        const choice = dialog.showMessageBoxSync(mainWindow, {
            type: 'question',
            buttons: ['Sair e Manter Playlist', 'Sair e Limpar Playlist', 'Cancelar'],
            defaultId: 0,
            title: 'Encerrar ROADIC Automation',
            message: 'Deseja manter a playlist atual?',
            cancelId: 2,
        });
        if (choice === 0) { 
            isQuitting = true;
            app.quit();
        } else if (choice === 1) { 
            ipcMain.once('playlist-cleared-for-exit', () => {
                isQuitting = true;
                app.quit();
            });
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('clear-playlist-on-exit');
            }
        }
    });
    
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        callback(true);
    });

    // CHECK FOR UPDATES ON STARTUP (ONLY IN PRODUCTION)
    if (app.isPackaged) {
        setTimeout(() => {
            autoUpdater.checkForUpdatesAndNotify();
        }, 3000);
    }
}

// --- AUTO UPDATER EVENTS ---
// Envia eventos para o Renderer para mostrar UI
autoUpdater.on('checking-for-update', () => {
    mainWindow?.webContents.send('update-message', { type: 'checking', text: 'Verificando atualizações...' });
});

autoUpdater.on('update-available', (info) => {
    mainWindow?.webContents.send('update-message', { type: 'available', text: 'Nova versão disponível.', info });
});

autoUpdater.on('update-not-available', () => {
    mainWindow?.webContents.send('update-message', { type: 'not-available', text: 'Você está na última versão.' });
});

autoUpdater.on('error', (err) => {
    mainWindow?.webContents.send('update-message', { type: 'error', text: 'Erro na atualização: ' + err });
});

autoUpdater.on('download-progress', (progressObj) => {
    mainWindow?.webContents.send('update-message', { type: 'progress', progress: progressObj });
});

autoUpdater.on('update-downloaded', () => {
    mainWindow?.webContents.send('update-message', { type: 'downloaded', text: 'Atualização baixada. Reinicie para instalar.' });
});

// IPC para comandar a atualização
ipcMain.handle('check-for-updates', () => {
    if (!app.isPackaged) return { status: 'dev', message: 'Modo de desenvolvimento' };
    autoUpdater.checkForUpdates();
    return { status: 'checking' };
});

ipcMain.handle('download-update', () => {
    autoUpdater.downloadUpdate();
});

ipcMain.handle('quit-and-install', () => {
    isQuitting = true; // Bypass close check
    autoUpdater.quitAndInstall();
});


// Handlers de Arquivos
ipcMain.handle('get-audio-proxy-port', () => PROXY_PORT);
ipcMain.handle('reload-app', () => mainWindow?.reload());

ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
    return (result.canceled || result.filePaths.length === 0) ? null : result.filePaths[0];
});

async function readDirectory(dirPath) {
    try {
        const dirents = await fsPromises.readdir(dirPath, { withFileTypes: true });
        const files = await Promise.all(dirents.map(async (dirent) => {
            const res = path.resolve(dirPath, dirent.name);
            const normRes = res.replace(/\\/g, '/');
            const isAudio = AUDIO_EXTENSIONS.includes(path.extname(dirent.name).substring(1).toLowerCase());
            if (dirent.isDirectory()) return { name: dirent.name, type: 'folder', path: normRes, children: await readDirectory(res) };
            else if (dirent.isFile() && isAudio) return { name: dirent.name, type: 'file', path: normRes };
            return null;
        }));
        return files.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    } catch (error) {
        return []; 
    }
}

ipcMain.handle('read-library-paths', async (event, { categorizedPaths, folderSubcategoryMap }) => {
    const libraryTree = {};
    for (const [category, paths] of Object.entries(categorizedPaths)) {
        const rootNodes = await Promise.all(paths.map(async (p) => {
            try {
                const stats = await fsPromises.stat(p);
                if (stats.isDirectory()) {
                    return { name: path.basename(p), type: 'folder', path: p.replace(/\\/g, '/'), children: await readDirectory(p) };
                }
                return null;
            } catch (error) {
                return { name: path.basename(p), type: 'folder', path: p.replace(/\\/g, '/'), children: [], isOffline: true };
            }
        }));
        if (category === 'Músicas') {
            const subcategoryGroups = {};
            rootNodes.filter(Boolean).forEach(node => {
                const subcategory = folderSubcategoryMap[node.name] || 'Sem Categoria';
                if (!subcategoryGroups[subcategory]) subcategoryGroups[subcategory] = [];
                subcategoryGroups[subcategory].push(node);
            });
            libraryTree[category] = subcategoryGroups;
        } else {
            libraryTree[category] = rootNodes.filter(Boolean);
        }
    }
    return libraryTree;
});

ipcMain.handle('save-playlist-file', async (event, { content, suggestedName }) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Salvar Playlist', defaultPath: suggestedName, filters: [{ name: 'Roadic Playlist', extensions: ['rpl'] }]
    });
    if (canceled || !filePath) return { success: false, canceled: true };
    try {
        await fsPromises.writeFile(filePath, content, 'utf-8');
        return { success: true, filePath };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

ipcMain.handle('save-recording', async (event, { data, suggestedName }) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Salvar Gravação', defaultPath: suggestedName, filters: [{ name: 'WAV Audio', extensions: ['wav'] }]
    });
    if (canceled || !filePath) return { success: false, canceled: true };
    try {
        await fsPromises.writeFile(filePath, Buffer.from(data)); 
        return { success: true, filePath };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

// --- ABERTURA DE DOCUMENTAÇÃO (CORREÇÃO DEFINITIVA v3) ---
ipcMain.handle('open-documentation', async () => {
    const possiblePaths = [
        // 1. Produção: Na raiz de resources (onde package.json mandou colocar)
        path.join(process.resourcesPath, 'manual.pdf'),
        
        // 2. Desenvolvimento: Na pasta public do diretório atual
        path.join(process.cwd(), 'public', 'manual.pdf'),

        // 3. Fallback: Tenta resolver direto
        path.resolve('public', 'manual.pdf')
    ];
    
    console.log('[Docs] Tentando abrir manual. Caminhos:', possiblePaths);

    for (const pdfPath of possiblePaths) {
        if (fs.existsSync(pdfPath)) {
            try {
                console.log(`[Docs] Encontrado em: ${pdfPath}`);
                // CORREÇÃO: Usando shell importado no topo, sem require()
                const errorMsg = await shell.openPath(pdfPath);
                
                if (errorMsg) {
                     console.error(`[Docs] Erro ao abrir: ${errorMsg}`);
                     return { success: false, error: errorMsg };
                }
                return { success: true };
            } catch (e) {
                console.error(`[Docs] Exceção: ${e.message}`);
                return { success: false, error: e.message };
            }
        }
    }
    
    console.error('[Docs] Arquivo manual.pdf não encontrado em nenhum local.');
    return { success: false, error: "Arquivo manual.pdf não encontrado." };
});

app.commandLine.appendSwitch('ignore-certificate-errors');
app.commandLine.appendSwitch('allow-insecure-localhost');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        callback({ responseHeaders: { ...details.responseHeaders, 'Access-Control-Allow-Origin': ['*'] } });
    });
    startAudioProxy();
    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});