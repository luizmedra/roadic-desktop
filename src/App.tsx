
import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from 'react';

import { PlaylistItem, LibraryTree, SchedulerEvent, Encoder, FadeSettings, TeaserConfig, ConfirmationState, ContextMenuState, FileNode, CartPadType, CarregarPlaylistEvent, BlocoComercialEvent, TocarTeaserSalvoEvent, TickerModule, TickerItem, RepetitionRules, LayoutMode, MusicSubcategories, PlaybackLogEntry, CoPilotModalConfig, RadioProgram, DSPSettings, CommercialContract, BlocoComercialInteligenteEvent, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent, TocarStreamAgendadoEvent, MusicTag, LicenseData } from './types';
import { normPath, getAudioDuration, VIGNETTE_CATEGORIES, findNodeByPath, flattenFolder, formatDuration, VOZ_DO_BRASIL_STREAM_URLS, VOZ_DO_BRASIL_DURATION_SECONDS, CARTWALL_KEYS, CARTWALL_COLORS, AUDIO_EXTENSIONS, FOLDER_CATEGORIES, stripFileObjects, extractMetadataFromPath, getTitleFromFileName, getArtistsFromString, getLocalDateString, detectCuePoints, normalizeText } from './utils';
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
import { VUMeter } from './components/modals/VUMeter';
import { TagsManagerModal } from './components/modals/TagsManagerModal';
import { FileTagEditorModal } from './components/modals/FileTagEditorModal';
import { BulkTagEditorModal } from './components/modals/BulkTagEditorModal';
import { AddNoteModal } from './components/modals/AddNoteModal';
import { LicenseModal } from './components/modals/LicenseModal';
import { AboutModal } from './components/modals/AboutModal';
import { UpdateModal } from './components/modals/UpdateModal';


