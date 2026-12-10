// Создаёт подписанный update-manifest.json из файлов релиза.
import { constants, createHash, sign } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const option = name => {
  const index = args.indexOf(name)
  if (index < 0) return undefined
  const value = args[index + 1]
  if (!value || value.startsWith('--')) throw new Error(`Не задано значение для ${name}`)
  return value
}

const version = option('--version')
const dir = resolve(option('--dir') ?? 'release-assets')
const out = resolve(option('--out') ?? 'update-manifest.json')
const sigOut = resolve(option('--sig-out') ?? 'update-manifest.sig')
const notesFile = option('--notes-file')
const key = process.env.CF_UPDATE_SIGNING_KEY

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Нужен --version MAJOR.MINOR.PATCH')
if (!key) throw new Error('Не задан CF_UPDATE_SIGNING_KEY (base64 PKCS#8). Создайте ключ через scripts/update-keygen.mjs')
if (process.env.GITHUB_REPOSITORY && process.env.GITHUB_REPOSITORY !== 'mesheni/CharacterForge') {
  throw new Error('Манифест предназначен для репозитория mesheni/CharacterForge, а не ' + process.env.GITHUB_REPOSITORY)
}

const [major, minor, patch] = version.split('.').map(Number)
if (minor > 99 || patch > 99) throw new Error('minor и patch должны быть не больше 99: Android versionCode = major*10000 + minor*100 + patch')
const versionCode = major * 10000 + minor * 100 + patch

const files = readdirSync(dir).filter(name => statSync(join(dir, name)).isFile())
const pick = pattern => {
  const matches = files.filter(name => pattern.test(name))
  if (matches.length !== 1) throw new Error(`Ожидался ровно один файл ${pattern}, найдено ${matches.length}`)
  return matches[0]
}

const artifact = (asset, platform, arch, kind, extra = {}) => {
  const data = readFileSync(join(dir, asset))
  return { platform, arch, kind, asset, size: data.length, sha256: createHash('sha256').update(data).digest('hex'), ...extra }
}

const artifacts = [
  artifact(pick(/\.exe$/i), 'win32', 'x64', 'portable'),
  artifact(pick(/\.AppImage$/), 'linux', 'x64', 'appimage'),
  artifact(pick(/\.deb$/), 'linux', 'x64', 'deb'),
  artifact(pick(/\.apk$/), 'android', 'universal', 'apk', { versionCode }),
].sort((a, b) => a.platform.localeCompare(b.platform) || a.kind.localeCompare(b.kind))

const notes = notesFile ? readFileSync(resolve(notesFile), 'utf8').trim() : ''
const manifest = Buffer.from(JSON.stringify({
  format: 'characterforge-update',
  version: 1,
  channel: 'stable',
  release: version,
  ...(notes ? { notes } : {}),
  artifacts,
}, null, 2) + '\n')

const privateKey = Buffer.from(key.trim(), 'base64')
const signature = sign('sha256', manifest, {
  key: privateKey, format: 'der', type: 'pkcs8', padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32,
})

writeFileSync(out, manifest)
writeFileSync(sigOut, signature.toString('base64') + '\n')
console.log(`Манифест: ${out}`)
console.log(`Подпись: ${sigOut}`)
