import { expect, test } from '@playwright/test'

test('заголовок списка персонажей расположен над первой карточкой', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Мои персонажи' }).click()
  const dialog = page.getByRole('dialog', { name: 'Мои персонажи' })
  const header = dialog.getByRole('heading').locator('..')
  const firstDraft = dialog.getByRole('button', { name: /^Безымянный герой D&D 2024/ })
  await expect(firstDraft).toBeVisible()

  const frame = (await dialog.boundingBox())!
  const titleBar = (await header.boundingBox())!
  const card = (await firstDraft.boundingBox())!
  expect.soft(titleBar.y - frame.y).toBeLessThanOrEqual(1)
  expect.soft(card.y).toBeGreaterThan(titleBar.y + titleBar.height)
})

test('заголовок карточки происхождения остаётся у верхнего края при прокрутке', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 560 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Справочник' }).click()
  const reference = page.getByRole('dialog', { name: 'Справочник D&D' })
  await reference.getByRole('button', { name: 'Происхождение' }).click()
  await reference.getByRole('checkbox', { name: 'Партнёрские, плейтест и Homebrew' }).check()
  await reference.getByRole('textbox', { name: 'Поиск по справочнику' }).fill('Возрождённый')
  await reference.getByRole('button', { name: 'Подробнее: Возрождённый' }).click()

  const dialog = page.getByRole('dialog', { name: 'Возрождённый' })
  const header = dialog.getByRole('heading', { name: 'Возрождённый' }).locator('..')
  const description = dialog.locator('.detail-description')
  await expect(description).toContainText('Знание прошлой жизни')
  const frame = (await dialog.boundingBox())!
  const initialTitleBar = (await header.boundingBox())!
  const initialDescription = (await description.boundingBox())!

  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2)
  await page.mouse.wheel(0, 320)
  await expect.poll(async () => (await description.boundingBox())!.y).toBeLessThan(initialDescription.y - 100)

  const titleBar = (await header.boundingBox())!
  expect.soft(initialTitleBar.y - frame.y).toBeLessThanOrEqual(1)
  expect.soft(titleBar.y - frame.y).toBeLessThanOrEqual(1)
  expect.soft(titleBar.width).toBeGreaterThanOrEqual(frame.width - 2)
  await dialog.getByRole('button', { name: 'Закрыть' }).click()
  await expect(reference).toBeVisible()
})

test('заголовок прибавок происхождения выровнен по центру иконки', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'К происхождению' }).click()
  await page.getByRole('button', { name: /^Солдат / }).click()
  await page.getByRole('navigation', { name: 'Этапы создания' }).getByRole('button', { name: 'Характеристики' }).click()

  const heading = page.getByRole('heading', { name: 'Прибавки происхождения' })
  const icon = heading.locator('../..').locator('.panel-icon')
  await expect(heading).toBeVisible()
  const titleBox = (await heading.boundingBox())!
  const iconBox = (await icon.boundingBox())!
  expect(Math.abs(titleBox.y + titleBox.height / 2 - iconBox.y - iconBox.height / 2)).toBeLessThan(1)
})

test('прибавки предыстории показывают получателей и позволяют выбрать две разные характеристики', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'К происхождению' }).click()
  await page.getByRole('button', { name: /^Солдат / }).click()
  await page.getByRole('navigation', { name: 'Этапы создания' }).getByRole('button', { name: 'Характеристики' }).click()
  await page.getByRole('button', { name: '27 очков', exact: true }).click()

  const method = page.getByRole('group', { name: /^Бонусы предыстории/ })
  const allThree = method.getByRole('button', { name: /^\+1, \+1 и \+1/ })
  const twoScores = method.getByRole('button', { name: /^\+2 и \+1/ })
  const score = (name: string) => page.locator('.ability-card')
    .filter({ has: page.getByRole('spinbutton', { name, exact: true }) }).locator('strong mark[data-kind="stat"]')
  const automaticBoosts = page.getByText(/^Автоматические прибавки предыстории/)

  await allThree.click()
  await expect(automaticBoosts).toContainText('Сила +1 · Ловкость +1 · Телосложение +1')
  for (const ability of ['Сила', 'Ловкость', 'Телосложение']) {
    await expect(score(ability)).toHaveText('9')
  }

  await twoScores.click()
  await expect(automaticBoosts).toBeHidden()
  const plusTwo = page.getByRole('group', { name: /^Характеристика \+2/ })
  const plusOne = page.getByRole('group', { name: /^Характеристика \+1/ })
  await plusTwo.getByRole('button', { name: 'Сила', exact: true }).click()
  await expect(plusOne.getByRole('button', { name: 'Сила', exact: true })).toHaveCount(0)
  await plusOne.getByRole('button', { name: 'Телосложение', exact: true }).click()
  await expect(score('Сила')).toHaveText('10')
  await expect(score('Ловкость')).toHaveText('8')
  await expect(score('Телосложение')).toHaveText('9')
})
