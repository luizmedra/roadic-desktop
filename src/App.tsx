// FIX: Correct import statement for React hooks.
import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from 'react';

import { PlaylistItem, LibraryTree, SchedulerEvent, Encoder, FadeSettings, TeaserConfig, ConfirmationState, ContextMenuState, FileNode, CartPadType, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, TickerModule, TickerItem, RepetitionRules, LayoutMode, MusicSubcategories, PlaybackLogEntry, CoPilotModalConfig, RadioProgram, DSPSettings, CommercialContract, BlocoComercialInteligenteEvent } from './types';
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
        smartTransitions: false,
        analysisDuration: 3,
        silenceThreshold: -50,
        pauseDuration: 0.5,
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
    const [audioAnalysisCache, setAudioAnalysisCache] = useState(new Map<string, { introType: PlaylistItem['introType'], outroType: PlaylistItem['outroType'] }>());


    // --- Refs ---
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
    // FIX: Add ref to prevent race condition between onended event and crossfade logic.
    const isTransitioningRef = useRef(false);
    const silenceStartTimeRef = useRef<number | null>(null);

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
    
    const webSocketRef = useRef<WebSocket | null>(null);
    const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
    const mp3EncoderRef = useRef<any>(null);
    const encodersRef = useRef(encoders);
    useEffect(() => {
        encodersRef.current = encoders;
    }, [encoders]);

    const { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation } = useHeaderInfo({ openWeatherApiKey });
    
    const ensureAudioContext = useCallback(() => {
        if (audioContextRef.current) {
            if (audioContextRef.current.state === 'suspended') {
                audioContextRef.current.resume();
            }
            return;
        }
    
        console.log("Initializing AudioContext with DSP chain.");
        const context = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioContextRef.current = context;

        // --- MASTER INPUT BUS ---
        const dspChainIn = context.createGain();
        dspChainInNodeRef.current = dspChainIn;

        // --- DSP CHAIN ---
        // 1. Equalizer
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

        // 2. Compressor
        const dspCompressor = context.createDynamicsCompressor();
        dspCompressorNodeRef.current = dspCompressor;
        lastNode.connect(dspCompressor);
        
        // --- MASTER OUTPUT BUS ---
        const dspChainOut = context.createGain();
        dspChainOutNodeRef.current = dspChainOut;
        dspCompressor.connect(dspChainOut);
    
        // --- SPLIT TO BROADCAST & MONITOR ---
        const broadcastMixBus = context.createGain();
        broadcastMixBus.gain.value = 1.0;
        broadcastMixBusRef.current = broadcastMixBus;
        dspChainOut.connect(broadcastMixBus);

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
    
        // --- MIC CHAIN ---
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
    
        // --- AUDIO SOURCES ---
        const setupSource = (audioEl: HTMLAudioElement, sourceRef: React.MutableRefObject<MediaElementAudioSourceNode | null>, gainNodeRef: React.MutableRefObject<GainNode | null>) => {
            if (!audioEl || sourceRef.current) return;
            const source = context.createMediaElementSource(audioEl);
            sourceRef.current = source;
            const gainNode = context.createGain();
            gainNodeRef.current = gainNode;
            source.connect(gainNode);
            gainNode.connect(dspChainIn); // All sources go to the DSP input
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

    // --- NEW: Effect to apply DSP settings to audio nodes ---
    useEffect(() => {
        const { eq, compressor } = dspSettings;
        const context = audioContextRef.current;
        if (!context) return;
        
        // Apply EQ settings
        eqFilterNodesRef.current.forEach((filter, index) => {
            const freq = EQ_BANDS[index];
            const gain = eq.enabled ? (eq.bands[freq.toString()] || 0) : 0;
            filter.gain.setTargetAtTime(gain, context.currentTime, 0.01);
        });

        // Apply Compressor settings
        const compNode = dspCompressorNodeRef.current;
        if (compNode) {
            if (compressor.enabled) {
                compNode.threshold.setTargetAtTime(compressor.threshold, context.currentTime, 0.01);
                compNode.knee.setTargetAtTime(compressor.knee, context.currentTime, 0.01);
                compNode.ratio.setTargetAtTime(compressor.ratio, context.currentTime, 0.01);
                compNode.attack.setTargetAtTime(compressor.attack, context.currentTime, 0.01);
                compNode.release.setTargetAtTime(compressor.release, context.currentTime, 0.01);
            } else {
                // Set to neutral values to bypass the effect
                compNode.threshold.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.knee.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.ratio.setTargetAtTime(1, context.currentTime, 0.01);
                compNode.attack.setTargetAtTime(0, context.currentTime, 0.01);
                compNode.release.setTargetAtTime(0.1, context.currentTime, 0.01);
            }
        }

    }, [dspSettings]);

    const handleStop = useCallback(() => {
        if ('speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
        setIsPlaying(false);
        setAutoPlay(false);
        if (audioRefA.current) { audioRefA.current.pause(); audioRefA.current.currentTime = 0; }
        if (audioRefB.current) { audioRefB.current.pause(); audioRefB.current.currentTime = 0; }
        setCurrentTrackIndex(-1);
        setPlayedTracks(new Set());
    }, []);
    
    const { upcomingEventInfo } = useScheduler({
        events: schedulerEvents, libraryTree, playlist, setPlaylist,
        currentTrackIndex, isPlaying, handleStop, setAutoPlay, setCurrentTrackIndex,
        schedulerLastRan, setSchedulerLastRan,
    });

    // DB Persistence: Load on mount
    useEffect(() => {
        const runInit = async () => {
            try {
                await db.initDB();

                // Tarefa 1: Carregar todas as configurações não relacionadas a arquivos.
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
                    // FIX: Merge loaded settings with defaults to prevent errors with new properties.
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
                    // FIX: Merge loaded settings with defaults.
                    if (loadedRepetitionRules) setRepetitionRules(prev => ({ ...prev, ...loadedRepetitionRules }));
                    if (loadedSubMap) setFolderSubcategoryMap(loadedSubMap);
                    if (loadedRadioPrograms) setRadioPrograms(loadedRadioPrograms);
                    // FIX: Deep merge loaded DSP settings with defaults.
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
                    // Continua a execução para carregar pelo menos a biblioteca
                }

                // Tarefa 2: Carregar os handles da biblioteca (ponto comum de falha)
                try {
                    const loadedHandleKeys = await db.getAllKeys('categorizedHandles');
                    const loadedHandlesData = await db.getAllVals<FileSystemDirectoryHandle | FileSystemDirectoryHandle[]>('categorizedHandles');
                    if (loadedHandlesData && loadedHandlesData.length > 0) {
                        const storedHandles = new Map<string, FileSystemDirectoryHandle[]>();
                        for (let i = 0; i < loadedHandlesData.length; i++) {
                            const key = loadedHandleKeys![i];
                            if (typeof key === 'string') {
                                const handlesOrHandle = loadedHandlesData[i];
                                const handlesArray = Array.isArray(handlesOrHandle) ? handlesOrHandle : [handlesOrHandle];
                                storedHandles.set(key, handlesArray);
                            }
                        }
                        setCategorizedHandles(storedHandles);
                    }
                } catch (error) {
                    console.error("Critical error loading library handles from DB. Library will be unavailable.", error);
                    setCategorizedHandles(new Map()); // Garante que a biblioteca fique vazia
                }

                setIsLoadSuccessful(true); // Marca que o carregamento foi bem-sucedido
            } catch (dbError) {
                console.error("FATAL: Failed to initialize database. Application cannot save data.", dbError);
                setIsLoadSuccessful(false); // Garante que NADA será salvo
                setConfirmation({
                    title: "Erro Crítico de Banco de Dados",
                    message: "Não foi possível iniciar o banco de dados. Suas alterações não serão salvas. Tente reiniciar a aplicação.",
                    isAlert: true,
                    onConfirm: () => setConfirmation(null)
                });
            } finally {
                setIsLoading(false);
            }
        };
        
        runInit();
    }, []);

    // --- DB Persistence: Save on change (agora com a proteção isLoadSuccessful) ---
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
        const gainA = monitorPlayerGainNodeRefA.current;
        const gainB = monitorPlayerGainNodeRefB.current;
        const gainVoz = monitorVozBrasilGainNodeRef.current;
        const gainCartwall = monitorCartwallGainNodeRef.current;
        
        const targetPlayerVolume = isDucking && duckingEnabled ? duckingVolume : volume;

        if (gainA) gainA.gain.value = targetPlayerVolume;
        if (gainB) gainB.gain.value = targetPlayerVolume;
        if (gainVoz) gainVoz.gain.value = volume; 
        if (gainCartwall) gainCartwall.gain.value = volume;

    }, [volume, isDucking, duckingEnabled, duckingVolume]);

    // FIX: This useEffect now correctly routes the microphone audio to the broadcast
    // and monitor buses, bypassing the main program mix to prevent unwanted feedback.
    // It also properly handles the compressor state, ensuring the monitor path
    // works whether the compressor is enabled or not.
    useEffect(() => {
        const context = audioContextRef.current;
        const broadcastBus = broadcastMixBusRef.current;
        const compressor = micCompressorNodeRef.current;
        const monitorGain = micMonitorGainNodeRef.current;
    
        const cleanup = () => {
            // Disconnect everything to be safe on re-run or unmount.
            if (micSourceNodeRef.current) {
                try { micSourceNodeRef.current.disconnect(); } catch (e) {}
                micSourceNodeRef.current = null;
            }
            if (compressor) {
                // A single disconnect removes all outgoing connections.
                try { compressor.disconnect(); } catch (e) {}
            }
        };
    
        if (isMicActive && micStreamRef.current && context && broadcastBus && compressor && monitorGain) {
            const source = context.createMediaStreamSource(micStreamRef.current);
            micSourceNodeRef.current = source;
            
            if (compressorEnabled) {
                // Path WITH compressor: source -> compressor -> [broadcastBus, monitorGain]
                source.connect(compressor);
                compressor.connect(broadcastBus); // To broadcast
                compressor.connect(monitorGain);  // To monitor
            } else {
                // Path WITHOUT compressor: source -> [broadcastBus, monitorGain]
                source.connect(broadcastBus); // To broadcast
                source.connect(monitorGain);  // To monitor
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

    const currentTrack = playlist[currentTrackIndex] || null;
    
    const handleNextTrack = useCallback(async (isManualSkip = false) => {
        // FIX: If a manual skip happens during a transition, allow it but stop the transition.
        if (isTransitioningRef.current && isManualSkip) {
            isTransitioningRef.current = false;
        } else if (isTransitioningRef.current) {
            return;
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
    
        const newPlayedTracks = finishedTrack ? new Set(playedTracks).add(finishedTrack.id) : new Set(playedTracks);
        const shouldRemoveFinishedTrack = finishedTrack?.transient === true || finishedTrack?.isSnippet === true;
        
        const futurePlaylist = shouldRemoveFinishedTrack 
            ? playlist.filter(p => p.id !== finishedTrack.id) 
            : playlist;
    
        const searchStartIndex = shouldRemoveFinishedTrack
            ? currentTrackIndex 
            : currentTrackIndex + 1;
    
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
                const freshPlayedTracks = new Set<string>();
                const firstPlayableOnRepeat = playlistForRepeat.findIndex(item => !item.isOffline && !item.isDuplicate);
    
                if (firstPlayableOnRepeat !== -1) {
                    setPlaylist(playlistForRepeat);
                    setPlayedTracks(freshPlayedTracks);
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
        setCurrentTrackIndex(nextIndex);
        setAutoPlay(true);
    
    }, [playlist, currentTrackIndex, playedTracks, repeatMode, handleStop]);
    
    const handleStopVozDoBrasil = useCallback(() => {
        if (vozBrasilAudioRef.current) {
            vozBrasilAudioRef.current.pause();
            vozBrasilAudioRef.current.src = '';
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

    // FIX: Aprimora a função de resolução de tipo para priorizar a categoria da biblioteca,
    // garantindo que a classificação seja sempre precisa, independentemente do que está salvo
    // em um arquivo de playlist antigo.
    const resolvePlaylistItemType = useCallback((_pItem: { type?: string }, node: FileNode | null): PlaylistItem['type'] => {
        // 1. A categoria na biblioteca é a fonte da verdade.
        if (node) {
            const category = findCategoryForPath(node.path);
            if (category === 'Spots Comerciais') return 'commercial';
            if (category && VIGNETTE_CATEGORIES.includes(category)) return 'vignette';
        }
        // 2. O padrão é 'music'.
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
            return false;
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

                const resolvedItems = await Promise.all(
                    (parsedContent as { path: string, type: 'music' | 'vignette' | 'commercial', name: string }[]).map(async (pItem) => {
                        const node = findNodeByPath(pItem.path, libraryTree);
                        // FIX: Utiliza a função central e corrigida para garantir o tipo correto.
                        const itemType = resolvePlaylistItemType(pItem, node);

                        if (node && node.file) {
                            const duration = await getAudioDuration(node.file);
                            const metadata = extractMetadataFromPath(node.path, node.name);
                            return {
                                id: `evt_pl_${node.path}_${Date.now()}_${Math.random()}`, name: pItem.name,
                                path: node.path, file: node.file, duration, formattedDuration: formatDuration(duration),
                                type: itemType, isOffline: node.isOffline, transient: isTransient,
                                artist: metadata.artist, album: metadata.album,
                            };
                        }
                        return { 
                            ...pItem, id: `evt_pl_offline_${pItem.path}`, isOffline: true, 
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
                
                // Verificação de data: o contrato deve estar ativo hoje.
                if (c.startDate > todayStr || c.endDate < todayStr) return false;

                const isOvernight = c.startTime >= c.endTime;

                if (isOvernight) {
                    // Caso 1: Parte noturna do dia (ex: hoje às 23:50 para um contrato 23:00-02:00)
                    // Verifica se o dia de hoje está na programação E se a hora atual é depois da hora de início.
                    const inEveningPortion = c.days.includes(dayOfWeek) && timeStr >= c.startTime;

                    // Caso 2: Parte da manhã do dia seguinte (ex: hoje às 01:30 para um contrato 23:00-02:00)
                    // Verifica se o dia ANTERIOR estava na programação E se a hora atual é antes da hora de término.
                    const yesterday = (dayOfWeek - 1 + 7) % 7;
                    const inMorningPortion = c.days.includes(yesterday) && timeStr < c.endTime;
                    
                    return inEveningPortion || inMorningPortion;
                } else { // Contrato no mesmo dia (ex: 09:00-18:00)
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
                        contractId: contract.id, // Link to contract
                    };
                }
                return null;
            }))).filter(Boolean) as PlaylistItem[];

            newItems.push(...resolvedItems);

        } else if (schedulerEvent.action === 'tocar_teaser_salvo') {
             const teaserConfig = JSON.parse((schedulerEvent as TocarTeaserSalvoEvent).teaserContent) as TeaserConfig;
             // FIX: The variable 'config' was not defined. It should be 'teaserConfig'.
             const teaserItems = await generateTeaserItems(teaserConfig, playlist, placeholderIndex);
             newItems.push(...teaserItems);
        }
        
        setPlaylist(p => {
            const index = p.findIndex(item => item.id === placeholder.id);
            if (index > -1) {
                const newPlaylist = [...p];
                const loadBehavior = (schedulerEvent as CarregarPlaylistEvent)?.loadBehavior;

                if (schedulerEvent.action === 'carregar_playlist' && loadBehavior === 'clear') return newItems;
                if (schedulerEvent.action === 'carregar_playlist' && loadBehavior === 'append') {
                    newPlaylist.splice(index, 1);
                    return [...newPlaylist, ...newItems];
                }

                if (newItems.length > 0) {
                    newPlaylist.splice(index, 1, ...newItems);
                } else {
                    console.warn(`[Scheduler] Could not resolve event "${schedulerEvent.name}". Removing placeholder.`);
                    newPlaylist.splice(index, 1);
                }
                return newPlaylist;
            }
            return p;
        });

        return true;
    }, [playlist, libraryTree, weather, commercialContracts, generateTeaserItems, handleStartVozDoBrasil, resolvePlaylistItemType]);
    
    useLayoutEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        
        const playTrack = async () => {
            ensureAudioContext();
            if (!currentTrack || !activeAudio || isVozBrasilActive) return;

            if (currentTrack.duration > 0) {
                // FIX: Revalida o tipo do áudio no momento do log para garantir precisão máxima.
                const trackNode = findNodeByPath(currentTrack.path, libraryTree);
                const itemType = currentTrack.isStream 
                    ? 'stream' 
                    : resolvePlaylistItemType(currentTrack, trackNode);

                // FIX: Map PlaylistItem type to PlaybackLogEntry type to fix type mismatch.
                // Placeholders are logged as 'other'.
                const logType: PlaybackLogEntry['type'] = 
                    (itemType === 'event_placeholder' || itemType === 'bloco_comercial_placeholder') 
                    ? 'other' 
                    : itemType;

                await db.addLogEntry({
                    source: 'Playlist',
                    type: logType,
                    name: currentTrack.name,
                    path: currentTrack.path,
                    artist: currentTrack.artist || null,
                    duration: currentTrack.duration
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
                        handleNextTrack();
                        return;
                     }
                 } else {
                    console.warn("Attempted to play a track without a file or stream URL:", currentTrack);
                    handleNextTrack();
                    return;
                 }
            }

            if (currentTrack.isSnippet && currentTrack.snippetStartTime) {
                activeAudio.currentTime = currentTrack.snippetStartTime;
            } else {
                 activeAudio.currentTime = 0;
            }

            try {
                activeAudio.load();
                await activeAudio.play();
                setIsPlaying(true);
            } catch (error) {
                console.error("Error playing audio:", error);
                setIsPlaying(false);
            }
        };

        const runPlayback = async () => {
            if (autoPlay && currentTrackIndex > -1 && currentTrack) {
                setAutoPlay(false);
    
                if (currentTrack.type === 'event_placeholder' || currentTrack.type === 'bloco_comercial_placeholder') {
                    const resolutionStarted = await resolvePlaceholderAtIndex(currentTrackIndex);
                    if (resolutionStarted) {
                        const isClearAction = currentTrack.event?.action === 'carregar_playlist' && (currentTrack.event as CarregarPlaylistEvent).loadBehavior === 'clear';
                        if (isClearAction) {
                            setCurrentTrackIndex(0);
                        }
                        if (currentTrack.event?.action !== 'voz_brasil') {
                            setAutoPlay(true);
                        }
                    } else {
                        handleNextTrack();
                    }
                } else {
                    playTrack();
                }
            }
        };
    
        runPlayback();
    }, [autoPlay, currentTrackIndex, playlist, currentTrack, handleNextTrack, isVozBrasilActive, resolvePlaceholderAtIndex, ensureAudioContext, libraryTree, resolvePlaylistItemType]);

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
        if (playlist[index]?.isOffline || playlist[index]?.isDuplicate) return;
    
        const newPlayedTracks = new Set<string>();
        for (let i = 0; i < index; i++) {
            newPlayedTracks.add(playlist[i].id);
        }
        setPlayedTracks(newPlayedTracks);
    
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
                const actualIndex = currentTrackIndex - 1 - prevIndex;
                 setCurrentTrackIndex(actualIndex);
                 setAutoPlay(true);
            }
        }
    };

    const handleShufflePlaylist = (mode: 'standard' | 'alternating' | 'preserve-vignettes') => {
        setPlaylist(prev => {
            const startIndex = isPlaying && currentTrackIndex > -1 ? currentTrackIndex + 1 : 0;
            if (prev.length - startIndex < 2) return prev;

            const untouchedPart = prev.slice(0, startIndex);
            const toShufflePart = prev.slice(startIndex);

            let shuffledPart: PlaylistItem[];

            if (mode === 'standard') {
                shuffledPart = [...toShufflePart];
                for (let i = shuffledPart.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffledPart[i], shuffledPart[j]] = [shuffledPart[j], shuffledPart[i]];
                }
            } else if (mode === 'preserve-vignettes') {
                const musicToShuffle: PlaylistItem[] = [];
                const nonMusicItems: { index: number; item: PlaylistItem }[] = [];

                toShufflePart.forEach((item, index) => {
                    if (item.type === 'music' && !item.isSnippet) {
                        musicToShuffle.push(item);
                    } else {
                        nonMusicItems.push({ index, item });
                    }
                });

                for (let i = musicToShuffle.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [musicToShuffle[i], musicToShuffle[j]] = [musicToShuffle[j], musicToShuffle[i]];
                }

                const result: PlaylistItem[] = [];
                let musicIdx = 0;
                for (let i = 0; i < toShufflePart.length; i++) {
                    const nonMusicItem = nonMusicItems.find(nm => nm.index === i);
                    if (nonMusicItem) {
                        result.push(nonMusicItem.item);
                    } else {
                        if (musicIdx < musicToShuffle.length) {
                            result.push(musicToShuffle[musicIdx]);
                            musicIdx++;
                        }
                    }
                }
                shuffledPart = result;
            } else { // alternating
                const groups = new Map<string, PlaylistItem[]>();
                toShufflePart.forEach(track => {
                    const key = track.sourceFolderPath || (track.path.includes('/') ? track.path.substring(0, track.path.lastIndexOf('/')) : track.path) || 'unknown';
                    if (!groups.has(key)) {
                        groups.set(key, []);
                    }
                    groups.get(key)!.push(track);
                });

                if (groups.size <= 1) {
                    shuffledPart = [...toShufflePart];
                    for (let i = shuffledPart.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        [shuffledPart[i], shuffledPart[j]] = [shuffledPart[j], shuffledPart[i]];
                    }
                } else {
                    groups.forEach(group => {
                        for (let i = group.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [group[i], group[j]] = [group[j], group[i]];
                        }
                    });

                    shuffledPart = [];
                    const groupArrays = Array.from(groups.values());
                    let maxLength = 0;
                    groupArrays.forEach(arr => {
                        if (arr.length > maxLength) {
                            maxLength = arr.length;
                        }
                    });

                    for (let i = 0; i < maxLength; i++) {
                        for (const group of groupArrays) {
                            if (i < group.length) {
                                shuffledPart.push(group[i]);
                            }
                        }
                    }
                }
            }

            const newPlaylist = [...untouchedPart, ...shuffledPart];

            if (!isPlaying) {
                setCurrentTrackIndex(0);
                setAutoPlay(false);
                setPlayedTracks(new Set());
            }

            return newPlaylist;
        });
    };

    const handleMetadata = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const audio = e.currentTarget;
        if (currentTrack?.isStream) {
            setDuration(Infinity);
        } else if (audio.duration && isFinite(audio.duration)) {
            setDuration(audio.duration);
        }
    };
    
    const updateProgress = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const audio = e.currentTarget;
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
    
        if (audio === activeAudio) {
            if (currentTrack?.isSnippet) {
                const { snippetStartTime = 0, snippetPlayDuration = 0 } = currentTrack;
                if (audio.currentTime >= snippetStartTime + snippetPlayDuration) {
                    handleNextTrack();
                }
            }
            setCurrentTime(audio.currentTime);
        }
    };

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

    const handleTrackEnd = () => {
        const audio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        // FIX: Add check for isTransitioningRef to prevent the onended event from interfering with a crossfade.
        if (!audio || isTransitioningRef.current) return;
        if (repeatMode === 'one' && currentTrack) {
            audio.currentTime = 0;
            audio.play();
        } else {
            handleNextTrack();
        }
    };

    useEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (!isPlaying || !activeAudio || !isFinite(activeAudio.duration) || currentTrack?.isStream) {
            silenceStartTimeRef.current = null;
            return;
        }
    
        if (repeatMode === 'one') {
            return;
        }

        if (activeAudio.duration > 30) {
            const timeUntilEnd = activeAudio.duration - activeAudio.currentTime;
            if (timeUntilEnd < 15) {
                const activeAnalyser = masterAnalyserNodeRef.current;
                if (activeAnalyser) {
                    const bufferLength = activeAnalyser.frequencyBinCount;
                    const dataArray = new Uint8Array(bufferLength);
                    activeAnalyser.getByteFrequencyData(dataArray);
                    
                    let sum = 0;
                    for (let i = 0; i < bufferLength; i++) {
                        sum += (dataArray[i] / 128.0) * (dataArray[i] / 128.0);
                    }
                    const rms = Math.sqrt(sum / bufferLength);

                    const SILENCE_THRESHOLD = 0.005;
                    const SILENCE_DURATION_MS = 1800;
                    
                    if (rms < SILENCE_THRESHOLD) {
                        if (silenceStartTimeRef.current === null) {
                            silenceStartTimeRef.current = Date.now();
                        } else if (Date.now() - silenceStartTimeRef.current > SILENCE_DURATION_MS) {
                            console.log(`Silence detected on "${currentTrack?.name}". Skipping.`);
                            handleNextTrack();
                            silenceStartTimeRef.current = null;
                            return; 
                        }
                    } else {
                        silenceStartTimeRef.current = null;
                    }
                }
            } else {
                silenceStartTimeRef.current = null;
            }
        }
    
        if (!fadeSettings.enabled || isTransitioningRef.current) return;
        
        const nextIndex = playlist.findIndex((track, index) => index > currentTrackIndex && !track.isOffline);
        if (nextIndex === -1) return;
        
        const nextTrack = playlist[nextIndex];
        
        if (currentTrack?.type !== 'music' || nextTrack.type !== 'music' || currentTrack.isSnippet || nextTrack.isSnippet) return;
        if (activeAudio.duration < fadeSettings.minDuration || nextTrack.duration < fadeSettings.minDuration) return;

        const timeRemaining = activeAudio.duration - activeAudio.currentTime;
        if (timeRemaining > fadeSettings.overlap) return;
    
        // FIX: Set the isTransitioningRef to true at the start of the transition.
        isTransitioningRef.current = true;
        
        const inactiveAudio = activePlayerRef.current === 'a' ? audioRefB.current : audioRefA.current;
        const activeMonitorGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefA.current : monitorPlayerGainNodeRefB.current;
        const inactiveMonitorGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefB.current : monitorPlayerGainNodeRefA.current;
        const context = audioContextRef.current;

        const performTransition = (transitionType: 'crossfade' | 'hardcut' | 'pausefade') => {
            if (!context) { isTransitioningRef.current = false; return; }
            
            const now = context.currentTime;

            if (transitionType === 'hardcut') {
                handleNextTrack(true);
                isTransitioningRef.current = false;
                return;
            }

            if (inactiveAudio && nextTrack.file) {
                inactiveAudio.src = URL.createObjectURL(nextTrack.file);
                inactiveAudio.currentTime = 0;
            }

            const fadeOutDuration = Math.min(fadeSettings.fadeOut, timeRemaining);

            if (activeMonitorGain) {
                activeMonitorGain.gain.cancelScheduledValues(now);
                activeMonitorGain.gain.setValueAtTime(activeMonitorGain.gain.value, now);
                activeMonitorGain.gain.linearRampToValueAtTime(0, now + fadeOutDuration);
            }
            
            const transitionEnd = () => {
                if (activeAudio) activeAudio.pause();
                
                if (activeMonitorGain) {
                    const targetVolume = isMicActive && duckingEnabled ? duckingVolume : volume;
                    activeMonitorGain.gain.cancelScheduledValues(context.currentTime);
                    activeMonitorGain.gain.setValueAtTime(targetVolume, context.currentTime);
                }
                
                setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
                setCurrentTrackIndex(nextIndex);
                
                activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
                // FIX: Set the isTransitioningRef to false at the end of the transition.
                isTransitioningRef.current = false;
            };

            if (transitionType === 'pausefade') {
                 setTimeout(() => {
                    if (inactiveAudio) inactiveAudio.play().catch(console.error);
                    if (inactiveMonitorGain) {
                        inactiveMonitorGain.gain.cancelScheduledValues(context.currentTime);
                        inactiveMonitorGain.gain.setValueAtTime(0, context.currentTime);
                        inactiveMonitorGain.gain.linearRampToValueAtTime(isMicActive && duckingEnabled ? duckingVolume : volume, context.currentTime + fadeSettings.fadeOut);
                    }
                    setTimeout(transitionEnd, fadeSettings.pauseDuration * 1000);
                 }, fadeOutDuration * 1000);
            } else { // crossfade
                if (inactiveAudio) inactiveAudio.play().catch(console.error);
                if (inactiveMonitorGain) {
                    inactiveMonitorGain.gain.cancelScheduledValues(now);
                    inactiveMonitorGain.gain.setValueAtTime(0, now);
                    inactiveMonitorGain.gain.linearRampToValueAtTime(isMicActive && duckingEnabled ? duckingVolume : volume, now + fadeOutDuration);
                }
                setTimeout(transitionEnd, fadeOutDuration * 1000);
            }
        };
        
        if (fadeSettings.smartTransitions && currentTrack.outroType && nextTrack.introType) {
            if (currentTrack.outroType === 'cold' && nextTrack.introType === 'impact') {
                performTransition('hardcut');
            } else if (currentTrack.outroType === 'soft' && nextTrack.introType === 'soft') {
                performTransition('pausefade');
            } else {
                performTransition('crossfade');
            }
        } else {
            performTransition('crossfade');
        }
        
    }, [currentTime, isPlaying, currentTrack, currentTrackIndex, playlist, fadeSettings, volume, isMicActive, duckingEnabled, duckingVolume, handleNextTrack, repeatMode]);

    const trackFinishTime = useMemo(() => {
        if (isPlaying && isFinite(duration) && duration > 0) {
            return new Date(Date.now() + (duration - currentTime) * 1000);
        }
        return null;
    }, [isPlaying, duration, currentTime]);

    const analyzeTrack = useCallback(async (file: File, path: string): Promise<{ introType: PlaylistItem['introType'], outroType: PlaylistItem['outroType'] }> => {
        const cached = audioAnalysisCache.get(path);
        if (cached) return cached;
    
        try {
            const context = new OfflineAudioContext(1, 44100 * 1, 44100);
            const arrayBuffer = await file.arrayBuffer();
            const audioBuffer = await context.decodeAudioData(arrayBuffer.slice(0)); // copy buffer
    
            const duration = audioBuffer.duration;
            const analysisSamples = Math.floor(fadeSettings.analysisDuration * audioBuffer.sampleRate);
    
            if (duration < fadeSettings.analysisDuration * 2) {
                return { introType: 'normal', outroType: 'fade' };
            }
    
            const data = audioBuffer.getChannelData(0);
    
            // Intro Analysis
            const introData = data.subarray(0, analysisSamples);
            let maxIntroAmp = 0;
            for (let i = 0; i < introData.length; i++) maxIntroAmp = Math.max(maxIntroAmp, Math.abs(introData[i]));
            const introType: PlaylistItem['introType'] = maxIntroAmp > 0.5 ? 'impact' : (maxIntroAmp < 0.1 ? 'soft' : 'normal');
    
            // Outro Analysis
            const outroData = data.subarray(data.length - analysisSamples);
            let avgOutroAmp = 0;
            for (let i = 0; i < outroData.length; i++) avgOutroAmp += Math.abs(outroData[i]);
            avgOutroAmp /= outroData.length;
            const outroDBFS = 20 * Math.log10(avgOutroAmp + 1e-9); // Add epsilon to avoid log(0)
            const outroType: PlaylistItem['outroType'] = outroDBFS < fadeSettings.silenceThreshold ? 'cold' : (outroDBFS < -25 ? 'soft' : 'fade');
    
            const result = { introType, outroType };
            setAudioAnalysisCache(prev => new Map(prev).set(path, result));
            return result;
    
        } catch (e) {
            console.error("Audio analysis failed for", path, e);
            return { introType: 'normal', outroType: 'fade' };
        }
    }, [fadeSettings.analysisDuration, fadeSettings.silenceThreshold, audioAnalysisCache]);

    const handleFileDrop = useCallback(async (dataTransfer: DataTransfer, dropIndex: number) => {
        const path = dataTransfer.getData('application/x-roadic-node-path');
        const nodeType = dataTransfer.getData('application/x-roadic-node-type');
        if (!path) return;
    
        const node = findNodeByPath(path, libraryTree);
        if (!node) return;
    
        const filesToAdd: FileNode[] = node.type === 'folder' 
            ? flattenFolder(node).filter(f => f.type === 'file') 
            : [node];
    
        const newItemsPromises = filesToAdd.map(async (fileNode): Promise<PlaylistItem | null> => {
            if (!fileNode.file) return null;
            const duration = await getAudioDuration(fileNode.file);
            const metadata = extractMetadataFromPath(fileNode.path, fileNode.name);
            const itemType = resolvePlaylistItemType({ type: undefined }, fileNode);
            const name = itemType === 'vignette' ? `[VINHETA] ${fileNode.name}` : itemType === 'commercial' ? `[COMERCIAL] ${fileNode.name}` : fileNode.name;
            const sourceFolderPath = fileNode.path.includes('/') ? fileNode.path.substring(0, fileNode.path.lastIndexOf('/')) : fileNode.path;
    
            return {
                id: `${fileNode.path}-${Date.now()}-${Math.random()}`, name, duration,
                formattedDuration: formatDuration(duration),
                file: fileNode.file, path: fileNode.path, type: itemType,
                artist: metadata.artist, album: metadata.album,
                sourceFolderPath,
            };
        });

        const newItems = (await Promise.all(newItemsPromises)).filter((i): i is PlaylistItem => i !== null);
        if (newItems.length === 0) return;
        
        // --- Smart Transition Analysis ---
        newItems.forEach(item => {
            if (item.type === 'music' && item.file) {
                analyzeTrack(item.file, item.path).then(result => {
                    setPlaylist(currentPlaylist => {
                        const itemIndex = currentPlaylist.findIndex(p => p.id === item.id);
                        if (itemIndex > -1) {
                            const updatedPlaylist = [...currentPlaylist];
                            updatedPlaylist[itemIndex] = { ...updatedPlaylist[itemIndex], ...result };
                            return updatedPlaylist;
                        }
                        return currentPlaylist;
                    });
                });
            }
        });
    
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
    }, [playlist, libraryTree, resolvePlaylistItemType, analyzeTrack]);
    
    const handleClearPlaylist = () => {
        setConfirmation({
            title: "Limpar Playlist",
            message: "Tem certeza que deseja remover todos os itens da playlist?",
            onConfirm: () => {
                handleStop();
                setPlaylist([]);
                db.setVal('playlist', 'currentPlaylist', []);
                setConfirmation(null);
            },
            confirmButtonClass: 'btn-confirm-delete'
        });
    };

    const handleClearPlayedTracks = useCallback(() => {
        const currentPlayingTrack = playlist[currentTrackIndex];
        const newPlaylist = playlist.filter(item => 
            (currentPlayingTrack && item.id === currentPlayingTrack.id) || 
            (!playedTracks.has(item.id) && !item.isDuplicate)
        );

        const newCurrentTrackIndex = currentPlayingTrack 
            ? newPlaylist.findIndex(item => item.id === currentPlayingTrack.id) 
            : -1;

        setPlaylist(newPlaylist);
        db.setVal('playlist', 'currentPlaylist', stripFileObjects(newPlaylist));
        setCurrentTrackIndex(newCurrentTrackIndex);
    }, [playlist, currentTrackIndex, playedTracks]);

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
    
        if (toProcessPart.filter(item => item.type === 'music' && !item.isSnippet).length === 0) return;
    
        const vignetteFiles = flattenFolder(vignetteFolder).filter(f => f.type === 'file' && f.file);
        if (vignetteFiles.length === 0) return;
    
        const vignetteItemsWithDuration = await Promise.all(
            vignetteFiles.map(async (vignetteFileNode): Promise<PlaylistItem | null> => {
                if (!vignetteFileNode.file) return null;
                const duration = await getAudioDuration(vignetteFileNode.file);
                return {
                    id: `${vignetteFileNode.path}-${Date.now()}-${Math.random()}`,
                    name: `[VINHETA] ${vignetteFileNode.name}`,
                    duration, formattedDuration: formatDuration(duration),
                    file: vignetteFileNode.file, path: vignetteFileNode.path, type: 'vignette' as const,
                };
            })
        ).then(items => items.filter((i): i is PlaylistItem => i !== null));
    
        if (vignetteItemsWithDuration.length === 0) return;
        
        const getRandomVignette = () => {
            const randomVignette = vignetteItemsWithDuration[Math.floor(Math.random() * vignetteItemsWithDuration.length)];
            return { ...randomVignette, id: `${randomVignette.path}-${Date.now()}-${Math.random()}` };
        };
    
        const processedPlaylistPart: PlaylistItem[] = [];
        let musicCounter = 0;
        let firstVignetteInserted = false;

        for (const item of toProcessPart) {
            if (item.type === 'music' && !item.isSnippet) {
                if (!firstVignetteInserted) {
                    processedPlaylistPart.push(getRandomVignette());
                    firstVignetteInserted = true;
                }
                processedPlaylistPart.push(item);
                musicCounter++;

                if (musicCounter > 0 && musicCounter % frequency === 0) {
                    processedPlaylistPart.push(getRandomVignette());
                }
            } else {
                processedPlaylistPart.push(item);
            }
        }
    
        setPlaylist([...untouchedPart, ...processedPlaylistPart]);
    };
    
    // EFFECT TO BUILD LIBRARY TREE AND HYDRATE FILES FROM HANDLES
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
                                filesMap.forEach((file, path) => allFilesMap.set(normPath(path), file));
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
    
        setCategorizedHandles(prevMap => {
            const newMap = new Map(prevMap);
            const currentHandles = newMap.get(category) || [];
            const newHandles = [...currentHandles, handle];
            newMap.set(category, newHandles);
            db.setVal('categorizedHandles', category, newHandles);
            return newMap;
        });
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
        setCategorizedHandles(prevMap => {
            const newMap = new Map(prevMap);
            const currentHandles = newMap.get(category) || [];
            const newHandles = currentHandles.filter(h => h.name !== handleToRemove.name);
    
            if (newHandles.length > 0) {
                newMap.set(category, newHandles);
                db.setVal('categorizedHandles', category, newHandles);
            } else {
                newMap.delete(category);
                db.deleteVal('categorizedHandles', category);
            }
            return newMap;
        });
    };

    const handleRequestPermission = useCallback(async (node: FileNode) => {
        // Encontra o handle raiz correspondente ao nó offline clicado.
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
            // Solicita a permissão ao usuário
            const permission = await rootHandle.requestPermission({ mode: 'read' });
            if (permission === 'granted') {
                // Se concedida, força a re-hidratação da biblioteca, que agora encontrará a permissão.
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
                // No actions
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
                prompt: `Crie um texto curto para rádio com curiosidades sobre a música "${getTitleFromFileName(item.name)}". O texto deve ser puramente informativo, para o locutor ler.`,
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
        if (!contextMenu) return;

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
                
                const newPlaylistItemsPromises = (loadedItems as { path: string, type: 'music' | 'vignette' | 'commercial', name: string }[]).map(async (item) => {
                    const node = findNodeByPath(item.path, libraryTree);
                    const resolvedType = resolvePlaylistItemType(item, node);
                    if (node && node.file) {
                         const duration = await getAudioDuration(node.file);
                         const metadata = extractMetadataFromPath(node.path, node.name);
                         const analysisResult = await analyzeTrack(node.file, node.path);
                         return {
                            id: `${node.path}-${Date.now()}-${Math.random()}`,
                            name: item.name || node.name,
                            duration,
                            formattedDuration: formatDuration(duration),
                            file: node.file,
                            path: node.path,
                            type: resolvedType,
                            isOffline: node.isOffline,
                            artist: metadata.artist,
                            album: metadata.album,
                            ...analysisResult
                         };
                    }
                    return {
                        id: `${item.path}-${Date.now()}-${Math.random()}`,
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
        
        db.addLogEntry({
            source: 'Cartwall',
            type: 'cartwall',
            name: pad.name,
            path: pad.path || 'N/A',
            artist: null, 
            duration: pad.totalDuration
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
        const activeEncoder = encoders.find(e => e.enabled);
    
        if (!activate || !activeEncoder) {
            console.log('[Broadcast] Deactivating broadcast.');
            setIsBroadcasting(false);
            if (audioWorkletNodeRef.current) {
                audioWorkletNodeRef.current.port.onmessage = null;
                audioWorkletNodeRef.current.disconnect();
                audioWorkletNodeRef.current = null;
            }
            if (webSocketRef.current) {
                if (webSocketRef.current.readyState === WebSocket.OPEN && mp3EncoderRef.current) {
                    const finalMp3Data = mp3EncoderRef.current.flush();
                    if (finalMp3Data.length > 0) {
                        try { webSocketRef.current.send(finalMp3Data); } catch(e) { console.warn("Error sending flush data on close", e); }
                    }
                }
                webSocketRef.current.close();
                webSocketRef.current = null;
            }
            mp3EncoderRef.current = null;
            setEncoders(prev => prev.map(enc => ({ ...enc, status: 'inactive', statusMessage: 'Desativado' })));
            return;
        }
    
        console.log('[Broadcast] Activating broadcast for encoder:', activeEncoder.name);
        ensureAudioContext();
        const context = audioContextRef.current;
        if (!context || context.state === 'closed') {
            console.error('[Broadcast] AudioContext not available.');
            setConfirmation({ title: "Erro de Áudio", message: "O motor de áudio não está pronto. Tente reiniciar a aplicação.", isAlert: true, onConfirm: () => setConfirmation(null) });
            return;
        }
        if (context.state === 'suspended') {
            await context.resume();
        }
    
        setIsBroadcasting(true);
        setEncoders(prev => prev.map(enc => enc.id === activeEncoder.id ? { ...enc, status: 'connecting', statusMessage: 'Conectando...' } : enc));
    
        const proxyUrl = `ws://localhost:8080/`;
        const ws = new WebSocket(proxyUrl);
        webSocketRef.current = ws;
    
        ws.onopen = async () => {
            try {
                console.log("[Broadcast] WebSocket to proxy opened. Sending headers.");
                const headers = {
                    serverType: activeEncoder.serverType, address: activeEncoder.address, port: activeEncoder.port,
                    mountOrSid: activeEncoder.mountOrSid, password: activeEncoder.password, bitrate: activeEncoder.bitrate,
                    sampleRate: context.sampleRate, stationName: activeEncoder.stationName, stationDescription: activeEncoder.stationDescription,
                    stationGenre: activeEncoder.stationGenre, stationUrl: activeEncoder.stationUrl,
                };
                ws.send(JSON.stringify({ type: 'headers', data: headers }));
                
                console.log("[Broadcast] Initializing LAME MP3 encoder.");
                mp3EncoderRef.current = new lamejs.Mp3Encoder(1, context.sampleRate, activeEncoder.bitrate);
    
                console.log("[Broadcast] Setting up AudioWorklet.");
                await context.audioWorklet.addModule('encoder-processor.js');
                const workletNode = new AudioWorkletNode(context, 'encoder-processor');
                audioWorkletNodeRef.current = workletNode;
    
                workletNode.port.onmessage = (event) => {
                    if (ws.readyState === WebSocket.OPEN && mp3EncoderRef.current && event.data.type === 'pcm') {
                        const pcmFloat32 = event.data.data;
                        if (pcmFloat32 && pcmFloat32.length > 0) {
                            const pcmInt16 = new Int16Array(pcmFloat32.length);
                            for (let i = 0; i < pcmFloat32.length; i++) {
                                const s = Math.max(-1, Math.min(1, pcmFloat32[i]));
                                pcmInt16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                            }
                            
                            const mp3Data = mp3EncoderRef.current.encodeBuffer(pcmInt16);
                            if (mp3Data.length > 0) {
                                ws.send(mp3Data);
                            }
                        }
                    }
                };
    
                broadcastMixBusRef.current?.connect(workletNode);
                console.log("[Broadcast] Audio graph connected. Streaming is active.");
                setEncoders(prev => prev.map(enc => enc.id === activeEncoder.id ? { ...enc, status: 'active', statusMessage: 'Ativo' } : enc));
            
            } catch (err) {
                 console.error("[Broadcast] Error during setup:", err);
                 const errorMessage = err instanceof Error ? err.message : String(err);
                 setConfirmation({
                     title: "Erro de Transmissão",
                     message: `Não foi possível iniciar o processador de áudio. Erro: ${errorMessage}`,
                     isAlert: true,
                     onConfirm: () => setConfirmation(null),
                 });
                 handleToggleBroadcast(false);
            }
        };
    
        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'proxy_error') {
                    console.error('[Broadcast] Received error from proxy:', data.message);
                    setConfirmation({
                        title: "Erro de Transmissão",
                        message: `O servidor proxy retornou um erro: ${data.message}`,
                        isAlert: true,
                        onConfirm: () => setConfirmation(null),
                    });
                    handleToggleBroadcast(false);
                }
            } catch (e) {
                console.warn("[Broadcast] Received non-JSON message from proxy, likely a server response:", event.data);
            }
        };
    
        ws.onerror = (event) => {
            console.error("[Broadcast] WebSocket Error:", event);
            setConfirmation({
                title: "Erro de Transmissão",
                message: "Não foi possível conectar ao servidor de proxy interno (WebSocket). Verifique se o aplicativo foi reiniciado e nenhuma outra aplicação está usando a porta 8080.",
                isAlert: true,
                onConfirm: () => setConfirmation(null),
            });
            handleToggleBroadcast(false);
        };
    
        ws.onclose = (event) => {
            console.log(`[Broadcast] WebSocket to proxy closed. Code: ${event.code}, Reason: ${event.reason}`);
            if (isBroadcasting) {
                handleToggleBroadcast(false);
            }
        };
    
    }, [encoders, isBroadcasting, ensureAudioContext]);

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
            const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

            const activeProgram = radioPrograms.find(program => {
                const isToday = program.days.includes(currentDay);
                if (!isToday) return false;

                return program.startTime <= currentTime && program.endTime > currentTime;
            });

            setCurrentProgramName(activeProgram ? `NO AR: ${activeProgram.name}` : null);
        };

        checkCurrentProgram();
        const intervalId = setInterval(checkCurrentProgram, 30000);

        return () => clearInterval(intervalId);
    }, [radioPrograms]);

    return (
        <div className={`app-container ${isTickerEnabled ? 'ticker-active' : ''}`}>
            <audio ref={audioRefA} onTimeUpdate={updateProgress} onEnded={handleTrackEnd} onLoadedMetadata={handleMetadata} onError={handlePlayerError}></audio>
            <audio ref={audioRefB} onTimeUpdate={updateProgress} onEnded={handleTrackEnd} onLoadedMetadata={handleMetadata} onError={handlePlayerError}></audio>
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
                upcomingEventInfo={upcomingEventInfo}
                currentProgramName={currentProgramName}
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
                        onSelectTrack={handleSelectTrack}
                        onOpenVignetteModal={() => setIsVignetteModalOpen(true)}
                        onReorder={handleReorderPlaylist}
                        onContextMenu={handleContextMenu}
                        playlistFinishTime={playlistFinishTime}
                        onShuffle={handleShufflePlaylist}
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
                        onSeek={(time) => { if(audioRefA.current) audioRefA.current.currentTime = time; if(audioRefB.current) audioRefB.current.currentTime = time; }}
                        onVolumeChange={setVolume}
                        repeatMode={repeatMode}
                        onToggleRepeatAll={() => setRepeatMode(prev => prev === 'all' ? 'off' : 'all')}
                        onToggleRepeatOne={() => setRepeatMode(prev => prev === 'one' ? 'off' : 'one')}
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
            
            {isCategorySelectionOpen && <CategorySelectionModal isOpen={isCategorySelectionOpen} onClose={() => setIsCategorySelectionOpen(false)} onSelectCategory={handleCategorySelected} />}
            {isSubcategoryModalOpen && (
                <SubcategoryModal
                    isOpen={isSubcategoryModalOpen}
                    onClose={() => {
                        setIsSubcategoryModalOpen(false);
                        setCategoryForSubcategorization(null);
                    }}
                    onConfirm={handleSubcategoryConfirmed}
                    existingSubcategories={
                        libraryTree['Músicas'] && !Array.isArray(libraryTree['Músicas'])
                            ? Object.keys(libraryTree['Músicas'])
                            : []
                    }
                />
            )}
            {isLibraryManagerOpen && <LibraryManagerModal isOpen={isLibraryManagerOpen} onClose={() => setIsLibraryManagerOpen(false)} categorizedHandles={categorizedHandles} onAddFolder={(cat) => promptForFolder(cat)} onRemoveFolder={handleRemoveCategorizedFolder} />}
            {contextMenu && <ContextMenu menu={contextMenu} onAction={handleContextMenuAction} />}
            {confirmation && <ConfirmationModal isOpen={!!confirmation} {...confirmation} onCancel={() => setConfirmation(null)} />}
            {isVignetteModalOpen && <InsertVignettesModal isOpen={isVignetteModalOpen} onClose={() => setIsVignetteModalOpen(false)} onInsert={handleInsertVignettes} libraryTree={libraryTree} />}
            {isSchedulerModalOpen && <SchedulerModal isOpen={isSchedulerModalOpen} onClose={() => setIsSchedulerModalOpen(false)} events={schedulerEvents} onSaveEvent={handleSaveSchedulerEvent} onDeleteEvent={handleDeleteSchedulerEvent} libraryTree={libraryTree} />}
            {isOptionsModalOpen && <OptionsModal isOpen={isOptionsModalOpen} onClose={() => setIsOptionsModalOpen(false)} duckingVolume={duckingVolume} onDuckingVolumeChange={setDuckingVolume} openWeatherApiKey={openWeatherApiKey} onOpenWeatherApiKeyUpdate={setOpenWeatherApiKey} geminiApiKey={geminiApiKey} onGeminiApiKeyUpdate={setGeminiApiKey} exchangeRateApiKey={exchangeRateApiKey} onExchangeRateApiKeyUpdate={setExchangeRateApiKey} rssFeedUrl={rssFeedUrl} onRssFeedUrlUpdate={setRssFeedUrl} setConfirmation={setConfirmation} />}
            {isLayoutModalOpen && <LayoutModal isOpen={isLayoutModalOpen} onClose={() => setIsLayoutModalOpen(false)} currentLayout={layoutMode} onSelectLayout={setLayoutMode} />}
            {isFadeOptionsModalOpen && <FadeOptionsModal isOpen={isFadeOptionsModalOpen} onClose={() => setIsFadeOptionsModalOpen(false)} settings={fadeSettings} onSettingsChange={setFadeSettings} />}
            {isTransmissaoModalOpen && <TransmissaoModal isOpen={isTransmissaoModalOpen} onClose={() => setIsTransmissaoModalOpen(false)} encoders={encoders} setEncoders={setEncoders} analyserNode={masterAnalyserNodeRef.current} setConfirmation={setConfirmation} isBroadcasting={isBroadcasting} onToggleBroadcast={handleToggleBroadcast} />}
            {isGeneratorModalOpen && <PlaylistGeneratorModal isOpen={isGeneratorModalOpen} onClose={() => setIsGeneratorModalOpen(false)} libraryTree={libraryTree} setConfirmation={setConfirmation} />}
            {isTeaserModalOpen && <TeaserModal isOpen={isTeaserModalOpen} onClose={() => setIsTeaserModalOpen(false)} onInsertTeaser={async (config) => {
                const items = await generateTeaserItems(config, playlist, currentTrackIndex + 1);
                if (items.length > 0) {
                     setPlaylist(p => {
                        const newP = [...p];
                        newP.splice(currentTrackIndex + 1, 0, ...items);
                        return newP;
                    });
                }
            }} libraryTree={libraryTree} />}
            {isStreamModalOpen && <InsertStreamModal isOpen={isStreamModalOpen} onClose={() => setIsStreamModalOpen(false)} onInsert={(name, url) => {
                const streamItem: PlaylistItem = {
                    id: `stream_${url}_${Date.now()}`,
                    name: `[STREAM] ${name}`,
                    path: url,
                    duration: Infinity,
                    formattedDuration: 'STREAM',
                    type: 'music',
                    isStream: true,
                };
                setPlaylist(p => {
                    const newP = [...p];
                    newP.splice(currentTrackIndex + 1, 0, streamItem);
                    return newP;
                });
            }} />}
            {isTickerOptionsModalOpen && <TickerOptionsModal isOpen={isTickerOptionsModalOpen} onClose={() => setIsTickerOptionsModalOpen(false)} modules={tickerModules} onModulesChange={setTickerModules} />}
            {isRepetitionRulesModalOpen && <RepetitionRulesModal isOpen={isRepetitionRulesModalOpen} onClose={() => setIsRepetitionRulesModalOpen(false)} rules={repetitionRules} onSave={setRepetitionRules} />}
            {isReportsModalOpen && <ReportsModal isOpen={isReportsModalOpen} onClose={() => setIsReportsModalOpen(false)} commercialContracts={commercialContracts} />}
            {coPilotModalConfig && <CoPilotModal isOpen={!!coPilotModalConfig} onClose={() => setCoPilotModalConfig(null)} config={coPilotModalConfig} geminiApiKey={geminiApiKey} />}
            {isRadioProgramModalOpen && <RadioProgramModal isOpen={isRadioProgramModalOpen} onClose={() => setIsRadioProgramModalOpen(false)} programs={radioPrograms} onSaveProgram={handleSaveRadioProgram} onDeleteProgram={handleDeleteRadioProgram} />}
            {isAILogsModalOpen && <AILogsModal isOpen={isAILogsModalOpen} onClose={() => setIsAILogsModalOpen(false)} />}
            {isDSPModalOpen && <DSPModal isOpen={isDSPModalOpen} onClose={() => setIsDSPModalOpen(false)} settings={dspSettings} onSettingsChange={setDspSettings} />}
            {isCommercialContractModalOpen && <CommercialContractModal isOpen={isCommercialContractModalOpen} onClose={() => setIsCommercialContractModalOpen(false)} contracts={commercialContracts} onSaveContract={handleSaveCommercialContract} onDeleteContract={handleDeleteCommercialContract} libraryTree={libraryTree} />}
        </div>
    );
}