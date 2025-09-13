// ===== ARQUIVO App.tsx - PARTE 1 de 2 =====

import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from 'react';

import { PlaylistItem, LibraryTree, SchedulerEvent, Encoder, FadeSettings, TeaserConfig, ConfirmationState, ContextMenuState, FileNode, CartPadType, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, TickerModule, TickerItem, RepetitionRules, LayoutMode, MusicSubcategories } from './types';
import { normPath, getAudioDuration, VIGNETTE_CATEGORIES, findNodeByPath, flattenFolder, formatDuration, VOZ_DO_BRASIL_STREAM_URL, VOZ_DO_BRASIL_DURATION_SECONDS, CARTWALL_KEYS, CARTWALL_COLORS, AUDIO_EXTENSIONS, FOLDER_CATEGORIES, buildTreeFromHandle, stripFileObjects, extractMetadataFromPath, checkRepetitionRules, getTitleFromFileName, getArtistsFromString } from './utils';
import { useScheduler, useHeaderInfo } from './hooks';
import * as db from './db';
import { SubcategoryModal } from './components/modals/SubcategoryModal';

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
    categorizedHandles: Map<string, any>,
    onAddFolder: (category: string) => void,
    onRemoveFolder: (category: string, subcategory: string | null, handle: FileSystemDirectoryHandle) => Promise<void>,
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
                            const categoryData = categorizedHandles.get(category);
                            // Lógica para listar todas as pastas, mesmo as aninhadas em subcategorias
                            const handleList: FileSystemDirectoryHandle[] = !categoryData ? [] : Array.isArray(categoryData) ? categoryData : Object.values(categoryData).flat();

                            return (
                                <li key={category} className="library-manager-item">
                                    <div className="item-header">
                                        <h4 className="item-title">{category}</h4>
                                        <button className="btn-add-folder" onClick={() => onAddFolder(category)}>
                                            <Icon name="add" style={{ fontSize: '18px' }}/> Adicionar Pasta
                                        </button>
                                    </div>
                                    {handleList.length > 0 ? (
                                        <ul className="connected-folder-list">
                                            {handleList.map(handle => (
                                                <li key={handle.name} className="connected-folder-item">
                                                    <span className="folder-path" title={handle.name}>{handle.name}</span>
                                                    <button className="btn-remove-folder" onClick={() => onRemoveFolder(category, null, handle)}>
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

const DEFAULT_MUSIC_SUBCATEGORIES = [
    'Blues & Jazz', 'Bossa Nova', 'Carnaval', 'Eletrônica', 'Flash Back / Anos 80',
    'Gospel / Religiosa', 'Hip Hop / Rap', 'Instrumental', 'MPB', 'Nacionais',
    'Pop', 'Reggae', 'Regional', 'Rock', 'Samba & Pagode', 'Sertanejo',
];


// Helper function for Electron fallback
const toFileURL = (filePath: string): string | null => {
    if (!filePath || typeof filePath !== 'string') return null;
    if (typeof window !== 'undefined' && (window as any).electron) {
        return `file://${filePath}`;
    }
    return null;
};

const App = () => {
    const [isLoading, setIsLoading] = useState(true);
    const [isHydrated, setIsHydrated] = useState(false);
    const [activeTheme, setActiveTheme] = useState('dark-theme');
    const [layoutMode, setLayoutMode] = useState<LayoutMode>('default');
    const [libraryTree, setLibraryTree] = useState<LibraryTree>({});
    const [categorizedHandles, setCategorizedHandles] = useState<Map<string, FileNode[] | MusicSubcategories>>(new Map());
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
    const [isSubcategoryModalOpen, setIsSubcategoryModalOpen] = useState(false);

    // Data and Config States
    const [schedulerEvents, setSchedulerEvents] = useState<SchedulerEvent[]>([]);
    const [schedulerLastRan, setSchedulerLastRan] = useState<Record<string, number>>({});
    const [encoders, setEncoders] = useState<Encoder[]>([]);
    const [userMusicSubcategories, setUserMusicSubcategories] = useState<string[]>([]);
    const [openWeatherApiKey, setOpenWeatherApiKey] = useState('646c68dc178a72ff1dc7582ad7ab94cd');
    const [exchangeRateApiKey, setExchangeRateApiKey] = useState('');
    const [fadeSettings, setFadeSettings] = useState<FadeSettings>({ enabled: true, overlap: 6, fadeOut: 3, minDuration: 15 });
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

    // --- Refs ---
    const playlistLoadInputRef = useRef<HTMLInputElement>(null);
    const cartAudioRefs = useRef<(HTMLAudioElement | null)[]>([]);
    const cartSourceNodeRefs = useRef<(MediaElementAudioSourceNode | null)[]>([]);
    const micStreamRef = useRef<MediaStream | null>(null);
    const micAudioRef = useRef<HTMLAudioElement>(null);
    const cartObjectUrlsRef = useRef(cartObjectUrls);
    cartObjectUrlsRef.current = cartObjectUrls;


    // Fade Engine Refs
    const audioRefA = useRef<HTMLAudioElement>(null);
    const audioRefB = useRef<HTMLAudioElement>(null);
    const playerPathRefA = useRef<string | null>(null);
    const playerPathRefB = useRef<string | null>(null);
    const activePlayerRef = useRef<'a' | 'b'>('a');
    const isTransitioningRef = useRef(false);
    const silenceStartTimeRef = useRef<number | null>(null);

    // Voz do Brasil Refs
    const vozBrasilAudioRef = useRef<HTMLAudioElement>(null);
    const preVozBrasilStateRef = useRef({ wasPlaying: false, trackIndex: -1 });

    // Transmission Engine Refs
    const audioContextRef = useRef<AudioContext | null>(null);
    const masterAnalyserNodeRef = useRef<AnalyserNode | null>(null);
    const playerSourceNodeRefA = useRef<MediaElementAudioSourceNode | null>(null);
    const playerSourceNodeRefB = useRef<MediaElementAudioSourceNode | null>(null);
    const vozBrasilSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
    const micSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const playerGainNodeRefA = useRef<GainNode | null>(null);
    const playerGainNodeRefB = useRef<GainNode | null>(null);
    const cartwallGainNodeRef = useRef<GainNode | null>(null);
    const vozBrasilGainNodeRef = useRef<GainNode | null>(null);
    const masterMixBusRef = useRef<GainNode | null>(null);
    const micCompressorNodeRef = useRef<DynamicsCompressorNode | null>(null);
    
    // --- Custom Hooks ---
    const { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation } = useHeaderInfo({ openWeatherApiKey });
    
    const ensureAudioContext = useCallback(() => {
        if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
            audioContextRef.current.resume();
        }

        if (!audioContextRef.current) {
            console.log("Inicializando AudioContext e gráfico de áudio...");
            const context = new (window.AudioContext || (window as any).webkitAudioContext)();
            audioContextRef.current = context;

            const masterAnalyser = context.createAnalyser();
            masterAnalyser.smoothingTimeConstant = 0.8;
            masterAnalyser.fftSize = 256;
            masterAnalyserNodeRef.current = masterAnalyser;

            const compressor = context.createDynamicsCompressor();
            compressor.threshold.setValueAtTime(-50, context.currentTime);
            compressor.knee.setValueAtTime(40, context.currentTime);
            compressor.ratio.setValueAtTime(12, context.currentTime);
            compressor.attack.setValueAtTime(0, context.currentTime);
            compressor.release.setValueAtTime(0.25, context.currentTime);
            micCompressorNodeRef.current = compressor;
            
            const masterMixBus = context.createGain();
            masterMixBusRef.current = masterMixBus;
            
            masterMixBus.connect(context.destination);
            masterMixBus.connect(masterAnalyser);
            
            if (audioRefA.current) {
                const sourceA = context.createMediaElementSource(audioRefA.current);
                playerSourceNodeRefA.current = sourceA;
                const gainA = context.createGain();
                playerGainNodeRefA.current = gainA;
                sourceA.connect(gainA).connect(masterMixBus);
            }
            if (audioRefB.current) {
                const sourceB = context.createMediaElementSource(audioRefB.current);
                playerSourceNodeRefB.current = sourceB;
                const gainB = context.createGain();
                playerGainNodeRefB.current = gainB;
                sourceB.connect(gainB).connect(masterMixBus);
            }
            if (vozBrasilAudioRef.current) {
                const sourceVoz = context.createMediaElementSource(vozBrasilAudioRef.current);
                vozBrasilSourceNodeRef.current = sourceVoz;
                const gainVoz = context.createGain();
                vozBrasilGainNodeRef.current = gainVoz;
                sourceVoz.connect(gainVoz);
                gainVoz.connect(masterMixBus);
            }

            const cartwallGain = context.createGain();
            cartwallGainNodeRef.current = cartwallGain;
            cartwallGain.connect(masterMixBus);
            
            cartAudioRefs.current.forEach((audioEl, index) => {
                if (audioEl && !cartSourceNodeRefs.current[index]) {
                     try {
                        const source = context.createMediaElementSource(audioEl);
                        source.connect(cartwallGainNodeRef.current!);
                        cartSourceNodeRefs.current[index] = source;
                    } catch (e) {
                         if (!(e instanceof DOMException && e.name === 'InvalidStateError')) {
                            console.error("Erro ao criar a fonte de áudio inicial do cartwall:", e);
                        }
                    }
                }
            });
        }
    }, []);

    const handleStop = useCallback(() => {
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

    // --- DB Persistence: Load on mount ---
    useEffect(() => {
        const loadData = async () => {
            await db.initDB();
            const [
                loadedPlaylist, loadedCartwall, loadedScheduler, loadedTheme, loadedVolume, 
                loadedFade, loadedEncoders, loadedWeatherApiKey, loadedExchangeRateApiKey, loadedDuckingVol, 
                loadedDuckingEnabled, loadedMonitoringEnabled, loadedTickerModules,
                loadedRssUrl, loadedSchedulerLastRan, loadedHandleKeys, loadedHandlesData,
                loadedRepetitionRules, loadedLayoutMode, loadedUserMusicSubcategories,
            ] = await Promise.all([
                db.getVal<PlaylistItem[]>('playlist', 'currentPlaylist'),
                db.getVal<CartPadType[]>('cartwall', 'mainCartwall'),
                db.getVal<SchedulerEvent[]>('scheduler', 'mainScheduler'),
                db.getVal<string>('settings', 'activeTheme'),
                db.getVal<number>('settings', 'volume'),
                db.getVal<FadeSettings>('settings', 'fadeSettings'),
                db.getVal<Encoder[]>('settings', 'encoders'),
                db.getVal<string>('settings', 'openWeatherApiKey'),
                db.getVal<string>('settings', 'exchangeRateApiKey'),
                db.getVal<number>('settings', 'duckingVolume'),
                db.getVal<boolean>('settings', 'duckingEnabled'),
                db.getVal<boolean>('settings', 'monitoringEnabled'),
                db.getVal<TickerModule[]>('settings', 'tickerModules'),
                db.getVal<string>('settings', 'rssFeedUrl'),
                db.getVal<Record<string, number>>('settings', 'schedulerLastRan'),
                db.getAllKeys('categorizedHandles'),
                db.getAllVals<any>('categorizedHandles'),
                db.getVal<RepetitionRules>('settings', 'repetitionRules'),
                db.getVal<LayoutMode>('settings', 'layoutMode'),
                db.getVal<string[]>('settings', 'userMusicSubcategories'),
            ]);

            if (loadedPlaylist) setPlaylist(loadedPlaylist.map(p => ({...p, file: undefined, isOffline: true })));
            if (loadedCartwall) setCartPads(loadedCartwall.map(p => ({...p, file: null, isOffline: true })));
            if (loadedScheduler) setSchedulerEvents(loadedScheduler);
            if (loadedTheme) setActiveTheme(loadedTheme);
            if (loadedLayoutMode) setLayoutMode(loadedLayoutMode);
            if (loadedVolume !== undefined) setVolume(loadedVolume);
            if (loadedFade) setFadeSettings(loadedFade);
            if (loadedEncoders) setEncoders(loadedEncoders);
            if (loadedWeatherApiKey) setOpenWeatherApiKey(loadedWeatherApiKey);
            if (loadedExchangeRateApiKey) setExchangeRateApiKey(loadedExchangeRateApiKey);
            if (loadedDuckingVol !== undefined) setDuckingVolume(loadedDuckingVol);
            if (loadedDuckingEnabled !== undefined) setDuckingEnabled(loadedDuckingEnabled);
            if (loadedMonitoringEnabled !== undefined) setMonitoringEnabled(loadedMonitoringEnabled);
            if (loadedRssUrl) setRssFeedUrl(loadedRssUrl);
            if (loadedSchedulerLastRan) setSchedulerLastRan(loadedSchedulerLastRan);
            if (loadedRepetitionRules) setRepetitionRules(loadedRepetitionRules);
            if (loadedUserMusicSubcategories) setUserMusicSubcategories(loadedUserMusicSubcategories);
            
            const defaultIds = new Set(DEFAULT_TICKER_MODULES.map(m => m.id));
            if (Array.isArray(loadedTickerModules) && loadedTickerModules.length > 0 && loadedTickerModules.every(m => defaultIds.has(m.id))) {
                 setTickerModules(loadedTickerModules);
            } else {
                setTickerModules(DEFAULT_TICKER_MODULES);
            }
            
            if (loadedHandlesData.length > 0) {
                const storedHandles = new Map<string, FileNode[] | MusicSubcategories>();
                for (let i = 0; i < loadedHandlesData.length; i++) {
                    const key = loadedHandleKeys[i];
                    if (typeof key === 'string') {
                        storedHandles.set(key, loadedHandlesData[i]);
                    }
                }
                setCategorizedHandles(storedHandles);
            }

            setIsLoading(false);
        };
        loadData();
    }, []);

    // --- DB Persistence: Save on change ---
    useEffect(() => { if (!isLoading) db.setVal('playlist', 'currentPlaylist', stripFileObjects(playlist)); }, [playlist, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('cartwall', 'mainCartwall', stripFileObjects(cartPads)); }, [cartPads, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('scheduler', 'mainScheduler', schedulerEvents); }, [schedulerEvents, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'schedulerLastRan', schedulerLastRan); }, [schedulerLastRan, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'activeTheme', activeTheme); }, [activeTheme, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'layoutMode', layoutMode); }, [layoutMode, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'volume', volume); }, [volume, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'fadeSettings', fadeSettings); }, [fadeSettings, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'encoders', encoders); }, [encoders, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'openWeatherApiKey', openWeatherApiKey); }, [openWeatherApiKey, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'exchangeRateApiKey', exchangeRateApiKey); }, [exchangeRateApiKey, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'duckingVolume', duckingVolume); }, [duckingVolume, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'duckingEnabled', duckingEnabled); }, [duckingEnabled, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'monitoringEnabled', monitoringEnabled); }, [monitoringEnabled, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'tickerModules', tickerModules); }, [tickerModules, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'rssFeedUrl', rssFeedUrl); }, [rssFeedUrl, isLoading]);
    useEffect(() => { if (!isLoading) db.setVal('settings', 'repetitionRules', repetitionRules); }, [repetitionRules, isLoading]);
    // --- NOVO 'useEffect' PARA SALVAR AS SUBCATEGORIAS DO USUÁRIO ---
    useEffect(() => { if (!isLoading) db.setVal('settings', 'userMusicSubcategories', userMusicSubcategories); }, [userMusicSubcategories, isLoading]);


    // Cleanup for Object URLs on unmount
    useEffect(() => {
        return () => {
            Object.values(cartObjectUrlsRef.current).forEach(url => URL.revokeObjectURL(url));
        }
    }, []);

    // --- Theme ---
    useEffect(() => { document.body.className = activeTheme; }, [activeTheme]);
    
    // --- Audio Engine Initialization ---
    useEffect(() => {
        return () => { audioContextRef.current?.close().catch(console.error); };
    }, []); 

    // --- Volume and Ducking Management ---
    const isAnyCartPadPlaying = useMemo(() => cartPads.some(p => p.isPlaying), [cartPads]);

    useEffect(() => {
        setIsDucking(isMicActive || isAnyCartPadPlaying);
    }, [isMicActive, isAnyCartPadPlaying]);

    useEffect(() => {
        const gainA = playerGainNodeRefA.current;
        const gainB = playerGainNodeRefB.current;
        const gainVoz = vozBrasilGainNodeRef.current;
        const gainCartwall = cartwallGainNodeRef.current;
        
        const targetPlayerVolume = isDucking && duckingEnabled ? duckingVolume : volume;

        if (gainA) gainA.gain.value = targetPlayerVolume;
        if (gainB) gainB.gain.value = targetPlayerVolume;
        if (gainVoz) gainVoz.gain.value = volume;
        if (gainCartwall) gainCartwall.gain.value = volume;

    }, [volume, isDucking, duckingEnabled, duckingVolume]);

    // --- Mic Source Connection ---
    useEffect(() => {
        const context = audioContextRef.current;
        const masterMix = masterMixBusRef.current;
        const compressor = micCompressorNodeRef.current;
    
        const cleanup = () => {
            if (micSourceNodeRef.current) {
                micSourceNodeRef.current.disconnect();
                micSourceNodeRef.current = null;
            }
            if (compressor) {
                try { compressor.disconnect(); } catch (e) { /* ignore */ }
            }
        };
    
        if (isMicActive && micStreamRef.current && context && masterMix && compressor) {
            const source = context.createMediaStreamSource(micStreamRef.current);
            micSourceNodeRef.current = source;
            
            if (compressorEnabled) {
                source.connect(compressor);
                compressor.connect(masterMix);
            } else {
                source.connect(masterMix);
            }
        }
        
        return cleanup;
    }, [isMicActive, compressorEnabled]);

    const currentTrack = playlist[currentTrackIndex] || null;
    
    const handleNextTrack = useCallback((isManualSkip = false) => {
        if (isTransitioningRef.current && !isManualSkip) return;
    
        const finishedTrack = playlist[currentTrackIndex];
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
        setIsVozBrasilActive(false);
        setVozBrasilRemainingTime(0);

        const { wasPlaying } = preVozBrasilStateRef.current;
        if (wasPlaying) {
            handleNextTrack(true); 
        }
    }, [handleNextTrack]);

    useEffect(() => {
        if (!isVozBrasilActive) return;

        const timerId = setInterval(() => {
            setVozBrasilRemainingTime(prev => {
                if (prev <= 1) {
                    handleStopVozDoBrasil();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timerId);
    }, [isVozBrasilActive, handleStopVozDoBrasil]);

    const handleVozBrasilError = useCallback((e: React.SyntheticEvent<HTMLAudioElement, Event>) => {
        if (isVozBrasilActive) {
            console.error("Voz do Brasil stream error:", e);
            setConfirmation({
                title: "Erro na Transmissão",
                message: "Falha ao carregar o stream da Voz do Brasil.",
                isAlert: true,
                onConfirm: () => {
                    handleStopVozDoBrasil();
                    setConfirmation(null);
                },
            });
        }
    }, [handleStopVozDoBrasil, isVozBrasilActive]);
    
    const handleStartVozDoBrasil = useCallback(() => {
        ensureAudioContext();
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        const wasPlaying = isPlaying;
        if (wasPlaying && activeAudio) {
            activeAudio.pause();
        }
        preVozBrasilStateRef.current = { wasPlaying, trackIndex: currentTrackIndex };
        setIsPlaying(false);
        setCurrentTrackIndex(-1);

        if (vozBrasilAudioRef.current) {
            vozBrasilAudioRef.current.src = VOZ_DO_BRASIL_STREAM_URL;
            vozBrasilAudioRef.current.play().catch(handleVozBrasilError);
            setIsVozBrasilActive(true);
            setVozBrasilRemainingTime(VOZ_DO_BRASIL_DURATION_SECONDS);
        }
    }, [isPlaying, currentTrackIndex, handleVozBrasilError, ensureAudioContext]);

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
            console.warn("[Teaser] No valid music tracks found.");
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
            const allFilesInCategory = (libraryTree[categoryName] as FileNode[] || [])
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
                    console.error("Parsed content is not array:", parsedContent);
                    return false;
                }
                
                const isTransient = schedulerEvent.action === 'bloco_comercial';

                const resolvedItems = await Promise.all(
                    (parsedContent as { path: string, type: 'music' | 'vignette' | 'commercial', name: string }[]).map(async (pItem) => {
                        const node = findNodeByPath(pItem.path, libraryTree);
                        const itemType = schedulerEvent.action === 'bloco_comercial' ? 'commercial' : (pItem.type || 'music');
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
        } else if (schedulerEvent.action === 'tocar_teaser_salvo') {
             const teaserConfig = JSON.parse((schedulerEvent as TocarTeaserSalvoEvent).teaserContent) as TeaserConfig;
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
                    console.warn(`[Scheduler] Could not resolve "${schedulerEvent.name}". Removing placeholder.`);
                    newPlaylist.splice(index, 1);
                }
                return newPlaylist;
            }
            return p;
        });

        return true;
    }, [playlist, libraryTree, weather, generateTeaserItems, handleStartVozDoBrasil]);
    
    useLayoutEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        
        const playTrack = async () => {
            ensureAudioContext();
            if (!currentTrack || !activeAudio || isVozBrasilActive) return;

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
                        console.warn("[Player] Invalid path for fallback file://", currentTrack.path);
                        handleNextTrack();
                        return;
                     }
                 } else {
                    console.warn("Attempted to play track without file or stream URL:", currentTrack);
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
    }, [autoPlay, currentTrackIndex, playlist, currentTrack, handleNextTrack, isVozBrasilActive, resolvePlaceholderAtIndex, ensureAudioContext]);

    const handlePlayPause = () => {
        ensureAudioContext();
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
// ===== ARQUIVO App.tsx - PARTE 2 de 2 =====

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

    const trackFinishTime = useMemo(() => {
        if (isPlaying && isFinite(duration) && duration > 0) {
            return new Date(Date.now() + (duration - currentTime) * 1000);
        }
        return null;
    }, [isPlaying, duration, currentTime]);

    const handleTrackEnd = () => {
        const audio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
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
        
        if (currentTrack?.type !== 'music' || currentTrack.isSnippet) return;
        if (activeAudio.duration < fadeSettings.minDuration) return;

        const timeRemaining = activeAudio.duration - activeAudio.currentTime;
        if (timeRemaining > fadeSettings.overlap) return;
    
        const nextIndex = playlist.findIndex((track, index) => index > currentTrackIndex && !track.isOffline);
        if (nextIndex === -1) return;
        
        const nextTrack = playlist[nextIndex];

        if (nextTrack.type !== 'music' || nextTrack.isSnippet || nextTrack.duration < fadeSettings.minDuration) return;

        isTransitioningRef.current = true;
        
        const inactiveAudio = activePlayerRef.current === 'a' ? audioRefB.current : audioRefA.current;
        const activeGain = activePlayerRef.current === 'a' ? playerGainNodeRefA.current : playerGainNodeRefB.current;
        const inactiveGain = activePlayerRef.current === 'a' ? playerGainNodeRefB.current : playerGainNodeRefA.current;
        
        if (inactiveAudio && nextTrack.file) {
            inactiveAudio.src = URL.createObjectURL(nextTrack.file);
            inactiveAudio.currentTime = 0;
            inactiveAudio.play().catch(console.error);
        }
        
        const now = audioContextRef.current!.currentTime;
        const fadeOutDuration = Math.min(fadeSettings.fadeOut, timeRemaining);
        activeGain?.gain.cancelScheduledValues(now);
        activeGain?.gain.setValueAtTime(activeGain.gain.value, now);
        activeGain?.gain.linearRampToValueAtTime(0, now + fadeOutDuration);

        inactiveGain?.gain.cancelScheduledValues(now);
        inactiveGain?.gain.setValueAtTime(0, now);
        inactiveGain?.gain.linearRampToValueAtTime(isMicActive && duckingEnabled ? duckingVolume : volume, now + fadeOutDuration);
        
        setTimeout(() => {
            if (activeAudio) {
                activeAudio.pause();
                activeAudio.currentTime = 0;
            }
            
            const targetVolume = isMicActive && duckingEnabled ? duckingVolume : volume;
            if (activeGain) {
                activeGain.gain.cancelScheduledValues(audioContextRef.current!.currentTime);
                activeGain.gain.setValueAtTime(targetVolume, audioContextRef.current!.currentTime);
            }
            
            setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
            setCurrentTrackIndex(nextIndex);
            
            activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
            isTransitioningRef.current = false;
        }, fadeOutDuration * 1000);
        
    }, [currentTime, isPlaying, currentTrack, currentTrackIndex, playlist, fadeSettings, volume, isMicActive, duckingEnabled, duckingVolume, handleNextTrack, repeatMode]);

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

    const scanForDuplicatesAndPrompt = useCallback((originalPlaylist: PlaylistItem[], newItems: PlaylistItem[]) => {
        const existingArtists = new Set<string>();
        originalPlaylist.forEach(item => {
            if (item.type === 'music' && !item.isSnippet) {
                getArtistsFromString(item.artist).forEach(artist => existingArtists.add(artist.toLowerCase()));
            }
        });
    
        const artistsSeenInThisDrop = new Set<string>();
        const duplicateItems: PlaylistItem[] = [];
    
        newItems.forEach(newItem => {
            if (newItem.type !== 'music' || newItem.isSnippet) return;
            
            const newArtists = getArtistsFromString(newItem.artist).map(a => a.toLowerCase());
            let isDuplicate = false;
    
            for (const artist of newArtists) {
                if (existingArtists.has(artist) || artistsSeenInThisDrop.has(artist)) {
                    isDuplicate = true;
                    break; 
                }
            }
            
            if (isDuplicate) {
                duplicateItems.push(newItem);
            } else {
                newArtists.forEach(artist => artistsSeenInThisDrop.add(artist));
            }
        });
    
        if (duplicateItems.length > 0) {
            const duplicateIds = new Set(duplicateItems.map(item => item.id));
            setConfirmation({
                title: "Artistas Repetidos Encontrados",
                message: `Foram encontrados ${duplicateItems.length} áudios com artistas que já existem na playlist ou na pasta adicionada. Deseja marcá-los para serem pulados automaticamente?`,
                confirmText: "Sim, marcar",
                cancelText: "Não, manter",
                onConfirm: () => {
                    setPlaylist(currentPlaylist => 
                        currentPlaylist.map(item => 
                            duplicateIds.has(item.id) ? { ...item, isDuplicate: true } : item
                        )
                    );
                    setConfirmation(null);
                },
                onCancel: () => setConfirmation(null)
            });
        }
    }, []);

    const handleFileDrop = useCallback(async (dataTransfer: DataTransfer, index: number) => {
        const path = dataTransfer.getData('application/x-roadic-node-path');
        const nodeType = dataTransfer.getData('application/x-roadic-node-type');
        const category = dataTransfer.getData('application/x-roadic-src-category');
        if (!path) return;
        
        const node = findNodeByPath(path, libraryTree);
        if (!node) return;

        let filesToAdd: FileNode[] = [];
        if (node.type === 'folder') {
            filesToAdd = flattenFolder(node).filter(f => f.type === 'file');
        } else {
            filesToAdd = [node];
        }
        
        const itemType = VIGNETTE_CATEGORIES.includes(category) ? 'vignette' : 'music';

        const newItemsPromises = filesToAdd.map(async (fileNode): Promise<PlaylistItem | null> => {
            if (!fileNode.file) return null;
            const duration = await getAudioDuration(fileNode.file);
            const metadata = extractMetadataFromPath(fileNode.path, fileNode.name);
            const name = itemType === 'vignette' ? `[VINHETA] ${fileNode.name}` : fileNode.name;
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

        if (nodeType === 'file') {
            const item = newItems[0];
            const doesPathExist = playlist.some(pItem => normPath(pItem.path) === normPath(item.path));
            if (doesPathExist) {
                setConfirmation({
                    title: "Áudio Duplicado",
                    message: `O áudio "${item.name}" já existe na playlist. Deseja inserir mesmo assim?`,
                    confirmText: "Confirmar",
                    cancelText: "Cancelar",
                    onConfirm: () => {
                        setPlaylist(p => { const newP = [...p]; newP.splice(index, 0, item); return newP; });
                        setConfirmation(null);
                    },
                    onCancel: () => setConfirmation(null)
                });
                return;
            }
        }
        
        const originalPlaylistState = [...playlist];
        setPlaylist(p => {
            const newPlaylist = [...p];
            newPlaylist.splice(index, 0, ...newItems);
            return newPlaylist;
        });
        
        if (nodeType === 'folder') {
            setTimeout(() => scanForDuplicatesAndPrompt(originalPlaylistState, newItems), 0);
        }
        
    }, [libraryTree, playlist, scanForDuplicatesAndPrompt]);
    
    // --- LÓGICA DE SUBCATEGORIAS ATUALIZADA ---
    const getMusicSubcategories = useMemo(() => {
        const musicCategoryData = categorizedHandles.get('Músicas');
        const inUseSubcats = (musicCategoryData && typeof musicCategoryData === 'object' && !Array.isArray(musicCategoryData))
            ? Object.keys(musicCategoryData)
            : [];
        
        const allSubcats = new Set([...DEFAULT_MUSIC_SUBCATEGORIES, ...userMusicSubcategories, ...inUseSubcats]);
        return Array.from(allSubcats).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [userMusicSubcategories, categorizedHandles]);

    const handleCategorySelected = (category: string) => {
        setIsCategorySelectionOpen(false);
        if (category === 'Músicas') {
            setIsSubcategoryModalOpen(true);
        } else {
            handleAddCategorizedFolder(category, null);
        }
    };

    const handleSubcategorySelected = (subcategory: string) => {
        setIsSubcategoryModalOpen(false);
        const normalizedSubcategory = subcategory.trim();
        if (!getMusicSubcategories.includes(normalizedSubcategory)) {
            setUserMusicSubcategories(prev => [...prev, normalizedSubcategory]);
        }
        handleAddCategorizedFolder('Músicas', normalizedSubcategory);
    };

    const handleAddCategorizedFolder = async (category: string, subcategory: string | null) => {
        try {
            const handle = await window.showDirectoryPicker();
            
            let isDuplicate = false;
            for (const [, catData] of categorizedHandles.entries()) {
                const folders: FileSystemDirectoryHandle[] = Array.isArray(catData) ? catData : Object.values(catData).flat();
                if (folders.some((h: any) => h.name === handle.name && h.kind === handle.kind)) {
                    isDuplicate = true;
                    break;
                }
            }

            if (isDuplicate) {
                setConfirmation({ title: "Pasta Duplicada", message: "Esta pasta já foi adicionada à biblioteca (em alguma categoria ou subcategoria).", isAlert: true, onConfirm: () => setConfirmation(null) });
                return;
            }
            
            setCategorizedHandles(prev => {
                const newMap = new Map(prev);
                if (category === 'Músicas' && subcategory) {
                    const musicData = (newMap.get('Músicas') as MusicSubcategories) || {};
                    const existingSubcatFolders = musicData[subcategory] || [];
                    musicData[subcategory] = [...existingSubcatFolders, handle];
                    newMap.set('Músicas', musicData);
                } else {
                    const currentHandles = (newMap.get(category) as FileNode[] | undefined) || [];
                    newMap.set(category, [...currentHandles, handle]);
                }
                
                db.setVal('categorizedHandles', category, newMap.get(category));
                return newMap;
            });

            setIsHydrated(false);
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                console.log("User cancelled directory picker.");
            } else {
                console.error("Error picking directory:", err);
            }
        }
    };
    const handleClearPlaylist = () => {
        setConfirmation({
            title: "Limpar Playlist",
            message: "Tem certeza que deseja remover todos os itens da playlist?",
            onConfirm: () => {
                handleStop();
                setPlaylist([]);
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
    
    useEffect(() => {
        if (isLoading) return;
        if (isHydrated) return;

        const processHandlesAndHydrate = async () => {
            const newTree: LibraryTree = {};
            const allFilesMap = new Map<string, File>();
    
            for (const [category, categoryData] of categorizedHandles.entries()) {
                if (category === 'Músicas') {
                    const subcategories = categoryData as MusicSubcategories;
                    const musicTree: MusicSubcategories = {};
                    for (const subcatName in subcategories) {
                        const handles = subcategories[subcatName];
                        const subcatNodes: FileNode[] = [];
                        for (const handle of handles) {
                            try {
                                const permission = await handle.queryPermission({ mode: 'read' });
                                if (permission === 'granted') {
                                    const { rootNode, filesMap } = await buildTreeFromHandle(handle);
                                    subcatNodes.push(rootNode);
                                    for (const [path, file] of filesMap.entries()) {
                                        allFilesMap.set(path, file);
                                    }
                                } else {
                                    subcatNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                                }
                            } catch (error) {
                                console.error(`Error processing handle ${handle.name} in ${subcatName}:`, error);
                                subcatNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                            }
                        }
                        musicTree[subcatName] = subcatNodes;
                    }
                    newTree[category] = musicTree;
                } else {
                    const handles = categoryData as FileSystemDirectoryHandle[];
                    const categoryNodes: FileNode[] = [];
                    for (const handle of handles) {
                        try {
                            const permission = await handle.queryPermission({ mode: 'read' });
                            if (permission === 'granted') {
                                const { rootNode, filesMap } = await buildTreeFromHandle(handle);
                                categoryNodes.push(rootNode);
                                for (const [path, file] of filesMap.entries()) {
                                    allFilesMap.set(path, file);
                                }
                            } else {
                                categoryNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                            }
                        } catch (error) {
                            console.error(`Error processing handle ${handle.name} in ${category}:`, error);
                            categoryNodes.push({ name: handle.name, type: 'folder', path: handle.name, children: [], isOffline: true });
                        }
                    }
                    newTree[category] = categoryNodes;
                }
            }
    
            setLibraryTree(newTree);
    
            const playlistHydrationPromises = playlist.map(async (item) => {
                const file = allFilesMap.get(normPath(item.path));
                if (file) {
                    const duration = await getAudioDuration(file);
                    const metadata = extractMetadataFromPath(item.path, item.name);
                    return { ...item, file, isOffline: false, duration, formattedDuration: formatDuration(duration), artist: metadata.artist, album: metadata.album };
                }
                return { ...item, isOffline: true };
            });
    
            const cartPadsHydrationPromises = cartPads.map(async (pad) => {
                if (pad.path) {
                    const file = allFilesMap.get(normPath(pad.path));
                    if (file) {
                        const duration = await getAudioDuration(file);
                        setCartObjectUrls(urls => {
                            const newUrls = { ...urls };
                            if (newUrls[pad.num]) URL.revokeObjectURL(newUrls[pad.num]);
                            newUrls[pad.num] = URL.createObjectURL(file);
                            return newUrls;
                        });
                        return { ...pad, file, isOffline: false, totalDuration: duration };
                    }
                }
                return { ...pad, isOffline: true };
            });
    
            const [hydratedPlaylist, hydratedCartPads] = await Promise.all([
                Promise.all(playlistHydrationPromises),
                Promise.all(cartPadsHydrationPromises)
            ]);
            
            setPlaylist(hydratedPlaylist);
            setCartPads(hydratedCartPads);
            setIsHydrated(true);
        };
    
        processHandlesAndHydrate();
    }, [isLoading, isHydrated, categorizedHandles]);

    const handleRemoveCategorizedFolder = async (category: string, subcategory: string | null, handleToRemove: FileSystemDirectoryHandle) => {
        // Esta função precisará ser atualizada para suportar subcategorias
    };

    const handleRequestPermission = useCallback(async (node: FileNode) => {
        const pathParts = normPath(node.path).split('/').filter(Boolean);
        if (pathParts.length === 0) return;
        const rootFolderName = pathParts[0];

        let rootHandle: FileSystemDirectoryHandle | undefined;

        for (const [, catData] of categorizedHandles.entries()) {
            const handles = Array.isArray(catData) ? catData : Object.values(catData).flat();
            const found = handles.find((h: any) => normPath(h.name) === rootFolderName);
            if (found) {
                rootHandle = found;
                break;
            }
        }

        if (!rootHandle) {
            console.error("Could not find handle for path:", node.path);
            setConfirmation({ title: "Erro", message: "Não foi possível encontrar a pasta raiz para solicitar permissão.", isAlert: true, onConfirm: () => setConfirmation(null) });
            return;
        }

        try {
            const options = { mode: 'read' as const };
            if ((await rootHandle.requestPermission(options)) === 'granted') {
                setIsHydrated(false);
            } else {
                setConfirmation({ title: "Permissão Negada", message: "O acesso à pasta foi negado. A pasta continuará indisponível.", isAlert: true, onConfirm: () => setConfirmation(null) });
            }
        } catch (err) {
            console.error("Error requesting permission:", err);
        }
    }, [categorizedHandles]);

    // --- Context Menus ---
    const handleContextMenu = (e: React.MouseEvent, target: any) => {
        e.preventDefault();
        
        let actions: { id: string, label: string, icon: string, type?: 'destructive' }[] = [];
        
        if (target && typeof target === 'object' && 'id' in target && 'formattedDuration' in target) {
            const item = target as PlaylistItem;
            const isActuallyPlayed = playedTracks.has(item.id);
            const isCurrentlyPlaying = item.id === currentTrack?.id;
            const isMarkedAsPlayed = item.isDuplicate === true;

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
        if (actionId === 'mark_as_played') {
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
                    message: "Não é possível remover a faixa que está tocando ou pausada. Pare a reprodução (STOP) para remover.",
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
            // Esta função precisará ser atualizada para suportar subcategorias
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
        const closeMenu = () => setContextMenu(null);
        window.addEventListener('click', closeMenu);
        window.addEventListener('contextmenu', closeMenu, { capture: true });
        return () => {
            window.removeEventListener('click', closeMenu);
            window.removeEventListener('contextmenu', closeMenu, { capture: true });
        };
    }, []);

    // --- Playlist Saving/Loading ---
    const handleSavePlaylist = async () => {
        // ...código omitido
    };
    
    const handleLoadPlaylist = (e: React.ChangeEvent<HTMLInputElement>) => {
        // ...código omitido
    };

    // --- Scheduler Event Management ---
    const handleSaveSchedulerEvent = (eventToSave: SchedulerEvent) => {
        // ...código omitido
    };
    
    const handleDeleteSchedulerEvent = (id: string) => {
        // ...código omitido
    };

    // --- Cartwall ---
    const findCategoryForPath = (path: string): string | null => {
        // Esta função precisará ser atualizada para suportar subcategorias
        return null;
    }

    const handlePadClick = (padNum: number) => {
        // ...código omitido
    };

    const handlePadDrop = async (padNum: number, path: string) => {
        // ...código omitido
    };
    
    useEffect(() => {
        // ...código omitido
    }, []);
    
    useEffect(() => {
        // ...código omitido
    }, [cartPads]);


    // --- Mic Controls ---
    const getMediaDevices = useCallback(async () => {
        // ...código omitido
    }, [selectedInput, selectedOutput]);

    useEffect(() => {
        // ...código omitido
    }, [getMediaDevices]);
    
    const handleToggleMic = async () => {
        // ...código omitido
    };

    useEffect(() => {
        // ...código omitido
    }, [selectedOutput, monitoringEnabled, isMicActive]);
    
    // --- Ticker Logic ---
    useEffect(() => {
        // ...código omitido
    }, [rssFeedUrl, tickerModules]);

    useEffect(() => {
        // ...código omitido
    }, [rssHeadlines]);

    useEffect(() => {
        // ...código omitido
    }, [exchangeRateApiKey, tickerModules]);

    useEffect(() => {
        // ...código omitido
    }, [currentTrack, isPlaying, playlist, currentTrackIndex, weather, location, tickerModules, rssHeadlines, currencyRates, currentRssIndex]);

    const isTickerEnabled = tickerModules.some(m => m.enabled);

    return (
        <div className={`app-container ${isTickerEnabled ? 'ticker-active' : ''}`}>
            <audio ref={audioRefA} onTimeUpdate={updateProgress} onEnded={handleTrackEnd} onLoadedMetadata={handleMetadata}></audio>
            <audio ref={audioRefB} onTimeUpdate={updateProgress} onEnded={handleTrackEnd} onLoadedMetadata={handleMetadata}></audio>
            <audio ref={vozBrasilAudioRef} onError={handleVozBrasilError} crossOrigin="anonymous"></audio>
            <audio ref={micAudioRef}></audio>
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
                onOpenTeaser={() => setIsTeaserModalOpen(true)}
                onOpenStreamModal={() => setIsStreamModalOpen(true)}
                onOpenTickerOptions={() => setIsTickerOptionsModalOpen(true)}
                onOpenRepetitionRules={() => setIsRepetitionRulesModalOpen(true)}
                upcomingEventInfo={upcomingEventInfo}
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
            
            {/* --- Modals --- */}
            {isCategorySelectionOpen && <CategorySelectionModal
                isOpen={isCategorySelectionOpen}
                onClose={() => setIsCategorySelectionOpen(false)}
                onSelectCategory={handleCategorySelected}
            />}
            {isSubcategoryModalOpen && <SubcategoryModal 
                isOpen={isSubcategoryModalOpen}
                onClose={() => setIsSubcategoryModalOpen(false)}
                existingSubcategories={getMusicSubcategories}
                onConfirm={handleSubcategorySelected}
            />}
            {isLibraryManagerOpen && <LibraryManagerModal isOpen={isLibraryManagerOpen} onClose={() => setIsLibraryManagerOpen(false)} categorizedHandles={categorizedHandles} onAddFolder={handleCategorySelected} onRemoveFolder={handleRemoveCategorizedFolder} />}
            {contextMenu && <ContextMenu menu={contextMenu} onAction={handleContextMenuAction} />}
            {confirmation && <ConfirmationModal isOpen={!!confirmation} {...confirmation} onCancel={() => setConfirmation(null)} />}
            {isVignetteModalOpen && <InsertVignettesModal isOpen={isVignetteModalOpen} onClose={() => setIsVignetteModalOpen(false)} onInsert={handleInsertVignettes} libraryTree={libraryTree} />}
            {isSchedulerModalOpen && <SchedulerModal isOpen={isSchedulerModalOpen} onClose={() => setIsSchedulerModalOpen(false)} events={schedulerEvents} onSaveEvent={handleSaveSchedulerEvent} onDeleteEvent={handleDeleteSchedulerEvent} libraryTree={libraryTree} />}
            {isOptionsModalOpen && <OptionsModal isOpen={isOptionsModalOpen} onClose={() => setIsOptionsModalOpen(false)} duckingVolume={duckingVolume} onDuckingVolumeChange={setDuckingVolume} openWeatherApiKey={openWeatherApiKey} onOpenWeatherApiKeyUpdate={setOpenWeatherApiKey} exchangeRateApiKey={exchangeRateApiKey} onExchangeRateApiKeyUpdate={setExchangeRateApiKey} rssFeedUrl={rssFeedUrl} onRssFeedUrlUpdate={setRssFeedUrl} setConfirmation={setConfirmation} />}
            {isLayoutModalOpen && <LayoutModal isOpen={isLayoutModalOpen} onClose={() => setIsLayoutModalOpen(false)} currentLayout={layoutMode} onSelectLayout={setLayoutMode} />}
            {isFadeOptionsModalOpen && <FadeOptionsModal isOpen={isFadeOptionsModalOpen} onClose={() => setIsFadeOptionsModalOpen(false)} settings={fadeSettings} onSettingsChange={setFadeSettings} />}
            {isTransmissaoModalOpen && <TransmissaoModal 
                isOpen={isTransmissaoModalOpen} 
                onClose={() => setIsTransmissaoModalOpen(false)} 
                encoders={encoders} 
                setEncoders={setEncoders} 
                analyserNodeRef={masterAnalyserNodeRef}
                setConfirmation={setConfirmation}
                ensureAudioContext={ensureAudioContext}
            />}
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
        </div>
    );
}

export default App;