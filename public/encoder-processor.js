// public/encoder-processor.js

// Tenta importar o script do codificador LAME.
// O caminho é relativo à localização do arquivo HTML principal.
try {
    // FIX: Use an absolute path from the root to ensure the script is found.
    importScripts('/lame.min.js');
} catch (e) {
    console.error('Failed to import lame.min.js in AudioWorklet. Make sure the file is in the public directory.', e);
}

class EncoderProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        this.encoder = null;
        this.buffer = [];
        this.bufferSize = 4096; // Tamanho do buffer para acumular áudio antes de enviar

        if (typeof lamejs === 'undefined') {
            this.port.postMessage({ type: 'error', message: 'lamejs not loaded.' });
            return;
        }

        const { bitrate, sampleRate } = options.processorOptions;
        // Inicializa o codificador LAME com 1 canal (mono), sampleRate e bitrate.
        this.encoder = new lamejs.Mp3Encoder(1, sampleRate, bitrate);
        
        this.port.postMessage({ type: 'log', message: `Encoder initialized with sampleRate: ${sampleRate}, bitrate: ${bitrate}` });
    }

    process(inputs, outputs, parameters) {
        if (!this.encoder) {
            return true; // Não processa se o codificador falhou ao inicializar
        }
        
        const input = inputs[0];
        if (input && input.length > 0) {
            // Pega o primeiro canal (áudio já deve estar mixado para mono se necessário antes de chegar aqui)
            const pcmData = input[0]; 
            
            if (pcmData) {
                // Adiciona os novos dados ao buffer
                this.buffer.push(new Float32Array(pcmData));

                let totalLength = this.buffer.reduce((acc, val) => acc + val.length, 0);

                // Se o buffer atingiu o tamanho desejado, processa e envia
                if (totalLength >= this.bufferSize) {
                    const combined = new Float32Array(totalLength);
                    let offset = 0;
                    for (const buf of this.buffer) {
                        combined.set(buf, offset);
                        offset += buf.length;
                    }
                    this.buffer = [];

                    // Converte de Float32 (-1 a 1) para Int16 PCM, que é o que o LAME espera
                    const pcmInt16 = new Int16Array(combined.length);
                    for (let i = 0; i < combined.length; i++) {
                        const s = Math.max(-1, Math.min(1, combined[i]));
                        pcmInt16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                    }

                    // Codifica o buffer para MP3. O LAME pode retornar vários blocos.
                    const mp3Blocks = this.encoder.encodeBuffer(pcmInt16);
                    
                    if (mp3Blocks.length > 0) {
                        // Envia os dados MP3 para o main thread para serem transmitidos
                        this.port.postMessage({ type: 'data', data: mp3Blocks }, [mp3Blocks.buffer]);
                    }
                }
            }
        }

        return true; // Mantém o processador vivo
    }
}

registerProcessor('encoder-processor', EncoderProcessor);