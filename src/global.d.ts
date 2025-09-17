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

    interface Window {
        showSaveFilePicker(options?: FilePickerOptions): Promise<FileSystemFileHandle>;
        showDirectoryPicker(options?: object): Promise<FileSystemDirectoryHandle>;
        // Electron preload API
        electron: {
            selectDirectory: () => Promise<string | null>;
            listDirectoryContents: (path: string) => Promise<any>; // Replace 'any' with a proper type if you have one for your file node structure
        }
    }

    // FIX: Define lamejs as a global variable for TypeScript. This ensures it's available app-wide.
    var lamejs: any;
}

// This export statement makes the file a module.
export {};
