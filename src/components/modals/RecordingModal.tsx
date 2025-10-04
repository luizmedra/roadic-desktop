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
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [fileName, setFileName] = useState('');
  const [autoStopMinutes, setAutoStopMinutes] = useState(60);
  const [isAutoStopEnabled, setIsAutoStopEnabled] = useState(false);
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const localAudioContextRef = useRef<AudioContext | null>(null);

  // Reset quando fecha modal
  useEffect(() => {
    if (!isOpen) {
      if (status === 'recording' || status === 'paused') {
        handleStop();
      }
      setStatus('idle');
      setElapsedTime(0);
      setFileHandle(null);
      setFileName('');
      setError('');
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (localAudioContextRef.current) {
        localAudioContextRef.current.close();
        localAudioContextRef.current = null;
      }
    }
  }, [isOpen]);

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
    }
  }, [isOpen, audioStream]);

  const processAndSave = useCallback(async () => {
    if (recordedChunksRef.current.length === 0 || !fileHandle) {
      setStatus('idle');
      return;
    }
    setStatus('saving');
    try {
      const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
      const arrayBuffer = await blob.arrayBuffer();

      const audioCtx = localAudioContextRef.current || new AudioContext();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const wavBlob = audioBufferToWav(audioBuffer);

      const writable = await fileHandle.createWritable();
      await writable.write(wavBlob);
      await writable.close();
    } catch (e) {
      console.error("Erro ao salvar:", e);
      setError("Falha ao salvar o arquivo.");
      setStatus('error');
    } finally {
      if (status !== 'error') setStatus('idle');
      recordedChunksRef.current = [];
    }
  }, [fileHandle, status]);

  const handleStart = async () => {
    if (!audioStream) {
      setError("Fluxo de áudio não disponível.");
      return;
    }
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: `gravacao-${new Date().toISOString().slice(0, 10)}.wav`,
        types: [{ description: 'WAV Audio File', accept: { 'audio/wav': ['.wav'] } }],
      });
      setFileHandle(handle);
      setFileName(handle.name);

      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(audioStream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordedChunksRef.current.push(event.data);
      };

      recorder.onstop = processAndSave;

      recorder.start(1000);
      setStatus('recording');

      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime(t => {
          const newTime = t + 1;
          if (isAutoStopEnabled && newTime >= autoStopMinutes * 60) {
            handleStop();
          }
          return newTime;
        });
      }, 1000);
    } catch (err) {
      console.log("Gravação cancelada ou erro:", err);
    }
  };

  const handleStop = () => {
    if (mediaRecorderRef.current && (status === 'recording' || status === 'paused')) {
      mediaRecorderRef.current.stop();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      setElapsedTime(0);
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
            {fileName && <div className="file-path-display">Arquivo: {fileName}</div>}
          </div>

          {/* 🔴 Botões sempre visíveis com estilos */}
          <div className="recording-controls">
            {status === 'idle' && (
              <button className="btn-record" onClick={handleStart}>
                <Icon name="fiber_manual_record" /> Iniciar Gravação
              </button>
            )}
            {status === 'recording' && (
              <>
                <button className="btn-danger" onClick={handleStop}>
                  <Icon name="stop" /> Parar Gravação
                </button>
                <button className="btn-secondary" onClick={handlePause}>
                  <Icon name="pause" /> Pausar
                </button>
              </>
            )}
            {status === 'paused' && (
              <>
                <button className="btn-danger" onClick={handleStop}>
                  <Icon name="stop" /> Parar Gravação
                </button>
                <button className="btn-secondary" onClick={handleResume}>
                  <Icon name="play_arrow" /> Retomar
                </button>
              </>
            )}
          </div>

          <div className="form-group options-section">
            <label className="checkbox-label">
              <input type="checkbox" checked={isAutoStopEnabled} onChange={e => setIsAutoStopEnabled(e.target.checked)} />
              Parar automaticamente após
            </label>
            <input type="number" min="1" value={autoStopMinutes} onChange={e => setAutoStopMinutes(parseInt(e.target.value, 10) || 1)} />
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
