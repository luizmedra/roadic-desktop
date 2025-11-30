
// src/utils.ts
import { FileNode, LibraryTree, AudioMetadata, PlaylistItem, RepetitionRules, MusicSubcategories } from './types';

/* ================================
 * CONSTANTES
 * ================================ */
export const AUDIO_EXTENSIONS = [
  'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'aif', 'aiff'
];

export const CARTWALL_KEYS = [
  '1','2','3','4',
  'Q','W','E','R',
  'A','S','D','F',
  'Z','X','C','V'
];

export const CARTWALL_COLORS = [
  '#314d6f', '#5e3c58', '#6b5033', '#32584a',
  '#5c3f6f', '#316f6d', '#6f5a31', '#6f3143',
  '#4a316f', '#316f40', '#6f6c31', '#6f315f',
  '#31546f', '#6f3144', '#316f5e', '#6f5031'
];

// FIX: Updated URLs for Voz do Brasil with reliable sources compatible with Native Proxy
export const VOZ_DO_BRASIL_STREAM_URLS = [
    'https://radionacionalfm-stream.ebc.com.br/ebc/radionacionalfm/playlist.m3u8',
    'https://radionacionalbrasilia-stream.ebc.com.br/index.m3u8',
    'https://redenacionalderadio-stream.ebc.com.br/ebc/redenacionalderadio/playlist.m3u8'
];
export const VOZ_DO_BRASIL_DURATION_SECONDS = 3600;

export const DEFAULT_FADE_IN = 1.5;
export const DEFAULT_FADE_OUT = 2.5;

export const FOLDER_CATEGORIES = [
  'Músicas', 'Vinhetas Gerais', 'Vinhetas de Passagem', 'Vinhetas Curtas',
  'Jingles', 'Hora Certa', 'Temperatura', 'Spots Comerciais',
  'Áudios de Terceiros', 'Outros'
];

export const VIGNETTE_CATEGORIES = [
  'Vinhetas Gerais', 'Vinhetas de Passagem', 'Vinhetas Curtas', 'Jingles'
];

/* ================================
 * HELPERS BÁSICOS
 * ================================ */
export const normPath = (p: string | undefined | null): string =>
  (p ?? '').replace(/\\/g, '/').toLowerCase().trim();

export const buildPath = (parent: string, child: string) =>
  `${parent.replace(/\/+$/,'')}/${child.replace(/^\/+/, '')}`;

export const getTitleFromFileName = (name: string): string => {
    const nameWithoutExt = name.replace(/\.[^/.]+$/, ''); // remove extension
    // This regex specifically looks for " - " which is a common artist/title separator.
    const parts = nameWithoutExt.split(/\s+-\s+/);
    
    // If we found a separator, we assume "Artist - Title" format.
    // We clean up each part individually to handle other stray characters.
    if (parts.length > 1) {
        return parts.map(part => 
            part.replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim()
        ).join(' - ');
    }
    
    // If no separator, just clean up the whole filename.
    return nameWithoutExt.replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
};

export const formatDuration = (seconds: number): string => {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  if (!isFinite(seconds)) return 'STREAM';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
};

export const getAudioDuration = (file: File): Promise<number> =>
  new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const audio = new Audio();
      const cleanup = () => { URL.revokeObjectURL(url); audio.src = ''; };
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => { resolve(isFinite(audio.duration) ? audio.duration : 0); cleanup(); };
      audio.onerror = () => { resolve(0); cleanup(); };
      audio.src = url;
    } catch {
      resolve(0);
    }
  });

export const getAudioDurationFromPath = (path: string): Promise<number> =>
  new Promise((resolve) => {
    if (!path) {
        resolve(0);
        return;
    }
    try {
      const url = `file://${path}`; // Electron specific protocol
      const audio = new Audio();
      const cleanup = () => { audio.src = ''; };
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => { resolve(isFinite(audio.duration) ? audio.duration : 0); cleanup(); };
      audio.onerror = (e) => { 
        console.warn(`Error loading audio metadata for path: ${path}`, e);
        resolve(0); 
        cleanup(); 
      };
      audio.src = url;
    } catch {
      resolve(0);
    }
  });


export const flattenFolder = (node: FileNode): FileNode[] => {
  if (node.type === 'file') return [node];
  let files: FileNode[] = [];
  if (node.children) for (const c of node.children) files = files.concat(flattenFolder(c));
  return files;
};

