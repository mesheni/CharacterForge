import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { assessUpdate, pinnedKey, verifyManifest, type SelectedUpdate } from './manifest'

export type UpdateMode = 'portable' | 'appimage' | 'deb' | 'apk' | 'none'
export type CheckResult =
  | { status:'available'; version:string; notes:string; size:number }
  | { status:'current' | 'incompatible' | 'unsupported' | 'disabled' }
  | { status:'error'; message:string }
export type DownloadResult = { status:'ready' } | { status:'cancelled' } | { status:'error'; message:string }
export type InstallResult = { status:'restarting' | 'manual' | 'error'; message?:string; path?:string }

export interface UpdateAdapter {
  mode(): Promise<UpdateMode>
  check(): Promise<CheckResult>
  download(onProgress:(received:number, total:number) => void): Promise<DownloadResult>
  install(): Promise<InstallResult>
  cancel(): Promise<void>
  healthy(): void
  setAutoClose(value:boolean): void
}

type DesktopUpdates = {
  mode(): Promise<{ mode:UpdateMode; version:string; enabled:boolean }>
  check(): Promise<CheckResult>
  download(): Promise<{ status:string; message?:string }>
  install(): Promise<InstallResult>
  cancel(): Promise<unknown>
  healthy(): Promise<unknown>
  setAutoClose(value:boolean): void
  onProgress(callback:(data:{ received:number; total:number }) => void): () => void
}

declare global {
  interface Window { characterForge?: { updates: DesktopUpdates } }
}

const describe = (value:unknown) => value instanceof Error ? value.message : String(value)

function desktopAdapter(api:DesktopUpdates):UpdateAdapter {
  return {
    mode: async () => (await api.mode()).mode,
    check: () => api.check(),
    download: async onProgress => {
      const off = api.onProgress(({ received, total }) => onProgress(received, total))
      try {
        const result = await api.download()
        if (result.status === 'ready') return { status: 'ready' }
        if (result.status === 'cancelled') return { status: 'cancelled' }
        return { status: 'error', message: result.message ?? 'Не удалось скачать обновление' }
      } finally { off() }
    },
    install: () => api.install(),
    cancel: async () => { await api.cancel() },
    healthy: () => { void api.healthy() },
    setAutoClose: value => api.setAutoClose(value),
  }
}

let pendingAndroid:SelectedUpdate | undefined

function androidAdapter():UpdateAdapter {
  return {
    mode: async () => 'apk',
    check: async () => {
      if (!pinnedKey()) return { status: 'disabled' }
      try {
        const { NativeUpdater } = await import('./android')
        const { manifest, signature } = await NativeUpdater.fetchManifest()
        const parsed = await verifyManifest(manifest, signature)
        const info = await App.getInfo()
        const assessment = assessUpdate(info.version, parsed, { platform: 'android', arch: 'universal', kind: 'apk' })
        if (assessment.status !== 'available') {
          pendingAndroid = undefined
          return { status: assessment.status === 'incompatible' ? 'incompatible' : 'current' }
        }
        pendingAndroid = assessment.update
        return { status: 'available', version: assessment.update.version, notes: assessment.update.notes, size: assessment.update.artifact.size }
      } catch (error) {
        return { status: 'error', message: describe(error) }
      }
    },
    download: async onProgress => {
      if (!pendingAndroid) {
        const result = await androidAdapter().check()
        if (result.status !== 'available') return { status: 'error', message: 'Нет доступного обновления' }
      }
      try {
        const { NativeUpdater } = await import('./android')
        const listener = await NativeUpdater.addListener('progress', data => onProgress(data.received, data.total))
        try {
          await NativeUpdater.download({
            assetUrl: pendingAndroid!.url,
            sha256: pendingAndroid!.artifact.sha256,
            size: pendingAndroid!.artifact.size,
            versionCode: pendingAndroid!.artifact.versionCode ?? 0,
            asset: pendingAndroid!.artifact.asset,
          })
        } finally { await listener.remove() }
        return { status: 'ready' }
      } catch (error) {
        return { status: 'error', message: describe(error) }
      }
    },
    install: async () => {
      try {
        const { NativeUpdater } = await import('./android')
        await NativeUpdater.install()
        return { status: 'manual', message: 'Открыт системный установщик Android. Подтвердите установку в системном окне.' }
      } catch (error) {
        return { status: 'error', message: describe(error) }
      }
    },
    cancel: async () => {},
    healthy: () => {},
    setAutoClose: () => {},
  }
}

export function createUpdateAdapter():UpdateAdapter | undefined {
  const api = typeof window !== 'undefined' ? window.characterForge?.updates : undefined
  if (api) return desktopAdapter(api)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') return androidAdapter()
  return undefined
}
