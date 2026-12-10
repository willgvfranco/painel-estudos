// Desktop app: serves the same dist folder as the PWA (no server), adds a tray timer and daily backups in Documents.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, net, protocol, session, shell } = require('electron')
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url')
const NAME = 'Study Tracker'
// ORIGIN and the userData folder must never change: they hold the IndexedDB of existing installs.
const ROOT = path.join(__dirname, '..', 'dist'),
  ORIGIN = 'app://painel'
app.setPath('userData', process.env.PAINEL_TEST_DIR || path.join(app.getPath('appData'), 'painel-estudos'))
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])
const backups = () =>
  process.env.PAINEL_TEST_DIR
    ? path.join(process.env.PAINEL_TEST_DIR, 'backups')
    : path.join(app.getPath('documents'), NAME, 'Backups')
let win = null,
  queue = Promise.resolve(),
  tray = null,
  quitting = false,
  warned = false
let timer = { subject: '', running_since: null, accumulated_ms: 0 }

// ---- tray: shows the timer and lets you pause or resume without opening the window
const clock = ms => {
  const s = Math.floor(ms / 1000)
  return [s / 3600, (s % 3600) / 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':')
}
const elapsed = () =>
  timer.accumulated_ms + (timer.running_since ? Math.max(0, Date.now() - Date.parse(timer.running_since)) : 0)
function show() {
  if (!win) open()
  else {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
}
function trayText() {
  const ms = elapsed(),
    what = timer.subject || 'No subject'
  return timer.running_since
    ? `▶ ${what} · ${clock(ms)}`
    : ms
      ? `⏸ ${what} · ${clock(ms)} (paused)`
      : `${NAME}: timer stopped`
}
function trayMenu() {
  if (!tray) return
  const ms = elapsed()
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: trayText(), enabled: false },
      { type: 'separator' },
      {
        label: timer.running_since ? 'Pause' : ms ? 'Resume' : 'Start',
        click: () => win?.webContents.send('tray:toggle'),
      },
      { label: 'Open ' + NAME, click: show },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          quitting = true
          app.quit()
        },
      },
    ]),
  )
  tray.setToolTip(trayText())
}
function makeTray() {
  const img = nativeImage.createFromPath(path.join(ROOT, 'icon-192.png')).resize({ width: 16, height: 16 })
  tray = new Tray(img)
  tray.on('click', show)
  trayMenu()
  // The tooltip updates every second while the clock runs.
  setInterval(() => {
    if (tray && timer.running_since) tray.setToolTip(trayText())
  }, 1000)
}

async function saveBackup(json) {
  if (typeof json !== 'string' || json.length > 200e6 || JSON.parse(json).app !== 'painel-estudos')
    throw Error('Invalid backup')
  const dir = backups(),
    day = new Intl.DateTimeFormat('en-CA').format(new Date()),
    file = path.join(dir, `backup-${day}.json`)
  await fs.mkdir(dir, { recursive: true })
  // New file much smaller than today's (database wiped?): keep the previous one under another name.
  const prev = await fs.stat(file).catch(() => null)
  if (prev && Buffer.byteLength(json) < prev.size * 0.8)
    await fs.rename(file, path.join(dir, `backup-${day}-before-${Date.now()}.json`))
  // Write next to it and swap: a power cut never corrupts the previous copy.
  await fs.writeFile(file + '.tmp', json, 'utf8')
  await fs.rename(file + '.tmp', file)
  const old = (await fs.readdir(dir))
    .filter(f => /^backup-\d{4}-\d\d-\d\d\.json$/.test(f))
    .sort()
    .slice(0, -60)
  for (const f of old) await fs.unlink(path.join(dir, f))
  return file
}
function open() {
  win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 360,
    minHeight: 560,
    backgroundColor: '#0e1014',
    autoHideMenuBar: true,
    icon: path.join(ROOT, 'icon-512.png'),
    title: NAME,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN + '/')) e.preventDefault()
  })
  win.webContents.on('will-redirect', (e, url) => {
    if (!url.startsWith(ORIGIN + '/')) e.preventDefault()
  })
  // Closing the window only hides it: the app stays in the tray. "Quit" in the tray menu really exits.
  win.on('close', e => {
    if (quitting || !tray) return
    e.preventDefault()
    win.hide()
    if (!warned) {
      warned = true
      tray.displayBalloon?.({
        title: NAME,
        content: 'Still running in the tray. Right-click the icon to pause or quit.',
      })
    }
  })
  win.on('closed', () => {
    win = null
  })
  win.loadURL(ORIGIN + '/')
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const u = new URL(req.url)
      let file = ''
      try {
        file = path.normalize(path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)))
      } catch {
        /* malformed %-escape */
      }
      if (u.host !== 'painel' || !file.startsWith(ROOT + path.sep) || file.includes('\0'))
        return new Response('', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    })
    // Only our own page gets these few permissions; everything else (camera, mic, geolocation, clipboard read...) is denied.
    const ALLOWED = ['notifications', 'persistent-storage', 'screen-wake-lock']
    const ours = url => typeof url === 'string' && (url === ORIGIN || url.startsWith(ORIGIN + '/'))
    session.defaultSession.setPermissionRequestHandler((w, p, cb, d) =>
      cb(ALLOWED.includes(p) && ours(d?.requestingUrl ?? w?.getURL())),
    )
    session.defaultSession.setPermissionCheckHandler((_w, p, origin) => ALLOWED.includes(p) && ours(origin))
    const mine = e => {
      if (!e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/')) throw Error('Invalid origin')
    }
    ipcMain.handle('backup:save', (e, json) => {
      mine(e)
      return (queue = queue.catch(() => {}).then(() => saveBackup(json)))
    })
    ipcMain.handle('backup:open', async e => {
      mine(e)
      await fs.mkdir(backups(), { recursive: true })
      await shell.openPath(backups())
    })
    ipcMain.on('tray:state', (e, s) => {
      if (!e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/')) return
      const since =
        typeof s?.running_since === 'string' && s.running_since.length <= 40 && !isNaN(Date.parse(s.running_since))
          ? s.running_since
          : null
      timer = {
        subject: String(s?.subject ?? '').slice(0, 60),
        running_since: since,
        accumulated_ms: Math.min(Math.max(Number(s?.accumulated_ms) || 0, 0), 1e12),
      }
      trayMenu()
    })
    if (!process.env.PAINEL_TEST_DIR) makeTray() // in tests, closing the window quits the app
    open()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    quitting = true
    try {
      session.defaultSession.flushStorageData()
    } catch {
      /* already quitting */
    }
  })
}