// NOVO: Adicionado helper para obter data local em formato YYYY-MM-DD
export const getLocalDateString = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/* ================================
 * CUE POINTS DETECTOR (AUTO-TRIM)
 * ================================ */
export const detectCuePoints = async (
    path: string, 
    audioContext: AudioContext,
    thresholdDb: number = -40 // Standard threshold for silence
): Promise<{ cueIn: number; cueOut: number; duration: number }> => {
    try {
        // 1. Load the file
        let url = path;
        // If path is a file path (not http/https), prepend file:// protocol if missing and we are in Electron
        if (!path.startsWith('http') && !path.startsWith('file://')) {
             // Basic check for potential absolute path
             url = `file://${path}`; 
        }
        
        // Use proxy if available in global scope to avoid CORS/File protocol issues in some envs,
        // but generally fetch('file://') works in Electron renderer if webSecurity is false.
        // We assume direct fetch works or we fallback.
        
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        
        // 2. Decode Audio
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        
        // 3. Analyze PCM Data
        const channelData = audioBuffer.getChannelData(0); // Use first channel (mono/left) for analysis
        const length = channelData.length;
        const sampleRate = audioBuffer.sampleRate;
        
        // Convert threshold dB to amplitude (0.0 to 1.0)
        // -40dB is approx 0.01
        const threshold = Math.pow(10, thresholdDb / 20);
        
        // Find Cue In
        let cueInSample = 0;
        for (let i = 0; i < length; i++) {
            if (Math.abs(channelData[i]) > threshold) {
                cueInSample = i;
                break;
            }
        }
        
        // Find Cue Out (scan backwards)
        let cueOutSample = length;
        for (let i = length - 1; i >= 0; i--) {
            if (Math.abs(channelData[i]) > threshold) {
                cueOutSample = i;
                break;
            }
        }
        
        // Safety padding (e.g., 0.05s)
        // Cue In: Go back slightly to not cut the attack
        // Cue Out: Is already the last audible sample.
        
        const cueIn = Math.max(0, (cueInSample / sampleRate) - 0.05); 
        const cueOut = Math.min(audioBuffer.duration, (cueOutSample / sampleRate) + 0.05);
        
        return { cueIn, cueOut, duration: audioBuffer.duration };
        
    } catch (error) {
        console.error("Error detecting cue points:", error);
        return { cueIn: 0, cueOut: 0, duration: 0 };
    }
};


/* ================================
 * BUSCA NA ÁRVORE (CORREÇÃO DEFINITIVA)
 * ================================ */

// Função auxiliar recursiva para buscar em uma lista de nós.
const findNodeRecursive = (nodes: FileNode[], targetPath: string): FileNode | null => {
    for (const node of nodes) {
        // Compara o caminho normalizado do nó atual com o caminho alvo.
        if (normPath(node.path) === targetPath) {
            return node;
        }
        // Se for uma pasta, busca recursivamente nos filhos.
        if (node.type === 'folder' && node.children) {
            const found = findNodeRecursive(node.children, targetPath);
            if (found) {
                return found;
            }
        }
    }
    return null;
};

// Função principal exportada. Substitui completamente a lógica anterior.
export const findNodeByPath = (path: string, libraryTree: LibraryTree): FileNode | null => {
    const normalizedTargetPath = normPath(path);
    if (!normalizedTargetPath) return null;

    // Itera sobre cada categoria principal na biblioteca.
    for (const categoryKey in libraryTree) {
        const categoryContent = libraryTree[categoryKey];
        
        if (Array.isArray(categoryContent)) {
            // Se a categoria for uma lista simples de pastas raiz.
            const found = findNodeRecursive(categoryContent, normalizedTargetPath);
            if (found) return found;
        } else if (categoryContent) {
            // Se a categoria tiver subcategorias (como 'Músicas').
            for (const subcategoryKey in categoryContent) {
                const nodes = (categoryContent as MusicSubcategories)[subcategoryKey];
                const found = findNodeRecursive(nodes, normalizedTargetPath);
                if (found) return found;
            }
        }
    }

    // Se não encontrou em nenhuma categoria, retorna nulo.
    return null;
};

// FIX: Add alias export to solve case-sensitivity import error.
export { findNodeByPath as FindNodeByPath };


