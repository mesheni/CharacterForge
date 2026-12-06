import { describe, expect, it, vi } from 'vitest'
import { createDraft, derive } from '../src/rules'
import { attackOverflowNotes, attunedLayout, buildPdfModel, hasMaterialComponent, preparedSpellRows, rollNoteText, shortCastingTime, spellcastingModifier, splitEquipment } from '../src/pdf/model'
import { defaultSectionLoader, loadPdfDescriptions } from '../src/pdf/descriptions'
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
  it('делит снаряжение 2014 по бюджету символов и строк без потерь и дублей', () => {
    const rows=(lines:string[])=>lines.reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/32)),0)
    const short=Array.from({length:20},(_,index)=>'• Предмет '+index)
    const [firstShort,restShort]=splitEquipment(short)
    expect(firstShort).toEqual(short)
    expect(restShort).toEqual([])
    const long=Array.from({length:30},(_,index)=>'• Очень длинный предмет с названием номер '+index)
    const [first,rest]=splitEquipment(long)
    expect([...first,...rest]).toEqual(long)
    expect(first.length).toBeGreaterThan(0)
    expect(rest.length).toBeGreaterThan(0)
    expect(first.join('\n').length).toBeLessThanOrEqual(520)
    expect(rows(first)).toBeLessThanOrEqual(20)
  })

  it('помечает взаимную отмену преимущества и помехи', () => {
    expect(rollNoteText(true,false)).toBe('преимущество')
    expect(rollNoteText(false,true)).toBe('помеха')
    expect(rollNoteText(true,true)).toBe('преимущество и помеха отменяют друг друга')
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

describe('правки аудита: PDF', () => {
  it('распознаёт материальный компонент в локализованной строке', () => {
    expect(hasMaterialComponent({components:'В, C, М (комок гуано)'})).toBe(true)
    expect(hasMaterialComponent({components:'V, S, M (a bit of fleece)'})).toBe(true)
    expect(hasMaterialComponent({components:'В, C'})).toBe(false)
    expect(hasMaterialComponent({text:'Components: V, S, M (x) Duration: 1'})).toBe(true)
  })

  it('печатает на бланке 2024 только подготовленные заклинания и не больше 30 строк', () => {
    const spell=(id:string,prepared:boolean)=>(
      {id,level:1,name:id,prepared,status:prepared?'Подготовлено':'В книге',casting:'',range:'',concentration:false,ritual:false,material:false,sources:[]}
    )
    const rows=preparedSpellRows([spell('book',false),...Array.from({length:31},(_,index)=>spell('prepared-'+index,true))])
    expect(rows).toHaveLength(30)
    expect(rows.every(row=>row.prepared)).toBe(true)
  })

  it('выносит магию договора в заметки PDF 2024', () => {
    const {draft,sheet}=buildCharacter('2024','warlock',3)
    const model=buildPdfModel(draft,sheet)
    expect(model.combatNotes.some(([label,value])=>label==='Магия договора'&&value.includes('2'))).toBe(true)
  })

  it('выносит преимущество инициативы Чемпиона в заметки PDF', () => {
    const {draft,sheet}=buildCharacter('2024','fighter',3)
    const model=buildPdfModel(draft,sheet)
    expect(model.combatNotes.some(([label,value])=>label==='Инициатива'&&value.includes('преимущество'))).toBe(true)
  })

  it('выносит преимущество навыков в заметки PDF', () => {
    const {draft,sheet}=buildCharacter('2024','fighter',3)
    const model=buildPdfModel(draft,sheet)
    expect(model.combatNotes.some(([label,value])=>label==='Проверки и спасброски'&&value.includes('Атлетика'))).toBe(true)
  })

  it('сокращает русские и английские значения времени сотворения', () => {
    expect(shortCastingTime({casting:'Бонусное действие'})).toBe('БД')
    expect(shortCastingTime({casting:'Реакция, совершаемая вами, когда по вам попадают'})).toBe('Реакция')
    expect(shortCastingTime({casting:'Действие'})).toBe('Действ.')
    expect(shortCastingTime({casting:'1 минута или Ритуал'})).toBe('1 мин.')
    expect(shortCastingTime({casting:'10 минут'})).toBe('10 мин.')
    expect(shortCastingTime({casting:'8 часов'})).toBe('8 ч.')
    expect(shortCastingTime({casting:'1 bonus action'})).toBe('БД')
    expect(shortCastingTime({casting:'Reaction, which you take when hit'})).toBe('Реакция')
    expect(shortCastingTime({casting:'1 action'})).toBe('Действ.')
    expect(shortCastingTime({casting:'1 minute or Ritual'})).toBe('1 мин.')
    expect(shortCastingTime({casting:'10 minutes'})).toBe('10 мин.')
    expect(shortCastingTime({casting:'8 hours'})).toBe('8 ч.')
  })

  it('не теряет атаки сверх шести строк бланка 2024', () => {
    const attacks=Array.from({length:8},(_,index)=>({name:'Атака '+index,bonus:'+'+index,damage:'1d6',notes:''}))
    expect(attackOverflowNotes(attacks,6)).toEqual(['Атака 6: +6, 1d6','Атака 7: +7, 1d6'])
  })

  it('не теряет остальные описания, если одна секция не загрузилась', async () => {
    const {sheet}=buildCharacter('2024','wizard',2)
    const details=await loadPdfDescriptions('2024',sheet, async (_edition, section)=>{
      if(section==='items') throw new Error('offline')
      return {}
    })
    expect(details.features.length).toBeGreaterThan(0)
    expect(details.spells.length).toBeGreaterThan(0)
  })

  it('не кэширует неудачную загрузку описаний на всю сессию', async () => {
    const fetchMock=vi.fn()
      .mockResolvedValueOnce({ok:false})
      .mockResolvedValueOnce({ok:true,json:async()=>({key:'value'})})
    vi.stubGlobal('fetch',fetchMock)
    try{
      await expect(defaultSectionLoader('2024','items')).rejects.toThrow()
      await expect(defaultSectionLoader('2024','items')).resolves.toEqual({key:'value'})
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
