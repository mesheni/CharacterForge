import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function openLibrary(page:Page) {
  await page.goto('/')
  await expect(page.getByText('Сохранено в браузере')).toBeVisible()
  await page.getByRole('button', { name:'Мои персонажи' }).click()
  return page.getByRole('dialog', { name:'Мои персонажи' })
}

test('копия персонажей экспортируется и импортируется без дублей', async ({ page }) => {
  const dialog = await openLibrary(page)
  await expect(dialog.getByText('Обновления')).toHaveCount(0)

  const downloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name:'Экспорт копии' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^characterforge-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const path = await download.path()
  expect(path).toBeTruthy()
  const backup = JSON.parse(readFileSync(path!, 'utf8'))
  expect(backup.format).toBe('character-forge-backup')
  expect(backup.version).toBe(1)
  expect(backup.drafts.length).toBeGreaterThan(0)
  await expect(dialog.getByRole('status')).toContainText('Копия сохранена')

  await dialog.locator('input[type="file"]').setInputFiles(path!)
  await expect(dialog.getByRole('status')).toContainText('уже было: ' + backup.drafts.length)
  await expect(dialog.locator('.draft-row')).toHaveCount(backup.drafts.length)
})

test('импорт добавляет новых персонажей и отклоняет повреждённый файл', async ({ page }) => {
  const dialog = await openLibrary(page)
  const imported = {
    id:'imported-backup-test', schema:1, rules:'5.2.1', edition:'2024', target:1, step:'setup', updated:Date.now(),
    options:{ feats:true, multiclass:true, content:'official' }, species:'', background:'', origin:{},
    method:'array', base:[], rolls:[], levels:[], name:'Импортированный герой', portrait:'', appearance:'',
    story:'', bonds:'', goals:'', alignment:'', bonusGear:[], bonusGold:0,
    otherCoins:{ cp:0, sp:0, ep:0, pp:0 }, spentGold:0, armor:'auto', shield:true,
  }
  const backup = JSON.stringify({ format:'character-forge-backup', version:1, exportedAt:new Date().toISOString(), drafts:[imported] })

  await dialog.locator('input[type="file"]').setInputFiles({ name:'backup.json', mimeType:'application/json', buffer:Buffer.from(backup) })
  await expect(dialog.getByRole('status')).toContainText('Импортировано: 1')
  await expect(dialog.getByRole('button', { name:/^Импортированный герой/ })).toBeVisible()

  await dialog.locator('input[type="file"]').setInputFiles({ name:'broken.json', mimeType:'application/json', buffer:Buffer.from('{') })
  await expect(dialog.getByRole('status')).toContainText('повреждена')
  await expect(dialog.locator('.draft-row')).toHaveCount(2)
})
