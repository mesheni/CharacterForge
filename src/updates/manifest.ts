import publicKey from '../../electron/update-public-key.json'

export const UPDATE_REPOSITORY = 'mesheni/CharacterForge'
export const UPDATE_CHANNEL = 'stable'
export const MANIFEST_ASSET = 'update-manifest.json'
export const SIGNATURE_ASSET = 'update-manifest.sig'

export type UpdateKind = 'portable' | 'appimage' | 'deb' | 'apk'
export type UpdateArtifact = {
  platform: 'win32' | 'linux' | 'android'
  arch: string
  kind: UpdateKind
  asset: string
  size: number
  sha256: string
  versionCode?: number
}
export type UpdateManifest = {
  format: 'characterforge-update'
  version: 1
  channel: string
  release: string
  minVersion?: string
  notes?: string
  artifacts: UpdateArtifact[]
}
export type UpdateTarget = { platform: UpdateArtifact['platform']; arch: string; kind: UpdateKind }
export type SelectedUpdate = { version: string; notes: string; artifact: UpdateArtifact; url: string }
export type UpdateAssessment = { status: 'available'; update: SelectedUpdate } | { status: 'current' } | { status: 'incompatible' }

export class UpdateError extends Error {
  constructor(message: string) { super(message); this.name = 'UpdateError' }
}

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const ASSET = /^[A-Za-z0-9._-]+$/
const SHA256 = /^[0-9a-f]{64}$/
const KINDS: UpdateKind[] = ['portable', 'appimage', 'deb', 'apk']
const PLATFORMS: UpdateArtifact['platform'][] = ['win32', 'linux', 'android']

export function parseVersion(value: string): [number, number, number] | undefined {
  const match = VERSION.exec(value.trim())
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left || !right) throw new UpdateError('Неверный номер версии: ' + (!left ? a : b))
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1
  return 0
}

function base64Bytes(value: string): Uint8Array<ArrayBuffer> {
  let binary: string
  try { binary = atob(value) } catch { throw new UpdateError('Подпись обновления повреждена') }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function pinnedKey(): Uint8Array<ArrayBuffer> | undefined {
  const value = (publicKey as { spkiBase64?: string }).spkiBase64
  return value ? base64Bytes(value) : undefined
}

function isArtifact(value: unknown): value is UpdateArtifact {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return PLATFORMS.includes(item.platform as UpdateArtifact['platform'])
    && typeof item.arch === 'string' && /^[A-Za-z0-9_-]+$/.test(item.arch)
    && KINDS.includes(item.kind as UpdateKind)
    && typeof item.asset === 'string' && ASSET.test(item.asset)
    && typeof item.size === 'number' && Number.isSafeInteger(item.size) && item.size > 0
    && typeof item.sha256 === 'string' && SHA256.test(item.sha256)
    && (item.kind !== 'apk' || (typeof item.versionCode === 'number' && Number.isSafeInteger(item.versionCode) && item.versionCode > 0))
}

export function parseManifest(text: string): UpdateManifest {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new UpdateError('Манифест обновления повреждён') }
  if (!value || typeof value !== 'object') throw new UpdateError('Манифест обновления повреждён')
  const item = value as Record<string, unknown>
  if (item.format !== 'characterforge-update' || item.version !== 1) throw new UpdateError('Неизвестный формат манифеста обновления')
  if (typeof item.channel !== 'string' || !/^[a-z0-9-]+$/.test(item.channel)) throw new UpdateError('Неверный канал обновления')
  if (typeof item.release !== 'string' || !parseVersion(item.release)) throw new UpdateError('Неверная версия обновления')
  if (item.minVersion !== undefined && (typeof item.minVersion !== 'string' || !parseVersion(item.minVersion))) throw new UpdateError('Неверная минимальная версия')
  if (item.notes !== undefined && typeof item.notes !== 'string') throw new UpdateError('Неверные примечания к обновлению')
  if (!Array.isArray(item.artifacts) || item.artifacts.length === 0 || !item.artifacts.every(isArtifact)) throw new UpdateError('Неверный список файлов обновления')
  return {
    format: 'characterforge-update',
    version: 1,
    channel: item.channel,
    release: item.release,
    minVersion: item.minVersion as string | undefined,
    notes: item.notes as string | undefined,
    artifacts: item.artifacts,
  }
}

export async function verifyManifest(text: string, signatureBase64: string, spkiBase64?: string): Promise<UpdateManifest> {
  const manifest = parseManifest(text)
  const keyBytes = spkiBase64 ? base64Bytes(spkiBase64) : pinnedKey()
  if (!keyBytes) throw new UpdateError('В этой сборке не настроен ключ обновлений')
  let signature: Uint8Array<ArrayBuffer>
  try { signature = base64Bytes(signatureBase64.trim()) } catch { throw new UpdateError('Подпись обновления повреждена') }
  let key: CryptoKey
  try {
    key = await crypto.subtle.importKey('spki', keyBytes, { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['verify'])
  } catch { throw new UpdateError('Подпись обновления повреждена') }
  const valid = await crypto.subtle.verify(
    { name: 'RSA-PSS', saltLength: 32 },
    key,
    signature,
    new TextEncoder().encode(text),
  )
  if (!valid) throw new UpdateError('Обновление не прошло проверку подлинности')
  return manifest
}

export function selectArtifact(manifest: UpdateManifest, target: UpdateTarget): UpdateArtifact | undefined {
  return manifest.artifacts.find(artifact => artifact.platform === target.platform
    && artifact.kind === target.kind
    && (artifact.arch === target.arch || artifact.arch === 'universal'))
}

export function artifactUrl(release: string, asset: string): string {
  if (!parseVersion(release) || !ASSET.test(asset)) throw new UpdateError('Неверная ссылка на файл обновления')
  return `https://github.com/${UPDATE_REPOSITORY}/releases/download/v${release}/${encodeURIComponent(asset)}`
}

export function assessUpdate(currentVersion: string, manifest: UpdateManifest, target: UpdateTarget): UpdateAssessment {
  if (manifest.channel !== UPDATE_CHANNEL) return { status: 'incompatible' }
  const order = compareVersions(manifest.release, currentVersion)
  if (order <= 0) return { status: 'current' }
  if (manifest.minVersion && compareVersions(currentVersion, manifest.minVersion) < 0) return { status: 'incompatible' }
  const artifact = selectArtifact(manifest, target)
  if (!artifact) return { status: 'incompatible' }
  return {
    status: 'available',
    update: { version: manifest.release, notes: manifest.notes ?? '', artifact, url: artifactUrl(manifest.release, artifact.asset) },
  }
}
