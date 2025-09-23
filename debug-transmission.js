// debug-transmission.js - Sistema de Diagnóstico Completo para Transmissão
// Adicione este arquivo ao seu projeto e execute para diagnosticar problemas

class TransmissionDebugger {
    constructor() {
        this.tests = [];
        this.results = {};
        this.audioContext = null;
        this.testResults = document.createElement('div');
        this.setupUI();
    }

    setupUI() {
        // Criar interface de debug
        this.testResults.innerHTML = `
            <div style="position: fixed; top: 10px; right: 10px; width: 400px; 
                       background: #1a1a1a; color: #00ff00; padding: 20px; 
                       border-radius: 8px; font-family: monospace; font-size: 12px;
                       max-height: 80vh; overflow-y: auto; z-index: 10000;">
                <h3 style="color: #ffff00; margin: 0 0 15px 0;">🔍 DIAGNÓSTICO DE TRANSMISSÃO</h3>
                <div id="debug-output"></div>
                <button id="start-debug" style="background: #007700; color: white; 
                        border: none; padding: 8px 16px; border-radius: 4px; 
                        cursor: pointer; margin-top: 10px;">▶️ INICIAR DIAGNÓSTICO</button>
                <button id="test-audio" style="background: #0077aa; color: white; 
                        border: none; padding: 8px 16px; border-radius: 4px; 
                        cursor: pointer; margin: 10px 5px 0 5px;">🎵 TESTAR ÁUDIO</button>
                <button id="close-debug" style="background: #aa0000; color: white; 
                        border: none; padding: 8px 16px; border-radius: 4px; 
                        cursor: pointer; margin-top: 10px;">❌ FECHAR</button>
            </div>
        `;
        
        document.body.appendChild(this.testResults);
        
        // Event listeners
        document.getElementById('start-debug').addEventListener('click', () => this.runAllTests());
        document.getElementById('test-audio').addEventListener('click', () => this.testAudioSystem());
        document.getElementById('close-debug').addEventListener('click', () => this.testResults.remove());
    }

    log(message, type = 'info') {
        const output = document.getElementById('debug-output');
        const timestamp = new Date().toLocaleTimeString();
        const colors = {
            'info': '#00ff00',
            'error': '#ff0000',
            'warning': '#ffaa00',
            'success': '#00ffff'
        };
        
        output.innerHTML += `<div style="color: ${colors[type]}; margin: 2px 0;">
            [${timestamp}] ${message}
        </div>`;
        output.scrollTop = output.scrollHeight;
        console.log(`[TRANSMISSION DEBUG] ${message}`);
    }

    async runAllTests() {
        this.log('🚀 INICIANDO DIAGNÓSTICO COMPLETO...', 'info');
        
        const tests = [
            () => this.testBrowserCompatibility(),
            () => this.testAudioContext(),
            () => this.testWebSocket(),
            () => this.testLameJS(),
            () => this.testAudioWorklet(),
            () => this.testNetworkConnectivity(),
            () => this.testStreamingServer(),
            () => this.testCompleteFlow()
        ];

        for (let i = 0; i < tests.length; i++) {
            try {
                await tests[i]();
                await new Promise(resolve => setTimeout(resolve, 500)); // Pausa entre testes
            } catch (error) {
                this.log(`❌ ERRO no teste ${i + 1}: ${error.message}`, 'error');
            }
        }

        this.log('✅ DIAGNÓSTICO COMPLETO FINALIZADO', 'success');
        this.generateReport();
    }

    async testBrowserCompatibility() {
        this.log('🌐 Testando compatibilidade do navegador...', 'info');
        
        const features = {
            'AudioContext': !!window.AudioContext || !!window.webkitAudioContext,
            'WebSocket': !!window.WebSocket,
            'AudioWorklet': !!(window.AudioContext && AudioContext.prototype.audioWorklet),
            'MediaDevices': !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
            'WebAssembly': !!window.WebAssembly,
            'SharedArrayBuffer': !!window.SharedArrayBuffer
        };

        for (const [feature, supported] of Object.entries(features)) {
            if (supported) {
                this.log(`✅ ${feature}: Suportado`, 'success');
            } else {
                this.log(`❌ ${feature}: NÃO suportado`, 'error');
            }
        }
    }

    async testAudioContext() {
        this.log('🎵 Testando AudioContext...', 'info');
        
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            this.audioContext = new AudioContextClass();
            
            this.log(`✅ AudioContext criado - Estado: ${this.audioContext.state}`, 'success');
            this.log(`📊 Sample Rate: ${this.audioContext.sampleRate}Hz`, 'info');
            this.log(`⏰ Current Time: ${this.audioContext.currentTime.toFixed(3)}s`, 'info');
            
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
                this.log('🔄 AudioContext resumido', 'info');
            }

            // Teste de oscilador
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            
            oscillator.frequency.setValueAtTime(440, this.audioContext.currentTime);
            gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
            
