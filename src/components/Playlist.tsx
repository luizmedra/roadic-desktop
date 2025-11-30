
import React, { useRef, useEffect } from 'react';
import { PlaylistItem } from '../types';
import { Icon } from './Icon';
import { formatDuration } from '../utils';

export const Playlist = ({
    playlist,
    currentTrack,
    currentTrackIndex,
    playedTracks,
    onDrop,
    onClear,
    onClearPlayed,
    onClearVignettes,
    onSelectTrack,
    onOpenVignetteModal,
    onReorder,
    onContextMenu,
    playlistFinishTime,
    onShuffle,
    openMenu,
    setOpenMenu,
}: {
    playlist: PlaylistItem[];
    currentTrack: PlaylistItem | null;
    currentTrackIndex: number;
    playedTracks: Set<string>;
    onDrop: (dataTransfer: DataTransfer, index: number) => void;
    onClear: () => void;
    onClearPlayed: () => void;
    onClearVignettes: () => void;
    onSelectTrack: (index: number) => void;
    onOpenVignetteModal: () => void;
    onReorder: (dragIndex: number, hoverIndex: number) => void;
    onContextMenu: (e: React.MouseEvent, item: PlaylistItem) => void;
    playlistFinishTime: Date | null;
    onShuffle: (mode: 'standard' | 'alternating' | 'preserve-vignettes') => void;
    openMenu: string | null;
    setOpenMenu: (menu: string | null) => void;
}) => {
    const [dragOver, setDragOver] = React.useState(false);
    const [dropTargetIndex, setDropTargetIndex] = React.useState<number | null>(null);
    const dragItem = useRef<number | null>(null);
    const dragOverItem = useRef<number | null>(null);
    const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
    const totalDuration = playlist.reduce((sum, track) => sum + (track.duration || 0), 0);
    const formattedPlaylistFinishTime = playlistFinishTime
        ? playlistFinishTime.toLocaleTimeString('pt-BR')
        : '--:--:--';
    
    useEffect(() => {
        if (currentTrackIndex > -1 && itemRefs.current[currentTrackIndex]) {
            itemRefs.current[currentTrackIndex]?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            });
        }
    }, [currentTrackIndex]);


    const handleDragStart = (e: React.DragEvent, index: number) => {
        if (playlist[index].isOffline) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/x-roadic-playlist-index', String(index));
        dragItem.current = index;
    };

    const handleDragEnter = (e: React.DragEvent, index: number) => {
        dragOverItem.current = index;
        setDropTargetIndex(index);
    };
    
    const handleDragEnd = () => {
        if(dragItem.current !== null && dragOverItem.current !== null){
            onReorder(dragItem.current, dragOverItem.current);
        }
        dragItem.current = null;
        dragOverItem.current = null;
        setDropTargetIndex(null);
    };

    const handleDropOnList = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        setDropTargetIndex(null);
        if (e.dataTransfer.types.includes('application/x-roadic-node-path')) {
            onDrop(e.dataTransfer, playlist.length); // Drop at the end
        }
    };
    
    const handleDropOnItem = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        e.stopPropagation(); 
        setDragOver(false);
        setDropTargetIndex(null);
        if (e.dataTransfer.types.includes('application/x-roadic-node-path')) {
            onDrop(e.dataTransfer, index);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes('application/x-roadic-node-path')) {
            setDragOver(true);
        }
    };
    
    const handleDragLeave = () => {
        setDragOver(false);
        setDropTargetIndex(null);
    }

    const handleMenuClick = (menuId: string, event: React.MouseEvent) => {
        event.stopPropagation();
        setOpenMenu(openMenu === menuId ? null : menuId);
    };

    const getItemClass = (item: PlaylistItem, index: number) => {
        let classes = 'playlist-item';
        if (item.isOffline) classes += ' offline-item';

        // Lógica de estado principal (com prioridade)
        if (currentTrack?.id === item.id) {
            classes += ' playing';
        } else if (currentTrackIndex !== -1 && index === currentTrackIndex + 1 && !item.isOffline) {
            classes += ' next-to-play';
        } else if (playedTracks.has(item.id) || item.isDuplicate) {
            classes += ' played';
        }
        
        // Lógica de tipo
        if (item.isStream) {
            classes += ' stream-item';
        } else if (item.type === 'vignette' || item.transient || item.isSnippet) {
            classes += ' vignette-item';
        }
        
        if (item.type === 'commercial') {
            classes += ' commercial-item';
        }

        if (item.type === 'bloco_comercial_placeholder') {
            classes += ' commercial-block-item';
        }
        
        if (item.type === 'event_placeholder') classes += ' placeholder vignette-item';

        // --- NOVO: Nota/Comando ---
        if (item.type === 'note') {
            classes += ' note-item';
        }
        
        // Lógica de interação
        if (dropTargetIndex === index) classes += ' drop-target';
        
        return classes;
    };

    const getTrackIcon = (item: PlaylistItem) => {
        if (item.isOffline) return 'cloud_off';
        if (currentTrack?.id === item.id) return 'volume_up';
        if (item.isStream) return 'cast';
        if (item.isSnippet) return 'cut';
        if (item.type === 'event_placeholder') return 'schedule';
        if (item.type === 'commercial') return 'monetization_on';
        if (item.type === 'bloco_comercial_placeholder') return 'shopping_bag';
        if (item.type === 'vignette') return 'campaign';
        if (item.type === 'note') return 'announcement'; // Ícone para Nota
        return 'play_arrow';
    };

    return (
        <div className="panel playlist-panel">
            <div className="playlist-header">
                <div style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, gap: '2px' }}>
                    <h2 style={{ margin: 0, padding: 0, lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        Playlist
                    </h2>
                    <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'var(--text-secondary)' }}>
                        {playlist.length} faixas | {formatDuration(totalDuration)}
                    </span>
                </div>
                
                <div className="playlist-finish-time-container">
                    <Icon name="schedule" />
                    <span className="timer-label">Término da Playlist</span>
                    <span className="timer-value digital-font">{formattedPlaylistFinishTime}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexShrink: 0 }}>
                    <button className="btn-playlist-action" onClick={onOpenVignetteModal} disabled={playlist.length === 0} title="Inserir Vinhetas">
                        <Icon name="movie"/>
                    </button>

                    <div className="playlist-header-dropdown">
                        <button 
                            className="btn-playlist-action"
                            disabled={playlist.length < 2}
                            onClick={(e) => handleMenuClick('shuffle', e)}
                        >
                            <Icon name="shuffle" /> Embaralhar
                        </button>
                        {openMenu === 'shuffle' && (
                            <div className="dropdown-content">
                                <div className="dropdown-item" onClick={() => { onShuffle('standard'); setOpenMenu(null); }}>
                                    <Icon name="shuffle" /> Padrão (Aleatório)
                                </div>
                                <div className="dropdown-item" onClick={() => { onShuffle('preserve-vignettes'); setOpenMenu(null); }}>
                                    <Icon name="music_off" /> Embaralhar Músicas (Manter Vinhetas)
                                </div>
                                <div className="dropdown-item" onClick={() => { onShuffle('alternating'); setOpenMenu(null); }}>
                                    <Icon name="swap_horiz" /> Alternado (por Pastas)
                                </div>
                            </div>
                        )}
                    </div>

                     <div className="playlist-header-dropdown">
                        <button 
                            className="btn-playlist-action btn-clear"
                            disabled={playlist.length === 0}
                            onClick={(e) => handleMenuClick('clear', e)}
                        >
                            <Icon name="cleaning_services" /> Limpar
                        </button>
                         {openMenu === 'clear' && (
                            <div className="dropdown-content">
                                <div className="dropdown-item" onClick={() => { onClearPlayed(); setOpenMenu(null); }}>
                                    <Icon name="playlist_remove" /> Limpar Somente Executados
                                </div>
                                <div className="dropdown-item" onClick={() => { onClearVignettes(); setOpenMenu(null); }}>
                                    <Icon name="music_off" /> Limpar Vinhetas
                                </div>
                                <div className="dropdown-item destructive" onClick={() => { onClear(); setOpenMenu(null); }}>
                                    <Icon name="delete_sweep" /> Limpar Playlist Inteira
                                </div>
                            </div>
                         )}
                    </div>
                </div>
            </div>

            <div
                className={`playlist-list-container ${dragOver ? 'drag-over' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDropOnList}
            >
                {playlist.length === 0 ? (
                    <div className="empty-placeholder">
                        <Icon name="queue_music" className="placeholder-icon"/>
                        <p>Playlist Vazia</p>
                        <span>Arraste as músicas da biblioteca para cá</span>
                    </div>
                ) : (
                    <ol className="playlist-list">
                        {playlist.map((item, index) => (
                            <li 
                                ref={el => { if(el) itemRefs.current[index] = el; }}
                                key={item.id} 
                                className={getItemClass(item, index)}
                                onDoubleClick={() => !item.isOffline && onSelectTrack(index)}
                                onContextMenu={(e) => onContextMenu(e, item)}
                                draggable={!item.isOffline}
                                onDragStart={(e) => handleDragStart(e, index)}
                                onDragEnter={(e) => handleDragEnter(e, index)}
                                onDragEnd={handleDragEnd}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => handleDropOnItem(e, index)}
                            >
                                <span className="track-index">{index + 1}.</span>
                                <Icon name={getTrackIcon(item)} className="track-play-icon" />
                                <div className="track-info">
                                    <div className="track-title">
                                        {item.name}
                                        {/* TAGS RENDERED HERE */}
                                        {item.tags && item.tags.length > 0 && (
                                            <span style={{ marginLeft: '8px', display: 'inline-flex', gap: '4px', verticalAlign: 'middle' }}>
                                                {item.tags.map(tag => (
                                                    <span key={tag.id} style={{ 
                                                        fontSize: '9px', 
                                                        backgroundColor: tag.color, 
                                                        color: 'white', // Assumindo texto claro para contraste
                                                        padding: '1px 5px', 
                                                        borderRadius: '8px', 
                                                        fontWeight: 'bold',
                                                        textShadow: '0 1px 1px rgba(0,0,0,0.3)'
                                                    }}>
                                                        {tag.name}
                                                    </span>
                                                ))}
                                            </span>
                                        )}
                                        {item.cueStatus === 'done' && (
                                            <span title="Pontos de Cue (Trim/Next) detectados" style={{
                                                fontSize: '9px', 
                                                backgroundColor: 'var(--accent-green)', 
                                                color: 'white', 
                                                padding: '1px 4px', 
                                                borderRadius: '4px', 
                                                marginLeft: '6px',
                                                fontWeight: 'bold',
                                                verticalAlign: 'middle'
                                            }}>CUE</span>
                                        )}
                                    </div>
                                </div>
                                <span className="track-duration">
                                    {item.type === 'note' 
                                        ? 'PAUSA' 
                                        : (item.isSnippet ? `~${formatDuration(item.snippetPlayDuration || 0)}` : item.formattedDuration)
                                    }
                                </span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
        </div>
    );
};
