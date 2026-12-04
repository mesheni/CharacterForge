import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { isAllowedNavigation, isInsideDirectory } = require('../electron/security.cjs')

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
})
