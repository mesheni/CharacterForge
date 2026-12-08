import { useCallback, useEffect, useRef, useState } from 'react'
import { createUpdateAdapter, type UpdateAdapter, type UpdateMode } from './client'

const LAST_CHECK = 'cf-update-last-check'
const POSTPONED = 'cf-update-postponed-until'
const AUTO_DOWNLOAD = 'cf-update-autodownload'
const AUTO_INSTALL = 'cf-update-auto-install'
const DAY = 24 * 60 * 60 * 1000

export type UpdaterPhase = 'checking' | 'unsupported' | 'idle' | 'current' | 'available' | 'downloading' | 'ready' | 'installing' | 'manual' | 'error'

export type Updater = {
  supported:boolean
  phase:UpdaterPhase
  mode:UpdateMode
  version:string
  notes:string
  size:number
  progress:number
  message:string
  autoInstall:boolean
  autoDownload:boolean
  check:()=>void
  download:()=>void
  cancel:()=>void
  install:()=>void
  postpone:()=>void
  setAutoInstall:(value:boolean)=>void
  setAutoDownload:(value:boolean)=>void
  setAutoClose:(value:boolean)=>void
  noticeHealthy:()=>void
}

type Snapshot = {
  phase:UpdaterPhase
  mode:UpdateMode
  version:string
  notes:string
  size:number
  progress:number
  message:string
}

const initial:Snapshot = { phase:'idle', mode:'none', version:'', notes:'', size:0, progress:0, message:'' }
const readFlag = (key:string, fallback:boolean) => {
  const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
  return value === null ? fallback : value === 'on'
}
const postponedUntil = (version:string) => {
  try {
    const value = JSON.parse(localStorage.getItem(POSTPONED) ?? 'null') as { version?:string; until?:number } | null
    return Boolean(value && value.version === version && typeof value.until === 'number' && Date.now() < value.until)
  } catch { return false }
}

