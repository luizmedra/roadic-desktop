import React, { useState, useMemo, useEffect } from 'react';
import { FileNode, LibraryTree, TeaserConfig } from '../../types';
import { VIGNETTE_CATEGORIES, findNodeByPath, flattenFolder, getAudioDuration, getArtistsFromString, extractMetadataFromPath } from '../../utils';
import { Icon } from '../Icon';
import { FileSelectorModal } from './FileSelectorModal';

const FolderSelector = ({
    title,
    libraryTree,
    onSelect,
    onClose,
    allowMultiple,
    selectedPaths
}: {
    title: string;
    libraryTree: LibraryTree;
    onSelect: (paths: string[]) => void;
    onClose: () => void;
    allowMultiple: boolean;
    selectedPaths: string[];
}) => {
    const [currentSelection, setCurrentSelection] = useState<string[]>(selectedPaths);

    // FIX: Correctly find all folders, including nested ones, from the library tree.
    const allFolders = useMemo(() => {
        const folders: FileNode[] = [];
        const traverse = (node: FileNode) => {
            if (node.type === 'folder') {
                folders.push(node);
                if (node.children) {
                    node.children.forEach(traverse);
                }
            }
        };
        Object.values(libraryTree).forEach(categoryContent => {
            const nodes = Array.isArray(categoryContent) ? categoryContent : Object.values(categoryContent).flat();
            nodes.forEach(traverse);
        });
        return folders;
    }, [libraryTree]);

    const handleToggle = (path: string) => {
        if (allowMultiple) {
            setCurrentSelection(prev => 
                prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
            );
        } else {
            setCurrentSelection([path]);
        }
    };

    const handleConfirm = () => {
        onSelect(currentSelection);
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="vignette-folder-list" style={{maxHeight: '50vh'}}>
                     {allFolders.length > 0 ? (
                        allFolders.map(folder => (
                            <div key={folder.path} className="folder-selector-item">
                                <input 
                                    type={allowMultiple ? "checkbox" : "radio"}
                                    id={`folder-sel-${folder.path}`}
                                    name="folder-selector"
                                    checked={currentSelection.includes(folder.path)}
                                    onChange={() => handleToggle(folder.path)}
                                />
                                <label htmlFor={`folder-sel-${folder.path}`}>
                                    <Icon name="folder" />
                                    <span>{folder.name}</span>
                                </label>
                            </div>
                        ))
                     ) : (
                        <p className="empty-folder-list">Nenhuma pasta carregada na biblioteca.</p>
                     )}
                </div>
                 <div className="modal-footer">
                     <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                     <button className="btn-confirm" onClick={handleConfirm}>Confirmar</button>
                </div>
            </div>
        </div>
    );
};

