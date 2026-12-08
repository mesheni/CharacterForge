import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import {
  UpdateError, artifactUrl, assessUpdate, compareVersions, parseManifest, pinnedKey,
  selectArtifact, verifyManifest, type UpdateManifest,
} from '../src/updates/manifest'

const mainCore = createRequire(import.meta.url)('../electron/updates.cjs').__core
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

async function keys() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))
  return { privateKey: pair.privateKey, spkiBase64: toBase64(publicKey) }
}

async function signText(privateKey: CryptoKey, text: string) {
  const signature = await crypto.subtle.sign({ name: 'RSA-PSS', saltLength: 32 }, privateKey, new TextEncoder().encode(text))
  return toBase64(new Uint8Array(signature))
}

const manifest: UpdateManifest = {
  format: 'characterforge-update',
  version: 1,
  channel: 'stable',
  release: '1.1.1',
  notes: 'Исправления',
  artifacts: [
    { platform: 'win32', arch: 'x64', kind: 'portable', asset: 'CharacterForge.1.1.1.exe', size: 120, sha256: 'a'.repeat(64) },
    { platform: 'linux', arch: 'x64', kind: 'appimage', asset: 'CharacterForge-1.1.1.AppImage', size: 130, sha256: 'b'.repeat(64) },
    { platform: 'android', arch: 'universal', kind: 'apk', asset: 'CharacterForge-1.1.1-release.apk', size: 140, sha256: 'c'.repeat(64), versionCode: 10101 },
  ],
}
const text = JSON.stringify(manifest, null, 2) + '\n'

describe('сравнение версий', () => {
  it('сравнивает по числовым частям', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1)
    expect(compareVersions('1.0.2', '1.0.2')).toBe(0)
    expect(compareVersions('1.0.2', '1.1.0')).toBe(-1)
    expect(compareVersions('2.0.0', '1.99.99')).toBe(1)
  })

  it('отклоняет нестроковые и предрелизные номера', () => {
    expect(() => compareVersions('1.0', '1.0.0')).toThrow(UpdateError)
    expect(() => compareVersions('1.0.0-beta', '1.0.0')).toThrow(UpdateError)
  })
})

describe('разбор манифеста', () => {
  it('принимает корректный манифест', () => {
    expect(parseManifest(text)).toEqual(manifest)
  })

  it('отклоняет повреждённый JSON', () => {
    expect(() => parseManifest('{')).toThrow('повреждён')
  })

  it('отклоняет чужой формат и версию схемы', () => {
    expect(() => parseManifest(JSON.stringify({ ...manifest, format: 'other' }))).toThrow(UpdateError)
    expect(() => parseManifest(JSON.stringify({ ...manifest, version: 2 }))).toThrow(UpdateError)
  })

  it('отклоняет небезопасные имена файлов и неверные хеши', () => {
    const base = manifest.artifacts[0]
    const bad = (patch: Partial<typeof base>) => JSON.stringify({ ...manifest, artifacts: [{ ...base, ...patch }] })
    expect(() => parseManifest(bad({ asset: '../evil.exe' }))).toThrow(UpdateError)
    expect(() => parseManifest(bad({ asset: 'a/b.exe' }))).toThrow(UpdateError)
    expect(() => parseManifest(bad({ sha256: 'xyz' }))).toThrow(UpdateError)
    expect(() => parseManifest(bad({ size: 0 }))).toThrow(UpdateError)
  })

  it('требует versionCode для APK', () => {
    const apk = { ...manifest.artifacts[2] }
    delete (apk as { versionCode?: number }).versionCode
    expect(() => parseManifest(JSON.stringify({ ...manifest, artifacts: [apk] }))).toThrow(UpdateError)
  })

  it('отклоняет пустой список файлов', () => {
    expect(() => parseManifest(JSON.stringify({ ...manifest, artifacts: [] }))).toThrow(UpdateError)
  })
})

