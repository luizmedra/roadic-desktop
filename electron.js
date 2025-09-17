import { app, BrowserWindow, dialog, Menu, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import net from 'net';

// ES Module equivalents of __filename and __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Constants
const AUDIO_EXTENSIONS = new Set([
  '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus', '.aif', '.aiff'
]);


// File System Access Logic (Moved to Main Process)
async function listDirectory(dirPath) {
    const dirents = await fs.readdir(dirPath, { withFileTypes: true });
    const files = await Promise.all(dirents.map(async (dirent) => {
        const res = path.resolve(dirPath, dirent.name);
        if (dirent.isDirectory()) {
            return { name: dirent.name, type: 'folder', path: res, children: await listDirectory(res) };
        }
        if (AUDIO_EXTENSIONS.has(path.extname(dirent.name).toLowerCase())) {
            return { name: dirent.name, type: 'file', path: res };
        }
        return null;
    }));
    // Filter out null values and sort alphabetically
    return files
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
}

ipcMain.handle('select-directory', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) {
        return null;
    }
    return result.filePaths[0];
});

ipcMain.handle('list-directory-contents', async (event, dirPath) => {
    try {
        const name = path.basename(dirPath);
        const children = await listDirectory(dirPath);
        return { name, type: 'folder', path: dirPath, children };
    } catch (error) {
        console.error(`Error reading directory ${dirPath}:`, error);
        return { name: path.basename(dirPath), type: 'folder', path: dirPath, children: [], error: error.message };
    }
});