// --- Library Manager Modal Component ---
const LibraryManagerModal = ({
    isOpen,
    onClose,
    categorizedPaths,
    onAddFolder,
    onRemoveFolder,
} : {
    isOpen: boolean,
    onClose: () => void,
    categorizedPaths: Map<string, string[]>,
    onAddFolder: (category: string) => Promise<void>,
    onRemoveFolder: (category: string, path: string) => Promise<void>,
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
                            const paths = categorizedPaths.get(category) || [];
                            return (
                                <li key={category} className="library-manager-item">
                                    <div className="item-header">
                                        <h4 className="item-title">{category}</h4>
                                        <button className="btn-add-folder" onClick={() => onAddFolder(category)}>
                                            <Icon name="add" style={{ fontSize: '18px' }}/> Adicionar Pasta
                                        </button>
                                    </div>
                                    {paths.length > 0 ? (
                                        <ul className="connected-folder-list">
                                            {paths.map(path => (
                                                <li key={path} className="connected-folder-item">
                                                    <span className="folder-path" title={path}>{path}</span>
                                                    <button className="btn-remove-folder" onClick={() => onRemoveFolder(category, path)}>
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
        const normalizedPath = filePath.replace(/\\/g, '/');
        return `file:///${normalizedPath}`;
    }
    return null;
};

const getDurationFromPath = (path: string): Promise<number> => {
    return new Promise((resolve) => {
        if (!path) return resolve(0);
        try {
            if (path.startsWith('http://') || path.startsWith('https://')) {
                 const audio = document.createElement('audio');
                 audio.preload = 'metadata';
                 const cleanup = () => {
                    audio.onloadedmetadata = null;
                    audio.onerror = null;
                    audio.src = '';
                 };
                 audio.onloadedmetadata = () => {
                    resolve(isFinite(audio.duration) ? audio.duration : Infinity); 
                    cleanup();
                 };
                 audio.onerror = () => {
                    resolve(Infinity); 
                    cleanup();
                 };
                 audio.src = path;
                 return;
            }

            const url = toFileURL(path);
            if (!url) return resolve(0);
            const audio = document.createElement('audio');
            audio.preload = 'metadata';
            const cleanup = () => {
                audio.onloadedmetadata = null;
                audio.onerror = null;
                audio.src = '';
            };
            audio.onloadedmetadata = () => {
                resolve(isFinite(audio.duration) ? audio.duration : 0);
                cleanup();
            };
            audio.onerror = () => {
                console.warn(`Error loading metadata for duration from path: ${path}`);
                resolve(0);
                cleanup();
            };
            audio.src = url;
        } catch {
            resolve(0);
        }
    });
};


export const App = () => {
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadSuccessful, setIsLoadSuccessful] = useState(false);
    const [libraryLoadError, setLibraryLoadError] = useState<Error | null>(null);
    const [activeTheme, setActiveTheme] = useState('dark-theme');
    const [layoutMode, setLayoutMode] = useState<LayoutMode>('default');
    const [libraryTree, setLibraryTree] = useState<LibraryTree>({});
    const [categorizedPaths, setCategorizedPaths] = useState<Map<string, string[]>>(new Map());
    const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
    const [currentTrackIndex, setCurrentTrackIndex] = useState(-1);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [autoPlay, setAutoPlay] = useState(false);
    const [repeatMode, setRepeatMode] = useState<'off' | 'one' | 'all'>('off');
    const [playedTracks, setPlayedTracks] = useState<Set<string>>(new Set());
    const [license, setLicense] = useState<LicenseData | null>(null); // NOVO
    const [isLicenseChecked, setIsLicenseChecked] = useState(false); // NOVO
    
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
    const [isTagsManagerOpen, setIsTagsManagerOpen] = useState(false);
    const [isAddNoteModalOpen, setIsAddNoteModalOpen] = useState(false); 
    const [isAboutModalOpen, setIsAboutModalOpen] = useState(false); 
    
    // Update Modal State
    const [updateMessage, setUpdateMessage] = useState<{type: string, text?: string} | null>(null);
    const [updateProgress, setUpdateProgress] = useState<any>(null);
    const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

    // Tag Editor State
    const [isFileTagEditorOpen, setIsFileTagEditorOpen] = useState(false);
    const [tagEditorTarget, setTagEditorTarget] = useState<{path: string, name: string} | null>(null);
    // Bulk Tag Editor State
    const [isBulkTagEditorOpen, setIsBulkTagEditorOpen] = useState(false);
    const [bulkTagTargets, setBulkTagTargets] = useState<string[]>([]);

    // Global Tags Map for Library
    const [fileTagsMap, setFileTagsMap] = useState<Map<string, MusicTag[]>>(new Map());

    // Data and Config States
    const [schedulerEvents, setSchedulerEvents] = useState<SchedulerEvent[]>([]);
    const [schedulerLastRan, setSchedulerLastRan] = useState<Record<string, number>>({});
    const [encoders, setEncoders] = useState<Encoder[]>([]);
    const [openWeatherApiKey, setOpenWeatherApiKey] = useState('646c68dc178a72ff1dc7582ad7ab94cd');
    const [manualLocation, setManualLocation] = useState('');
    const [geminiApiKey, setGeminiApiKey] = useState('');
    const [exchangeRateApiKey, setExchangeRateApiKey] = useState('');
    
    const [fadeSettings, setFadeSettings] = useState<FadeSettings>({ 
        enabled: true, 
        overlap: 6, 
        fadeOut: 3, 
        minDuration: 15,
        smartTransitionBySilence: true, 
        jingleSilenceThreshold: -40,    
        maxSilenceDuration: 0.5,        
        emergencyFadeOut: 1.5,
        jingleAnalysisWindow: 15,       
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
            num: i + 1, key: CARTWALL_KEYS[i] || '', name: `Pad ${i + 1}`, path: null, isPlaying: false,
            totalDuration: 0, currentTime: 0, color: CARTWALL_COLORS[i % CARTWALL_COLORS.length], isOffline: false,
        }))
    );
    const [cartObjectUrls, setCartObjectUrls] = useState<Record<number, string>>({});
    
    // UI Interaction States
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [confirmation, setConfirmation] = useState<ConfirmationState | null>(null);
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
    const [selectedCueOutput, setSelectedCueOutput] = useState<string>('');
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
    
    const cueAudioRef = useRef<HTMLAudioElement>(null);
    const [cuedTrackPath, setCuedTrackPath] = useState<string | null>(null);

    const audioContextRef = useRef<AudioContext | null>(null);
    const masterAnalyserNodeRef = useRef<AnalyserNode | null>(null); // Used for Silence Detection
    
    // --- NEW: STEREO ANALYSERS FOR VISUAL VU ---
    const leftAnalyserNodeRef = useRef<AnalyserNode | null>(null);
    const rightAnalyserNodeRef = useRef<AnalyserNode | null>(null);

    const micAnalyserNodeRef = useRef<AnalyserNode | null>(null);
    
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
    
    const { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation } = useHeaderInfo({ 
        openWeatherApiKey,
        manualLocation
    });

    // --- UPDATE LISTENER EFFECT ---
    useEffect(() => {
        if (!window.electron?.onUpdateMessage) return;

        const removeListener = window.electron.onUpdateMessage((msg) => {
            if (msg.type === 'checking') {
                // Opcional: mostrar algo pequeno ou ignorar
            } else if (msg.type === 'available') {
                setUpdateMessage({ type: 'available', text: 'Nova versão disponível.' });
                setIsUpdateModalOpen(true);
            } else if (msg.type === 'progress' && msg.progress) {
                setUpdateMessage({ type: 'progress' });
                setUpdateProgress(msg.progress);
                setIsUpdateModalOpen(true);
            } else if (msg.type === 'downloaded') {
                setUpdateMessage({ type: 'downloaded', text: 'Atualização baixada com sucesso.' });
                setUpdateProgress(null);
                setIsUpdateModalOpen(true);
            } else if (msg.type === 'error') {
                setUpdateMessage({ type: 'error', text: 'Falha na atualização.' });
                setIsUpdateModalOpen(true);
            }
        });

        return () => removeListener();
    }, []);
    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (target.closest('.btn-playlist-action')) {
                return;
            }
            if (target.closest('.dropdown-content')) {
                return;
            }
            setOpenMenu(null);
        };

        if (openMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [openMenu]);

    useEffect(() => {
        if (window.electron?.updateMetadata && isBroadcasting) {
            const activeEncoder = encoders.find(e => e.enabled);
            const stationName = activeEncoder?.stationName || "ROADIC Automation Radio";
            const metadataString = currentTrack ? currentTrack.name : stationName;
            window.electron.updateMetadata(metadataString);
        }
    }, [currentTrack, isBroadcasting, encoders]);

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
        
        // --- NEW: Stereo Channel Splitter for Visual VU Meter ---
        // We split the DSP Output into L and R for visualization
        const channelSplitter = context.createChannelSplitter(2);
        dspChainOut.connect(channelSplitter);
        
        const leftAnalyser = context.createAnalyser();
        leftAnalyser.fftSize = 256;
        leftAnalyser.smoothingTimeConstant = 0.8;
        channelSplitter.connect(leftAnalyser, 0); // Channel 0 (L)

        const rightAnalyser = context.createAnalyser();
        rightAnalyser.fftSize = 256;
        rightAnalyser.smoothingTimeConstant = 0.8;
        channelSplitter.connect(rightAnalyser, 1); // Channel 1 (R)
        
        leftAnalyserNodeRef.current = leftAnalyser;
        rightAnalyserNodeRef.current = rightAnalyser;
        // -------------------------------------------------------

        const broadcastMixBus = context.createGain();
        broadcastMixBus.gain.value = 1.0;
        broadcastMixBusRef.current = broadcastMixBus;
        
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

        const micAnalyser = context.createAnalyser();
        micAnalyser.smoothingTimeConstant = 0.8;
        micAnalyser.fftSize = 256;
        micAnalyserNodeRef.current = micAnalyser;
    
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

    const handleStop = useCallback(() => {
        if ('speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
        setIsPlaying(false);
        setAutoPlay(false);
    
        if (audioRefA.current) {
            audioRefA.current.pause();
            audioRefA.current.removeAttribute('src'); 
            audioRefA.current.load();
            audioRefA.current.currentTime = 0;
        }
        if (audioRefB.current) {
            audioRefB.current.pause();
            audioRefB.current.removeAttribute('src');
            audioRefB.current.load();
            audioRefB.current.currentTime = 0;
        }
        playerPathRefA.current = null;
        playerPathRefB.current = null;
    
        setCurrentTrackIndex(-1);
        isChangingTrackRef.current = false;
        setPlayedTracks(new Set());
        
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
        setRepeatMode(prev => prev === 'one' ? 'off' : 'one');
    }, []);

    const handleNextTrack = useCallback(async (isManualSkip = false) => {
        if (isChangingTrackRef.current && !isManualSkip) {
            console.log("[Transition] Bloqueando handleNextTrack pois uma transição já está em andamento.");
            return;
        }
        isChangingTrackRef.current = true;
        
        if (isManualSkip) {
            console.log("[Transition] Pulo manual, limpando valores de ganho agendados.");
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
            // Pula apenas se for offline e se NÃO for nota (nota é sempre online e dur = 0)
            if (!newPlayedTracks.has(item.id) && !item.isDuplicate && (!item.isOffline || item.type === 'note')) {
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
                    setCurrentTime(0);
                    // FIX: Set duration immediately
                    setDuration(playlistForRepeat[firstPlayableOnRepeat].duration);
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
        setCurrentTime(0);
        // FIX: Set duration immediately to prevent 00:00 glitch
        setDuration(futurePlaylist[nextIndex].duration);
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
    
        let streamUrl = urls[index];

        // --- FORÇA O MOTOR NATIVO (FFMPEG) PARA A VOZ DO BRASIL ---
        if (window.electron && window.electron.getAudioProxyPort) {
             try {
                const port = await window.electron.getAudioProxyPort();
                // Adiciona timestamp para garantir que o FFmpeg reinicie o processo para este pedido
                streamUrl = `http://localhost:${port}/proxy?url=${encodeURIComponent(streamUrl)}&t=${Date.now()}`;
                console.log(`[Voz do Brasil] Usando MOTOR NATIVO (FFmpeg): ${streamUrl}`);
             } catch (e) {
                 console.error("Erro ao obter porta do proxy, tentando conexão direta:", e);
             }
        } else {
             console.warn("[Voz do Brasil] Motor nativo não disponível (Browser Mode). Pode falhar devido a CORS.");
        }

        audio.src = streamUrl;
        audio.load();
        
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Timeout de conexão")), 20000) // Aumentado para 20s para dar tempo ao FFmpeg
        );

        try {
            await Promise.race([
                audio.play(),
                timeoutPromise
            ]);
            
            console.log("[Voz do Brasil] Conectado com sucesso.");
            setIsVozBrasilActive(true);
            setVozBrasilRemainingTime(VOZ_DO_BRASIL_DURATION_SECONDS);

        } catch (error) {
            console.error(`[Voz do Brasil] Falha ao carregar stream ${urls[index]}:`, error);
            audio.pause();
            audio.src = '';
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
        
        setIsVozBrasilActive(true);
        setIsPlaying(false);
        setCurrentTrackIndex(-1);
    
        playNextVozDoBrasilStream(VOZ_DO_BRASIL_STREAM_URLS, 0);
    }, [isPlaying, currentTrackIndex, playNextVozDoBrasilStream, ensureAudioContext]);

    const handlePlayPause = () => {
        ensureAudioContext();
        if (isPlaying && 'speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
        
        // Se o usuário der Play numa NOTA, a gente avança para o próximo
        if (currentTrack && currentTrack.type === 'note') {
             handleNextTrack(true);
             return;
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
    
        if (index < 0 || index >= playlist.length || playlist[index]?.isOffline || playlist[index]?.isDuplicate) return;
    
        const newPlayedTracks = new Set<string>();
        for (let i = 0; i < index; i++) {
            newPlayedTracks.add(playlist[i].id);
        }
        setPlayedTracks(newPlayedTracks);
    
        if (currentTrackIndex === index) {
            handlePlayPause();
            return;
        };
    
        setCurrentTime(0);
        // FIX: Set duration immediately
        setDuration(playlist[index].duration);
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
                isChangingTrackRef.current = true;
                const actualIndex = currentTrackIndex - 1 - prevIndex;
                 setCurrentTime(0);
                 // FIX: Set duration immediately
                 setDuration(playlist[actualIndex].duration);
                 setCurrentTrackIndex(actualIndex);
                 setAutoPlay(true);
            }
        }
    };
    
    const handleInsertStream = useCallback((name: string, url: string, durationMinutes: number) => {
        const newItem: PlaylistItem = {
            id: `stream_${url}_${Date.now()}`,
            name: `[STREAM] ${name}`,
            path: url,
            duration: durationMinutes > 0 ? durationMinutes * 60 : Infinity,
            formattedDuration: durationMinutes > 0 ? formatDuration(durationMinutes * 60) : 'STREAM',
            type: 'music',
            isStream: true,
            isOffline: false, // Explicitly set online for streams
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
        handleNextTrack, 
    });
    
    const handleCueTrack = useCallback((item: PlaylistItem) => {
        const cueAudio = cueAudioRef.current;
        if (!cueAudio || item.isOffline || !item.path) return;

        // Cue Track também deve usar o Proxy se for web/stream
        let fileUrl = toFileURL(item.path);
        
        const isWebLink = item.path.startsWith('http://') || item.path.startsWith('https://');
        
        // Se for web, usa proxy (sem await aqui para simplificar, assume porta fixa ou falha gracefully)
        if (isWebLink && window.electron && window.electron.getAudioProxyPort) {
            (async () => {
                try {
                    const port = await window.electron.getAudioProxyPort();
                    const proxyUrl = `http://localhost:${port}/proxy?url=${encodeURIComponent(item.path)}&t=${Date.now()}`;
                    playCue(proxyUrl);
                } catch(e) {
                    console.error("Cue Proxy Error", e);
                    // Fallback
                    playCue(item.path);
                }
            })();
            return;
        } else if (isWebLink) {
            fileUrl = item.path;
        }

        if (!fileUrl) return;
        playCue(fileUrl);

        function playCue(url: string) {
            if (!cueAudio) return;
            
            if (cuedTrackPath === item.path && !cueAudio.paused) {
                cueAudio.pause();
                cueAudio.src = '';
                setCuedTrackPath(null);
            } else {
                ensureAudioContext(); 
                cueAudio.src = url;
                cueAudio.play().catch(e => console.error("Erro ao tocar áudio de pré-escuta:", e));
                setCuedTrackPath(item.path);
            }
        }
    }, [cuedTrackPath, ensureAudioContext]);

    const handleClearLibraryHandles = useCallback(() => {
        setConfirmation({
            title: "Limpar Registos da Biblioteca",
            message: "Tem certeza de que deseja limpar os registos de pastas da biblioteca?\n\nIsto não excluirá seus arquivos, apenas removerá as conexões no ROADIC. Você precisará adicioná-las novamente.",
            onConfirm: async () => {
                try {
                    setConfirmation(null); 
                    await db.clearStore('categorizedHandles');
                    setCategorizedPaths(new Map()); 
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
    
    const triggerSmartFade = useCallback((nextTrack: PlaylistItem, nextIndex: number) => {
        if (isChangingTrackRef.current) {
            console.log("[Smart Fade] Bloqueado, transição já em andamento.");
            return;
        }
        
        console.log(`[Smart Fade] 🎵→🎶 Iniciando fade por silêncio: "${currentTrack?.name}" → "${nextTrack.name}"`);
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
        
        const fadeOutDuration = fadeSettings.emergencyFadeOut || 1.5;
        const now = context.currentTime;

        activeGain.gain.cancelScheduledValues(now);
        activeGain.gain.setValueAtTime(activeGain.gain.value, now);
        activeGain.gain.linearRampToValueAtTime(0, now + fadeOutDuration);

        const inactivePlayerPathRef = activePlayerRef.current === 'a' ? playerPathRefB : playerPathRefA;
        
        // ATENÇÃO: Lógica de Proxy aqui também para o "Próximo Player"
        const prepareNextPlayer = async () => {
             let fileUrl: string | null = toFileURL(nextTrack.path);
             
             const isWebLink = nextTrack.path.startsWith('http://') || nextTrack.path.startsWith('https://') || nextTrack.isStream;
             
             if (isWebLink && window.electron && window.electron.getAudioProxyPort) {
                 try {
                    const port = await window.electron.getAudioProxyPort();
                    fileUrl = `http://localhost:${port}/proxy?url=${encodeURIComponent(nextTrack.path)}&t=${Date.now()}`;
                 } catch(e) {
                    console.error("SmartFade Proxy Error", e);
                    fileUrl = nextTrack.path;
                 }
             } else if (isWebLink) {
                 fileUrl = nextTrack.path;
             }

            if (fileUrl) {
                inactiveAudio.src = fileUrl;
                inactivePlayerPathRef.current = nextTrack.path;
            }

            setTimeout(() => {
                if (activeAudio) activeAudio.pause();
                
                // Start at cueIn if available
                inactiveAudio.currentTime = nextTrack.cueIn || 0;
                inactiveAudio.play().catch(console.error);
                
                const targetVolume = isDucking && duckingEnabled ? duckingVolume : volume;
                inactiveGain.gain.setValueAtTime(targetVolume, context.currentTime);
                
                setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
                // FIX: Set duration for smart fade
                setDuration(nextTrack.duration);
                setCurrentTrackIndex(nextIndex);
                activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
                
                if (silenceDetectionRef.current) {
                    silenceDetectionRef.current.isMonitoring = false;
                    silenceDetectionRef.current.silenceStartTime = null;
                }
                
                setTimeout(() => { isChangingTrackRef.current = false; }, 100);
                
            }, fadeOutDuration * 1000);
        };
        
        prepareNextPlayer();

    }, [currentTrack, fadeSettings, isDucking, duckingEnabled, volume]);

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

                // 1. Carregar Mapa de Tags Global (para a Biblioteca)
                await refreshTagsMap();

                // 2. Verificar Licença Local
                const savedLicense = await db.getLicense();
                if (savedLicense) {
                    setLicense(savedLicense);
                    // Em um app real, você validaria em background aqui para ver se foi revogada,
                    // mas para UX rápida, confiamos no cache local primeiro.
                }
                setIsLicenseChecked(true); // Libera a renderização (ou mostra o modal)

                try {
                    const [
                        loadedPlaylist, loadedCartwall, loadedScheduler, loadedTheme, loadedVolume, 
                        loadedFade, loadedEncoders, loadedWeatherApiKey, loadedGeminiApiKey, loadedExchangeRateApiKey, loadedDuckingVol, 
                        loadedDuckingEnabled, loadedMonitoringEnabled, loadedTickerModules,
                        loadedRssUrl, loadedSchedulerLastRan,
                        loadedRepetitionRules, loadedLayoutMode, loadedSubMap,
                        loadedRadioPrograms, loadedDSPSettings, loadedCommercialContracts,
                        loadedInput, loadedOutput,
                        loadedCueOutput,
                        loadedManualLocation // NOVO: Carregar localização manual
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
                        db.getVal<string>('settings', 'selectedInput'),
                        db.getVal<string>('settings', 'selectedOutput'),
                        db.getVal<string>('settings', 'selectedCueOutput'),
                        db.getVal<string>('settings', 'manualLocation'),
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
                    if (loadedManualLocation) setManualLocation(loadedManualLocation);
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
                    if (loadedInput) setSelectedInput(loadedInput);
                    if (loadedOutput) setSelectedOutput(loadedOutput);
                    if (loadedCueOutput) setSelectedCueOutput(loadedCueOutput);
                    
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
                    const loadedPaths = await db.loadCategorizedPaths();
                    if (loadedPaths) {
                         setCategorizedPaths(loadedPaths);
                    }
                } catch (error) {
                    console.error("Critical error loading library paths from DB. Library will be unavailable.", error);
                    setLibraryLoadError(error as Error); 
                    setCategorizedPaths(new Map()); 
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
    
    // Helper to refresh global tags map
    const refreshTagsMap = async () => {
        const [tags, relations] = await Promise.all([
            db.getAllMusicTags(),
            db.getAllFileTagRelations()
        ]);
        const tagLookup = new Map(tags.map(t => [t.id, t]));
        const initialTagMap = new Map<string, MusicTag[]>();
        
        relations.forEach(rel => {
            const resolvedTags = rel.tagIds.map(id => tagLookup.get(id)).filter(Boolean) as MusicTag[];
            if (resolvedTags.length > 0) {
                initialTagMap.set(normPath(rel.path), resolvedTags);
            }
        });
        setFileTagsMap(initialTagMap);
    };

    useEffect(() => {
        if (!isLoadSuccessful || !window.electron) {
            return;
        }
        if (categorizedPaths.size === 0) {
            setLibraryTree({});
            setPlaylist(p => p.map(item => ({ ...item, isOffline: true })));
            setCartPads(c => c.map(item => ({ ...item, isOffline: true })));
            return;
        }

        const buildLibraryAndHydrate = async () => {
            console.log("Starting Electron library build and hydration...");
            try {
                const newTree = await window.electron.readLibraryPaths({
                    categorizedPaths: Object.fromEntries(categorizedPaths),
                    folderSubcategoryMap
                });
                setLibraryTree(newTree);

                const updateOfflineStatus = <T extends { path: string | null, type?: string, isStream?: boolean }>(items: T[]): T[] => {
                    return items.map(item => {
                        // Notas não têm caminho físico, sempre online
                        if (item.type === 'note') return { ...item, isOffline: false };
                        if (!item.path) return { ...item, isOffline: true };
                        
                        // --- CORREÇÃO CRÍTICA: Ignora placeholders e streams na verificação de offline ---
                        if (item.type === 'event_placeholder' || item.type === 'bloco_comercial_placeholder' || item.isStream) {
                            return { ...item, isOffline: false };
                        }
                        
                        // Se for URL web, considera sempre online
                        if (item.path.startsWith('http://') || item.path.startsWith('https://')) return { ...item, isOffline: false };
                        
                        const node = findNodeByPath(item.path, newTree);
                        const isOffline = !node || node.isOffline;
                        return { ...item, isOffline };
                    });
                };
                
                setPlaylist(p => updateOfflineStatus(p));
                setCartPads(c => updateOfflineStatus(c));

                console.log("Hydration process finished.");
                setLibraryLoadError(null);

            } catch (error) {
                console.error("Failed to build library via Electron:", error);
                setLibraryLoadError(error as Error);
            }
        };

        buildLibraryAndHydrate();
    }, [categorizedPaths, folderSubcategoryMap, isLoadSuccessful]);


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
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'manualLocation', manualLocation); }, [manualLocation, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'geminiApiKey', geminiApiKey); }, [geminiApiKey, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'exchangeRateApiKey', exchangeRateApiKey); }, [exchangeRateApiKey, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'duckingVolume', duckingVolume); }, [duckingVolume, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'duckingEnabled', duckingEnabled); }, [duckingEnabled, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'monitoringEnabled', monitoringEnabled); }, [monitoringEnabled, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'tickerModules', tickerModules); }, [tickerModules, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'rssFeedUrl', rssFeedUrl); }, [rssFeedUrl, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'repetitionRules', repetitionRules); }, [repetitionRules, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'folderSubcategoryMap', folderSubcategoryMap); }, [folderSubcategoryMap, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'selectedInput', selectedInput); }, [selectedInput, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'selectedOutput', selectedOutput); }, [selectedOutput, isLoading, isLoadSuccessful]);
    useEffect(() => { if (!isLoading && isLoadSuccessful) db.setVal('settings', 'selectedCueOutput', selectedCueOutput); }, [selectedCueOutput, isLoading, isLoadSuccessful]);

    useEffect(() => {
        if (window.electron?.onClearPlaylistOnExit) {
            const removeListener = window.electron.onClearPlaylistOnExit(async () => {
                console.log("[IPC] Recebido comando para limpar a playlist e sair.");
                handleStop();
                setPlaylist([]); 
                await db.clearStore('playlist'); 
                console.log("[IPC] Playlist limpa no DB. Avisando processo principal para encerrar.");
                window.electron.playlistClearedForExit(); 
            });
            return () => removeListener();
        }
    }, [handleStop]);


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
        const micAnalyser = micAnalyserNodeRef.current;
    
        const cleanup = () => {
            if (micSourceNodeRef.current) {
                try { micSourceNodeRef.current.disconnect(); } catch (e) {}
                micSourceNodeRef.current = null;
            }
            if (compressor) {
                try { compressor.disconnect(); } catch (e) {}
            }
            if(micAnalyser) {
                try { micAnalyser.disconnect(); } catch (e) {}
            }
        };
    
        if (isMicActive && micStreamRef.current && context && broadcastBus && compressor && monitorGain && micAnalyser) {
            const source = context.createMediaStreamSource(micStreamRef.current);
            micSourceNodeRef.current = source;
            
            if (compressorEnabled) {
                source.connect(compressor);
                compressor.connect(micAnalyser);
                micAnalyser.connect(broadcastBus);
                micAnalyser.connect(monitorGain);
            } else {
                source.connect(micAnalyser);
                micAnalyser.connect(broadcastBus); 
                micAnalyser.connect(monitorGain);  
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
            if (node) {
                const duration = await getDurationFromPath(node.path);
                 teaserItems.push({
                    id: `teaser_vignette_open_${Date.now()}`,
                    name: `[TEASER] ${node.name}`,
                    duration: duration,
                    formattedDuration: formatDuration(duration),
                    path: node.path,
                    type: 'vignette',
                    transient: true,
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
            if (node) {
                 const duration = await getDurationFromPath(node.path);
                 teaserItems.push({
                    id: `teaser_vignette_close_${Date.now()}`,
                    name: `[TEASER] ${node.name}`,
                    duration: duration,
                    formattedDuration: formatDuration(duration),
                    path: node.path,
                    type: 'vignette',
                    transient: true,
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

    const resolvePlaceholderAtIndex = useCallback(async (placeholderIndex: number): Promise<{ newItems: PlaylistItem[] | null; updatedPlaylist: PlaylistItem[] } | null> => {
        const currentPlaylist = [...playlist]; 
        const placeholder = currentPlaylist[placeholderIndex];
        
        if (!placeholder || (placeholder.type !== 'event_placeholder' && placeholder.type !== 'bloco_comercial_placeholder') || placeholder.isResolving) {
            return null;
        }
    
        currentPlaylist[placeholderIndex] = { ...placeholder, isResolving: true };
    
        const schedulerEvent = placeholder.event;
        if (!schedulerEvent) {
            return { newItems: [], updatedPlaylist: currentPlaylist };
        }
    
        let newItems: PlaylistItem[] = [];
    
        if (schedulerEvent.action === 'hora_certa' || schedulerEvent.action === 'temperatura') {
            const createPlaylistItemFromFileNode = async (fileNode: FileNode, namePrefix: string): Promise<PlaylistItem | null> => {
                const duration = await getDurationFromPath(fileNode.path);
                return {
                    id: `evt_resolved_${schedulerEvent.id}_${fileNode.path}_${Math.random()}`,
                    name: `[${namePrefix}] ${fileNode.name}`,
                    duration, formattedDuration: formatDuration(duration),
                    path: fileNode.path, type: 'vignette',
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
                .filter(f => f.type === 'file');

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

            } else { 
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
            const streamItem: PlaylistItem = {
                id: `evt_resolved_stream_${schedulerEvent.id}_${Date.now()}`,
                name: '[STREAM] A Voz do Brasil',
                path: 'VOZ_DO_BRASIL_SPECIAL', 
                duration: VOZ_DO_BRASIL_DURATION_SECONDS,
                formattedDuration: formatDuration(VOZ_DO_BRASIL_DURATION_SECONDS),
                type: 'music',
                isStream: true,
                transient: true,
                event: schedulerEvent,
                isOffline: false,
            };
            newItems.push(streamItem);
            
        } else if (schedulerEvent.action === 'bloco_comercial') {
            try {
                const eventData = schedulerEvent as BlocoComercialEvent;
                const parsedContent: unknown = JSON.parse(eventData.playlistContent);
                if (!Array.isArray(parsedContent)) throw new Error("Parsed content is not an array");
                const contentArray = parsedContent as { path: string; name: string }[];

                const resolvedItems = (await Promise.all(
                    contentArray.map(async (pItem) => {
                        const node = findNodeByPath(pItem.path, libraryTree);
                        if (node) {
                            const duration = await getDurationFromPath(node.path);
                            return {
                                id: `evt_resolved_comm_${pItem.path}_${Date.now()}_${Math.random()}`,
                                name: `[COMERCIAL] ${pItem.name}`,
                                path: node.path,
                                duration,
                                formattedDuration: formatDuration(duration),
                                type: 'commercial' as const,
                                isOffline: node.isOffline,
                                transient: true,
                            };
                        }
                        return { 
                            id: `evt_resolved_comm_${pItem.path}_${Date.now()}_${Math.random()}`,
                            name: `[COMERCIAL] ${pItem.name}`,
                            path: pItem.path,
                            isOffline: true, 
                            duration: 0, formattedDuration: '00:00', 
                            type: 'commercial' as const,
                            transient: true,
                        };
                    })
                )).filter(Boolean) as PlaylistItem[];
                newItems.push(...resolvedItems);
            } catch (e) { console.error("Error resolving commercial block event:", e); }
        } else if (schedulerEvent.action === 'carregar_playlist') {
            try {
                const eventData = schedulerEvent as CarregarPlaylistEvent;
                const parsedContent: unknown = JSON.parse(eventData.playlistContent);
                if (!Array.isArray(parsedContent)) throw new Error("Parsed content is not an array");
                const itemsArray = parsedContent as { path: string, type: PlaylistItem['type'], name: string }[];
                
                const resolvedItems = (await Promise.all(
                    itemsArray.map(async (pItem) => {
                        const node = findNodeByPath(pItem.path, libraryTree);
                        if (node) {
                            const duration = await getDurationFromPath(node.path);
                            const metadata = extractMetadataFromPath(node.path, node.name);
                            return {
                                id: `evt_resolved_pl_${pItem.path}_${Date.now()}_${Math.random()}`,
                                name: pItem.name,
                                path: node.path, duration, formattedDuration: formatDuration(duration),
                                type: resolvePlaylistItemType(node), 
                                isOffline: node.isOffline, 
                                transient: false,
                                artist: metadata.artist, album: metadata.album,
                            };
                        }
                        return { 
                            id: `evt_resolved_pl_${pItem.path}_${Date.now()}_${Math.random()}`,
                            ...pItem, isOffline: true, 
                            duration: 0, formattedDuration: '00:00', 
                            type: pItem.type || 'music', 
                            transient: false,
                        };
                    })
                )).filter(Boolean) as PlaylistItem[];
                newItems.push(...resolvedItems);
            } catch (e) { console.error("Error resolving load playlist event:", e); }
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
                if (node) {
                    const duration = await getDurationFromPath(node.path);
                    return {
                        id: `evt_smart_${contract.id}_${Date.now()}_${Math.random()}`,
                        name: `[COMERCIAL] ${contract.spotName}`,
                        path: node.path,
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
             const teaserItems = await generateTeaserItems(teaserConfig, playlist, placeholderIndex);
             newItems.push(...teaserItems);
        } else if (schedulerEvent.action === 'musica_aleatoria') {
            const eventData = schedulerEvent as MusicaAleatoriaEvent;
            const folderPath = eventData.folderPath;
            const folderNode = folderPath ? findNodeByPath(folderPath, libraryTree) : null;
            if (folderNode?.type === 'folder') {
                const musicFiles = flattenFolder(folderNode).filter(f => !f.isOffline);
                if (musicFiles.length > 0) {
                    const randomFileNode = musicFiles[Math.floor(Math.random() * musicFiles.length)];
                    if (randomFileNode) {
                        const duration = await getDurationFromPath(randomFileNode.path);
                        const metadata = extractMetadataFromPath(randomFileNode.path, randomFileNode.name);
                        newItems.push({
                            id: `evt_resolved_${schedulerEvent.id}_${Date.now()}`,
                            name: `[EVENTO] ${metadata.title}`,
                            duration,
                            formattedDuration: formatDuration(duration),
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
            if (node && !node.isOffline) {
                const duration = await getDurationFromPath(node.path);
                const itemType = resolvePlaylistItemType(node);
                const metadata = extractMetadataFromPath(node.path, node.name);
                newItems.push({
                    id: `evt_resolved_${schedulerEvent.id}_${Date.now()}`,
                    name: `[EVENTO] ${metadata.title}`,
                    duration,
                    formattedDuration: formatDuration(duration),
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
        } else if (schedulerEvent.action === 'tocar_stream_agendado') {
            const eventData = schedulerEvent as TocarStreamAgendadoEvent;
            if (eventData.streamName && eventData.streamUrl) {
                const durationSeconds = eventData.duration ? eventData.duration * 60 : Infinity;
                newItems.push({
                    id: `evt_resolved_stream_${eventData.id}_${Date.now()}`,
                    name: `[STREAM] ${eventData.streamName}`,
                    path: eventData.streamUrl,
                    duration: durationSeconds,
                    formattedDuration: isFinite(durationSeconds) ? formatDuration(durationSeconds) : 'STREAM',
                    type: 'music',
                    isStream: true,
                    isOffline: false, // FORCE ONLINE for Streams
                    transient: true,
                    event: schedulerEvent,
                });
            }
        }
    
        if (newItems.length > 0) {
            return { newItems, updatedPlaylist: currentPlaylist };
        }
        
        return { newItems: null, updatedPlaylist: currentPlaylist }; 
    }, [playlist, libraryTree, weather, commercialContracts, generateTeaserItems, resolvePlaylistItemType]);
    
    useLayoutEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        
        const playTrack = async () => {
            ensureAudioContext();
            if (!currentTrack || !activeAudio || isVozBrasilActive) {
                isChangingTrackRef.current = false;
                return;
            }

            // --- LÓGICA PARA NOTAS/COMANDOS (STOP SET) ---
            if (currentTrack.type === 'note') {
                console.log("Nota/Comando encontrado na playlist: " + currentTrack.name);
                
                // Para a reprodução (Stop)
                if (isPlaying) setIsPlaying(false);
                setAutoPlay(false);
                
                // Reseta mostradores para 0
                setCurrentTime(0);
                setDuration(0);
                
                // Libera flag de transição
                isChangingTrackRef.current = false;
                return;
            }

            try {
                if (currentTrack.path === 'VOZ_DO_BRASIL_SPECIAL') {
                    handleStartVozDoBrasil();
                    setPlaylist(p => p.filter(item => item.id !== currentTrack.id));
                    return;
                }

                if (currentTrack.duration > 0 && !currentTrack.isResolving) {
                    // FIX: Set duration immediately to prevent "00:00" flash
                    setDuration(currentTrack.duration);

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
                
                // LÓGICA DEFINITIVA DE PROXY NATIVO (ATUALIZADA):
                // Se for stream ou http/https, SEMPRE tenta usar o proxy do FFmpeg para garantir compatibilidade.
                const isWebStream = currentTrack.isStream || currentTrack.path.startsWith('http://') || currentTrack.path.startsWith('https://');
                
                if (isWebStream) {
                    if (window.electron && window.electron.getAudioProxyPort) {
                        try {
                            const port = await window.electron.getAudioProxyPort();
                            // Adiciona timestamp para evitar cache e garantir nova conexão do FFmpeg
                            const proxyUrl = `http://localhost:${port}/proxy?url=${encodeURIComponent(currentTrack.path)}&t=${Date.now()}`;
                            console.log(`[Player] Usando MOTOR NATIVO (FFmpeg Proxy) para stream: ${proxyUrl}`);
                            
                            activeAudio.src = proxyUrl;
                            activePlayerPathRef.current = proxyUrl;
                        } catch (e) {
                            console.error("[Player] Falha ao obter porta do proxy, tentando direto (pode falhar por CORS):", e);
                            activeAudio.src = currentTrack.path;
                            activePlayerPathRef.current = currentTrack.path;
                        }
                    } else {
                        // Fallback para web sem Electron (vai falhar se tiver CORS ou formato incompatível)
                        console.warn("[Player] Ambiente Web detectado: Proxy nativo indisponível. Tentando conexão direta.");
                        activeAudio.src = currentTrack.path;
                        activePlayerPathRef.current = currentTrack.path;
                    }
                } else if (currentTrack.path && typeof currentTrack.path === 'string') {
                    const fileUrl = toFileURL(currentTrack.path);
                    if (fileUrl) {
                        activeAudio.src = fileUrl;
                        activePlayerPathRef.current = currentTrack.path;
                    } else {
                        console.warn("[Player] Invalid path for file:// fallback", currentTrack.path);
                        handleNextTrack(true);
                        return;
                    }
                } else {
                    console.warn("Attempted to play a track without a file or stream URL:", currentTrack);
                    handleNextTrack(true);
                    return;
                }
        
                if (currentTrack.isSnippet && currentTrack.snippetStartTime) {
                    activeAudio.currentTime = currentTrack.snippetStartTime;
                } else {
                     // Use Cue In point if detected, otherwise 0
                     activeAudio.currentTime = currentTrack.cueIn || 0;
                }
        
                activeAudio.load();
                await activeAudio.play();
                setIsPlaying(true);

            } catch (error) {
                console.error("Error playing audio in playTrack:", error, currentTrack);
                setIsPlaying(false);
                setConfirmation({
                    title: "Playback Error",
                    message: `Could not play "${currentTrack?.name}".\n\nThis might be an issue with the audio file, stream URL, or a server restriction (CORS).`,
                    isAlert: true,
                    onConfirm: () => {
                        setConfirmation(null);
                        setTimeout(() => handleNextTrack(true), 0);
                    }
                });
            } finally {
                isChangingTrackRef.current = false; 
            }
        };

        const runPlayback = async () => {
            if (autoPlay && currentTrackIndex > -1 && currentTrack && !isResolvingEvent) {
                setAutoPlay(false);
        
                if (currentTrack.type === 'event_placeholder' || currentTrack.type === 'bloco_comercial_placeholder') {
                    setIsResolvingEvent(true);
                    try {
                        const result = await resolvePlaceholderAtIndex(currentTrackIndex);
        
                        if (!result) {
                            setIsResolvingEvent(false); 
                            return;
                        }
        
                        const { newItems, updatedPlaylist } = result;
        
                        if (newItems === null) {
                            console.warn(`[Player] Failed to resolve "${currentTrack.name}". Skipping to next item.`);
                            setPlaylist(updatedPlaylist.filter(p => p.id !== currentTrack.id)); 
                            handleNextTrack(true);
                        } else {
                            const placeholder = updatedPlaylist[currentTrackIndex];
                            const schedulerEvent = placeholder.event;
                            
                            const finalPlaylist = [...updatedPlaylist];
                            const index = finalPlaylist.findIndex(item => item.id === placeholder.id);
                            
                            if (index > -1) {
                                const loadBehavior = (schedulerEvent as CarregarPlaylistEvent)?.loadBehavior;
        
                                if (schedulerEvent?.action === 'carregar_playlist' && loadBehavior === 'clear') {
                                    setPlaylist(newItems);
                                    setCurrentTrackIndex(0);
                                } else if (schedulerEvent?.action === 'carregar_playlist' && loadBehavior === 'append') {
                                    finalPlaylist.splice(index, 1);
                                    setPlaylist([...finalPlaylist, ...newItems]);
                                } else {
                                    finalPlaylist.splice(index, 1, ...newItems);
                                    setPlaylist(finalPlaylist);
                                }
                            } else {
                                setPlaylist(updatedPlaylist); 
                            }
                            
                            if (schedulerEvent?.action !== 'voz_brasil') {
                                setAutoPlay(true);
                            } else {
                                setAutoPlay(true);
                            }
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
    }, [autoPlay, currentTrackIndex, isResolvingEvent, handleNextTrack, isVozBrasilActive, resolvePlaceholderAtIndex, ensureAudioContext, findCategoryForPath, findSubcategoryForPath, handleStartVozDoBrasil]);

    useEffect(() => {
        const activeAudio = activePlayerRef.current === 'a' ? audioRefA.current : audioRefB.current;
        if (!isPlaying || !activeAudio || !isFinite(activeAudio.duration) || currentTrack?.isStream || isChangingTrackRef.current) {
            // --- HANDLING STREAM DURATION ---
            if (currentTrack?.isStream && isFinite(currentTrack.duration) && currentTrack.duration > 0 && isPlaying) {
                if (activeAudio.currentTime >= currentTrack.duration) {
                     console.log("Stream duration limit reached. Skipping.");
                     handleNextTrack(true);
                }
            }
            
            if (silenceDetectionRef.current) silenceDetectionRef.current.silenceStartTime = null;
            return;
        }

        if (repeatMode === 'one') {
            return;
        }
    
        const timeRemaining = activeAudio.duration - activeAudio.currentTime;
        const nextPlayableIndex = playlist.findIndex((track, index) => index > currentTrackIndex && !track.isOffline && !track.isDuplicate);
    
        if (nextPlayableIndex === -1) {
            if (silenceDetectionRef.current) silenceDetectionRef.current.silenceStartTime = null;
            return;
        }
        const nextTrack = playlist[nextPlayableIndex];
        if (!nextTrack || nextTrack.type === 'event_placeholder' || nextTrack.type === 'bloco_comercial_placeholder') {
             if (silenceDetectionRef.current) silenceDetectionRef.current.silenceStartTime = null;
            return;
        }
        
        // Não faz fade se a próxima faixa for uma NOTA (deve parar abruptamente no fim da atual)
        if (nextTrack.type === 'note') {
            return;
        }
    
        if (fadeSettings.smartTransitionBySilence && currentTrack?.type === 'music' && !isMicActive) {
            const analysisWindow = fadeSettings.jingleAnalysisWindow || 15; 
            
            if (timeRemaining <= analysisWindow) {
                const analyser = masterAnalyserNodeRef.current;
                if (analyser) {
                    if (!silenceDetectionRef.current.audioBuffer || silenceDetectionRef.current.audioBuffer.length !== analyser.fftSize) {
                        silenceDetectionRef.current.audioBuffer = new Float32Array(analyser.fftSize);
                    }
                    analyser.getFloatTimeDomainData(silenceDetectionRef.current.audioBuffer);
    
                    let sum = 0.0;
                    for (let i = 0; i < silenceDetectionRef.current.audioBuffer.length; i++) {
                        sum += silenceDetectionRef.current.audioBuffer[i] * silenceDetectionRef.current.audioBuffer[i];
                    }
                    const rms = Math.sqrt(sum / silenceDetectionRef.current.audioBuffer.length);
                    const db = 20 * Math.log10(rms || 0.0001);
    
                    const silenceThreshold = fadeSettings.jingleSilenceThreshold || -40;
                    const maxSilenceDuration = (fadeSettings.maxSilenceDuration || 0.5) * 1000; 
                    const now = performance.now();
    
                    if (db < silenceThreshold) {
                        if (silenceDetectionRef.current.silenceStartTime === null) {
                            silenceDetectionRef.current.silenceStartTime = now;
                        } else if (now - (silenceDetectionRef.current.silenceStartTime || 0) >= maxSilenceDuration) {
                            console.log(`[Smart Cue-Out] Silêncio detectado (${db.toFixed(1)}dB > ${maxSilenceDuration}ms). Pulando para próxima.`);
                            triggerSmartFade(nextTrack, nextPlayableIndex);
                            return;
                        }
                    } else {
                        silenceDetectionRef.current.silenceStartTime = null;
                    }
                }
            } else {
                silenceDetectionRef.current.silenceStartTime = null;
            }
        }
    
        // AUTO-TRIM: Check if we reached the Cue Out point (Mix Point)
        const cueMixPoint = currentTrack.cueOut;
        // If Cue Out exists, use it. Otherwise fall back to normal crossfade overlap logic.
        const triggerTime = cueMixPoint ? cueMixPoint : (activeAudio.duration - fadeSettings.overlap);
        
        if (currentTime >= triggerTime) {
             if (cueMixPoint) {
                 // If using cue points, we can still crossfade if configured, but the trigger point is explicit
                 // We trigger the next track immediately
                 handleNextTrack(false);
                 return;
             }
             
             // Standard crossfade logic (if no Cue Point)
             if (fadeSettings.enabled) {
                const canTransition = currentTrack?.type === 'music' &&
                    nextTrack.type === 'music' &&
                    !currentTrack.isSnippet &&
                    !nextTrack.isSnippet &&
                    activeAudio.duration >= fadeSettings.minDuration &&
                    nextTrack.duration >= fadeSettings.minDuration;
        
                if (canTransition && timeRemaining <= fadeSettings.overlap) {
                    console.log(`[Transition] Crossfade started for: "${currentTrack?.name}"`);
                    isChangingTrackRef.current = true;
        
                    const inactiveAudio = activePlayerRef.current === 'a' ? audioRefB.current : audioRefA.current;
                    const activeGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefA.current : monitorPlayerGainNodeRefB.current;
                    const inactiveGain = activePlayerRef.current === 'a' ? monitorPlayerGainNodeRefB.current : monitorPlayerGainNodeRefA.current;
                    const context = audioContextRef.current;
        
                    if (!context || !inactiveAudio || !activeGain || !inactiveGain || (!nextTrack.path)) {
                        isChangingTrackRef.current = false;
                        return;
                    }
        
                    const inactivePlayerPathRef = activePlayerRef.current === 'a' ? playerPathRefB : playerPathRefA;

                    // Use Proxy logic here too for seamless transitions
                    let fileUrl = toFileURL(nextTrack.path);
                    const isWebLink = nextTrack.path.startsWith('http://') || nextTrack.path.startsWith('https://');
                    
                    if (isWebLink && window.electron && window.electron.getAudioProxyPort) {
                        (async () => {
                             try {
                                const port = await window.electron.getAudioProxyPort();
                                const proxyUrl = `http://localhost:${port}/proxy?url=${encodeURIComponent(nextTrack.path)}&t=${Date.now()}`;
                                inactiveAudio.src = proxyUrl;
                                inactivePlayerPathRef.current = proxyUrl;
                                startCrossfade();
                             } catch (e) {
                                if (fileUrl) inactiveAudio.src = fileUrl;
                                else inactiveAudio.src = nextTrack.path; 
                                inactivePlayerPathRef.current = nextTrack.path;
                                startCrossfade();
                             }
                        })();
                        return; // Async handling
                    }

                    if (fileUrl) inactiveAudio.src = fileUrl;
                    else inactiveAudio.src = nextTrack.path;
                    inactivePlayerPathRef.current = nextTrack.path;
        
                    startCrossfade();

                    function startCrossfade() {
                        if (!inactiveAudio || !context || !activeGain || !inactiveGain || !activeAudio) return;
                        
                        // Respect Cue In for next track in crossfade too
                        inactiveAudio.currentTime = nextTrack.cueIn || 0;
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
                            if (activeAudio) activeAudio.pause();
                            setPlayedTracks(prev => new Set(prev).add(currentTrack!.id));
                            setCurrentTime(0);
                            // FIX: Set duration immediately
                            setDuration(nextTrack.duration);
                            setCurrentTrackIndex(nextPlayableIndex);
                            activePlayerRef.current = activePlayerRef.current === 'a' ? 'b' : 'a';
                            isChangingTrackRef.current = false;
                        }, fadeOutDuration * 1000);
                    }
                }
            }
        }
    }, [currentTime, isPlaying, currentTrack, fadeSettings, playlist, currentTrackIndex, handleNextTrack, triggerSmartFade, isDucking, duckingEnabled, volume, repeatMode, isMicActive]);

    const handlePlayerError = (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const error = e.currentTarget.error;
        console.error("Audio player error:", error, currentTrack);
    
        if (currentTrack?.isStream) {
            setConfirmation({
                title: "Stream Error",
                message: `Could not load stream "${currentTrack.name}". Check URL and connection.`,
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
        if (!path) return;
    
        const node = findNodeByPath(path, libraryTree);
        if (!node) return;
    
        const filesToAdd: FileNode[] = node.type === 'folder' 
            ? flattenFolder(node).filter(f => f.type === 'file' && !f.isOffline) 
            : (node.type === 'file' && !node.isOffline) ? [node] : [];
            
        if (filesToAdd.length === 0) return;
            
        const pathCounter = new Map<string, number>();
        playlist.forEach(item => {
            pathCounter.set(item.path, (pathCounter.get(item.path) || 0) + 1);
        });
    
        const newItemsPromises = filesToAdd.map(async (fileNode): Promise<PlaylistItem | null> => {
            const count = (pathCounter.get(fileNode.path) || 0) + 1;
            pathCounter.set(fileNode.path, count);
            const deterministicId = `pl_item_${fileNode.path}_${count}`;
            
            const duration = await getDurationFromPath(fileNode.path);
            const metadata = extractMetadataFromPath(fileNode.path, fileNode.name);
            const itemType = resolvePlaylistItemType(fileNode);
            const name = itemType === 'vignette' ? `[VINHETA] ${fileNode.name}` : itemType === 'commercial' ? `[COMERCIAL] ${fileNode.name}` : metadata.title;
            const sourceFolderPath = fileNode.path.includes('/') ? fileNode.path.substring(0, fileNode.path.lastIndexOf('/')) : fileNode.path;
            
            // Fetch Tags
            const tags = await db.getTagsForFile(fileNode.path);
    
            return {
                id: deterministicId, name, duration,
                formattedDuration: formatDuration(duration),
                path: fileNode.path, type: itemType,
                artist: metadata.artist, album: metadata.album,
                sourceFolderPath,
                cueStatus: 'pending',
                tags // Add Tags Here
            };
        });

        const newItems = (await Promise.all(newItemsPromises)).filter((i): i is PlaylistItem => i !== null);
        if (newItems.length === 0) return;
    
        // Helper to add items to playlist state
        const insertItems = (items: PlaylistItem[]) => {
             if (node.type === 'folder') {
                const existingPlaylistArtists = new Set<string>();
                playlist.forEach(item => {
                    if (item.type === 'music' && item.artist) {
                        getArtistsFromString(item.artist).forEach(artist => 
                            // Store normalized version
                            existingPlaylistArtists.add(normalizeText(artist))
                        );
                    }
                });

                const artistsInThisDrop = new Set<string>();
                const duplicateArtistItems: PlaylistItem[] = [];

                for (const newItem of items) {
                    if (newItem.type === 'music' && newItem.artist) {
                        const currentItemArtists = getArtistsFromString(newItem.artist);
                        const isDuplicate = currentItemArtists.some(artist => 
                            existingPlaylistArtists.has(normalizeText(artist)) || artistsInThisDrop.has(normalizeText(artist))
                        );

                        if (isDuplicate) {
                            duplicateArtistItems.push(newItem);
                        }
                        currentItemArtists.forEach(artist => artistsInThisDrop.add(normalizeText(artist)));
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
                            // Insert ALL, marking duplicates
                            const itemsToInsert = items.map(item => 
                                duplicateIds.has(item.id) ? { ...item, isDuplicate: true } : item
                            );
                            setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...itemsToInsert); return newP; });
                            setConfirmation(null);
                        },
                        onCancel: () => {
                             // Insert ALL as normal (operator chose to keep them playable)
                            setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...items); return newP; });
                            setConfirmation(null);
                        },
                    });
                    return;
                }
                setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...items); return newP; });
            } else {
                const item = items[0];
                const doesPathExist = playlist.some(pItem => normPath(pItem.path) === normPath(item.path));
                if (doesPathExist) {
                    setConfirmation({
                        title: "Áudio Duplicado",
                        message: `O áudio "${item.name}" já existe na playlist. Deseja inserir mesmo assim?`,
                        onConfirm: () => {
                            setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...items); return newP; });
                            setConfirmation(null);
                        },
                        onCancel: () => setConfirmation(null)
                    });
                    return;
                }
                setPlaylist(p => { const newP = [...p]; newP.splice(dropIndex, 0, ...items); return newP; });
            }
        }

        // First, add items to playlist immediately so user sees them
        insertItems(newItems);

        // Then, process Cue Points in background
        ensureAudioContext();
        const ctx = audioContextRef.current;
        if (ctx) {
            // Process items sequentially to not freeze UI with heavy decoding
            (async () => {
                for (const item of newItems) {
                    try {
                        if (item.isOffline) continue;
                        // Skip if it's a stream or placeholder
                        if (item.isStream || item.type.includes('placeholder')) continue;

                        console.log(`[Auto-Cue] Analisando: ${item.name}`);
                        const cues = await detectCuePoints(item.path, ctx);
                        
                        if (cues.duration > 0) {
                            console.log(`[Auto-Cue] ${item.name} -> CueIn: ${cues.cueIn.toFixed(2)}s, CueOut: ${cues.cueOut.toFixed(2)}s`);
                            
                            // Update the item in the playlist state
                            setPlaylist(prev => prev.map(p => {
                                if (p.id === item.id) {
                                    return {
                                        ...p,
                                        cueIn: cues.cueIn,
                                        cueOut: cues.cueOut,
                                        cueStatus: 'done'
                                    };
                                }
                                return p;
                            }));
                        }
                    } catch (e) {
                        console.error(`[Auto-Cue] Erro ao analisar ${item.name}`, e);
                    }
                    // Small delay to yield to main thread
                    await new Promise(r => setTimeout(r, 50)); 
                }
            })();
        }

    }, [playlist, libraryTree, resolvePlaylistItemType, ensureAudioContext]);

    // --- REFRESH TAGS CALLBACK ---
    const handleTagsUpdated = useCallback(async (filePath?: string) => {
        // If specific file, update efficiently
        if (filePath) {
            const updatedTags = await db.getTagsForFile(filePath);
            setPlaylist(prev => prev.map(item => {
                if (normPath(item.path) === normPath(filePath)) {
                    return { ...item, tags: updatedTags };
                }
                return item;
            }));
            setFileTagsMap(prev => {
                const newMap = new Map(prev);
                if (updatedTags.length > 0) newMap.set(normPath(filePath), updatedTags);
                else newMap.delete(normPath(filePath));
                return newMap;
            });
        } else {
            // Reload all if unspecified (bulk update)
            await refreshTagsMap();
            
            // Also refresh playlist items that might have been affected
            // This is heavier but safer for bulk updates
            const currentPlaylist = [...playlist];
            const promises = currentPlaylist.map(async item => {
                if (!item.path || item.isStream) return item;
                const tags = await db.getTagsForFile(item.path);
                return { ...item, tags };
            });
            const refreshedPlaylist = await Promise.all(promises);
            setPlaylist(refreshedPlaylist);
        }
    }, [playlist]); // Playlist dependency needed if we refresh it here

    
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
    
        const vignetteFiles = flattenFolder(vignetteFolder).filter(f => f.type === 'file' && !f.isOffline);
        if (vignetteFiles.length === 0) return;
    
        const vignetteItemsWithDuration = await Promise.all(
            vignetteFiles.map(async (vignetteFileNode): Promise<PlaylistItem | null> => {
                const duration = await getDurationFromPath(vignetteFileNode.path);

                // FIX STARTS HERE
                const tags = await db.getTagsForFile(vignetteFileNode.path);
                // FIX ENDS HERE

                return {
                    id: `vignette_item_${vignetteFileNode.path}_${Math.random()}`,
                    name: `[VINHETA] ${vignetteFileNode.name}`,
                    duration, formattedDuration: formatDuration(duration),
                    path: vignetteFileNode.path, type: 'vignette' as const,
                    tags // Add tags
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
            for (let i = 0; i < firstMusicIndex; i++) {
                processedPlaylistPart.push(toProcessPart[i]);
            }
            processedPlaylistPart.push(getRandomVignette());
    
            for (let i = firstMusicIndex; i < toProcessPart.length; i++) {
                const item = toProcessPart[i];
                processedPlaylistPart.push(item);
                if (item.type === 'music' && !item.isSnippet) {
                    musicCounter++;
                    if (musicCounter > 0 && musicCounter % frequency === 0) {
                        const nextMusic = toProcessPart.slice(i + 1).find(p => p.type === 'music' && !p.isSnippet);
                        if (nextMusic) {
                            processedPlaylistPart.push(getRandomVignette());
                        }
                    }
                }
            }
        } else {
            processedPlaylistPart.push(...toProcessPart);
        }
    
        setPlaylist([...untouchedPart, ...processedPlaylistPart]);
    };

    // --- FUNCTION TO INSERT NOTE ITEM ---
    const handleInsertNote = (text: string) => {
        const newItem: PlaylistItem = {
            id: `note_${Date.now()}`,
            name: `[NOTA] ${text}`,
            duration: 0,
            formattedDuration: 'PAUSE',
            path: '',
            type: 'note',
            isOffline: false,
        };

        const insertIndex = isPlaying && currentTrackIndex > -1 ? currentTrackIndex + 1 : playlist.length;
        setPlaylist(prev => {
            const newPlaylist = [...prev];
            newPlaylist.splice(insertIndex, 0, newItem);
            return newPlaylist;
        });
    };
    
    const addPathWithMetadata = async (path: string, category: string, subcategory?: string) => {
        if (category === 'Músicas' && subcategory) {
            setFolderSubcategoryMap(prev => ({ ...prev, [path.split(/[\\\/]/).pop() || path]: subcategory }));
        }
    
        const newCategorizedPaths = new Map(categorizedPaths);
        const currentPaths = newCategorizedPaths.get(category) || [];
        const newPaths = [...currentPaths, path];
        newCategorizedPaths.set(category, newPaths);

        try {
            await db.saveCategorizedPaths(category, newPaths);
            setCategorizedPaths(newCategorizedPaths);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error("Failed to save new paths:", error);
            setConfirmation({
                title: "Erro ao Salvar",
                message: `Não foi possível salvar a pasta na base de dados. O erro foi: ${errorMessage}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
        }
    };

    const promptForPath = async (category: string, subcategory?: string) => {
        if (!window.electron) return;
        try {
            const path = await window.electron.selectFolder();
            if (!path) return;

            const normalizedPath = normPath(path);
            const allPaths = Array.from(categorizedPaths.values()).flat().map(normPath);
    
            if (allPaths.includes(normalizedPath)) {
                setConfirmation({ title: "Pasta Duplicada", message: `A pasta "${path}" já foi adicionada à biblioteca.`, isAlert: true, onConfirm: () => setConfirmation(null) });
                return;
            }
    
            addPathWithMetadata(path, category, subcategory);
        } catch (err) {
            console.error("Error picking directory:", err);
        }
    };
    
    const handleCategorySelected = (category: string) => {
        setIsCategorySelectionOpen(false);
        if (category === 'Músicas') {
            setCategoryForSubcategorization('Músicas');
            setIsSubcategoryModalOpen(true);
        } else {
            promptForPath(category);
        }
    };
    
    const handleSubcategoryConfirmed = (subcategory: string) => {
        setIsSubcategoryModalOpen(false);
        if (categoryForSubcategorization) {
            promptForPath(categoryForSubcategorization, subcategory);
        }
        setCategoryForSubcategorization(null);
    };

    const handleRemoveCategorizedFolder = async (category: string, pathToRemove: string) => {
        const newCategorizedPaths = new Map(categorizedPaths);
        const currentPaths = newCategorizedPaths.get(category) || [];
        const newPaths = currentPaths.filter(p => normPath(p) !== normPath(pathToRemove));

        newCategorizedPaths.set(category, newPaths);
        if (newPaths.length === 0) {
            newCategorizedPaths.delete(category);
        }

        try {
            await db.saveCategorizedPaths(category, newPaths);
            setCategorizedPaths(newCategorizedPaths);
        } catch (error) {
            console.error("Failed to update paths after removal:", error);
            setCategorizedPaths(categorizedPaths); // Revert on failure
        }
    };


    const handleContextMenu = (e: React.MouseEvent, target: any) => {
        e.preventDefault();
        
        let actions: { id: string, label: string, icon: string, type?: 'destructive' }[] = [];
        
        if (target && typeof target === 'object' && 'id' in target && 'formattedDuration' in target) {
            // ... PlaylistItem context menu logic ...
            const item = target as PlaylistItem;
            const isActuallyPlayed = playedTracks.has(item.id);
            const isCurrentlyPlaying = item.id === currentTrack?.id;
            const isMarkedAsPlayed = item.isDuplicate === true;

            if (!isCurrentlyPlaying && !item.isStream && !item.isOffline && item.type !== 'note') {
                actions.push({ id: 'cue_track', label: 'Pré-escuta de áudio', icon: 'hearing' });
            }

            if (item.type === 'music' && !isCurrentlyPlaying) {
                actions.push({ id: 'copilot_research', label: 'Pesquisar Conteúdo (IA)', icon: 'support_agent' });
                // Add Tag Editor for PlaylistItem
                actions.push({ id: 'edit_tags', label: 'Editar Tags', icon: 'label' });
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
            if (pad.path) {
                 actions.push({ id: 'clear_cart_pad', label: 'Limpar Pad', icon: 'delete', type: 'destructive' });
            }
        } else if (target && typeof target === 'object' && 'path' in target && !('id' in target)) {
            // FileNode
            const node = target as FileNode;
            if (node.type === 'file') {
                const category = findCategoryForPath(node.path);
                if (category === 'Músicas') {
                    actions.push({ id: 'edit_tags', label: 'Editar Tags', icon: 'label' });
                }
            } else if (node.type === 'folder') {
                // ADDED: Folder Context Menu Option
                actions.push({ id: 'bulk_tag_edit', label: 'Editar Tags em Massa', icon: 'library_add' });
            }
            actions.push({ id: 'remove_from_library', label: 'Desconectar Pasta da Biblioteca', icon: 'link_off', type: 'destructive' });
        } else {
            return; 
        }
    
        if (actions.length > 0) {
            setContextMenu({ x: e.clientX, y: e.clientY, actions, target });
        }
    };

    const handleContextMenuAction = (actionId: string, target: any) => {
        if (actionId === 'cue_track') {
            handleCueTrack(target as PlaylistItem);
        } else if (actionId === 'copilot_research') {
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
        } else if (actionId === 'edit_tags') {
            // Determine if target is PlaylistItem or FileNode
            const path = 'path' in target ? target.path : null;
            const name = 'name' in target ? target.name : 'Desconhecido';
            
            if (path) {
                setTagEditorTarget({ path, name });
                setIsFileTagEditorOpen(true);
            }
        } else if (actionId === 'bulk_tag_edit') {
            // Handle Folder Bulk Tagging
            const node = target as FileNode;
            if (node.type === 'folder') {
                // Find all files in this folder and subfolders
                const allFiles = flattenFolder(node).filter(f => f.type === 'file' && !f.isOffline);
                const paths = allFiles.map(f => f.path);
                
                if (paths.length > 0) {
                    setBulkTagTargets(paths);
                    setIsBulkTagEditorOpen(true);
                } else {
                     setConfirmation({
                        title: "Pasta Vazia",
                        message: "Esta pasta não contém arquivos de áudio válidos para etiquetar.",
                        isAlert: true,
                        onConfirm: () => setConfirmation(null),
                    });
                }
            }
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
            const rootPath = pathParts[0];

            let categoryOfRoot: string | undefined;

            for (const [category, paths] of categorizedPaths.entries()) {
                if (paths.some(p => normPath(p).startsWith(rootPath))) {
                    categoryOfRoot = category;
                    break;
                }
            }

            if (!categoryOfRoot) {
                setConfirmation({ title: "Erro", message: "Não foi possível encontrar a pasta raiz conectada para este item.", isAlert: true, onConfirm: () => setConfirmation(null)});
                return;
            }
            
            const finalCategoryOfRoot = categoryOfRoot;

            setConfirmation({
                title: "Desconectar Pasta",
                message: `Tem certeza que deseja desconectar a pasta "${node.name}" da biblioteca?\n\nEsta ação não exclui nenhum arquivo do seu computador.`,
                onConfirm: async () => {
                    setConfirmation(null);
                    await handleRemoveCategorizedFolder(finalCategoryOfRoot, node.path);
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
                            ? { ...p, path: null, name: `Pad ${p.num}`, totalDuration: 0, currentTime: 0, isPlaying: false, isOffline: false }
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
    
        if (!window.electron) {
             setConfirmation({
                title: "Erro de Ambiente",
                message: "A função de salvar não está disponível neste ambiente.",
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
            return;
        }
    
        const simplifiedPlaylist = playlist.map(item => ({ path: item.path, type: item.type, name: item.name }));
        const content = JSON.stringify(simplifiedPlaylist, null, 2);
        const suggestedName = 'playlist.rpl';
    
        const result = await window.electron.savePlaylistFile({ content, suggestedName });
    
        if (result.success) {
            console.log(`Playlist salva em: ${result.filePath}`);
        } else if (result.error) {
            console.error("Erro ao salvar playlist via Electron:", result.error);
             setConfirmation({
                title: "Erro ao Salvar",
                message: `Não foi possível salvar a playlist: ${result.error}`,
                isAlert: true,
                onConfirm: () => setConfirmation(null)
            });
        }
    };
    
    const handleLoadPlaylist = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const content = event.target?.result as string;
                const loadedItems: unknown = JSON.parse(content);
                
                if (!Array.isArray(loadedItems)) {
                    throw new Error("Playlist file is not a valid JSON array.");
                }
                
                // Explicit cast to expected type after array check
                const itemsArray = loadedItems as { path: string, type: 'music' | 'vignette' | 'commercial' | 'note', name: string }[];

                const pathCounter = new Map<string, number>();
                
                // FIX: Added explicit return type to fix TS error
                const newPlaylistItemsPromises = itemsArray.map(async (item): Promise<PlaylistItem> => {
                    // Handle Notes immediately
                    if (item.type === 'note') {
                        const count = (pathCounter.get('note') || 0) + 1;
                        pathCounter.set('note', count);
                         return {
                            id: `pl_note_${count}_${Date.now()}`,
                            name: item.name,
                            duration: 0,
                            formattedDuration: '00:00',
                            path: '',
                            type: 'note' as const,
                            isOffline: false, // Notes are always online
                        };
                    }

                    const node = findNodeByPath(item.path, libraryTree);
                    const resolvedType = resolvePlaylistItemType(node);
                    
                    const count = (pathCounter.get(item.path) || 0) + 1;
                    pathCounter.set(item.path, count);
                    const deterministicId = `pl_item_${item.path}_${count}`;
                    
                    // Fetch Tags
                    const tags = await db.getTagsForFile(item.path);

                    if (node) {
                         const duration = await getDurationFromPath(node.path);
                         const metadata = extractMetadataFromPath(node.path, node.name);
                         return {
                            id: deterministicId,
                            name: item.name || metadata.title,
                            duration,
                            formattedDuration: formatDuration(duration),
                            path: node.path,
                            type: resolvedType,
                            isOffline: node.isOffline,
                            artist: metadata.artist,
                            album: metadata.album,
                            tags // Added
                         };
                    }
                    return {
                        id: deterministicId,
                        name: item.name || item.path.split('/').pop() || 'Arquivo não encontrado',
                        duration: 0,
                        formattedDuration: '00:00',
                        path: item.path,
                        type: resolvedType,
                        isOffline: true,
                        tags // Added
                    };
                });
                const newPlaylistItems = (await Promise.all(newPlaylistItemsPromises)).filter((item): item is PlaylistItem => !!item);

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
        } else {
            setSchedulerEvents(prev => [...prev, { ...eventToSave, id: `evt_${Date.now()}` }]);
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
        
        if (!pad.path || !audio || !context) return;
        
        const category = findCategoryForPath(pad.path);
        db.addLogEntry({
            source: 'Cartwall',
            type: 'cartwall',
            name: pad.name,
            path: pad.path,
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
        if (node) {
            const duration = await getDurationFromPath(node.path);

            const fileUrl = toFileURL(node.path);
            if (fileUrl) {
                setCartPads(prev => prev.map(p => 
                    p.num === padNum 
                        ? { ...p, path: node.path, name: node.name, totalDuration: duration, isOffline: node.isOffline }
                        : p
                ));
            }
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
                if (pad && pad.path && !pad.isOffline) {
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
            if (!selectedCueOutput && outputs.length > 0) setSelectedCueOutput(outputs[0].deviceId);
        } catch (error) {
            console.error("Error enumerating media devices:", error);
        }
    }, [selectedInput, selectedOutput, selectedCueOutput]);

    useEffect(() => {
        navigator.mediaDevices.addEventListener('devicechange', getMediaDevices);
        getMediaDevices(); 
        return () => {
            navigator.mediaDevices.removeEventListener('devicechange', getMediaDevices);
        }
    }, [getMediaDevices]);
    
    const handleToggleMic = useCallback(async () => {
        ensureAudioContext();
        if (isMicActive) {
            micStreamRef.current?.getTracks().forEach(track => track.stop());
            micStreamRef.current = null;
            setIsMicActive(false);
        } else {
            try {
                let stream: MediaStream;

                // Tenta abrir o dispositivo específico selecionado
                if (selectedInput) {
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({
                            audio: { 
                                deviceId: { exact: selectedInput },
                                echoCancellation: false,
                                noiseSuppression: false,
                                autoGainControl: false
                            }
                        });
                    } catch (specificError) {
                        console.warn("Falha ao abrir microfone específico. Tentando padrão...", specificError);
                        // FALLBACK: Tenta o microfone padrão se o ID salvo falhar
                        stream = await navigator.mediaDevices.getUserMedia({ 
                            audio: {
                                echoCancellation: false,
                                noiseSuppression: false,
                                autoGainControl: false
                            } 
                        });
                    }
                } else {
                    // Se nenhum selecionado, abre o padrão
                    stream = await navigator.mediaDevices.getUserMedia({ 
                        audio: {
                            echoCancellation: false,
                            noiseSuppression: false,
                            autoGainControl: false
                        } 
                    });
                }

                micStreamRef.current = stream;
                setIsMicActive(true);
                getMediaDevices(); // Atualiza a lista para garantir IDs frescos
            } catch (err) {
                 console.error("Error accessing microphone:", err);
                 setConfirmation({ 
                    title: "Erro de Microfone", 
                    message: "Não foi possível acessar nenhum microfone. Verifique se o dispositivo está conectado e se as permissões do sistema estão ativas.", 
                    isAlert: true, 
                    onConfirm: () => setConfirmation(null) 
                });
            }
        }
    }, [isMicActive, selectedInput, ensureAudioContext, getMediaDevices]);
    
    useEffect(() => {
        const applySinkId = async () => {
            if (selectedOutput && typeof (audioRefA.current as any)?.setSinkId === 'function') {
                try {
                    await (audioRefA.current as any).setSinkId(selectedOutput);
                    await (audioRefB.current as any).setSinkId(selectedOutput);
                    await (vozBrasilAudioRef.current as any).setSinkId(selectedOutput);
                    cartAudioRefs.current.forEach(audioEl => {
                        if (audioEl) (audioEl as any).setSinkId(selectedOutput);
                    });
                    console.log(`Saída de áudio definida como: ${selectedOutput}`);
                } catch (error) {
                    console.error('Falha ao definir a saída de áudio:', error);
                }
            }
        };
        applySinkId();
    }, [selectedOutput]);
    
    useEffect(() => {
        const setCueSinkId = async () => {
            const cueAudio = cueAudioRef.current;
            if (cueAudio && selectedCueOutput && typeof (cueAudio as any).setSinkId === 'function') {
                try {
                    await (cueAudio as any).setSinkId(selectedCueOutput);
                    console.log(`Saída de pré-escuta (CUE) definida como: ${selectedCueOutput}`);
                } catch (error) {
                    console.error('Falha ao definir a saída de áudio de pré-escuta (CUE):', error);
                }
            }
        };
        setCueSinkId();
    }, [selectedCueOutput]);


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

        const removeListener = window.electron.onStreamingStatus(handleStatusUpdate);
    
        return () => {
            if (removeListener) {
                removeListener();
            } else if (window.electron) {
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

                if (startMins <= endMins) { 
                    return program.days.includes(currentDay) && nowMins >= startMins && nowMins <= endMins;
                } else { 
                    const yesterday = (currentDay - 1 + 7) % 7;
                    if (program.days.includes(currentDay) && nowMins >= startMins) {
                        return true;
                    }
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
    
    const handleTimeUpdate = (e: React.SyntheticEvent<HTMLAudioElement>) => {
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

    const handleShufflePlaylist = (mode: 'standard' | 'alternating' | 'preserve-vignettes') => {
        // REMOVIDO: handleStop(); -> Para não interromper a reprodução atual

        setPlaylist(currentPlaylist => {
            // Se nada estiver tocando ou o índice for inválido, embaralha tudo (comportamento padrão antigo)
            if (currentTrackIndex === -1 || currentTrackIndex >= currentPlaylist.length) {
                const shuffledList = [...currentPlaylist];
                // Aplica a lógica de embaralhamento na lista inteira
                if (mode === 'standard') {
                    return shuffledList.sort(() => Math.random() - 0.5);
                }
                // ... outras lógicas de embaralhamento total ...
                // Para simplificar e manter compatibilidade, se não estiver tocando, usa a lógica padrão
                return shuffledList.sort(() => Math.random() - 0.5);
            }

            // Divide a playlist:
            // 1. Histórico + Música Atual (não mexe)
            const historyAndCurrent = currentPlaylist.slice(0, currentTrackIndex + 1);
            
            // 2. Futuro (o que será embaralhado)
            const toShuffle = currentPlaylist.slice(currentTrackIndex + 1);

            if (toShuffle.length === 0) return currentPlaylist;

            let shuffledFuture = [...toShuffle];

            if (mode === 'preserve-vignettes') {
                const musicToShuffle = shuffledFuture.filter(item => item.type === 'music' && !item.isSnippet);
                const fixedItems = shuffledFuture
                    .map((item, index) => ({ item, index }))
                    .filter(({ item }) => item.type !== 'music' || item.isSnippet);

                musicToShuffle.sort(() => Math.random() - 0.5);

                const newFuture: PlaylistItem[] = [];
                let musicIdx = 0;
                for (let i = 0; i < shuffledFuture.length; i++) {
                    const fixedItem = fixedItems.find(fi => fi.index === i);
                    if (fixedItem) {
                        newFuture.push(fixedItem.item);
                    } else {
                        if (musicIdx < musicToShuffle.length) {
                            newFuture.push(musicToShuffle[musicIdx++]);
                        }
                    }
                }
                shuffledFuture = newFuture;

            } else if (mode === 'standard') {
                shuffledFuture.sort(() => Math.random() - 0.5);
            } else if (mode === 'alternating') {
                const groups = new Map<string, PlaylistItem[]>();
                shuffledFuture.forEach(track => {
                    const key = track.sourceFolderPath || 'unknown';
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key)!.push(track);
                });
                
                groups.forEach(group => group.sort(() => Math.random() - 0.5));

                const interleaved: PlaylistItem[] = [];
                const groupArrays = Array.from(groups.values());
                let maxLength = Math.max(...groupArrays.map(arr => arr.length));
                for (let i = 0; i < maxLength; i++) {
                    for (const group of groupArrays) {
                        if (i < group.length) interleaved.push(group[i]);
                    }
                }
                shuffledFuture = interleaved;
            }

            // Retorna a nova lista concatenada: Histórico imutável + Futuro embaralhado
            return [...historyAndCurrent, ...shuffledFuture];
        });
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
    
    const trackFinishTime = useMemo(() => {
        if (!isPlaying || !isFinite(duration)) {
            return null;
        }
        const remainingSeconds = duration - currentTime;
        return new Date(Date.now() + remainingSeconds * 1000);
    }, [isPlaying, currentTime, duration]);

    const handleLicenseValid = (data: LicenseData) => {
        setLicense(data);
        // Opcional: Recarregar a página ou apenas remover o modal
        // Como o estado 'license' mudou, o componente vai re-renderizar e remover o modal
    };

    // --- AUTO UPDATE HANDLERS ---
    const handleDownloadUpdate = () => {
        if (window.electron?.downloadUpdate) {
            window.electron.downloadUpdate();
            setUpdateMessage({ type: 'progress' }); // Switch to progress view immediately
        }
    };

    const handleInstallUpdate = () => {
        if (window.electron?.quitAndInstall) {
            window.electron.quitAndInstall();
        }
    };

    return (
        <div ref={appContainerRef} className={`app-container ${isTickerEnabled ? 'ticker-active' : ''}`}>
            {/* BLOQUEIO DE LICENÇA */}
            {isLicenseChecked && !license && (
                <LicenseModal onLicenseValid={handleLicenseValid} />
            )}
        
            <audio ref={audioRefA} onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleMetadata} onDurationChange={handleMetadata} onError={handlePlayerError} crossOrigin="anonymous"></audio>
            <audio ref={audioRefB} onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleMetadata} onDurationChange={handleMetadata} onError={handlePlayerError} crossOrigin="anonymous"></audio>
            <audio ref={cueAudioRef} onEnded={() => setCuedTrackPath(null)} crossOrigin="anonymous"></audio>
            <audio ref={vozBrasilAudioRef} crossOrigin="anonymous"></audio>
            {cartPads.map((pad, index) => (
                <audio 
                    key={pad.num} 
                    ref={el => { if (el) cartAudioRefs.current[index] = el; }}
                    src={toFileURL(pad.path || '') || ''}
                    crossOrigin="anonymous"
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
                onOpenTagsManager={() => setIsTagsManagerOpen(true)}
                onOpenAddNote={() => setIsAddNoteModalOpen(true)} 
                onOpenAbout={() => {
                    console.log("App: onOpenAbout chamado, definindo isAboutModalOpen = true");
                    setIsAboutModalOpen(true);
                }}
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
                    isLibraryConnected={categorizedPaths.size > 0}
                    onContextMenu={handleContextMenu}
                    libraryLoadError={libraryLoadError}
                    onClearLibraryHandles={handleClearLibraryHandles}
                    fileTagsMap={fileTagsMap}
                    onRequestPermission={(node) => {
                         const category = findCategoryForPath(node.path);
                         if (category) promptForPath(category);
                    }}
                />
                
                <div className="center-panel">
                    <PlayerTimers
                        trackCurrentTime={currentTime}
                        trackDuration={duration}
                        isPlaying={isPlaying}
                        trackFinishTime={trackFinishTime}
                    />
                    <div className="panel master-vu-panel">
                        <h3>SAÍDA MASTER (PGM)</h3>
                        <VUMeter 
                            leftAnalyser={leftAnalyserNodeRef.current} 
                            rightAnalyser={rightAnalyserNodeRef.current} 
                            isActive={isBroadcasting || isPlaying || isAnyCartPadPlaying} 
                        />
                    </div>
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
                         analyserNode={micAnalyserNodeRef.current}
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
                manualLocation={manualLocation}
                onManualLocationUpdate={setManualLocation}
                geminiApiKey={geminiApiKey}
                onGeminiApiKeyUpdate={setGeminiApiKey}
                exchangeRateApiKey={exchangeRateApiKey}
                onExchangeRateApiKeyUpdate={setExchangeRateApiKey}
                rssFeedUrl={rssFeedUrl}
                onRssFeedUrlUpdate={setRssFeedUrl}
                setConfirmation={setConfirmation}
                inputDevices={inputDevices}
                outputDevices={outputDevices}
                selectedInput={selectedInput}
                onInputSelect={setSelectedInput}
                selectedOutput={selectedOutput}
                onOutputSelect={setSelectedOutput}
                selectedCueOutput={selectedCueOutput}
                onCueOutputSelect={setSelectedCueOutput}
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
                categorizedPaths={categorizedPaths}
                onAddFolder={(cat) => promptForPath(cat)}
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

            <RecordingModal
                isOpen={isRecordingModalOpen}
                onClose={() => setIsRecordingModalOpen(false)}
                audioStream={recordingDestinationNodeRef.current?.stream || null}
            />

            {/* MODAL: Gerenciador de Tags Musicais */}
            <TagsManagerModal 
                isOpen={isTagsManagerOpen}
                onClose={() => setIsTagsManagerOpen(false)}
            />

            {/* NOVO: Modal de Adicionar Nota / Pause */}
            <AddNoteModal
                isOpen={isAddNoteModalOpen}
                onClose={() => setIsAddNoteModalOpen(false)}
                onConfirm={handleInsertNote}
            />

            {/* MODAL: Editor de Tags de Arquivo (Individual) */}
            {isFileTagEditorOpen && tagEditorTarget && (
                <FileTagEditorModal
                    isOpen={isFileTagEditorOpen}
                    onClose={() => setIsFileTagEditorOpen(false)}
                    filePath={tagEditorTarget.path}
                    fileName={tagEditorTarget.name}
                    onTagsUpdated={handleTagsUpdated}
                />
            )}

            {/* MODAL: Editor de Tags em Massa (Pasta) */}
            {isBulkTagEditorOpen && bulkTagTargets.length > 0 && (
                <BulkTagEditorModal
                    isOpen={isBulkTagEditorOpen}
                    onClose={() => {
                        setIsBulkTagEditorOpen(false);
                        setBulkTagTargets([]);
                    }}
                    targetFilesCount={bulkTagTargets.length}
                    targetPaths={bulkTagTargets}
                    onTagsUpdated={() => handleTagsUpdated()} // Chama sem argumento para reload total
                />
            )}

            {/* NOVO MODAL: Sobre (About) */}
            <AboutModal
                isOpen={isAboutModalOpen}
                onClose={() => setIsAboutModalOpen(false)}
            />

            {/* NOVO MODAL: Auto Update */}
            {updateMessage && (
                <UpdateModal
                    isOpen={isUpdateModalOpen}
                    message={updateMessage}
                    progress={updateProgress}
                    onClose={() => setIsUpdateModalOpen(false)}
                    onDownload={handleDownloadUpdate}
                    onInstall={handleInstallUpdate}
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

export default App;
