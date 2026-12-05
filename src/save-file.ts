import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

const INVALID_FILE_CHARS = /[\\/:*?"<>|]/g

export function safeFileName(raw: string, fallback = 'Персонаж'): string {
  const cleaned = raw.replace(INVALID_FILE_CHARS, '').replace(/[.\s]+$/, '').trim()
  return cleaned || fallback
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}

export async function saveFile(blob: Blob, fileName: string): Promise<void> {
  const name = safeFileName(fileName)
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
    })
    try {
      await Share.share({ title: name, url: uri })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!/share canceled/i.test(message)) throw error
    }
    return
  }

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
