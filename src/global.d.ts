
// FIX: Import HTMLAttributes to make it available for module augmentation.
import type { HTMLAttributes } from 'react';
import { FileNode, MusicSubcategories } from './types'; // Import FileNode for IPC typing

// Augment React's HTMLAttributes to include non-standard directory attributes
declare module 'react' {
  interface InputHTMLAttributes<T> extends HTMLAttributes<T> {
    directory?: string;
    webkitdirectory?: string;
  }
}

declare global {
    // Add File System Access API types for window.showSaveFilePicker
    interface FilePickerOptions {
        types?: {
            description:string;
            accept: Record<string, string[]>;
        }[];
        suggestedName?: string;
    }

    interface FileSystemWritableFileStream extends WritableStream {
        write(data: Blob | string | BufferSource): Promise<void>;
        close(): Promise<void>;
    }

    // --- File System Access API ---
    interface FileSystemHandle {
      // FIX: Add readonly modifier to match DOM lib declarations.
      readonly kind: 'file' | 'directory';
      // FIX: Add readonly modifier to match DOM lib declarations.
      readonly name: string;
      isSameEntry(other: FileSystemHandle): Promise<boolean>;
      queryPermission(descriptor?: FileSystemPermissionDescriptor): Promise<PermissionState>;
      requestPermission(descriptor?: FileSystemPermissionDescriptor): Promise<PermissionState>;
    }

    interface FileSystemFileHandle extends FileSystemHandle {
      // FIX: Add readonly modifier to match DOM lib declarations.
      readonly kind: 'file';
      getFile(): Promise<File>;
      createWritable(options?: FileSystemCreateWritableOptions): Promise<FileSystemWritableFileStream>;
    }

    interface FileSystemDirectoryHandle extends FileSystemHandle {
      // FIX: Add readonly modifier to match DOM lib declarations.
      readonly kind: 'directory';
      [Symbol.asyncIterator](): AsyncIterableIterator<[string, FileSystemHandle]>;
      entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
      values(): AsyncIterableIterator<FileSystemHandle>;
      keys(): AsyncIterableIterator<string>;
      getDirectoryHandle(name: string, options?: FileSystemGetDirectoryHandleOptions): Promise<FileSystemDirectoryHandle>;
      getFileHandle(name: string, options?: FileSystemGetFileHandleOptions): Promise<FileSystemFileHandle>;
      removeEntry(name: string, options?: FileSystemRemoveOptions): Promise<void>;
      resolve(possibleDescendant: FileSystemHandle): Promise<string[] | null>;
    }

    interface FileSystemPermissionDescriptor {
      mode?: 'read' | 'readwrite';
    }

    interface FileSystemCreateWritableOptions {
        keepExistingData?: boolean;
    }

    interface FileSystemGetDirectoryHandleOptions {
        create?: boolean;
    }
    interface FileSystemGetFileHandleOptions {
        create?: boolean;
    }
    interface FileSystemRemoveOptions {
        recursive?: boolean;
    }
    
    interface UpdateMessage {
        type: 'checking' | 'available' | 'not-available' | 'error' | 'progress' | 'downloaded';
        text?: string;
        info?: any;
        progress?: {
            percent: number;
            bytesPerSecond: number;
            total: number;
            transferred: number;
        };
    }

    // Interface para o objeto Electron exposto pelo preload.js
    interface ElectronApi {
      startStreaming: (config: any) => void;
      stopStreaming: () => void;
      sendStreamData: (data: Uint8Array) => void;
      onStreamingStatus: (callback: (status: { status: string, message: string }) => void) => () => void;
      removeAllListeners: (channel: string) => void;
      updateMetadata: (songTitle: string) => void;
      resolveStreamUrl: (url: string) => Promise<{ success: boolean; url?: string; error?: string }>;
      // FIX: Add reloadApp to the API definition.
      reloadApp: () => Promise<void>;
      // --- NOVOS MÉTODOS PARA ARQUIVOS NATIVOS ---
      selectFolder: () => Promise<string | null>;
      readLibraryPaths: (data: { categorizedPaths: { [category: string]: string[] }, folderSubcategoryMap: Record<string, string> }) => Promise<{ [category: string]: FileNode[] | MusicSubcategories }>;
      savePlaylistFile: (data: { content: string; suggestedName: string; }) => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean; }>;
      // FIX: Changed data type from `Buffer` to `Uint8Array` because `Buffer` is a Node.js type not available in the renderer context. `Uint8Array` is the correct type for binary data sent via IPC, which `fs.writeFile` in the main process can handle.
      saveRecording: (data: { data: Uint8Array; suggestedName: string; }) => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean; }>;
      
      // NOVO: Porta do Proxy de Áudio
      getAudioProxyPort: () => Promise<number>;
      
      // NOVO: Abrir Documentação PDF
      openDocumentation: () => Promise<{ success: boolean; error?: string }>;

      // NOVO: Adiciona o listener para o comando de limpar playlist ao sair
      onClearPlaylistOnExit: (callback: () => void) => () => void;
      // NOVO: Renderer avisa que terminou a limpeza e pode fechar
      playlistClearedForExit: () => void;
      
      // NOVO: Auto Update
      checkForUpdates: () => void;
      downloadUpdate: () => void;
      quitAndInstall: () => void;
      onUpdateMessage: (callback: (msg: UpdateMessage) => void) => () => void;
    }

    interface Window {
        showSaveFilePicker(options?: FilePickerOptions): Promise<FileSystemFileHandle>;
        showDirectoryPicker(options?: object): Promise<FileSystemDirectoryHandle>;
        electron: ElectronApi; // Adiciona a API do Electron à window
    }
}

// This export statement makes the file a module.
export {};