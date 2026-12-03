import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { catalogFor, hasSpeciesContent } from '../src/catalog'
import { reference } from '../src/reference'

type Edition = '2014' | '2024'
const editions: Edition[] = ['2014', '2024']
const traitTexts = (edition: Edition) =>
  JSON.parse(readFileSync(new URL(`../public/reference-details/${edition}/species-traits.json`, import.meta.url), 'utf8')) as Record<string, string>
const keyFor = (species: string, trait: string) => `species/${species}/${trait}`

// Описания черт видов ищутся по ключу species/<вид>/<черта> (detail-dialog.tsx,
// pdf/descriptions.ts). Инвариант проверяем в обе стороны: иначе опечатка в
// переименовании молча роняет карточку в старый разбор по заголовкам, а лишний
// ключ остаётся мёртвым грузом после чисток каталога.
describe('справочник черт видов', () => {
  for (const edition of editions) {
    it(`${edition}: каждой черте каталога соответствует текст`, () => {
      const texts = traitTexts(edition)
      const missing: string[] = []
      for (const species of reference[edition].species)
        for (const trait of species.traits ?? [])
          if (!texts[keyFor(species.id, trait)]) missing.push(keyFor(species.id, trait))
      expect(missing).toEqual([])
    })

    it(`${edition}: каждый текст используется чертой каталога`, () => {
      const used = new Set(reference[edition].species.flatMap(species => (species.traits ?? []).map(trait => keyFor(species.id, trait))))
      const dead = Object.keys(traitTexts(edition)).filter(key => !used.has(key))
      expect(dead).toEqual([])
    })

    it(`${edition}: тексты черт не пустые`, () => {
      const empty = Object.entries(traitTexts(edition)).filter(([, text]) => !String(text).trim()).map(([key]) => key)
      expect(empty).toEqual([])
    })
  }
})

// Заглушки каталога (unofficial-виды без черт, бонусов и прочей механики) не должны
// попадать в конструктор: иначе пользователь выбирает авена и получает персонажа
// без полёта и без единой черты. В справочнике они остаются.
describe('виды без механик не предлагаются в конструкторе', () => {
  for (const edition of editions) {
    it(`${edition}: в каталоге нет видов без черт и механик`, () => {
      const cards = new Map(reference[edition].species.map(species => [species.id, species]))
      const empty = catalogFor(edition, 'all').species.filter(species => {
        const card = cards.get(species.id)
        return !card || !hasSpeciesContent(card)
      })
      expect(empty.map(species => species.id)).toEqual([])
    })

    it(`${edition}: скрыты ровно те виды, у которых нет механик`, () => {
      const listed = new Set(catalogFor(edition, 'all').species.map(species => species.id))
      const hidden = reference[edition].species.filter(species => !hasSpeciesContent(species)).map(species => species.id)
      expect(hidden.filter(id => listed.has(id))).toEqual([])
      // Справочник по-прежнему знает про все виды, включая скрытые из конструктора.
      expect(reference[edition].species.length).toBeGreaterThanOrEqual(listed.size)
    })
  }

  it('оставляет в выборе виды с механикой без списка черт', () => {
    const ids = new Set(catalogFor('2014', 'all').species.map(species => species.id))
    expect(ids.has('aven')).toBe(false)
    expect(ids.has('glitchling')).toBe(false)
    for (const id of ['human', 'human-variant', 'changeling', 'dwarf']) expect(ids.has(id)).toBe(true)
    expect(reference['2014'].species.some(species => species.id === 'aven')).toBe(true)
  })
})
