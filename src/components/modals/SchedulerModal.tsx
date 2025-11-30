
import React, { useState, useMemo, useEffect } from 'react';
import { SchedulerEvent, LibraryTree, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, EventAction, EventBehavior, FileNode, BlocoComercialInteligenteEvent, TocarStreamAgendadoEvent } from '../../types';
import { Icon } from '../Icon';
import { TimeInput } from './TimeInput';
import { ConfirmationModal } from './ConfirmationModal';
import { FileSelectorModal } from './FileSelectorModal';
import { FolderSelectorModal } from './FolderSelectorModal';
import { FOLDER_CATEGORIES, getLocalDateString } from '../../utils';

const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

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
        'tocar_stream_agendado': 'Tocar Stream Ao Vivo',
    };
    return names[action] || 'Ação Desconhecida';
};

const EventListView = ({ events, onEdit, onDelete, onAddNew }: {
    events: SchedulerEvent[];
    onEdit: (event: SchedulerEvent) => void;
    onDelete: (id: string) => void;
    onAddNew: () => void;
}) => (
    <div className="scheduler-list-view">
        <div className="scheduler-actions">
            <button className="btn-add-new-event" onClick={onAddNew}>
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
                [...events].sort((a, b) => a.time.localeCompare(b.time)).map(event => (
                    <li key={event.id} className={`scheduled-event-item ${event.enabled ? '' : 'disabled'}`}>
                        <div className="event-list-info">
                            <strong className="event-list-name">{event.name}</strong>
                            <span className="event-list-details">
                                {event.runDate ? `${event.runDate.split('-').reverse().join('/')} às ${event.time}` : `${event.time} \u2022 ${event.days.map(d => weekDays[d]).join(', ')}`}
                                {event.repeatInterval && ` (a cada ${event.repeatInterval} min)`}
                            </span>
                        </div>
                        <div className="event-list-action">{renderActionName(event.action)}</div>
                        <div className="event-list-controls">
                            <button className="btn-edit" onClick={() => onEdit(event)}><Icon name="edit" /> Editar</button>
                            <button className="btn-delete" onClick={() => onDelete(event.id)}><Icon name="delete" /> Excluir</button>
                        </div>
                    </li>
                ))
            )}
        </ul>
    </div>
);

