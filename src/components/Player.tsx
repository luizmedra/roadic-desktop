import React, { useRef, useLayoutEffect, useState, useEffect } from 'react';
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
    const [systemTime, setSystemTime] = useState(new Date());

    useEffect(() => {
        const timerId = setInterval(() => setSystemTime(new Date()), 1000);
        return () => clearInterval(timerId);
    }, []);

    const remainingTime = isPlaying && trackDuration > 0 ? trackDuration - trackCurrentTime : 0;
    const formattedRemainingTime = isPlaying ? formatDuration(remainingTime) : '00:00';
    const formattedEndTime = isPlaying && trackFinishTime ? trackFinishTime.toLocaleTimeString('pt-BR') : '--:--:--';

    return (
        <div className="player-timers-container">
            <div className="timer-box">
                <span className="timer-label">Tempo restante</span>
                <span className="timer-value digital-font">{formattedRemainingTime}</span>
            </div>
            <div className="timer-box">
                <span className="timer-label">Termina às</span>
                <span className="timer-value digital-font">{formattedEndTime}</span>
            </div>
            <div className="timer-box">
                <span className="timer-label">Relógio</span>
                <span className="timer-value digital-font clock">
                    {systemTime.toLocaleTimeString('pt-BR')}
                </span>
            </div>
        </div>
    );
};

const Player = ({ 
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMicActive,
    duckingEnabled,
    onPlayPause,
    onNext,
    onPrev,
    onStop,
    onSeek,
    onVolumeChange,
    repeatMode,
    onToggleRepeatAll,
    onToggleRepeatOne,
    isVozBrasilActive,
    vozBrasilRemainingTime,
    onStopVozDoBrasil,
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

    useLayoutEffect(() => {
        if (isVozBrasilActive) {
            setIsTitleOverflowing(false);
            return;
        }
        const checkOverflow = () => {
            const el = titleRef.current;
            if (el) {
                const hasOverflow = el.scrollWidth > el.clientWidth;
                setIsTitleOverflowing(hasOverflow);
            }
        };
        setIsTitleOverflowing(false);
        const timeoutId = setTimeout(checkOverflow, 100);
        window.addEventListener('resize', checkOverflow);

        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener('resize', checkOverflow);
        };
    }, [currentTrack, isVozBrasilActive]);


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
                    <Icon name={getIconName()}/>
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
                    <button onClick={onToggleRepeatAll} className={repeatMode === 'all' ? 'active' : ''} title="Repetir Playlist" disabled={playerIsDisabled}><Icon name="repeat"/></button>
                    <button onClick={onToggleRepeatOne} className={repeatMode === 'one' ? 'active' : ''} title="Repetir Música" disabled={playerIsDisabled}><Icon name="repeat_one"/></button>
                    <button onClick={onPrev} disabled={mainActionDisabled} title="Anterior"><Icon name="skip_previous"/></button>
                    <button className="play-btn" onClick={onPlayPause} disabled={mainActionDisabled} title={isPlaying ? "Pausar" : "Tocar"}>
                        <Icon name={isPlaying ? "pause" : "play_arrow"}/>
                    </button>
                    <button onClick={onNext} disabled={mainActionDisabled} title="Próxima"><Icon name="skip_next"/></button>
                    <button onClick={isVozBrasilActive ? onStopVozDoBrasil : onStop} disabled={!currentTrack && !isVozBrasilActive} title="Parar"><Icon name="stop"/></button>
                </div>
                <div className="progress-container">
                    <div className="progress-bar" ref={progressBarRef} onClick={handleSeek} style={{ cursor: (currentTrack?.isStream || isVozBrasilActive || currentTrack?.isOffline) ? 'default' : 'pointer' }}>
                        <div className="progress-bar-filled" style={{ width: `${progressPercentage}%` }}></div>
                    </div>
                </div>
            </div>
            <div className="player-volume">
                <Icon name={volume === 0 ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up"}/>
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