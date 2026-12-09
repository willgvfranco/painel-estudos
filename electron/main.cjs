// App do Windows: mostra a mesma pasta dist do PWA, sem servidor, e guarda cópias em Documentos.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, net, protocol, session, shell } = require('electron')
const fs = require('node:fs/promises'), path = require('node:path'), { pathToFileURL } = require('node:url')
const ROOT = path.join(__dirname, '..', 'dist'), ORIGIN = 'app://painel'
if (process.env.PAINEL_TEST_DIR) app.setPath('userData', process.env.PAINEL_TEST_DIR) // só para testes
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
const backups = () => process.env.PAINEL_TEST_DIR ? path.join(process.env.PAINEL_TEST_DIR, 'backups') : path.join(app.getPath('documents'), 'Painel de Estudos', 'Backups')
let win = null, queue = Promise.resolve(), tray = null, quitting = false, warned = false
let timer = { subject: '', running_since: null, accumulated_ms: 0 }

// ---- bandeja: mostra o cronômetro e deixa pausar ou continuar sem abrir a janela
const clock = ms => { const s = Math.floor(ms / 1000); return [s / 3600, (s % 3600) / 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':') }
const elapsed = () => timer.accumulated_ms + (timer.running_since ? Math.max(0, Date.now() - Date.parse(timer.running_since)) : 0)
function show() { if (!win) open(); else { if (win.isMinimized()) win.restore(); win.show(); win.focus() } }
function trayText() {
  const ms = elapsed(), what = timer.subject || 'Nenhuma matéria'
  return timer.running_since ? `▶ ${what} · ${clock(ms)}` : ms ? `⏸ ${what} · ${clock(ms)} (pausado)` : 'Painel de Estudos: relógio parado'
}
function trayMenu() {
  if (!tray) return
  const ms = elapsed()
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: trayText(), enabled: false },
    { type: 'separator' },
    { label: timer.running_since ? 'Pausar' : ms ? 'Continuar' : 'Começar', click: () => win?.webContents.send('tray:toggle') },
    { label: 'Abrir o Painel', click: show },
    { type: 'separator' },
    { label: 'Sair', click: () => { quitting = true; app.quit() } },
  ]))
  tray.setToolTip(trayText())
}
function makeTray() {
  const img = nativeImage.createFromPath(path.join(ROOT, 'icon-192.png')).resize({ width: 16, height: 16 })
  tray = new Tray(img)
  tray.on('click', show)
  trayMenu()
  // O texto da dica muda a cada segundo enquanto o relógio corre.
  setInterval(() => { if (tray && timer.running_since) tray.setToolTip(trayText()) }, 1000)
}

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
  // Fechar a janela só esconde: o app segue na bandeja. "Sair" no menu da bandeja fecha de verdade.
  win.on('close', e => {
    if (quitting || !tray) return
    e.preventDefault(); win.hide()
    if (!warned) { warned = true; tray.displayBalloon?.({ title: 'Painel de Estudos', content: 'Continua aqui na bandeja. Clique com o botão direito para pausar ou sair.' }) }
  })
  win.on('closed', () => { win = null })
  win.loadURL(ORIGIN + '/')
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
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
    ipcMain.on('tray:state', (e, s) => {
      if (!e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/')) return
      timer = { subject: String(s?.subject ?? '').slice(0, 60), running_since: typeof s?.running_since === 'string' ? s.running_since : null, accumulated_ms: Number(s?.accumulated_ms) || 0 }
      trayMenu()
    })
    if (!process.env.PAINEL_TEST_DIR) makeTray() // nos testes, fechar a janela fecha o app
    open()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => { quitting = true; try { session.defaultSession.flushStorageData() } catch { /* já fechando */ } })
}
