const { contextBridge, ipcRenderer: r, webUtils } = require('electron');
contextBridge.exposeInMainWorld('api', {
  initial: () => r.invoke('initial'), onOpen: f => r.on('open', (e, d) => f(d)), used: () => r.send('used'), title: t => r.send('title', t),
  resolve: files => r.invoke('resolve', files.map(f => webUtils.getPathForFile(f))),
  read: p => r.invoke('read', p), pick: w => r.invoke('pick', w), save: o => r.invoke('save', o), copy: d => r.invoke('copy', d), setItems: (r1, m) => r.invoke('setItems', r1, m), getItems: () => r.invoke('getItems'), paste: () => r.send('paste'), close: () => r.send('close'), version: () => r.invoke('version'), defaults: () => r.send('defaults')
});
