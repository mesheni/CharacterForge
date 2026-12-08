'use strict'
const { app, ipcMain, shell, BrowserWindow } = require('electron')
const crypto = require('node:crypto')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')
const publicKey = require('./update-public-key.json')

const REPOSITORY = 'mesheni/CharacterForge'
const CHANNEL = 'stable'
const MANIFEST_URL = `https://github.com/${REPOSITORY}/releases/latest/download/update-manifest.json`
const SIGNATURE_URL = `https://github.com/${REPOSITORY}/releases/latest/download/update-manifest.sig`
const ALLOWED_HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'])
const MAX_MANIFEST = 512 * 1024
const MAX_SIGNATURE = 16 * 1024
const TIMEOUT = 20_000

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const ASSET = /^[A-Za-z0-9._-]+$/
const SHA256 = /^[0-9a-f]{64}$/

class UpdateError extends Error {}

const parseVersion = value => {
  const match = typeof value === 'string' ? VERSION.exec(value.trim()) : null
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left || !right) throw new UpdateError('Неверный номер версии: ' + (!left ? a : b))
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1
  return 0
}

function parseManifest(text) {
  let value
  try { value = JSON.parse(text) } catch { throw new UpdateError('Манифест обновления повреждён') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UpdateError('Манифест обновления повреждён')
  if (value.format !== 'characterforge-update' || value.version !== 1) throw new UpdateError('Неизвестный формат манифеста обновления')
  if (typeof value.channel !== 'string' || !/^[a-z0-9-]+$/.test(value.channel)) throw new UpdateError('Неверный канал обновления')
  if (!parseVersion(value.release)) throw new UpdateError('Неверная версия обновления')
  if (value.minVersion !== undefined && !parseVersion(value.minVersion)) throw new UpdateError('Неверная минимальная версия')
  if (value.notes !== undefined && typeof value.notes !== 'string') throw new UpdateError('Неверные примечания к обновлению')
  const artifacts = value.artifacts
  if (!Array.isArray(artifacts) || artifacts.length === 0) throw new UpdateError('Неверный список файлов обновления')
  for (const item of artifacts) {
    if (!item || typeof item !== 'object') throw new UpdateError('Неверный файл обновления')
    if (!['win32', 'linux', 'android'].includes(item.platform)) throw new UpdateError('Неверная платформа обновления')
    if (typeof item.arch !== 'string' || !/^[A-Za-z0-9_-]+$/.test(item.arch)) throw new UpdateError('Неверная архитектура обновления')
    if (!['portable', 'appimage', 'deb', 'apk'].includes(item.kind)) throw new UpdateError('Неверный формат обновления')
    if (typeof item.asset !== 'string' || !ASSET.test(item.asset)) throw new UpdateError('Неверное имя файла обновления')
    if (!Number.isSafeInteger(item.size) || item.size <= 0) throw new UpdateError('Неверный размер обновления')
    if (typeof item.sha256 !== 'string' || !SHA256.test(item.sha256)) throw new UpdateError('Неверная контрольная сумма обновления')
    if (item.kind === 'apk' && (!Number.isSafeInteger(item.versionCode) || item.versionCode <= 0)) throw new UpdateError('Неверный номер сборки APK')
  }
  return { format: 'characterforge-update', version: 1, channel: value.channel, release: value.release, minVersion: value.minVersion, notes: value.notes, artifacts }
}

function pinnedKey(spkiBase64) {
  if (spkiBase64) return Buffer.from(spkiBase64, 'base64')
  return publicKey.spkiBase64 ? Buffer.from(publicKey.spkiBase64, 'base64') : undefined
}

async function verifyManifest(text, signature, spkiBase64) {
  const manifest = parseManifest(text)
  const key = pinnedKey(spkiBase64)
  if (!key) throw new UpdateError('В этой сборке не настроен ключ обновлений')
  let signatureBytes
  try { signatureBytes = Buffer.from(String(signature).trim(), 'base64') } catch { throw new UpdateError('Подпись обновления повреждена') }
  if (!signatureBytes.length) throw new UpdateError('Подпись обновления повреждена')
  let imported
  try {
    imported = await crypto.subtle.importKey('spki', key, { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['verify'])
  } catch { throw new UpdateError('Подпись обновления повреждена') }
  const valid = await crypto.subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, imported, signatureBytes, Buffer.from(text, 'utf8'))
  if (!valid) throw new UpdateError('Обновление не прошло проверку подлинности')
  return manifest
}

function selectArtifact(manifest, target) {
  return manifest.artifacts.find(artifact => artifact.platform === target.platform
    && artifact.kind === target.kind
    && (artifact.arch === target.arch || artifact.arch === 'universal'))
}

const artifactUrl = (release, asset) => `https://github.com/${REPOSITORY}/releases/download/v${release}/${encodeURIComponent(asset)}`

function assessUpdate(currentVersion, manifest, target) {
  if (manifest.channel !== CHANNEL) return { status: 'incompatible' }
  if (compareVersions(manifest.release, currentVersion) <= 0) return { status: 'current' }
  if (manifest.minVersion && compareVersions(currentVersion, manifest.minVersion) < 0) return { status: 'incompatible' }
  const artifact = selectArtifact(manifest, target)
  if (!artifact) return { status: 'incompatible' }
  return {
    status: 'available',
    update: { version: manifest.release, notes: manifest.notes || '', artifact, url: artifactUrl(manifest.release, artifact.asset) },
  }
}

function assertAllowed(url) {
  let parsed
  try { parsed = new URL(url) } catch { throw new UpdateError('Неверный адрес обновления') }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) throw new UpdateError('Неожиданный адрес обновления')
}

