import { expect, test, type Page } from '@playwright/test'
import type { Draft } from '../src/rules'

const hero = 'Ратмир Каменный'
const draftId = 'adventures-fighter'

const journalFor = (page: Page) => page.getByRole('region', { name: 'Журнал приключений' })

test.beforeEach(async ({ page }) => {
  const draft: Draft = {
    id: draftId, schema: 1, rules: '5.2.1', edition: '2024', target: 1, step: 'sheet', updated: Date.now(),
    name: hero, species: 'dwarf', background: 'soldier',
    options: { feats: true, multiclass: true, content: 'official' },
    origin: { 'boost-2': ['str'], 'boost-1': ['dex'], languages: ['Дварфский', 'Эльфийский'] },
    method: 'array', base: [15, 14, 13, 12, 10, 8], rolls: [],
    levels: [{ classId: 'fighter', choices: {
      'background-tool': ['Игральные кости'], 'class-skills': ['acrobatics', 'animals'],
      style: ['archery'], 'weapon-mastery': ['club', 'dagger', 'greatclub'],
    } }],
    portrait: '', appearance: '', story: '', bonds: '', goals: '', alignment: '',
    bonusGear: [], bonusGold: 0, otherCoins: { cp: 0, sp: 0, ep: 0, pp: 0 }, spentGold: 0, armor: 'auto', shield: true,
  }

  await page.goto('/')
  await expect(page.getByText('Сохранено в браузере', { exact: true })).toBeVisible()
  await page.evaluate(async (seed) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('character-forge')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readwrite')
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        transaction.objectStore('drafts').put({ ...seed, updated: Date.now() + 1000 })
      })
    } finally {
      db.close()
    }
  }, draft)
  await page.reload()
  await expect(page.locator('.character-identity').getByRole('heading', { name: hero, exact: true })).toBeVisible()
  await expect(page.getByText('Готово к игре', { exact: true })).toBeVisible()
  await expect(journalFor(page)).toBeVisible()
})

async function reloadAfterSaving(page: Page, target: number, kinds: string[]) {
  // Изменения видны сразу, а сохранение черновика завершается асинхронно.
  await expect.poll(() => page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('character-forge')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const saved = await new Promise<Draft | undefined>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').get(id)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return { target: saved?.target, kinds: saved?.progression?.journal.map(entry => entry.kind) }
    } finally {
      db.close()
    }
  }, draftId)).toEqual({ target, kinds })
  await page.reload()
}

