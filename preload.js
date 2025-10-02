// preload.js - Versão Corrigida com Debug
const { contextBridge, ipcRenderer } = require('electron');

console.log('[Preload] Arquivo preload.js carregado com sucesso');

contextBridge.exposeInMainWorld('electron', {
    // Renderer -> Main
    startStreaming: (config) => ipcRenderer.send('start-streaming', config),
    stopStreaming: () => ipcRenderer.send('stop-streaming'),
    sendStreamData: (data) => ipcRenderer.send('stream-data', data),
    updateMetadata: (songTitle) => ipcRenderer.send('update-metadata', songTitle),

    // --- NOVOS MÉTODOS PARA ACESSO A ARQUIVOS ---
    selectFolder: () => ipcRenderer.invoke('select-folder'),
    readLibraryPaths: (paths) => ipcRenderer.invoke('read-library-paths', paths),
    
    // Main -> Renderer
    onStreamingStatus: (callback) => {
        const subscription = (event, ...args) => callback(...args);
        ipcRenderer.on('streaming-status', subscription);
        return () => {
            ipcRenderer.removeListener('streaming-status', subscription);
        };
    },
    
    // Cleanup
    removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
});

console.log('[Preload] window.electron exposto com sucesso');