describe('проверка подписи', () => {
  it('принимает подписанный манифест', async () => {
    const { privateKey, spkiBase64 } = await keys()
    const signature = await signText(privateKey, text)
    await expect(verifyManifest(text, signature, spkiBase64)).resolves.toEqual(manifest)
  })

  it('отклоняет изменённый манифест', async () => {
    const { privateKey, spkiBase64 } = await keys()
    const signature = await signText(privateKey, text)
    const tampered = text.replace('1.1.1', '1.1.2')
    await expect(verifyManifest(tampered, signature, spkiBase64)).rejects.toThrow('подлинности')
  })

  it('отклоняет подпись чужим ключом', async () => {
    const trusted = await keys()
    const stranger = await keys()
    const signature = await signText(stranger.privateKey, text)
    await expect(verifyManifest(text, signature, trusted.spkiBase64)).rejects.toThrow('подлинности')
  })

  it('отклоняет повреждённую подпись и ключ', async () => {
    const { spkiBase64 } = await keys()
    await expect(verifyManifest(text, '!!!!', spkiBase64)).rejects.toThrow(UpdateError)
    await expect(verifyManifest(text, 'AAAA', 'not-a-key')).rejects.toThrow(UpdateError)
  })

  it('использует встроенный ключ сборки', async () => {
    expect(pinnedKey()).toBeInstanceOf(Uint8Array)
    const stranger = await keys()
    const signature = await signText(stranger.privateKey, text)
    await expect(verifyManifest(text, signature)).rejects.toThrow('подлинности')
  })
})

describe('выбор обновления', () => {
  const target = { platform: 'win32' as const, arch: 'x64', kind: 'portable' as const }

  it('находит точное совпадение платформы, архитектуры и формата', () => {
    expect(selectArtifact(manifest, target)?.asset).toBe('CharacterForge.1.1.1.exe')
  })

  it('принимает universal-архитектуру', () => {
    expect(selectArtifact(manifest, { platform: 'android', arch: 'arm64', kind: 'apk' })?.asset).toBe('CharacterForge-1.1.1-release.apk')
  })

  it('ничего не находит для неизвестной платформы', () => {
    expect(selectArtifact(manifest, { platform: 'win32', arch: 'arm64', kind: 'portable' })).toBeUndefined()
  })

  it('строит ссылку на файл в релизе', () => {
    expect(artifactUrl('1.1.1', 'CharacterForge.1.1.1.exe'))
      .toBe('https://github.com/mesheni/CharacterForge/releases/download/v1.1.1/CharacterForge.1.1.1.exe')
    expect(() => artifactUrl('1.1.1', '../evil.exe')).toThrow(UpdateError)
  })

  it('предлагает более новую версию', () => {
    const result = assessUpdate('1.0.2', manifest, target)
    expect(result.status).toBe('available')
    if (result.status === 'available') {
      expect(result.update.version).toBe('1.1.1')
      expect(result.update.artifact.sha256).toBe('a'.repeat(64))
    }
  })

  it('не предлагает ту же или старую версию', () => {
    expect(assessUpdate('1.1.1', manifest, target).status).toBe('current')
    expect(assessUpdate('2.0.0', manifest, target).status).toBe('current')
  })

  it('совпадает с ядром Electron на тех же данных', async () => {
    expect(mainCore.compareVersions('1.10.0', '1.9.9')).toBe(compareVersions('1.10.0', '1.9.9'))
    expect(mainCore.selectArtifact(manifest, target)?.asset).toBe(selectArtifact(manifest, target)?.asset)
    expect(mainCore.assessUpdate('1.0.2', manifest, target)).toEqual(assessUpdate('1.0.2', manifest, target))
    expect(() => mainCore.parseManifest('{')).toThrow('повреждён')

    const { privateKey, spkiBase64 } = await keys()
    const signature = await signText(privateKey, text)
    const desktop = await mainCore.verifyManifest(text, signature, spkiBase64)
    const renderer = await verifyManifest(text, signature, spkiBase64)
    expect(desktop).toEqual(renderer)

    const stranger = await keys()
    const foreign = await signText(stranger.privateKey, text)
    await expect(mainCore.verifyManifest(text, foreign, spkiBase64)).rejects.toThrow('подлинности')
  })

  it('не предлагает невозможный переход и чужой канал', () => {
    expect(assessUpdate('1.0.2', { ...manifest, channel: 'beta' }, target).status).toBe('incompatible')
    expect(assessUpdate('1.0.2', manifest, { platform: 'linux', arch: 'x64', kind: 'appimage' }).status).toBe('available')
    expect(assessUpdate('1.0.2', manifest, { platform: 'linux', arch: 'arm64', kind: 'deb' }).status).toBe('incompatible')
    expect(assessUpdate('1.0.2', { ...manifest, minVersion: '1.1.0' }, target).status).toBe('incompatible')
  })
})
