import { describe, expect, it } from 'vitest'
import { createDraft, derive } from '../src/rules'
import { attunedLayout, buildPdfModel, spellcastingModifier, splitEquipment } from '../src/pdf/model'
import { loadPdfDescriptions } from '../src/pdf/descriptions'
import {
  defaultPdfExportOptions,
  hasReferenceContent,
  selectIncludedReference,
} from '../src/pdf/reference-sheet'

function buildCharacter(edition: '2014' | '2024', classId: string, level: number) {
  const draft = createDraft(edition)
  Object.assign(draft, {
    target: level,
    name: 'Торин Каменорез',
    species: 'dwarf',
    background: edition === '2014' ? 'acolyte' : 'soldier',
    base: [15, 14, 13, 12, 10, 8],
  })
  draft.levels = Array.from({ length: level }, () => ({
    classId,
    choices: {} as Record<string, string[]>,
  }))
  for (let pass = 0; pass < 200; pass++) {
    const sheet = derive(draft)
    const pending = Object.entries(sheet.choices)
      .sort(([a], [b]) => Number(a) - Number(b))
      .flatMap(([step, choices]) => choices.map((choice) => ({ step: Number(step), choice })))
      .find(({ choice }) => !choice.optional && choice.value.length < choice.count)
    if (!pending) break
    const { step, choice } = pending
    const value = [
      ...choice.value,
      ...choice.options.filter((option) => !choice.value.includes(option.id)).map((option) => option.id),
    ].slice(0, choice.count)
    const settings = step <= 0 ? draft.origin : draft.levels[step - 1].choices
    settings[choice.id] = value
  }
  return { draft, sheet: derive(draft) }
}

describe('PDF export model & reference filtering', () => {
  it('builds complete PDF model for 2014 and 2024 characters', () => {
    for (const edition of ['2014', '2024'] as const) {
      const { draft, sheet } = buildCharacter(edition, 'wizard', 3)
      const model = buildPdfModel(draft, sheet)
      expect(model.name).toBe('Торин Каменорез')
      expect(model.edition).toBe(edition)
      expect(model.abilities).toHaveLength(6)
      expect(model.skillsAlphabetical).toHaveLength(18)
      expect(model.hasMagic).toBe(true)
      expect(model.spells.length).toBeGreaterThan(0)
      expect(model.slots[0]).toBeGreaterThan(0)
    }
  })

  it('считает модификатор заклинательной характеристики без бонуса предмета к Сл', () => {
    const { draft } = buildCharacter('2024', 'warlock', 3)
    draft.bonusGear=[{id:'rod-of-the-pact-keeper',quantity:1}]
    draft.activeMagic=['rod-of-the-pact-keeper']
    draft.heldMagic=['rod-of-the-pact-keeper']
    draft.magicItemBonuses={'rod-of-the-pact-keeper':2}
    const model=buildPdfModel(draft,derive(draft))
    const source=model.magicSources[0]
    const ability=model.abilities.find(entry=>entry.id===source.ability)!
    expect(spellcastingModifier(source,model.abilities)).toBe(ability.signedMod)
  })

  it('defaults export options to character edition with all reference sections enabled', () => {
    const opts14 = defaultPdfExportOptions('2014')
    expect(opts14.templateEdition).toBe('2014')
    expect(opts14.includeReference).toBe(true)
    expect(opts14.includeCombatNotes).toBe(true)
    expect(opts14.includeOverflowBio).toBe(true)

    const opts24 = defaultPdfExportOptions('2024')
    expect(opts24.templateEdition).toBe('2024')
  })

  it('loads descriptions with unique keys and filters selected reference items cleanly', async () => {
    const { draft, sheet } = buildCharacter('2024', 'wizard', 2)
    const model = buildPdfModel(draft, sheet)
    const details = await loadPdfDescriptions('2024', sheet, async () => ({}))

    expect(details.features.length).toBeGreaterThan(0)
    expect(details.spells.length).toBeGreaterThan(0)
    const keys = [
      ...details.features.map((f) => f.key),
      ...details.spells.map((s) => s.key),
      ...details.items.map((i) => i.key),
    ]
    expect(new Set(keys).size).toBe(keys.length)

    const allOn = defaultPdfExportOptions('2024')
    expect(hasReferenceContent(model, details, allOn)).toBe(true)

    const firstFeatureKey = details.features[0].key
    const partial = selectIncludedReference(model, details, {
      ...allOn,
      includeCombatNotes: false,
      includeOverflowBio: false,
      includedKeys: new Set([firstFeatureKey]),
    })
    expect(partial.features.map((f) => f.key)).toEqual([firstFeatureKey])
    expect(partial.spells).toHaveLength(0)
    expect(partial.items).toHaveLength(0)
    expect(partial.combatNotes).toHaveLength(0)
    expect(partial.bio).toHaveLength(0)

    const allOff = { ...allOn, includeReference: false }
    expect(hasReferenceContent(model, details, allOff)).toBe(false)
  })

  it('prefers exact per-trait species text over the whole species description', async () => {
    const { sheet } = buildCharacter('2024', 'wizard', 1)
    const loader = async (_edition: string, section: string) =>
      section === 'species'
        ? {
            'species/dwarf': 'Общее описание вида.',
            'species/dwarf/Тёмное зрение': 'У вас есть тёмное зрение дальностью 120 футов.',
          }
        : {}
    const details = await loadPdfDescriptions('2024', sheet, loader as never)
    const darkvision = details.features.find((feature) => feature.name === 'Тёмное зрение')
    expect(darkvision?.description).toBe('У вас есть тёмное зрение дальностью 120 футов.')
    expect(darkvision?.fields).toEqual([])
  })
})


describe('второй раунд аудита: PDF', () => {
  it('делит снаряжение 2014 по 18 позиций без потерь', () => {
    const lines=Array.from({length:20},(_,index)=>'• Предмет '+index)
    const [first,rest]=splitEquipment(lines)
    expect(first).toEqual(lines.slice(0,18))
    expect(rest).toEqual(lines.slice(18))
  })

  it('выносит скорости лазания и плавания в боевые заметки PDF', () => {
    const {draft,sheet}=buildCharacter('2024','ranger',6)
    const model=buildPdfModel(draft,sheet)
    expect(model.combatNotes.some(([label])=>label==='Скорость лазания')).toBe(true)
    expect(model.combatNotes.some(([label])=>label==='Скорость плавания')).toBe(true)
  })

  it('раскладывает больше трёх настроенных предметов', () => {
    expect(attunedLayout(['a','b','c','d','e'])).toEqual({slots:['a','b','c'],extra:['d','e']})
  })
})
