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
  console.log('[Proxy Interno] Servidor WebSocket rodando na porta 8080');

  wss.on('connection', ws => {
    console.log('[Proxy Interno] Cliente (Frontend) conectado.');
    let icecastSocket = null;

    ws.on('message', message => {
        const messageAsString = message.toString();

        if (!icecastSocket) {
            try {
                const { type, data } = JSON.parse(messageAsString);
                if (type === 'headers') {
                    console.log(`[Proxy Interno] Conectando ao Icecast em ${data.address}:${data.port}...`);
                    icecastSocket = new net.Socket();

                    icecastSocket.connect(data.port, data.address, () => {
                        console.log('[Proxy Interno] Conectado ao Icecast. Enviando cabeçalhos SOURCE.');
                        const headers = [
                            `SOURCE ${data.mountOrSid} ICE/1.0`,
                            `Authorization: Basic ${Buffer.from(`source:${data.password}`).toString('base64')}`,
                            // --- LINHA ALTERADA ---
                            // Trocamos nosso nome personalizado por um nome comum que o servidor deve reconhecer.
                            'User-Agent: butt/0.1.20',
                            // --- FIM DA ALTERAÇÃO ---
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

                    icecastSocket.on('data', (data) => {
                        console.log(`[Proxy Interno] Resposta do Icecast: ${data.toString()}`);
                    });

                    icecastSocket.on('close', () => {
                        console.log('[Proxy Interno] Conexão com o Icecast fechada.');
                        ws.close();
                    });

                    icecastSocket.on('error', (err) => {
                        console.error('[Proxy Interno] Erro no socket do Icecast:', err.message);
                        ws.close();
                    });
                }
            } catch (e) {
                console.warn("[Proxy Interno] Mensagem inicial não era JSON de headers. Ignorando.");
            }
        } else {
            if (icecastSocket && icecastSocket.writable) {
                icecastSocket.write(message);
            }
        }
    });

    ws.on('close', () => {
        console.log('[Proxy Interno] Cliente (Frontend) desconectado.');
        if (icecastSocket) {
            icecastSocket.destroy();
        }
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