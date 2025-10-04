import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from 'react';

import { PlaylistItem, LibraryTree, SchedulerEvent, Encoder, FadeSettings, TeaserConfig, ConfirmationState, ContextMenuState, FileNode, CartPadType, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, TickerModule, TickerItem, RepetitionRules, LayoutMode, MusicSubcategories, PlaybackLogEntry, CoPilotModalConfig, RadioProgram, DSPSettings, CommercialContract, BlocoComercialInteligenteEvent, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent } from './types';
import { normPath, getAudioDuration, VIGNETTE_CATEGORIES, findNodeByPath, flattenFolder, formatDuration, VOZ_DO_BRASIL_STREAM_URLS, VOZ_DO_BRASIL_DURATION_SECONDS, CARTWALL_KEYS, CARTWALL_COLORS, AUDIO_EXTENSIONS, FOLDER_CATEGORIES, buildTreeFromHandle, stripFileObjects, extractMetadataFromPath, getTitleFromFileName, getArtistsFromString, getLocalDateString } from './utils';
import { useScheduler, useHeaderInfo } from './hooks';
import * as db from './db';

import { Header } from './components/Header';
import { Library } from './components/Library';
import { Playlist } from './components/Playlist';
import { Player, PlayerTimers } from './components/Player';
import { Cartwall } from './components/Cartwall';
import { MicControls } from './components/MicControls';
import { Ticker } from './components/Ticker';

import { Icon } from './components/Icon';
import { ContextMenu } from './components/modals/ContextMenu';
import { ConfirmationModal } from './components/modals/ConfirmationModal';
import { InsertVignettesModal } from './components/modals/InsertVignettesModal';
import { SchedulerModal } from './components/modals/SchedulerModal';
import { OptionsModal } from './components/modals/OptionsModal';
import { FadeOptionsModal } from './components/modals/FadeOptionsModal';
import { TransmissaoModal } from './components/modals/TransmissaoModal';
import { PlaylistGeneratorModal } from './components/modals/PlaylistGeneratorModal';
import { TeaserModal } from './components/modals/TeaserModal';
import { InsertStreamModal } from './components/modals/InsertStreamModal';
import { TickerOptionsModal } from './components/modals/TickerOptionsModal';
import { RepetitionRulesModal } from './components/modals/RepetitionRulesModal';
import { CategorySelectionModal } from './components/modals/CategorySelectionModal';
import { LayoutModal } from './components/modals/LayoutModal';
import { ReportsModal } from './components/modals/ReportsModal';
import { SubcategoryModal } from './components/modals/SubcategoryModal';
import { CoPilotModal } from './components/modals/CoPilotModal';
import { RadioProgramModal } from './components/modals/RadioProgramModal';
import { AILogsModal } from './components/modals/AILogsModal';
import { DSPModal } from './components/modals/DSPModal';
import { CommercialContractModal } from './components/modals/CommercialContractModal';
import { RecordingModal } from './components/modals/RecordingModal';


