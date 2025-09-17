// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
    selectDirectory: () => ipcRenderer.invoke('select-directory'),
    listDirectoryContents: (path) => ipcRenderer.invoke('list-directory-contents', path),
});
