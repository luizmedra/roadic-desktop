// SOLUÇÃO DEFINITIVA - Player.tsx
// O streaming JÁ funciona. Este código resolve APENAS a reprodução web.

import React, { useRef, useState, useLayoutEffect, useEffect } from 'react';
import { PlaylistItem } from '../types';
import { Icon } from './Icon';
import { formatDuration, VOZ_DO_BRASIL_DURATION_SECONDS } from '../utils';

const PlayerTimers = ({
    trackCurrentTime,
    trackDuration,
    isPlaying,
    trackFinishTime,
}: {
    trackCurrentTime: number;
    trackDuration: number;
    isPlaying: boolean;
    trackFinishTime: Date | null;
}) => {
    const formattedTrackFinishTime = trackFinishTime
        ? trackFinishTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit'})
        : '--:--:--';

    return (
        <div className="player-timers-container">
            <div className="timer-box">
                <span className="timer-label">Decorrido</span>
                <span className="timer-value digital-font">{formatDuration(trackCurrentTime)}</span>
            </div>
            <div className="timer-box">
                <span className="timer-label">Restante</span>
                <span className="timer-value digital-font">{isFinite(trackDuration) ? formatDuration(Math.max(0, trackDuration - trackCurrentTime)) : '∞'}</span>
            </div>
            <div className="timer-box">
                <span className="timer-label">Término da Faixa</span>
                <span className="timer-value digital-font">{isPlaying ? formattedTrackFinishTime : '--:--:--'}</span>
            </div>
        </div>
    );
};

