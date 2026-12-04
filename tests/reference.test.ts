import { describe, expect, it } from 'vitest'
import { canonicalItemId, catalogFor } from '../src/catalog'
import { detailFor } from '../src/details'
import { createDraft, derive } from '../src/rules'
import { normalizeDraftItemIds } from '../src/storage'

describe('расширенные справочники',()=>{
  for(const edition of ['2014','2024'] as const){
    it(edition+' расширяет SRD и сохраняет стабильные идентификаторы',()=>{
      const srd=catalogFor(edition,'srd')
      const official=catalogFor(edition,'official')
      const all=catalogFor(edition,'all')
      expect(official.spells.length).toBeGreaterThan(srd.spells.length)
      expect(new Set(all.spells.map(spell=>spell.id)).size).toBe(all.spells.length)
      expect(all.spells.length).toBeGreaterThanOrEqual(official.spells.length)
      const fireball=official.spells.find(spell=>spell.id==='fireball')
      expect(fireball?.text).toBe(srd.spells.find(spell=>spell.id==='fireball')?.text)
      expect(fireball?.url).toMatch(/https:\/\/(next\.)?dnd\.su\//)
      expect(official.backgrounds.length).toBeGreaterThan(srd.backgrounds.length)
      expect(official.subclassOptions.fighter.length).toBeGreaterThan(1)
    })
  }
  it('сохраняет выбор подкласса из старых черновиков',()=>{
    const draft=createDraft('2024')
    draft.target=3
    draft.levels=Array.from({length:3},(_,i)=>({classId:'fighter',choices:i===2?{subclass:['default']}:{} as Record<string,string[]>}))
    expect(derive(draft).subclasses.fighter).toBe('Чемпион')
  })
  it('показывает заговоры вне SRD в реальном выборе мага',()=>{
    const draft=createDraft('2014')
    draft.levels=[{classId:'wizard',choices:{}}]
    const names=derive(draft).choices[1].find(choice=>choice.id==='cantrips')?.options.map(option=>option.id)
    expect(names).toContain('sword-burst')
  })
})

describe('общие магические предметы «+1/+2/+3»',()=>{
  const families=['ammunition','armor','shield','weapon','wand-of-the-war-mage']
  for(const edition of ['2014','2024'] as const){
    it(edition+' показывает каждое семейство один раз',()=>{
      const ids=catalogFor(edition,'all').items.map(item=>item.id)
      for(const family of families){
        expect(ids.filter(id=>id.startsWith(family+'-1-2')),family).toEqual([family+'-1-2-or-3'])
        expect(ids,family).not.toContain(family+'-1-2-3')
      }
    })
  }
  it('канонизирует legacy-идентификаторы dnd.su 2014',()=>{
    expect(canonicalItemId('weapon-1-2-3')).toBe('weapon-1-2-or-3')
    expect(canonicalItemId('shield-1-2-3')).toBe('shield-1-2-or-3')
    expect(canonicalItemId('longsword')).toBe('longsword')
  })
  it('переносит legacy-идентификаторы из сохранённого черновика',()=>{
    const draft=createDraft('2014')
    draft.bonusGear=[{id:'weapon-1-2-3',quantity:2}]
    draft.activeMagic=['wand-of-the-war-mage-1-2-3']
    draft.magicWeaponTargets={'weapon-1-2-3':'longsword'}
    draft.magicWeaponBonuses={'weapon-1-2-3':2}
    const normalized=normalizeDraftItemIds(draft)
    expect(normalized.bonusGear[0].id).toBe('weapon-1-2-or-3')
    expect(normalized.activeMagic).toEqual(['wand-of-the-war-mage-1-2-or-3'])
    expect(normalized.magicWeaponTargets).toEqual({'weapon-1-2-or-3':'longsword'})
    expect(normalized.magicWeaponBonuses).toEqual({'weapon-1-2-or-3':2})
  })
  it('находит описания всех пяти семейств 2014',()=>{
    for(const family of families)expect(detailFor('2014','items',family+'-1-2-or-3'),family).toBeDefined()
  })
})

describe('варианты вне SRD и полнота листа',()=>{
  it('разводит официальный каталог и Homebrew',()=>{
    const official=catalogFor('2014','official')
    const all=catalogFor('2014','all')
    expect(official.spells.some(entry=>entry.id==='booming-blade')).toBe(true)
    expect(official.spells.some(entry=>entry.id.startsWith('homebrew-'))).toBe(false)
    expect(all.spells.filter(entry=>entry.id.startsWith('homebrew-'))).toHaveLength(2512)
    expect(catalogFor('2024','official').items.some(entry=>entry.id==='alchemy-jug')).toBe(true)
  })
  it('выдаёт бойцу 2014 с подклассом «Мистический рыцарь» верные школы и ячейки',()=>{
    const draft=createDraft('2014')
    draft.target=3
    draft.levels=[{classId:'fighter',choices:{}},{classId:'fighter',choices:{}},{classId:'fighter',choices:{subclass:['eldritch-knight'],'known-free':['find-familiar'],known:['magic-missile','shield']}}]
    const sheet=derive(draft)
    expect(sheet.slots).toEqual([2])
    expect(sheet.choices[3].some(choice=>choice.id==='known'&&choice.options.some(option=>option.id==='find-familiar'))).toBe(false)
    expect(sheet.magic[0]?.spells.map(entry=>entry.spell.id)).toEqual(expect.arrayContaining(['magic-missile','shield','find-familiar']))
  })
  it('проверяет минимальный уровень воззвания и показывает полученное заклинание',()=>{
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[{classId:'warlock',choices:{invocations:['pact-of-the-blade']}},{classId:'warlock',choices:{invocations:['pact-of-the-blade','armor-of-shadows','eldritch-smite']}}]
    const sheet=derive(draft)
    expect(sheet.choices[2].find(choice=>choice.id==='invocations')?.options.some(entry=>entry.id==='eldritch-smite')).toBe(false)
    expect(sheet.magic.flatMap(section=>section.spells).find(entry=>entry.spell.id==='mage-armor')?.status).toContain('По желанию')
  })
  it('не выдаёт чародею 2024 Wish автоматически, но сохраняет слова силы барда',()=>{
    const sorcerer=createDraft('2024')
    sorcerer.target=20
    sorcerer.levels=Array.from({length:20},()=>({classId:'sorcerer',choices:{}}))
    expect(derive(sorcerer).magic.flatMap(section=>section.spells.map(entry=>entry.spell.id))).not.toContain('wish')
    const bard=createDraft('2024')
    bard.target=20
    bard.levels=Array.from({length:20},()=>({classId:'bard',choices:{}}))
    expect(derive(bard).magic.flatMap(section=>section.spells.map(entry=>entry.spell.id))).toEqual(expect.arrayContaining(['power-word-heal','power-word-kill']))
  })
  it('даёт барду 2014 уникальные «Тайны магии» и полный список заклинаний',()=>{
    const draft=createDraft('2014')
    Object.assign(draft,{target:20,species:'human',background:'acolyte',base:[8,14,13,12,10,15],name:'Сказитель'})
    draft.levels=Array.from({length:20},()=>({classId:'bard',choices:{}}))
    for(let pass=0;pass<200;pass++){
      const sheet=derive(draft)
      const next=Object.entries(sheet.choices).sort(([a],[b])=>Number(a)-Number(b)).flatMap(([step,choices])=>choices.map(choice=>({step:Number(step),choice})))
        .find(({choice})=>!choice.optional&&choice.value.length<choice.count)
      if(!next)break
      const {step,choice}=next
      const chosen=[...choice.value,...choice.options.filter(option=>!choice.value.includes(option.id)).map(option=>option.id)].slice(0,choice.count)
      if(chosen.length!==choice.count)throw new Error('Недостаточно вариантов: '+choice.name)
      ;(step<1?draft.origin:draft.levels[step-1].choices)[choice.id]=chosen
    }
    const sheet=derive(draft)
    expect(sheet.issues).toEqual([])
    expect(sheet.magic.find(section=>section.name==='Бард')?.spells).toHaveLength(28)
  })
  it('анкетирует PHB-варианты вида и даёт настоящие способности',()=>{
    const draft=createDraft('2014')
    Object.assign(draft,{target:5,species:'elf-drow',background:'acolyte',base:[8,14,13,12,10,15]})
    const sheet=derive(draft)
    expect(sheet.values.dex).toBe(16)
    expect(sheet.values.cha).toBe(16)
    expect(sheet.magic.flatMap(book=>book.spells.map(entry=>entry.spell.id))).toEqual(expect.arrayContaining(['dancing-lights','faerie-fire','darkness']))
  })
})

describe('сверка основных книг',()=>{
  it('считает дополнительные языки предысторий D&D 2014',()=>{
    for(const [background,count] of [['noble',2],['sage',3],['hermit',2],['guild-artisan',2]] as const){
      const draft=createDraft('2014')
      Object.assign(draft,{species:'human',background})
      expect(derive(draft).choices[0]?.find(choice=>choice.id==='languages')?.count).toBe(count)
    }
  })
  it('даёт Дуэлянта в официальном списке боевых стилей 2024',()=>{
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{style:['dueling']}}]
    expect(derive(draft).choices[1].find(choice=>choice.id==='style')?.value).toEqual(['dueling'])
    draft.options.content='srd'
    expect(derive(draft).choices[1].find(choice=>choice.id==='style')?.options.some(option=>option.id==='dueling')).toBe(false)
  })
})

