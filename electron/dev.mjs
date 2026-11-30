import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const electronBinary = require('electron')
const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))

const PORT = process.env.PORT || '5173'
const DEV_URL = `http://127.0.0.1:${PORT}`

const vite = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', PORT, '--strictPort'], {
  stdio: 'inherit',
})

async function waitForServer(url, timeoutMs = 30_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (vite.exitCode !== null) {
      throw new Error(`Vite exited early with code ${vite.exitCode}`)
    }
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Server not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

function shutdown(code = 0) {
  if (!vite.killed) vite.kill()
  process.exit(code)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

try {
  await waitForServer(DEV_URL)
  const electron = spawn(electronBinary, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, ELECTRON_DEV_URL: DEV_URL },
  })
  electron.on('close', (code) => shutdown(code ?? 0))
} catch (error) {
  console.error(error)
  shutdown(1)
}
