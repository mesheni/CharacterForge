import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { blobToBase64, safeFileName, saveFile } from '../src/save-file'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }))
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Filesystem: { writeFile: vi.fn() } }))
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn() } }))

type FakeAnchor = { href: string; download: string; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }

function stubBrowser() {
  const anchor: FakeAnchor = { href: '', download: '', click: vi.fn(), remove: vi.fn() }
  const append = vi.fn()
  vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append } })
  return { anchor, append }
}

describe('safeFileName', () => {
  it('keeps Russian letters, spaces and the em dash', () => {
    expect(safeFileName('Аэлар Тень — D&D 2024.pdf')).toBe('Аэлар Тень — D&D 2024.pdf')
  })

  it('removes characters that are invalid on Android and Windows', () => {
    expect(safeFileName('a/b\\c:d*e?f"g<h>i|j.json')).toBe('abcdefghij.json')
  })

  it('trims whitespace and trailing dots', () => {
    expect(safeFileName('  Аэлар. ')).toBe('Аэлар')
  })

  it('falls back when nothing usable is left', () => {
    expect(safeFileName(' /:\\*? ')).toBe('Персонаж')
    expect(safeFileName('..')).toBe('Персонаж')
  })

  it('accepts a custom fallback', () => {
    expect(safeFileName('', 'CharacterForge')).toBe('CharacterForge')
  })
})

describe('blobToBase64', () => {
  it('encodes ASCII text', async () => {
    expect(await blobToBase64(new Blob(['Hello']))).toBe('SGVsbG8=')
  })

  it('encodes bytes above the ASCII range', async () => {
    expect(await blobToBase64(new Blob([new Uint8Array([0x8f, 0x00, 0xff])]))).toBe('jwD/')
  })

  it('matches the reference encoder on a payload larger than the chunk size', async () => {
    const bytes = new Uint8Array(100_000)
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251
    expect(await blobToBase64(new Blob([bytes]))).toBe(Buffer.from(bytes).toString('base64'))
  })
})

describe('saveFile', () => {
  beforeEach(() => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false)
    vi.mocked(Filesystem.writeFile).mockReset()
    vi.mocked(Share.share).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('downloads with an anchor in the browser', async () => {
    const { anchor, append } = stubBrowser()
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:character')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.useFakeTimers()

    await saveFile(new Blob(['%PDF-1.7']), 'Аэлар — D&D 2024.pdf')
    await vi.advanceTimersByTimeAsync(30_000)

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(anchor.href).toBe('blob:character')
    expect(anchor.download).toBe('Аэлар — D&D 2024.pdf')
    expect(anchor.click).toHaveBeenCalledOnce()
    expect(append).toHaveBeenCalledWith(anchor)
    expect(anchor.remove).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:character')
    expect(Filesystem.writeFile).not.toHaveBeenCalled()
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('writes the file to the cache and opens the share sheet on Android', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///data/cache/Персонаж D&D 2024.pdf' })
    const { anchor } = stubBrowser()

    await saveFile(new Blob(['Hello']), 'Персонаж/D&D 2024.pdf')

    expect(Filesystem.writeFile).toHaveBeenCalledWith({
      path: 'ПерсонажD&D 2024.pdf',
      data: 'SGVsbG8=',
      directory: 'CACHE',
    })
    expect(Share.share).toHaveBeenCalledWith({
      title: 'ПерсонажD&D 2024.pdf',
      url: 'file:///data/cache/Персонаж D&D 2024.pdf',
    })
    expect(anchor.click).not.toHaveBeenCalled()
  })

  it('reports the native write error to the caller', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    vi.mocked(Filesystem.writeFile).mockRejectedValue(new Error('No space left'))
    stubBrowser()

    await expect(saveFile(new Blob(['Hello']), 'sheet.pdf')).rejects.toThrow('No space left')
    expect(Share.share).not.toHaveBeenCalled()
  })

  it('ignores a canceled share sheet instead of reporting a PDF error', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///data/cache/sheet.pdf' })
    vi.mocked(Share.share).mockRejectedValue(new Error('Share canceled'))
    stubBrowser()

    await expect(saveFile(new Blob(['Hello']), 'sheet.pdf')).resolves.toBeUndefined()
  })

  it('reports other share errors to the caller', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///data/cache/sheet.pdf' })
    vi.mocked(Share.share).mockRejectedValue(new Error('No app can handle this file'))
    stubBrowser()

    await expect(saveFile(new Blob(['Hello']), 'sheet.pdf')).rejects.toThrow('No app can handle this file')
  })
})