test('журнал учитывает цену каждой покупки, награды и сохраняет инвентарь', async ({ page }) => {
  const journal = journalFor(page)
  const tab = (name: string) => journal.getByRole('button', { name, exact: true })
  const wallet = (gold: string) => journal.getByText(`В кошельке ${gold} зм`, { exact: true })
  const quest = 'Пропавший обоз'
  const event = 'Находка в подземелье'
  const keepsake = 'Медальон разведчика'

  await expect(wallet('18')).toBeVisible()
  await tab('Магазин').click()
  const chooseDagger = async () => {
    await journal.getByRole('textbox', { name: 'Поиск в магазине' }).fill('Кинжал')
    await journal.getByRole('button', { name: /^Кинжал\s*2 зм$/ }).click()
  }
  const price = journal.getByRole('spinbutton', { name: 'Цена за предмет, зм', exact: true })
  await chooseDagger()
  await expect(price).toHaveValue('2')
  await price.fill('1.25')
  await journal.getByRole('spinbutton', { name: 'Количество', exact: true }).fill('2')
  await tab('Купить за 2,5 зм').click()
  await expect(wallet('15,5')).toBeVisible()

  await chooseDagger()
  await expect(price).toHaveValue('2')
  await expect(journal.getByRole('spinbutton', { name: 'Количество', exact: true })).toHaveValue('1')
  await tab('Купить за 2 зм').click()
  await expect(wallet('13,5')).toBeVisible()

  await tab('Квесты').click()
  await journal.getByRole('textbox', { name: 'Название квеста' }).fill(quest)
  await tab('Добавить квест').click()
  await journal.getByRole('listitem').filter({ hasText: quest }).getByRole('button', { name: 'Завершить', exact: true }).click()
  await expect(journal.getByRole('heading', { name: `Награда за квест «${quest}»` })).toBeVisible()
  await journal.getByRole('spinbutton', { name: 'Награда, зм' }).fill('7.25')
  await journal.getByRole('textbox', { name: 'Поиск предмета для награды' }).fill('Ломик')
  await tab('Ломик').click()
  await journal.getByRole('spinbutton', { name: 'Количество в награде' }).fill('2')
  await tab('Добавить предмет').click()
  await tab('Завершить и начислить награду').click()
  await expect(journal.getByText('Активных квестов нет. Награду можно указать при завершении.')).toBeVisible()
  await expect(wallet('20,75')).toBeVisible()

  await tab('Событие').click()
  await journal.getByRole('textbox', { name: 'Название события' }).fill(event)
  await journal.getByRole('spinbutton', { name: 'Награда, зм' }).fill('0.5')
  await journal.getByRole('textbox', { name: 'Или свой предмет' }).fill(keepsake)
  await tab('Записать событие').click()

  const expectHistoryAndInventory = async () => {
    await expect(wallet('21,25')).toBeVisible()
    const entries = journal.getByRole('listitem')
    await expect(entries).toHaveCount(4)
    const purchases = entries.filter({ hasText: 'Покупка ·' }).filter({ hasText: 'Кинжал' })
    await expect(purchases.filter({ hasText: 'Кинжал × 2' }).getByText('−2,5 зм', { exact: true })).toBeVisible()
    await expect(purchases.filter({ hasText: 'Кинжал × 1' }).getByText('−2 зм', { exact: true })).toBeVisible()
    const questEntry = entries.filter({ hasText: 'Квест завершён ·' }).filter({ hasText: quest })
    await expect(questEntry).toContainText('Ломик × 2')
    await expect(questEntry).toContainText('+7,25 зм')
    const eventEntry = entries.filter({ hasText: 'Событие ·' }).filter({ hasText: event })
    await expect(eventEntry).toContainText(`${keepsake} × 1`)
    await expect(eventEntry).toContainText('+0,5 зм')

    const items = page.locator('#equipment .inventory-list > div')
    for (const [name, quantity] of [['Кинжал', 3], ['Ломик', 2], [keepsake, 1]] as const) {
      const row = items.filter({ has: page.getByText(name, { exact: true }) })
      await expect(row.locator('strong')).toHaveText(`× ${quantity}`)
    }
  }
  await expectHistoryAndInventory()
  await reloadAfterSaving(page, 1, ['purchase', 'purchase', 'quest', 'event'])
  await expectHistoryAndInventory()
})

test('отмена оставляет первый уровень, а сохранение второго переживает перезагрузку', async ({ page }) => {
  const journal = journalFor(page)
  const levelUp = journal.getByRole('button', { name: 'Повысить уровень', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Повышение до уровня 2', exact: true })
  const fighter = dialog.getByRole('button', { name: 'Воин Уровень класса 2', exact: true })
  const save = dialog.getByRole('button', { name: 'Сохранить уровень 2', exact: true })
  const levelEntry = journal.getByRole('listitem').filter({ hasText: 'Новый уровень ·' })
  const level = (value: number) => journal.getByText(`Уровень ${value}`, { exact: true })

  await expect(level(1)).toBeVisible()
  await levelUp.click()
  await expect(dialog).toBeVisible()
  await fighter.click()
  await expect(fighter).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(level(1)).toBeVisible()
  await expect(levelEntry).toHaveCount(0)

  await levelUp.click()
  await expect(fighter).toHaveAttribute('aria-pressed', 'false')
  await expect(save).toBeDisabled()
  await fighter.click()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(level(2)).toBeVisible()
  const savedLevel = levelEntry.getByRole('heading', { name: 'Воин: уровень 2', exact: true })
  await expect(savedLevel).toBeVisible()
  await reloadAfterSaving(page, 2, ['level'])
  await expect(level(2)).toBeVisible()
  await expect(savedLevel).toBeVisible()
})

test('конфликт при повышении уровня показывает ошибку и не блокирует диалог', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Повышение до уровня 2', exact: true })
  await journalFor(page).getByRole('button', { name: 'Повысить уровень', exact: true }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Воин Уровень класса 2', exact: true }).click()
  await page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('character-forge')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readwrite')
        const store = transaction.objectStore('drafts')
        const get = store.get(id)
        get.onsuccess = () => {
          if (get.result) store.put({ ...get.result, updated: Date.now() + 60_000 })
        }
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
      })
    } finally {
      db.close()
    }
  }, draftId)
  await dialog.getByRole('button', { name: 'Сохранить уровень 2', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('другой вкладке')
  const cancel = dialog.getByRole('button', { name: 'Отмена', exact: true })
  await expect(cancel).toBeEnabled()
  await cancel.click()
  await expect(dialog).toBeHidden()
})
