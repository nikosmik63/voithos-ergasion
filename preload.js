const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  call: (name, payload) => ipcRenderer.invoke(name, payload),
  onProgress: (fn) => ipcRenderer.on('progress', (_e, msg) => fn(msg))
});