async function fetchRedirects(url, init) {
  let current = url
  for (let hop = 0; hop < 5; hop++) {
    assertAllowed(current)
    const response = await fetch(current, { ...init, redirect: 'manual' })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new UpdateError('Сервер обновлений вернул пустое перенаправление')
      current = new URL(location, current).toString()
      continue
    }
    assertAllowed(current)
    return response
  }
  throw new UpdateError('Слишком много перенаправлений')
}

async function fetchLimited(url, limit) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const response = await fetchRedirects(url, { signal: controller.signal, headers: { 'accept': 'application/json, text/plain' } })
    if (!response.ok) throw new UpdateError('Сервер обновлений ответил ' + response.status)
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length > limit) throw new UpdateError('Слишком большой ответ сервера обновлений')
    return buffer.toString('utf8')
  } catch (error) {
    if (error instanceof UpdateError) throw error
    throw new UpdateError('Не удалось получить данные обновления')
  } finally {
    clearTimeout(timer)
  }
}

function runtimeKind() {
  if (process.platform === 'win32') return process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : undefined
  if (process.platform === 'linux') return process.env.APPIMAGE ? 'appimage' : 'deb'
  return undefined
}

function runtimeTarget() {
  const kind = runtimeKind()
  if (!kind) return undefined
  return { platform: process.platform === 'win32' ? 'win32' : 'linux', arch: process.arch, kind }
}

function modeInfo() {
  return { mode: runtimeKind() || 'none', version: app.getVersion(), enabled: Boolean(app.isPackaged && runtimeKind() && pinnedKey()) }
}

let pending = null
let controller = null
let autoClose = false
let quitting = false

function send(channel, data) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && win.webContents) win.webContents.send(channel, data)
  }
}

