const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  saveBackup: json => ipcRenderer.invoke('backup:save', json),
  openBackups: () => ipcRenderer.invoke('backup:open'),
  // Tray: the page reports the timer state; the tray asks to pause or resume.
  trayState: s =>
    ipcRenderer.send('tray:state', {
      subject: String(s.subject ?? ''),
      running_since: s.running_since ?? null,
      accumulated_ms: Number(s.accumulated_ms) || 0,
    }),
  onTrayToggle: cb => {
    ipcRenderer.removeAllListeners('tray:toggle')
    ipcRenderer.on('tray:toggle', () => cb())
  },
})
