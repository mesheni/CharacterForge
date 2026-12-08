import { registerPlugin } from '@capacitor/core'

export type UpdaterProgress = { received:number; total:number }

export type NativeUpdaterPlugin = {
  fetchManifest(): Promise<{ manifest:string; signature:string }>
  download(options:{ assetUrl:string; sha256:string; size:number; versionCode:number; asset:string }): Promise<{ path:string }>
  install(): Promise<{ launched:boolean }>
  addListener(eventName:'progress', listener:(data:UpdaterProgress)=>void): Promise<{ remove():Promise<void> }>
}

export const NativeUpdater = registerPlugin<NativeUpdaterPlugin>('CharacterForgeUpdater')
