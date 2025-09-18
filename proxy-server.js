// proxy-server.js - Servidor proxy integrado ao Electron
import { WebSocketServer } from 'ws';
import net from 'net';

let wss = null;
const activeConnections = new Map();

export function startProxyServer() {
    if (wss) {
        console.log('Servidor proxy já está rodando');
        return;
    }

    try {
        wss = new WebSocketServer({ 
            port: 8080,
            perMessageDeflate: false
        });

        console.log('Servidor proxy WebSocket iniciado na porta 8080');

        wss.on('connection', (ws, req) => {
            console.log(`Nova conexão WebSocket de ${req.socket.remoteAddress}`);
            
            let streamSocket = null;
            let isConnected = false;
            let headers = null;
            const connectionId = Date.now() + Math.random();
            
            activeConnections.set(connectionId, {
                ws,
                streamSocket,
                isConnected: false,
                headers: null
            });

            ws.on('message', async (data) => {
                try {
                    // Tenta parsear como JSON primeiro (para comandos)
                    if (data.length < 1000) {
                        try {
                            const message = JSON.parse(data.toString());
                            
                            if (message.type === 'headers') {
                                headers = message.data;
                                console.log('Recebidos headers de configuração:', {
                                    serverType: headers.serverType,
                                    address: headers.address,
                                    port: headers.port,
                                    mountOrSid: headers.mountOrSid,
                                    bitrate: headers.bitrate,
                                    stationName: headers.stationName
                                });
                                
                                // Conecta ao servidor de streaming
                                await connectToStreamServer(headers);
                                return;
                            }
                            
                            if (message.type === 'flush') {
                                console.log('Comando flush recebido');
                                if (streamSocket) {
                                    streamSocket.end();
                                }
                                return;
                            }
                        } catch (e) {
                            // Não é JSON, continua para processamento de dados binários
                        }
                    }
                    
                    // Processa dados de áudio (ArrayBuffer/Buffer)
                    if (streamSocket && isConnected && data.length > 0) {
                        streamSocket.write(data);
                    }
                    
                } catch (error) {
                    console.error('Erro processando mensagem:', error);
                    ws.send(JSON.stringify({
                        type: 'proxy_error',
                        message: `Erro no proxy: ${error.message}`
                    }));
                }
            });

            async function connectToStreamServer(config) {
                try {
                    console.log(`Tentando conectar a ${config.serverType} em ${config.address}:${config.port}`);
                    
                    if (config.serverType === 'icecast') {
                        await connectToIcecast(config);
                    } else if (config.serverType === 'shoutcast') {
                        await connectToShoutcast(config);
                    } else {
                        throw new Error(`Tipo de servidor não suportado: ${config.serverType}`);
                    }
                    
                } catch (error) {
                    console.error('Erro conectando ao servidor de streaming:', error);
                    ws.send(JSON.stringify({
                        type: 'proxy_error',
                        message: `Falha na conexão: ${error.message}`
                    }));
                }
            }

            async function connectToIcecast(config) {
                return new Promise((resolve, reject) => {
                    streamSocket = new net.Socket();
                    
                    streamSocket.connect(config.port, config.address, () => {
                        console.log('Conectado ao servidor Icecast');
                        
                        // Envia headers HTTP para Icecast
                        const sourceAuth = Buffer.from(`source:${config.password}`).toString('base64');
                        const httpRequest = [
                            `PUT ${config.mountOrSid} HTTP/1.1`,
                            `Host: ${config.address}:${config.port}`,
                            `Authorization: Basic ${sourceAuth}`,
                            `User-Agent: ROADIC/1.0`,
                            `Content-Type: audio/mpeg`,
                            `Ice-Name: ${config.stationName || 'ROADIC Radio'}`,
                            `Ice-Genre: ${config.stationGenre || 'Variado'}`,
                            `Ice-URL: ${config.stationUrl || 'https://roadic.com'}`,
                            `Ice-Public: 1`,
                            `Ice-Bitrate: ${config.bitrate}`,
                            `Connection: close`,
                            `Transfer-Encoding: chunked`,
                            '',
                            ''
                        ].join('\r\n');
                        
                        streamSocket.write(httpRequest);
                        isConnected = true;
                        
                        ws.send(JSON.stringify({
                            type: 'connection_success',
                            message: 'Conectado ao Icecast com sucesso'
                        }));
                        
                        resolve();
                    });
                    
                    streamSocket.on('error', (error) => {
                        console.error('Erro na conexão com Icecast:', error);
                        isConnected = false;
                        reject(error);
                    });
                    
                    streamSocket.on('close', () => {
                        console.log('Conexão com Icecast fechada');
                        isConnected = false;
                    });
                    
                    streamSocket.on('data', (data) => {
                        console.log('Resposta do servidor:', data.toString());
                    });
                });
            }

            async function connectToShoutcast(config) {
                return new Promise((resolve, reject) => {
                    streamSocket = new net.Socket();
                    
                    streamSocket.connect(config.port, config.address, () => {
                        console.log('Conectado ao servidor Shoutcast');
                        
                        // Autenticação Shoutcast
                        const authString = `${config.password}\r\n`;
                        streamSocket.write(authString);
                        
                        // Headers Shoutcast
                        const headers = [
                            `icy-name:${config.stationName || 'ROADIC Radio'}`,
                            `icy-genre:${config.stationGenre || 'Variado'}`,
                            `icy-url:${config.stationUrl || 'https://roadic.com'}`,
                            `icy-pub:1`,
                            `icy-br:${config.bitrate}`,
                            ''
                        ].join('\r\n');
                        
                        streamSocket.write(headers);
                        isConnected = true;
                        
                        ws.send(JSON.stringify({
                            type: 'connection_success',
                            message: 'Conectado ao Shoutcast com sucesso'
                        }));
                        
                        resolve();
                    });
                    
                    streamSocket.on('error', (error) => {
                        console.error('Erro na conexão com Shoutcast:', error);
                        isConnected = false;
                        reject(error);
                    });
                    
                    streamSocket.on('close', () => {
                        console.log('Conexão com Shoutcast fechada');
                        isConnected = false;
                    });
                    
                    streamSocket.on('data', (data) => {
                        console.log('Resposta do servidor:', data.toString());
                    });
                });
            }

            ws.on('close', () => {
                console.log('Cliente WebSocket desconectado');
                
                if (streamSocket) {
                    streamSocket.destroy();
                }
                
                activeConnections.delete(connectionId);
                isConnected = false;
            });

            ws.on('error', (error) => {
                console.error('Erro no WebSocket:', error);
                
                if (streamSocket) {
                    streamSocket.destroy();
                }
                
                activeConnections.delete(connectionId);
                isConnected = false;
            });
        });

        wss.on('error', (error) => {
            console.error('Erro no servidor WebSocket:', error);
        });

    } catch (error) {
        console.error('Erro ao iniciar servidor proxy:', error);
    }
}

export function stopProxyServer() {
    if (wss) {
        console.log('Encerrando servidor proxy...');
        
        // Fecha todas as conexões ativas
        for (const [id, connection] of activeConnections) {
            if (connection.ws) {
                connection.ws.close();
            }
            if (connection.streamSocket) {
                connection.streamSocket.destroy();
            }
        }
        
        wss.close(() => {
            console.log('Servidor proxy encerrado');
            wss = null;
            activeConnections.clear();
        });
    }
}