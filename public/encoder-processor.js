// public/encoder-processor.js - Versão Final Otimizada (Buffer de Saída)

// A variável 'lamejs' será definida globalmente neste escopo pelo eval() no construtor.
let lamejs;

class EncoderProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();

        const { lamejsCode, bitrate = 96, sampleRate = 44100 } = options.processorOptions || {};

        if (!lamejsCode) {
            this.port.postMessage({ 
                type: 'error', 
                message: 'Código do LameJS não foi fornecido ao worklet. A codificação não pode começar.' 
            });
            this.lameEncoder = null;
            return;
        }

        try {
            // Executa o código da biblioteca e retorna a variável `lamejs` criada.
            lamejs = eval(lamejsCode + '; lamejs');
        } catch (e) {
            this.port.postMessage({
                type: 'error',
                message: `Falha ao executar o código do LameJS no worklet: ${e.message}`
            });
            this.lameEncoder = null;
            return;
        }
        
        // Verifica se o objeto 'lamejs' foi criado com sucesso.
        if (typeof lamejs === 'undefined' || typeof lamejs.Mp3Encoder === 'undefined') {
            this.port.postMessage({ 
                type: 'error', 
                message: 'Objeto LameJS inválido após eval(). A codificação não pode começar.' 
            });
            this.lameEncoder = null;
            return;
        }

        // Inicializa o codificador MP3 real.
        // O encoder espera 1 canal (mono) e a taxa de amostragem do AudioContext.
        this.lameEncoder = new lamejs.Mp3Encoder(1, sampleRate, bitrate);
        
        // Buffer para acumular amostras de áudio PCM (entrada).
        this.pcmBuffer = new Float32Array(0);
        this.bufferSize = 1152; // Tamanho do bloco esperado pelo LameJS

        // --- OTIMIZAÇÃO DE ESTABILIDADE ---
        // Buffer para acumular dados MP3 (saída) antes de enviar para o processo principal.
        // Isso reduz o overhead do IPC (comunicação entre processos) drasticamente.
        // 4096 bytes é um bom equilíbrio entre latência e eficiência.
        this.mp3TransmissionChunkSize = 4096; 
        this.mp3OutputBuffer = []; 
        this.currentMp3Length = 0;

        this.port.postMessage({
            type: 'log',
            message: `Encoder LameJS otimizado inicializado - sampleRate: ${sampleRate}, bitrate: ${bitrate}`
        });
    }

    // Converte o buffer de áudio de Float32 (-1.0 a 1.0) para Int16 (-32767 a 32767).
    float32ToInt16(buffer) {
        let l = buffer.length;
        const output = new Int16Array(l);
        while (l--) {
            // Multiplica por 32767 e limita o valor para evitar clipping.
            output[l] = Math.max(-32767, Math.min(32767, buffer[l] * 32767));
        }
        return output;
    }

    process(inputs, outputs, parameters) {
        // Se o encoder não foi inicializado corretamente, para a execução.
        if (!this.lameEncoder) {
            return false;
        }

        const input = inputs[0];
        
        // Assegura que há dados de áudio para processar.
        if (input && input.length > 0) {
            const pcmData = input[0];

            // Concatena o novo bloco de áudio ao nosso buffer interno PCM.
            const newBuffer = new Float32Array(this.pcmBuffer.length + pcmData.length);
            newBuffer.set(this.pcmBuffer);
            newBuffer.set(pcmData, this.pcmBuffer.length);
            this.pcmBuffer = newBuffer;

            // Processa o buffer em blocos do tamanho que o LameJS espera.
            while (this.pcmBuffer.length >= this.bufferSize) {
                const chunk = this.pcmBuffer.subarray(0, this.bufferSize);
                const pcmInt16 = this.float32ToInt16(chunk);
                const mp3Block = this.lameEncoder.encodeBuffer(pcmInt16);

                if (mp3Block.length > 0) {
                    // OTIMIZAÇÃO: Em vez de enviar imediatamente, acumula no buffer de saída
                    this.mp3OutputBuffer.push(mp3Block);
                    this.currentMp3Length += mp3Block.length;
                }
                
                this.pcmBuffer = this.pcmBuffer.subarray(this.bufferSize);
            }

            // Verifica se acumulamos dados suficientes para enviar um pacote eficiente
            if (this.currentMp3Length >= this.mp3TransmissionChunkSize) {
                this.flushOutputBuffer();
            }
        }

        return true;
    }

    // Função auxiliar para concatenar e enviar os dados MP3 acumulados
    flushOutputBuffer() {
        if (this.currentMp3Length === 0) return;

        const totalBuffer = new Uint8Array(this.currentMp3Length);
        let offset = 0;
        for (const block of this.mp3OutputBuffer) {
            totalBuffer.set(block, offset);
            offset += block.length;
        }

        this.port.postMessage({
            type: 'data',
            data: totalBuffer
        }, [totalBuffer.buffer]);

        // Limpa o buffer
        this.mp3OutputBuffer = [];
        this.currentMp3Length = 0;
    }
}

registerProcessor('encoder-processor', EncoderProcessor);