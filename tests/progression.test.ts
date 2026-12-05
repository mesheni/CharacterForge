import { describe, expect, it } from 'vitest'
import { rewardQuantity, rewardQuantityValid } from '../src/progression'
import { catalogFor } from '../src/catalog'
import { catalogPrice, progressionTotals, recordProgression, type JournalAction } from '../src/progression'
import { createDraft, derive } from '../src/rules'

const purchase = {
  kind: 'purchase', id: 'market-1', at: 100,
  item: { id: 'dagger', name: 'Кинжал', quantity: 3 }, unitCopper: 125,
} satisfies JournalAction

const event = {
  kind: 'event', id: 'event-1', at: 300, title: '  Находка в пути  ',
  copper: 175, items: [{ id: 'torch', quantity: 2 }],
} satisfies JournalAction

describe('цены в медных монетах', () => {
  it.each([
    [2.35, 235], [0, 0], ['7 cp', 7], ['3 sp', 30], ['2 ep', 100],
    ['  1,250.5 GP  ', 125050], ['2 pp', 2000],
  ])('разбирает %s как %i мм', (cost, copper) => {
    expect(catalogPrice(cost)).toBe(copper)
  })

  it.each([undefined, '', '—', '5', '5 gp each', '1,20 gp', '-1 gp', '0.5 cp', 0.001, -1, Infinity, NaN])(
    'отклоняет неподдерживаемую цену %s', (cost) => {
      expect(catalogPrice(cost)).toBeNull()
    },
  )
})

describe('журнал прогресса', () => {
  it('списывает согласованную цену за каждую единицу, а не цену каталога', () => {
    const dagger = catalogFor('2024').items.find(item => item.id === purchase.item.id)
    expect(catalogPrice(dagger?.cost)).toBe(200)
    const progress = recordProgression(undefined, purchase, 375)

    expect(progress.journal).toEqual([{
      kind: 'purchase', id: purchase.id, at: purchase.at, title: 'Кинжал',
      copper: 375, items: [purchase.item], lots: 3, unitCopper: 125,
    }])
    expect(progressionTotals(progress)).toEqual({ copper: -375, items: [purchase.item] })
  })

  it('списывает цену за два лота и начисляет полное количество предметов', () => {
    const arrows = { id: 'arrow', name: 'Стрела', quantity: 40 }
    const progress = recordProgression(undefined, { ...purchase, item: arrows, lots: 2, unitCopper: 75 }, 150)

    expect(progress.journal).toEqual([{
      kind: 'purchase', id: purchase.id, at: purchase.at, title: 'Стрела',
      copper: 150, items: [arrows], lots: 2, unitCopper: 75,
    }])
    expect(progressionTotals(progress)).toEqual({ copper: -150, items: [arrows] })
  })

  it('не добавляет ни покупку, ни предметы при нехватке одной медной монеты', () => {
    const before = recordProgression(undefined, event, 0)
    const after = recordProgression(before, purchase, 374)

    expect(after).toEqual(before)
    expect(after.journal.map(entry => entry.id)).toEqual([event.id])
    expect(progressionTotals(after)).toEqual({ copper: 175, items: event.items })
  })

  it('начисляет награду только за открытый квест и только один раз', () => {
    const start = { kind: 'start-quest', id: 'quest-1', title: '  Пропавший обоз  ' } as const
    const completion = {
      kind: 'quest', id: start.id, at: 200, copper: 240,
      items: [{ id: 'rope', quantity: 1 }],
    } satisfies JournalAction
    expect(recordProgression(undefined, completion, 0)).toEqual({ quests: [], journal: [] })

    const open = recordProgression(undefined, start, 0)
    expect(recordProgression(open, { ...event, id: start.id }, 0)).toEqual(open)
    const done = recordProgression(open, completion, 0)

    expect(open).toEqual({ quests: [{ id: start.id, title: 'Пропавший обоз' }], journal: [] })
    expect(done.quests).toEqual([])
    expect(done.journal).toEqual([{ ...completion, title: 'Пропавший обоз' }])
    expect(progressionTotals(done)).toEqual({ copper: 240, items: completion.items })
    expect(recordProgression(done, { ...completion, at: 201 }, 240)).toEqual(done)
  })

  it('записывает событие и начисляет его деньги и предметы без квеста', () => {
    const progress = recordProgression(undefined, event, 0)

    expect(progress).toEqual({ quests: [], journal: [{ ...event, title: 'Находка в пути' }] })
    expect(progressionTotals(progress)).toEqual({ copper: 175, items: event.items })
    expect(recordProgression(progress, { ...event, at: 301 }, 175)).toEqual(progress)
  })
})

describe('derive с журналом прогресса', () => {
  it('совмещает стартовое снаряжение и деньги со старыми полями и журналом, не меняя черновик', () => {
    const legacy = {
      ...createDraft('2024'), name: 'Герой', levels: [{ classId: 'fighter', choices: {} }],
      bonusGear: [{ id: 'javelin', quantity: 2 }, { id: 'custom-token', name: 'Жетон', quantity: 1, price: 2.35 }],
      bonusGold: 10, spentGold: 2.35, otherCoins: { cp: 7, sp: 6, ep: 5, pp: 4 },
    }
    const legacySheet = derive(legacy)
    expect(legacySheet.gold).toBeCloseTo(11.65) // 4 из набора класса + 10 − 2,35
    expect(legacySheet.items.find(item => item.id === 'javelin')?.quantity).toBe(10)

    const reward = recordProgression(undefined, event, 1165)
    const progression = recordProgression(reward, {
      ...purchase, item: { id: 'javelin', name: 'Дротик', quantity: 3 }, unitCopper: 40,
    }, 1340)
    const draft = { ...legacy, progression }
    const before = structuredClone(draft)
    const sheet = derive(draft)

    expect(sheet.gold).toBe(12.2) // 11,65 + 1,75 − 3 × 0,40
    expect(sheet.items.filter(item => item.id === 'javelin')).toEqual([{ id: 'javelin', name: 'Дротик', quantity: 13 }])
    expect(sheet.items.find(item => item.id === 'torch')?.quantity).toBe((legacySheet.items.find(item => item.id === 'torch')?.quantity ?? 0) + 2)
    expect(sheet.items.find(item => item.id === 'custom-token')).toEqual(legacy.bonusGear[1])
    expect(draft).toEqual(before)
  })

  it('сообщает об отрицательном балансе, если после покупки уменьшилось доступное золото', () => {
    const progression = recordProgression(undefined, purchase, 375)
    const sheet = derive({ ...createDraft('2024'), bonusGold: 3.74, progression })

    expect(sheet.gold).toBe(0)
    expect(sheet.issues).toContainEqual({ step: 2, message: 'Покупки превышают доступное золото' })
  })
})

describe('размер набора в награде', () => {
  it('умножает количество на размер набора, как в магазине', () => {
    expect(rewardQuantity(20, 1)).toBe(20)
    expect(rewardQuantity(1, 3)).toBe(3)
    expect(rewardQuantity(undefined, 2)).toBe(2)
  })

  it('не пропускает награду, где наборы дают больше 999 предметов', () => {
    expect(rewardQuantityValid(20, 49)).toBe(true)
    expect(rewardQuantityValid(20, 50)).toBe(false)
    expect(rewardQuantityValid(50, 19)).toBe(true)
    expect(rewardQuantityValid(50, 20)).toBe(false)
    expect(rewardQuantityValid(undefined, 999)).toBe(true)
    expect(rewardQuantityValid(undefined, 1000)).toBe(false)
  })
})
