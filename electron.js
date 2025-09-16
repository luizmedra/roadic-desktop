import { app, BrowserWindow, dialog, Menu } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import net from 'net';

// ES Module equivalents of __filename and __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function startProxyServer() {
  const wss = new WebSocketServer({ port: 8080 });
  
  wss.on('listening', () => {
    console.log('[Proxy] Servidor WebSocket rodando na porta 8080');
  });

  wss.on('error', (err) => {
    console.error('[Proxy] Erro no WebSocket Server:', err);
    dialog.showErrorBox(
      'Erro Crítico no Proxy de Transmissão',
      `Não foi possível iniciar o servidor interno na porta 8080. Verifique se a porta não está em uso por outro programa e reinicie o ROADIC.\n\nDetalhes: ${err.message}`
    );
  });

  wss.on('connection', ws => {
    console.log('[Proxy] Cliente (Frontend) conectado.');
    let icecastSocket = null;

    const closeConnections = () => {
        if (icecastSocket) {
            icecastSocket.destroy();
            icecastSocket = null;
        }
    };

    ws.on('message', message => {
        const messageAsString = message.toString();
        
        try {
            const { type, data } = JSON.parse(messageAsString);

            if (type === 'start') {
                console.log(`[Proxy] Recebido comando 'start'. Conectando a ${data.address}:${data.port}...`);
                icecastSocket = new net.Socket();

                icecastSocket.connect(data.port, data.address, () => {
                    console.log('[Proxy] Conectado ao servidor de streaming. Enviando cabeçalhos...');
                    
                    const headers = [
                        `SOURCE ${data.mountOrSid} ICE/1.0`,
                        `Authorization: Basic ${Buffer.from(`source:${data.password}`).toString('base64')}`,
                        'User-Agent: butt/0.1.20',
                        `ice-name: ${data.stationName}`,
                        `ice-genre: ${data.stationGenre}`,
                        `ice-url: ${data.stationUrl}`,
                        'Content-Type: audio/mpeg',
                        `ice-pub: 1`,
                        `ice-br: ${data.bitrate}`,
                        `ice-samplerate: ${data.sampleRate}`,
                        '\r\n'
                    ];
                    icecastSocket.write(headers.join('\r\n'));
                });

                icecastSocket.on('data', (responseData) => {
                    const response = responseData.toString();
                    console.log(`[Proxy] Resposta do Servidor: ${response.trim()}`);
                    
                    if (response.includes('HTTP/1.0 200 OK')) {
                        console.log('[Proxy] Handshake bem-sucedido. Sinalizando para o frontend iniciar o envio de áudio.');
                        ws.send(JSON.stringify({ type: 'connected' }));
                    } else {
                        console.error('[Proxy] Servidor retornou uma resposta inesperada ou de erro.');
                        const errorMessage = response.trim().split('\n')[0] || 'Falha na autenticação';
                        ws.send(JSON.stringify({ type: 'error', message: errorMessage }));
                        closeConnections();
                    }
                });

                icecastSocket.on('close', () => {
                    console.log('[Proxy] Conexão com o servidor de streaming fechada.');
                    ws.close();
                });

                icecastSocket.on('error', (err) => {
                    console.error('[Proxy] Erro no socket do servidor:', err.message);
                    ws.send(JSON.stringify({ type: 'error', message: err.code || 'Erro de conexão' }));
                    closeConnections();
                });

            } else if (type === 'stop') {
                console.log('[Proxy] Recebido comando "stop". Fechando conexão.');
                closeConnections();
            }

        } catch (e) {
            // Se não for um comando JSON, são os dados de áudio
            if (icecastSocket && icecastSocket.writable) {
                icecastSocket.write(message);
            }
        }
    });

    ws.on('close', () => {
        console.log('[Proxy] Cliente (Frontend) desconectado.');
        closeConnections();
    });
  });
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 720,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    icon: path.join(__dirname, 'build/icon.ico')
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
    
    if (choice === 1) {
      e.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  startProxyServer();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