// Helpers “flexíveis” para o agendador
export const basename = (p: string) => {
  const clean = (p ?? '').replace(/\\/g, '/');
  const name = clean.split('/').pop() || '';
  return { withExt: name.toLowerCase(), noExt: name.toLowerCase().replace(/\.[^.]+$/, '') };
};

export const stripRootFolder = (p: string) => {
  const clean = (p ?? '').replace(/\\/g, '/');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join('/') : clean;
};

export const findNodeByFilename = (
  filenameOrBase: string,
  libraryTree: LibraryTree,
  categoryHint?: string
): FileNode | null => {
  const needle = basename(filenameOrBase);
  const cats = Object.keys(libraryTree).filter(k =>
    categoryHint ? normPath(k).includes(normPath(categoryHint)) : true
  );

  for (const cat of cats) {
    const categoryContent = libraryTree[cat];
    if (!categoryContent) continue;
    
    const rootNodes = Array.isArray(categoryContent)
        ? categoryContent
        : Object.values(categoryContent).flat();

    for (const root of rootNodes) {
      const stack: FileNode[] = [root];
      while (stack.length) {
        const n = stack.pop()!;
        if (n.type === 'file') {
          const base = basename(n.name);
          if (base.withExt === needle.withExt || base.noExt === needle.noExt) return n;
        } else if (n.children) {
          stack.push(...n.children);
        }
      }
    }
  }
  return null;
};

/** Tenta por path exato, depois sem raiz, depois por nome (com pista de categoria). */
export const findNodeByPathOrLoose = (
  path: string,
  name: string | undefined,
  libraryTree: LibraryTree
): FileNode | null => {
  let node = findNodeByPath(path, libraryTree);
  if (!node) node = findNodeByPath(stripRootFolder(path), libraryTree);
  if (!node && name) {
    const hint = (path || '').split('/').filter(Boolean)[0]; // 1ª pasta como dica
    node = findNodeByFilename(name, libraryTree, hint);
  }
  return node;
};

/* ================================
 * METADATA BÁSICA
 * ================================ */
export const readBasicAudioMetadata = async (_file: File): Promise<AudioMetadata> => {
  return { title: '', album: '', artist: null } as unknown as AudioMetadata;
};

// --- NOVO: Função de Normalização para Comparação de Strings ---
// Remove acentos, caracteres especiais e espaços, retornando apenas letras e números minúsculos.
// Ex: "Zé Neto & Cristiano" -> "zenetocristiano"
// Ex: "Ze Neto e Cristiano" -> "zenetocristiano"
export const normalizeText = (text: string | null | undefined): string => {
    if (!text) return '';
    return text
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Remove acentos
        .replace(/[^a-z0-9]/g, ""); // Remove tudo que não for letra ou número
};

export const getArtistsFromString = (artistString: string | null | undefined): string[] => {
  if (!artistString) return [];
  const cleaned = (artistString ?? '')
    .replace(/\s+feat\.?\s+/gi, ', ')
    .replace(/\s+ft\.?\s+/gi,   ', ')
    .replace(/\s+&\s+/g,       ', ') // Amperstand com espaços
    .replace(/&/g,       ', ') // Amperstand colado
    .replace(/\s+\be\b\s+/gi,       ', ') // " e " como conector (cuidado com nomes que terminam em e)
    .replace(/\s+com\s+/gi,     ', ')
    .replace(/\s+vs\.?\s+/gi,   ', ');
  return cleaned.split(',').map(s => s.trim()).filter(Boolean);
};