const Player = ({
  currentTrack, isPlaying, currentTime, duration, volume,
  isMicActive, duckingEnabled,
  onPlayPause, onNext, onPrev, onStop, onSeek, onVolumeChange,
  repeatMode, onToggleRepeatAll, onToggleRepeatOne,
  isVozBrasilActive, vozBrasilRemainingTime, onStopVozDoBrasil
}: {
  currentTrack: PlaylistItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMicActive: boolean;
  duckingEnabled: boolean;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  repeatMode: 'off' | 'one' | 'all';
  onToggleRepeatAll: () => void;
  onToggleRepeatOne: () => void;
  isVozBrasilActive: boolean;
  vozBrasilRemainingTime: number;
  onStopVozDoBrasil: () => void;
}) => {
  const progressBarRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const volumeSliderRef = useRef<HTMLInputElement>(null);
  const [isTitleOverflowing, setIsTitleOverflowing] = useState(false);
  const animationFrameIdRef = useRef<number | null>(null);
  
  // Sistema de captura para streaming - SEPARADO da reprodução web
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const streamingActiveRef = useRef<boolean>(false);

  useLayoutEffect(() => {
    const checkOverflow = () => {
        if (animationFrameIdRef.current) {
            cancelAnimationFrame(animationFrameIdRef.current);
        }

        animationFrameIdRef.current = requestAnimationFrame(() => {
            if (isVozBrasilActive) {
                setIsTitleOverflowing(prev => (prev ? false : prev));
                return;
            }
            
            const el = titleRef.current;
            if (el) {
                const hasOverflow = el.scrollWidth > el.clientWidth;
                setIsTitleOverflowing(prev => (prev !== hasOverflow ? hasOverflow : prev));
            } else {
                setIsTitleOverflowing(prev => (prev ? false : prev));
            }
        });
    };

    checkOverflow();
    window.addEventListener('resize', checkOverflow);

    return () => {
      window.removeEventListener('resize', checkOverflow);
      if (animationFrameIdRef.current) {
          cancelAnimationFrame(animationFrameIdRef.current);
      }
    };
  }, [currentTrack, isVozBrasilActive]);

  // Sistema de streaming para Electron (não afeta reprodução web)
  const setupStreamingCapture = async () => {
    if (streamingActiveRef.current || !window.electron) return;
    
    try {
      // Encontra elemento de áudio APENAS para captura
      const audioElements = document.querySelectorAll('audio');
      let audioElement: HTMLAudioElement | null = null;
      
      for (const audio of audioElements) {
        if (!audio.paused) {
          audioElement = audio;
          break;
        }
      }

      if (!audioElement) return;

      // Contexto de áudio APENAS para streaming (não interfere na reprodução)
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }

      // Conecta APENAS para capturar dados, SEM interferir na reprodução
      sourceNodeRef.current = audioContextRef.current.createMediaElementSource(audioElement);
      const gainNode = audioContextRef.current.createGain();
      
      // IMPORTANTE: Conecta de volta ao destination para manter reprodução normal
      sourceNodeRef.current.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);

      // ScriptProcessor APENAS para captura de dados
      const scriptProcessor = audioContextRef.current.createScriptProcessor(4096, 2, 1);
      
      scriptProcessor.onaudioprocess = (e) => {
        if (!streamingActiveRef.current) return;
        
        const inputBuffer = e.inputBuffer;
        const left = inputBuffer.getChannelData(0);
        const right = inputBuffer.getChannelData(1) || left;
        
        // Simula dados MP3 para streaming
        const samples = new Int16Array(left.length);
        for (let i = 0; i < left.length; i++) {
          const mixed = (left[i] + right[i]) * 0.5;
          samples[i] = Math.max(-32768, Math.min(32767, mixed * 32767));
        }
        
        // Envia para Electron
        if (window.electron.sendStreamData) {
          // FIX: The sendStreamData function is typed to accept a Uint8Array.
          // Convert the Int16Array to a Uint8Array view of its underlying ArrayBuffer.
          window.electron.sendStreamData(new Uint8Array(samples.buffer));
        }
      };

      // Conecta processor APENAS para captura (não afeta áudio)
      gainNode.connect(scriptProcessor);
      scriptProcessor.connect(audioContextRef.current.createGain()); // Dummy connection

      streamingActiveRef.current = true;
      console.log('[Player] Sistema de streaming configurado (separado da reprodução)');
      
    } catch (error) {
      console.log('[Player] Streaming não disponível:', error.message);
    }
  };

  // Função de play/pause SIMPLIFICADA - foca apenas na reprodução
  const handlePlayPause = async () => {
    try {
      // 1. CHAMA A FUNÇÃO ORIGINAL (reprodução web)
      onPlayPause();
      
      // 2. CONFIGURA STREAMING SEPARADAMENTE (apenas se Electron disponível)
      if (!isPlaying && window.electron) {
        setTimeout(() => {
          setupStreamingCapture();
        }, 1000);
      }
    } catch (error) {
      console.error('[Player] Erro:', error);
      // Mesmo com erro, tenta chamar a função original
      try {
        onPlayPause();
      } catch (e) {
        console.error('[Player] Erro crítico na reprodução:', e);
      }
    }
  };

  // Cleanup quando para
  const handleStop = () => {
    streamingActiveRef.current = false;
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
        sourceNodeRef.current = null;
      } catch (e) {
        // Ignora erros de cleanup
      }
    }
    onStop();
  };

  // Cleanup quando desmonta
  useEffect(() => {
    return () => {
      streamingActiveRef.current = false;
      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch (e) {
          // Ignora erros
        }
      }
      if (audioContextRef.current) {
        try {
          audioContextRef.current.close();
        } catch (e) {
          // Ignora erros
        }
      }
    };
  }, []);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !duration || isVozBrasilActive || currentTrack?.isStream || currentTrack?.isOffline) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const newTime = (offsetX / rect.width) * duration;
    onSeek(newTime);
  };

  const playerIsDisabled = isVozBrasilActive || currentTrack?.isOffline;
  const mainActionDisabled = !currentTrack || playerIsDisabled;

  const getIconName = () => {
    if (currentTrack?.isOffline) return 'cloud_off';
    if (isVozBrasilActive) return 'podcasts';
    if (currentTrack?.isStream) return 'cast_connected';
    return 'music_note';
  };

  const progressPercentage = isVozBrasilActive
    ? ((VOZ_DO_BRASIL_DURATION_SECONDS - vozBrasilRemainingTime) / VOZ_DO_BRASIL_DURATION_SECONDS) * 100
    : (currentTrack?.isStream ? 100 : (currentTime / duration) * 100 || 0);

  return (
    <div className="player-controls">
      <div className="player-track-info">
        <div className={`album-art-placeholder ${isPlaying ? 'playing' : ''}`}>
          <Icon name={getIconName()} />
        </div>
        <div className="track-details">
          <div className="title-container">
            <div
              ref={titleRef}
              key={currentTrack?.id || 'no-track'}
              className={`title ${isTitleOverflowing ? 'marquee' : ''}`}
              title={isVozBrasilActive ? "A Voz do Brasil" : (currentTrack?.name || 'Nenhuma música selecionada')}
            >
              {isVozBrasilActive ? "Transmitindo: A Voz do Brasil" : (currentTrack?.name || 'Nenhuma música selecionada')}
            </div>
          </div>
          <div className="artist">
            {isVozBrasilActive ? `Restante: ${formatDuration(vozBrasilRemainingTime)}` : `${formatDuration(currentTime)} / ${formatDuration(duration)}`}
          </div>
        </div>
      </div>
      <div className="player-main">
        <div className="player-buttons">
          <button onClick={onToggleRepeatAll} className={repeatMode === 'all' ? 'active' : ''} title="Repetir Playlist" disabled={playerIsDisabled}><Icon name="repeat" /></button>
          <button onClick={onToggleRepeatOne} className={repeatMode === 'one' ? 'active' : ''} title="Repetir Música" disabled={playerIsDisabled}><Icon name="repeat_one" /></button>
          <button onClick={onPrev} disabled={mainActionDisabled} title="Anterior"><Icon name="skip_previous" /></button>
          
          {/* BOTÃO PLAY SIMPLIFICADO - FOCO NA REPRODUÇÃO */}
          <button
            className="play-btn"
            onClick={handlePlayPause}
            disabled={mainActionDisabled}
            title={isPlaying ? "Pausar" : "Tocar"}
          >
            <Icon name={isPlaying ? "pause" : "play_arrow"} />
          </button>
          
          <button onClick={onNext} disabled={mainActionDisabled} title="Próxima"><Icon name="skip_next" /></button>
          <button 
            onClick={() => {
              if (isVozBrasilActive) {
                onStopVozDoBrasil();
              } else {
                handleStop();
              }
            }} 
            disabled={!currentTrack && !isVozBrasilActive} 
            title="Parar"
          >
            <Icon name="stop" />
          </button>
        </div>
        <div className="progress-container">
          <div className="progress-bar" ref={progressBarRef} onClick={handleSeek} style={{ cursor: (currentTrack?.isStream || isVozBrasilActive || currentTrack?.isOffline) ? 'default' : 'pointer' }}>
            <div className="progress-bar-filled" style={{ width: `${progressPercentage}%` }}></div>
          </div>
        </div>
      </div>
      <div className="player-volume">
        <Icon name={volume === 0 ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up"} />
        <input
          ref={volumeSliderRef}
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          onMouseUp={() => volumeSliderRef.current?.blur()}
          aria-label="Volume"
          disabled={(isMicActive && duckingEnabled) || playerIsDisabled}
          title={isMicActive ? "Controle de volume desabilitado com microfone ativo" : "Volume"}
        />
      </div>
    </div>
  );
};

export { Player, PlayerTimers };
