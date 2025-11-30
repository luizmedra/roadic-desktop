
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { FileNode, LibraryTree } from '../../types';
import { VIGNETTE_CATEGORIES, FOLDER_CATEGORIES, findNodeByPath, flattenFolder, getAudioDurationFromPath, getArtistsFromString, extractMetadataFromPath, formatDuration } from '../../utils';
import { Icon } from '../Icon';
import { FileSelectorModal } from './FileSelectorModal';
import { FolderSelectorModal } from './FolderSelectorModal';

// Hook para tornar o modal arrastável (Draggable)
const useDraggableModal = (initialX: number, initialY: number) => {
    const [position, setPosition] = useState({ x: initialX, y: initialY });
    const isDraggingRef = useRef(false);
    const offsetRef = useRef({ x: 0, y: 0 });
    const modalRef = useRef<HTMLDivElement>(null);

    const onMouseDown = (e: React.MouseEvent) => {
        if (!modalRef.current) return;
        
        const target = e.target as HTMLElement;
        if (
            target.closest('button') || 
            target.closest('input') || 
            target.closest('select') || 
            target.closest('.window-control-btn')
        ) {
            return;
        }

        isDraggingRef.current = true;
        const rect = modalRef.current.getBoundingClientRect();
        offsetRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'move';
    };

    useEffect(() => {
        const onMouseMove = (e: MouseEvent) => {
            if (!isDraggingRef.current) return;
            e.preventDefault();
            setPosition({
                x: e.clientX - offsetRef.current.x,
                y: e.clientY - offsetRef.current.y,
            });
        };

        const onMouseUp = () => {
            isDraggingRef.current = false;
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);

        return () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }, []);

    return { position, onMouseDown, modalRef, setPosition };
};

