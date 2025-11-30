
// preload.js - Versão Corrigida com Debug e AutoUpdate
const { contextBridge, ipcRenderer } = require('electron');

console.log('[Preload] Arquivo preload.js carregado com sucesso');

contextBridge.exposeInMainWorld('electron', {
    // Renderer -> Main
    startStreaming: (config) => ipcRenderer.send('start-streaming', config),
    stopStreaming: () => ipcRenderer.send('stop-streaming'),
    sendStreamData: (data) => ipcRenderer.send('stream-data', data),
    updateMetadata: (songTitle) => ipcRenderer.send('update-metadata', songTitle),
    resolveStreamUrl: (url) => ipcRenderer.invoke('resolve-stream-url', url),
    // FIX: Expose reloadApp to allow renderer to trigger a reload.
    reloadApp: () => ipcRenderer.invoke('reload-app'),
    // NOVO: Renderer avisa ao Main que a limpeza terminou e pode fechar
    playlistClearedForExit: () => ipcRenderer.send('playlist-cleared-for-exit'),

    // --- NOVOS MÉTODOS PARA ACESSO A ARQUIVOS ---
    selectFolder: () => ipcRenderer.invoke('select-folder'),
    readLibraryPaths: (data) => ipcRenderer.invoke('read-library-paths', data),
    savePlaylistFile: (data) => ipcRenderer.invoke('save-playlist-file', data),
    saveRecording: (data) => ipcRenderer.invoke('save-recording', data),
    
    // --- NOVO: PROXY DE ÁUDIO ---
    getAudioProxyPort: () => ipcRenderer.invoke('get-audio-proxy-port'),

    // --- NOVO: ABRIR DOCUMENTAÇÃO ---
    openDocumentation: () => ipcRenderer.invoke('open-documentation'),

    // --- NOVO: AUTO UPDATE ---
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    downloadUpdate: () => ipcRenderer.invoke('download-update'),
    quitAndInstall: () => ipcRenderer.invoke('quit-and-install'),
    onUpdateMessage: (callback) => {
        const subscription = (event, data) => callback(data);
        ipcRenderer.on('update-message', subscription);
        return () => {
            ipcRenderer.removeListener('update-message', subscription);
        };
    },

    // Main -> Renderer
    onStreamingStatus: (callback) => {
        const subscription = (event, ...args) => callback(...args);
        ipcRenderer.on('streaming-status', subscription);
        return () => {
            ipcRenderer.removeListener('streaming-status', subscription);
        };
    },
    
    // NOVO: Listener para o comando de limpar playlist ao sair
    onClearPlaylistOnExit: (callback) => {
        const subscription = () => callback();
        ipcRenderer.on('clear-playlist-on-exit', subscription);
        return () => {
            ipcRenderer.removeListener('clear-playlist-on-exit', subscription);
        };
    },

    // Cleanup
    removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
});

console.log('[Preload] window.electron exposto com sucesso');