describe('предыдущие анкеты и требования дополнений',()=>{
  it('сохраняет режим SRD у старого черновика',()=>{
    const draft=createDraft('2014')
    delete draft.options.content
    expect(derive(draft).catalog.spells).toHaveLength(319)
    expect(derive(createDraft('2014')).catalog.spells.length).toBeGreaterThan(319)
  })
  it('проверяет происхождение для черт из дополнений',()=>{
    const draft=createDraft('2014')
    draft.target=4
    draft.options.feats=true
    draft.species='dwarf'
    draft.levels=Array.from({length:4},()=>({classId:'fighter',choices:{}}))
    const ids=derive(draft).choices[4]?.find(choice=>choice.id==='advancement')?.options.map(option=>option.id)
    expect(ids).toContain('dwarven-fortitude')
    expect(ids).not.toContain('elven-accuracy')
    expect(ids).not.toContain('dragon-fear')
  })
  it('применяет владения доменов 2014 и показывает бонусный заговор',()=>{
    for(const subclass of ['tempest','war','light']){
      const draft=createDraft('2014')
      draft.levels=[{classId:'cleric',choices:{subclass:[subclass]}}]
      const sheet=derive(draft)
      if(subclass==='light')expect(sheet.magic.flatMap(source=>source.spells.map(entry=>entry.spell.id))).toContain('light')
      else expect(sheet.profs).toEqual(expect.arrayContaining(['Воинское оружие','Тяжёлые доспехи']))
    }
  })
  it('предлагает боевой стиль для черты «Посвящённый в боевое искусство» и проверяет владение воинским оружием',()=>{
    const wizard=createDraft('2014')
    wizard.target=4
    wizard.options.feats=true
    wizard.species='human'
    wizard.levels=Array.from({length:4},()=>({classId:'wizard',choices:{}}))
    const wizardFeats=derive(wizard).choices[4]?.find(choice=>choice.id==='advancement')?.options.map(option=>option.id)
    expect(wizardFeats).not.toContain('fighting-initiate')

    const hexblade=createDraft('2014')
    hexblade.target=4
    hexblade.options.feats=true
    hexblade.species='human'
    hexblade.levels=[
      {classId:'warlock',choices:{subclass:['hexblade']}},
      {classId:'warlock',choices:{}},
      {classId:'warlock',choices:{}},
      {classId:'warlock',choices:{}},
    ]
    const hexFeats=derive(hexblade).choices[4]?.find(choice=>choice.id==='advancement')?.options.map(option=>option.id)
    expect(hexFeats).toContain('fighting-initiate')

    const barbVariant=createDraft('2014')
    barbVariant.species='human-variant'
    barbVariant.levels=[{classId:'barbarian',choices:{}}]
    const originFeats=derive(barbVariant).choices[0]?.find(choice=>choice.id==='species-feat')?.options.map(option=>option.id)
    expect(originFeats).toContain('fighting-initiate')
    barbVariant.origin['species-feat']=['fighting-initiate']
    const barbStyle=derive(barbVariant).choices[0]?.find(choice=>choice.id.endsWith('-fighting-initiate'))
    expect(barbStyle).toBeDefined()

    const rogue=createDraft('2014')
    rogue.target=4
    rogue.options.feats=true
    rogue.species='human'
    rogue.base=[10,16,12,10,12,10]
    rogue.levels=[
      {classId:'rogue',choices:{}},
      {classId:'rogue',choices:{}},
      {classId:'rogue',choices:{}},
      {classId:'rogue',choices:{advancement:['fighting-initiate']}},
    ]
    const pending=derive(rogue).choices[4]?.find(choice=>choice.id.endsWith('-fighting-initiate'))
    expect(pending).toBeDefined()
    expect(pending?.options.map(option=>option.id)).toEqual(expect.arrayContaining(['archery','defense','dueling','blind-fighting','thrown-weapon-fighting','superior-technique']))

    rogue.levels[3].choices[pending!.id]=['archery']
    rogue.bonusGear=[{id:'shortbow',quantity:1}]
    const sheet=derive(rogue)
    expect(sheet.features.some(feature=>feature.name==='Стрельба')).toBe(true)
    const bow=sheet.attacks.find(attack=>attack.id==='shortbow')!
    expect(bow.bonus).toBe(7)
  })
  it('добавляет выборы для черт 2014 (метамагия, воззвания, приёмы, изобретатель, языки, оружие, наблюдательность)',()=>{
    const wizard=createDraft('2014')
    wizard.target=4
    wizard.options.feats=true
    wizard.species='human'
    wizard.base=[8,12,12,16,12,10]
    wizard.levels=[
      {classId:'wizard',choices:{}},
      {classId:'wizard',choices:{}},
      {classId:'wizard',choices:{}},
      {classId:'wizard',choices:{advancement:['metamagic-adept']}},
    ]
    const metaChoice=derive(wizard).choices[4]?.find(choice=>choice.id.endsWith('-metamagic-adept'))
    expect(metaChoice?.count).toBe(2)

    wizard.levels[3].choices={advancement:['eldritch-adept']}
    const invChoice=derive(wizard).choices[4]?.find(choice=>choice.id.endsWith('-eldritch-adept'))
    expect(invChoice?.options.map(option=>option.id)).toContain('armor-of-shadows')
    expect(invChoice?.options.map(option=>option.id)).not.toContain('agonizing-blast')

    wizard.levels[3].choices={advancement:['artificer-initiate']}
    const artChoices=derive(wizard).choices[4]??[]
    expect(artChoices.some(choice=>choice.id.endsWith('-artificer-cantrip'))).toBe(true)
    expect(artChoices.some(choice=>choice.id.endsWith('-artificer-spell'))).toBe(true)
    expect(artChoices.some(choice=>choice.id.endsWith('-artificer-tool'))).toBe(true)

    wizard.levels[3].choices={advancement:['weapon-master']}
    const weaponChoice=derive(wizard).choices[4]?.find(choice=>choice.id.endsWith('-weapon-master'))
    expect(weaponChoice?.count).toBe(4)

    wizard.levels[3].choices={advancement:['linguist']}
    const linguistChoice=derive(wizard).choices[4]?.find(choice=>choice.id.endsWith('-linguist'))
    expect(linguistChoice?.count).toBe(3)

    wizard.levels[3].choices={advancement:['observant'],'Волшебник · 4-feat-increase':['wis']}
    expect(derive(wizard).passive).toBe(17)

    wizard.levels[3].choices={advancement:['initiate-bard']}
    expect(derive(wizard).features.some(feature=>feature.name==='Посвящённый в магию · Бард')).toBe(true)
  })
  it('скрывает зависимые черты 2014 без базовой черты',()=>{
    const draft=createDraft('2014')
    draft.target=4
    draft.options.feats=true
    draft.species='human'
    draft.levels=Array.from({length:4},()=>({classId:'fighter',choices:{}}))
    const ids=derive(draft).choices[4]?.find(choice=>choice.id==='advancement')?.options.map(option=>option.id)
    expect(ids).toContain('strike-of-the-giants')
    expect(ids).not.toContain('soul-of-the-storm-giant')
    expect(ids).not.toContain('strixhaven-mascot')
    expect(ids).not.toContain('adept-of-the-white-robes')
  })
})

