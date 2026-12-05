import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { createDraft, derive, type Draft } from '../src/rules'
import { buildLss, lssDarkvisionRange, lssSpellRef, lssWeaponDamageType } from '../src/lss'
import slugs14 from '../src/data/lss-spell-slugs-2014.json'
import slugs24 from '../src/data/lss-spell-slugs-2024.json'

const lssSkills = ['athletics', 'acrobatics', 'sleight of hand', 'stealth', 'arcana', 'history', 'investigation', 'nature', 'religion', 'animal handling', 'insight', 'medicine', 'perception', 'survival', 'deception', 'intimidation', 'performance', 'persuasion']

function character(edition: '2014' | '2024', classId: string, level: number, multiclass?: string) {
  const draft = createDraft(edition)
  Object.assign(draft, { target: level, name: 'Лира Тень', species: 'dwarf', background: edition === '2014' ? 'acolyte' : 'soldier', base: [15, 14, 13, 12, 10, 8] })
  draft.levels = Array.from({ length: level }, (_, index) => ({ classId: multiclass && index >= 5 ? multiclass : classId, choices: {} as Record<string, string[]> }))
  for (let pass = 0; pass < 200; pass++) {
    const sheet = derive(draft)
    const pending = Object.entries(sheet.choices).sort(([a], [b]) => Number(a) - Number(b)).flatMap(([step, choices]) => choices.map(choice => ({ step: Number(step), choice }))).find(({ choice }) => !choice.optional && choice.value.length < choice.count)
    if (!pending) break
    const { step, choice } = pending
    const value = [...choice.value, ...choice.options.filter(option => !choice.value.includes(option.id)).map(option => option.id)].slice(0, choice.count)
    if (value.length !== choice.count) throw new Error('Недостаточно вариантов: ' + choice.name)
    const settings = step <= 0 ? draft.origin : draft.levels[step - 1].choices
    settings[choice.id] = value
  }
  return { draft, sheet: derive(draft) }
}

function payload(draft: Draft, sheet: ReturnType<typeof derive>) {
  const wrapper = buildLss(draft, sheet)
  return { wrapper, data: JSON.parse(wrapper.data as string) as Record<string, any> }
}

describe('хелперы LSS', () => {
  it('находит слаг заклинания 2014 с «/» в имени', () => {
    expect(lssSpellRef('2014',{id:'blindness-deafness',name:'Blindness/Deafness'})).toBe(slugs14['blindness-or-deafness'])
    expect(lssSpellRef('2014',{id:'enlarge-reduce',name:'Enlarge/Reduce'})).toBe(slugs14['enlarge-or-reduce'])
    expect(lssSpellRef('2014',{id:'antipathy-sympathy',name:'Antipathy/Sympathy'})).toBe(slugs14['antipathy-or-sympathy'])
  })

  it('учитывает редакцию в дальности тёмного зрения', () => {
    expect(lssDarkvisionRange('2014','orc',undefined,[{name:'Тёмное зрение'}])).toBe(60)
    expect(lssDarkvisionRange('2014','duergar',undefined,[{name:'Тёмное зрение'}])).toBe(120)
    expect(lssDarkvisionRange('2014','deep-gnome',undefined,[{name:'Тёмное зрение'}])).toBe(120)
    expect(lssDarkvisionRange('2024','dwarf',undefined,[{name:'Тёмное зрение'}])).toBe(120)
    expect(lssDarkvisionRange('2014','dwarf',undefined,[{name:'Тёмное зрение 60 фт.'}])).toBe(60)
  })

  it('выводит тип урона оружия из referenceStats', () => {
    expect(lssWeaponDamageType({damage:'1d8',referenceStats:{damage:'1d8 Slashing'}})).toBe('slashing')
    expect(lssWeaponDamageType({damage:'1d8 Slashing'})).toBe('slashing')
    expect(lssWeaponDamageType({damage:'1d6'})).toBeUndefined()
  })
})