export const PlaylistGeneratorModal = ({ 
    isOpen, 
    onClose, 
    libraryTree, 
    setConfirmation 
}: {
    isOpen: boolean;
    onClose: () => void;
    libraryTree: LibraryTree;
    setConfirmation: (conf: any) => void;
}) => {
    const [playlistName, setPlaylistName] = useState('Minha Playlist Gerada');
    
    // Folder Mode State
    const [musicFolderPaths, setMusicFolderPaths] = useState<string[]>([]);
    const [vignetteFolderPath, setVignetteFolderPath] = useState<string | null>(null);
    const [vignetteFrequency, setVignetteFrequency] = useState(5);
    const [targetDurationMinutes, setTargetDurationMinutes] = useState(120);
    const [openingVignettePath, setOpeningVignettePath] = useState<string | null>(null);

    // Rules
    const [repeatArtistEnabled, setRepeatArtistEnabled] = useState(true);
    const [repeatArtistMinutes, setRepeatArtistMinutes] = useState(180);
    const [repeatTrackEnabled, setRepeatTrackEnabled] = useState(true);
    const [repeatTrackMinutes, setRepeatTrackMinutes] = useState(240);
    const [repeatAlbumEnabled, setRepeatAlbumEnabled] = useState(true);
    const [repeatAlbumMinutes, setRepeatAlbumMinutes] = useState(120);
    const [compareAlbumsSameArtistOnly, setCompareAlbumsSameArtistOnly] = useState(true);

    const [isOpeningVignetteSelectorOpen, setIsOpeningVignetteSelectorOpen] = useState(false);
    const [isMusicFolderSelectorOpen, setIsMusicFolderSelectorOpen] = useState(false);
    const [isVignetteFolderSelectorOpen, setIsVignetteFolderSelectorOpen] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');

    // Window State
    const [isMinimized, setIsMinimized] = useState(false);
    const [size, setSize] = useState({ width: 600, height: 700 });
    
    const initialX = typeof window !== 'undefined' ? Math.max(50, window.innerWidth - 630) : 50;
    const { position, onMouseDown, modalRef, setPosition } = useDraggableModal(initialX, 80);

    // Resize Logic
    const isResizingRef = useRef(false);
    const startResizePosRef = useRef({ x: 0, y: 0 });
    const startSizeRef = useRef({ width: 0, height: 0 });

    const onResizeMouseDown = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        isResizingRef.current = true;
        startResizePosRef.current = { x: e.clientX, y: e.clientY };
        startSizeRef.current = { width: size.width, height: size.height };
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'nwse-resize';
    };

    useEffect(() => {
        const onMouseMove = (e: MouseEvent) => {
            if (!isResizingRef.current) return;
            
            const deltaX = e.clientX - startResizePosRef.current.x;
            const deltaY = e.clientY - startResizePosRef.current.y;
            
            setSize({
                width: Math.max(350, startSizeRef.current.width + deltaX),
                height: Math.max(200, startSizeRef.current.height + deltaY)
            });
        };

        const onMouseUp = () => {
            if (isResizingRef.current) {
                isResizingRef.current = false;
                document.body.style.userSelect = '';
                document.body.style.cursor = '';
            }
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        
        return () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }, []);

    const musicFolders = musicFolderPaths.map(path => findNodeByPath(path, libraryTree)).filter((n): n is FileNode => n !== null);
    const vignetteFolder = vignetteFolderPath ? findNodeByPath(vignetteFolderPath, libraryTree) : null;
    const openingVignetteNode = openingVignettePath ? findNodeByPath(openingVignettePath, libraryTree) : null;
    
    const vignetteLibraryTree = useMemo(() => {
        const tree: LibraryTree = {};
        VIGNETTE_CATEGORIES.forEach(cat => {
            if (libraryTree[cat]) {
                tree[cat] = libraryTree[cat];
            }
        });
        return tree;
    }, [libraryTree]);


    useEffect(() => {
        if (isOpen) {
            const targetX = typeof window !== 'undefined' ? Math.max(50, window.innerWidth - 630) : 50;
            setPosition({ x: targetX, y: 80 });
            setIsMinimized(false);
            
            setPlaylistName('Minha Playlist Gerada');
            setMusicFolderPaths([]);
            setVignetteFolderPath(null);
            setOpeningVignettePath(null);
            setVignetteFrequency(5);
            setTargetDurationMinutes(120);
            setIsGenerating(false);
            setStatusMessage('');
        }
    }, [isOpen, setPosition]);

    const handleGeneratePlaylist = async () => {
        setIsGenerating(true);
        setStatusMessage('Iniciando geração...');

        try {
            let finalPlaylist: {path: string, type: 'music' | 'vignette', name: string}[] = [];
            let currentDurationSecs = 0;
            const targetDurationSecs = targetDurationMinutes > 0 ? targetDurationMinutes * 60 : Infinity;

            if (musicFolderPaths.length === 0) throw new Error('Selecione pelo menos uma pasta de áudios.');

            setStatusMessage('Coletando arquivos das pastas...');
            const musicFiles = musicFolders.flatMap(folder => flattenFolder(folder)).filter(f => f.type === 'file' && !f.isOffline);
            const vignetteFiles = vignetteFolder ? flattenFolder(vignetteFolder).filter(f => f.type === 'file' && !f.isOffline) : [];

            if (musicFiles.length === 0) throw new Error("A pasta de áudios selecionada não contém arquivos válidos.");
            
            const allFiles = [...musicFiles, ...vignetteFiles, ...(openingVignetteNode ? [openingVignetteNode] : [])].filter(Boolean);
            const fileWithDurations = await processFileDurations(allFiles);
            
            const musicItems = fileWithDurations.filter(item => musicFiles.some(mf => mf.path === item.path) && item.duration > 0);
            const vignetteItems = vignetteFolder ? fileWithDurations.filter(item => vignetteFiles.some(vf => vf.path === item.path) && item.duration > 0) : [];
            let availableMusic = [...musicItems];

            const history: any[] = [];
            
            const openingVignette = openingVignettePath ? fileWithDurations.find(f => f.path === openingVignettePath) : null;
            if (openingVignette && openingVignette.duration > 0) {
                finalPlaylist.push({ path: openingVignette.path, type: 'vignette', name: openingVignette.title });
                currentDurationSecs += openingVignette.duration;
                history.push({ ...openingVignette, cumulativeDuration: currentDurationSecs });
            }

            let musicCounter = 0;

            while (currentDurationSecs < targetDurationSecs && availableMusic.length > 0) {
                const validCandidates = filterCandidatesByRules(availableMusic, history, currentDurationSecs);

                if (validCandidates.length === 0) {
                    setStatusMessage('Sem faixas válidas. Finalizando...');
                    break;
                }
    
                const chosenTrack = validCandidates[Math.floor(Math.random() * validCandidates.length)];
                
                finalPlaylist.push({ path: chosenTrack.path, type: 'music', name: chosenTrack.title });
                currentDurationSecs += chosenTrack.duration;
                history.push({ ...chosenTrack, cumulativeDuration: currentDurationSecs });
                availableMusic = availableMusic.filter(item => item.path !== chosenTrack.path);
                musicCounter++;
                
                if (vignetteItems.length > 0 && vignetteFrequency > 0 && musicCounter % vignetteFrequency === 0) {
                    if (currentDurationSecs < targetDurationSecs) { 
                        const vignetteTrack = vignetteItems[Math.floor(Math.random() * vignetteItems.length)];
                        finalPlaylist.push({ path: vignetteTrack.path, type: 'vignette', name: vignetteTrack.title });
                        currentDurationSecs += vignetteTrack.duration;
                        history.push({ ...vignetteTrack, cumulativeDuration: currentDurationSecs });
                    }
                }
            }

            await savePlaylistFile(finalPlaylist);

        } catch (error) {
            console.error("Erro ao gerar playlist:", error);
            const errorMessage = error instanceof Error ? error.message : String(error);
            setConfirmation({
                title: 'Erro ao Gerar Playlist',
                message: `Ocorreu um erro: ${errorMessage}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
        } finally {
            setIsGenerating(false);
            setStatusMessage('');
        }
    };

    // --- HELPER FUNCTIONS ---

    const processFileDurations = async (files: FileNode[]) => {
        const fileWithDurations: (FileNode & { duration: number } & ReturnType<typeof extractMetadataFromPath>)[] = [];
        const BATCH_SIZE = 50;

        for (let i = 0; i < files.length; i += BATCH_SIZE) {
            const batch = files.slice(i, i + BATCH_SIZE);
            setStatusMessage(`Analisando áudios... (${Math.min(i + BATCH_SIZE, files.length)}/${files.length})`);
            
            // Yield to UI thread
            await new Promise(resolve => setTimeout(resolve, 0));
            
            const durationPromises = batch.map(f => getAudioDurationFromPath(f.path));
            const durations = await Promise.all(durationPromises);

            for (let j = 0; j < batch.length; j++) {
                fileWithDurations.push({
                    ...batch[j],
                    duration: durations[j],
                    ...extractMetadataFromPath(batch[j].path, batch[j].name),
                });
            }
        }
        return fileWithDurations;
    };

    const filterCandidatesByRules = (candidates: any[], history: any[], currentDuration: number) => {
        return candidates.filter(candidate => {
            let isValid = true;
            const candidateTitle = candidate.title?.trim().toLowerCase();
            const candidateAlbum = candidate.album?.trim().toLowerCase();
            const candidateArtists = getArtistsFromString(candidate.artist).map(a => a.toLowerCase());

            for (let i = history.length - 1; i >= 0; i--) {
                if (!isValid) break;

                const pastTrack = history[i];
                const timeSincePlayed = currentDuration - pastTrack.cumulativeDuration;

                const maxLookback = Math.max(
                    repeatArtistEnabled ? repeatArtistMinutes * 60 : 0, 
                    repeatTrackEnabled ? repeatTrackMinutes * 60 : 0,
                    repeatAlbumEnabled ? repeatAlbumMinutes * 60 : 0
                );
                if (timeSincePlayed > maxLookback) break;

                if (repeatArtistEnabled && candidate.artist && pastTrack.artist) {
                    const pastArtists = getArtistsFromString(pastTrack.artist).map(a => a.toLowerCase());
                    const hasCommonArtist = candidateArtists.some(cArtist => pastArtists.includes(cArtist));
                    if (hasCommonArtist && timeSincePlayed < repeatArtistMinutes * 60) isValid = false;
                }

                if (isValid && repeatTrackEnabled && candidateTitle && candidateTitle === pastTrack.title?.trim().toLowerCase()) {
                        if (timeSincePlayed < repeatTrackMinutes * 60) isValid = false;
                }

                if (isValid && repeatAlbumEnabled && candidateAlbum && pastTrack.album?.trim().toLowerCase() === candidateAlbum) {
                    const pastArtist = pastTrack.artist?.trim().toLowerCase();
                    const candidateArtist = candidate.artist?.trim().toLowerCase();
                    const albumsMatch = compareAlbumsSameArtistOnly ? (candidateArtist && pastArtist === candidateArtist) : true;
                    if (albumsMatch && (timeSincePlayed < repeatAlbumMinutes * 60)) isValid = false;
                }
            }
            return isValid;
        });
    };

    const savePlaylistFile = async (playlist: any[]) => {
        setStatusMessage('Salvando o arquivo...');
        const playlistData = JSON.stringify(playlist, null, 2);
        const suggestedName = `${playlistName.replace(/[^a-z0-9]/gi, '_')}.rpl`;

        if (!window.electron?.savePlaylistFile) {
            throw new Error("A função para salvar arquivos não está disponível no ambiente Electron.");
        }

        const result = await window.electron.savePlaylistFile({ 
            content: playlistData, 
            suggestedName: suggestedName 
        });
        
        if (result.success && result.filePath) {
            const handleName = result.filePath.split(/[\\\/]/).pop() || suggestedName;
            setConfirmation({
                title: "Playlist Gerada com Sucesso",
                message: `A playlist "${handleName}" foi salva.\n\nTotal de Faixas: ${playlist.length}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            onClose();
        } else if (result.error) {
            throw new Error(result.error);
        }
    };
    
    if (!isOpen) return null;

    return (
        <>
            <div 
                ref={modalRef}
                className="modal-content large-modal playlist-generator-modal floating-tool-window" 
                style={{
                    top: `${position.y}px`,
                    left: `${position.x}px`,
                    width: `${size.width}px`,
                    height: isMinimized ? 'auto' : `${size.height}px`,
                    transition: isMinimized ? 'height 0.2s ease' : 'none', 
                    animation: 'none',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div 
                    className="modal-header" 
                    onMouseDown={onMouseDown}
                    style={{ cursor: 'move', userSelect: 'none', marginBottom: isMinimized ? 0 : '24px' }}
                >
                    <h3><Icon name="auto_awesome"/> Gerador de Playlist</h3>
                    <div className="window-controls">
                        <button 
                            onClick={() => setIsMinimized(!isMinimized)} 
                            className="window-control-btn" 
                            aria-label={isMinimized ? "Maximizar" : "Minimizar"}
                        >
                            <Icon name={isMinimized ? "expand_more" : "remove"} />
                        </button>
                        <button 
                            onClick={onClose} 
                            className="window-control-btn close" 
                            aria-label="Fechar" 
                            disabled={isGenerating}
                        >
                            <Icon name="close"/>
                        </button>
                    </div>
                </div>

                {!isMinimized && (
                <>
                    {isGenerating ? (
                        <div className="generating-overlay">
                            <div className="spinner"></div>
                            <h4>Gerando Playlist...</h4>
                            <p>{statusMessage}</p>
                        </div>
                    ) : (
                        <>
                        <div className="playlist-generator-body" style={{ height: 'calc(100% - 80px)' }}>
                            
                            <div className="form-group">
                                <label htmlFor="playlistNameGen">Nome da Playlist</label>
                                <input id="playlistNameGen" type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} placeholder="Ex: Playlist da Manhã" />
                            </div>

                            <div className="form-group">
                                <label>Pastas de Áudios</label>
                                <div className="folder-selection-display">
                                    {musicFolders.length > 0 ? (
                                        <ul style={{ maxHeight: '100px', overflowY: 'auto' }}>
                                            {musicFolders.map(folder => <li key={folder.path}><Icon name="folder" /> {folder.path.split('/').join(' / ')}</li>)}
                                        </ul>
                                    ) : (
                                        <span className="no-folder-selected">Nenhuma pasta de áudio selecionada.</span>
                                    )}
                                    <div className="folder-selection-actions">
                                        <button onClick={() => setMusicFolderPaths([])} disabled={musicFolders.length === 0}>Limpar</button>
                                        <button onClick={() => setIsMusicFolderSelectorOpen(true)}>Selecionar</button>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="form-group">
                                <label>Pasta de Vinhetas (Opcional)</label>
                                    <div className="folder-selection-display">
                                    {vignetteFolder ? (
                                            <span><Icon name="folder" /> {vignetteFolder.path.split('/').join(' / ')}</span>
                                    ) : (
                                        <span className="no-folder-selected">Nenhuma pasta de vinheta selecionada.</span>
                                    )}
                                    <div className="folder-selection-actions">
                                        <button onClick={() => setVignetteFolderPath(null)} disabled={!vignetteFolder}>Limpar</button>
                                        <button onClick={() => setIsVignetteFolderSelectorOpen(true)}>Selecionar</button>
                                    </div>
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Vinheta de Abertura (Opcional)</label>
                                <div className="selected-file-display">
                                    {openingVignetteNode ? (
                                        <>
                                        <Icon name="audio_file"/>
                                        <span title={openingVignetteNode.path}>{openingVignetteNode.name}</span>
                                        </>
                                    ) : (
                                        <span className="no-folder-selected">Nenhuma vinheta selecionada.</span>
                                    )}
                                    <div className="folder-selection-actions" style={{marginLeft: 'auto'}}>
                                        <button onClick={() => setOpeningVignettePath(null)} disabled={!openingVignetteNode}>Limpar</button>
                                        <button onClick={() => setIsOpeningVignetteSelectorOpen(true)}>Selecionar</button>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="form-group">
                                <label htmlFor="vignetteFreq">A cada X áudios, tocar uma vinheta</label>
                                <input id="vignetteFreq" type="number" value={vignetteFrequency} onChange={e => setVignetteFrequency(parseInt(e.target.value, 10) || 1)} min="1" disabled={!vignetteFolderPath} />
                            </div>

                            <div className="form-group">
                                <label htmlFor="playlistDuration">Duração Alvo da Playlist (em minutos)</label>
                                <input id="playlistDuration" type="number" value={targetDurationMinutes} onChange={e => setTargetDurationMinutes(parseInt(e.target.value, 10) || 0)} min="0" />
                            </div>

                            <div className="form-group repetition-group">
                                <label style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '12px' }}>Regras de Repetição</label>
                                <div className="form-row" style={{alignItems: 'center'}}>
                                    <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                        <input type="checkbox" checked={repeatArtistEnabled} onChange={e => setRepeatArtistEnabled(e.target.checked)} /> Não repetir o mesmo artista durante:
                                    </label>
                                    <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                        <input type="number" value={repeatArtistMinutes} onChange={e => setRepeatArtistMinutes(Number(e.target.value))} min="0" disabled={!repeatArtistEnabled} />
                                        <span style={{color: 'var(--text-tertiary)'}}>min</span>
                                    </div>
                                </div>
                                <div className="form-row" style={{alignItems: 'center'}}>
                                    <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                        <input type="checkbox" checked={repeatTrackEnabled} onChange={e => setRepeatTrackEnabled(e.target.checked)} /> Não repetir a mesma faixa durante:
                                    </label>
                                        <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                        <input type="number" value={repeatTrackMinutes} onChange={e => setRepeatTrackMinutes(Number(e.target.value))} min="0" disabled={!repeatTrackEnabled} />
                                        <span style={{color: 'var(--text-tertiary)'}}>min</span>
                                    </div>
                                </div>
                                <div className="form-row" style={{alignItems: 'center'}}>
                                    <label className="checkbox-label" style={{flex: 2, justifyContent: 'flex-start'}}>
                                        <input type="checkbox" checked={repeatAlbumEnabled} onChange={e => setRepeatAlbumEnabled(e.target.checked)} /> Não repetir o mesmo álbum durante:
                                    </label>
                                    <div className="form-group" style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                                        <input type="number" value={repeatAlbumMinutes} onChange={e => setRepeatAlbumMinutes(Number(e.target.value))} min="0" disabled={!repeatAlbumEnabled} />
                                        <span style={{color: 'var(--text-tertiary)'}}>min</span>
                                    </div>
                                </div>
                                <div style={{ paddingLeft: '28px', marginTop: '4px' }}>
                                    <label className="checkbox-label">
                                        <input type="checkbox" checked={compareAlbumsSameArtistOnly} onChange={e => setCompareAlbumsSameArtistOnly(e.target.checked)} disabled={!repeatAlbumEnabled} /> Só comparar álbuns do mesmo artista
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div className="modal-footer">
                            <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                            <button className="btn-confirm" onClick={handleGeneratePlaylist} disabled={musicFolderPaths.length === 0}>Gerar e Salvar...</button>
                        </div>
                        </>
                    )}
                    <div 
                        className="resize-handle"
                        onMouseDown={onResizeMouseDown}
                    ></div>
                </>
                )}
            </div>
            
            {/* Child modals (overlays) */}
             {isOpeningVignetteSelectorOpen && (
                <FileSelectorModal 
                    isOpen={isOpeningVignetteSelectorOpen}
                    onClose={() => setIsOpeningVignetteSelectorOpen(false)}
                    libraryTree={vignetteLibraryTree}
                    onSelectFile={(fileNode) => {
                        setOpeningVignettePath(fileNode.path);
                    }}
                />
            )}
             {isMusicFolderSelectorOpen && (
                <FolderSelectorModal
                    isOpen={isMusicFolderSelectorOpen}
                    onClose={() => setIsMusicFolderSelectorOpen(false)}
                    libraryTree={libraryTree}
                    onSelect={setMusicFolderPaths}
                    allowMultiple={true}
                    title="Selecionar Pastas de Áudio"
                    initialSelectedPaths={musicFolderPaths}
                    allowedCategories={FOLDER_CATEGORIES}
                />
            )}
            {isVignetteFolderSelectorOpen && (
                <FolderSelectorModal
                    isOpen={isVignetteFolderSelectorOpen}
                    onClose={() => setIsVignetteFolderSelectorOpen(false)}
                    libraryTree={libraryTree}
                    onSelect={(paths) => setVignetteFolderPath(paths[0] || null)}
                    allowMultiple={false}
                    title="Selecionar Pasta de Vinhetas"
                    initialSelectedPaths={vignetteFolderPath ? [vignetteFolderPath] : []}
                    allowedCategories={VIGNETTE_CATEGORIES}
                />
            )}
        </>
    );
};
