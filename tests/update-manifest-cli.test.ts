import { execFileSync } from 'node:child_process'
import { constants, createPublicKey, verify } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const script = (name:string) => fileURLToPath(new URL('../scripts/'+name, import.meta.url))

it('подписывает манифест ключом из update-keygen и открытый ключ подтверждает подпись', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cf-manifest-test-'))
  try {
    const keyFile = join(dir, 'key.txt')
    mkdirSync(join(dir, 'electron'))
    const env = {...process.env, GITHUB_REPOSITORY:'mesheni/CharacterForge'}
    execFileSync(process.execPath, [script('update-keygen.mjs'), '--out', keyFile, '--write-public'], {cwd:dir, env})
    for (const asset of ['test.exe', 'test.AppImage', 'test.deb', 'test.apk']) {
      writeFileSync(join(dir, asset), asset)
    }
    const key = readFileSync(keyFile, 'utf8')
    execFileSync(process.execPath, [script('update-manifest.mjs'), '--version', '1.2.3', '--dir', '.'], {
      cwd:dir, env:{...env, CF_UPDATE_SIGNING_KEY:key},
    })
    const {spkiBase64} = JSON.parse(readFileSync(join(dir, 'electron', 'update-public-key.json'), 'utf8'))
    const publicKey = createPublicKey({key:Buffer.from(spkiBase64, 'base64'), format:'der', type:'spki'})
    const manifest = readFileSync(join(dir, 'update-manifest.json'))
    const signature = Buffer.from(readFileSync(join(dir, 'update-manifest.sig'), 'utf8'), 'base64')
    expect(JSON.parse(manifest.toString()).release).toBe('1.2.3')
    expect(verify('sha256', manifest, {key:publicKey, padding:constants.RSA_PKCS1_PSS_PADDING, saltLength:32}, signature)).toBe(true)
  } finally {
    rmSync(dir, {recursive:true, force:true})
  }
})
