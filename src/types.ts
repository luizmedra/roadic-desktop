// src/types.ts

// --- BASE TYPES ---
export interface FileNode {
    name: string;
    type: 'file' | 'folder';
    path: string;
    children?: FileNode[];
    isOffline?: boolean;
    // FIX: Add optional file property to FileNode to support hydrated nodes with File objects.
    file?: File;
}

// --- NOVA ESTRUTURA PARA A BIBLIOTECA DE MÚSICAS ---
export type MusicSubcategories = { [subcategory: string]: FileNode[] };

export type LibraryTree = {
    [key: string]: FileNode[] | MusicSubcategories; // Permite que uma categoria seja uma lista ou um objeto de subcategorias
};

export interface AudioMetadata {
    artist: string | null;
    album: string | null;
    title: string;
}

// --- LOGGING ---
export interface PlaybackLogEntry {
    id: string; // timestamp + random string
    timestamp: number; // Date.now()
    type: 'music' | 'vignette' | 'commercial' | 'cartwall' | 'stream' | 'other';
    source: 'Playlist' | 'Cartwall';
    name: string;
    artist: string | null;
    path: string;
    duration: number;
    category?: string; // Adicionado para melhor filtragem de relatórios
    genre?: string; // Subcategoria para músicas (ex: Rock, Pop)
}

// --- NOVO: LOG PARA IA ---
export interface AILogEntry {
    id: string; // timestamp + random
    timestamp: number;
    songName: string; // Nome da música alvo, se houver
    prompt: string;
    generatedText: string;
}


// ... (o resto do seu arquivo types.ts continua exatamente igual abaixo)
// --- APP UI TYPES ---
export type LayoutMode = 'default' | 'playlist-focus' | 'live-focus' | 'minimal-playlist' | 'minimal-library';

// --- PLAYLIST TYPES ---
export interface PlaylistItem {
    id: string;
    name: string;
    duration: number;
    formattedDuration: string;
    file?: File; // MANTIDO para compatibilidade com drag-and-drop e object URLs, mas não será mais armazenado no DB.
    path: string;
    type: 'music' | 'vignette' | 'event_placeholder' | 'commercial' | 'bloco_comercial_placeholder';
    isResolving?: boolean;
    event?: SchedulerEvent;
    runTime?: Date;
    transient?: boolean;
    isOffline?: boolean;
    artist?: string | null;
    album?: string | null;
    isDuplicate?: boolean; // Added to mark duplicates without using playedTracks
    // For Teaser Snippets
    isSnippet?: boolean;
    snippetStartTime?: number;
    snippetPlayDuration?: number;
    snippetCrossfadeDuration?: number;
    // For Live Streams
    isStream?: boolean;
    sourceFolderPath?: string;
    // For AI generated voice tracks (REMOVED)
    script?: string;
    // For Commercial Contracts
    contractId?: string;
}

// --- CARTWALL TYPES ---
export interface CartPadType {
    num: number;
    key: string;
    name: string;
    file: File | null;
    path: string | null;
    isPlaying: boolean;
    totalDuration: number;
    currentTime: number;
    color: string;
    isOffline?: boolean;
}

// --- SCHEDULER TYPES ---
export type EventAction = 'hora_certa' | 'musica_aleatoria' | 'tocar_audio_selecionado' | 'temperatura' | 'carregar_playlist' | 'voz_brasil' | 'bloco_comercial' | 'tocar_teaser_salvo' | 'bloco_comercial_inteligente';
export type EventBehavior = 'interrupt' | 'wait';

export interface BaseSchedulerEvent {
    id: string;
    name:string;
    time: string; // HH:MM
    days: number[];
    action: EventAction;
    behavior: EventBehavior;
    enabled: boolean;
    repeatInterval?: number; // In minutes
    repeatUntil?: string; // HH:MM
    strictTime?: boolean; // Should the event only run within the time window?
}

export interface MusicaAleatoriaEvent extends BaseSchedulerEvent {
    action: 'musica_aleatoria';
    folderPath: string;
}

export interface TocarAudioSelecionadoEvent extends BaseSchedulerEvent {
    action: 'tocar_audio_selecionado';
    filePath: string;
}

export interface CarregarPlaylistEvent extends BaseSchedulerEvent {
    action: 'carregar_playlist';
    playlistName: string; // The name of the file
    playlistContent: string; // The actual JSON content of the playlist file
    loadBehavior: 'clear' | 'append';
}

export interface BlocoComercialEvent extends BaseSchedulerEvent {
    action: 'bloco_comercial';
    playlistName: string;
    playlistContent: string;
}

export interface TocarTeaserSalvoEvent extends BaseSchedulerEvent {
    action: 'tocar_teaser_salvo';
    teaserName: string;
    teaserContent: string; // JSON string of TeaserConfig
}

// NOVO: Evento para Bloco Comercial Inteligente
export interface BlocoComercialInteligenteEvent extends BaseSchedulerEvent {
    action: 'bloco_comercial_inteligente';
    spotCount: number; // Quantos spots inserir
}

