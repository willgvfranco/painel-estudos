// App do Windows: mostra a mesma pasta dist do PWA, sem servidor, e guarda cópias em Documentos.
const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require('electron')
const fs = require('node:fs/promises'), path = require('node:path'), { pathToFileURL } = require('node:url')
const ROOT = path.join(__dirname, '..', 'dist'), ORIGIN = 'app://painel'
if (process.env.PAINEL_TEST_DIR) app.setPath('userData', process.env.PAINEL_TEST_DIR) // só para testes
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
const backups = () => process.env.PAINEL_TEST_DIR ? path.join(process.env.PAINEL_TEST_DIR, 'backups') : path.join(app.getPath('documents'), 'Painel de Estudos', 'Backups')
let win = null, queue = Promise.resolve()

async function saveBackup(json) {
  if (typeof json !== 'string' || json.length > 200e6 || JSON.parse(json).app !== 'painel-estudos') throw Error('Backup inválido')
  const dir = backups(), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()), file = path.join(dir, `painel-${day}.json`)
  await fs.mkdir(dir, { recursive: true })
  // Arquivo novo bem menor que o de hoje (banco apagado?): guarda o anterior com outro nome.
  const prev = await fs.stat(file).catch(() => null)
  if (prev && Buffer.byteLength(json) < prev.size * 0.8) await fs.rename(file, path.join(dir, `painel-${day}-antes-${Date.now()}.json`))
  // Escreve ao lado e troca: uma queda de energia não estraga a cópia anterior.
  await fs.writeFile(file + '.tmp', json, 'utf8')
  await fs.rename(file + '.tmp', file)
  const old = (await fs.readdir(dir)).filter(f => /^painel-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -60)
  for (const f of old) await fs.unlink(path.join(dir, f))
  return file
}
function open() {
  win = new BrowserWindow({ width: 1200, height: 860, minWidth: 360, minHeight: 560, backgroundColor: '#121212', autoHideMenuBar: true, icon: path.join(ROOT, 'icon-512.png'), title: 'Painel de Estudos',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } })
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault() })
  win.on('closed', () => { win = null })
  win.loadURL(ORIGIN + '/')
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const u = new URL(req.url), file = path.normalize(path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)))
      if (u.host !== 'painel' || !file.startsWith(ROOT + path.sep)) return new Response('', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    })
    session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(['notifications', 'persistent-storage', 'screen-wake-lock'].includes(p)))
    const mine = e => { if (!e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/')) throw Error('Origem inválida') }
    ipcMain.handle('backup:save', (e, json) => { mine(e); return queue = queue.catch(() => {}).then(() => saveBackup(json)) })
    ipcMain.handle('backup:open', async e => { mine(e); await fs.mkdir(backups(), { recursive: true }); await shell.openPath(backups()) })
    open()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => { try { session.defaultSession.flushStorageData() } catch { /* já fechando */ } })
}
