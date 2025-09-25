// preload.js - Versão Corrigida com Debug
const { contextBridge, ipcRenderer } = require('electron');

console.log('[Preload] Arquivo preload.js carregado com sucesso');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electron', {
    // Renderer -> Main
    startStreaming: (config) => {
        console.log('[Preload] startStreaming chamado com:', config);
        return ipcRenderer.send('start-streaming', config);
    },
    stopStreaming: () => {
        console.log('[Preload] stopStreaming chamado');
        return ipcRenderer.send('stop-streaming');
    },
    sendStreamData: (data) => {
        // Não fazer log aqui pois seria muito spam
        return ipcRenderer.send('stream-data', data);
    },

    // Main -> Renderer
    onStreamingStatus: (callback) => {
        console.log('[Preload] onStreamingStatus listener registrado');
        return ipcRenderer.on('streaming-status', (event, ...args) => {
            console.log('[Preload] Status recebido:', args);
            callback(...args);
        });
    },
    
    // Cleanup
    removeAllListeners: (channel) => {
        console.log('[Preload] Removendo listeners para:', channel);
        return ipcRenderer.removeAllListeners(channel);
    },

    // Métodos de debug/info
    getAppInfo: () => {
        return {
            isElectron: true,
            version: process.versions.electron,
            node: process.versions.node,
            platform: process.platform
        };
    }
});

console.log('[Preload] window.electron exposto com sucesso');
console.log('[Preload] Métodos disponíveis:', Object.keys(window.electron || {}));

// Verificação adicional após exposição
setTimeout(() => {
    if (typeof window !== 'undefined' && window.electron) {
        console.log('[Preload] ✅ Confirmado: window.electron está disponível');
        console.log('[Preload] Métodos:', Object.keys(window.electron));
    } else {
        console.error('[Preload] ❌ Erro: window.electron não está disponível');
    }
}, 100);