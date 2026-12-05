import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { contentSecurityPolicy, isAllowedNavigation, isInsideDirectory, isSafeExternalUrl } = require('../electron/security.cjs')

describe('безопасность Electron-оболочки', () => {
  it('разрешает навигацию только на тот же протокол и хост', () => {
    expect(isAllowedNavigation('app://character-forge/index.html', 'app://character-forge/')).toBe(true)
    expect(isAllowedNavigation('app://character-forge/other', 'app://character-forge/')).toBe(true)
    expect(isAllowedNavigation('app://other-host/index.html', 'app://character-forge/')).toBe(false)
    expect(isAllowedNavigation('file:///C:/Windows/win.ini', 'app://character-forge/')).toBe(false)
    expect(isAllowedNavigation('data:text/html,<h1>x</h1>', 'app://character-forge/')).toBe(false)
    expect(isAllowedNavigation('https://example.com/', 'app://character-forge/')).toBe(false)
    expect(isAllowedNavigation('mailto:x@y', 'app://character-forge/')).toBe(false)
    expect(isAllowedNavigation('http://127.0.0.1:4173/x', 'http://127.0.0.1:4173/')).toBe(true)
    expect(isAllowedNavigation('http://127.0.0.1:9999/x', 'http://127.0.0.1:4173/')).toBe(false)
  })

  it('не выпускает путь за пределы каталога dist', () => {
    expect(isInsideDirectory('C:/app/dist/file.txt', 'C:/app/dist')).toBe(true)
    expect(isInsideDirectory('C:/app/dist/nested/file.txt', 'C:/app/dist')).toBe(true)
    expect(isInsideDirectory('C:/app/dist/../secret.txt', 'C:/app/dist')).toBe(false)
    expect(isInsideDirectory('C:/app/dist2/file.txt', 'C:/app/dist')).toBe(false)
  })

  it('открывает наружу только https и mailto', () => {
    expect(isSafeExternalUrl('https://dnd.su/')).toBe(true)
    expect(isSafeExternalUrl('mailto:hero@example.com')).toBe(true)
    expect(isSafeExternalUrl('http://dnd.su/')).toBe(false)
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeExternalUrl('file:///C:/Windows/win.ini')).toBe(false)
  })

  it('задаёт строгую Content-Security-Policy для app://', () => {
    const csp = contentSecurityPolicy()
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'")
    expect(csp).toContain("worker-src 'self' blob:")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain("'unsafe-eval' ")
  })
})
