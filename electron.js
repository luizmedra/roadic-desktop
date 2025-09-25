// electron.js - Versão Final com Logs Limpos e Keep-Alive Inteligente
import { app, BrowserWindow, dialog, Menu, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow = null;
let tcpSocket = null;
let streamReady = false;
let bufferQueue = [];
let currentConfig = null;
let isManualStop = false;
let keepAliveTimeout = null;
let bytesStreamedTotal = 0;
let lastLogTime = 0;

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
    if (keepAliveTimeout) {
        clearTimeout(keepAliveTimeout);
        keepAliveTimeout = null;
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
    }

    if (tcpSocket) {
        const s = tcpSocket;
        tcpSocket = null; // Evita chamadas recursivas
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

// Keep-alive inteligente: envia silêncio apenas se não houver dados por um tempo.
function scheduleKeepAlive() {
    if (keepAliveTimeout) clearTimeout(keepAliveTimeout);

    keepAliveTimeout = setTimeout(() => {
        if (tcpSocket && tcpSocket.writable && streamReady && !isManualStop) {
            try {
                tcpSocket.write(MP3_SILENCE_FRAME);
                bytesStreamedTotal += MP3_SILENCE_FRAME.length;
                
                // Reagenda o próximo keep-alive
                scheduleKeepAlive();
            } catch (e) {
                console.error('[Electron] Erro no envio do keep-alive:', e.message);
            }
        }
    }, 200); // Envia silêncio após 200ms sem dados reais.
}


function startStreaming(config) {
    console.log(`[Electron] Iniciando conexão para: ${config.address}:${config.port}${config.mountOrSid}`);
    
    isManualStop = false;
    currentConfig = { ...config };

    if (tcpSocket) {
        console.log('[Electron] Havia um socket antigo, limpando antes de conectar.');
        stopStreaming(false);
    }
    
    resetStreamingState();

    const sock = new net.Socket();
    tcpSocket = sock;

    sock.setTimeout(15000);
    sock.setNoDelay(true);

    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('streaming-status', {
            status: 'connecting',
            message: 'Conectando...'
        });
    }

    sock.connect(config.port, config.address, () => {
        if (sock !== tcpSocket || isManualStop) return;
        sock.setTimeout(0); // Desativa timeout após conexão
        console.log('[Electron] Conexão TCP estabelecida, enviando headers.');

        let auth;
        let sourceCommand;
        
        // Adapta o header para o tipo de servidor
        if (config.serverType === 'shoutcast1') {
            auth = `${config.password}\r\n`;
            sourceCommand = `Content-Type: audio/mpeg\r\n` +
                          `icy-name:${config.stationName || 'ROADIC Radio'}\r\n` +
                          `icy-genre:${config.stationGenre || 'Various'}\r\n` +
                          `icy-pub:1\r\n` +
                          `icy-br:${config.bitrate || 128}\r\n\r\n`;
            sock.write(auth);
            sock.write(sourceCommand);
        } else { // Icecast 2 and Shoutcast 2
            auth = Buffer.from(`source:${config.password}`).toString('base64');
            sourceCommand = [
                `SOURCE ${config.mountOrSid || '/'} HTTP/1.0`,
                `Authorization: Basic ${auth}`,
                'Content-Type: audio/mpeg',
                'User-Agent: ROADIC-Stream/1.0',
                `ice-name: ${config.stationName || 'ROADIC Radio'}`,
                `ice-genre: ${config.stationGenre || 'Various'}`,
                `ice-br: ${config.bitrate || 128}`,
                'ice-public: 1',
                '', ''
            ].join('\r\n');
            sock.write(sourceCommand);
        }
    });

    let handshakeComplete = false;
    let responseBuffer = '';

    sock.on('data', (buf) => {
        if (sock !== tcpSocket || isManualStop) return;
        
        responseBuffer += buf.toString();

        if (!handshakeComplete) {
            // Verifica se a resposta HTTP completa foi recebida
            if (responseBuffer.includes('\r\n\r\n') || responseBuffer.includes('OK\r\n') || responseBuffer.includes('OK2\r\n')) {
                if (/200 OK/i.test(responseBuffer) || /OK2/i.test(responseBuffer) || /OK/i.test(responseBuffer)) {
                    console.log('[Electron] ✅ Handshake bem-sucedido com o servidor.');
                    handshakeComplete = true;
                    streamReady = true;

                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('streaming-status', {
                            status: 'active',
                            message: '🔴 AO VIVO - Transmitindo'
                        });
                    }

                    if (bufferQueue.length > 0) {
                        console.log(`[Electron] Enviando ${bufferQueue.length} chunks de áudio do buffer inicial.`);
                        for (const chunk of bufferQueue) {
                            if (tcpSocket && tcpSocket.writable) tcpSocket.write(chunk);
                        }
                        bufferQueue = [];
                    }
                    
                    // Inicia o ciclo do keep-alive
                    scheduleKeepAlive();

                } else {
                    console.error('[Electron] ❌ Falha no handshake:', responseBuffer);
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('streaming-status', {
                            status: 'error',
                            message: 'Acesso negado ou erro do servidor'
                        });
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
        
        if (isManualStop) return;
        
        if (sock === tcpSocket) {
            tcpSocket = null;
            resetStreamingState();

            // Só tenta reconectar se o handshake foi completado
            if (handshakeComplete && currentConfig) {
                console.log('[Electron] Conexão perdida após handshake. Tentando reconectar em 5 segundos...');
                setTimeout(() => {
                    if (!isManualStop && currentConfig) {
                        startStreaming(currentConfig);
                    }
                }, 5000);
            } else if (mainWindow && !mainWindow.isDestroyed()) {
                 mainWindow.webContents.send('streaming-status', { 
                    status: 'error', 
                    message: 'Falha ao conectar' 
                });
            }
        }
    });
}

// IPC Handlers
ipcMain.on('start-streaming', (_event, config) => {
    startStreaming(config);
});

ipcMain.on('stop-streaming', () => {
    stopStreaming(true);
});

ipcMain.on('stream-data', (_event, data) => {
    if (isManualStop || !tcpSocket) return;

    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);

    if (!streamReady) {
        if (bufferQueue.length < 100) bufferQueue.push(buffer);
        return;
    }

    try {
        if (tcpSocket.writable) {
            tcpSocket.write(buffer);
            bytesStreamedTotal += buffer.length;
            
            // Log de estatísticas a cada 30 segundos
            const now = Date.now();
            if (now - lastLogTime > 30000) {
                const mbStreamed = (bytesStreamedTotal / 1024 / 1024).toFixed(2);
                console.log(`[Electron] Streaming ativo - ${mbStreamed}MB enviados`);
                lastLogTime = now;
            }

            // Reseta o timer do keep-alive, pois recebemos dados reais
            scheduleKeepAlive();
        }
    } catch (e) {
        console.error('[Electron] Erro ao enviar dados de áudio:', e.message);
    }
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