async function check() {
  if (!app.isPackaged) return { status: 'unsupported' }
  const target = runtimeTarget()
  if (!target) return { status: 'unsupported' }
  if (!pinnedKey()) return { status: 'disabled' }
  try {
    const [text, signature] = await Promise.all([fetchLimited(MANIFEST_URL, MAX_MANIFEST), fetchLimited(SIGNATURE_URL, MAX_SIGNATURE)])
    const manifest = await verifyManifest(text, signature)
    const assessment = assessUpdate(app.getVersion(), manifest, target)
    if (assessment.status !== 'available') {
      pending = null
      return { status: assessment.status }
    }
    pending = { ...assessment.update, file: null }
    return {
      status: 'available',
      version: pending.version,
      notes: pending.notes,
      size: pending.artifact.size,
      sha256: pending.artifact.sha256,
      mode: target.kind,
    }
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

async function downloadTo(url, file, expected, onProgress, signal) {
  assertAllowed(url)
  await fsp.mkdir(path.dirname(file), { recursive: true })
  const temp = file + '.part'
  const handle = await fsp.open(temp, 'w')
  const hash = crypto.createHash('sha256')
  let received = 0
  let lastReport = 0
  try {
    const response = await fetchRedirects(url, { signal })
    if (!response.ok) throw new UpdateError('Сервер обновлений ответил ' + response.status)
    if (!response.body) throw new UpdateError('Пустой ответ сервера обновлений')
    for await (const chunk of response.body) {
      received += chunk.length
      if (received > expected.size + 1024 * 1024) throw new UpdateError('Файл обновления больше ожидаемого')
      hash.update(chunk)
      await handle.write(chunk)
      if (received - lastReport >= 256 * 1024) {
        lastReport = received
        onProgress(received, expected.size)
      }
    }
  } catch (error) {
    await handle.close()
    await fsp.rm(temp, { force: true }).catch(() => {})
    if (error instanceof UpdateError) throw error
    throw new UpdateError('Загрузка обновления прервана')
  }
  await handle.close()
  if (received !== expected.size) {
    await fsp.rm(temp, { force: true }).catch(() => {})
    throw new UpdateError('Размер загруженного файла не совпадает')
  }
  if (hash.digest('hex') !== expected.sha256) {
    await fsp.rm(temp, { force: true }).catch(() => {})
    throw new UpdateError('Файл обновления не прошёл проверку контрольной суммы')
  }
  await fsp.rename(temp, file)
  onProgress(received, expected.size)
  return file
}

async function download() {
  if (!pending) {
    const result = await check()
    if (result.status !== 'available') return result
  }
  if (controller) return { status: 'error', message: 'Загрузка уже идёт' }
  controller = new AbortController()
  const file = path.join(app.getPath('userData'), 'updates', pending.version, pending.artifact.asset)
  try {
    await downloadTo(pending.url, file, pending.artifact, (received, total) => send('updates:progress', { received, total }), controller.signal)
    pending.file = file
    return { status: 'ready' }
  } catch (error) {
    pending.file = null
    if (controller && controller.signal.aborted) return { status: 'cancelled' }
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  } finally {
    controller = null
  }
}

function cancel() {
  if (controller) controller.abort()
  controller = null
  if (pending) pending.file = null
  return { status: 'cancelled' }
}

const markerPath = () => {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.env.APPIMAGE
  return exe ? exe + '.updated' : undefined
}

async function markHealthy() {
  const marker = markerPath()
  if (!marker) return { status: 'ok' }
  try {
    const backup = (await fsp.readFile(marker, 'utf8')).trim()
    if (backup) await fsp.rm(backup, { force: true })
    await fsp.rm(marker, { force: true })
  } catch {}
  return { status: 'ok' }
}

function manual(file, message) {
  if (file) shell.showItemInFolder(file)
  return { status: 'manual', path: file, message }
}

async function portableSwap() {
  const target = process.env.PORTABLE_EXECUTABLE_FILE
  if (process.platform !== 'win32' || !target) return manual(pending.file, 'Замените файл приложения вручную.')
  // Скрипт лежит внутри app.asar, а PowerShell не читает asar: копируем его на диск.
  const staged = path.join(app.getPath('userData'), 'updates', 'portable-update.ps1')
  try {
    const source = await fsp.readFile(path.join(__dirname, 'portable-update.ps1'), 'utf8')
    await fsp.mkdir(path.dirname(staged), { recursive: true })
    await fsp.writeFile(staged, source)
  } catch {
    return manual(pending.file, 'Не удалось подготовить замену файла. Замените его вручную.')
  }
  const backup = target + '.old'
  const marker = target + '.updated'
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', staged,
    '-WaitPid', String(process.pid), '-Target', target, '-Replacement', pending.file, '-Backup', backup, '-Marker', marker]
  const child = spawn('powershell.exe', args, { detached: true, stdio: 'ignore', windowsHide: true })
  child.unref()
  return { status: 'restarting' }
}

function appImageSwap() {
  const current = process.env.APPIMAGE
  if (process.platform !== 'linux' || !current) return manual(pending.file, 'Установите пакет вручную.')
  const dir = path.dirname(current)
  const temp = path.join(dir, `.${path.basename(current)}.new`)
  const backup = current + '.old'
  try {
    fs.copyFileSync(pending.file, temp)
    fs.chmodSync(temp, 0o755)
    fs.rmSync(backup, { force: true })
    fs.renameSync(current, backup)
    try {
      fs.renameSync(temp, current)
    } catch (error) {
      fs.renameSync(backup, current)
      throw error
    }
    fs.writeFileSync(current + '.updated', backup)
    // Ждём выхода текущего процесса: иначе новый экземпляр не возьмёт
    // single-instance lock и сразу закроется.
    const command = `mkdir -p "$HOME/.cache"; while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done; exec "$0" >>"$HOME/.cache/characterforge-update.log" 2>&1`
    spawn('/bin/sh', ['-c', command, current], { detached: true, stdio: 'ignore' }).unref()
  } catch {
    fs.rmSync(temp, { force: true })
    return manual(pending.file, 'Не удалось заменить AppImage. Замените файл вручную.')
  }
  return { status: 'restarting' }
}

async function openDeb() {
  const error = await shell.openPath(pending.file)
  if (!error) return { status: 'manual', path: pending.file, message: 'Открыт установщик пакета.' }
  return manual(pending.file, 'Откройте скачанный пакет и установите его вручную.')
}

async function install() {
  if (!pending || !pending.file) return { status: 'error', message: 'Обновление ещё не скачано' }
  try {
    let result
    if (pending.artifact.kind === 'portable') result = await portableSwap()
    else if (pending.artifact.kind === 'appimage') result = appImageSwap()
    else result = await openDeb()
    if (result.status === 'restarting') setTimeout(() => app.quit(), 300)
    return result
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

function assertMainFrame(event) {
  const frame = event.senderFrame
  if (!frame || frame.parent) throw new Error('forbidden')
  let url
  try { url = new URL(frame.url) } catch { throw new Error('forbidden') }
  if (url.protocol !== 'app:' || url.hostname !== 'character-forge') throw new Error('forbidden')
}

function initUpdates() {
  const handle = (channel, handler) => ipcMain.handle(channel, async (event, ...args) => {
    if (!app.isPackaged) return { status: 'unsupported' }
    assertMainFrame(event)
    return handler(...args)
  })

  handle('updates:check', () => check())
  handle('updates:download', () => download())
  handle('updates:install', () => install())
  handle('updates:cancel', () => cancel())
  handle('updates:mode', () => modeInfo())
  handle('updates:healthy', () => markHealthy())

  ipcMain.on('updates:auto-close', (event, value) => {
    if (!app.isPackaged) return
    try { assertMainFrame(event) } catch { return }
    autoClose = Boolean(value) && !quitting
  })

  app.on('before-quit', (event) => {
    if (quitting || !autoClose || !pending || !pending.file || !pending.file.length) return
    quitting = true
    event.preventDefault()
    install()
      .catch(() => {})
      .finally(() => {
        if (pending?.artifact?.kind === 'deb' || !app.isPackaged) app.quit()
        else setTimeout(() => app.quit(), 300)
      })
  })
}

module.exports = {
  initUpdates,
  __core: { parseVersion, compareVersions, parseManifest, verifyManifest, selectArtifact, assessUpdate, artifactUrl },
}
