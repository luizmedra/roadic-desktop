// preload.js
const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electron', {
    // Renderer -> Main
    startStreaming: (config) => ipcRenderer.send('start-streaming', config),
    stopStreaming: () => ipcRenderer.send('stop-streaming'),
    sendStreamData: (data) => ipcRenderer.send('stream-data', data),

    // Main -> Renderer
    onStreamingStatus: (callback) => ipcRenderer.on('streaming-status', (event, ...args) => callback(...args)),
    
    // Cleanup
    removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
});
