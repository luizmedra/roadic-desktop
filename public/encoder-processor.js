/**
 * AudioWorkletProcessor que:
 *  - Capta o áudio de entrada
 *  - Faz downmix para mono
 *  - Reamostra (se necessário) para 44.1 kHz
 *  - Agrega e envia blocos PCM (Float32) para o main thread via port.postMessage
 *
 * O encode (ex.: LAME) deve ocorrer no main thread/renderer,
 * recebendo as mensagens deste Worklet (type: 'pcm').
 *
 * Mensagens aceitas via port:
 *  - { type: 'config', sampleRateTarget?: number, meterIntervalMs?: number, gain?: number }
 *  - { type: 'flush' }  -> força o envio do que estiver no buffer e manda {type:'end'}
 */

class PcmStreamerProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [];
  }

  constructor() {
    super();

    // Config padrão
    this.sampleRateIn = sampleRate;            // sampleRate do AudioContext
    this.sampleRateTarget = 44100;             // alvo para encoder MP3
    this.gain = 1.0;                           // ganho aplicado (pré-encode)
    this.blockFramesTarget = 1152;             // tamanho típico de frame para MP3 (bom para agregação)
    this.meterIntervalMs = 200;                // envia RMS/peak a cada n ms

    // Buffer de reamostragem/saída
    this._resampleFrac = 0;                    // fase fracionária do resampler
    this._resampleRatio = this.sampleRateIn / this.sampleRateTarget;
    this._accum = [];                          // acumula blocos já reamostrados
    this._accumLength = 0;

    // Metrônomo do meter
    this._lastMeterTime = currentTime;

    // Handlers de mensagens vindas do main thread
    this.port.onmessage = (evt) => {
      const msg = evt.data || {};
      if (msg.type === 'config') {
        if (typeof msg.sampleRateTarget === 'number' && msg.sampleRateTarget > 0) {
          this.sampleRateTarget = msg.sampleRateTarget | 0;
          this._resampleRatio = this.sampleRateIn / this.sampleRateTarget;
          this._resampleFrac = 0;
        }
        if (typeof msg.meterIntervalMs === 'number' && msg.meterIntervalMs >= 50) {
          this.meterIntervalMs = msg.meterIntervalMs | 0;
        }
        if (typeof msg.gain === 'number') {
          this.gain = +msg.gain;
        }
      } else if (msg.type === 'flush') {
        this._flushAll();
        this.port.postMessage({ type: 'end' });
      }
    };
  }

  /**
   * Downmix para mono (se veio stereo/multi), aplica ganho e retorna Float32Array.
   */
  _downmixToMono(inputs) {
    if (!inputs || inputs.length === 0) {
      return null;
    }
    const chan = inputs[0];     // array de canais
    if (!chan || chan.length === 0) {
      return null;
    }
    const frames = chan[0].length;
    if (frames === 0) {
      return null;
    }

    const out = new Float32Array(frames);
    if (chan.length === 1) {
      const c0 = chan[0];
      for (let i = 0; i < frames; i++) {
        out[i] = c0[i] * this.gain;
      }
    } else {
      // média simples dos canais
      const n = chan.length;
      for (let i = 0; i < frames; i++) {
        let s = 0;
        for (let c = 0; c < n; c++) s += chan[c][i];
        out[i] = (s / n) * this.gain;
      }
    }
    return out;
  }

  /**
   * Reamostragem linear de inSampleRate -> sampleRateTarget.
   * Mantém fase fracionária entre chamadas (stream contínuo).
   */
  _resampleLinear(mono) {
    if (this.sampleRateIn === this.sampleRateTarget) {
      return mono; // sem reamostrar
    }

    const ratio = this._resampleRatio; // in/out
    const inLen = mono.length;
    if (inLen === 0) return new Float32Array(0);

    // Estimativa de tamanho de saída
    const approxOut = Math.max(0, Math.floor((inLen + (1 - this._resampleFrac)) / ratio));
    const out = new Float32Array(approxOut);

    let inPos = this._resampleFrac; // posição fracionária no buffer de entrada
    let o = 0;

    while (true) {
      const i0 = Math.floor(inPos);
      if (i0 + 1 >= inLen) break;

      const frac = inPos - i0;
      const s0 = mono[i0];
      const s1 = mono[i0 + 1];
      out[o++] = s0 + (s1 - s0) * frac;

      inPos += ratio;
    }

    // guarda fase fracionária para próxima chamada
    this._resampleFrac = inPos - Math.floor(inPos);
    return (o === out.length) ? out : out.subarray(0, o);
  }

  /**
   * Acumula no buffer interno até atingir blockFramesTarget; quando atinge,
   * envia para o main thread via transferable.
   */
  _accumulateAndMaybeEmit(block) {
    if (block.length === 0) return;

    this._accum.push(block);
    this._accumLength += block.length;

    while (this._accumLength >= this.blockFramesTarget) {
      // junta só o necessário para um bloco "cheio"
      const out = new Float32Array(this.blockFramesTarget);
      let copied = 0;

      while (copied < out.length) {
        const head = this._accum[0];
        const need = out.length - copied;
        if (head.length <= need) {
          out.set(head, copied);
          copied += head.length;
          this._accum.shift();
        } else {
          out.set(head.subarray(0, need), copied);
          this._accum[0] = head.subarray(need); // sobra
          copied += need;
        }
      }

      this._accumLength -= out.length;

      // envia para o main thread com transferência do buffer (zero-copy)
      this.port.postMessage(
        { type: 'pcm', sampleRate: this.sampleRateTarget, channels: 1, data: out },
        [out.buffer]
      );
    }
  }

  /**
   * Envia qualquer sobra (para flush/stop).
   */
  _flushAll() {
    if (this._accumLength > 0 && this._accum.length > 0) {
      const out = new Float32Array(this._accumLength);
      let off = 0;
      for (const blk of this._accum) {
        out.set(blk, off);
        off += blk.length;
      }
      this._accum = [];
      this._accumLength = 0;
      this.port.postMessage(
        { type: 'pcm', sampleRate: this.sampleRateTarget, channels: 1, data: out },
        [out.buffer]
      );
    }
  }

  /**
   * Envia RMS/peak do último buffer (para VU meter no UI).
   */
  _maybeSendMeter(buf) {
    const now = currentTime;
    const period = this.meterIntervalMs / 1000;
    if (now - this._lastMeterTime < period) return;

    let peak = 0, sum = 0;
    const n = buf.length;
    for (let i = 0; i < n; i++) {
      const v = Math.abs(buf[i]);
      if (v > peak) peak = v;
      sum += buf[i] * buf[i];
    }
    const rms = n > 0 ? Math.sqrt(sum / n) : 0;

    this.port.postMessage({ type: 'meter', peak, rms });
    this._lastMeterTime = now;
  }

  process(inputs, _outputs, _params) {
    // 1) downmix
    const mono = this._downmixToMono(inputs);
    if (!mono) {
      // ainda assim mantém o loop, e manda meter zerado periodicamente
      this._maybeSendMeter(new Float32Array(0));
      return true;
    }

    // 2) reamostrar (se necessário)
    const resampled = this._resampleLinear(mono);

    // 3) acumular e emitir blocos completos
    this._accumulateAndMaybeEmit(resampled);

    // 4) meter
    this._maybeSendMeter(resampled);

    return true;
  }
}

registerProcessor('encoder-processor', PcmStreamerProcessor);