// Proxy Server
function startProxyServer() {
  const wss = new WebSocketServer({ port: 8080 });

  wss.on('listening', () => {
    console.log('[Proxy] Servidor WebSocket está escutando na porta 8080');
  });

  wss.on('error', (err) => {
    console.error('[Proxy] Erro no Servidor WebSocket:', err);
    dialog.showErrorBox(
      'Erro no Servidor Proxy',
      `Não foi possível iniciar o proxy interno na porta 8080. Verifique se a porta está em uso.\n\nDetalhes: ${err.message}`
    );
  });

  wss.on('connection', ws => {
    console.log('[Proxy] Cliente do frontend conectado ao proxy.');
    let tcpSocket = null;
    let isStreaming = false;

    const cleanup = (reason) => {
      if (tcpSocket) {
        console.log(`[Proxy] Fechando conexão TCP com servidor de streaming. Razão: ${reason}`);
        tcpSocket.destroy();
        tcpSocket = null;
      }
      isStreaming = false;
    };

    ws.on('message', message => {
      // A primeira mensagem DEVE ser um objeto de configuração JSON
      if (!isStreaming) {
        let config;
        try {
          config = JSON.parse(message.toString());
        } catch (e) {
          console.error('[Proxy] Primeira mensagem inválida (não é JSON). Fechando conexão.');
          ws.close();
          return;
        }

        if (config.type !== 'headers' || !config.data) {
          console.error(`[Proxy] Esperava a primeira mensagem como 'headers', recebeu '${config.type}'. Fechando.`);
          ws.close();
          return;
        }
        
        const data = config.data;
        console.log(`[Proxy] Configuração recebida. Conectando a ${data.serverType} em ${data.address}:${data.port}`);

        tcpSocket = new net.Socket();
        tcpSocket.setTimeout(8000); // Timeout de 8 segundos

        tcpSocket.connect(data.port, data.address, () => {
          tcpSocket.setTimeout(0); // Limpa o timeout
          console.log('[Proxy] Conexão TCP estabelecida com o servidor de streaming.');
          
          let headers = '';
          const sourcePassword = data.password || '';
          
          if (data.serverType === 'icecast2') {
            const auth = Buffer.from(`source:${sourcePassword}`).toString('base64');
            headers = [
              `SOURCE ${data.mountOrSid} ICE/1.0`,
              'Content-Type: audio/mpeg',
              `Authorization: Basic ${auth}`,
              'User-Agent: ROADIC Automation',
              `ice-name: ${data.stationName || 'ROADIC Radio'}`,
              `ice-genre: ${data.stationGenre || 'Various'}`,
              `ice-url: ${data.stationUrl || 'https://roadic.com'}`,
              'ice-pub: 1',
              `ice-br: ${data.bitrate}`,
            ].join('\r\n') + '\r\n\r\n';
          } else if (data.serverType === 'shoutcast1') {
            // SHOUTcast v1 usa a senha diretamente, sem "SOURCE" ou autenticação Basic
            headers = [
              sourcePassword,
              'Content-Type: audio/mpeg',
              `icy-name:${data.stationName || 'ROADIC Radio'}`,
              `icy-genre:${data.stationGenre || 'Various'}`,
              `icy-url:${data.stationUrl || 'https://roadic.com'}`,
              'icy-pub:1',
              `icy-br:${data.bitrate}`,
            ].join('\r\n') + '\r\n\r\n';
          } else { // shoutcast2
             // SHOUTcast v2 é parecido com Icecast, mas usa HTTP/1.0
             const auth = Buffer.from(`source:${sourcePassword}`).toString('base64');
             headers = [
              `SOURCE ${data.mountOrSid || '/'} HTTP/1.0`,
              'Content-Type: audio/mpeg',
              `Authorization: Basic ${auth}`,
              'User-Agent: ROADIC Automation',
              `ice-name: ${data.stationName || 'ROADIC Radio'}`,
              `ice-genre: ${data.stationGenre || 'Various'}`,
              `ice-url: ${data.stationUrl || 'https://roadic.com'}`,
              'ice-pub: 1',
              `ice-br: ${data.bitrate}`,
             ].join('\r\n') + '\r\n\r\n';
          }
          
          tcpSocket.write(headers);
        });

        tcpSocket.on('data', (responseData) => {
          const responseStr = responseData.toString().trim();
          console.log(`[Proxy] Resposta do servidor de streaming: ${responseStr}`);
          // Verifica por respostas de sucesso padrão de ambos Icecast e SHOUTcast
          if (responseStr.toUpperCase().includes('OK') || responseStr.toUpperCase().includes('HTTP/1.0 200 OK')) {
            console.log('[Proxy] Handshake bem-sucedido. Pronto para dados de áudio.');
            isStreaming = true;
          } else {
            console.error('[Proxy] Servidor de streaming rejeitou a conexão.');
            if(ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'proxy_error', message: 'Servidor recusou a conexão. Verifique os dados (senha, ponto de montagem, etc).' }));
            cleanup('Handshake falhou');
            ws.close();
          }
        });

        tcpSocket.on('timeout', () => {
          console.error('[Proxy] Timeout na conexão TCP.');
          if(ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'proxy_error', message: 'Timeout: O servidor de streaming não respondeu.' }));
          cleanup('Timeout');
          ws.close();
        });

        tcpSocket.on('error', (err) => {
          console.error('[Proxy] Erro no socket TCP:', err.message);
          if(ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'proxy_error', message: `Erro de conexão: ${err.code || err.message}` }));
          cleanup('Erro TCP');
          ws.close();
        });

        tcpSocket.on('close', () => {
          console.log('[Proxy] Conexão TCP fechada pelo servidor.');
          cleanup('TCP Fechado');
          ws.close();
        });

      } else {
        // Se já estivermos transmitindo, encaminha os dados binários
        if (isStreaming && tcpSocket && tcpSocket.writable) {
          tcpSocket.write(message);
        }
      }
    });

    ws.on('close', () => {
      console.log('[Proxy] Cliente do frontend desconectado.');
      cleanup('WebSocket Fechado');
    });

    ws.on('error', (err) => {
      console.error('[Proxy] Erro no WebSocket do cliente:', err.message);
      cleanup('Erro no WebSocket');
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
      // Habilita o AudioWorklet em ambientes inseguros (localhost) para desenvolvimento
      webSecurity: false,
      preload: path.join(__dirname, 'preload.js') // Add preload script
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

// Permite que o Electron carregue conteúdo de HTTP no ambiente de desenvolvimento
if (!app.isPackaged) {
    app.commandLine.appendSwitch('allow-insecure-localhost');
    app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors');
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