export const PlaylistGeneratorModal = ({ isOpen, onClose, libraryTree, setConfirmation }: {
    isOpen: boolean;
    onClose: () => void;
    libraryTree: LibraryTree;
    setConfirmation: (conf: any) => void;
}) => {
    const [playlistName, setPlaylistName] = useState('Minha Playlist Gerada');
    const [musicFolderPaths, setMusicFolderPaths] = useState<string[]>([]);
    const [vignetteFolderPath, setVignetteFolderPath] = useState<string | null>(null);
    const [vignetteFrequency, setVignetteFrequency] = useState(5);
    const [targetDurationMinutes, setTargetDurationMinutes] = useState(120);
    const [openingVignettePath, setOpeningVignettePath] = useState<string | null>(null);

    const [repeatArtistEnabled, setRepeatArtistEnabled] = useState(true);
    const [repeatArtistMinutes, setRepeatArtistMinutes] = useState(180);
    const [repeatTrackEnabled, setRepeatTrackEnabled] = useState(true);
    const [repeatTrackMinutes, setRepeatTrackMinutes] = useState(240);
    const [repeatAlbumEnabled, setRepeatAlbumEnabled] = useState(true);
    const [repeatAlbumMinutes, setRepeatAlbumMinutes] = useState(120);
    const [compareAlbumsSameArtistOnly, setCompareAlbumsSameArtistOnly] = useState(true);

    const [isMusicSelectorOpen, setIsMusicSelectorOpen] = useState(false);
    const [isVignetteSelectorOpen, setIsVignetteSelectorOpen] = useState(false);
    const [isOpeningVignetteSelectorOpen, setIsOpeningVignetteSelectorOpen] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');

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
        if (!isOpen) {
            setPlaylistName('Minha Playlist Gerada');
            setMusicFolderPaths([]);
            setVignetteFolderPath(null);
            setOpeningVignettePath(null);
            setVignetteFrequency(5);
            setTargetDurationMinutes(120);
            setIsGenerating(false);
            setStatusMessage('');
        }
    }, [isOpen]);

    const handleGeneratePlaylist = async () => {
        if (musicFolderPaths.length === 0) {
            setConfirmation({
                title: 'Aviso',
                message: 'Por favor, selecione pelo menos uma pasta de músicas.',
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            return;
        }

        setIsGenerating(true);
        setStatusMessage('Coletando arquivos de áudio...');

        try {
            const musicFiles = musicFolders.flatMap(folder => flattenFolder(folder)).filter(f => f.file);
            const vignetteFiles = vignetteFolder ? flattenFolder(vignetteFolder).filter(f => f.file) : [];

            if (musicFiles.length === 0) {
                throw new Error("A pasta de músicas selecionada não contém arquivos de áudio válidos.");
            }
            
            const allFiles = [...musicFiles, ...vignetteFiles];
            const fileWithDurations: (FileNode & { duration: number } & ReturnType<typeof extractMetadataFromPath>)[] = [];
            const BATCH_SIZE = 100;

            for (let i = 0; i < allFiles.length; i += BATCH_SIZE) {
                const batch = allFiles.slice(i, i + BATCH_SIZE);
                setStatusMessage(`Analisando durações dos áudios... (${i + batch.length} de ${allFiles.length})`);
                
                await new Promise(resolve => setTimeout(resolve, 0)); 
                
                const durationPromises = batch.map(f => getAudioDuration(f.file!));
                const durations = await Promise.all(durationPromises);

                for (let j = 0; j < batch.length; j++) {
                    fileWithDurations.push({
                        ...batch[j],
                        duration: durations[j],
                        ...extractMetadataFromPath(batch[j].path, batch[j].name),
                    });
                }
            }

            const musicItems = fileWithDurations.slice(0, musicFiles.length).filter(item => item.duration > 0);
            const vignetteItems = vignetteFolder ? fileWithDurations.slice(musicFiles.length).filter(item => item.duration > 0) : [];
            let availableMusic = [...musicItems];

            setStatusMessage('Montando a playlist com as regras...');
            const finalPlaylist: {path: string, type: 'music' | 'vignette', name: string}[] = [];
            let currentDurationSecs = 0;
            let musicCounter = 0;
            const targetDurationSecs = targetDurationMinutes > 0 ? targetDurationMinutes * 60 : Infinity;
            
            const history: (ReturnType<typeof extractMetadataFromPath> & { duration: number, cumulativeDuration: number })[] = [];

            if (openingVignetteNode && openingVignetteNode.file) {
                const openingVignetteDuration = await getAudioDuration(openingVignetteNode.file);
                if (openingVignetteDuration > 0) {
                    finalPlaylist.push({ path: openingVignetteNode.path, type: 'vignette', name: openingVignetteNode.name });
                    currentDurationSecs += openingVignetteDuration;
                    history.push({ 
                        ...extractMetadataFromPath(openingVignetteNode.path, openingVignetteNode.name), 
                        duration: openingVignetteDuration, 
                        cumulativeDuration: currentDurationSecs 
                    });
                }
            }

            while (currentDurationSecs < targetDurationSecs && availableMusic.length > 0) {
                const validCandidates = availableMusic.filter(candidate => {
                    let isValid = true;
                    const candidateAlbum = candidate.album?.trim().toLowerCase();
                    const candidateTitle = candidate.title?.trim().toLowerCase();

                    for (let i = history.length - 1; i >= 0; i--) {
                        if (!isValid) break;

                        const pastTrack = history[i];
                        const timeSincePlayed = currentDurationSecs - pastTrack.cumulativeDuration;

                        if (repeatArtistEnabled && candidate.artist && pastTrack.artist) {
                            const candidateArtists = getArtistsFromString(candidate.artist);
                            const pastArtists = getArtistsFromString(pastTrack.artist);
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
                        
                        const maxLookback = Math.max(repeatArtistEnabled ? repeatArtistMinutes * 60 : 0, repeatTrackEnabled ? repeatTrackMinutes * 60 : 0, repeatAlbumEnabled ? repeatAlbumMinutes * 60 : 0);
                        if (timeSincePlayed > maxLookback) break;
                    }
                    return isValid;
                });

                if (validCandidates.length === 0) {
                    setStatusMessage('Não há mais faixas válidas para adicionar. Finalizando...');
                    await new Promise(res => setTimeout(res, 2000));
                    break;
                }
    
                const chosenTrack = validCandidates[Math.floor(Math.random() * validCandidates.length)];
                
                finalPlaylist.push({ path: chosenTrack.path, type: 'music', name: chosenTrack.name });
                currentDurationSecs += chosenTrack.duration;
                history.push({ ...chosenTrack, cumulativeDuration: currentDurationSecs });
                availableMusic = availableMusic.filter(item => item.path !== chosenTrack.path);
                musicCounter++;
                
                if (vignetteItems.length > 0 && vignetteFrequency > 0 && musicCounter % vignetteFrequency === 0) {
                    const vignetteTrack = vignetteItems[Math.floor(Math.random() * vignetteItems.length)];
                    finalPlaylist.push({ path: vignetteTrack.path, type: 'vignette', name: vignetteTrack.name });
                    currentDurationSecs += vignetteTrack.duration;
                    history.push({ ...vignetteTrack, cumulativeDuration: currentDurationSecs });
                }
            }

            setStatusMessage('Salvando o arquivo...');
            const playlistData = JSON.stringify(finalPlaylist, null, 2);
            const blob = new Blob([playlistData], { type: 'application/json' });
            const suggestedName = `${playlistName.replace(/[^a-z0-9]/gi, '_')}.rpl`;
            
            try {
                const handle = await window.showSaveFilePicker({ suggestedName, types: [{ description: 'Roadic Playlist File', accept: { 'application/json': ['.rpl'] } }] });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
                onClose();
            } catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    setIsGenerating(false);
                    setStatusMessage('');
                } else {
                    console.warn("showSaveFilePicker failed, falling back to direct download:", err);
                    setConfirmation({
                        title: 'Download Direto',
                        message: "Seu navegador pode ter bloqueado a janela 'Salvar Como...'. O arquivo será baixado para a sua pasta de Downloads.",
                        isAlert: true,
                        onConfirm: () => {
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = suggestedName;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                            setConfirmation(null);
                            onClose();
                        },
                    });
                }
            }
        } catch (error) {
            console.error("Erro ao gerar playlist:", error);
            const errorMessage = error instanceof Error ? error.message : String(error);
            setConfirmation({
                title: 'Erro ao Gerar Playlist',
                message: `Ocorreu um erro: ${errorMessage}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            setIsGenerating(false);
            setStatusMessage('');
        }
    };
    
    if (!isOpen) return null;

    return (
        <>
            <div className="modal-overlay" onClick={isGenerating ? undefined : onClose}>
                <div className="modal-content large-modal playlist-generator-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="auto_awesome"/> Gerador de Playlist</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar" disabled={isGenerating}><Icon name="close"/></button>
                    </div>

                    {isGenerating ? (
                        <div className="generating-overlay">
                            <div className="spinner"></div>
                            <h4>Gerando Playlist...</h4>
                            <p>{statusMessage}</p>
                        </div>
                    ) : (
                        <>
                            <div className="playlist-generator-body">
                                <div className="form-group">
                                    <label htmlFor="playlistNameGen">Nome da Playlist</label>
                                    <input id="playlistNameGen" type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} placeholder="Ex: Playlist da Manhã" />
                                </div>

                                <div className="form-group">
                                    <label>Pastas de Músicas</label>
                                    <div className="folder-selection-display">
                                        {musicFolders.length > 0 ? (
                                            <ul>{musicFolders.map(f => <li key={f.path}><Icon name="folder"/> {f.name}</li>)}</ul>
                                        ) : (
                                            <p className="no-folder-selected">Nenhuma pasta selecionada.</p>
                                        )}
                                        <div className="folder-selection-actions">
                                            <button onClick={() => setMusicFolderPaths([])} disabled={musicFolders.length === 0}>Limpar</button>
                                            <button onClick={() => setIsMusicSelectorOpen(true)}>Selecionar Pastas</button>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="form-group">
                                    <label>Pasta de Vinhetas (Opcional)</label>
                                     <div className="folder-selection-display">
                                        {vignetteFolder ? (
                                            <ul><li><Icon name="folder"/> {vignetteFolder.name}</li></ul>
                                        ) : (
                                            <p className="no-folder-selected">Nenhuma pasta selecionada.</p>
                                        )}
                                        <div className="folder-selection-actions">
                                            <button onClick={() => setVignetteFolderPath(null)} disabled={!vignetteFolder}>Limpar</button>
                                            <button onClick={() => setIsVignetteSelectorOpen(true)}>Selecionar Pasta</button>
                                        </div>
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>Vinheta de Abertura (Opcional)</label>
                                    <div className="folder-selection-display">
                                        {openingVignetteNode ? (
                                            <ul><li><Icon name="audio_file"/> {openingVignetteNode.name}</li></ul>
                                        ) : (
                                            <p className="no-folder-selected">Nenhuma vinheta selecionada.</p>
                                        )}
                                        <div className="folder-selection-actions">
                                            <button onClick={() => setOpeningVignettePath(null)} disabled={!openingVignetteNode}>Limpar</button>
                                            <button onClick={() => setIsOpeningVignetteSelectorOpen(true)}>Selecionar Vinheta</button>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="form-row">
                                    <div className="form-group">
                                        <label htmlFor="vignetteFreq">A cada X músicas, tocar uma vinheta</label>
                                        <input id="vignetteFreq" type="number" value={vignetteFrequency} onChange={e => setVignetteFrequency(parseInt(e.target.value, 10) || 1)} min="1" disabled={!vignetteFolderPath} />
                                    </div>
                                     <div className="form-group">
                                        <label htmlFor="playlistDuration">Duração Alvo da Playlist (em minutos)</label>
                                        <input id="playlistDuration" type="number" value={targetDurationMinutes} onChange={e => setTargetDurationMinutes(parseInt(e.target.value, 10) || 0)} min="0" />
                                    </div>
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
                                <button className="btn-confirm" onClick={handleGeneratePlaylist} disabled={musicFolderPaths.length === 0}>Gerar Playlist</button>
                            </div>
                        </>
                    )}
                </div>
            </div>
            {isMusicSelectorOpen && (
                <FolderSelector 
                    title="Selecione as Pastas de Músicas"
                    libraryTree={libraryTree}
                    onSelect={(paths) => setMusicFolderPaths(paths)}
                    onClose={() => setIsMusicSelectorOpen(false)}
                    allowMultiple={true}
                    selectedPaths={musicFolderPaths}
                />
            )}
             {isVignetteSelectorOpen && (
                <FolderSelector 
                    title="Selecione a Pasta de Vinhetas"
                    libraryTree={libraryTree}
                    onSelect={(paths) => setVignetteFolderPath(paths[0] || null)}
                    onClose={() => setIsVignetteSelectorOpen(false)}
                    allowMultiple={false}
                    selectedPaths={vignetteFolderPath ? [vignetteFolderPath] : []}
                />
            )}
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
        </>
    );
};