describe('второй раунд аудита: каталог', () => {
  it('не предлагает Performance плуту 2024, но оставляет в 2014', () => {
    const newDraft=createDraft('2024')
    newDraft.levels=[{classId:'rogue',choices:{}}]
    expect(derive(newDraft).choices[1].find(choice=>choice.id==='class-skills')?.options.map(option=>option.id)).not.toContain('performance')
    const oldDraft=createDraft('2014')
    oldDraft.levels=[{classId:'rogue',choices:{}}]
    expect(derive(oldDraft).choices[1].find(choice=>choice.id==='class-skills')?.options.map(option=>option.id)).toContain('performance')
  })

  it('сохраняет свойства оружия 2024', () => {
    const items=catalogFor('2024','official').items
    const properties=(id:string)=>String(items.find(item=>item.id===id)?.properties??'')
    expect(properties('lance')).toContain('Heavy')
    expect(properties('lance')).toContain('Two-Handed')
    expect(properties('war-pick')).toContain('Versatile')
    expect(properties('trident')).toContain('Versatile (1d10)')
  })

  it('оставляет дварфскую стойкость у холмового дварфа 2014', () => {
    const species=catalogFor('2014','official').species.find(entry=>entry.id==='dwarf')!
    expect(species.traits.some(trait=>trait.includes('Дварфская стойкость'))).toBe(true)
    const draft=createDraft('2014')
    draft.species='dwarf'
    draft.target=2
    draft.levels=[{classId:'fighter',choices:{}},{classId:'fighter',choices:{}}]
    expect(derive(draft).features.some(feature=>feature.name.includes('Дварфская стойкость'))).toBe(true)
  })
})
