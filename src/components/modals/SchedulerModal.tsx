import React, { useState, useRef } from 'react';
import { SchedulerEvent, LibraryTree, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, EventAction, EventBehavior, FileNode, BlocoComercialInteligenteEvent } from '../../types';
import { Icon } from '../Icon';
import { TimeInput } from './TimeInput';
import { ConfirmationModal } from './ConfirmationModal';
import { FileSelectorModal } from './FileSelectorModal';

export const SchedulerModal = ({
    isOpen,
    onClose,
    events,
    onSaveEvent,
    onDeleteEvent,
    libraryTree,
}: {
    isOpen: boolean;
    onClose: () => void;
    events: SchedulerEvent[];
    onSaveEvent: (event: SchedulerEvent) => void;
    onDeleteEvent: (id: string) => void;
    libraryTree: LibraryTree;
}) => {
    const [view, setView] = useState<'list' | 'form'>('list');
    const [currentEvent, setCurrentEvent] = useState<SchedulerEvent | null>(null);
    const [formKey, setFormKey] = useState(0);
    const playlistFileInputRef = useRef<HTMLInputElement>(null);
    const teaserFileInputRef = useRef<HTMLInputElement>(null);
    const [confirmation, setConfirmation] = useState<{ message: string, onConfirm: () => void } | null>(null);
    const [isFileSelectorOpen, setIsFileSelectorOpen] = useState(false);

    // FIX: Correctly get all folders, including nested ones, from the library tree.
    const getAllFolders = (tree: LibraryTree): FileNode[] => {
        const folders: FileNode[] = [];
        const traverse = (node: FileNode) => {
            if (node.type === 'folder') {
                folders.push(node);
                if (node.children) {
                    node.children.forEach(traverse);
                }
            }
        };
        for (const categoryContent of Object.values(tree)) {
            const nodes = Array.isArray(categoryContent) ? categoryContent : Object.values(categoryContent).flat();
            nodes.forEach(traverse);
        }
        return folders;
    };
    const musicFolders = getAllFolders(libraryTree);
    const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    const handleOpenForm = (event: SchedulerEvent | null) => {
        if (event) {
            setCurrentEvent(JSON.parse(JSON.stringify(event)));
        } else {
            const defaultEvent: SchedulerEvent = {
                id: '',
                name: 'Novo Evento',
                time: '12:00',
                days: [1, 2, 3, 4, 5],
                action: 'hora_certa',
                behavior: 'wait',
                enabled: true,
                repeatInterval: undefined,
                repeatUntil: undefined,
            };
            setCurrentEvent(defaultEvent);
        }
        setFormKey(k => k + 1);
        setView('form');
    };

    const handleSave = () => {
        if (currentEvent) {
            onSaveEvent(currentEvent);
        }
        setView('list');
        setCurrentEvent(null);
    };

    const handleCancel = () => {
        setView('list');
        setCurrentEvent(null);
    };

    const handleUpdateField = (field: string, value: any) => {
        if (currentEvent) {
             setCurrentEvent(prev => {
                if (!prev) return null;
                let newEvent = { ...prev, [field]: value } as SchedulerEvent;

                if (field === 'action') {
                    const newAction = value as EventAction;
                    
                    const wasPlaylistBased = prev.action === 'carregar_playlist' || prev.action === 'bloco_comercial';
                    const isPlaylistBased = newAction === 'carregar_playlist' || newAction === 'bloco_comercial';
                    const wasTeaserBased = prev.action === 'tocar_teaser_salvo';
                    const isTeaserBased = newAction === 'tocar_teaser_salvo';

                    if (prev.action === 'musica_aleatoria' && newAction !== 'musica_aleatoria') delete (newEvent as any).folderPath;
                    if (prev.action === 'tocar_audio_selecionado' && newAction !== 'tocar_audio_selecionado') delete (newEvent as any).filePath;
                    if (wasPlaylistBased && !isPlaylistBased) {
                        delete (newEvent as any).playlistName;
                        delete (newEvent as any).playlistContent;
                    }
                    if (prev.action === 'carregar_playlist' && newAction !== 'carregar_playlist') delete (newEvent as any).loadBehavior;
                    if(wasTeaserBased && !isTeaserBased) {
                        delete (newEvent as any).teaserName;
                        delete (newEvent as any).teaserContent;
                    }
                     if (prev.action === 'bloco_comercial_inteligente' && newAction !== 'bloco_comercial_inteligente') delete (newEvent as any).spotCount;
                    
                    if (newAction === 'musica_aleatoria' && prev.action !== 'musica_aleatoria') (newEvent as MusicaAleatoriaEvent).folderPath = musicFolders?.[0]?.path ?? '';
                    if (newAction === 'tocar_audio_selecionado' && prev.action !== 'tocar_audio_selecionado') (newEvent as TocarAudioSelecionadoEvent).filePath = '';
                    if (isPlaylistBased && !wasPlaylistBased) {
                        (newEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistName = '';
                        (newEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistContent = '';
                    }
                    if (newAction === 'carregar_playlist' && prev.action !== 'carregar_playlist') (newEvent as CarregarPlaylistEvent).loadBehavior = 'clear';
                    if (isTeaserBased && !wasTeaserBased) {
                        (newEvent as TocarTeaserSalvoEvent).teaserName = '';
                        (newEvent as TocarTeaserSalvoEvent).teaserContent = '';
                    }
                     if (newAction === 'bloco_comercial_inteligente' && prev.action !== 'bloco_comercial_inteligente') (newEvent as BlocoComercialInteligenteEvent).spotCount = 3;
                }
                if (field === 'repeatInterval' && (!value || value <= 0)) {
                    newEvent.repeatInterval = undefined;
                    newEvent.repeatUntil = undefined;
                }
                return newEvent;
            });
        }
    };

    const handleFileRead = async (file: File, validExtensions: string[], onRead: (name: string, content: string) => void) => {
        try {
            const content = await file.text();
            JSON.parse(content);
            onRead(file.name, content);
        } catch (err) {
            setConfirmation({ message: `Erro ao ler o arquivo. Verifique se é um arquivo ${validExtensions.join(', ')} válido.`, onConfirm: () => {} });
            console.error(err);
        }
    };

    const handlePlaylistFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        handleFileRead(file, ['.rpl'], (name, content) => {
            handleUpdateField('playlistName', name);
            handleUpdateField('playlistContent', content);
        });
        if (e.target) e.target.value = '';
    };

    const handleTeaserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        handleFileRead(file, ['.rtz'], (name, content) => {
            handleUpdateField('teaserName', name);
            handleUpdateField('teaserContent', content);
        });
        if (e.target) e.target.value = '';
    };
    
    const handleDayToggle = (dayIndex: number) => {
        if (!currentEvent) return;
        const newDays = currentEvent.days.includes(dayIndex)
            ? currentEvent.days.filter(d => d !== dayIndex)
            : [...currentEvent.days, dayIndex].sort();
        handleUpdateField('days', newDays);
    };
    
    const handleFileSelectedForEvent = (fileNode: FileNode) => {
        handleUpdateField('filePath', fileNode.path);
        const fileName = fileNode.name;
        handleUpdateField('name', `Tocar: ${fileName.substring(0, fileName.lastIndexOf('.')) || fileName}`);
    };

    if (!isOpen) return null;

    const renderActionName = (action: EventAction) => {
        const names: Record<EventAction, string> = {
            'hora_certa': 'Anunciar Hora Certa',
            'musica_aleatoria': 'Tocar Áudio Aleatório',
            'tocar_audio_selecionado': 'Tocar Áudio Específico',
            'temperatura': 'Anunciar Temperatura',
            'carregar_playlist': 'Carregar Playlist',
            'bloco_comercial': 'Bloco Comercial (de Playlist)',
            'voz_brasil': 'Voz do Brasil',
            'tocar_teaser_salvo': 'Tocar Teaser Salvo',
            'bloco_comercial_inteligente': 'Bloco Comercial (Inteligente)',
        };
        return names[action] || 'Ação Desconhecida';
    };

    return (
        <>
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content scheduler-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="calendar_month" /> {view === 'list' ? 'Agendador de Eventos' : 'Editar Evento'}</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                
                {view === 'list' ? (
                    <div className="scheduler-list-view">
                        <div className="scheduler-actions">
                            <button className="btn-add-new-event" onClick={() => handleOpenForm(null)}>
                                <Icon name="add_circle" /> Adicionar Novo Evento
                            </button>
                        </div>
                        <div className="scheduler-list-header">
                            <span>Evento</span>
                            <span>Ação</span>
                            <span>Controles</span>
                        </div>
                        <ul className="scheduler-event-list">
                            {events.length === 0 ? (
                                <p className="empty-folder-list">Nenhum evento agendado.</p>
                            ) : (
                                events.map(event => (
                                    <li key={event.id} className={`scheduled-event-item ${event.enabled ? '' : 'disabled'}`}>
                                        <div className="event-list-info">
                                            <strong className="event-list-name">{event.name}</strong>
                                            <span className="event-list-details">
                                                {event.time} &bull; {event.days.map(d => weekDays[d]).join(', ')}
                                                {event.repeatInterval && ` (a cada ${event.repeatInterval} min)`}
                                            </span>
                                        </div>
                                        <div className="event-list-action">{renderActionName(event.action)}</div>
                                        <div className="event-list-controls">
                                            <button className="btn-edit" onClick={() => handleOpenForm(event)}><Icon name="edit" /> Editar</button>
                                            <button className="btn-delete" onClick={() => onDeleteEvent(event.id)}><Icon name="delete" /> Excluir</button>
                                        </div>
                                    </li>
                                ))
                            )}
                        </ul>
                    </div>
                ) : (
                   currentEvent && (
                    <div className="scheduler-form-view" key={formKey}>
                        <div className="form-row">
                            <div className="form-group flex-2">
                                <label htmlFor="eventName">Nome do Evento</label>
                                <input type="text" id="eventName" value={currentEvent.name} onChange={e => handleUpdateField('name', e.target.value)} />
                            </div>
                            <TimeInput label="Horário de Início (HH:MM)" value={currentEvent.time} onChange={(newTime) => handleUpdateField('time', newTime)} />
                        </div>

                        <div className="form-group">
                            <label>Dias da Semana</label>
                            <div className="day-selector">
                                {weekDays.map((day, index) => (
                                    <button
                                        key={day}
                                        className={`day-btn ${currentEvent.days.includes(index) ? 'selected' : ''}`}
                                        onClick={() => handleDayToggle(index)}
                                    >
                                        {day}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="form-group">
                             <label htmlFor="eventAction">Ação</label>
                             <select id="eventAction" value={currentEvent.action} onChange={e => handleUpdateField('action', e.target.value as EventAction)}>
                                 <option value="bloco_comercial_inteligente">{renderActionName('bloco_comercial_inteligente')}</option>
                                 <option value="hora_certa">{renderActionName('hora_certa')}</option>
                                 <option value="musica_aleatoria">{renderActionName('musica_aleatoria')}</option>
                                 <option value="tocar_audio_selecionado">{renderActionName('tocar_audio_selecionado')}</option>
                                 <option value="carregar_playlist">{renderActionName('carregar_playlist')}</option>
                                 <option value="bloco_comercial">{renderActionName('bloco_comercial')}</option>
                                 <option value="tocar_teaser_salvo">{renderActionName('tocar_teaser_salvo')}</option>
                                 <option value="temperatura">{renderActionName('temperatura')}</option>
                                 <option value="voz_brasil">{renderActionName('voz_brasil')}</option>
                             </select>
                        </div>
                        
                        {currentEvent.action === 'musica_aleatoria' && (
                             <div className="form-group">
                                <label htmlFor="eventFolder">Pasta de Áudios</label>
                                 <select id="eventFolder" value={(currentEvent as MusicaAleatoriaEvent).folderPath || ''} onChange={e => handleUpdateField('folderPath', e.target.value)}>
                                     {musicFolders.map(folder => <option key={folder.path} value={folder.path}>{folder.name}</option>)}
                                 </select>
                            </div>
                        )}
                        
                        {currentEvent.action === 'tocar_audio_selecionado' && (
                            <div className="form-group">
                                <label>Áudio Selecionado</label>
                                <div className="selected-file-display">
                                    <Icon name="audio_file" />
                                    <span title={(currentEvent as TocarAudioSelecionadoEvent).filePath}>{(currentEvent as TocarAudioSelecionadoEvent).filePath?.split('/').pop() || 'Nenhum áudio selecionado'}</span>
                                    <button onClick={() => setIsFileSelectorOpen(true)}>Selecionar...</button>
                                </div>
                            </div>
                        )}

                        {(currentEvent.action === 'carregar_playlist' || currentEvent.action === 'bloco_comercial') && (
                            <div className="form-group repetition-group">
                                <label>Configurações da Playlist</label>
                                <input 
                                    type="file" 
                                    ref={playlistFileInputRef} 
                                    style={{ display: 'none' }} 
                                    accept=".rpl,application/json"
                                    onChange={handlePlaylistFileChange}
                                />
                                <button className="btn-select-playlist" onClick={() => playlistFileInputRef.current?.click()}><Icon name="upload_file"/> Selecionar Arquivo de Playlist (.rpl)</button>
                                {(currentEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistName && <p className="playlist-file-name">Arquivo: <strong>{(currentEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistName}</strong></p>}
                                
                                {currentEvent.action === 'carregar_playlist' && (
                                    <div className="radio-group" style={{marginTop: '12px'}}>
                                        <label>Comportamento ao Carregar:</label>
                                        <label><input type="radio" name="loadBehavior" value="clear" checked={(currentEvent as CarregarPlaylistEvent).loadBehavior === 'clear'} onChange={e => handleUpdateField('loadBehavior', 'clear')} /> Limpar playlist atual e carregar a nova</label>
                                        <label><input type="radio" name="loadBehavior" value="append" checked={(currentEvent as CarregarPlaylistEvent).loadBehavior === 'append'} onChange={e => handleUpdateField('loadBehavior', 'append')} /> Jogar para o final da playlist atual</label>
                                    </div>
                                )}
                            </div>
                        )}

                        {currentEvent.action === 'tocar_teaser_salvo' && (
                            <div className="form-group repetition-group">
                                <label>Configurações do Teaser</label>
                                <input 
                                    type="file" 
                                    ref={teaserFileInputRef} 
                                    style={{ display: 'none' }} 
                                    accept=".rtz,application/json"
                                    onChange={handleTeaserFileChange}
                                />
                                <button className="btn-select-playlist" onClick={() => teaserFileInputRef.current?.click()}><Icon name="movie"/> Selecionar Pré-ajuste de Teaser (.rtz)</button>
                                {(currentEvent as TocarTeaserSalvoEvent).teaserName && <p className="playlist-file-name">Arquivo: <strong>{(currentEvent as TocarTeaserSalvoEvent).teaserName}</strong></p>}
                            </div>
                        )}

                        {currentEvent.action === 'bloco_comercial_inteligente' && (
                            <div className="form-group repetition-group">
                                <label>Configurações do Bloco Inteligente</label>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label htmlFor="spotCount">Número de Spots a Inserir</label>
                                        <input
                                            id="spotCount"
                                            type="number"
                                            value={(currentEvent as BlocoComercialInteligenteEvent).spotCount || 3}
                                            onChange={(e) => handleUpdateField('spotCount', parseInt(e.target.value, 10) || 1)}
                                            min="1"
                                        />
                                    </div>
                                </div>
                                <p className="form-hint">O sistema selecionará spots de contratos ativos para preencher o bloco.</p>
                            </div>
                        )}
                        
                         <div className="form-group repetition-group">
                            <label className="checkbox-label">
                                <input type="checkbox" checked={!!currentEvent.repeatInterval && currentEvent.repeatInterval > 0} onChange={e => handleUpdateField('repeatInterval', e.target.checked ? 10 : undefined)} /> Repetir evento
                            </label>
                            {currentEvent.repeatInterval && currentEvent.repeatInterval > 0 && (
                                <div className="form-row">
                                    <div className="form-group">
                                        <label>A cada (minutos)</label>
                                        <input type="number" min="1" value={currentEvent.repeatInterval} onChange={e => handleUpdateField('repeatInterval', parseInt(e.target.value) || 1)} />
                                    </div>
                                    <TimeInput label="Até (HH:MM)" value={currentEvent.repeatUntil || '23:59'} onChange={(newTime) => handleUpdateField('repeatUntil', newTime)} />
                                </div>
                            )}
                        </div>

                        <div className="form-group">
                            <label>Comportamento ao Iniciar</label>
                            <div className="radio-group">
                                <label><input type="radio" name="behavior" value="interrupt" checked={currentEvent.behavior === 'interrupt'} onChange={e => handleUpdateField('behavior', e.target.value as EventBehavior)} /> No horário programado (interrompe atual, se houver)</label>
                                <label><input type="radio" name="behavior" value="wait" checked={currentEvent.behavior === 'wait'} onChange={e => handleUpdateField('behavior', e.target.value as EventBehavior)} /> Esperar música atual terminar (se estiver tocando)</label>
                            </div>
                        </div>
                        
                        <div className="form-group">
                             <label className="checkbox-label"><input type="checkbox" checked={currentEvent.enabled} onChange={e => handleUpdateField('enabled', e.target.checked)} /> Habilitado</label>
                        </div>
                    </div>
                   )
                )}

                <div className="modal-footer">
                     {view === 'list' ? (
                        <button className="btn-confirm" onClick={onClose}>Fechar</button>
                    ) : (
                        <>
                            <button className="btn-cancel" onClick={handleCancel}>Cancelar</button>
                            <button className="btn-confirm" onClick={handleSave}>Salvar Alterações</button>
                        </>
                    )}
                </div>
            </div>
        </div>
        {confirmation && (
            <ConfirmationModal
                isOpen={!!confirmation}
                title="Erro"
                message={confirmation.message}
                onConfirm={() => {
                    confirmation.onConfirm();
                    setConfirmation(null);
                }}
                onCancel={() => setConfirmation(null)}
                isAlert={true}
            />
        )}
        {isFileSelectorOpen && (
            <FileSelectorModal 
                isOpen={isFileSelectorOpen}
                onClose={() => setIsFileSelectorOpen(false)}
                libraryTree={libraryTree}
                onSelectFile={handleFileSelectedForEvent}
            />
        )}
        </>
    );
};