export interface OtherEvents extends BaseSchedulerEvent {
    action: 'hora_certa' | 'temperatura' | 'voz_brasil';
}

export type SchedulerEvent = MusicaAleatoriaEvent | TocarAudioSelecionadoEvent | CarregarPlaylistEvent | BlocoComercialEvent | TocarTeaserSalvoEvent | BlocoComercialInteligenteEvent | OtherEvents;

// --- NOVO: TIPOS PARA PROGRAMAÇÃO DA RÁDIO ---
export interface RadioProgram {
    id: string;
    name: string;
    days: number[];
    startTime: string; // HH:MM
    endTime: string;   // HH:MM
    announcer: string;
}

// --- NOVO: TIPOS PARA CONTRATOS COMERCIAIS ---
export interface CommercialContract {
    id: string;
    clientName: string;
    spotPath: string;
    spotName: string;
    totalInsertions: number;
    currentInsertions: number;
    startDate: string; // YYYY-MM-DD
    endDate: string;   // YYYY-MM-DD
    startTime: string; // HH:MM
    endTime: string;   // HH:MM
    days: number[];
    enabled: boolean;
}


// --- ENCODER TYPES ---
export type ServerType = 'shoutcast1' | 'shoutcast2' | 'icecast2';
export type EncoderCodec = 'mp3'; // For now
export type EncoderChannels = 'stereo' | 'mono';

export interface Encoder {
    id: string;
    name: string;
    enabled: boolean;
    status: 'inactive' | 'connecting' | 'active' | 'error';
    statusMessage: string;
    
    // Connection
    serverType: ServerType;
    address: string;
    port: number;
    mountOrSid: string;
    password?: string;
    
    // Format
    codec: EncoderCodec;
    bitrate: number; // in kbps
    sampleRate: number; // in Hz
    channels: EncoderChannels;
    
    // Station Info
    stationName?: string;
    stationDescription?: string;
    stationGenre?: string;
    stationUrl?: string;
}

// --- FADE SETTINGS ---
export interface FadeSettings {
    enabled: boolean;
    overlap: number; // seconds
    fadeOut: number; // seconds
    minDuration: number; // seconds
    
    // TRANSIÇÕES INTELIGENTES
    smartTransitions?: boolean;
    analysisDuration?: number;
    pauseDuration?: number;
    silenceThreshold?: number;
    
    smartTransitionBySilence?: boolean; // Ativar detecção de silêncio
    jingleSilenceThreshold?: number; // dB threshold para silêncio (-40 padrão)
    maxSilenceDuration?: number; // segundos de silêncio antes do fade (2.0 padrão)
    emergencyFadeOut?: number; // duração do fade de emergência (1.5 padrão)
    jingleAnalysisWindow?: number; // janela de análise em segundos (10 padrão)
}

// --- DSP TYPES ---
export interface EQSettings {
    enabled: boolean;
    bands: { [frequency: string]: number }; // frequency in Hz (as string key) -> gain in dB
    preset: string;
}

export interface CompressorSettings {
    enabled: boolean;
    threshold: number; // dB
    ratio: number;
    attack: number; // seconds
    release: number; // seconds
    knee: number; // dB
}

export interface DSPSettings {
    eq: EQSettings;
    compressor: CompressorSettings;
}


// --- TEASER CONFIG ---
export interface TeaserConfig {
    openingVignettePath: string | null;
    closingVignettePath: string | null;
    lookAheadCount: number;
    snippetCount: number;
    snippetDuration: number;
    minTrackDuration: number;
    maxTrackDuration: number;
    crossfadeDuration: number;
}

// --- CONFIRMATION MODAL ---
export interface ConfirmationState {
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel?: () => void;
    isAlert?: boolean;
    confirmText?: string;
    cancelText?: string;
    confirmButtonClass?: string;
}

// --- CONTEXT MENU ---
export interface ContextMenuState {
    x: number;
    y: number;
    actions: { id: string, label: string, icon: string, type?: 'destructive' }[];
    target: any;
}

// --- TICKER ---
export interface TickerModule {
    id: 'onAir' | 'upNext' | 'weather' | 'rss' | 'currencies';
    label: string;
    enabled: boolean;
}

export interface TickerItem {
    label: string;
    value: string;
}

// --- REPETITION RULES ---
export interface RepetitionRules {
    enabled: boolean;
    repeatArtistEnabled: boolean;
    repeatArtistMinutes: number;
    repeatTrackEnabled: boolean;
    repeatTrackMinutes: number;
    repeatAlbumEnabled: boolean;
    repeatAlbumMinutes: number;
    compareAlbumsSameArtistOnly: boolean;
}

// --- AI COPILOT MODAL ---
export interface CoPilotModalConfig {
    mode: 'ANNOUNCEMENT' | 'CONTENT_ASSISTANT';
    prompt: string;
    targetItemName?: string;
    insertIndex: number;
}

// --- REPORTING ---
export type ReportType = 'topArtists' | 'topTracks' | 'fullLog' | 'topCommercials' | 'proofOfPerformance' | 'genreArtistRotation' | 'ecad';