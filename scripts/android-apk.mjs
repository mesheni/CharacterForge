// Сборка отладочного APK через Gradle wrapper проекта android/.
// Запуск: npm run android:apk (сначала собирает веб-версию и делает cap sync).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const androidDir = path.join(root, 'android')
const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')

if (!existsSync(gradlew)) {
  console.error('Не найден android/gradlew. Сначала выполните: npx cap add android')
  process.exit(1)
}

const result = spawnSync(`"${gradlew}" assembleDebug --no-daemon`, {
  cwd: androidDir,
  stdio: 'inherit',
  shell: true,
})
if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

const apk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
if (!existsSync(apk)) {
  console.error('Сборка завершилась без APK: ' + apk)
  process.exit(1)
}
console.log('APK: ' + apk)
