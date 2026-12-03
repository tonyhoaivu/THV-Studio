const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tonyhoaivuDesktop', {
  openFolder: (folderPath) => ipcRenderer.invoke('studio:openFolder', folderPath),
  pickDirectory: () => ipcRenderer.invoke('studio:pickDirectory'),
});
