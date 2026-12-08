const { app, BrowserWindow, net, protocol, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { contentSecurityPolicy, isAllowedNavigation, isInsideDirectory, isSafeExternalUrl } = require('./security.cjs')
const { initUpdates } = require('./updates.cjs')

const APP_SCHEME = 'app'
const APP_HOST = 'character-forge'
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`
const DEV_URL = process.env.ELECTRON_DEV_URL

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

function registerAppProtocol() {
  const distDir = path.join(app.getAppPath(), 'dist')

  protocol.handle(APP_SCHEME, async (request) => {
    let parsed
    try {
      parsed = new URL(request.url)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    if (parsed.hostname !== APP_HOST) {
      return new Response('Not Found', { status: 404 })
    }

    let reqPath
    try {
      reqPath = decodeURIComponent(parsed.pathname)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    if (!reqPath || reqPath === '/') {
      reqPath = '/index.html'
    }

    const targetPath = path.resolve(distDir, reqPath.replace(/^\/+/, ''))
    const relative = path.relative(distDir, targetPath)
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      return new Response('Forbidden', { status: 403 })
    }

    let realTarget
    let realDist
    try {
      realTarget = fs.realpathSync(targetPath)
      realDist = fs.realpathSync(distDir)
    } catch {
      return new Response('Not Found', { status: 404 })
    }

    if (!isInsideDirectory(realTarget, realDist)) {
      return new Response('Forbidden', { status: 403 })
    }

    let stat
    try {
      stat = fs.statSync(realTarget)
    } catch {
      return new Response('Not Found', { status: 404 })
    }

    if (!stat.isFile()) {
      return new Response('Not Found', { status: 404 })
    }

    try {
      const response = await net.fetch(pathToFileURL(realTarget).toString())
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', contentSecurityPolicy())
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  })
}

function createWindow() {
  const startUrl = DEV_URL || `${APP_ORIGIN}/`

  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 400,
    minHeight: 600,
    title: 'Кузница персонажей • D&D',
    backgroundColor: '#101113',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[electron] Failed to load ${validatedURL}: (${errorCode}) ${errorDescription}`)
    if (!win.isVisible()) win.show()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, startUrl)) {
      event.preventDefault()
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url)
      }
    }
  })

  win.loadURL(startUrl).catch((error) => {
    console.error(`[electron] loadURL(${startUrl}) failed:`, error)
  })
  return win
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [existing] = BrowserWindow.getAllWindows()
    if (existing) {
      if (existing.isMinimized()) existing.restore()
      existing.focus()
    }
  })

  app.whenReady().then(() => {
    if (!DEV_URL) {
      registerAppProtocol()
    }
    initUpdates()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  }).catch((error) => {
    console.error('[electron] Startup failed:', error)
    app.exit(1)
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
