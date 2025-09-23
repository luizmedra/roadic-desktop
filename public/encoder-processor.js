// public/encoder-processor.js - Versão Final com LameJS injetado e eval() robusto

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
            // CORREÇÃO: Executa o código da biblioteca e retorna a variável `lamejs` criada.
            // Isso é mais robusto do que tentar manipular a string do código.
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
        
        // Buffer para acumular amostras de áudio. O Lame processa em blocos de 1152 amostras.
        this.pcmBuffer = new Float32Array(0);
        this.bufferSize = 1152;

        this.port.postMessage({
            type: 'log',
            message: `Encoder LameJS real inicializado - sampleRate: ${sampleRate}, bitrate: ${bitrate}`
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
            // O áudio já foi mixado para mono (canal único) no AudioContext antes de chegar aqui.
            const pcmData = input[0];

            // Concatena o novo bloco de áudio ao nosso buffer interno.
            const newBuffer = new Float32Array(this.pcmBuffer.length + pcmData.length);
            newBuffer.set(this.pcmBuffer);
            newBuffer.set(pcmData, this.pcmBuffer.length);
            this.pcmBuffer = newBuffer;

            // Processa o buffer em blocos do tamanho que o LameJS espera.
            while (this.pcmBuffer.length >= this.bufferSize) {
                const chunk = this.pcmBuffer.subarray(0, this.bufferSize);
                
                // Converte para o formato que o Lame espera (PCM Int16).
                const pcmInt16 = this.float32ToInt16(chunk);

                // ** A CORREÇÃO ESTÁ AQUI **
                // O método correto da biblioteca é `encodeBuffer`, não `encode`.
                const mp3Block = this.lameEncoder.encodeBuffer(pcmInt16);

                // Se a codificação gerou dados MP3, envia para o processo principal.
                if (mp3Block.length > 0) {
                    this.port.postMessage({
                        type: 'data',
                        data: mp3Block
                    }, [mp3Block.buffer]); // Transfere a propriedade do buffer para performance.
                }
                
                // Remove o bloco processado do nosso buffer interno.
                this.pcmBuffer = this.pcmBuffer.subarray(this.bufferSize);
            }
        }

        // Retorna true para manter o processador ativo.
        return true;
    }
}

registerProcessor('encoder-processor', EncoderProcessor);