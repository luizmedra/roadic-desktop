import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Icon } from '../Icon';
import { RecordingVUMeter } from './RecordingVUMeter';

// Converte AudioBuffer para WAV
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numOfChan = buffer.numberOfChannels;
  const length = buffer.length * numOfChan * 2 + 44;
  const bufferOut = new ArrayBuffer(length);
  const view = new DataView(bufferOut);
  const channels: Float32Array[] = [];
  let i, sample;
  let offset = 0;
  let pos = 0;

  const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };
  const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };

  // Cabeçalho RIFF/WAVE
  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8);
  setUint32(0x45564157); // "WAVE"

  setUint32(0x20746d66); // "fmt "
  setUint32(16);
  setUint16(1);
  setUint16(numOfChan);
  setUint32(buffer.sampleRate);
  setUint32(buffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2);
  setUint16(16);

  setUint32(0x61746164); // "data"
  setUint32(length - pos - 4);

  for (i = 0; i < numOfChan; i++) {
    channels.push(buffer.getChannelData(i));
  }

  while (pos < length) {
    for (i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([view], { type: 'audio/wav' });
}

const formatRecordingTime = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map(v => String(v).padStart(2, '0')).join(':');
};

export const RecordingModal = ({
  isOpen,
  onClose,
  audioStream,
}: {
  isOpen: boolean;
  onClose: () => void;
  audioStream: MediaStream | null;
}) => {
  type Status = 'idle' | 'recording' | 'paused' | 'saving' | 'error';
  const [status, setStatus] = useState<Status>('idle');
  const [elapsedTime, setElapsedTime] = useState(0);
  const [autoStopMinutes, setAutoStopMinutes] = useState(60);
  const [isAutoStopEnabled, setIsAutoStopEnabled] = useState(false);
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const localAudioContextRef = useRef<AudioContext | null>(null);

  const stopAndReset = useCallback(() => {
      if (mediaRecorderRef.current) {
          mediaRecorderRef.current.onstop = null;
          if (mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
      }
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      mediaRecorderRef.current = null;
      recordedChunksRef.current = [];
      setElapsedTime(0);
      setStatus('idle');
      setError('');
  }, []);
  
  // Limpa tudo ao desmontar ou fechar
  useEffect(() => {
      return () => {
          stopAndReset();
          if (localAudioContextRef.current) {
            localAudioContextRef.current.close().catch(console.error);
            localAudioContextRef.current = null;
            analyserNodeRef.current = null;
          }
      };
  }, [stopAndReset]);


  // Configura Analyser para VU
  useEffect(() => {
    if (isOpen && audioStream && !analyserNodeRef.current) {
      const context = new (window.AudioContext || (window as any).webkitAudioContext)();
      localAudioContextRef.current = context;
      const source = context.createMediaStreamSource(audioStream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserNodeRef.current = analyser;
    } else if (!isOpen && localAudioContextRef.current) {
        localAudioContextRef.current.close().catch(console.error);
        localAudioContextRef.current = null;
        analyserNodeRef.current = null;
    }
  }, [isOpen, audioStream]);

  const processAndSave = useCallback(async () => {
    if (recordedChunksRef.current.length === 0) {
      stopAndReset();
      return;
    }
    setStatus('saving');

    try {
      const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm;codecs=opus' });
      const arrayBuffer = await blob.arrayBuffer();

      const audioCtxForDecoding = new (window.AudioContext || (window as any).webkitAudioContext)();
      const audioBuffer = await audioCtxForDecoding.decodeAudioData(arrayBuffer);
      const wavBlob = audioBufferToWav(audioBuffer);
      const wavBuffer = await wavBlob.arrayBuffer();
      audioCtxForDecoding.close();

      const suggestedName = `gravacao-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.wav`;
      
      if (window.electron?.saveRecording) {
        const result = await window.electron.saveRecording({
            data: new Uint8Array(wavBuffer),
            suggestedName
        });
        if (result.error) throw new Error(result.error);
        if (result.canceled) console.log('Save cancelled by user.');
      } else {
        throw new Error('Função de gravação não disponível.');
      }
    } catch (e) {
      console.error("Erro ao salvar:", e);
      const errorMessage = e instanceof Error ? e.message : 'Ocorreu um erro desconhecido.';
      setError(`Falha ao salvar o arquivo: ${errorMessage}`);
      setStatus('error');
    } finally {
        // Apenas reseta o estado se não for um erro, para o usuário ver a mensagem.
        if (status !== 'error') {
            stopAndReset();
        }
    }
  }, [stopAndReset, status]);

  const handleStart = async () => {
    if (!audioStream) {
      setError("Fluxo de áudio não disponível para gravação.");
      setStatus('error');
      return;
    }

    try {
      setError('');
      setElapsedTime(0);
      recordedChunksRef.current = [];
      
      const recorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm;codecs=opus' });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordedChunksRef.current.push(event.data);
      };

      recorder.onstop = processAndSave;
      recorder.onerror = (event) => {
          console.error("MediaRecorder Error:", event);
          setError("Ocorreu um erro durante a gravação.");
          setStatus('error');
          stopAndReset();
      }

      recorder.start(1000);
      setStatus('recording');

      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime(t => {
          const newTime = t + 1;
          if (isAutoStopEnabled && autoStopMinutes > 0 && newTime >= autoStopMinutes * 60) {
            handleStop();
          }
          return newTime;
        });
      }, 1000);

    } catch (err) {
        console.error("Erro ao iniciar a gravação:", err);
        const errorMessage = err instanceof Error ? err.message : 'Ocorreu um erro desconhecido.';
        setError(`Não foi possível iniciar a gravação: ${errorMessage}`);
        setStatus('error');
    }
  };

  const handleStop = () => {
    if (mediaRecorderRef.current && (status === 'recording' || status === 'paused')) {
      mediaRecorderRef.current.stop();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
  };

  const handlePause = () => {
    if (mediaRecorderRef.current && status === 'recording') {
      mediaRecorderRef.current.pause();
      setStatus('paused');
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
  };

  const handleResume = () => {
    if (mediaRecorderRef.current && status === 'paused') {
      mediaRecorderRef.current.resume();
      setStatus('recording');
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime(t => t + 1);
      }, 1000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content large-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3><Icon name="fiber_manual_record" /> Gravar Programação</h3>
          <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
        </div>
        <div className="recording-modal-body">
          <div className="recording-display">
            <span className={`recording-status ${status}`}>{status.toUpperCase()}</span>
            <div className="recording-timer">{formatRecordingTime(elapsedTime)}</div>
            <RecordingVUMeter analyserNode={analyserNodeRef.current} />
          </div>

          <div className="recording-controls">
            {status === 'idle' && (
              <button className="btn-record" onClick={handleStart} disabled={!audioStream}>
                <Icon name="fiber_manual_record" /> Iniciar Gravação
              </button>
            )}
            {status === 'recording' && (
              <>
                <button className="btn-danger" onClick={handleStop}>
                  <Icon name="stop" /> Parar e Salvar
                </button>
                <button className="btn-secondary" onClick={handlePause}>
                  <Icon name="pause" /> Pausar
                </button>
              </>
            )}
            {status === 'paused' && (
              <>
                <button className="btn-danger" onClick={handleStop}>
                  <Icon name="stop" /> Parar e Salvar
                </button>
                <button className="btn-secondary" onClick={handleResume}>
                  <Icon name="play_arrow" /> Retomar
                </button>
              </>
            )}
             {(status === 'saving' || status === 'error') && (
                <button className="btn-secondary" disabled>
                   {status === 'saving' && <div className="spinner" style={{width: '20px', height: '20px', border: '3px solid var(--bg-interactive)', borderBottomColor: 'var(--accent-blue)'}}></div>}
                   {status === 'error' && <Icon name="error" />}
                   {status === 'saving' ? 'Salvando...' : 'Erro'}
                </button>
            )}
          </div>

          <div className="form-group options-section" style={{display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px'}}>
            <label className="checkbox-label">
              <input type="checkbox" checked={isAutoStopEnabled} onChange={e => setIsAutoStopEnabled(e.target.checked)} />
              Parar automaticamente após
            </label>
            <input type="number" min="1" value={autoStopMinutes} onChange={e => setAutoStopMinutes(parseInt(e.target.value, 10) || 1)} disabled={!isAutoStopEnabled} style={{width: '80px'}} />
            <span>minutos</span>
          </div>

          {error && <p style={{ color: 'var(--accent-red)', textAlign: 'center' }}>{error}</p>}
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
};