// --- Library Manager Modal Component ---
const LibraryManagerModal = ({
    isOpen,
    onClose,
    categorizedHandles,
    onAddFolder,
    onRemoveFolder,
} : {
    isOpen: boolean,
    onClose: () => void,
    categorizedHandles: Map<string, FileSystemDirectoryHandle[]>,
    onAddFolder: (category: string) => Promise<void>,
    onRemoveFolder: (category: string, handle: FileSystemDirectoryHandle) => Promise<void>,
}) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal manage-library" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3><Icon name="folder_managed" /> Gerenciar Biblioteca</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close" /></button>
                </div>
                <div className="library-manager-body">
                    <ul className="library-manager-list">
                        {FOLDER_CATEGORIES.map(category => {
                            const handles = categorizedHandles.get(category) || [];
                            return (
                                <li key={category} className="library-manager-item">
                                    <div className="item-header">
                                        <h4 className="item-title">{category}</h4>
                                        <button className="btn-add-folder" onClick={() => onAddFolder(category)}>
                                            <Icon name="add" style={{ fontSize: '18px' }}/> Adicionar Pasta
                                        </button>
                                    </div>
                                    {handles.length > 0 ? (
                                        <ul className="connected-folder-list">
                                            {handles.map(handle => (
                                                <li key={handle.name} className="connected-folder-item">
                                                    <span className="folder-path" title={handle.name}>{handle.name}</span>
                                                    <button className="btn-remove-folder" onClick={() => onRemoveFolder(category, handle)}>
                                                        <Icon name="close" style={{ fontSize: '16px' }}/> Remover
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="no-folders-note">Nenhuma pasta conectada.</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <div className="modal-footer">
                    <button className="btn-confirm" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
};

const DEFAULT_TICKER_MODULES: TickerModule[] = [
    { id: 'onAir', label: 'Música no Ar', enabled: true },
    { id: 'upNext', label: 'Próxima Música', enabled: true },
    { id: 'weather', label: 'Clima e Temperatura', enabled: true },
    { id: 'rss', label: 'Notícias (RSS)', enabled: false },
    { id: 'currencies', label: 'Cotação de Moedas', enabled: false },
];

const DEFAULT_DSP_SETTINGS: DSPSettings = {
    eq: {
        enabled: false,
        bands: { '32': 0, '64': 0, '125': 0, '250': 0, '500': 0, '1000': 0, '2000': 0, '4000': 0, '8000': 0, '16000': 0 },
        preset: 'Flat',
    },
    compressor: {
        enabled: false,
        threshold: -24,
        knee: 30,
        ratio: 12,
        attack: 0.003,
        release: 0.25,
    },
};

const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];


// Helper function for Electron fallback
const toFileURL = (filePath: string): string | null => {
    if (!filePath || typeof filePath !== 'string') return null;
    if (typeof window !== 'undefined' && (window as any).electron) {
        return `file://${filePath}`;
    }
    return null;
};


export const App = () => {
    const [isLoading, setIsLoading] = useState(true);
    // NOVO: Flag para previnir salvamento de dados caso o carregamento inicial falhe.
    const [isLoadSuccessful, setIsLoadSuccessful] = useState(false);
    const [libraryLoadError, setLibraryLoadError] = useState<Error | null>(null);
    const [activeTheme, setActiveTheme] = useState('dark-theme');
    const [layoutMode, setLayoutMode] = useState<LayoutMode>('default');
    const [libraryTree, setLibraryTree] = useState<LibraryTree>({});
    const [categorizedHandles, setCategorizedHandles] = useState<Map<string, FileSystemDirectoryHandle[]>>(new Map());
    const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
    const [currentTrackIndex, setCurrentTrackIndex] = useState(-1);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [autoPlay, setAutoPlay] = useState(false);
    const [repeatMode, setRepeatMode] = useState<'off' | 'one' | 'all'>('off');
    const [playedTracks, setPlayedTracks] = useState<Set<string>>(new Set());
    
    // Modal States
    const [isVignetteModalOpen, setIsVignetteModalOpen] = useState(false);
    const [isSchedulerModalOpen, setIsSchedulerModalOpen] = useState(false);
    const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false);
    const [isLayoutModalOpen, setIsLayoutModalOpen] = useState(false);
    const [isFadeOptionsModalOpen, setIsFadeOptionsModalOpen] = useState(false);
    const [isTransmissaoModalOpen, setIsTransmissaoModalOpen] = useState(false);
    const [isGeneratorModalOpen, setIsGeneratorModalOpen] = useState(false);
    const [isTeaserModalOpen, setIsTeaserModalOpen] = useState(false);
    const [isStreamModalOpen, setIsStreamModalOpen] = useState(false);
    const [isLibraryManagerOpen, setIsLibraryManagerOpen] = useState(false);
    const [isTickerOptionsModalOpen, setIsTickerOptionsModalOpen] = useState(false);
    const [isRepetitionRulesModalOpen, setIsRepetitionRulesModalOpen] = useState(false);
    const [isCategorySelectionOpen, setIsCategorySelectionOpen] = useState(false);
    const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
    const [isSubcategoryModalOpen, setIsSubcategoryModalOpen] = useState(false);
    const [coPilotModalConfig, setCoPilotModalConfig] = useState<CoPilotModalConfig | null>(null);
    const [isRadioProgramModalOpen, setIsRadioProgramModalOpen] = useState(false);
    const [isAILogsModalOpen, setIsAILogsModalOpen] = useState(false);
    const [isDSPModalOpen, setIsDSPModalOpen] = useState(false);
    const [isCommercialContractModalOpen, setIsCommercialContractModalOpen] = useState(false);
    const [isRecordingModalOpen, setIsRecordingModalOpen] = useState(false);

    // Data and Config States
    const [schedulerEvents, setSchedulerEvents] = useState<SchedulerEvent[]>([]);
    const [schedulerLastRan, setSchedulerLastRan] = useState<Record<string, number>>({});
    const [encoders, setEncoders] = useState<Encoder[]>([]);
    const [openWeatherApiKey, setOpenWeatherApiKey] = useState('646c68dc178a72ff1dc7582ad7ab94cd');
    const [geminiApiKey, setGeminiApiKey] = useState('');
    const [exchangeRateApiKey, setExchangeRateApiKey] = useState('');
    const [fadeSettings, setFadeSettings] = useState<FadeSettings>({ 
        enabled: true, 
        overlap: 6, 
        fadeOut: 3, 
        minDuration: 15,
        musicToJingleFade: false,
        jingleSilenceThreshold: -40,
        maxSilenceDuration: 2.0,
        emergencyFadeOut: 1.5,
        jingleAnalysisWindow: 10,
    });
    const [dspSettings, setDspSettings] = useState<DSPSettings>(DEFAULT_DSP_SETTINGS);
    const [repetitionRules, setRepetitionRules] = useState<RepetitionRules>({
        enabled: false,
        repeatArtistEnabled: true,
        repeatArtistMinutes: 180,
        repeatTrackEnabled: true,
        repeatTrackMinutes: 240,
        repeatAlbumEnabled: true,
        repeatAlbumMinutes: 120,
        compareAlbumsSameArtistOnly: true,
    });
    const [cartPads, setCartPads] = useState<CartPadType[]>(() =>
        Array.from({ length: 16 }, (_, i) => ({
            num: i + 1, key: CARTWALL_KEYS[i] || '', name: `Pad ${i + 1}`, file: null, path: null, isPlaying: false,
            totalDuration: 0, currentTime: 0, color: CARTWALL_COLORS[i % CARTWALL_COLORS.length], isOffline: false,
        }))
    );
    const [cartObjectUrls, setCartObjectUrls] = useState<Record<number, string>>({});
    
    // UI Interaction States
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [confirmation, setConfirmation] = useState<ConfirmationState | null>(null);
    // *** SOLUÇÃO DEFINITIVA: O estado do menu aberto é movido para cá ***
    const [openMenu, setOpenMenu] = useState<string | null>(null);

    // Ticker State
    const [tickerModules, setTickerModules] = useState<TickerModule[]>(DEFAULT_TICKER_MODULES);
    const [tickerItems, setTickerItems] = useState<TickerItem[]>([]);
    const [rssFeedUrl, setRssFeedUrl] = useState('');
    const [rssHeadlines, setRssHeadlines] = useState<string[]>([]);
    const [currentRssIndex, setCurrentRssIndex] = useState(0);
    const [currencyRates, setCurrencyRates] = useState<string>('');

    // Mic and Ducking State
    const [isMicActive, setIsMicActive] = useState(false);
    const [isDucking, setIsDucking] = useState(false);
    const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
    const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedInput, setSelectedInput] = useState<string>('');
    const [selectedOutput, setSelectedOutput] = useState<string>('');
    const [monitoringEnabled, setMonitoringEnabled] = useState(true);
    const [duckingEnabled, setDuckingEnabled] = useState(true);
    const [compressorEnabled, setCompressorEnabled] = useState(true);
    const [duckingVolume, setDuckingVolume] = useState<number>(0.1);

    // Voz do Brasil State
    const [isVozBrasilActive, setIsVozBrasilActive] = useState(false);
    const [vozBrasilRemainingTime, setVozBrasilRemainingTime] = useState(0);

    const [categoryForSubcategorization, setCategoryForSubcategorization] = useState<string | null>(null);
    const [folderSubcategoryMap, setFolderSubcategoryMap] = useState<Record<string, string>>({});
    
    const [isBroadcasting, setIsBroadcasting] = useState(false);

    const [radioPrograms, setRadioPrograms] = useState<RadioProgram[]>([]);
    const [commercialContracts, setCommercialContracts] = useState<CommercialContract[]>([]);
    const [currentProgramName, setCurrentProgramName] = useState<string | null>(null);
    // NOVO: Estado para evitar condição de corrida na resolução de eventos
    const [isResolvingEvent, setIsResolvingEvent] = useState(false);

    const currentTrack = playlist[currentTrackIndex] || null;

    // --- Refs ---
    const appContainerRef = useRef<HTMLDivElement>(null);
    const playlistLoadInputRef = useRef<HTMLInputElement>(null);
    const cartAudioRefs = useRef<(HTMLAudioElement | null)[]>([]);
    const micStreamRef = useRef<MediaStream | null>(null);
    const cartObjectUrlsRef = useRef(cartObjectUrls);
    cartObjectUrlsRef.current = cartObjectUrls;

    const audioRefA = useRef<HTMLAudioElement>(null);
    const audioRefB = useRef<HTMLAudioElement>(null);
    const playerPathRefA = useRef<string | null>(null);
    const playerPathRefB = useRef<string | null>(null);
    const activePlayerRef = useRef<'a' | 'b'>('a');
    // FIX: Renamed to isChangingTrackRef and will be used to prevent race conditions during ALL track changes.
    const isChangingTrackRef = useRef(false);
    
    const silenceDetectionRef = useRef<{
        isMonitoring: boolean;
        silenceStartTime: number | null;
        audioBuffer: Float32Array | null;
    }>({
        isMonitoring: false,
        silenceStartTime: null,
        audioBuffer: null,
    });

    const vozBrasilAudioRef = useRef<HTMLAudioElement>(null);
    const vozBrasilTimerRef = useRef<number | null>(null);
    const preVozBrasilStateRef = useRef({ wasPlaying: false, trackIndex: -1 });

    const audioContextRef = useRef<AudioContext | null>(null);
    const masterAnalyserNodeRef = useRef<AnalyserNode | null>(null);
    
    const playerSourceNodeRefA = useRef<MediaElementAudioSourceNode | null>(null);
    const playerSourceNodeRefB = useRef<MediaElementAudioSourceNode | null>(null);
    const cartSourceNodeRefs = useRef<(MediaElementAudioSourceNode | null)[]>([]);
    const vozBrasilSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
    const micSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    
    const broadcastMixBusRef = useRef<GainNode | null>(null);
    const monitorMixBusRef = useRef<GainNode | null>(null);
    
    const stereoToMonoMixerRef = useRef<GainNode | null>(null);

    const monitorPlayerGainNodeRefA = useRef<GainNode | null>(null);
    const monitorPlayerGainNodeRefB = useRef<GainNode | null>(null);
    const monitorCartwallGainNodeRef = useRef<GainNode | null>(null);
    const monitorVozBrasilGainNodeRef = useRef<GainNode | null>(null);

    const micCompressorNodeRef = useRef<DynamicsCompressorNode | null>(null);
    const micMonitorGainNodeRef = useRef<GainNode | null>(null);

    // --- NEW: DSP CHAIN REFS ---
    const dspChainInNodeRef = useRef<GainNode | null>(null);
    const eqFilterNodesRef = useRef<BiquadFilterNode[]>([]);
    const dspCompressorNodeRef = useRef<DynamicsCompressorNode | null>(null);
    const dspChainOutNodeRef = useRef<GainNode | null>(null);
    const recordingDestinationNodeRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    
    const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
    
    const { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation } = useHeaderInfo({ openWeatherApiKey });
    
    // *** CORREÇÃO: Lógica para fechar o menu ao clicar fora do componente ***
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            // Ignora cliques nos botões que abrem os menus, pois eles têm sua própria lógica de toggle.
            if (target.closest('.btn-playlist-action')) {
                return;
            }
            // Ignora cliques dentro do conteúdo do menu dropdown.
            if (target.closest('.dropdown-content')) {
                return;
            }
            // Se o clique for fora de ambos, fecha o menu.
            setOpenMenu(null);
        };

        // Adiciona o listener apenas quando um menu está aberto.
        if (openMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        // Função de limpeza para remover o listener.
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [openMenu]);

    useEffect(() => {
        // This effect handles sending metadata to the streaming server.
        if (window.electron?.updateMetadata && isBroadcasting) {
            const activeEncoder = encoders.find(e => e.enabled);
            const stationName = activeEncoder?.stationName || "ROADIC Automation Radio";
            
            const metadataString = currentTrack ? `${currentTrack.artist || ''} - ${getTitleFromFileName(currentTrack.name)}`.replace(/^- /,'') : stationName;
            
            window.electron.updateMetadata(metadataString);
        }
    }, [currentTrack, isBroadcasting, encoders]);

    // FIX: Moved ensureAudioContext declaration before its first use.
    const ensureAudioContext = useCallback(() => {
        if (audioContextRef.current) {
            if (audioContextRef.current.state === 'suspended') {
                audioContextRef.current.resume();
            }
            return;
        }
    
        console.log("Initializing AudioContext with DSP chain.");
        const context = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 44100 });
        audioContextRef.current = context;

        const dspChainIn = context.createGain();
        dspChainInNodeRef.current = dspChainIn;

        eqFilterNodesRef.current = [];
        let lastNode: AudioNode = dspChainIn;
        EQ_BANDS.forEach((freq, i) => {
            const filter = context.createBiquadFilter();
            filter.type = i === 0 ? 'lowshelf' : (i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking');
            filter.frequency.value = freq;
            filter.Q.value = 1.41;
            filter.gain.value = 0;
            lastNode.connect(filter);
            lastNode = filter;
            eqFilterNodesRef.current.push(filter);
        });

        const dspCompressor = context.createDynamicsCompressor();
        dspCompressorNodeRef.current = dspCompressor;
        lastNode.connect(dspCompressor);
        
        const dspChainOut = context.createGain();
        dspChainOutNodeRef.current = dspChainOut;
        dspCompressor.connect(dspChainOut);
    
        const broadcastMixBus = context.createGain();
        broadcastMixBus.gain.value = 1.0;
        broadcastMixBusRef.current = broadcastMixBus;
        
        // Create a destination node for recording the broadcast mix
        const recordingDestination = context.createMediaStreamDestination();
        broadcastMixBus.connect(recordingDestination);
        recordingDestinationNodeRef.current = recordingDestination;

        const stereoToMonoMixer = context.createGain();
        stereoToMonoMixerRef.current = stereoToMonoMixer;
        dspChainOut.connect(stereoToMonoMixer);
        stereoToMonoMixer.connect(broadcastMixBus);


        const monitorMixBus = context.createGain();
        monitorMixBus.gain.value = 1.0;
        monitorMixBusRef.current = monitorMixBus;
        dspChainOut.connect(monitorMixBus);
        monitorMixBus.connect(context.destination);
    
        const mutedGain = context.createGain();
        mutedGain.gain.value = 0.0;
        broadcastMixBus.connect(mutedGain);
        mutedGain.connect(context.destination);
    
        const masterAnalyser = context.createAnalyser();
        masterAnalyser.smoothingTimeConstant = 0.8;
        masterAnalyser.fftSize = 256;
        masterAnalyserNodeRef.current = masterAnalyser;
        broadcastMixBus.connect(masterAnalyser);
    
        const micCompressor = context.createDynamicsCompressor();
        micCompressor.threshold.setValueAtTime(-50, context.currentTime);
        micCompressor.knee.setValueAtTime(40, context.currentTime);
        micCompressor.ratio.setValueAtTime(12, context.currentTime);
        micCompressor.attack.setValueAtTime(0, context.currentTime);
        micCompressor.release.setValueAtTime(0.25, context.currentTime);
        micCompressorNodeRef.current = micCompressor;

        const micMonitorGain = context.createGain();
        micMonitorGain.gain.value = 0.0;
        micMonitorGainNodeRef.current = micMonitorGain;
        micMonitorGain.connect(monitorMixBus);
    
        const setupSource = (audioEl: HTMLAudioElement, sourceRef: React.MutableRefObject<MediaElementAudioSourceNode | null>, gainNodeRef: React.MutableRefObject<GainNode | null>) => {
            if (!audioEl || sourceRef.current) return;
            const source = context.createMediaElementSource(audioEl);
            sourceRef.current = source;
            const gainNode = context.createGain();
            gainNodeRef.current = gainNode;
            source.connect(gainNode);
            gainNode.connect(dspChainIn);
        };
    
        setupSource(audioRefA.current!, playerSourceNodeRefA, monitorPlayerGainNodeRefA);
        setupSource(audioRefB.current!, playerSourceNodeRefB, monitorPlayerGainNodeRefB);
        setupSource(vozBrasilAudioRef.current!, vozBrasilSourceNodeRef, monitorVozBrasilGainNodeRef);
    
        const cartwallGain = context.createGain();
        monitorCartwallGainNodeRef.current = cartwallGain;
        cartwallGain.connect(dspChainIn);
    
        cartAudioRefs.current.forEach((audioEl, index) => {
            if (audioEl && !cartSourceNodeRefs.current[index]) {
                try {
                    const source = context.createMediaElementSource(audioEl);
                    cartSourceNodeRefs.current[index] = source;
                    source.connect(cartwallGain);
                } catch (e) {
                     if (!(e instanceof DOMException && e.name === 'InvalidStateError')) {
                        console.error("Error creating cartwall source:", e);
                    }
                }
            }
        });
    }, []);

    // FIX: Moved player control callbacks before useScheduler hook.
    const handleStop = useCallback(() => {
        if ('speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
        setIsPlaying(false);
        setAutoPlay(false);
        if (audioRefA.current) { audioRefA.current.pause(); audioRefA.current.currentTime = 0; }
        if (audioRefB.current) { audioRefB.current.pause(); audioRefB.current.currentTime = 0; }
        setCurrentTrackIndex(-1);
        isChangingTrackRef.current = false; // Ensure lock is released on stop.
        setPlayedTracks(new Set());
        // FIX: Reset timer state on stop to prevent stale data on next play.
        setCurrentTime(0);
        setDuration(0);
    }, []);
    
    const handleSeek = useCallback((time: number) => {
        const audio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (audio && isFinite(audio.duration)) {
            audio.currentTime = time;
        }
    }, []);

    const onToggleRepeatAll = useCallback(() => {
        setRepeatMode(prev => prev === 'all' ? 'off' : 'all');
    }, []);

    const onToggleRepeatOne = useCallback(() => {
        setRepeatMode(prev => prev === 'one' ? 'off' : 'all');
    }, []);

    const handleNextTrack = useCallback(async (isManualSkip = false) => {
        if (isChangingTrackRef.current && !isManualSkip) {
            console.log("[Transition] Bloqueando handleNextTrack pois uma transição já está em andamento.");
            return;
        }
        isChangingTrackRef.current = true; // Set lock for all track changes.
        
        if (isManualSkip) {
            console.log("[Transition] Pulo manual, limpando valores de ganho agendados.");
            // No need to reset lock here, playTrack will do it.
            const context = audioContextRef.current;
            if (context) {
                const now = context.currentTime;
                monitorPlayerGainNodeRefA.current?.gain.cancelScheduledValues(now);
                monitorPlayerGainNodeRefB.current?.gain.cancelScheduledValues(now);
                const targetVolume = isDucking && duckingEnabled ? duckingVolume : volume;
                if (monitorPlayerGainNodeRefA.current) monitorPlayerGainNodeRefA.current.gain.setValueAtTime(targetVolume, now);
                if (monitorPlayerGainNodeRefB.current) monitorPlayerGainNodeRefB.current.gain.setValueAtTime(targetVolume, now);
            }
        }
    
        const finishedTrack = playlist[currentTrackIndex];
    
        if (finishedTrack && finishedTrack.contractId) {
            const contract = await db.getCommercialContract(finishedTrack.contractId);
            if (contract) {
                contract.currentInsertions += 1;
                await db.saveCommercialContract(contract);
                setCommercialContracts(prev => prev.map(c => c.id === contract.id ? contract : c));
            }
        }
        
        if (!finishedTrack && currentTrackIndex !== -1) {
            handleStop();
            return;
        }
    
        const actualFinishedTrackIndex = finishedTrack ? playlist.findIndex(p => p.id === finishedTrack.id) : -1;
        
        if (finishedTrack && actualFinishedTrackIndex === -1) {
            console.warn(`[Player] Track ${finishedTrack.name} finished but was not found. Stopping.`);
            handleStop();
            return;
        }
    
        const newPlayedTracks = finishedTrack ? new Set(playedTracks).add(finishedTrack.id) : new Set(playedTracks);
        const shouldRemoveFinishedTrack = finishedTrack?.transient === true || finishedTrack?.isSnippet === true;
        
        const futurePlaylist = shouldRemoveFinishedTrack 
            ? playlist.filter(p => p.id !== finishedTrack.id) 
            : playlist;
            
        let searchStartIndex;
        if (shouldRemoveFinishedTrack) {
            searchStartIndex = actualFinishedTrackIndex;
        } else {
            searchStartIndex = actualFinishedTrackIndex + 1;
        }
    
        let nextIndex = -1;
        for (let i = searchStartIndex; i < futurePlaylist.length; i++) {
            const item = futurePlaylist[i];
            if (!newPlayedTracks.has(item.id) && !item.isOffline && !item.isDuplicate) {
                nextIndex = i;
                break;
            }
        }
    
        if (nextIndex === -1) {
            if (repeatMode === 'all' && futurePlaylist.length > 0) {
                const playlistForRepeat = futurePlaylist.filter(p => !p.transient && !p.isSnippet);
                const firstPlayableOnRepeat = playlistForRepeat.findIndex(item => !item.isOffline && !item.isDuplicate);
    
                if (firstPlayableOnRepeat !== -1) {
                    setPlaylist(playlistForRepeat);
                    setPlayedTracks(new Set<string>());
                    // FIX: Reset timers when repeating playlist.
                    setCurrentTime(0);
                    setDuration(0);
                    setCurrentTrackIndex(firstPlayableOnRepeat);
                    setAutoPlay(true);
                } else {
                    handleStop();
                    setPlaylist(playlistForRepeat); 
                }
            } else {
                handleStop();
                setPlaylist(futurePlaylist); 
                setPlayedTracks(newPlayedTracks);
            }
            return;
        }
    
        setPlaylist(futurePlaylist);
        setPlayedTracks(newPlayedTracks);
        // FIX: Reset timers on any track change to prevent using stale duration.
        setCurrentTime(0);
        setDuration(0);
        setCurrentTrackIndex(nextIndex);
        setAutoPlay(true);
    
    }, [playlist, currentTrackIndex, playedTracks, repeatMode, handleStop, isDucking, duckingEnabled, volume]);

    const handleStopVozDoBrasil = useCallback(() => {
        if (vozBrasilAudioRef.current) {
            vozBrasilAudioRef.current.pause();
            vozBrasilAudioRef.current.src = '';
            isChangingTrackRef.current = false;
        }
        if (vozBrasilTimerRef.current) {
            clearInterval(vozBrasilTimerRef.current);
            vozBrasilTimerRef.current = null;
        }
        setIsVozBrasilActive(false);
        setVozBrasilRemainingTime(0);
    
        const { wasPlaying } = preVozBrasilStateRef.current;
        if (wasPlaying) {
            handleNextTrack(true);
        }
    }, [handleNextTrack]);

    const handleTrackEnd = useCallback(() => {
        if (isChangingTrackRef.current) {
            console.log("[onended] Ignorando pois uma transição já está em andamento.");
            return;
        }

        const audio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (!audio) return;

        if (repeatMode === 'one' && currentTrack) {
            audio.currentTime = 0;
            audio.play();
        } else {
            handleNextTrack(false);
        }
    }, [currentTrack, handleNextTrack, repeatMode]);

    const playNextVozDoBrasilStream = useCallback(async (urls: string[], index: number) => {
        if (index >= urls.length) {
            setConfirmation({
                title: "Erro na Transmissão",
                message: "Falha ao carregar o stream da Voz do Brasil. Todas as fontes alternativas falharam.",
                isAlert: true,
                onConfirm: () => {
                    setConfirmation(null);
                    setTimeout(() => handleStopVozDoBrasil(), 0);
                },
            });
            return;
        }
    
        const audio = vozBrasilAudioRef.current;
        if (!audio) return;
    
        console.log(`Tentando stream da Voz do Brasil: ${urls[index]}`);
        audio.src = urls[index];
        try {
            await audio.play();
            setIsVozBrasilActive(true);
            setVozBrasilRemainingTime(VOZ_DO_BRASIL_DURATION_SECONDS);
        } catch (error) {
            console.error(`Falha ao carregar stream ${urls[index]}:`, error);
            playNextVozDoBrasilStream(urls, index + 1);
        }
    }, [handleStopVozDoBrasil]);

    const handleStartVozDoBrasil = useCallback(() => {
        ensureAudioContext();
        const wasPlaying = isPlaying;
        if (wasPlaying) {
            const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
            if (activeAudio) activeAudio.pause();
        }
        preVozBrasilStateRef.current = { wasPlaying, trackIndex: currentTrackIndex };
        setIsPlaying(false);
        setCurrentTrackIndex(-1);
    
        playNextVozDoBrasilStream(VOZ_DO_BRASIL_STREAM_URLS, 0);
    }, [isPlaying, currentTrackIndex, playNextVozDoBrasilStream, ensureAudioContext]);

    const handlePlayPause = () => {
        ensureAudioContext();
        if (isPlaying && 'speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
        const audio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (!audio) return;

        if (isPlaying) {
            audio.pause();
            setIsPlaying(false);
        } else {
            if (currentTrack) {
                audio.play().then(() => setIsPlaying(true));
            } else if (playlist.length > 0) {
                const findNextPlayableIndex = (startIndex: number): number => {
                    for (let i = startIndex; i < playlist.length; i++) {
                        const item = playlist[i];
                        if (!playedTracks.has(item.id) && !item.isOffline && !item.isDuplicate) {
                            return i;
                        }
                    }
                    return -1;
                };
                const firstPlayable = findNextPlayableIndex(0);
                if (firstPlayable !== -1) {
                    setCurrentTrackIndex(firstPlayable);
                    setAutoPlay(true);
                }
            }
        }
    };
    
    const handleSelectTrack = (index: number) => {
        ensureAudioContext();
        isChangingTrackRef.current = true; // Set lock

        if (index < 0 || index >= playlist.length || playlist[index]?.isOffline || playlist[index]?.isDuplicate) return;
    
        const newPlayedTracks = new Set<string>();
        for (let i = 0; i < index; i++) {
            newPlayedTracks.add(playlist[i].id);
        }
        setPlayedTracks(newPlayedTracks);
    
        if (currentTrackIndex === index) return;
    
        // FIX: Reset timers when selecting a new track.
        setCurrentTime(0);
        setDuration(0);
        setCurrentTrackIndex(index);
        setAutoPlay(true);
    };

    const handlePrevTrack = () => {
        if (currentTime > 3) {
            if (audioRefA.current) audioRefA.current.currentTime = 0;
            if (audioRefB.current) audioRefB.current.currentTime = 0;
        } else {
            const prevIndex = playlist.slice(0, currentTrackIndex).reverse().findIndex(t => !t.isOffline);
            if(prevIndex !== -1) {
                isChangingTrackRef.current = true; // Set lock only on actual track change
                const actualIndex = currentTrackIndex - 1 - prevIndex;
                 // FIX: Reset timers when going to previous track.
                 setCurrentTime(0);
                 setDuration(0);
                 setCurrentTrackIndex(actualIndex);
                 setAutoPlay(true);
            }
        }
    };
    
    const handleInsertStream = useCallback((name: string, url: string) => {
        const newItem: PlaylistItem = {
            id: `stream_${url}_${Date.now()}`,
            name: `[STREAM] ${name}`,
            path: url,
            duration: Infinity,
            formattedDuration: 'STREAM',
            type: 'music',
            isStream: true,
        };
        const insertIndex = currentTrackIndex > -1 ? currentTrackIndex + 1 : 0;
        setPlaylist(p => {
            const newP = [...p];
            newP.splice(insertIndex, 0, newItem);
            return newP;
        });
    }, [currentTrackIndex]);

    const { upcomingEventInfo } = useScheduler({
        events: schedulerEvents, libraryTree, playlist, setPlaylist,
        currentTrackIndex, isPlaying, handleStop, setAutoPlay, setCurrentTrackIndex,
        schedulerLastRan, setSchedulerLastRan,
    });

    const handleClearLibraryHandles = useCallback(() => {
        setConfirmation({
            title: "Limpar Registos da Biblioteca",
            message: "Tem certeza de que deseja limpar os registos de pastas da biblioteca?\n\nIsto não excluirá seus arquivos, apenas removerá as conexões no ROADIC. Você precisará adicioná-las novamente.",
            onConfirm: async () => {
                try {
                    setConfirmation(null); 
                    await db.clearStore('categorizedHandles');
                    setCategorizedHandles(new Map()); 
                    setLibraryTree({}); 
                    setLibraryLoadError(null);      
                    setConfirmation({ 
                        title: "Biblioteca Limpa",
                        message: "Os registos foram limpos com sucesso. Agora você pode adicionar suas pastas novamente.",
                        isAlert: true,
                        onConfirm: () => setConfirmation(null)
                    });
                } catch (error) {
                    console.error("Failed to clear library handles:", error);
                    setConfirmation({
                        title: "Erro",
                        message: "Não foi possível limpar os registos da biblioteca. Tente recarregar a aplicação.",
                        isAlert: true,
                        onConfirm: () => setConfirmation(null)
                    });
                }
            },
            onCancel: () => setConfirmation(null),
            confirmButtonClass: 'btn-confirm-delete',
        });
    }, []);
    
    const triggerSilenceFade = useCallback((nextTrack: PlaylistItem, nextIndex: number) => {
        if (isChangingTrackRef.current) {
            console.log("[Silence Fade] Bloqueado, transição já em andamento.");
            return;
        }
        
        console.log(`[Silence Fade] 🎵→🎶 Iniciando fade automático: "${currentTrack?.name}" → "${nextTrack.name}"`);
        isChangingTrackRef.current = true;

        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        const inactiveAudio = activePlayerRef.current === 'a' ? audioRefB.current : audioRefA.current;
        const activeGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefA.current : monitorPlayerGainNodeRefB.current;
        const inactiveGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefB.current : monitorPlayerGainNodeRefA.current;
        const context = audioContextRef.current;

        if (!context || !activeAudio || !inactiveAudio || !activeGain || !inactiveGain) {
            isChangingTrackRef.current = false;
            return;
        }
        
        const emergencyFadeDuration = fadeSettings.emergencyFadeOut || 1.5;
        const now = context.currentTime;

        activeGain.gain.cancelScheduledValues(now);
        activeGain.gain.setValueAtTime(activeGain.gain.value, now);
        activeGain.gain.linearRampToValueAtTime(0, now + emergencyFadeDuration);

        if (nextTrack.file) {
            inactiveAudio.src = URL.createObjectURL(nextTrack.file);
            playerPathRefB.current = nextTrack.path;
        } else if (nextTrack.path) {
            const fileUrl = toFileURL(nextTrack.path);
            if (fileUrl) {
                inactiveAudio.src = fileUrl;
                playerPathRefB.current = nextTrack.path;
            }
        }

        setTimeout(() => {
            if (activeAudio) activeAudio.pause();
            
            inactiveAudio.currentTime = 0;
            inactiveAudio.play().catch(console.error);
            
            const targetVolume = isDucking && duckingEnabled ? duckingVolume : volume;
            inactiveGain.gain.setValueAtTime(targetVolume, context.currentTime);
            
            setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
            setCurrentTrackIndex(nextIndex);
            activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
            
            silenceDetectionRef.current.isMonitoring = false;
            silenceDetectionRef.current.silenceStartTime = null;
            
            // Unlock after transition is fully complete
            setTimeout(() => { isChangingTrackRef.current = false; }, 100);
            
        }, emergencyFadeDuration * 1000);

    }, [currentTrack, fadeSettings, isDucking, duckingEnabled, volume]);

    const checkAudioLevels = useCallback(() => {
        const analyser = masterAnalyserNodeRef.current;
        const detection = silenceDetectionRef.current;
        const currentPlayingTrack = playlist[currentTrackIndex] || null;

        if (!analyser || !isPlaying || !currentPlayingTrack || isChangingTrackRef.current) {
            detection.isMonitoring = false;
            return;
        }

        if (currentPlayingTrack.type !== 'music' || currentPlayingTrack.isStream || currentPlayingTrack.isSnippet) {
            detection.isMonitoring = false;
            return;
        }

        const nextPlayableIndex = playlist.findIndex((track, index) => index > currentTrackIndex && !track.isOffline && !track.isDuplicate);
        if (nextPlayableIndex === -1) {
            detection.isMonitoring = false;
            return;
        }
        
        // --- DEFENSIVE CHECK ---
        const nextTrack = playlist[nextPlayableIndex];
        if (nextTrack.type === 'event_placeholder' || nextTrack.type === 'bloco_comercial_placeholder') {
            detection.isMonitoring = false;
            return; // Do not monitor if the next item is a placeholder
        }

        const shouldMonitor = fadeSettings.musicToJingleFade && (nextTrack.type === 'vignette' || nextTrack.type === 'commercial');
        if (!shouldMonitor) {
            detection.isMonitoring = false;
            return;
        }

        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (!activeAudio || !isFinite(activeAudio.duration)) return;

        const analysisWindow = fadeSettings.jingleAnalysisWindow || 10;
        const timeRemaining = activeAudio.duration - activeAudio.currentTime;

        if (timeRemaining > analysisWindow) {
            detection.isMonitoring = false;
            return;
        }
        
        if (!detection.audioBuffer) {
            detection.audioBuffer = new Float32Array(analyser.fftSize);
        }
        analyser.getFloatTimeDomainData(detection.audioBuffer);

        let sum = 0.0;
        for (let i = 0; i < detection.audioBuffer.length; i++) {
            sum += detection.audioBuffer[i] * detection.audioBuffer[i];
        }
        const rms = Math.sqrt(sum / detection.audioBuffer.length);
        const db = 20 * Math.log10(rms || 0.0001);

        const silenceThreshold = fadeSettings.jingleSilenceThreshold || -40;
        const maxSilenceDuration = (fadeSettings.maxSilenceDuration || 2.0) * 1000;
        const now = performance.now();

        if (db < silenceThreshold) {
            if (detection.silenceStartTime === null) {
                detection.silenceStartTime = now;
            } else if (now - detection.silenceStartTime >= maxSilenceDuration) {
                triggerSilenceFade(nextTrack, nextPlayableIndex);
            }
        } else {
            detection.silenceStartTime = null;
        }
    }, [isPlaying, playlist, currentTrackIndex, fadeSettings, triggerSilenceFade]);

    useEffect(() => {
        const { eq, compressor } = dspSettings;
        const context = audioContextRef.current;
        if (!context) return;
        
        eqFilterNodesRef.current.forEach((filter, index) => {
            const freq = EQ_BANDS[index];
            const gain = eq.enabled ? (eq.bands[freq.toString()] || 0) : 0;
            filter.gain.setTargetAtTime(gain, context.currentTime, 0.01);
        });

        const compNode = dspCompressorNodeRef.current;
        if (compNode) {
            if (compressor.enabled) {
                compNode.threshold.setTargetAtTime(compressor.threshold, context.currentTime, 0.01);
                compNode.knee.setTargetAtTime(compressor.knee, context.currentTime, 0.01);
                compNode.ratio.setTargetAtTime(compressor.ratio, context.currentTime, 0.01);
                compNode.attack.setTargetAtTime(compressor.attack, context.currentTime, 0.01);
                compNode.release.setTargetAtTime(compressor.release, context.currentTime, 0.01);
            } else {
                compNode.threshold.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.knee.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.ratio.setTargetAtTime(1, context.currentTime, 0.01);
                compNode.attack.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.release.setTargetAtTime(0.1, context.currentTime, 0.01);
            }
        }

    }, [dspSettings]);
    
    useEffect(() => {
        const runInit = async () => {
            try {
                await db.initDB();

                try {
                    const [
                        loadedPlaylist, loadedCartwall, loadedScheduler, loadedTheme, loadedVolume, 
                        loadedFade, loadedEncoders, loadedWeatherApiKey, loadedGeminiApiKey, loadedExchangeRateApiKey, loadedDuckingVol, 
                        loadedDuckingEnabled, loadedMonitoringEnabled, loadedTickerModules,
                        loadedRssUrl, loadedSchedulerLastRan,
                        loadedRepetitionRules, loadedLayoutMode, loadedSubMap,
                        loadedRadioPrograms, loadedDSPSettings, loadedCommercialContracts
                    ] = await Promise.all([
                        db.getVal<PlaylistItem[]>('playlist', 'currentPlaylist'),
                        db.getVal<CartPadType[]>('cartwall', 'mainCartwall'),
                        db.getVal<SchedulerEvent[]>('scheduler', 'mainScheduler'),
                        db.getVal<string>('settings', 'activeTheme'),
                        db.getVal<number>('settings', 'volume'),
                        db.getVal<FadeSettings>('settings', 'fadeSettings'),
                        db.getVal<Encoder[]>('settings', 'encoders'),
                        db.getVal<string>('settings', 'openWeatherApiKey'),
                        db.getVal<string>('settings', 'geminiApiKey'),
                        db.getVal<string>('settings', 'exchangeRateApiKey'),
                        db.getVal<number>('settings', 'duckingVolume'),
                        db.getVal<boolean>('settings', 'duckingEnabled'),
                        db.getVal<boolean>('settings', 'monitoringEnabled'),
                        db.getVal<TickerModule[]>('settings', 'tickerModules'),
                        db.getVal<string>('settings', 'rssFeedUrl'),
                        db.getVal<Record<string, number>>('settings', 'schedulerLastRan'),
                        db.getVal<RepetitionRules>('settings', 'repetitionRules'),
                        db.getVal<LayoutMode>('settings', 'layoutMode'),
                        db.getVal<Record<string, string>>('settings', 'folderSubcategoryMap'),
                        db.getAllRadioPrograms(),
                        db.getVal<DSPSettings>('settings', 'dspSettings'),
                        db.getAllCommercialContracts(),
                    ]);

                    if (loadedPlaylist) setPlaylist(loadedPlaylist);
                    if (loadedCartwall) setCartPads(loadedCartwall);
                    if (loadedScheduler) setSchedulerEvents(loadedScheduler);
                    if (loadedTheme) setActiveTheme(loadedTheme);
                    if (loadedLayoutMode) setLayoutMode(loadedLayoutMode);
                    if (loadedVolume !== undefined && loadedVolume !== null) setVolume(loadedVolume);
                    if (loadedFade) setFadeSettings(prev => ({ ...prev, ...loadedFade }));
                    if (loadedEncoders) setEncoders(loadedEncoders);
                    if (loadedWeatherApiKey) setOpenWeatherApiKey(loadedWeatherApiKey);
                    if (loadedGeminiApiKey) setGeminiApiKey(loadedGeminiApiKey);
                    if (loadedExchangeRateApiKey) setExchangeRateApiKey(loadedExchangeRateApiKey);
                    if (loadedDuckingVol !== undefined && loadedDuckingVol !== null) setDuckingVolume(loadedDuckingVol);
                    if (loadedDuckingEnabled !== undefined) setDuckingEnabled(loadedDuckingEnabled);
                    if (loadedMonitoringEnabled !== undefined) setMonitoringEnabled(loadedMonitoringEnabled);
                    if (loadedRssUrl) setRssFeedUrl(loadedRssUrl);
                    if (loadedSchedulerLastRan) setSchedulerLastRan(loadedSchedulerLastRan);
                    if (loadedRepetitionRules) setRepetitionRules(prev => ({ ...prev, ...loadedRepetitionRules }));
                    if (loadedSubMap) setFolderSubcategoryMap(loadedSubMap);
                    if (loadedRadioPrograms) setRadioPrograms(loadedRadioPrograms);
                    if (loadedDSPSettings) {
                        setDspSettings(prev => ({
                            eq: { ...prev.eq, ...loadedDSPSettings.eq },
                            compressor: { ...prev.compressor, ...loadedDSPSettings.compressor },
                        }));
                    }
                    if (loadedCommercialContracts) setCommercialContracts(loadedCommercialContracts);
                    
                    const defaultIds = new Set(DEFAULT_TICKER_MODULES.map(m => m.id));
                    if (Array.isArray(loadedTickerModules) && loadedTickerModules.length > 0 && loadedTickerModules.every(m => defaultIds.has(m.id))) {
                        setTickerModules(loadedTickerModules);
                    } else {
                        setTickerModules(DEFAULT_TICKER_MODULES);
                    }

                } catch (error) {
                    console.error("Error loading non-handle data from DB. Some settings may be reset.", error);
                }

                try {
                    const loadedHandles = await db.loadCategorizedHandles();
                    if (loadedHandles) {
                         setCategorizedHandles(loadedHandles);
                    }
                } catch (error) {
                    console.error("Critical error loading library handles from DB. Library will be unavailable.", error);
                    setLibraryLoadError(error as Error); 
                    setCategorizedHandles(new Map()); 
                }

                setIsLoadSuccessful(true); 
            } catch (dbError) {
                console.error("Critical DB Init Error:", dbError);
                setConfirmation({
                    isAlert: false,
                    title: "Erro Crítico no Banco de Dados",
                    message: "Não foi possível iniciar o banco de dados. Isso pode ser causado por dados corrompidos.\n\nPara corrigir, a aplicação pode apagar TODOS os dados locais (playlists, agendamentos, configurações) e recomeçar. Seus arquivos de áudio não serão afetados.\n\nDeseja apagar os dados e reiniciar a aplicação?",
                    confirmText: "Sim, apagar e reiniciar",
                    cancelText: "Fechar Aplicação",
                    onConfirm: async () => {
                        try {
                            await db.repairDB();
                            window.location.reload();
                        } catch (repairError) {
                            const repairErrorMessage = repairError instanceof Error ? repairError.message : String(repairError);
                            setConfirmation({
                                isAlert: true,
                                title: "Falha na Reparação",
                                message: `Não foi possível apagar o banco de dados. Por favor, feche a aplicação e tente apagar os dados manualmente através das ferramentas de desenvolvedor (F12 > Application > IndexedDB). Erro: ${repairErrorMessage}`,
                                onConfirm: () => { window.close(); }
                            });
                        }
                    },
                    onCancel: () => {
                        window.close();
                    }
                });
            } finally {
                setIsLoading(false);
            }
        };
        
        runInit();
    }, []);

    useEffect(() => { 
        if (!isLoading && isLoadSuccessful) {
            const playlistToSave = playlist.filter(item => !item.transient);
            db.setVal('playlist', 'currentPlaylist', stripFileObjects(playlistToSave));
        }
    }, [playlist, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('cartwall', 'mainCartwall', stripFileObjects(cartPads)); }, [cartPads, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('scheduler', 'mainScheduler', schedulerEvents); }, [schedulerEvents, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'schedulerLastRan', schedulerLastRan); }, [schedulerLastRan, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'activeTheme', activeTheme); }, [activeTheme, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'layoutMode', layoutMode); }, [layoutMode, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'volume', volume); }, [volume, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'fadeSettings', fadeSettings); }, [fadeSettings, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'dspSettings', dspSettings); }, [dspSettings, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'encoders', encoders); }, [encoders, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'openWeatherApiKey', openWeatherApiKey); }, [openWeatherApiKey, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'geminiApiKey', geminiApiKey); }, [geminiApiKey, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'exchangeRateApiKey', exchangeRateApiKey); }, [exchangeRateApiKey, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'duckingVolume', duckingVolume); }, [duckingVolume, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'duckingEnabled', duckingEnabled); }, [duckingEnabled, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'monitoringEnabled', monitoringEnabled); }, [monitoringEnabled, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'tickerModules', tickerModules); }, [tickerModules, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'rssFeedUrl', rssFeedUrl); }, [rssFeedUrl, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'repetitionRules', repetitionRules); }, [repetitionRules, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'folderSubcategoryMap', folderSubcategoryMap); }, [folderSubcategoryMap, isLoading, isLoadSuccessful]);

    useEffect(() => {
        return () => {
            Object.values(cartObjectUrlsRef.current).forEach(url => URL.revokeObjectURL(url));
        }
    }, []);

    useEffect(() => { document.body.className = activeTheme; }, [activeTheme]);
    
    useEffect(() => {
        return () => { audioContextRef.current?.close().catch(console.error); };
    }, []); 

    const isAnyCartPadPlaying = useMemo(() => cartPads.some(p => p.isPlaying), [cartPads]);

    useEffect(() => {
        setIsDucking(isMicActive || isAnyCartPadPlaying);
    }, [isMicActive, isAnyCartPadPlaying]);

    useEffect(() => {
        if (isChangingTrackRef.current) return;

        const DUCK_FADE_DOWN_DURATION = 0.8; 
        const DUCK_FADE_UP_DURATION = 1.2;   

        const context = audioContextRef.current;
        if (!context) return;

        const now = context.currentTime;
        const gainA = monitorPlayerGainNodeRefA.current;
        const gainB = monitorPlayerGainNodeRefB.current;
        const gainVoz = monitorVozBrasilGainNodeRef.current;
        const gainCartwall = monitorCartwallGainNodeRef.current;

        const applyRamp = (gainNode: GainNode | null, targetVolume: number, duration: number) => {
            if (gainNode) {
                gainNode.gain.cancelScheduledValues(now);
                gainNode.gain.setValueAtTime(gainNode.gain.value, now); 
                gainNode.gain.linearRampToValueAtTime(targetVolume, now + duration);
            }
        };

        if (isDucking && duckingEnabled) {
            applyRamp(gainA, duckingVolume, DUCK_FADE_DOWN_DURATION);
            applyRamp(gainB, duckingVolume, DUCK_FADE_DOWN_DURATION);
        } else {
            applyRamp(gainA, volume, DUCK_FADE_UP_DURATION);
            applyRamp(gainB, volume, DUCK_FADE_UP_DURATION);
        }

        if (gainVoz) {
            gainVoz.gain.cancelScheduledValues(now);
            gainVoz.gain.value = volume;
        }
        if (gainCartwall) {
            gainCartwall.gain.cancelScheduledValues(now);
            gainCartwall.gain.value = volume;
        }
    
    }, [volume, isDucking, duckingEnabled, duckingVolume]);

    useEffect(() => {
        const context = audioContextRef.current;
        const broadcastBus = broadcastMixBusRef.current;
        const compressor = micCompressorNodeRef.current;
        const monitorGain = micMonitorGainNodeRef.current;
    
        const cleanup = () => {
            if (micSourceNodeRef.current) {
                try { micSourceNodeRef.current.disconnect(); } catch (e) {}
                micSourceNodeRef.current = null;
            }
            if (compressor) {
                try { compressor.disconnect(); } catch (e) {}
            }
        };
    
        if (isMicActive && micStreamRef.current && context && broadcastBus && compressor && monitorGain) {
            const source = context.createMediaStreamSource(micStreamRef.current);
            micSourceNodeRef.current = source;
            
            if (compressorEnabled) {
                source.connect(compressor);
                compressor.connect(broadcastBus); 
                compressor.connect(monitorGain);  
            } else {
                source.connect(broadcastBus); 
                source.connect(monitorGain);  
            }
        }
        
        return cleanup;
    }, [isMicActive, compressorEnabled, micStreamRef.current]);

    useEffect(() => {
        const monitorGain = micMonitorGainNodeRef.current;
        if (monitorGain) {
            monitorGain.gain.value = (isMicActive && monitoringEnabled) ? 1.0 : 0.0;
        }
    }, [isMicActive, monitoringEnabled]);
    
    useEffect(() => {
        if (isVozBrasilActive && vozBrasilRemainingTime > 0) {
            vozBrasilTimerRef.current = window.setInterval(() => {
                setVozBrasilRemainingTime(prev => {
                    if (prev <= 1) {
                        handleStopVozDoBrasil();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => {
            if (vozBrasilTimerRef.current) {
                clearInterval(vozBrasilTimerRef.current);
                vozBrasilTimerRef.current = null;
            }
        };
    }, [isVozBrasilActive, vozBrasilRemainingTime, handleStopVozDoBrasil]);
    
    const generateTeaserItems = useCallback(async (config: TeaserConfig, playlistSnapshot: PlaylistItem[], snapshotIndex: number): Promise<PlaylistItem[]> => {
        const {
            openingVignettePath, closingVignettePath, lookAheadCount,
            snippetCount, snippetDuration, minTrackDuration, maxTrackDuration, crossfadeDuration
        } = config;

        const upcomingMusic = playlistSnapshot.slice(snapshotIndex)
            .filter(item => 
                item.type === 'music' &&
                !item.isSnippet &&
                !item.isOffline &&
                item.duration >= minTrackDuration &&
                item.duration <= maxTrackDuration
            );
        
        const candidatePool = upcomingMusic.slice(0, lookAheadCount);
        if (candidatePool.length === 0) {
            console.warn("[Teaser] No valid music tracks found to generate a teaser.");
            return [];
        }

        const finalSnippetCount = Math.min(snippetCount, candidatePool.length);
        const chosenTracks: PlaylistItem[] = [];
        const poolCopy = [...candidatePool];

        for (let i = 0; i < finalSnippetCount; i++) {
            const randomIndex = Math.floor(Math.random() * poolCopy.length);
            chosenTracks.push(poolCopy.splice(randomIndex, 1)[0]);
        }

        const teaserItems: PlaylistItem[] = [];

        if (openingVignettePath) {
            const node = findNodeByPath(openingVignettePath, libraryTree);
            if (node && node.file) {
                const duration = await getAudioDuration(node.file);
                 teaserItems.push({
                    id: `teaser_vignette_open_${Date.now()}`,
                    name: `[TEASER] ${node.name}`,
                    duration: duration,
                    formattedDuration: formatDuration(duration),
                    file: node.file,
                    path: node.path,
                    type: 'vignette',
                    transient: true
                });
            }
        }
        
        for (const track of chosenTracks) {
            teaserItems.push({
                ...track,
                id: `snippet_${track.id}_${Date.now()}`,
                name: `[TEASER] ${track.name}`,
                isSnippet: true,
                snippetStartTime: Math.max(0, (track.duration / 2) - (snippetDuration / 2)),
                snippetPlayDuration: snippetDuration,
                snippetCrossfadeDuration: crossfadeDuration,
                transient: true,
            });
        }

        if (closingVignettePath) {
            const node = findNodeByPath(closingVignettePath, libraryTree);
            if (node && node.file) {
                 const duration = await getAudioDuration(node.file);
                 teaserItems.push({
                    id: `teaser_vignette_close_${Date.now()}`,
                    name: `[TEASER] ${node.name}`,
                    duration: duration,
                    formattedDuration: formatDuration(duration),
                    file: node.file,
                    path: node.path,
                    type: 'vignette',
                    transient: true
                });
            }
        }
        return teaserItems;
    }, [libraryTree]);

    const handleInsertTeaser = useCallback(async (config: TeaserConfig) => {
        const items = await generateTeaserItems(config, playlist, currentTrackIndex);
        if (items.length > 0) {
            setPlaylist(p => {
                const insertIndex = currentTrackIndex > -1 ? currentTrackIndex + 1 : 0;
                const newP = [...p];
                newP.splice(insertIndex, 0, ...items);
                return newP;
            });
        }
    }, [currentTrackIndex, playlist, generateTeaserItems]);

    const findCategoryForPath = useCallback((path: string): string | null => {
        const normalizedPath = normPath(path);
        for (const [category, rootNodes] of Object.entries(libraryTree)) {
            const nodesToCheck: FileNode[] = Array.isArray(rootNodes) ? rootNodes : Object.values(rootNodes as MusicSubcategories).flat();
            for (const rootNode of nodesToCheck) {
                if (normalizedPath.startsWith(normPath(rootNode.path))) {
                    return category;
                }
            }
        }
        return null;
    }, [libraryTree]);

    const findSubcategoryForPath = useCallback((path: string): string | undefined => {
        const musicCategory = libraryTree['Músicas'];
        if (!musicCategory || Array.isArray(musicCategory)) {
            return undefined;
        }
        
        const normalizedPath = normPath(path);
        
        for (const [subcategory, rootNodes] of Object.entries(musicCategory)) {
            for (const rootNode of rootNodes) {
                if (normalizedPath.startsWith(normPath(rootNode.path))) {
                    return subcategory; 
                }
            }
        }
        
        return undefined; 
    }, [libraryTree]);

    const resolvePlaylistItemType = useCallback((node: FileNode | null): PlaylistItem['type'] => {
        if (node) {
            const category = findCategoryForPath(node.path);
            if (category) {
                if (category === 'Spots Comerciais') return 'commercial';
                if (VIGNETTE_CATEGORIES.includes(category)) return 'vignette';
                if (category === 'Músicas') return 'music';
            }
    
            const metadata = extractMetadataFromPath(node.path, node.name);
            if (metadata.detectedType) {
                return metadata.detectedType;
            }
        }
        return 'music';
    }, [findCategoryForPath]);

    const resolvePlaceholderAtIndex = useCallback(async (placeholderIndex: number): Promise<boolean> => {
        const placeholder = playlist[placeholderIndex];
        if (!placeholder || (placeholder.type !== 'event_placeholder' && placeholder.type !== 'bloco_comercial_placeholder') || placeholder.isResolving) {
            return false;
        }
        const schedulerEvent = placeholder.event;
        if (!schedulerEvent) {
            setPlaylist(p => p.filter((_, i) => i !== placeholderIndex));
            return false; // Return false as no items were generated.
        }
    
        setPlaylist(p => p.map((item, idx) => idx === placeholderIndex ? { ...item, isResolving: true } : item));
    
        let newItems: PlaylistItem[] = [];
    
        if (schedulerEvent.action === 'hora_certa' || schedulerEvent.action === 'temperatura') {
            const createPlaylistItemFromFileNode = async (fileNode: FileNode, namePrefix: string): Promise<PlaylistItem | null> => {
                if (!fileNode.file) return null;
                const duration = await getAudioDuration(fileNode.file);
                return {
                    id: `evt_resolved_${schedulerEvent.id}_${fileNode.path}_${Math.random()}`,
                    name: `[${namePrefix}] ${fileNode.name}`,
                    duration, formattedDuration: formatDuration(duration),
                    file: fileNode.file, path: fileNode.path, type: 'vignette',
                    transient: true, event: schedulerEvent,
                };
            };
            
            const categoryName = schedulerEvent.action === 'hora_certa' ? 'Hora Certa' : 'Temperatura';
            const categoryContent = libraryTree[categoryName];
            const allNodesInCategory = categoryContent
                ? Array.isArray(categoryContent)
                    ? categoryContent
                    : Object.values(categoryContent).flat()
                : [];

            const allFilesInCategory = allNodesInCategory
                .flatMap(node => flattenFolder(node))
                .filter(f => f.type === 'file' && f.file);

            if (schedulerEvent.action === 'hora_certa') {
                const findTimeFileNode = (prefix: string, value: number, onTheHour: boolean = false): FileNode | null => {
                    const paddedValue = String(value).padStart(2, '0');
                    const baseName = onTheHour ? `${prefix}${paddedValue}_o` : `${prefix}${paddedValue}`;
                    const normalizedBasename = baseName.toLowerCase();
                    const foundNode = allFilesInCategory.find(f => {
                        const lastDotIndex = f.name.lastIndexOf('.');
                        const fileNameWithoutExt = (lastDotIndex === -1 ? f.name : f.name.substring(0, lastDotIndex)).toLowerCase();
                        return fileNameWithoutExt === normalizedBasename;
                    });
                    return foundNode || null;
                };

                const now = new Date();
                const currentHour = now.getHours();
                const currentMinute = now.getMinutes();

                const hourNode = findTimeFileNode('hrs', currentHour, currentMinute === 0);
                const minuteNode = currentMinute !== 0 ? findTimeFileNode('min', currentMinute, false) : null;
                
                const filesToInsert = [hourNode, minuteNode].filter(Boolean) as FileNode[];

                newItems = (await Promise.all(
                    filesToInsert.map(node => createPlaylistItemFromFileNode(node, 'HORA'))
                )).filter(Boolean) as PlaylistItem[];

            } else { // temperatura
                const tempNumber = parseInt(weather, 10);
                if (!isNaN(tempNumber)) {
                    const tempFilename = `tmp${String(tempNumber).padStart(3, '0')}`.toLowerCase();
                    const tempFileNode = allFilesInCategory.find(f => f.name.toLowerCase().startsWith(tempFilename));
                    if (tempFileNode) {
                        const item = await createPlaylistItemFromFileNode(tempFileNode, 'TEMP');
                        if (item) newItems.push(item);
                    }
                }
            }
        } else if (schedulerEvent.action === 'voz_brasil') {
            handleStartVozDoBrasil();
            setPlaylist(p => p.filter((_, i) => i !== placeholderIndex));
            return true;
        } else if (schedulerEvent.action === 'carregar_playlist' || schedulerEvent.action === 'bloco_comercial') {
            try {
                const eventData = schedulerEvent as (CarregarPlaylistEvent | BlocoComercialEvent);
                const parsedContent = JSON.parse(eventData.playlistContent);
                if (!Array.isArray(parsedContent)) {
                    console.error("Parsed playlist content is not an array:", parsedContent);
                    return false;
                }
                
                const isTransient = schedulerEvent.action === 'bloco_comercial';
                
                const pathCounter = new Map<string, number>();

                const resolvedItems = await Promise.all(
                    (parsedContent as { path: string, type: 'music' | 'vignette' | 'commercial', name: string }[]).map(async (pItem) => {
                        const node = findNodeByPath(pItem.path, libraryTree);
                        const itemType = resolvePlaylistItemType(node);
                        
                        const count = (pathCounter.get(pItem.path) || 0) + 1;
                        pathCounter.set(pItem.path, count);
                        const deterministicId = `pl_item_${pItem.path}_${count}`;


                        if (node && node.file) {
                            const duration = await getAudioDuration(node.file);
                            const metadata = extractMetadataFromPath(node.path, node.name);
                            return {
                                id: deterministicId, name: pItem.name,
                                path: node.path, file: node.file, duration, formattedDuration: formatDuration(duration),
                                type: itemType, isOffline: node.isOffline, transient: isTransient,
                                artist: metadata.artist, album: metadata.album,
                            };
                        }
                        return { 
                            ...pItem, id: deterministicId, isOffline: true, 
                            duration: 0, formattedDuration: '00:00', type: itemType, transient: isTransient,
                        };
                    })
                ).then(items => items.filter(Boolean) as PlaylistItem[]);
                newItems.push(...resolvedItems);
            } catch (e) { console.error("Error resolving playlist event:", e); }
        } else if (schedulerEvent.action === 'bloco_comercial_inteligente') {
            const now = new Date();
            const todayStr = getLocalDateString(now);
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const dayOfWeek = now.getDay();
            const eventData = schedulerEvent as BlocoComercialInteligenteEvent;

            const activeContracts = commercialContracts.filter(c => {
                if (!c.enabled || c.currentInsertions >= c.totalInsertions) return false;
                
                if (c.startDate > todayStr || c.endDate < todayStr) return false;

                const isOvernight = c.startTime >= c.endTime;

                if (isOvernight) {
                    const yesterday = (dayOfWeek - 1 + 7) % 7;
                    const inEveningPortion = c.days.includes(dayOfWeek) && timeStr >= c.startTime;
                    const inMorningPortion = c.days.includes(yesterday) && timeStr < c.endTime;
                    
                    return inEveningPortion || inMorningPortion;
                } else {
                    return c.days.includes(dayOfWeek) && timeStr >= c.startTime && timeStr < c.endTime;
                }
            });
            
            const spotsToInsert: CommercialContract[] = [];
            let availableSpots = [...activeContracts];
            for (let i = 0; i < eventData.spotCount; i++) {
                if (availableSpots.length === 0) break;
                const randomIndex = Math.floor(Math.random() * availableSpots.length);
                spotsToInsert.push(availableSpots.splice(randomIndex, 1)[0]);
            }
            
            const resolvedItems = (await Promise.all(spotsToInsert.map(async (contract) => {
                const node = findNodeByPath(contract.spotPath, libraryTree);
                if (node && node.file) {
                    const duration = await getAudioDuration(node.file);
                    return {
                        id: `evt_smart_${contract.id}_${Date.now()}_${Math.random()}`,
                        name: `[COMERCIAL] ${contract.spotName}`,
                        path: node.path,
                        file: node.file,
                        duration,
                        formattedDuration: formatDuration(duration),
                        type: 'commercial' as const,
                        isOffline: node.isOffline,
                        transient: true,
                        contractId: contract.id,
                    };
                }
                return null;
            }))).filter(Boolean) as PlaylistItem[];

            newItems.push(...resolvedItems);

        } else if (schedulerEvent.action === 'tocar_teaser_salvo') {
             const teaserConfig = JSON.parse((schedulerEvent as TocarTeaserSalvoEvent).teaserContent) as TeaserConfig;
             // FIX: The 'config' variable was not defined. It should be 'teaserConfig' which was parsed from the event content on the previous line.
             const teaserItems = await generateTeaserItems(teaserConfig, playlist, placeholderIndex);
             newItems.push(...teaserItems);
        } else if (schedulerEvent.action === 'musica_aleatoria') {
            const eventData = schedulerEvent as MusicaAleatoriaEvent;
            const folderPath = eventData.folderPath;
            const folderNode = folderPath ? findNodeByPath(folderPath, libraryTree) : null;
            if (folderNode?.type === 'folder') {
                const musicFiles = flattenFolder(folderNode).filter(f => f.file && !f.isOffline);
                if (musicFiles.length > 0) {
                    const randomFileNode = musicFiles[Math.floor(Math.random() * musicFiles.length)];
                    if (randomFileNode && randomFileNode.file) {
                        const duration = await getAudioDuration(randomFileNode.file);
                        const metadata = extractMetadataFromPath(randomFileNode.path, randomFileNode.name);
                        newItems.push({
                            id: `evt_resolved_${schedulerEvent.id}_${Date.now()}`,
                            name: `[EVENTO] ${metadata.title}`,
                            duration,
                            formattedDuration: formatDuration(duration),
                            file: randomFileNode.file,
                            path: randomFileNode.path,
                            type: 'music',
                            transient: true,
                            event: schedulerEvent,
                            artist: metadata.artist,
                            album: metadata.album,
                        });
                    }
                }
            }
        } else if (schedulerEvent.action === 'tocar_audio_selecionado') {
            const eventData = schedulerEvent as TocarAudioSelecionadoEvent;
            const node = findNodeByPath(eventData.filePath, libraryTree);
            if (node && node.file && !node.isOffline) {
                const duration = await getAudioDuration(node.file);
                const itemType = resolvePlaylistItemType(node);
                const metadata = extractMetadataFromPath(node.path, node.name);
                newItems.push({
                    id: `evt_resolved_${schedulerEvent.id}_${Date.now()}`,
                    name: `[EVENTO] ${metadata.title}`,
                    duration,
                    formattedDuration: formatDuration(duration),
                    file: node.file,
                    path: node.path,
                    type: itemType,
                    transient: true,
                    event: schedulerEvent,
                    artist: metadata.artist,
                    album: metadata.album,
                });
            } else {
                console.warn(`[Scheduler] Could not find file for event "${schedulerEvent.name}": ${eventData.filePath}`);
            }
        }
    
        setPlaylist(p => {
            const index = p.findIndex(item => item.id === placeholder.id);
            if (index > -1) {
                const newPlaylist = [...p];
                const loadBehavior = (schedulerEvent as CarregarPlaylistEvent)?.loadBehavior;
    
                if (schedulerEvent.action === 'carregar_playlist' && loadBehavior === 'clear') {
                    return newItems;
                }
                if (schedulerEvent.action === 'carregar_playlist' && loadBehavior === 'append') {
                    newPlaylist.splice(index, 1);
                    return [...newPlaylist, ...newItems];
                }
    
                newPlaylist.splice(index, 1, ...newItems);
                if(newItems.length === 0) {
                    console.warn(`[Scheduler] Could not resolve event "${schedulerEvent.name}". Removing placeholder.`);
                }
                return newPlaylist;
            }
            return p;
        });
    
        return newItems.length > 0;
    }, [playlist, libraryTree, weather, commercialContracts, generateTeaserItems, handleStartVozDoBrasil, resolvePlaylistItemType]);
    
    useLayoutEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        
        const playTrack = async () => {
            ensureAudioContext();
            if (!currentTrack || !activeAudio || isVozBrasilActive) {
                isChangingTrackRef.current = false;
                return;
            }

            try {
                if (currentTrack.duration > 0 && !currentTrack.isResolving) {
                    if (currentTrack.type === 'event_placeholder' || currentTrack.type === 'bloco_comercial_placeholder') {
                        return; 
                    }
                    
                    let logType: PlaybackLogEntry['type'] = currentTrack.type;

                    if (currentTrack.isStream) {
                        logType = 'stream';
                    }
                    
                    const category = findCategoryForPath(currentTrack.path);
                    const genre = logType === 'music' ? findSubcategoryForPath(currentTrack.path) : undefined;
                    
                    await db.addLogEntry({
                        source: 'Playlist',
                        type: logType,
                        name: currentTrack.name,
                        path: currentTrack.path,
                        artist: logType === 'music' ? (currentTrack.artist || null) : null,
                        duration: currentTrack.duration,
                        category: category || undefined,
                        genre: genre,
                    });
                }
        
                const activePlayerPathRef = activePlayerRef.current === 'a' ? playerPathRefA : playerPathRefB;
                if (currentTrack.isStream) {
                     activeAudio.src = currentTrack.path;
                     activePlayerPathRef.current = currentTrack.path;
                } else if (currentTrack.file) {
                    if (activePlayerPathRef.current !== currentTrack.path) {
                        activeAudio.src = URL.createObjectURL(currentTrack.file);
                        activePlayerPathRef.current = currentTrack.path;
                    }
                } else {
                     if (currentTrack.path && typeof currentTrack.path === 'string') {
                         const fileUrl = toFileURL(currentTrack.path);
                         if (fileUrl) {
                            activeAudio.src = fileUrl;
                            activePlayerPathRef.current = currentTrack.path;
                         } else {
                            console.warn("[Player] Caminho inválido para fallback file://", currentTrack.path);
                            handleNextTrack(true);
                            return;
                         }
                     } else {
                        console.warn("Attempted to play a track without a file or stream URL:", currentTrack);
                        handleNextTrack(true);
                        return;
                     }
                }
        
                if (currentTrack.isSnippet && currentTrack.snippetStartTime) {
                    activeAudio.currentTime = currentTrack.snippetStartTime;
                } else {
                     activeAudio.currentTime = 0;
                }
        
                activeAudio.load();
                await activeAudio.play();
                setIsPlaying(true);

            } catch (error) {
                console.error("Error playing audio in playTrack:", error);
                setIsPlaying(false);
            } finally {
                isChangingTrackRef.current = false; // Release lock after play starts or fails.
            }
        };

        const runPlayback = async () => {
            if (autoPlay && currentTrackIndex > -1 && currentTrack && !isResolvingEvent) { // Note: isResolvingEvent is different from isChangingTrackRef
                setAutoPlay(false);

                if (currentTrack.type === 'event_placeholder' || currentTrack.type === 'bloco_comercial_placeholder') {
                    setIsResolvingEvent(true);
                    try {
                        const resolutionSuccessful = await resolvePlaceholderAtIndex(currentTrackIndex);
                        if (resolutionSuccessful) {
                            const isClearAction = currentTrack.event?.action === 'carregar_playlist' && (currentTrack.event as CarregarPlaylistEvent).loadBehavior === 'clear';
                            if (isClearAction) {
                                setCurrentTrackIndex(0);
                            }
                            if (currentTrack.event?.action !== 'voz_brasil') {
                                setAutoPlay(true);
                            }
                        } else {
                            handleNextTrack(true);
                        }
                    } finally {
                        setIsResolvingEvent(false);
                    }
                } else {
                    playTrack();
                }
            }
        };

        runPlayback();
    }, [autoPlay, currentTrackIndex, currentTrack, isResolvingEvent, handleNextTrack, isVozBrasilActive, resolvePlaceholderAtIndex, ensureAudioContext, findCategoryForPath, findSubcategoryForPath]);

    useEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        
        if (!isPlaying || !activeAudio || !isFinite(activeAudio.duration) || currentTrack?.isStream || isChangingTrackRef.current) {
            return;
        }
    
        const timeRemaining = activeAudio.duration - activeAudio.currentTime;
        const nextPlayableIndex = playlist.findIndex((track, index) => index > currentTrackIndex && !track.isOffline && !track.isDuplicate);
    
        if (fadeSettings.enabled && nextPlayableIndex !== -1) {
            const nextTrack = playlist[nextPlayableIndex];
            
            if (!nextTrack || nextTrack.type === 'event_placeholder' || nextTrack.type === 'bloco_comercial_placeholder') {
                return;
            }

            const canTransition = currentTrack?.type === 'music' && 
                                  nextTrack.type === 'music' && 
                                  !currentTrack.isSnippet && 
                                  !nextTrack.isSnippet && 
                                  activeAudio.duration >= fadeSettings.minDuration && 
                                  nextTrack.duration >= fadeSettings.minDuration;
            
            if (canTransition && timeRemaining <= fadeSettings.overlap) {
                console.log(`[Transition] Crossfade por tempo iniciado para: "${currentTrack?.name}"`);
                isChangingTrackRef.current = true;
    
                const inactiveAudio = activePlayerRef.current === 'a' ? audioRefB.current : audioRefA.current;
                const activeGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefA.current : monitorPlayerGainNodeRefB.current;
                const inactiveGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefB.current : monitorPlayerGainNodeRefA.current;
                const context = audioContextRef.current;
    
                if (!context || !inactiveAudio || !activeGain || !inactiveGain || !nextTrack.file) {
                    isChangingTrackRef.current = false;
                    return;
                }
    
                const inactivePlayerPathRef = activePlayerRef.current === 'a' ? playerPathRefB : playerPathRefA;
                inactiveAudio.src = URL.createObjectURL(nextTrack.file);
                inactivePlayerPathRef.current = nextTrack.path;
                
                inactiveAudio.currentTime = 0;
                inactiveAudio.play().catch(console.error);
                
                const now = context.currentTime;
                const fadeOutDuration = Math.min(fadeSettings.fadeOut, timeRemaining);
                const targetVolume = isDucking && duckingEnabled ? duckingVolume : volume;
    
                activeGain.gain.cancelScheduledValues(now);
                activeGain.gain.setValueAtTime(activeGain.gain.value, now);
                activeGain.gain.linearRampToValueAtTime(0, now + fadeOutDuration);
    
                inactiveGain.gain.cancelScheduledValues(now);
                inactiveGain.gain.setValueAtTime(0, now);
                inactiveGain.gain.linearRampToValueAtTime(targetVolume, now + fadeOutDuration);
    
                setTimeout(() => {
                    if (activeAudio) {
                        activeAudio.pause();
                    }
                    setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
                    // FIX: Reset timers on track change via transition.
                    setCurrentTime(0);
                    setDuration(0);
                    setCurrentTrackIndex(nextPlayableIndex);
                    activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
                    isChangingTrackRef.current = false;
                }, fadeOutDuration * 1000);
                return;
            }
        }
    }, [currentTime, isPlaying, currentTrack, fadeSettings, playlist, currentTrackIndex, handleNextTrack, isDucking, duckingEnabled, volume]);

    useEffect(() => {
        if (!fadeSettings.musicToJingleFade) {
            silenceDetectionRef.current.isMonitoring = false;
            return;
        }

        const intervalId = setInterval(() => {
            checkAudioLevels();
        }, 250);

        return () => {
            clearInterval(intervalId);
            silenceDetectionRef.current.isMonitoring = false;
        };
    }, [checkAudioLevels, fadeSettings.musicToJingleFade]);

    const handlePlayerError = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const error = e.currentTarget.error;
        console.error("Audio player error:", error, currentTrack);
    
        if (currentTrack?.isStream) {
            setConfirmation({
                title: "Erro de Stream",
                message: `Não foi possível carregar o stream "${currentTrack.name}". Verifique a URL e a conexão.`,
                isAlert: true,
                onConfirm: () => {
                    setConfirmation(null);
                    setTimeout(() => handleNextTrack(true), 0);
                }
            });
        } else {
            handleNextTrack(true);
        }
    };
    
    useEffect(() => {
        const audioA = audioRefA.current;
        const audioB = audioRefB.current;
        if (audioA) audioA.onended = handleTrackEnd;
        if (audioB) audioB.onended = handleTrackEnd;
    
        return () => {
            if (audioA) audioA.onended = null;
            if (audioB) audioB.onended = null;
        }
    }, [handleTrackEnd]);

    const handleFileDrop = useCallback(async (dataTransfer: DataTransfer, dropIndex: number) => {
        const path = dataTransfer.getData('application/x-roadic-node-path');
        const nodeType = dataTransfer.getData('application/x-roadic-node-type');
        if (!path) return;
    
        const node = findNodeByPath(path, libraryTree);
        if (!node) return;
    
        const filesToAdd: FileNode[] = node.type === 'folder' 
            ? flattenFolder(node).filter(f => f.type === 'file') 
            : [node];
            
        const pathCounter = new Map<string, number>();
        playlist.forEach(item => {
            pathCounter.set(item.path, (pathCounter.get(item.path) || 0) + 1);
        });
    
        const newItemsPromises = filesToAdd.map(async (fileNode): Promise<PlaylistItem | null> => {
            if (!fileNode.file) return null;
            
            const count = (pathCounter.get(fileNode.path) || 0) + 1;
            pathCounter.set(fileNode.path, count);
            const deterministicId = `pl_item_${fileNode.path}_${count}`;
            
            const duration = await getAudioDuration(fileNode.file);
            const metadata = extractMetadataFromPath(fileNode.path, fileNode.name);
            const itemType = resolvePlaylistItemType(fileNode);
            const name = itemType === 'vignette' ? `[VINHETA] ${fileNode.name}` : itemType === 'commercial' ? `[COMERCIAL] ${fileNode.name}` : metadata.title;
            const sourceFolderPath = fileNode.path.includes('/') ? fileNode.path.substring(0, fileNode.path.lastIndexOf('/')) : fileNode.path;
    
            return {
                id: deterministicId, name, duration,
                formattedDuration: formatDuration(duration),
                file: fileNode.file, path: fileNode.path, type: itemType,
                artist: metadata.artist, album: metadata.album,
                sourceFolderPath,
            };
        });

        const newItems = (await Promise.all(newItemsPromises)).filter((i): i is PlaylistItem => i !== null);
        if (newItems.length === 0) return;
    
        if (nodeType === 'folder') {
            const existingPlaylistArtists = new Set<string>();
            playlist.forEach(item => {
                if (item.type === 'music' && item.artist) {
                    getArtistsFromString(item.artist).forEach(artist => existingPlaylistArtists.add(artist.toLowerCase().trim()));
                }
            });

            const artistsInThisDrop = new Set<string>();
            const duplicateArtistItems: PlaylistItem[] = [];

            for (const newItem of newItems) {
                if (newItem.type === 'music' && newItem.artist) {
                    const currentItemArtists = getArtistsFromString(newItem.artist).map(a => a.toLowerCase().trim());
                    const isDuplicate = currentItemArtists.some(artist => 
                        existingPlaylistArtists.has(artist) || artistsInThisDrop.has(artist)
                    );

                    if (isDuplicate) {
                        duplicateArtistItems.push(newItem);
                    }
                    currentItemArtists.forEach(artist => artistsInThisDrop.add(artist));
                }
            }

            if (duplicateArtistItems.length > 0) {
                const duplicateIds = new Set(duplicateArtistItems.map(t => t.id));
                setConfirmation({
                    title: "Artistas Repetidos Encontrados",
                    message: `Foram encontrados ${duplicateArtistItems.length} áudios com artistas que já existem na playlist ou na pasta adicionada. Deseja marcá-los para serem pulados automaticamente?`,
                    confirmText: "Sim, marcar",
                    cancelText: "Não, manter",
                    onConfirm: () => {
                        const itemsToInsert = newItems.map(item => 
                            duplicateIds.has(item.id) ? { ...item, isDuplicate: true } : item
                        );
                        setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...itemsToInsert); return newP; });
                        setConfirmation(null);
                    },
                    onCancel: () => {
                        setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...newItems); return newP; });
                        setConfirmation(null);
                    },
                });
                return;
            }
            
            setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...newItems); return newP; });

        } else {
            const item = newItems[0];
            const doesPathExist = playlist.some(pItem => normPath(pItem.path) === normPath(item.path));
            if (doesPathExist) {
                setConfirmation({
                    title: "Áudio Duplicado",
                    message: `O áudio "${item.name}" já existe na playlist. Deseja inserir mesmo assim?`,
                    onConfirm: () => {
                        setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...newItems); return newP; });
                        setConfirmation(null);
                    },
                    onCancel: () => setConfirmation(null)
                });
                return;
            }
    
            setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...newItems); return newP; });
        }
    }, [playlist, libraryTree, resolvePlaylistItemType]);
    
    // --- CORREÇÃO DEFINITIVA: LÓGICA DE ATUALIZAÇÃO DE ESTADO SEGURA ---
    const handleClearPlaylist = () => {
        setConfirmation({
            title: "Limpar Playlist",
            message: "Tem certeza que deseja remover todos os itens da playlist?",
            onConfirm: () => {
                handleStop();
                setPlaylist([]);
                setConfirmation(null);
            },
            onCancel: () => setConfirmation(null),
            confirmButtonClass: 'btn-confirm-delete'
        });
    };

    const handleClearVignettes = useCallback(() => {
        const hasVignettes = playlist.some(item => item.type === 'vignette');
        if (!hasVignettes) {
            setConfirmation({
                title: "Nenhuma Vinheta",
                message: "A playlist não contém nenhuma vinheta para ser removida.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            return;
        }
    
        setConfirmation({
            title: "Limpar Vinhetas",
            message: "Tem certeza que deseja remover todas as vinhetas da playlist?",
            onConfirm: () => {
                setPlaylist(prevPlaylist => {
                    const currentPlayingTrack = prevPlaylist[currentTrackIndex];
                    const newPlaylist = prevPlaylist.filter(item => item.type !== 'vignette');
                    
                    const newCurrentTrackIndex = currentPlayingTrack 
                        ? newPlaylist.findIndex(item => item.id === currentPlayingTrack.id) 
                        : -1;
    
                    setCurrentTrackIndex(newCurrentTrackIndex);
                    
                    return newPlaylist;
                });
                setConfirmation(null);
            },
            onCancel: () => setConfirmation(null),
            confirmButtonClass: 'btn-confirm-delete'
        });
    }, [playlist, currentTrackIndex]);

    // --- CORREÇÃO DEFINITIVA: LÓGICA DE ATUALIZAÇÃO DE ESTADO SEGURA ---
    const handleClearPlayedTracks = useCallback(() => {
        setPlaylist(prevPlaylist => {
            const currentPlayingTrack = prevPlaylist[currentTrackIndex];
            const newPlaylist = prevPlaylist.filter(item => 
                (currentPlayingTrack && item.id === currentPlayingTrack.id) || 
                (!playedTracks.has(item.id) && !item.isDuplicate)
            );
    
            const newCurrentTrackIndex = currentPlayingTrack 
                ? newPlaylist.findIndex(item => item.id === currentPlayingTrack.id) 
                : -1;
    
            // Atualiza o estado do índice da faixa separadamente se necessário
            setCurrentTrackIndex(newCurrentTrackIndex);
    
            return newPlaylist;
        });
    }, [currentTrackIndex, playedTracks]);


    const handleReorderPlaylist = (dragIndex: number, hoverIndex: number) => {
        setPlaylist(prev => {
            const newPlaylist = [...prev];
            const [draggedItem] = newPlaylist.splice(dragIndex, 1);
            newPlaylist.splice(hoverIndex, 0, draggedItem);

            if(currentTrackIndex === dragIndex) {
                setCurrentTrackIndex(hoverIndex);
            } else if (dragIndex < currentTrackIndex && hoverIndex >= currentTrackIndex) {
                 setCurrentTrackIndex(i => i - 1);
            } else if (dragIndex > currentTrackIndex && hoverIndex <= currentTrackIndex) {
                setCurrentTrackIndex(i => i + 1);
            }
            return newPlaylist;
        });
    };

    const handleInsertVignettes = async (vignetteFolder: FileNode, frequency: number) => {
        const startIndex = isPlaying && currentTrackIndex > -1 ? currentTrackIndex + 1 : 0;
        const untouchedPart = playlist.slice(0, startIndex);
        const toProcessPart = playlist.slice(startIndex);
    
        if (toProcessPart.filter(item => item.type === 'music' && !item.isSnippet).length === 0) {
            setConfirmation({
                title: "Nenhuma Música",
                message: "Não é possível inserir vinhetas, pois não há músicas na playlist a partir deste ponto.",
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
            return;
        }
    
        const vignetteFiles = flattenFolder(vignetteFolder).filter(f => f.type === 'file' && f.file);
        if (vignetteFiles.length === 0) return;
    
        const vignetteItemsWithDuration = await Promise.all(
            vignetteFiles.map(async (vignetteFileNode): Promise<PlaylistItem | null> => {
                if (!vignetteFileNode.file) return null;
                const duration = await getAudioDuration(vignetteFileNode.file);
                return {
                    id: `vignette_item_${vignetteFileNode.path}_${Math.random()}`,
                    name: `[VINHETA] ${vignetteFileNode.name}`,
                    duration, formattedDuration: formatDuration(duration),
                    file: vignetteFileNode.file, path: vignetteFileNode.path, type: 'vignette' as const,
                };
            })
        ).then(items => items.filter((i): i is PlaylistItem => i !== null));
    
        if (vignetteItemsWithDuration.length === 0) return;
    
        const getRandomVignette = () => {
            const randomVignette = vignetteItemsWithDuration[Math.floor(Math.random() * vignetteItemsWithDuration.length)];
            return { ...randomVignette, id: `vignette_item_${randomVignette.path}_${Math.random()}` };
        };
    
        const processedPlaylistPart: PlaylistItem[] = [];
        let musicCounter = 0;
        const firstMusicIndex = toProcessPart.findIndex(item => item.type === 'music' && !item.isSnippet);
    
        if (firstMusicIndex !== -1) {
            // Adiciona a primeira vinheta antes da primeira música encontrada na parte a ser processada
            for (let i = 0; i < firstMusicIndex; i++) {
                processedPlaylistPart.push(toProcessPart[i]);
            }
            processedPlaylistPart.push(getRandomVignette());
    
            // Continua a partir da primeira música
            for (let i = firstMusicIndex; i < toProcessPart.length; i++) {
                const item = toProcessPart[i];
                processedPlaylistPart.push(item);
                if (item.type === 'music' && !item.isSnippet) {
                    musicCounter++;
                    // Adiciona vinhetas subsequentes de acordo com a frequência
                    if (musicCounter > 0 && musicCounter % frequency === 0) {
                        // Verifica se o próximo item não é o último para não adicionar vinheta no final
                        const nextMusic = toProcessPart.slice(i + 1).find(p => p.type === 'music' && !p.isSnippet);
                        if (nextMusic) {
                            processedPlaylistPart.push(getRandomVignette());
                        }
                    }
                }
            }
        } else {
            // Se não houver músicas na parte a ser processada, não faz nada
            processedPlaylistPart.push(...toProcessPart);
        }
    
        setPlaylist([...untouchedPart, ...processedPlaylistPart]);
    };
    
    useEffect(() => {
        if (categorizedHandles.size === 0) {
            setLibraryTree({});
            return;
        };

        const processHandlesAndHydrate = async () => {
            console.log("Starting hydration process with permission checks...");
            const newTree: LibraryTree = {};
            const allFilesMap = new Map<string, File>();

            for (const [category, handles] of categorizedHandles.entries()) {
                if (category === 'Músicas') {
                    const musicSubcategories: MusicSubcategories = {};
                    for (const handle of handles) {
                        try {
                            const permission = await handle.queryPermission({ mode: 'read' });
                            const subcategory = folderSubcategoryMap[handle.name] || 'Outras Músicas';
                            if (!musicSubcategories[subcategory]) musicSubcategories[subcategory] = [];

                            if (permission === 'granted') {
                                const { rootNode, filesMap } = await buildTreeFromHandle(handle);
                                musicSubcategories[subcategory].push(rootNode);
                                filesMap.forEach((file, path) => allFilesMap.set(normPath(path), file));
                            } else {
                                console.warn(`Permission not granted for ${handle.name}. Creating offline placeholder.`);
                                musicSubcategories[subcategory].push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                            }
                        } catch (error) {
                             console.error(`Error processing handle ${handle.name}:`, error);
                             const subcategory = folderSubcategoryMap[handle.name] || 'Outras Músicas';
                             if (!musicSubcategories[subcategory]) musicSubcategories[subcategory] = [];
                             musicSubcategories[subcategory].push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                        }
                    }
                    Object.values(musicSubcategories).forEach(sub => sub.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' })));
                    newTree[category] = musicSubcategories;

                } else {
                    const categoryNodes: FileNode[] = [];
                    for (const handle of handles) {
                        try {
                            const permission = await handle.queryPermission({ mode: 'read' });
                            if (permission === 'granted') {
                                const { rootNode, filesMap } = await buildTreeFromHandle(handle);
                                categoryNodes.push(rootNode);
                                filesMap.forEach((file, path) => allFilesMap.set(path, file));
                            } else {
                                console.warn(`Permission not granted for ${handle.name}. Creating offline placeholder.`);
                                categoryNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                            }
                        } catch (error) {
                             console.error(`Error processing handle ${handle.name}:`, error);
                            categoryNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                        }
                    }
                    if (categoryNodes.length > 0) {
                        categoryNodes.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' }));
                        newTree[category] = categoryNodes;
                    }
                }
            }

            // Hydrate the tree with file objects
            const hydrateTree = (nodes: FileNode[]): FileNode[] => {
                return nodes.map(node => {
                    if (node.type === 'file') {
                        const file = allFilesMap.get(normPath(node.path));
                        return { ...node, file: file || undefined, isOffline: !file };
                    }
                    if (node.children) {
                        return { ...node, children: hydrateTree(node.children) };
                    }
                    return node;
                });
            };

            for (const category in newTree) {
                const content = newTree[category];
                if (Array.isArray(content)) {
                    newTree[category] = hydrateTree(content);
                } else {
                    for (const subcategory in content) {
                        (newTree[category] as MusicSubcategories)[subcategory] = hydrateTree(content[subcategory]);
                    }
                }
            }

            setLibraryTree(newTree);

            const hydrateItems = async <T extends { path: string | null }>(items: T[], createObjectUrl: boolean): Promise<T[]> => {
                const hydrationPromises = items.map(async (item) => {
                    if (!item.path) return { ...item, isOffline: true };
                    const file = allFilesMap.get(normPath(item.path));
                    if (file) {
                        const duration = await getAudioDuration(file);
                        if (createObjectUrl && 'num' in item) {
                            setCartObjectUrls(urls => {
                                const newUrls = { ...urls };
                                const padNum = (item as any).num;
                                if (newUrls[padNum]) URL.revokeObjectURL(newUrls[padNum]);
                                newUrls[padNum] = URL.createObjectURL(file);
                                return newUrls;
                            });
                        }
                        const metadata = 'name' in item ? extractMetadataFromPath(item.path, (item as any).name) : {};
                        return { ...item, file, isOffline: false, duration, totalDuration: duration, formattedDuration: formatDuration(duration), ...metadata };
                    }
                    return { ...item, isOffline: true };
                });
                return Promise.all(hydrationPromises);
            };
            
            setPlaylist(await hydrateItems(playlist, false) as PlaylistItem[]);
            setCartPads(await hydrateItems(cartPads, true) as CartPadType[]);
            
            console.log("Hydration process finished.");
        };

        processHandlesAndHydrate();
    }, [categorizedHandles, folderSubcategoryMap]);

    const addFolderWithMetadata = async (handle: FileSystemDirectoryHandle, category: string, subcategory?: string) => {
        if (category === 'Músicas' && subcategory) {
            setFolderSubcategoryMap(prev => ({ ...prev, [handle.name]: subcategory }));
        }
    
        const newCategorizedHandles = new Map(categorizedHandles);
        const currentHandles = newCategorizedHandles.get(category) || [];
        const newHandles = [...currentHandles, handle];
        newCategorizedHandles.set(category, newHandles);

        try {
            await db.saveCategorizedHandles(category, newHandles);
            setCategorizedHandles(newCategorizedHandles);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error("Failed to save new handles:", error);
            setConfirmation({
                title: "Erro ao Salvar",
                message: `Não foi possível salvar a pasta na base de dados. O erro foi: ${errorMessage}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
        }
    };

    const promptForFolder = async (category: string, subcategory?: string) => {
        try {
            const handle = await window.showDirectoryPicker();
            
            const allHandles = Array.from(categorizedHandles.values()).flat();
            const isSamePromises = allHandles.map(h => h.isSameEntry(handle));
            const sameResults = await Promise.all(isSamePromises);
            const isAlreadyConnected = sameResults.some(isSame => isSame);
    
            if (isAlreadyConnected) {
                setConfirmation({ title: "Pasta Duplicada", message: `A pasta "${handle.name}" já foi adicionada à biblioteca.`, isAlert: true, onConfirm: () => setConfirmation(null) });
                return;
            }
    
            addFolderWithMetadata(handle, category, subcategory);
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                console.log("User cancelled directory picker.");
            } else {
                console.error("Error picking directory:", err);
            }
        }
    };
    
    const handleCategorySelected = (category: string) => {
        setIsCategorySelectionOpen(false);
        if (category === 'Músicas') {
            setCategoryForSubcategorization('Músicas');
            setIsSubcategoryModalOpen(true);
        } else {
            promptForFolder(category);
        }
    };
    
    const handleSubcategoryConfirmed = (subcategory: string) => {
        setIsSubcategoryModalOpen(false);
        if (categoryForSubcategorization) {
            promptForFolder(categoryForSubcategorization, subcategory);
        }
        setCategoryForSubcategorization(null);
    };

    const handleRemoveCategorizedFolder = async (category: string, handleToRemove: FileSystemDirectoryHandle) => {
        const newCategorizedHandles = new Map(categorizedHandles);
        const currentHandles = newCategorizedHandles.get(category) || [];
        const newHandles = currentHandles.filter(h => h.name !== handleToRemove.name);

        newCategorizedHandles.set(category, newHandles);
        if (newHandles.length === 0) {
            newCategorizedHandles.delete(category);
        }

        try {
            await db.saveCategorizedHandles(category, newHandles);
            setCategorizedHandles(newCategorizedHandles);
        } catch (error) {
            console.error("Failed to update handles after removal:", error);
            setCategorizedHandles(categorizedHandles);
        }
    };

    const handleRequestPermission = useCallback(async (node: FileNode) => {
        const rootFolderName = normPath(node.path).split('/')[0];
        let rootHandle: FileSystemDirectoryHandle | undefined;
        for (const handles of categorizedHandles.values()) {
            const found = handles.find(h => normPath(h.name) === rootFolderName);
            if (found) {
                rootHandle = found;
                break;
            }
        }

        if (!rootHandle) {
            setConfirmation({ title: "Erro", message: "Não foi possível encontrar a pasta raiz para solicitar permissão.", isAlert: true, onConfirm: () => setConfirmation(null) });
            return;
        }

        try {
            const permission = await rootHandle.requestPermission({ mode: 'read' });
            if (permission === 'granted') {
                setCategorizedHandles(prev => new Map(prev));
            } else {
                setConfirmation({ title: "Permissão Negada", message: "O acesso à pasta foi negado. A pasta continuará indisponível.", isAlert: true, onConfirm: () => setConfirmation(null) });
            }
        } catch (err) {
            console.error("Error requesting permission:", err);
        }
    }, [categorizedHandles]);

    const handleContextMenu = (e: React.MouseEvent, target: any) => {
        e.preventDefault();
        
        let actions: { id: string, label: string, icon: string, type?: 'destructive' }[] = [];
        
        if (target && typeof target === 'object' && 'id' in target && 'formattedDuration' in target) {
            const item = target as PlaylistItem;
            const isActuallyPlayed = playedTracks.has(item.id);
            const isCurrentlyPlaying = item.id === currentTrack?.id;
            const isMarkedAsPlayed = item.isDuplicate === true;

            if (item.type === 'music' && !isCurrentlyPlaying) {
                actions.push({ id: 'copilot_research', label: 'Pesquisar Conteúdo (IA)', icon: 'support_agent' });
            }

            if (isCurrentlyPlaying) {
            } else if (isActuallyPlayed) {
                actions.push({ id: 'delete_from_playlist', label: 'Remover da Playlist', icon: 'delete', type: 'destructive' });
            } else if (isMarkedAsPlayed) {
                actions.push({ id: 'release_to_play', label: 'Liberar para Tocar', icon: 'playlist_play' });
                actions.push({ id: 'delete_from_playlist', label: 'Remover da Playlist', icon: 'delete', type: 'destructive' });
            } else {
                actions.push({ id: 'mark_as_played', label: 'Marcar como Executada', icon: 'playlist_add_check' });
                actions.push({ id: 'delete_from_playlist', label: 'Remover da Playlist', icon: 'delete', type: 'destructive' });
            }
        } else if (target && typeof target === 'object' && 'num' in target && 'key' in target) {
            const pad = target as CartPadType;
            if (pad.file) {
                 actions.push({ id: 'clear_cart_pad', label: 'Limpar Pad', icon: 'delete', type: 'destructive' });
            }
        } else if (target && typeof target === 'object' && 'path' in target && !('id' in target)) {
            actions.push({ id: 'remove_from_library', label: 'Desconectar Pasta da Biblioteca', icon: 'link_off', type: 'destructive' });
        } else {
            return; 
        }
    
        if (actions.length > 0) {
            setContextMenu({ x: e.clientX, y: e.clientY, actions, target });
        }
    };

    const handleContextMenuAction = (actionId: string, target: any) => {
        if (actionId === 'copilot_research') {
            const item = target as PlaylistItem;
            setCoPilotModalConfig({
                mode: 'CONTENT_ASSISTANT',
                prompt: `Crie um texto curto para rádio com curiosidades sobre a música "${getTitleFromFileName(item.name)}". O texto deve ser puramente informativo, para o locutor ler ao vivo.`,
                targetItemName: item.name,
                insertIndex: 0,
            });
        } else if (actionId === 'mark_as_played') {
            const item = target as PlaylistItem;
            setPlaylist(p => p.map(i => i.id === item.id ? { ...i, isDuplicate: true } : i));
        } else if (actionId === 'release_to_play') {
            const item = target as PlaylistItem;
            setPlaylist(p => p.map(i => i.id === item.id ? { ...i, isDuplicate: false } : i));
        } else if (actionId === 'delete_from_playlist') {
            const item = target as PlaylistItem;
            if (item.id === currentTrack?.id) {
                setConfirmation({
                    title: "Ação Inválida",
                    message: "Não é possível remover la faixa que está tocando ou pausada. Pare a reprodução (STOP) para remover.",
                    isAlert: true,
                    onConfirm: () => setConfirmation(null),
                });
                return;
            }
            setConfirmation({
                title: "Remover da Playlist",
                message: `Tem certeza que deseja remover "${item.name}" da playlist?`,
                onConfirm: () => {
                    setPlaylist(p => p.filter(i => i.id !== item.id));
                    setConfirmation(null);
                },
                confirmButtonClass: 'btn-confirm-delete'
            });
        } else if (actionId === 'remove_from_library') {
            const node = target as FileNode;
            const pathsInPlaylist = new Set(playlist.map(item => normPath(item.path)));
            let isInPlaylist = false;

            if (node.type === 'file') {
                if (pathsInPlaylist.has(normPath(node.path))) {
                    isInPlaylist = true;
                }
            } else {
                const filesInFolder = flattenFolder(node).filter(f => f.type === 'file');
                for (const file of filesInFolder) {
                    if (pathsInPlaylist.has(normPath(file.path))) {
                        isInPlaylist = true;
                        break;
                    }
                }
            }

            if (isInPlaylist) {
                setConfirmation({
                    title: "Ação Inválida",
                    message: `Não é possível desconectar "${node.name}" pois ele (ou um arquivo dentro dele) está na playlist atual. Remova-o da playlist primeiro.`,
                    isAlert: true,
                    onConfirm: () => setConfirmation(null),
                });
                return;
            }

            const pathParts = normPath(node.path).split('/').filter(Boolean);
            const rootFolderName = pathParts[0];

            let rootHandleToRemove: FileSystemDirectoryHandle | undefined;
            let categoryOfRoot: string | undefined;

            for (const [category, handles] of categorizedHandles.entries()) {
                const found = handles.find(h => normPath(h.name) === rootFolderName);
                if (found) {
                    rootHandleToRemove = found;
                    categoryOfRoot = category;
                    break;
                }
            }

            if (!rootHandleToRemove || !categoryOfRoot) {
                setConfirmation({ title: "Erro", message: "Não foi possível encontrar a pasta raiz conectada para este item.", isAlert: true, onConfirm: () => setConfirmation(null)});
                return;
            }
            
            const finalRootHandleToRemove = rootHandleToRemove;
            const finalCategoryOfRoot = categoryOfRoot;

            setConfirmation({
                title: "Desconectar Pasta",
                message: `Tem certeza que deseja desconectar a pasta "${finalRootHandleToRemove.name}" da biblioteca?\n\nEsta ação não exclui nenhum arquivo do seu computador.`,
                onConfirm: async () => {
                    setConfirmation(null);
                    await handleRemoveCategorizedFolder(finalCategoryOfRoot, finalRootHandleToRemove);
                },
                confirmButtonClass: 'btn-confirm-delete'
            });
        } else if (actionId === 'clear_cart_pad') {
            const pad = target as CartPadType;
            setConfirmation({
                title: "Limpar Pad",
                message: `Deseja remover "${pad.name}" do Pad ${pad.num}?`,
                onConfirm: () => {
                     setCartPads(prev => prev.map(p => 
                        p.num === pad.num 
                            ? { ...p, file: null, path: null, name: `Pad ${p.num}`, totalDuration: 0, currentTime: 0, isPlaying: false, isOffline: false }
                            : p
                    ));
                    setCartObjectUrls(prev => {
                        const newUrls = { ...prev };
                        if (newUrls[pad.num]) {
                            URL.revokeObjectURL(newUrls[pad.num]);
                            delete newUrls[pad.num];
                        }
                        return newUrls;
                    });
                    setConfirmation(null);
                },
            });
        }
        setContextMenu(null);
    };
    
    useEffect(() => {
        if (isChangingTrackRef.current) return;

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (!target.closest('.context-menu')) {
                setContextMenu(null);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [contextMenu]);


    const handleSavePlaylist = async () => {
        if (playlist.length === 0) {
            setConfirmation({
                title: "Playlist Vazia",
                message: "Não há nada na playlist para salvar.",
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
            return;
        }
        
        const simplifiedPlaylist = playlist.map(item => ({ path: item.path, type: item.type, name: item.name }));
        const blob = new Blob([JSON.stringify(simplifiedPlaylist, null, 2)], { type: 'application/json' });

        try {
            const handle = await window.showSaveFilePicker({
                suggestedName: 'playlist.rpl',
                types: [{
                    description: 'Roadic Playlist File',
                    accept: { 'application/json': ['.rpl'] },
                }],
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
        } catch (error) {
            console.warn("Save file picker was cancelled or failed", error);
        }
    };
    
    const handleLoadPlaylist = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const content = event.target?.result as string;
                const loadedItems = JSON.parse(content);
                if (!Array.isArray(loadedItems)) {
                    throw new Error("Playlist file is not a valid JSON array.");
                }

                const pathCounter = new Map<string, number>();
                
                const newPlaylistItemsPromises = (loadedItems as { path: string, type: 'music' | 'vignette' | 'commercial', name: string }[]).map(async (item) => {
                    const node = findNodeByPath(item.path, libraryTree);
                    const resolvedType = resolvePlaylistItemType(node);
                    
                    const count = (pathCounter.get(item.path) || 0) + 1;
                    pathCounter.set(item.path, count);
                    const deterministicId = `pl_item_${item.path}_${count}`;

                    if (node && node.file) {
                         const duration = await getAudioDuration(node.file);
                         const metadata = extractMetadataFromPath(node.path, node.name);
                         return {
                            id: deterministicId,
                            name: item.name || metadata.title,
                            duration,
                            formattedDuration: formatDuration(duration),
                            file: node.file,
                            path: node.path,
                            type: resolvedType,
                            isOffline: node.isOffline,
                            artist: metadata.artist,
                            album: metadata.album,
                         };
                    }
                    return {
                        id: deterministicId,
                        name: item.name || item.path.split('/').pop() || 'Arquivo não encontrado',
                        duration: 0,
                        formattedDuration: '00:00',
                        file: undefined,
                        path: item.path,
                        type: resolvedType,
                        isOffline: true,
                    };
                });
                const newPlaylistItems = (await Promise.all(newPlaylistItemsPromises)).filter(Boolean) as PlaylistItem[];

                setPlaylist(newPlaylistItems);
                handleStop();

            } catch (err) {
                setConfirmation({ title: "Erro ao Carregar", message: "O arquivo de playlist é inválido ou está corrompido.", isAlert: true, onConfirm: () => setConfirmation(null) });
                console.error("Failed to parse playlist file", err);
            } finally {
                 if (e.target) e.target.value = '';
            }
        };
        reader.readAsText(file);
    };

    const handleSaveSchedulerEvent = (eventToSave: SchedulerEvent) => {
        if (eventToSave.id) {
            setSchedulerEvents(prev => 
                prev.map(e => e.id === eventToSave.id ? eventToSave : e)
            );
            setSchedulerLastRan(prev => ({
                ...prev,
                [eventToSave.id]: Math.floor(Date.now() / 60000)
            }));
        } else {
            const newEvent = { ...eventToSave, id: `evt_${Date.now()}` };
            setSchedulerEvents(prev => [...prev, newEvent]);
            setSchedulerLastRan(prev => ({
                ...prev,
                [newEvent.id]: Math.floor(Date.now() / 60000)
            }));
        }
    };
    
    const handleDeleteSchedulerEvent = (id: string) => {
        setConfirmation({
            title: "Confirmar Exclusão",
            message: "Tem certeza que deseja excluir este evento agendado?",
            onConfirm: () => {
                setSchedulerEvents(prev => prev.filter(e => e.id !== id));
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete'
        });
    };

    const handlePadClick = (padNum: number) => {
        ensureAudioContext();
        const padIndex = padNum - 1;
        const pad = cartPads[padIndex];
        const audio = cartAudioRefs.current[padIndex];
        const context = audioContextRef.current;
        
        if (!pad.file || !audio || !context) return;
        
        const category = pad.path ? findCategoryForPath(pad.path) : null;
        db.addLogEntry({
            source: 'Cartwall',
            type: 'cartwall',
            name: pad.name,
            path: pad.path || 'N/A',
            artist: null, 
            duration: pad.totalDuration,
            category: category || undefined,
        });
        
        if (!cartSourceNodeRefs.current[padIndex]) {
            try {
                const source = context.createMediaElementSource(audio);
                source.connect(monitorCartwallGainNodeRef.current!);
                cartSourceNodeRefs.current[padIndex] = source;
            } catch (e) {
                if (!(e instanceof DOMException && e.name === 'InvalidStateError')) {
                    console.error("Error creating cartwall source:", e);
                }
            }
        }
    
        audio.pause();
        audio.currentTime = 0;
        audio.play().catch(e => console.error("Error playing cartwall audio:", e));
    };

    const handlePadDrop = async (padNum: number, path: string) => {
        const actualCategory = findCategoryForPath(path);

        if (!actualCategory || !VIGNETTE_CATEGORIES.includes(actualCategory)) {
            setConfirmation({
                title: "Ação Inválida",
                message: "Apenas arquivos das categorias de vinhetas podem ser adicionados ao Cartwall.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            return;
        }

        const node = findNodeByPath(path, libraryTree);
        if (node && node.file) {
            const duration = await getAudioDuration(node.file);

            const oldPad = cartPads.find(p => p.num === padNum);

            setCartObjectUrls(prevUrls => {
                const updatedUrls = { ...prevUrls };
                if (oldPad && prevUrls[oldPad.num]) {
                    URL.revokeObjectURL(prevUrls[oldPad.num]);
                }
                updatedUrls[padNum] = URL.createObjectURL(node.file!);
                return updatedUrls;
            });
    
            setCartPads(prev => prev.map(p => 
                p.num === padNum 
                    ? { ...p, file: node.file, path: node.path, name: node.name, totalDuration: duration, isOffline: node.isOffline }
                    : p
            ));
        }
    };
    
    useEffect(() => {
        const interval = setInterval(() => {
            setCartPads(prev => prev.map((pad, index) => {
                const audio = cartAudioRefs.current[index];
                if (audio) {
                    return { ...pad, currentTime: audio.currentTime, isPlaying: !audio.paused && !audio.ended };
                }
                return pad;
            }));
        }, 250);
        return () => clearInterval(interval);
    }, []);
    
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
                return;
            }

            const keyIndex = CARTWALL_KEYS.indexOf(e.key.toUpperCase());
            if (keyIndex > -1 && !e.repeat) {
                const pad = cartPads[keyIndex];
                if (pad && pad.file && !pad.isOffline) {
                    handlePadClick(pad.num);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [cartPads, handlePadClick]);

    const getMediaDevices = useCallback(async () => {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const inputs = devices.filter(d => d.kind === 'audioinput');
            const outputs = devices.filter(d => d.kind === 'audiooutput');
            setInputDevices(inputs);
            setOutputDevices(outputs);
            if (!selectedInput && inputs.length > 0) setSelectedInput(inputs[0].deviceId);
            if (!selectedOutput && outputs.length > 0) setSelectedOutput(outputs[0].deviceId);
        } catch (error) {
            console.error("Error enumerating media devices:", error);
        }
    }, [selectedInput, selectedOutput]);

    useEffect(() => {
        navigator.mediaDevices.addEventListener('devicechange', getMediaDevices);
        getMediaDevices();
        return () => {
            navigator.mediaDevices.removeEventListener('devicechange', getMediaDevices);
        }
    }, [getMediaDevices]);
    
    const handleToggleMic = async () => {
        ensureAudioContext();
        if (isMicActive) {
            micStreamRef.current?.getTracks().forEach(track => track.stop());
            micStreamRef.current = null;
            setIsMicActive(false);
        } else {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: selectedInput ? { exact: selectedInput } : undefined } });
                micStreamRef.current = stream;
                setIsMicActive(true);
            } catch (err) {
                 console.error("Error accessing microphone:", err);
                 setConfirmation({ title: "Erro de Microfone", message: "Não foi possível acessar o microfone. Verifique as permissões do navegador.", isAlert: true, onConfirm: () => setConfirmation(null) });
            }
        }
    };
    
    const handleToggleBroadcast = useCallback(async (activate: boolean) => {
        console.log(`[App] handleToggleBroadcast chamado: ${activate}`);
        
        const activeEncoder = encoders.find(e => e.enabled);
    
        if (!activate || !activeEncoder) {
            if (window.electron) {
                window.electron.stopStreaming();
            }
            setIsBroadcasting(false);
            if (audioWorkletNodeRef.current) {
                audioWorkletNodeRef.current.port.onmessage = null;
                audioWorkletNodeRef.current.disconnect();
                audioWorkletNodeRef.current = null;
            }
            return;
        }
    
        if (isBroadcasting) {
            console.log('[Broadcast] Já está transmitindo, ignorando.');
            return;
        }
        
        if (!window.electron) {
            console.error("[Broadcast] Electron API bridge ('window.electron') not found.");
            setConfirmation({
                title: "Erro de Comunicação",
                message: "A ponte com o núcleo da aplicação (window.electron) não foi encontrada.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            return;
        }
    
        console.log('[Broadcast] Ativando para encoder:', activeEncoder.name);
        ensureAudioContext();
        const context = audioContextRef.current;
        const broadcastBus = broadcastMixBusRef.current;
    
        if (!context || !broadcastBus) {
            setConfirmation({ title: "Erro de Áudio", message: "Motor de áudio não pronto.", isAlert: true, onConfirm: () => setConfirmation(null) });
            return;
        }
        if (context.state === 'suspended') await context.resume();
    
        try {
            const response = await fetch('lame.min.js');
            if (!response.ok) {
                throw new Error(`Falha ao carregar lame.min.js: ${response.statusText}`);
            }
            const lamejsCode = await response.text();
            console.log('[Broadcast] LameJS carregado no main thread.');

            await context.audioWorklet.addModule('encoder-processor.js');
            console.log('[Broadcast] Módulo AudioWorklet adicionado.');

            const workletNode = new AudioWorkletNode(context, 'encoder-processor', {
                processorOptions: {
                    lamejsCode,
                    bitrate: activeEncoder.bitrate,
                    sampleRate: context.sampleRate,
                }
            });
            audioWorkletNodeRef.current = workletNode;
    
            workletNode.port.onmessage = (event) => {
                const msg = event.data;
                if (msg.type === 'data' && msg.data.length > 0 && window.electron) {
                    window.electron.sendStreamData(msg.data);
                } else if (msg.type === 'error' || msg.type === 'log') {
                    console.log(`[AudioWorklet] ${msg.type.toUpperCase()}:`, msg.message);
                }
            };
            
            broadcastBus.connect(workletNode);
            
            console.log('[Broadcast] AudioWorklet conectado ao broadcast bus.');
            
            window.electron.startStreaming(activeEncoder);
            setIsBroadcasting(true);
    
        } catch (err) {
            console.error("[Broadcast] Falha ao configurar AudioWorklet:", err);
            const errorMessage = err instanceof Error ? err.message : String(err);
            setConfirmation({
                title: "Erro de Transmissão",
                message: `Não foi possível iniciar o codificador. Erro: ${errorMessage}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            setIsBroadcasting(false);
        }
    }, [encoders, isBroadcasting, ensureAudioContext]);

    useEffect(() => {
        if (!window.electron) {
            console.warn("[App.tsx] Electron API bridge ('window.electron') not found. Streaming will be unavailable.");
            return;
        }

        const handleStatusUpdate = ({ status, message }: { status: string, message: string }) => {
            console.log(`[IPC Status] Received: ${status} - ${message}`);
            
            const activeEncoder = encoders.find(e => e.enabled);
            if (activeEncoder) {
                setEncoders(prev => prev.map(enc => 
                    enc.id === activeEncoder.id 
                    ? { ...enc, status: status as any, statusMessage: message } 
                    : enc
                ));
            }

            if ((status === 'error' || status === 'inactive') && isBroadcasting) {
                handleToggleBroadcast(false);
            }
        };

        window.electron.onStreamingStatus(handleStatusUpdate);
    
        return () => {
            if (window.electron) {
                window.electron.removeAllListeners('streaming-status');
            }
        };
    }, [encoders, isBroadcasting, handleToggleBroadcast]);

    useEffect(() => {
        const moduleEnabled = tickerModules.find(m => m.id === 'rss')?.enabled;
        if (!rssFeedUrl || !moduleEnabled) {
            setRssHeadlines([]);
            return;
        }
        const fetchRss = async () => {
            const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(rssFeedUrl)}`;
            try {
                const response = await fetch(proxyUrl);
                if (!response.ok) throw new Error(`Network response was not ok: ${response.statusText}`);
                const text = await response.text();
                const parser = new DOMParser();
                const xml = parser.parseFromString(text, 'application/xml');
                if (xml.querySelector('parsererror')) throw new Error('Failed to parse RSS feed.');
                const items = Array.from(xml.querySelectorAll('item, entry'));
                const titles = items.map(item => item.querySelector('title')?.textContent || '').filter(Boolean);
                setRssHeadlines(titles.length > 0 ? titles : ['Nenhuma notícia encontrada no feed.']);
                setCurrentRssIndex(0);
            } catch (error) {
                console.error('Failed to fetch or parse RSS feed:', error);
                setRssHeadlines(['Erro ao carregar notícias RSS.']);
            }
        };
        fetchRss();
        const intervalId = setInterval(fetchRss, 15 * 60 * 1000);
        return () => clearInterval(intervalId);
    }, [rssFeedUrl, tickerModules]);

    useEffect(() => {
        if (rssHeadlines.length === 0) return;
        const intervalId = setInterval(() => {
            setCurrentRssIndex(prev => (prev + 1) % rssHeadlines.length);
        }, 30 * 1000);
        return () => clearInterval(intervalId);
    }, [rssHeadlines]);

    useEffect(() => {
        const moduleEnabled = tickerModules.find(m => m.id === 'currencies')?.enabled;
        if (!exchangeRateApiKey || !moduleEnabled) {
            setCurrencyRates('');
            return;
        }

        const fetchRates = async () => {
             try {
                const response = await fetch(`https://v6.exchangerate-api.com/v6/${exchangeRateApiKey}/latest/USD`);
                if (!response.ok) throw new Error('Failed to fetch exchange rates');
                const data = await response.json();
                if (data.result === 'success' && data.conversion_rates) {
                    const brlRate = data.conversion_rates.BRL;
                    const eurRate = data.conversion_rates.EUR;
                    const brlPerEur = brlRate / eurRate;
                    setCurrencyRates(`DÓLAR: R$ ${brlRate.toFixed(2)} • EURO: R$ ${brlPerEur.toFixed(2)}`);
                }
            } catch (error) {
                console.error('Error fetching currency rates:', error);
                setCurrencyRates('Cotação indisponível');
            }
        };

        fetchRates();
        const intervalId = setInterval(fetchRates, 60 * 60 * 1000);
        return () => clearInterval(intervalId);
    }, [exchangeRateApiKey, tickerModules]);

    useEffect(() => {
        const isEnabled = tickerModules.some(m => m.enabled);
        if (!isEnabled) {
            setTickerItems([]);
            return;
        }

        const items: TickerItem[] = [];
        const getModule = (id: TickerModule['id']) => tickerModules.find(m => m.id === id);

        if (getModule('onAir')?.enabled && currentTrack && isPlaying) {
            items.push({ label: 'NO AR', value: currentTrack.name });
        }
        if (getModule('upNext')?.enabled) {
            const nextTrack = playlist.find((item, index) => index > currentTrackIndex && !item.isOffline);
            if (nextTrack) {
                items.push({ label: 'A SEGUIR', value: nextTrack.name });
            }
        }
        if (getModule('weather')?.enabled && weather && !location.toLowerCase().includes('buscando')) {
            items.push({ label: `TEMPERATURA EM ${location.toUpperCase()}`, value: weather });
        }
        if (getModule('currencies')?.enabled && currencyRates) {
            items.push({ label: 'COTAÇÃO', value: currencyRates });
        }
        if (getModule('rss')?.enabled && rssHeadlines.length > 0) {
            items.push({ label: 'NOTÍCIAS', value: rssHeadlines[currentRssIndex] });
        }
        
        setTickerItems(items);

    }, [currentTrack, isPlaying, playlist, currentTrackIndex, weather, location, tickerModules, rssHeadlines, currencyRates, currentRssIndex]);

    const isTickerEnabled = tickerModules.some(m => m.enabled);

    const handleSaveRadioProgram = async (program: RadioProgram) => {
        await db.saveRadioProgram(program);
        setRadioPrograms(prev => {
            const existingIndex = prev.findIndex(p => p.id === program.id);
            if (existingIndex > -1) {
                const newPrograms = [...prev];
                newPrograms[existingIndex] = program;
                return newPrograms;
            }
            return [...prev, program];
        });
    };

    const handleDeleteRadioProgram = async (id: string) => {
        setConfirmation({
            title: "Confirmar Exclusão",
            message: "Tem certeza que deseja excluir este programa da grade?",
            onConfirm: async () => {
                await db.deleteRadioProgram(id);
                setRadioPrograms(prev => prev.filter(p => p.id !== id));
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete',
            onCancel: () => setConfirmation(null)
        });
    };

    const handleSaveCommercialContract = async (contract: CommercialContract) => {
        await db.saveCommercialContract(contract);
        setCommercialContracts(prev => {
            const existingIndex = prev.findIndex(p => p.id === contract.id);
            if (existingIndex > -1) {
                const newContracts = [...prev];
                newContracts[existingIndex] = contract;
                return newContracts;
            }
            return [...prev, contract];
        });
    };
    
    const handleDeleteCommercialContract = async (id: string) => {
        setConfirmation({
            title: "Confirmar Exclusão",
            message: "Tem certeza que deseja excluir este contrato comercial?",
            onConfirm: async () => {
                await db.deleteCommercialContract(id);
                setCommercialContracts(prev => prev.filter(c => c.id !== id));
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete',
            onCancel: () => setConfirmation(null)
        });
    };

    useEffect(() => {
        const checkCurrentProgram = () => {
            const now = new Date();
            const currentDay = now.getDay();
            const nowMins = now.getHours() * 60 + now.getMinutes();

            const activeProgram = radioPrograms.find(program => {
                const startMins = parseInt(program.startTime.split(':')[0], 10) * 60 + parseInt(program.startTime.split(':')[1], 10);
                const endMins = parseInt(program.endTime.split(':')[0], 10) * 60 + parseInt(program.endTime.split(':')[1], 10);

                if (startMins <= endMins) { // Same day program
                    return program.days.includes(currentDay) && nowMins >= startMins && nowMins <= endMins;
                } else { // Overnight program
                    const yesterday = (currentDay - 1 + 7) % 7;
                    // Check if it's the evening part (started today)
                    if (program.days.includes(currentDay) && nowMins >= startMins) {
                        return true;
                    }
                    // Check if it's the morning part (started yesterday)
                    if (program.days.includes(yesterday) && nowMins < endMins) {
                        return true;
                    }
                }
                return false;
            });

            setCurrentProgramName(activeProgram ? `NO AR: ${activeProgram.name}` : null);
        };

        checkCurrentProgram();
        const intervalId = setInterval(checkCurrentProgram, 30000);

        return () => clearInterval(intervalId);
    }, [radioPrograms]);

    const handleMetadata = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const audio = e.currentTarget;
        if (currentTrack?.isStream) {
            setDuration(Infinity);
        } else if (audio.duration && isFinite(audio.duration)) {
            setDuration(audio.duration);
        }
    };
    
    const updateProgress = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        // The lock check is the most important part of this fix.
        if (isChangingTrackRef.current) return;
        const audio = e.currentTarget;
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
    
        if (audio === activeAudio) {
            if (currentTrack?.isSnippet) {
                const { snippetStartTime = 0, snippetPlayDuration = 0 } = currentTrack;
                if (audio.currentTime >= snippetStartTime + snippetPlayDuration) {
                    handleNextTrack(true); 
                }
            }
            setCurrentTime(audio.currentTime);
        }
    };

    // --- CORREÇÃO DEFINITIVA: LÓGICA DE ATUALIZAÇÃO DE ESTADO SEGURA ---
    const handleShufflePlaylist = (mode: 'standard' | 'alternating' | 'preserve-vignettes') => {
        setPlaylist(currentPlaylist => {
            const startIndex = isPlaying && currentTrackIndex > -1 ? currentTrackIndex + 1 : 0;
            if (currentPlaylist.length - startIndex < 2) return currentPlaylist;
    
            const untouchedPart = currentPlaylist.slice(0, startIndex);
            const toShufflePart = currentPlaylist.slice(startIndex);
            let shuffledPart: PlaylistItem[];
    
            if (mode === 'standard') {
                shuffledPart = [...toShufflePart].sort(() => Math.random() - 0.5);
            } else if (mode === 'preserve-vignettes') {
                const musicToShuffle = toShufflePart.filter(item => item.type === 'music' && !item.isSnippet);
                const nonMusicItems = toShufflePart.map((item, index) => 
                    (item.type !== 'music' || item.isSnippet) ? { index, item } : null
                ).filter(Boolean) as { index: number; item: PlaylistItem }[];
    
                musicToShuffle.sort(() => Math.random() - 0.5);
    
                shuffledPart = [];
                let musicIdx = 0;
                for (let i = 0; i < toShufflePart.length; i++) {
                    const nonMusicItem = nonMusicItems.find(nm => nm.index === i);
                    if (nonMusicItem) {
                        shuffledPart.push(nonMusicItem.item);
                    } else if (musicIdx < musicToShuffle.length) {
                        shuffledPart.push(musicToShuffle[musicIdx++]);
                    }
                }
            } else { // alternating
                const groups = new Map<string, PlaylistItem[]>();
                toShufflePart.forEach(track => {
                    const key = track.sourceFolderPath || 'unknown';
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key)!.push(track);
                });
                
                groups.forEach(group => group.sort(() => Math.random() - 0.5));
    
                shuffledPart = [];
                const groupArrays = Array.from(groups.values());
                let maxLength = Math.max(...groupArrays.map(arr => arr.length));
                for (let i = 0; i < maxLength; i++) {
                    for (const group of groupArrays) {
                        if (i < group.length) shuffledPart.push(group[i]);
                    }
                }
            }
    
            const newPlaylist = [...untouchedPart, ...shuffledPart];
    
            if (!isPlaying) {
                setCurrentTrackIndex(startIndex > 0 ? currentTrackIndex : 0);
                setAutoPlay(false);
                setPlayedTracks(new Set(untouchedPart.map(item => item.id)));
            }
            
            return newPlaylist;
        });
    };

    // FIX: Add calculation for playlistFinishTime and trackFinishTime
    const playlistFinishTime = useMemo(() => {
        if (!isFinite(duration)) return null;
        let totalRemainingSeconds = duration - currentTime;
        for (let i = currentTrackIndex + 1; i < playlist.length; i++) {
            if (isFinite(playlist[i].duration)) {
                totalRemainingSeconds += playlist[i].duration;
            }
        }
        return new Date(Date.now() + totalRemainingSeconds * 1000);
    }, [currentTime, duration, currentTrackIndex, playlist]);
    
    const trackFinishTime = useMemo(() => {
        if (!isPlaying || !isFinite(duration)) {
            return null;
        }
        const remainingSeconds = duration - currentTime;
        return new Date(Date.now() + remainingSeconds * 1000);
    }, [isPlaying, currentTime, duration]);

    return (
        <div ref={appContainerRef} className={`app-container ${isTickerEnabled ? 'ticker-active' : ''}`}>
            <audio ref={audioRefA} onTimeUpdate={updateProgress} onLoadedMetadata={handleMetadata} onError={handlePlayerError}></audio>
            <audio ref={audioRefB} onTimeUpdate={updateProgress} onLoadedMetadata={handleMetadata} onError={handlePlayerError}></audio>
            <audio ref={vozBrasilAudioRef} crossOrigin="anonymous"></audio>
            {cartPads.map((pad, index) => (
                <audio 
                    key={pad.num} 
                    ref={el => { if (el) cartAudioRefs.current[index] = el; }}
                    src={cartObjectUrls[pad.num] || ''}
                ></audio>
            ))}

             <input
                type="file"
                ref={playlistLoadInputRef}
                style={{ display: 'none' }}
                accept=".rpl,application/json"
                onChange={handleLoadPlaylist}
            />

            <Header 
                onSavePlaylist={handleSavePlaylist}
                onOpenScheduler={() => setIsSchedulerModalOpen(true)}
                onOpenGenerator={() => setIsGeneratorModalOpen(true)}
                onLoadPlaylist={() => playlistLoadInputRef.current?.click()}
                onOpenTransmissao={() => setIsTransmissaoModalOpen(true)}
                onOpenOptions={() => setIsOptionsModalOpen(true)}
                onOpenLayoutOptions={() => setIsLayoutModalOpen(true)}
                onOpenFadeOptions={() => setIsFadeOptionsModalOpen(true)}
                onOpenDSP={() => setIsDSPModalOpen(true)}
                onOpenTeaser={() => setIsTeaserModalOpen(true)}
                onOpenStreamModal={() => setIsStreamModalOpen(true)}
                onOpenTickerOptions={() => setIsTickerOptionsModalOpen(true)}
                onOpenRepetitionRules={() => setIsRepetitionRulesModalOpen(true)}
                onOpenReports={() => setIsReportsModalOpen(true)}
                onOpenCoPilot={() => setCoPilotModalConfig({ mode: 'CONTENT_ASSISTANT', prompt: '', targetItemName: 'Pesquisa Geral', insertIndex: 0 })}
                onOpenRadioProgram={() => setIsRadioProgramModalOpen(true)}
                onOpenAILogs={() => setIsAILogsModalOpen(true)}
                onOpenCommercialContracts={() => setIsCommercialContractModalOpen(true)}
                onOpenLibraryManager={() => setIsLibraryManagerOpen(true)}
                onOpenRecordingModal={() => setIsRecordingModalOpen(true)}
                upcomingEventInfo={upcomingEventInfo}
                currentProgramName={currentProgramName}
                isBroadcasting={isBroadcasting}
                activeTheme={activeTheme}
                onThemeChange={setActiveTheme}
                isApiKeyMissing={isApiKeyMissing}
                location={location}
                weather={weather}
                formattedDate={formattedDate}
                formattedTime={formattedTime}
                time={time}
                refreshLocation={refreshLocation}
            />
            
            <main className={`main-content layout-${layoutMode}`}>
                <Library 
                    libraryTree={libraryTree}
                    onOpenCategorySelector={() => setIsCategorySelectionOpen(true)}
                    isLibraryConnected={categorizedHandles.size > 0}
                    onContextMenu={handleContextMenu}
                    onRequestPermission={handleRequestPermission}
                    libraryLoadError={libraryLoadError}
                    onClearLibraryHandles={handleClearLibraryHandles}
                />
                
                <div className="center-panel">
                    <PlayerTimers
                        trackCurrentTime={currentTime}
                        trackDuration={duration}
                        isPlaying={isPlaying}
                        trackFinishTime={trackFinishTime}
                    />
                    <Playlist 
                        playlist={playlist}
                        currentTrack={currentTrack}
                        currentTrackIndex={currentTrackIndex}
                        playedTracks={playedTracks}
                        onDrop={handleFileDrop}
                        onClear={handleClearPlaylist}
                        onClearPlayed={handleClearPlayedTracks}
                        onClearVignettes={handleClearVignettes}
                        onSelectTrack={handleSelectTrack}
                        onOpenVignetteModal={() => setIsVignetteModalOpen(true)}
                        onReorder={handleReorderPlaylist}
                        onContextMenu={handleContextMenu}
                        playlistFinishTime={playlistFinishTime}
                        onShuffle={handleShufflePlaylist}
                        openMenu={openMenu}
                        setOpenMenu={setOpenMenu}
                    />
                    <MicControls
                         isMicActive={isMicActive}
                         onToggleMic={handleToggleMic}
                         inputDevices={inputDevices}
                         outputDevices={outputDevices}
                         selectedInput={selectedInput}
                         onInputSelect={setSelectedInput}
                         selectedOutput={selectedOutput}
                         onOutputSelect={setSelectedOutput}
                         monitoringEnabled={monitoringEnabled}
                         onMonitoringChange={setMonitoringEnabled}
                         duckingEnabled={duckingEnabled}
                         onDuckingChange={setDuckingEnabled}
                         compressorEnabled={compressorEnabled}
                         onCompressorChange={setCompressorEnabled}
                    />
                    <Player
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        currentTime={currentTime}
                        duration={duration}
                        volume={volume}
                        isMicActive={isMicActive}
                        duckingEnabled={duckingEnabled}
                        onPlayPause={handlePlayPause}
                        onNext={() => handleNextTrack(true)}
                        onPrev={handlePrevTrack}
                        onStop={handleStop}
                        onSeek={handleSeek}
                        onVolumeChange={setVolume}
                        repeatMode={repeatMode}
                        onToggleRepeatAll={onToggleRepeatAll}
                        onToggleRepeatOne={onToggleRepeatOne}
                        isVozBrasilActive={isVozBrasilActive}
                        vozBrasilRemainingTime={vozBrasilRemainingTime}
                        onStopVozDoBrasil={handleStopVozDoBrasil}
                    />
                </div>
                <Cartwall 
                    pads={cartPads}
                    onPadClick={handlePadClick}
                    onPadDrop={handlePadDrop}
                    onContextMenu={handleContextMenu}
                />
            </main>
            
            {isTickerEnabled && <Ticker items={tickerItems} />}

            <ContextMenu menu={contextMenu} onAction={handleContextMenuAction} />

            {confirmation && (
                <ConfirmationModal 
                    isOpen={!!confirmation}
                    title={confirmation.title}
                    message={confirmation.message}
                    onConfirm={() => confirmation.onConfirm()}
                    onCancel={() => confirmation.onCancel ? confirmation.onCancel() : setConfirmation(null)}
                    confirmText={confirmation.confirmText}
                    cancelText={confirmation.cancelText}
                    isAlert={confirmation.isAlert}
                    confirmButtonClass={confirmation.confirmButtonClass}
                />
            )}

            <InsertVignettesModal 
                isOpen={isVignetteModalOpen}
                onClose={() => setIsVignetteModalOpen(false)}
                onInsert={handleInsertVignettes}
                libraryTree={libraryTree}
            />

            <SchedulerModal 
                isOpen={isSchedulerModalOpen}
                onClose={() => setIsSchedulerModalOpen(false)}
                events={schedulerEvents}
                onSaveEvent={handleSaveSchedulerEvent}
                onDeleteEvent={handleDeleteSchedulerEvent}
                libraryTree={libraryTree}
            />

            <OptionsModal 
                isOpen={isOptionsModalOpen}
                onClose={() => setIsOptionsModalOpen(false)}
                duckingVolume={duckingVolume}
                onDuckingVolumeChange={setDuckingVolume}
                openWeatherApiKey={openWeatherApiKey}
                onOpenWeatherApiKeyUpdate={setOpenWeatherApiKey}
                geminiApiKey={geminiApiKey}
                onGeminiApiKeyUpdate={setGeminiApiKey}
                exchangeRateApiKey={exchangeRateApiKey}
                onExchangeRateApiKeyUpdate={setExchangeRateApiKey}
                rssFeedUrl={rssFeedUrl}
                onRssFeedUrlUpdate={setRssFeedUrl}
                setConfirmation={setConfirmation}
            />

            <FadeOptionsModal
                isOpen={isFadeOptionsModalOpen}
                onClose={() => setIsFadeOptionsModalOpen(false)}
                settings={fadeSettings}
                onSettingsChange={setFadeSettings}
            />
            
            <TransmissaoModal
                isOpen={isTransmissaoModalOpen}
                onClose={() => setIsTransmissaoModalOpen(false)}
                encoders={encoders}
                setEncoders={setEncoders}
                analyserNode={masterAnalyserNodeRef.current}
                setConfirmation={setConfirmation}
                isBroadcasting={isBroadcasting}
                onToggleBroadcast={handleToggleBroadcast}
            />

            <PlaylistGeneratorModal
                isOpen={isGeneratorModalOpen}
                onClose={() => setIsGeneratorModalOpen(false)}
                libraryTree={libraryTree}
                setConfirmation={setConfirmation}
            />

            <TeaserModal
                isOpen={isTeaserModalOpen}
                onClose={() => setIsTeaserModalOpen(false)}
                onInsertTeaser={handleInsertTeaser}
                libraryTree={libraryTree}
            />
            
            <InsertStreamModal
                isOpen={isStreamModalOpen}
                onClose={() => setIsStreamModalOpen(false)}
                onInsert={handleInsertStream}
            />

            <TickerOptionsModal
                isOpen={isTickerOptionsModalOpen}
                onClose={() => setIsTickerOptionsModalOpen(false)}
                modules={tickerModules}
                onModulesChange={setTickerModules}
            />

            <RepetitionRulesModal
                isOpen={isRepetitionRulesModalOpen}
                onClose={() => setIsRepetitionRulesModalOpen(false)}
                rules={repetitionRules}
                onSave={setRepetitionRules}
            />
            
            <CategorySelectionModal 
                isOpen={isCategorySelectionOpen}
                onClose={() => setIsCategorySelectionOpen(false)}
                onSelectCategory={handleCategorySelected}
            />

            <LibraryManagerModal
                isOpen={isLibraryManagerOpen}
                onClose={() => setIsLibraryManagerOpen(false)}
                categorizedHandles={categorizedHandles}
                onAddFolder={(cat) => promptForFolder(cat)}
                onRemoveFolder={handleRemoveCategorizedFolder}
            />

            <LayoutModal
                isOpen={isLayoutModalOpen}
                onClose={() => setIsLayoutModalOpen(false)}
                currentLayout={layoutMode}
                onSelectLayout={setLayoutMode}
            />

            {isReportsModalOpen && (
                <ReportsModal
                    isOpen={isReportsModalOpen}
                    onClose={() => setIsReportsModalOpen(false)}
                    commercialContracts={commercialContracts}
                />
            )}
            
            <SubcategoryModal
                isOpen={isSubcategoryModalOpen}
                onClose={() => setIsSubcategoryModalOpen(false)}
                existingSubcategories={Object.keys((libraryTree['Músicas'] as MusicSubcategories) || {})}
                onConfirm={handleSubcategoryConfirmed}
            />
            
            <CoPilotModal
                isOpen={!!coPilotModalConfig}
                onClose={() => setCoPilotModalConfig(null)}
                config={coPilotModalConfig}
                geminiApiKey={geminiApiKey}
            />
            
            <RadioProgramModal
                isOpen={isRadioProgramModalOpen}
                onClose={() => setIsRadioProgramModalOpen(false)}
                programs={radioPrograms}
                onSaveProgram={handleSaveRadioProgram}
                onDeleteProgram={handleDeleteRadioProgram}
            />
            
            <AILogsModal
                isOpen={isAILogsModalOpen}
                onClose={() => setIsAILogsModalOpen(false)}
            />
            
            <DSPModal
                isOpen={isDSPModalOpen}
                onClose={() => setIsDSPModalOpen(false)}
                settings={dspSettings}
                onSettingsChange={setDspSettings}
            />
            
            <CommercialContractModal
                isOpen={isCommercialContractModalOpen}
                onClose={() => setIsCommercialContractModalOpen(false)}
                contracts={commercialContracts}
                onSaveContract={handleSaveCommercialContract}
                onDeleteContract={handleDeleteCommercialContract}
                libraryTree={libraryTree}
            />

            {isRecordingModalOpen && (
                 <RecordingModal
                    isOpen={isRecordingModalOpen}
                    onClose={() => setIsRecordingModalOpen(false)}
                    audioStream={recordingDestinationNodeRef.current?.stream || null}
                />
            )}


            {isLoading && !confirmation && (
                <div className="loading-overlay">
                    <div className="spinner"></div>
                    <p>Carregando ROADIC Automation...</p>
                </div>
            )}
        </div>
    );
};