            oscillator.start();
            oscillator.stop(this.audioContext.currentTime + 0.2);
            
            this.log('🔊 Teste de oscilador executado (deve ter tocado um bip)', 'success');
            
        } catch (error) {
            this.log(`❌ Erro no AudioContext: ${error.message}`, 'error');
        }
    }

    async testWebSocket() {
        this.log('🔌 Testando conexão WebSocket...', 'info');
        
        return new Promise((resolve) => {
            try {
                // Teste de conexão local
                const ws = new WebSocket('ws://localhost:8080/');
                
                const timeout = setTimeout(() => {
                    this.log('⏰ Timeout na conexão WebSocket (servidor pode estar offline)', 'warning');
                    ws.close();
                    resolve();
                }, 3000);

                ws.onopen = () => {
                    clearTimeout(timeout);
                    this.log('✅ WebSocket conectado com sucesso!', 'success');
                    ws.close();
                    resolve();
                };

                ws.onerror = (error) => {
                    clearTimeout(timeout);
                    this.log('❌ Erro na conexão WebSocket - Servidor proxy não está rodando', 'error');
                    resolve();
                };

                ws.onclose = (event) => {
                    this.log(`🔐 WebSocket fechado - Código: ${event.code}`, 'info');
                };

            } catch (error) {
                this.log(`❌ Erro ao criar WebSocket: ${error.message}`, 'error');
                resolve();
            }
        });
    }

    async testLameJS() {
        this.log('🎶 Testando biblioteca LameJS...', 'info');
        
        try {
            // Verificar se LameJS está disponível
            if (typeof lamejs !== 'undefined') {
                this.log('✅ LameJS carregado globalmente', 'success');
                
                // Teste de encoder
                const mp3Encoder = new lamejs.Mp3Encoder(1, 44100, 128);
                this.log('✅ Mp3Encoder criado com sucesso', 'success');
                
                // Teste de encoding de dados vazios
                const samples = new Int16Array(1152); // Frame size para MP3
                const mp3Data = mp3Encoder.encodeBuffer(samples);
                
                if (mp3Data.length > 0) {
                    this.log(`✅ Encoding teste - ${mp3Data.length} bytes gerados`, 'success');
                } else {
                    this.log('⚠️ Encoding teste não gerou dados', 'warning');
                }
                
            } else {
                this.log('❌ LameJS não encontrado - precisa ser carregado', 'error');
                this.log('💡 Adicione: <script src="path/to/lame.min.js"></script>', 'info');
            }
            
        } catch (error) {
            this.log(`❌ Erro no LameJS: ${error.message}`, 'error');
            if (error.message.includes('MPEGMode')) {
                this.log('💡 Erro comum: Verificar versão do LameJS ou importação', 'warning');
            }
        }
    }

    async testAudioWorklet() {
        this.log('⚙️ Testando AudioWorklet...', 'info');
        
        if (!this.audioContext) {
            this.log('❌ AudioContext não disponível para teste', 'error');
            return;
        }

        try {
            if (this.audioContext.audioWorklet) {
                this.log('✅ AudioWorklet API disponível', 'success');
                
                // Verificar se processor está registrado
                const testCode = `
                    class TestProcessor extends AudioWorkletProcessor {
                        process() { return true; }
                    }
                    registerProcessor('test-processor', TestProcessor);
                `;
                
                const blob = new Blob([testCode], { type: 'application/javascript' });
                const url = URL.createObjectURL(blob);
                
                await this.audioContext.audioWorklet.addModule(url);
                this.log('✅ AudioWorklet processor de teste registrado', 'success');
                
                URL.revokeObjectURL(url);
                
            } else {
                this.log('❌ AudioWorklet não suportado neste navegador', 'error');
            }
        } catch (error) {
            this.log(`❌ Erro no AudioWorklet: ${error.message}`, 'error');
        }
    }

    async testNetworkConnectivity() {
        this.log('🌐 Testando conectividade de rede...', 'info');
        
        const testUrls = [
            'https://httpbin.org/status/200',
            'https://jsonplaceholder.typicode.com/posts/1'
        ];

        for (const url of testUrls) {
            try {
                const response = await fetch(url, { 
                    method: 'GET',
                    mode: 'cors',
                    cache: 'no-cache'
                });
                
                if (response.ok) {
                    this.log(`✅ Conectividade OK - ${url}`, 'success');
                } else {
                    this.log(`⚠️ Resposta ${response.status} - ${url}`, 'warning');
                }
            } catch (error) {
                this.log(`❌ Falha de conectividade - ${url}: ${error.message}`, 'error');
            }
        }
    }

    async testStreamingServer() {
        this.log('📡 Testando servidor de streaming...', 'info');
        
        // Aqui você deve colocar os dados do seu servidor Icecast/Shoutcast
        const serverConfig = {
            host: 'localhost', // Altere para seu servidor
            port: 8000,        // Altere para sua porta
            mount: '/live'     // Altere para seu mount point
        };

        try {
            const testUrl = `http://${serverConfig.host}:${serverConfig.port}${serverConfig.mount}`;
            
            const response = await fetch(testUrl, { 
                method: 'HEAD',
                mode: 'no-cors' // Evita problemas de CORS
            });
            
            this.log(`✅ Servidor de streaming respondeu`, 'success');
            
        } catch (error) {
            this.log(`❌ Servidor de streaming inacessível: ${error.message}`, 'error');
            this.log('💡 Verifique se o Icecast/Shoutcast está rodando', 'warning');
        }
    }

    async testCompleteFlow() {
        this.log('🔄 Testando fluxo completo de transmissão...', 'info');
        
        if (!this.audioContext) {
            this.log('❌ AudioContext não disponível', 'error');
            return;
        }

        try {
            // Simular captura de áudio
            const oscillator = this.audioContext.createOscillator();
            const analyser = this.audioContext.createAnalyser();
            
            oscillator.connect(analyser);
            oscillator.frequency.setValueAtTime(1000, this.audioContext.currentTime);
            
            analyser.fftSize = 1024;
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            
            oscillator.start();
            
            // Aguardar um pouco para capturar dados
            await new Promise(resolve => setTimeout(resolve, 100));
            
            analyser.getByteFrequencyData(dataArray);
            
            const hasSignal = dataArray.some(value => value > 10);
            
            if (hasSignal) {
                this.log('✅ Sinal de áudio detectado no analyser', 'success');
            } else {
                this.log('⚠️ Nenhum sinal detectado no analyser', 'warning');
            }
            
            oscillator.stop();
            
        } catch (error) {
            this.log(`❌ Erro no teste de fluxo: ${error.message}`, 'error');
        }
    }

    async testAudioSystem() {
        this.log('🎤 Testando sistema de áudio do microfone...', 'info');
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                    sampleRate: 44100
                } 
            });
            
            this.log('✅ Permissão de microfone concedida', 'success');
            
            if (!this.audioContext) {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                this.audioContext = new AudioContextClass();
            }
            
            const source = this.audioContext.createMediaStreamSource(stream);
            const analyser = this.audioContext.createAnalyser();
            
            source.connect(analyser);
            analyser.fftSize = 1024;
            
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            
            this.log('🎵 Monitorando áudio por 3 segundos...', 'info');
            
            let maxLevel = 0;
            const monitorAudio = () => {
                analyser.getByteFrequencyData(dataArray);
                const level = Math.max(...dataArray);
                maxLevel = Math.max(maxLevel, level);
            };
            
            const interval = setInterval(monitorAudio, 100);
            
            setTimeout(() => {
                clearInterval(interval);
                stream.getTracks().forEach(track => track.stop());
                
                if (maxLevel > 10) {
                    this.log(`✅ Áudio detectado - Nível máximo: ${maxLevel}`, 'success');
                } else {
                    this.log(`⚠️ Nível de áudio muito baixo - Máximo: ${maxLevel}`, 'warning');
                    this.log('💡 Verifique se o microfone não está mutado', 'info');
                }
            }, 3000);
            
        } catch (error) {
            this.log(`❌ Erro no acesso ao microfone: ${error.message}`, 'error');
            if (error.name === 'NotAllowedError') {
                this.log('💡 Usuário negou permissão para microfone', 'warning');
            }
        }
    }

    generateReport() {
        this.log('📋 GERANDO RELATÓRIO FINAL...', 'info');
        
        const report = {
            timestamp: new Date().toISOString(),
            browser: navigator.userAgent,
            audioContext: !!this.audioContext,
            issues: [],
            recommendations: []
        };

        // Análise dos logs para identificar problemas
        const output = document.getElementById('debug-output').innerText;
        
        if (output.includes('LameJS não encontrado')) {
            report.issues.push('LameJS não carregado');
            report.recommendations.push('Incluir script do LameJS no HTML');
        }
        
        if (output.includes('WebSocket conectado com sucesso')) {
            report.issues.push('Servidor proxy não está rodando');
            report.recommendations.push('Iniciar servidor proxy na porta 8080');
        }
        
        if (output.includes('AudioWorklet não suportado')) {
            report.issues.push('AudioWorklet não suportado');
            report.recommendations.push('Usar navegador mais recente ou ScriptProcessorNode');
        }

        this.log('📄 RELATÓRIO SALVO NO CONSOLE', 'success');
        console.log('TRANSMISSION DEBUG REPORT:', report);
    }
}

// Auto-inicialização
document.addEventListener('DOMContentLoaded', () => {
    // Aguardar 2 segundos para a página carregar completamente
    setTimeout(() => {
        window.transmissionDebugger = new TransmissionDebugger();
        console.log('🔍 Sistema de diagnóstico carregado! Use window.transmissionDebugger para acessar.');
    }, 2000);
});

// Exportar para uso manual
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TransmissionDebugger;
}