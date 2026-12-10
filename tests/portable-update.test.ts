import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it, expect } from 'vitest'

// Portable-обновление — сценарий только для Windows PowerShell.
const describeWindows = process.platform === 'win32' ? describe : describe.skip
const scriptPath = fileURLToPath(new URL('../electron/portable-update.ps1', import.meta.url))

const OLD = 'OLD EXE'
const NEW = 'NEW EXE'
const BOM = String.fromCharCode(0xFEFF)

// Обёртка запускает настоящий portable-update.ps1 через dot-source и подменяет
// только запуск приложения: вместо Start-Process записывает, какой файл и с какой
// рабочей папкой скрипт пытался запустить. Настоящие EXE не запускаются.
const harness = `param(
  [string]$Script,
  [int]$WaitPid,
  [string]$Target,
  [string]$Replacement,
  [string]$Backup,
  [string]$Marker
)
function Start-Process {
  param([string]$FilePath, [string]$WorkingDirectory)
  $content = ''
  try { $content = [System.IO.File]::ReadAllText($FilePath) } catch {}
  Set-Content -LiteralPath $env:CF_START_LOG -Value ($content.Trim() + '|' + $WorkingDirectory) -Encoding UTF8
}
. $Script -WaitPid $WaitPid -Target $Target -Replacement $Replacement -Backup $Backup -Marker $Marker
`

interface Sandbox {
  root: string
  target: string
  replacement: string
  backup: string
  marker: string
  startLog: string
  logFile: string
}

const sandboxes: string[] = []

function sandbox(options: { backup?: string; replacement?: string | null } = {}): Sandbox {
  const root = mkdtempSync(path.join(tmpdir(), 'cf-portable-update-'))
  sandboxes.push(root)
  const download = path.join(root, 'download')
  mkdirSync(download)
  mkdirSync(path.join(root, 'temp'))
  const env: Sandbox = {
    root,
    target: path.join(root, 'CharacterForge.exe'),
    replacement: path.join(download, 'CharacterForge.exe'),
    backup: path.join(root, 'CharacterForge.exe.old'),
    marker: path.join(root, 'CharacterForge.exe.updated'),
    startLog: path.join(root, 'started.txt'),
    logFile: path.join(root, 'temp', 'characterforge-update.log'),
  }
  writeFileSync(env.target, OLD)
  if (options.replacement !== null) writeFileSync(env.replacement, options.replacement ?? NEW)
  if (options.backup !== undefined) writeFileSync(env.backup, options.backup)
  writeFileSync(path.join(root, 'harness.ps1'), harness)
  return env
}

function runUpdate(env: Sandbox) {
  execFileSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(env.root, 'harness.ps1'),
    '-Script', scriptPath,
    '-WaitPid', '999999',
    '-Target', env.target,
    '-Replacement', env.replacement,
    '-Backup', env.backup,
    '-Marker', env.marker,
  ], {
    env: { ...process.env, TEMP: path.join(env.root, 'temp'), TMP: path.join(env.root, 'temp'), CF_START_LOG: env.startLog },
    stdio: 'pipe',
    timeout: 30_000,
  })
}

const read = (file: string) => readFileSync(file, 'utf8').replace(BOM, '')
const launched = (env: Sandbox) => existsSync(env.startLog) ? read(env.startLog).trim() : undefined

afterEach(() => {
  while (sandboxes.length) rmSync(sandboxes.pop()!, { recursive: true, force: true })
})

describeWindows('portable-update.ps1', () => {
  it('первое обновление без прежней резервной копии заменяет файл и запускает новую версию', () => {
    const env = sandbox()

    runUpdate(env)

    expect(read(env.target)).toBe(NEW)
    expect(read(env.backup)).toBe(OLD)
    expect(read(env.marker).trim()).toBe(env.backup)
    expect(launched(env)).toBe(`${NEW}|${env.root}`)
  })

  it('перезаписывает устаревшую резервную копию текущим файлом', () => {
    const env = sandbox({ backup: 'STALE' })

    runUpdate(env)

    expect(read(env.target)).toBe(NEW)
    expect(read(env.backup)).toBe(OLD)
    expect(launched(env)).toBe(`${NEW}|${env.root}`)
  })

  it('при ошибке копирования возвращает старый файл и запускает его с подсказкой о ручной замене', () => {
    const env = sandbox({ replacement: null })

    runUpdate(env)

    expect(read(env.target)).toBe(OLD)
    expect(existsSync(env.backup)).toBe(false)
    expect(existsSync(env.marker)).toBe(false)
    expect(launched(env)).toBe(`${OLD}|${env.root}`)
    expect(read(env.logFile)).toContain(env.replacement)
  })
})