describe('экспорт в Long Story Short', () => {
  it('раскладывает способности, особенности вида и черты по блокам и сворачивает описания', () => {
    const {draft}=character('2024','warlock',1)
    draft.customRules={features:'Правило кампании',proficiencies:'',hp:0,ac:0,speed:0,initiative:0}
    const {data}=payload(draft,derive(draft))
    const traits=data.text.traits.value.data.content
    const traitsJson=JSON.stringify(traits)
    expect(traits).toContainEqual(expect.objectContaining({type:'spoiler',attrs:{open:false},content:[
      expect.objectContaining({type:'spoilerSummary',content:[expect.objectContaining({text:expect.stringContaining('Магия договора')})]}),
      expect.objectContaining({type:'spoilerContent'}),
    ]}))
    expect(traitsJson).not.toMatch(/Дварфийская крепость|Свирепый атакующий|Правило кампании/u)
    expect(JSON.stringify(data.text.features)).toContain('Дварфийская крепость')
    expect(JSON.stringify(data.text.feats)).toContain('Свирепый атакующий')
    expect(JSON.stringify(data.text['notes-2'])).toContain('Правило кампании')
  })

  it('передаёт инициативу, преимущества, спасброски и точность оружия через bonuses', () => {
    const {draft}=character('2024','fighter',3)
    draft.customRules={hp:0,ac:0,speed:0,initiative:2,features:'',proficiencies:''}
    draft.bonusGear.push({id:'ring-of-protection',quantity:1},{id:'scimitar-of-speed',quantity:1})
    draft.activeMagic=['ring-of-protection','scimitar-of-speed']
    const sheet=derive(draft)
    const {data}=payload(draft,sheet)
    const weapon=data.weaponsList.find((row:{name:{value:string}})=>row.name.value==='Скимитар скорости')
    expect(data.bonuses).toEqual(expect.arrayContaining([
      expect.objectContaining({target:'initiative',mode:'add',value:2}),
      expect.objectContaining({target:'save.str',mode:'add',value:1}),
      expect.objectContaining({target:`weapon.${weapon.id}.attack`,mode:'add',value:2}),
    ]))
  })

  it('сохраняет модификатор урона, даже если его сумма с бонусом оружия равна нулю', () => {
    const {draft}=character('2024','fighter',1)
    draft.base=[6,6,13,12,10,8]
    draft.origin={}
    draft.bonusGear.push({id:'scimitar-of-speed',quantity:1})
    draft.activeMagic=['scimitar-of-speed']
    const sheet=derive(draft)
    const weapon=payload(draft,sheet).data.weaponsList.find((row:{name:{value:string}})=>row.name.value==='Скимитар скорости')
    expect(sheet.attacks.find(row=>row.id==='scimitar-of-speed')?.damage).toBe('1d6')
    expect(weapon.dmg.value).toBe('1к6+2+[STR]')
  })

  it('сохраняет частичное восстановление Второго дыхания и помещает ресурс в абзац', () => {
    const {draft,sheet}=character('2024','fighter',5)
    const {data}=payload(draft,sheet)
    const counter=Object.values(data.resources).find((resource:any)=>resource.name==='Второе дыхание') as any
    expect(counter).toMatchObject({isShortRest:true,isLongRest:true,shortRestRegain:'1'})
    expect(data.text.traits.value.data.content).toContainEqual({type:'paragraph',content:[{type:'resource',attrs:{id:counter.id,textName:'traits'}}]})
  })

  it('сохраняет заклинания волшебника только в книге, пока они не подготовлены', () => {
    const {draft,sheet}=character('2024','wizard',5)
    const bookOnly=sheet.magic.flatMap(source=>source.spells).find(({spell,status})=>status==='В книге'&&Object.hasOwn(slugs24,spell.id))!
    expect(bookOnly).toBeDefined()
    const {wrapper}=payload(draft,sheet)
    expect(wrapper.spells.book.filter(ref=>!wrapper.spells.prepared.includes(ref)).length).toBeGreaterThan(0)
  })

  it('передаёт бонус жезла к обоим параметрам магии колдуна', () => {
    const {draft}=character('2024','warlock',5)
    draft.bonusGear.push({id:'rod-of-the-pact-keeper-2',quantity:1})
    draft.activeMagic=['rod-of-the-pact-keeper-2']
    draft.heldMagic=draft.activeMagic
    const {data}=payload(draft,derive(draft))
    expect(data.bonuses).toEqual(expect.arrayContaining([
      expect.objectContaining({target:'spellDC',mode:'add',value:2}),
      expect.objectContaining({target:'spellAttack',mode:'add',value:2}),
    ]))
  })

  it('назначает характеристику заклинанию второго класса и не распространяет бонус жезла на него', () => {
    const draft=createDraft('2024')
    Object.assign(draft,{target:2,name:'Проверка мультикласса',base:[8,12,10,15,13,14]})
    draft.levels=[{classId:'warlock',choices:{cantrips:['eldritch-blast']}},{classId:'wizard',choices:{cantrips:['fire-bolt']}}]
    draft.bonusGear=[{id:'rod-of-the-pact-keeper-2',quantity:1}]
    draft.activeMagic=draft.heldMagic=['rod-of-the-pact-keeper-2']
    const {wrapper,data}=payload(draft,derive(draft))
    expect(wrapper.spells.prepared).toEqual(expect.arrayContaining([slugs24['eldritch-blast'],slugs24['fire-bolt']]))
    expect(data.spellsInfo.base.code).toBe('cha')
    expect(data.spellsInfo.abilities).toMatchObject({[slugs24['fire-bolt']]:'int'})
    expect(data.bonuses).not.toEqual(expect.arrayContaining([expect.objectContaining({target:'spellDC',value:2})]))
    expect(JSON.stringify(data.text['notes-1'])).toContain('Колдун: Сл 14')
  })

  it('привязывает Арканум к отдельному ресурсу и не расходует ячейки', () => {
    const {draft,sheet}=character('2024','warlock',11)
    const spells=sheet.magic.find(source=>source.id==='warlock')!.spells
    const arcanum=spells.find(entry=>entry.status.includes('Арканум'))!
    const id=slugs24[arcanum.spell.id as keyof typeof slugs24]
    expect(id).toBeTruthy()
    const {wrapper,data}=payload(draft,sheet)
    expect(wrapper.spells.slotless).toContain(id)
    expect(data.resources[data.spellsInfo.charges[id]]).toMatchObject({max:1,current:1,isLongRest:true,isShortRest:false})
  })

  it('переносит портрет JPEG и дополнительные кости урона оружия', () => {
    const {draft}=character('2024','fighter',1)
    draft.portrait='data:image/jpeg;base64,/9j/2Q=='
    draft.options.content='all'
    draft.bonusGear.push({id:'grave-reaper',quantity:1})
    draft.activeMagic=['grave-reaper']
    const {data}=payload(draft,derive(draft))
    expect(data.avatar).toEqual({jpeg:draft.portrait})
    expect(data.weaponsList.some((row:{dmg:{value:string}})=>row.dmg.value.includes('+ 2к8 некротический'))).toBe(true)
  })

  it('собирает документ формата Long Story Short для волшебника 2024', () => {
    const { draft, sheet } = character('2024', 'wizard', 5)
    expect(sheet.ready).toBe(true)
    expect(sheet.issues).toEqual([])
    const { wrapper, data } = payload(draft, sheet)
    if (process.env.LSS_SAMPLE) writeFileSync(process.env.LSS_SAMPLE, JSON.stringify(data, null, 2))

    expect(wrapper).toMatchObject({ jsonType: 'character', version: '2', edition: '2024', sheetEdition: '2024' })
    expect(typeof wrapper.data).toBe('string')
    expect(wrapper.spells).toMatchObject({ mode: 'cards' })
    expect(wrapper.disabledBlocks).toEqual({ 'info-left': [], 'info-right': [], 'subinfo-left': [], 'subinfo-right': [], 'notes-left': [], 'notes-right': [] })

    expect(data.name).toEqual({ value: 'Лира Тень' })
    for (const field of ['charClass', 'charSubclass', 'level', 'background', 'playerName', 'race', 'alignment', 'experience']) expect(data.info[field]).toBeDefined()
    expect(data.info.level.value).toBe(5)
    expect(data.info.charClass.id).toBe('wizard')
    expect(data.info.charClass.value).toBe('Волшебник')
    expect(data.info.size.value).toBe('medium')
    expect(Object.keys(data.stats).sort()).toEqual(['cha', 'con', 'dex', 'int', 'str', 'wis'])
    expect(Object.keys(data.saves).sort()).toEqual(['cha', 'con', 'dex', 'int', 'str', 'wis'])
    expect(Object.keys(data.skills).sort()).toEqual([...lssSkills].sort())
    expect(data.skills['sleight of hand']).toMatchObject({ name: 'sleight of hand', baseStat: 'dex' })
    expect(data.skills['animal handling']).toMatchObject({ name: 'animal handling', baseStat: 'wis' })

    expect(data.vitality['hp-max'].value).toBe(sheet.hp)
    expect(data.vitality['hit-die'].value).toBe('d6')
    expect(data.vitality.initiative).toEqual({ value: null })
    expect(data.vitality.speed.value).toBe(String(sheet.speed))
    expect(data.spellsInfo.base.code).toBe('int')
    expect(data.spellsInfo.available.classes).toContain('wizard')

    const prepared = wrapper.spells.prepared as string[]
    const book = wrapper.spells.book as string[]
    expect(prepared.length).toBeGreaterThan(0)
    for (const id of [...prepared,...book]) expect(Object.values(slugs24)).toContain(id)
    expect(Object.keys(data.spells).every(key => /^slots-[1-9]$/.test(key))).toBe(true)

    expect(data.weaponsList.length).toBeGreaterThan(0)
    expect(new Set(data.weaponsList.map((weapon: { id: string }) => weapon.id)).size).toBe(data.weaponsList.length)
    for (const weapon of data.weaponsList) {
      expect(['str', 'dex', 'con', 'int', 'wis', 'cha', 'none']).toContain(weapon.ability)
      expect(typeof weapon.isProf).toBe('boolean')
      expect(weapon.dmg.value).not.toMatch(/\d+d\d+/i)
    }

    for (const block of Object.values(data.text) as { value: { data: { content: { type: string }[] } } }[]) {
      for (const node of block.value.data.content) expect(['paragraph', 'spoiler']).toContain(node.type)
    }
    for (const resource of Object.values(data.resources) as { id: string; location: string }[]) {
      const nodes = data.text[resource.location].value.data.content.flatMap((node:any)=>node.content)
      expect(nodes.some((node: { type: string; attrs?: { id: string } }) => node.type === 'resource' && node.attrs?.id === resource.id)).toBe(true)
    }
    expect(data.prof).toMatchObject({ 'armor-light': { value: false }, 'weapon-simple': { value: true } })
  })

  it('переносит доспех, щит и pact-ячейки по схеме Long Story Short', () => {
    const fighter = character('2024', 'fighter', 5)
    fighter.draft.bonusGear = [{ id: 'shield', quantity: 1 }]
    fighter.sheet = derive(fighter.draft)
    expect(fighter.sheet.ready).toBe(true)
    const { data } = payload(fighter.draft, fighter.sheet)
    if (process.env.LSS_SAMPLE) writeFileSync(process.env.LSS_SAMPLE + '.fighter', JSON.stringify(data, null, 2))
    expect(fighter.sheet.shieldEquipped).toBe(true)
    expect(data.vitality.shield).toEqual({ value: true, mod: String(fighter.sheet.shieldBonus) })
    expect(data.vitality.ac.value).toBe(String(fighter.sheet.armor - fighter.sheet.shieldBonus))
    expect(data.vitality['hit-die'].value).toBe('d10')
    expect(data.prof['armor-heavy'].value).toBe(true)
    expect(data.attunementsList).toEqual([])

    const warlock = character('2024', 'warlock', 5)
    expect(warlock.sheet.pact).toBeTruthy()
    expect(payload(warlock.draft, warlock.sheet).data.spellsPact).toEqual({ ['slots-' + warlock.sheet.pact!.level]: { value: warlock.sheet.pact!.count, filled: 0 } })
  })

  it('описывает мультикласс кубиками хитов и общим уровнем', () => {
    const { draft, sheet } = character('2024', 'fighter', 8, 'rogue')
    expect(sheet.ready).toBe(true)
    expect(sheet.issues).toEqual([])
    const { data } = payload(draft, sheet)
    if (process.env.LSS_SAMPLE) writeFileSync(process.env.LSS_SAMPLE + '.multi', JSON.stringify(data, null, 2))
    expect(data.info.level.value).toBe(8)
    expect(data.info.charClass.value).toContain('Воин 5')
    expect(data.info.charClass.value).toContain('Плут 3')
    expect(data.info.charClass.id).toBeUndefined()
    expect(data.vitality['hp-dice-current'].value).toBe(8)
    expect(data.vitality['hit-die'].value).toBe('d10')
    expect(data.vitality['hp-dice-multi']).toEqual({ d10: { current: 5, max: 5 }, d8: { current: 3, max: 3 } })
    expect(data.spells).toEqual({})
  })

  it('переводит заклинания редакции 2014 в слаги Long Story Short', () => {
    const { draft, sheet } = character('2014', 'wizard', 3)
    expect(sheet.ready).toBe(true)
    const { wrapper, data } = payload(draft, sheet)
    expect(wrapper.edition).toBe('2014')
    const prepared = wrapper.spells.prepared as string[]
    expect(prepared.length).toBeGreaterThan(0)
    for (const id of prepared) expect(Object.values(slugs14)).toContain(id)
    expect(data.spellsInfo.base.code).toBe('int')
  })

  it('не добавляет несопоставленное заклинание в списки Long Story Short', () => {
    const { draft } = character('2014', 'druid', 5)
    draft.levels[4].choices.prepared = ['plant-growth', 'animal-friendship', 'charm-person', 'create-or-destroy-water', 'cure-wounds']
    const sheet = derive(draft)
    expect(sheet.magic.flatMap(source => source.spells).some(entry => entry.spell.id === 'plant-growth' && entry.status !== 'В книге')).toBe(true)
    const { wrapper, data } = payload(draft, sheet)
    expect(wrapper.spells.prepared).not.toContain('plant-growth')
    expect(JSON.stringify(data.text['notes-1'] ?? {})).toContain('не сопоставлено')
  })
})