export function useUpdater(options:{ flush:()=>Promise<boolean> }):Updater {
  const adapterRef = useRef<UpdateAdapter | null | undefined>(undefined)
  if (adapterRef.current === undefined) adapterRef.current = createUpdateAdapter() ?? null
  const optionsRef = useRef(options)
  optionsRef.current = options
  const checkBusyRef = useRef(false)
  const downloadBusyRef = useRef(false)
  const cancelledRef = useRef(false)
  const autoDownloadRef = useRef(true)
  const healthyRef = useRef(false)
  const [state, setState] = useState<Snapshot>(initial)
  const [autoInstall, setAutoInstallState] = useState(() => readFlag(AUTO_INSTALL, false))
  const [autoDownload, setAutoDownloadState] = useState(() => readFlag(AUTO_DOWNLOAD, true))
  autoDownloadRef.current = autoDownload
  const supported = adapterRef.current !== null

  useEffect(() => {
    const adapter = adapterRef.current
    if (!adapter) return
    let active = true
    adapter.mode().then(mode => { if (active && mode) setState(current => ({ ...current, mode })) }).catch(() => {})
    return () => { active = false }
  }, [])

  const download = useCallback(async () => {
    const adapter = adapterRef.current
    if (!adapter || downloadBusyRef.current) return
    downloadBusyRef.current = true
    cancelledRef.current = false
    setState(current => ({ ...current, phase: 'downloading', progress: 0, message: '' }))
    try {
      const result = await adapter.download((received, total) => {
        setState(current => ({ ...current, progress: total > 0 ? Math.min(1, received / total) : 0 }))
      })
      if (cancelledRef.current) return
      setState(current => result.status === 'ready'
        ? { ...current, phase: 'ready', progress: 1 }
        : result.status === 'cancelled'
          ? { ...current, phase: 'available', progress: 0 }
          : { ...current, phase: 'error', message: result.message })
    } catch (error) {
      if (!cancelledRef.current) {
        setState(current => ({ ...current, phase: 'error', message: error instanceof Error ? error.message : String(error) }))
      }
    } finally { downloadBusyRef.current = false }
  }, [])

  const check = useCallback(async (manual:boolean) => {
    const adapter = adapterRef.current
    if (!adapter || checkBusyRef.current) return
    checkBusyRef.current = true
    setState(current => ({ ...current, phase: 'checking', message: '' }))
    try {
      const result = await adapter.check()
      if (result.status === 'available') {
        const postponed = !manual && postponedUntil(result.version)
        if (!postponed) localStorage.setItem(LAST_CHECK, String(Date.now()))
        setState(current => ({
          ...current,
          phase: postponed ? 'idle' : 'available',
          version: result.version,
          notes: result.notes,
          size: result.size,
          progress: 0,
        }))
        if (!postponed && autoDownloadRef.current) void download()
      } else if (result.status === 'error') {
        setState(current => ({ ...current, phase: 'error', message: result.message }))
      } else {
        localStorage.setItem(LAST_CHECK, String(Date.now()))
        if (result.status === 'current') setState(current => ({ ...current, phase: 'current', version: '' }))
        else if (result.status === 'incompatible') setState(current => ({ ...current, phase: 'idle', message: 'Для этой сборки обновление недоступно. Скачайте новую версию со страницы релизов.' }))
        else setState(current => ({ ...current, phase: 'unsupported' }))
      }
    } catch (error) {
      setState(current => ({ ...current, phase: 'error', message: error instanceof Error ? error.message : String(error) }))
    } finally { checkBusyRef.current = false }
  }, [download])

  const cancel = useCallback(() => {
    cancelledRef.current = true
    void adapterRef.current?.cancel()
    setState(current => ({ ...current, phase: 'available', progress: 0 }))
  }, [])

  const install = useCallback(async () => {
    const adapter = adapterRef.current
    if (!adapter) return
    setState(current => ({ ...current, phase: 'installing', message: '' }))
    const saved = await optionsRef.current.flush()
    if (!saved) {
      setState(current => ({ ...current, phase: 'ready', message: 'Не удалось сохранить последние изменения. Установка отменена — попробуйте ещё раз.' }))
      return
    }
    try {
      const result = await adapter.install()
      if (result.status === 'error') setState(current => ({ ...current, phase: 'ready', message: result.message ?? 'Не удалось запустить установку.' }))
      else if (result.status === 'manual') setState(current => ({ ...current, phase: 'manual', message: result.message ?? 'Открыт установщик.' }))
    } catch (error) {
      setState(current => ({ ...current, phase: 'ready', message: error instanceof Error ? error.message : String(error) }))
    }
  }, [])

  const postpone = useCallback(() => {
    setState(current => {
      if (current.version) localStorage.setItem(POSTPONED, JSON.stringify({ version: current.version, until: Date.now() + DAY }))
      return { ...current, phase: 'idle' }
    })
    adapterRef.current?.setAutoClose(false)
  }, [])

  const setAutoInstall = useCallback((value:boolean) => {
    localStorage.setItem(AUTO_INSTALL, value ? 'on' : 'off')
    setAutoInstallState(value)
  }, [])

  const setAutoDownload = useCallback((value:boolean) => {
    localStorage.setItem(AUTO_DOWNLOAD, value ? 'on' : 'off')
    setAutoDownloadState(value)
  }, [])

  const setAutoClose = useCallback((value:boolean) => {
    adapterRef.current?.setAutoClose(value)
  }, [])

  const noticeHealthy = useCallback(() => {
    if (healthyRef.current) return
    healthyRef.current = true
    adapterRef.current?.healthy()
  }, [])

  useEffect(() => {
    const adapter = adapterRef.current
    if (!adapter) return
    const last = Number(localStorage.getItem(LAST_CHECK) ?? 0)
    if (!last || Date.now() - last > DAY) void check(false)
  }, [check])

  return {
    supported, phase: state.phase, mode: state.mode, version: state.version, notes: state.notes,
    size: state.size, progress: state.progress, message: state.message, autoInstall, autoDownload,
    check: () => { void check(true) }, download: () => { void download() }, cancel,
    install: () => { void install() }, postpone, setAutoInstall, setAutoDownload, setAutoClose, noticeHealthy,
  }
}