const EventFormView = ({
    currentEvent,
    onUpdateField,
    onDayToggle,
    libraryTree,
    onFileSelect,
    onFolderSelect,
    onPlaylistFileChange,
    onTeaserFileChange,
    playlistFileInputRef,
    teaserFileInputRef,
}: {
    currentEvent: SchedulerEvent;
    onUpdateField: (field: string, value: any) => void;
    onDayToggle: (dayIndex: number) => void;
    libraryTree: LibraryTree;
    onFileSelect: (fileNode: FileNode) => void;
    onFolderSelect: (folderPaths: string[]) => void;
    onPlaylistFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onTeaserFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    playlistFileInputRef: React.RefObject<HTMLInputElement>;
    teaserFileInputRef: React.RefObject<HTMLInputElement>;
}) => {
    const [isFileSelectorOpen, setIsFileSelectorOpen] = useState(false);
    const [isFolderSelectorOpen, setIsFolderSelectorOpen] = useState(false);
    
    const selectedFolderName = useMemo(() => {
        if (!currentEvent || currentEvent.action !== 'musica_aleatoria') return '';
        const path = (currentEvent as MusicaAleatoriaEvent).folderPath;
        if (!path) return '';
        return path.split('/').join(' / ');
    }, [currentEvent]);

    const audioSelectorLibraryTree = useMemo(() => {
        return libraryTree;
    }, [libraryTree]);

    return (
        <>
            <div className="scheduler-form-view">
                <div className="form-row">
                    <div className="form-group flex-2">
                        <label htmlFor="eventName">Nome do Evento</label>
                        <input type="text" id="eventName" value={currentEvent.name} onChange={e => onUpdateField('name', e.target.value)} />
                    </div>
                    <TimeInput label="Horário de Início (HH:MM)" value={currentEvent.time} onChange={(newTime) => onUpdateField('time', newTime)} />
                </div>
                
                <div className="form-row">
                    <div className="form-group">
                        <label className="checkbox-label">
                            <input type="checkbox" checked={!!currentEvent.runDate} onChange={e => onUpdateField('runDate', e.target.checked ? getLocalDateString(new Date()) : undefined)} /> Agendar para data específica
                        </label>
                         {currentEvent.runDate && <input type="date" value={currentEvent.runDate} onChange={e => onUpdateField('runDate', e.target.value)} />}
                    </div>
                    <div className="form-group">
                        <label className="checkbox-label">
                            <input type="checkbox" checked={!!currentEvent.endDate} onChange={e => onUpdateField('endDate', e.target.checked ? getLocalDateString(new Date()) : undefined)} /> Definir data de término
                        </label>
                        {currentEvent.endDate && <input type="date" value={currentEvent.endDate} onChange={e => onUpdateField('endDate', e.target.value)} />}
                    </div>
                </div>

                <div className={`form-group ${currentEvent.runDate ? 'disabled-section' : ''}`}>
                    <label>Dias da Semana</label>
                    <div className="day-selector">
                        {weekDays.map((day, index) => (
                            <button key={day} className={`day-btn ${currentEvent.days.includes(index) ? 'selected' : ''}`} onClick={() => onDayToggle(index)}>
                                {day}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="form-group">
                    <label htmlFor="eventAction">Ação</label>
                    <select id="eventAction" value={currentEvent.action} onChange={e => onUpdateField('action', e.target.value as EventAction)}>
                        <option value="tocar_stream_agendado">{renderActionName('tocar_stream_agendado')}</option>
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

                {currentEvent.action === 'tocar_stream_agendado' && (
                    <div className="form-group repetition-group">
                        <label>Configurações do Stream</label>
                        <div className="form-group">
                            <label>Nome do Stream</label>
                            <input type="text" value={(currentEvent as TocarStreamAgendadoEvent).streamName || ''} onChange={e => onUpdateField('streamName', e.target.value)} placeholder="Ex: Rádio Cidade Ao Vivo" />
                        </div>
                        <div className="form-group">
                            <label>URL do Stream</label>
                            <input type="text" value={(currentEvent as TocarStreamAgendadoEvent).streamUrl || ''} onChange={e => onUpdateField('streamUrl', e.target.value)} placeholder="http://servidor.com/stream.mp3" />
                             <p className="form-hint">Use a URL direta do stream (geralmente termina em .mp3, .aac, .m3u8).</p>
                        </div>
                        <div className="form-group">
                            <label>Duração (Minutos)</label>
                            <input type="number" min="0" value={(currentEvent as TocarStreamAgendadoEvent).duration || 0} onChange={e => onUpdateField('duration', parseInt(e.target.value) || 0)} />
                             <p className="form-hint">0 = Contínuo (Infinito). Defina para cortar automaticamente (ex: 60 min para A Voz do Brasil).</p>
                        </div>
                    </div>
                )}

                {currentEvent.action === 'musica_aleatoria' && (
                    <div className="form-group">
                        <label>Pasta de Áudios</label>
                        <div className="selected-file-display">
                            <Icon name="folder" />
                            <span title={selectedFolderName}>{selectedFolderName || 'Nenhuma pasta selecionada'}</span>
                            <button onClick={() => setIsFolderSelectorOpen(true)}>Selecionar...</button>
                        </div>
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
                        <input type="file" ref={playlistFileInputRef} style={{ display: 'none' }} accept=".rpl,application/json" onChange={onPlaylistFileChange}/>
                        <button className="btn-select-playlist" onClick={() => playlistFileInputRef.current?.click()}><Icon name="upload_file"/> Selecionar Arquivo de Playlist (.rpl)</button>
                        {(currentEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistName && <p className="playlist-file-name">Arquivo: <strong>{(currentEvent as CarregarPlaylistEvent | BlocoComercialEvent).playlistName}</strong></p>}
                        
                        {currentEvent.action === 'carregar_playlist' && (
                            <div className="radio-group" style={{marginTop: '12px'}}>
                                <label>Comportamento ao Carregar:</label>
                                <label><input type="radio" name="loadBehavior" value="clear" checked={(currentEvent as CarregarPlaylistEvent).loadBehavior === 'clear'} onChange={e => onUpdateField('loadBehavior', 'clear')} /> Limpar playlist atual e carregar a nova</label>
                                <label><input type="radio" name="loadBehavior" value="append" checked={(currentEvent as CarregarPlaylistEvent).loadBehavior === 'append'} onChange={e => onUpdateField('loadBehavior', 'append')} /> Jogar para o final da playlist atual</label>
                            </div>
                        )}
                    </div>
                )}

                {currentEvent.action === 'tocar_teaser_salvo' && (
                    <div className="form-group repetition-group">
                        <label>Configurações do Teaser</label>
                        <input type="file" ref={teaserFileInputRef} style={{ display: 'none' }} accept=".rtz,application/json" onChange={onTeaserFileChange} />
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
                                <input id="spotCount" type="number" value={(currentEvent as BlocoComercialInteligenteEvent).spotCount || 3} onChange={(e) => onUpdateField('spotCount', parseInt(e.target.value, 10) || 1)} min="1" />
                            </div>
                        </div>
                        <p className="form-hint">O sistema selecionará spots de contratos ativos para preencher o bloco.</p>
                    </div>
                )}
                
                <div className="form-group repetition-group">
                    <label className="checkbox-label">
                        <input type="checkbox" checked={!!currentEvent.repeatInterval && currentEvent.repeatInterval > 0} onChange={e => onUpdateField('repeatInterval', e.target.checked ? 10 : undefined)} /> Repetir evento
                    </label>
                    {currentEvent.repeatInterval && currentEvent.repeatInterval > 0 && (
                        <>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>A cada (minutos)</label>
                                    <input type="number" min="1" value={currentEvent.repeatInterval} onChange={e => onUpdateField('repeatInterval', parseInt(e.target.value) || 1)} />
                                </div>
                                <TimeInput label="Até (HH:MM)" value={currentEvent.repeatUntil || '23:59'} onChange={(newTime) => onUpdateField('repeatUntil', newTime)} />
                            </div>
                            <label className="checkbox-label" style={{ marginTop: '16px' }}>
                                <input
                                    type="checkbox"
                                    checked={currentEvent.strictTime || false}
                                    onChange={(e) => onUpdateField('strictTime', e.target.checked)}
                                />
                                Executar apenas dentro do horário programado
                            </label>
                            <p className="form-hint" style={{ paddingLeft: '24px', marginTop: '4px' }}>
                                Se marcado, o evento só será executado entre o "Horário de Início" e "Até".<br/>
                                Se desmarcado, ele continuará repetindo 24h nos dias selecionados (ideal para Hora Certa).
                            </p>
                        </>
                    )}
                </div>

                <div className="form-group">
                    <label>Comportamento ao Iniciar</label>
                    <div className="radio-group">
                        <label><input type="radio" name="behavior" value="interrupt" checked={currentEvent.behavior === 'interrupt'} onChange={e => onUpdateField('behavior', e.target.value as EventBehavior)} /> No horário programado (interrompe atual, se houver)</label>
                        <label><input type="radio" name="behavior" value="wait" checked={currentEvent.behavior === 'wait'} onChange={e => onUpdateField('behavior', e.target.value as EventBehavior)} /> Esperar música atual terminar (se estiver tocando)</label>
                    </div>
                </div>
                
                <div className="form-group">
                    <label className="checkbox-label"><input type="checkbox" checked={currentEvent.enabled} onChange={e => onUpdateField('enabled', e.target.checked)} /> Habilitado</label>
                </div>
            </div>

            {isFileSelectorOpen && (
                <FileSelectorModal isOpen={isFileSelectorOpen} onClose={() => setIsFileSelectorOpen(false)} libraryTree={audioSelectorLibraryTree} onSelectFile={onFileSelect} />
            )}
            {isFolderSelectorOpen && (
                <FolderSelectorModal isOpen={isFolderSelectorOpen} onClose={() => setIsFolderSelectorOpen(false)} libraryTree={libraryTree} onSelect={onFolderSelect} allowMultiple={false} title="Selecionar Pasta de Áudio" allowedCategories={FOLDER_CATEGORIES} />
            )}
        </>
    );
};
export const SchedulerModal = ({ isOpen, onClose, events, onSaveEvent, onDeleteEvent, libraryTree }: {
    isOpen: boolean;
    onClose: () => void;
    events: SchedulerEvent[];
    onSaveEvent: (event: SchedulerEvent) => void;
    onDeleteEvent: (id: string) => void;
    libraryTree: LibraryTree;
}) => {
    const [view, setView] = useState<'list' | 'form'>('list');
    const [currentEvent, setCurrentEvent] = useState<SchedulerEvent | null>(null);
    const playlistFileInputRef = React.useRef<HTMLInputElement>(null);
    const teaserFileInputRef = React.useRef<HTMLInputElement>(null);
    const [confirmation, setConfirmation] = useState<{ message: string, onConfirm: () => void } | null>(null);

    const handleOpenForm = (event: SchedulerEvent | null) => {
        if (event) {
            setCurrentEvent(JSON.parse(JSON.stringify(event)));
        } else {
            setCurrentEvent({
                id: '', name: 'Novo Evento', time: '12:00', days: [1, 2, 3, 4, 5],
                action: 'hora_certa', behavior: 'wait', enabled: true,
                repeatInterval: undefined, repeatUntil: undefined,
            });
        }
        setView('form');
    };

    const handleSave = () => {
        if (currentEvent) onSaveEvent(currentEvent);
        setView('list');
        setCurrentEvent(null);
    };

    const handleCancel = () => {
        setView('list');
        setCurrentEvent(null);
    };
    
    const handleUpdateField = (field: string, value: any) => {
        if (!currentEvent) return;
        setCurrentEvent(prev => {
            if (!prev) return null;
            let newEvent = { ...prev, [field]: value } as SchedulerEvent;

            if (field === 'action') {
                // Reset specific fields when action changes to avoid keeping irrelevant data
                const newAction = value as EventAction;
                const base: Partial<SchedulerEvent> = { ...newEvent };
                delete (base as any).folderPath;
                delete (base as any).filePath;
                delete (base as any).playlistName;
                delete (base as any).playlistContent;
                delete (base as any).loadBehavior;
                delete (base as any).teaserName;
                delete (base as any).teaserContent;
                delete (base as any).spotCount;
                delete (base as any).streamName;
                delete (base as any).streamUrl;
                delete (base as any).duration;
                newEvent = base as SchedulerEvent;

                if (newAction === 'musica_aleatoria') (newEvent as MusicaAleatoriaEvent).folderPath = '';
                if (newAction === 'tocar_audio_selecionado') (newEvent as TocarAudioSelecionadoEvent).filePath = '';
                if (newAction === 'carregar_playlist') {
                    (newEvent as CarregarPlaylistEvent).playlistName = '';
                    (newEvent as CarregarPlaylistEvent).playlistContent = '';
                    (newEvent as CarregarPlaylistEvent).loadBehavior = 'clear';
                }
                 if (newAction === 'bloco_comercial') {
                    (newEvent as BlocoComercialEvent).playlistName = '';
                    (newEvent as BlocoComercialEvent).playlistContent = '';
                }
                if (newAction === 'tocar_teaser_salvo') {
                    (newEvent as TocarTeaserSalvoEvent).teaserName = '';
                    (newEvent as TocarTeaserSalvoEvent).teaserContent = '';
                }
                if (newAction === 'bloco_comercial_inteligente') (newEvent as BlocoComercialInteligenteEvent).spotCount = 3;
                if (newAction === 'tocar_stream_agendado') {
                    (newEvent as TocarStreamAgendadoEvent).streamName = '';
                    (newEvent as TocarStreamAgendadoEvent).streamUrl = '';
                    (newEvent as TocarStreamAgendadoEvent).duration = 0;
                }
            }
            if (field === 'repeatInterval' && (!value || value <= 0)) {
                newEvent.repeatInterval = undefined;
                newEvent.repeatUntil = undefined;
            }
            return newEvent;
        });
    };

    const handleFileRead = async (file: File, onRead: (name: string, content: string) => void) => {
        try {
            const content = await file.text();
            JSON.parse(content);
            onRead(file.name, content);
        } catch (err) {
            setConfirmation({ message: `Erro ao ler o arquivo.`, onConfirm: () => {} });
        }
    };

    const handlePlaylistFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            handleFileRead(e.target.files[0], (name, content) => {
                handleUpdateField('playlistName', name);
                handleUpdateField('playlistContent', content);
            });
            e.target.value = '';
        }
    };

    const handleTeaserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            handleFileRead(e.target.files[0], (name, content) => {
                handleUpdateField('teaserName', name);
                handleUpdateField('teaserContent', content);
            });
            e.target.value = '';
        }
    };
    
    const handleDayToggle = (dayIndex: number) => {
        if (!currentEvent) return;
        const days = currentEvent.days;
        const newDays = days.includes(dayIndex) ? days.filter(d => d !== dayIndex) : [...days, dayIndex].sort();
        handleUpdateField('days', newDays);
    };
    
    const handleFileSelectedForEvent = (fileNode: FileNode) => {
        handleUpdateField('filePath', fileNode.path);
        const fileName = fileNode.name;
        handleUpdateField('name', `Tocar: ${fileName.substring(0, fileName.lastIndexOf('.')) || fileName}`);
    };
    
    const handleFolderSelectedForEvent = (folderPaths: string[]) => {
        if (folderPaths.length > 0) {
            handleUpdateField('folderPath', folderPaths[0]);
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content scheduler-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h3><Icon name="calendar_month" /> {view === 'list' ? 'Agendador de Eventos' : 'Editar Evento'}</h3>
                        <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                    </div>
                    
                    {view === 'list' ? (
                        <EventListView events={events} onEdit={handleOpenForm} onDelete={onDeleteEvent} onAddNew={() => handleOpenForm(null)} />
                    ) : currentEvent ? (
                        <EventFormView
                            currentEvent={currentEvent}
                            onUpdateField={handleUpdateField}
                            onDayToggle={handleDayToggle}
                            libraryTree={libraryTree}
                            onFileSelect={handleFileSelectedForEvent}
                            onFolderSelect={handleFolderSelectedForEvent}
                            onPlaylistFileChange={handlePlaylistFileChange}
                            onTeaserFileChange={handleTeaserFileChange}
                            playlistFileInputRef={playlistFileInputRef}
                            teaserFileInputRef={teaserFileInputRef}
                        />
                    ) : null}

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
                <ConfirmationModal isOpen={!!confirmation} title="Erro" message={confirmation.message} onConfirm={() => setConfirmation(null)} onCancel={() => setConfirmation(null)} isAlert={true} />
            )}
        </>
    );
};
