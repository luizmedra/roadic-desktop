// FIX: Import HTMLAttributes to make it available for module augmentation.
import type { HTMLAttributes } from 'react';
import { FileNode } from './types'; // Import FileNode for IPC typing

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

    // Interface para o objeto Electron exposto pelo preload.js
    interface ElectronApi {
      startStreaming: (config: any) => void;
      stopStreaming: () => void;
      sendStreamData: (data: Uint8Array) => void;
      onStreamingStatus: (callback: (status: { status: string, message: string }) => void) => () => void;
      removeAllListeners: (channel: string) => void;
      updateMetadata: (songTitle: string) => void;
      // --- NOVOS MÉTODOS PARA ARQUIVOS NATIVOS ---
      selectFolder: () => Promise<string | null>;
      readLibraryPaths: (paths: { [category: string]: string[] }) => Promise<{ [category: string]: FileNode[] }>;
    }

    interface Window {
        showSaveFilePicker(options?: FilePickerOptions): Promise<FileSystemFileHandle>;
        showDirectoryPicker(options?: object): Promise<FileSystemDirectoryHandle>;
        electron: ElectronApi; // Adiciona a API do Electron à window
    }
}

// This export statement makes the file a module.
export {};
