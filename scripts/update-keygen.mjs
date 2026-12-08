// Генерирует ключ подписи обновлений. Закрытый ключ никогда не попадает в репозиторий.
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const args = process.argv.slice(2)
const option = name => {
  const index = args.indexOf(name)
  if (index < 0) return undefined
  const value = args[index + 1]
  if (!value || value.startsWith('--')) throw new Error(`Не задано значение для ${name}`)
  return value
}

const out = resolve(option('--out') ?? join(homedir(), '.characterforge', 'update-signing-key.txt'))
const writePublic = args.includes('--write-public')
const force = args.includes('--force')

if (existsSync(out) && !force) {
  console.error(`Файл ${out} уже существует. Чтобы заменить ключ, добавьте --force.`)
  process.exit(1)
}

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 3072,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'der' },
})

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, privateKey.toString('base64'), { mode: 0o600 })

const spkiBase64 = publicKey.toString('base64')
if (writePublic) {
  writeFileSync(resolve('electron/update-public-key.json'), JSON.stringify({ spkiBase64 }, null, 2) + '\n')
}

console.log(`Закрытый ключ: ${out}`)
console.log('Сохраните его в секрете репозитория CF_UPDATE_SIGNING_KEY и держите копию в надёжном месте.')
console.log('Потеря ключа остановит обновления: клиенты доверяют только встроенному открытому ключу.')
console.log(`Открытый ключ (SPKI, base64): ${writePublic ? 'записан в electron/update-public-key.json' : spkiBase64}`)