export const extractMetadataFromPath = (relativePath: string, fileName: string): {
    artist: string | null;
    album: string | null;
    title: string;
    detectedType: 'music' | 'commercial' | 'vignette' | null;
} => {
    const cleanFileNameNoExt = fileName.replace(/\.[^/.]+$/, '').trim();
    const pathParts = (relativePath || '').split('/').filter(Boolean);

    let artist: string | null = null;
    let album: string | null = null;
    let title: string = cleanFileNameNoExt;
    let detectedType: 'music' | 'commercial' | 'vignette' | null = null;

    // 1. Check for explicit type tags in the filename first
    const commercialPatterns = /^(SPOT|COMERCIAL|PATROCINIO|APOIO)/i;
    const vignettePatterns = /^(VINHETA|JINGLE|TEASER|CHAMADA|TRILHA|PASSAGEM|ABERTURA|ENCERRAMENTO)/i;
    const eventPatterns = /^(EVENTO|HORA CERTA|TEMPERATURA)/i;

    const patternMatchName = cleanFileNameNoExt.replace(/[\[\]\(\)\{\}]/g, '').trim();

    if (commercialPatterns.test(patternMatchName)) {
        detectedType = 'commercial';
        title = patternMatchName.replace(commercialPatterns, '').replace(/^#\s*/, '').replace(/\s*-\s*/, ' ').trim();
        artist = null;
    } else if (vignettePatterns.test(patternMatchName)) {
        detectedType = 'vignette';
        title = patternMatchName.replace(vignettePatterns, '').trim();
        artist = null;
    } else if (eventPatterns.test(patternMatchName)) {
        detectedType = 'vignette'; // Treat events as vignettes
        title = patternMatchName;
        artist = null;
    } else {
        // 2. If no tag, assume music and parse "Artist - Title"
        detectedType = 'music';
        let workingName = cleanFileNameNoExt
            .replace(/\[.*?\]/g, '')
            .replace(/\(.*?\)/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        
        const separatorMatch = workingName.match(/\s+-\s+/);

        if (separatorMatch && separatorMatch.index !== undefined) {
            const potentialArtist = workingName.substring(0, separatorMatch.index).trim();
            const potentialTitle = workingName.substring(separatorMatch.index + separatorMatch[0].length).trim();
            
            if (potentialArtist && !/^\d+$/.test(potentialArtist)) {
                artist = potentialArtist;
                title = potentialTitle;
            } else {
                title = workingName;
            }
        } else {
            title = workingName;
        }
    }

    // 3. Infer album from folder
    if (pathParts.length >= 2) {
        album = pathParts[pathParts.length - 2];
    }
    
    // 4. Final title for display
    const displayTitle = (artist && detectedType === 'music') ? `${artist} - ${title}` : title;

    return { artist, album, title: displayTitle, detectedType };
};


/* ================================
 * MERGE
 * ================================ */
export const mergeNodes = (
  existing: readonly FileNode[],
  adding: readonly FileNode[]
): { mergedNodes: FileNode[]; conflicts: string[] } => {
  const conflicts: string[] = [];
  const newNodes = [...existing];
  const existingNames = new Map(existing.map(n => [normPath(n.name), n]));

  adding.forEach(newNode => {
    const existingNode = existingNames.get(normPath(newNode.name));

    if (existingNode && existingNode.type === newNode.type) {
      if (existingNode.type === 'folder' && newNode.children) {
        const sub = mergeNodes(existingNode.children || [], newNode.children);
        existingNode.children = sub.mergedNodes;
        conflicts.push(...sub.conflicts);
      } else {
        conflicts.push(newNode.name);
      }
    } else if (!existingNode) {
      newNodes.push(newNode);
      existingNames.set(normPath(newNode.name), newNode);
    } else {
      conflicts.push(newNode.name + ' (conflict: file/folder name clash)');
    }
  });

  newNodes.sort((a, b) => {
    return a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' });
  });

  return { mergedNodes: newNodes as FileNode[], conflicts };
};

/* ================================
 * REPETITION RULES
 * ================================ */
export const checkRepetitionRules = (
    candidate: { artist?: string | null; album?: string | null; name: string; type: string },
    playlist: PlaylistItem[],
    rules: RepetitionRules
): { violation: 'artist' | 'track' | 'album' | null; detail: string } => {
    if (!rules.enabled || candidate.type !== 'music') {
        return { violation: null, detail: '' };
    }

    const history: { artist?: string | null; album?: string | null; title: string; duration: number, cumulativeDuration: number }[] = [];
    let cumulativeDuration = 0;
    for (const item of playlist) {
        if (item.type === 'music' && !item.isSnippet) { // Rules don't apply to snippets
            cumulativeDuration += item.duration;
            history.push({ 
                artist: item.artist, 
                album: item.album, 
                title: getTitleFromFileName(item.name), 
                duration: item.duration, 
                cumulativeDuration 
            });
        }
    }

    const candidateTitle = getTitleFromFileName(candidate.name).trim().toLowerCase();
    const candidateAlbum = candidate.album?.trim().toLowerCase();
    const candidateArtists = getArtistsFromString(candidate.artist);
    
    const currentPlaylistDuration = cumulativeDuration;

    for (let i = history.length - 1; i >= 0; i--) {
        const pastTrack = history[i];
        const timeSincePlayed = currentPlaylistDuration - (pastTrack.cumulativeDuration - pastTrack.duration); // Time from the start of the past track

        // Artist check
        if (rules.repeatArtistEnabled && candidateArtists.length > 0 && pastTrack.artist) {
            const pastArtists = getArtistsFromString(pastTrack.artist);
            
            // USE NORMALIZED COMPARISON HERE
            const pastArtistsNormalized = pastArtists.map(normalizeText);
            const commonArtist = candidateArtists.find(cArtist => pastArtistsNormalized.includes(normalizeText(cArtist)));
            
            if (commonArtist && timeSincePlayed < rules.repeatArtistMinutes * 60) {
                return { violation: 'artist', detail: commonArtist };
            }
        }
        
        // Track check
        if (rules.repeatTrackEnabled && candidateTitle === pastTrack.title.trim().toLowerCase()) {
            if (timeSincePlayed < rules.repeatTrackMinutes * 60) {
                return { violation: 'track', detail: candidate.name };
            }
        }

        // Album check
        if (rules.repeatAlbumEnabled && candidateAlbum && pastTrack.album?.trim().toLowerCase() === candidateAlbum) {
            const pastArtist = pastTrack.artist?.trim().toLowerCase();
            const candidateArtist = candidate.artist?.trim().toLowerCase();
            const albumsMatchDueToArtist = rules.compareAlbumsSameArtistOnly ? (candidateArtist && pastArtist === candidateArtist) : true;

            if (albumsMatchDueToArtist && (timeSincePlayed < rules.repeatAlbumMinutes * 60)) {
                return { violation: 'album', detail: candidate.album || '' };
            }
        }
    }

    return { violation: null, detail: '' };
};

/* ================================
 * OUTRAS CONVERSÕES E DB
 * ================================ */
export const stripFileObjects = (data: any): any => {
    if (!data) return data;
    const replacer = (key: string, value: any) => {
        if (key === 'file' && value instanceof File) {
            return undefined;
        }
        return value;
    };
    return JSON.parse(JSON.stringify(data, replacer));
};

export const libraryTreeToArray = (tree: LibraryTree): FileNode[] => {
  const arr: FileNode[] = [];
  for (const cat of Object.keys(tree)) {
    const nodes = tree[cat] || [];
    if (Array.isArray(nodes)) {
        arr.push(...nodes);
    } else {
        arr.push(...Object.values(nodes).flat());
    }
  }
  return arr;
};

// FIX: Add missing buildTreeFromHandle function to process directory handles in the browser.
export const buildTreeFromHandle = async (
  dirHandle: FileSystemDirectoryHandle,
  parentPath: string = ''
): Promise<{ rootNode: FileNode; filesMap: Map<string, File> }> => {
  const filesMap = new Map<string, File>();
  const currentPath = parentPath ? `${parentPath}/${dirHandle.name}` : dirHandle.name;

  const children: FileNode[] = [];
  for await (const entry of dirHandle.values()) {
    const entryPath = `${currentPath}/${entry.name}`;
    if (entry.kind === 'file') {
      // FIX: Cast entry to FileSystemFileHandle to access the getFile method, as TypeScript may not narrow it from the iterator.
      const file = await (entry as FileSystemFileHandle).getFile();
      if (AUDIO_EXTENSIONS.some(ext => entry.name.toLowerCase().endsWith(`.${ext}`))) {
        const fileNode: FileNode = {
          name: entry.name,
          type: 'file',
          path: entryPath,
        };
        children.push(fileNode);
        filesMap.set(normPath(entryPath), file);
      }
    } else if (entry.kind === 'directory') {
      // FIX: Cast entry to FileSystemDirectoryHandle for the recursive call, as TypeScript may not narrow it from the iterator.
      const { rootNode: childRoot, filesMap: childFilesMap } = await buildTreeFromHandle(entry as FileSystemDirectoryHandle, currentPath);
      children.push(childRoot);
      childFilesMap.forEach((file, path) => filesMap.set(path, file));
    }
  }

  children.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' }));

  const rootNode: FileNode = {
    name: dirHandle.name,
    type: 'folder',
    path: currentPath,
    children: children,
  };

  return { rootNode, filesMap };
};
