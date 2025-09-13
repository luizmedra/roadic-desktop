// proxy-server.js
// Para rodar: npm install ws net
const WebSocket = require('ws');
const net = require('net');

const wss = new WebSocket.Server({ port: 8080 });
console.log('Servidor Proxy WebSocket rodando na porta 8080');

wss.on('connection', ws => {
    console.log('Cliente conectado ao proxy.');
    let icecastSocket = null;

    ws.on('message', message => {
        if (!icecastSocket) {
            // A primeira mensagem deve ser os headers
            try {
                const { type, data } = JSON.parse(message);
                if (type === 'headers') {
                    console.log(`Conectando ao Icecast em ${data.address}:${data.port}...`);
                    icecastSocket = new net.Socket();

                    icecastSocket.connect(data.port, data.address, () => {
                        console.log('Conectado ao Icecast. Enviando cabeçalhos SOURCE.');
                        // Monta o cabeçalho SOURCE para o Icecast
                        const headers = [
                            `SOURCE ${data.mountOrSid} ICE/1.0`,
                            `Authorization: Basic ${Buffer.from(`source:${data.password}`).toString('base64')}`,
                            'User-Agent: ROADIC Automation',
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
                        console.log(`Resposta do Icecast: ${data}`);
                    });

                    icecastSocket.on('close', () => {
                        console.log('Conexão com o Icecast fechada.');
                        ws.close();
                    });

                    icecastSocket.on('error', (err) => {
                        console.error('Erro no socket do Icecast:', err);
                        ws.close();
                    });
                }
            } catch (e) {
                console.error("Erro ao processar a primeira mensagem:", e);
                ws.close();
            }
        } else {
            // Mensagens subsequentes são dados de áudio MP3, apenas retransmita
            if (icecastSocket && icecastSocket.writable) {
                icecastSocket.write(message);
            }
        }
    });

    ws.on('close', () => {
        console.log('Cliente desconectado do proxy.');
        if (icecastSocket) {
            icecastSocket.destroy();
        }
    });
});