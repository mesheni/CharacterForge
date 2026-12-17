import { describe, expect, it } from 'vitest'
import { createDraft, derive, modifier, pointCost, rollScores } from '../src/rules'
import { catalogFor, catalogs, isUnpricedAmmoAlias } from '../src/catalog'
import invocationRu from '../src/data/invocations2024-ru.json'
import metamagicRu from '../src/data/metamagic2024-ru.json'
import maneuversRu from '../src/data/maneuvers2024-ru.json'
import { combatValues, inventoryItemState, skillRollStatus } from '../src/sheet'
import { itemContext } from '../src/details'
import beasts from '../src/data/beasts2024.json'
import beastStats from '../src/data/beast-stats2024.json'
import beastMechanics from '../src/data/beast-mechanics2024-ru.json'

describe('правила персонажа', () => {
  it('показывает преимущества и диапазон критических попаданий Воителя 2024', () => {
    const draft=createDraft('2024')
    draft.target=3;draft.levels=Array.from({length:15},()=>({classId:'fighter',choices:{} as Record<string,string[]>}))
    draft.levels[2].choices.subclass=['default']
    draft.bonusGear=[{id:'longsword',quantity:1}]
    let sheet=derive(draft)
    expect(sheet.initiativeAdvantage).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='athletics')?.advantage).toBe(true)
    expect(sheet.attacks.find(attack=>attack.id==='longsword')?.detail).toContain('19–20')
    draft.target=15;sheet=derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='unarmed')?.detail).toContain('18–20')
  })
  it('отмечает расширенный крит только у безоружных атак Знатока науки тумаков', () => {
    const draft=createDraft('2024')
    draft.options.content='all';draft.target=3
    draft.levels=[{classId:'pugilist',choices:{}},{classId:'pugilist',choices:{}},{classId:'pugilist',choices:{subclass:['sweet-science']}}]
    draft.bonusGear=[{id:'dagger',quantity:1}]
    const sheet=derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='unarmed')?.detail).toContain('Критическое попадание: 19–20')
    expect(sheet.attacks.find(attack=>attack.id==='dagger')?.detail).not.toContain('Критическое попадание')
    draft.levels[2].choices.subclass=['squared-circle']
    expect(derive(draft).attacks.find(attack=>attack.id==='unarmed')?.detail).not.toContain('Критическое попадание')
  })
  it('показывает выбранную сделку и резерв лечения подклассов кулачника', () => {
    const draft=createDraft('2024')
    draft.options.content='all';draft.target=6
    draft.levels=Array.from({length:6},()=>({classId:'pugilist',choices:{} as Record<string,string[]>}))
    draft.levels[2].choices={subclass:['hand-of-dread'],'pugilist-dark-cantrips':['eldritch-blast','mage-hand'],'pugilist-dark-spell':['hex']}
    draft.levels[5].choices={'pugilist-devils-bargain':['misty-step']}
    let sheet=derive(draft)
    expect(sheet.magic.flatMap(source=>source.spells).find(entry=>entry.spell.id==='misty-step')?.status).toContain('короткий')
    draft.levels[5].choices={'pugilist-devils-bargain':['disguise-self']}
    sheet=derive(draft)
    expect(sheet.magic.flatMap(source=>source.spells).find(entry=>entry.spell.id==='disguise-self')?.status).toContain('Без ячейки')
    draft.levels[2].choices={subclass:['street-saint']}
    sheet=derive(draft)
    expect(sheet.features.some(feature=>feature.name==='Возложение рук · 18 хитов')).toBe(true)
    draft.target=3
    expect(derive(draft).features.some(feature=>feature.name==='Возложение рук · 9 хитов')).toBe(true)
  })
  it('ведёт чёрную магию Десницы ужаса и замену заклинаний при мультиклассе', () => {
    const draft=createDraft('2024')
    draft.options.content='all';draft.target=4;draft.base=[14,12,16,10,10,13]
    draft.levels=[{classId:'pugilist',choices:{}},{classId:'pugilist',choices:{}},
      {classId:'pugilist',choices:{subclass:['hand-of-dread'],'pugilist-dark-cantrips':['eldritch-blast','mage-hand'],'pugilist-dark-spell':['hex']}},
      {classId:'warlock',choices:{'pugilist-dark-remove':['hex'],'pugilist-dark-replacement':['armor-of-agathys']}}]
    const sheet=derive(draft)
    const source=sheet.magic.find(entry=>entry.name==='Чёрная магия')!
    expect(source.ability).toBe('con')
    expect(source.spells.map(entry=>entry.spell.id)).toEqual(expect.arrayContaining(['eldritch-blast','mage-hand','armor-of-agathys']))
    expect(source.spells.map(entry=>entry.spell.id)).not.toContain('hex')
  })
  it('учитывает навыки Борца ринга и Бретёра', () => {
    const draft=createDraft('2024')
    draft.options.content='all'; draft.target=3; draft.base=[8,14,10,10,10,10]
    draft.levels=[
      {classId:'pugilist',choices:{'class-skills':['athletics','perception']}},
      {classId:'pugilist',choices:{}},
      {classId:'pugilist',choices:{subclass:['squared-circle'],'pugilist-muscle':['athletics']}},
    ]
    let sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='athletics')?.expert).toBe(true)
    draft.levels[2].choices['pugilist-muscle']=['acrobatics']
    sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='acrobatics')).toMatchObject({proficient:true,expert:false})
    draft.levels[2].choices.subclass=['piss-and-vinegar']
    sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='intimidation')).toMatchObject({proficient:true,value:3})
    draft.base=[16,14,10,10,10,10]
    expect(derive(draft).skills.find(skill=>skill.id==='intimidation')?.value).toBe(5)
  })
  it('даёт Кулачнику базовые параметры и развитие в режиме дополнительных материалов', () => {
    expect(catalogFor('2024','official').classes.some(cls=>cls.id==='pugilist')).toBe(false)
    expect(catalogFor('2024','all').classes.some(cls=>cls.id==='pugilist')).toBe(true)
    const draft=createDraft('2024')
    draft.options.content='all'
    draft.base=[14,12,16,10,10,10]
    draft.levels=[{classId:'pugilist',choices:{'class-skills':['athletics','perception'],'pugilist-game':['Игральные кости']}}]
    const sheet=derive(draft)
    expect(sheet.hitDice[10]).toBe(1)
    expect(sheet.hp).toBe(13)
    expect(sheet.armor).toBe(15)
    expect(sheet.tools).toContain('Игральные кости')
    expect(sheet.profs).toContain('Импровизированное оружие')
    expect(sheet.features.some(feature=>feature.name==='Железная челюсть')).toBe(true)
    expect(sheet.catalog.subclassOptions.pugilist.length).toBeGreaterThan(0)
  })
  it('позволяет выбрать подкласс и пройти развитие Кулачника до 20 уровня', () => {
    const draft=createDraft('2024')
    Object.assign(draft,{target:20,name:'Кулачник',species:'dwarf',background:'soldier',base:[15,14,13,12,10,8]})
    draft.options.content='all'
    draft.levels=Array.from({length:20},()=>({classId:'pugilist',choices:{}}))
    for(let pass=0;pass<340;pass++){
      const sheet=derive(draft)
      const pending=Object.entries(sheet.choices).sort(([a],[b])=>Number(a)-Number(b)).flatMap(([step,choices])=>choices.map(choice=>({step:Number(step),choice}))).find(({choice})=>!choice.optional&&choice.value.length<choice.count)
      if(!pending)break
      const {step,choice}=pending
      const value=[...choice.value,...choice.options.filter(option=>!choice.value.includes(option.id)).map(option=>option.id)].slice(0,choice.count)
      expect(value.length,choice.name).toBe(choice.count)
      ;(step<=0?draft.origin:draft.levels[step-1].choices)[choice.id]=value
    }
    const sheet=derive(draft)
    expect(sheet.issues).toEqual([])
    expect(sheet.classLevels.pugilist).toBe(20)
    expect(sheet.subclasses.pugilist).toBeTruthy()
    expect(sheet.features.some(feature=>feature.name==='Очки удали · 12')).toBe(true)
    expect(sheet.features.some(feature=>feature.name==='Кулачник: эффекты вручную')).toBe(true)
  })
  it('применяет Железную челюсть без щита и обновляет ресурсы Кулачника', () => {
    const draft=createDraft('2024')
    draft.options.content='all'
    draft.target=5
    draft.base=[14,10,18,10,10,10]
    draft.levels=Array.from({length:5},()=>({classId:'pugilist',choices:{}}))
    draft.bonusGear=[{id:'leather-armor',quantity:1},{id:'shield',quantity:1}]
    draft.armor='leather-armor'
    draft.shield=false
    const active=derive(draft)
    expect(active.armor).toBe(16)
    expect(active.features.some(feature=>feature.name==='Кость кулачного боя · 1к10')).toBe(true)
    expect(active.features.some(feature=>feature.name==='Очки удали · 3')).toBe(true)
    draft.shield=true
    expect(derive(draft).armor).toBe(11)
  })
  it('учитывает Несокрушимого и Пик физической формы Кулачника', () => {
    const draft=createDraft('2024')
    draft.options.content='all'
    draft.base=[20,10,20,10,10,10]
    draft.target=13
    draft.levels=Array.from({length:20},()=>({classId:'pugilist',choices:{}}))
    expect(derive(draft).saves.every(save=>!save.advantage)).toBe(true)
    draft.target=14
    const saves=derive(draft).saves
    expect(saves.filter(save=>save.advantage).map(save=>save.id)).toEqual(['str','dex','con'])
    draft.target=20
    const peak=derive(draft)
    expect(peak.values.str).toBe(22)
    expect(peak.values.con).toBe(22)
  })
  it('применяет кость кулачного боя только при соблюдении выбранных условий', () => {
    const draft=createDraft('2024')
    draft.options.content='all'
    draft.target=5
    draft.base=[14,10,14,10,10,10]
    draft.levels=Array.from({length:5},()=>({classId:'pugilist',choices:{}}))
    draft.bonusGear=[{id:'dagger',quantity:1},{id:'longsword',quantity:1},{id:'shield',quantity:1},{id:'chain-mail',quantity:1}]
    draft.armor='none';draft.shield=false
    const base=derive(draft)
    draft.pugilistFisticuffs=true
    const active=derive(draft)
    expect(active.attacks.find(item=>item.id==='unarmed')!.damage).toContain('1d10')
    expect(active.attacks.find(item=>item.id==='dagger')!.damage).toContain('1d10')
    const improvised=active.attacks.find(item=>item.id==='improvised')!
    expect(improvised.damage).toContain('1d10')
    expect(improvised.bonus).toBe(active.mods.str+active.proficiency)
    expect(improvised.detail).toContain('Ослабляющее')
    expect(active.attacks.find(item=>item.id==='longsword')!.damage).toBe(base.attacks.find(item=>item.id==='longsword')!.damage)
    draft.shield=true
    expect(derive(draft).attacks.find(item=>item.id==='dagger')!.damage).toBe(base.attacks.find(item=>item.id==='dagger')!.damage)
    expect(derive(draft).attacks.some(item=>item.id==='improvised')).toBe(false)
    draft.shield=false;draft.armor='chain-mail'
    expect(derive(draft).pugilistFisticuffsActive).toBe(false)
  })
  it('не добавляет владение импровизированным оружием при мультиклассе в Кулачника', () => {
    const draft=createDraft('2024')
    draft.options.content='all'
    draft.base=[14,10,14,10,10,10]
    draft.target=2
    draft.levels=[{classId:'fighter',choices:{}},{classId:'pugilist',choices:{}}]
    draft.armor='none';draft.shield=false;draft.pugilistFisticuffs=true
    const sheet=derive(draft)
    const improvised=sheet.attacks.find(item=>item.id==='improvised')!
    expect(improvised.bonus).toBe(sheet.mods.str)
    expect(improvised.detail).toContain('Нет владения оружием')
  })
  it('показывает параметры звериного облика при выборе и в листе друида 2024 года', () => {
    for (const beast of beasts) {
      const stats=(beastStats as Record<string,{ac:number;speed:string;abilities:Record<string,number>;detailsVersion:number;senses:string;entries:unknown[]}>)[beast.id]
      expect(stats, beast.id).toBeTruthy()
      expect(stats.ac, beast.id).toBeGreaterThan(0)
      expect(stats.speed, beast.id).toBeTruthy()
      expect(Object.keys(stats.abilities), beast.id).toEqual(['СИЛ','ЛОВ','ТЕЛ','ИНТ','МДР','ХАР'])
      expect(stats.detailsVersion, beast.id).toBe(4)
      expect(stats.senses, beast.id).toBeTruthy()
      expect(Array.isArray(stats.entries), beast.id).toBe(true)
      for (const entry of stats.entries as {section:string;name:string;attackBonus?:string}[]) {
        if(entry.section==='Особенности'||!entry.attackBonus) expect((beastMechanics as Record<string,Record<string,string>>)[beast.id]?.[entry.name], beast.id+' · '+entry.name).toBeTruthy()
      }
    }
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[{classId:'druid',choices:{}},{classId:'druid',choices:{'wild-shapes':['badger','cat','wolf','spider']}}]
    const sheet=derive(draft)
    const choice=sheet.choices[2].find(entry=>entry.id==='wild-shapes')!
    const badger=choice.options.find(option=>option.id==='badger')!
    expect(badger.detail).toContain('КД')
    expect(badger.detail).toContain('Интеллект, Мудрость, Харизму и хиты')
    expect(sheet.features.find(feature=>feature.name===badger.name&&feature.source==='Звериный облик')?.detail).toContain('СИЛ')
    const wolf=choice.options.find(option=>option.id==='wolf')!
    expect(wolf.detail).toContain('Восприятие +5')
    expect(wolf.detail).toContain('Укус (атака +4, урон 1к6 + 2 колющего)')
    expect(wolf.detail).toContain('союзник, который не недееспособен')
    expect(wolf.detail).toContain('цель среднего размера или меньше становится опрокинутой')
    expect(choice.options.find(option=>option.id==='spider')?.detail).toContain('дополнительный урон 1к4 ядом')
    expect(choice.options.find(option=>option.id==='giant-frog')?.detail).toContain('В конце следующего хода лягушки цель получает 2к4 урона кислотой')
    expect(choice.options.find(option=>option.id==='boar')?.detail).toContain('она дополнительно получает 1к6 колющего урона')
    expect(choice.options.find(option=>option.id==='constrictor-snake')?.detail).toContain('спасбросок Силы Сл 12')
    expect(badger.detail).toContain('Некоторые правила и эффекты могут отсутствовать')
    const advanced=createDraft('2024')
    advanced.target=8
    advanced.levels=Array.from({length:8},()=>({classId:'druid',choices:{}}))
    const advancedForms=derive(advanced).choices[8].find(entry=>entry.id==='wild-shapes')!
    expect(advancedForms.options.find(option=>option.id==='lion')?.detail).toContain('спасбросок Мудрости Сл 11')
    expect(advancedForms.options.find(option=>option.id==='ape')?.detail).toContain('дистанция 25/50 футов')
    expect(advancedForms.options.find(option=>option.id==='giant-spider')?.detail).toContain('пока паутина не уничтожена')
    expect(advancedForms.options.find(option=>option.id==='giant-fly')?.detail).toContain('отдельные действия и особенности не указаны')
  })
  it('связывает схемы артефактора 2024 года с карточками предметов', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[{classId:'artificer',choices:{}},{classId:'artificer',choices:{'replica-plans':['alchemy-jug','1-wand-of-the-war-mage','1-wraps-of-unarmed-power','1-armor']}}]
    const sheet=derive(draft)
    const plans=sheet.choices[2].find(choice=>choice.id==='replica-plans')!
    expect(plans.options.find(option=>option.id==='alchemy-jug')?.detailRef).toEqual({section:'items',id:'alchemy-jug'})
    expect(plans.options.find(option=>option.id==='1-wand-of-the-war-mage')?.detailRef).toEqual({section:'items',id:'wand-of-the-war-mage-1'})
    expect(sheet.features.find(feature=>feature.name==='Алхимический сосуд')?.detailRef).toEqual({section:'items',id:'alchemy-jug'})
  })
  it('показывает заклинания и сопротивление выбранной местности круга земли 2024 года', () => {
    const draft=createDraft('2024')
    draft.target=6
    draft.levels=Array.from({length:6},()=>({classId:'druid',choices:{}}))
    draft.levels[2].choices={subclass:['default'],'circle-land':['Полярная']}
    const sheet=derive(draft)
    const choice=sheet.choices[3].find(entry=>entry.id==='circle-land')!
    expect(choice.options.every(option=>option.detail)).toBe(true)
    expect(choice.options.find(option=>option.id==='Полярная')?.detail).toContain('С 10-го уровня друида')
    expect(choice.options.find(option=>option.id==='Полярная')?.detail).toContain('сопротивление холоду')
    expect(choice.options.find(option=>option.id==='Полярная')?.detail).toContain('Туманное облако')
    expect(sheet.features.find(feature=>feature.name==='Местность: Полярная')?.detail).toContain('сопротивление холоду')
    expect(sheet.magic.flatMap(source=>source.spells).some(({spell})=>spell.id==='sleet-storm')).toBe(true)
    expect(sheet.landDefense).toBeUndefined()
    draft.target=10
    draft.levels.push(...Array.from({length:4},()=>({classId:'druid',choices:{}})))
    for(const [land,damage] of [['Засушливая','Огонь'],['Полярная','Холод'],['Умеренная','Электричество'],['Тропическая','Яд']] as const) {
      draft.levels[2].choices['circle-land']=[land]
      const upgraded=derive(draft)
      expect(upgraded.landDefense).toBe(damage)
      expect(combatValues(upgraded)).toContainEqual(['Сопротивление · круг земли',damage])
      expect(combatValues(upgraded)).toContainEqual(['Иммунитет · круг земли','Состояние «Отравленный»'])
    }
  })
  it('объясняет выбранные улучшения урона жреца и друида 2024 года', () => {
    for (const [classId,level,selected,expected] of [
      ['cleric',14,'divine-strike','2к8'],
      ['cleric',14,'potent-spellcasting','временные хиты'],
      ['druid',15,'primal-strike','2к8'],
      ['druid',15,'potent-spellcasting','300 футов'],
    ] as const) {
      const draft=createDraft('2024')
      draft.target=level
      draft.levels=Array.from({length:level},()=>({classId,choices:{}}))
      draft.levels[6].choices={'damage-feature':[selected]}
      const sheet=derive(draft)
      const options=sheet.choices[7].find(choice=>choice.id==='damage-feature')!.options
      expect(options.every(option=>option.detail)).toBe(true)
      expect(sheet.gained[level].some(feature=>feature.detail?.includes(expected))).toBe(true)
    }
  })
  it('объясняет и записывает выбранный орден жреца и друида 2024 года', () => {
    for (const [classId,choiceId,selection,optionName,skills] of [
      ['cleric','divine-order','thaumaturge','Чудотворец',['arcana','religion']],
      ['druid','primal-order','magician','Чародей природы',['arcana','nature']],
    ] as const) {
      const draft=createDraft('2024')
      draft.base=[8,10,12,13,14,15]
      draft.levels=[{classId,choices:{[choiceId]:[selection]}}]
      const sheet=derive(draft)
      const option=sheet.choices[1].find(choice=>choice.id===choiceId)!.options.find(entry=>entry.id===selection)!
      expect(sheet.choices[1].find(choice=>choice.id===choiceId)!.options.every(entry=>entry.detail)).toBe(true)
      expect(option.detail).toContain('минимум +1')
      expect(sheet.features.find(feature=>feature.name===optionName)?.detail).toContain('модификатору Мудрости')
      for(const id of skills) expect(sheet.skills.find(skill=>skill.id===id)?.value).toBe(sheet.mods.int+sheet.mods.wis)
    }
  })
  it('объясняет варианты Добычи охотника и Оборонительной тактики 2024 года', () => {
    const draft=createDraft('2024')
    draft.target=7
    draft.levels=Array.from({length:7},()=>({classId:'ranger',choices:{}}))
    draft.levels[2].choices={subclass:['default'],'hunter-prey':['colossus-slayer']}
    draft.levels[6].choices={'defensive-tactics':['escape-the-horde']}
    const sheet=derive(draft)
    const prey=sheet.choices[3].find(choice=>choice.id==='hunter-prey')!
    const tactics=sheet.choices[7].find(choice=>choice.id==='defensive-tactics')!
    expect(prey.options.every(option=>option.detail)).toBe(true)
    expect(tactics.options.every(option=>option.detail)).toBe(true)
    expect(prey.options.find(option=>option.id==='colossus-slayer')?.detail).toContain('1к8')
    expect(sheet.features.find(feature=>feature.name==='Уход от орды')?.detail).toContain('помехой')
  })
  it('предлагает 20 боевых приёмов 2024 года с описаниями в выборе и листе', () => {
    expect(Object.keys(maneuversRu)).toHaveLength(20)
    const draft=createDraft('2024')
    draft.target=3
    draft.levels=[{classId:'fighter',choices:{}},{classId:'fighter',choices:{}},
      {classId:'fighter',choices:{subclass:['battlemaster'],maneuvers:['ambush','precision-attack','rally']}}]
    const sheet=derive(draft)
    const choice=sheet.choices[3].find(entry=>entry.id==='maneuvers')!
    expect(choice.options).toHaveLength(20)
    for (const option of choice.options) expect(option.detail, option.id).toBeTruthy()
    expect(choice.options.find(option=>option.id==='ambush')?.detail).toContain('инициативы')
    expect(sheet.features.find(feature=>feature.name==='Засада')?.detail).toContain('инициативы')
  })
  it('сохраняет выбранные чародейные выстрелы и знания стрелка 2024 года', () => {
    const draft=createDraft('2024')
    draft.target=3
    draft.levels=[
      {classId:'fighter',choices:{}},{classId:'fighter',choices:{}},
      {classId:'fighter',choices:{subclass:['arcane-archer'],'arcane-archer-cantrip':['druidcraft'],'arcane-shots':['bursting','banishing']}},
    ]
    const sheet=derive(draft)
    const shots=sheet.choices[3].find(choice=>choice.id==='arcane-shots')!
    expect(shots.count).toBe(2)
    expect(shots.value).toEqual(['bursting','banishing'])
    expect(shots.options.find(option=>option.id==='banishing')?.detail).toContain('спасброск')
    expect(sheet.features.some(feature=>feature.name==='Чародейный выстрел: Изгоняющий')).toBe(true)
    expect(sheet.magic.flatMap(source=>source.spells).some(entry=>entry.spell.id==='druidcraft')).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='nature')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='arcana')?.proficient).toBe(true)
    draft.target=7
    draft.base=[15,14,13,16,10,8]
    draft.levels.push(...Array.from({length:4},()=>({classId:'fighter',choices:{}})))
    draft.levels[6].choices['arcane-shots']=['bursting','seeking','grasping']
    const advanced=derive(draft)
    expect(advanced.choices[7].find(choice=>choice.id==='arcane-shots')?.value).toEqual(['bursting','seeking','grasping'])
    expect(advanced.features.some(feature=>feature.name==='Чародейный выстрел: Изгоняющий')).toBe(false)
    expect(advanced.features.some(feature=>feature.name==='Чародейный выстрел: Ищущий')).toBe(true)
    expect(advanced.features.find(feature=>feature.name==='Чародейный выстрел · 3 использ.')?.detail).toContain('Сл спасброска: 14')
  })
  it('показывает русские правила и стоимость Метамагии 2024 года при выборе и в листе', () => {
    expect(Object.keys(metamagicRu)).toHaveLength(10)
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[{classId:'sorcerer',choices:{}},{classId:'sorcerer',choices:{metamagic:['careful-spell','quickened-spell']}}]
    const sheet=derive(draft)
    const option=sheet.choices[2].find(choice=>choice.id==='metamagic')?.options.find(item=>item.id==='quickened-spell')
    expect(option?.detail).toContain('2 Очка чародейства')
    expect(sheet.features.find(feature=>feature.source==='Метамагия'&&feature.name===option?.name)?.detail).toContain('бонусное действие')
  })
  it('показывает русское описание воззвания при выборе и в листе колдуна 2024 года', () => {
    for (const invocation of catalogs['2024'].invocations) expect((invocationRu as Record<string,string>)[invocation.id], invocation.id).toBeTruthy()
    const draft = createDraft('2024')
    draft.levels = [{classId:'warlock',choices:{invocations:['armor-of-shadows']}}]
    const sheet = derive(draft)
    const option = sheet.choices[1].find(choice=>choice.id==='invocations')?.options.find(item=>item.id==='armor-of-shadows')
    expect(option?.detail).toContain('без расходования ячейки')
    expect(sheet.features.find(feature=>feature.name===option?.name)?.detail).toContain('без расходования ячейки')
  })
  it('разрешает повторяемое воззвание для разных заговоров и сохраняет оба выбора', () => {
    const draft = createDraft('2024')
    draft.target = 2
    draft.levels = [
      {classId:'warlock',choices:{cantrips:['eldritch-blast','chill-touch'],invocations:['armor-of-shadows']}},
      {classId:'warlock',choices:{invocations:['armor-of-shadows','agonizing-blast','agonizing-blast~2'],
        'invocation-spell-agonizing-blast':['eldritch-blast'], 'invocation-spell-agonizing-blast~2':['chill-touch']}},
    ]
    const sheet = derive(draft)
    const selected = sheet.choices[2].find(choice=>choice.id==='invocations')!
    expect(selected.value).toContain('agonizing-blast~2')
    const second = sheet.choices[2].find(choice=>choice.id==='invocation-spell-agonizing-blast~2')!
    expect(second.value).toEqual(['chill-touch'])
    expect(second.options.some(option=>option.id==='eldritch-blast')).toBe(false)
    expect(sheet.features.filter(feature=>feature.source==='Таинственные воззвания'&&feature.detail?.includes('модификатор Харизмы к броскам его урона'))).toHaveLength(2)
    draft.levels[1].choices['invocation-spell-agonizing-blast~2']=['eldritch-blast']
    expect(derive(draft).choices[2].find(choice=>choice.id==='invocation-spell-agonizing-blast~2')?.value).toEqual([])
  })
  it('разрешает выбрать для воззвания заговор из Книги теней', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['friends','mage-hand'],invocations:['pact-of-the-tome'],'pact-tome-cantrips':['fire-bolt','guidance','mending']}},
      {classId:'warlock',choices:{invocations:['pact-of-the-tome','agonizing-blast','eldritch-mind'],'invocation-spell-agonizing-blast':['fire-bolt']}},
    ]
    const choices=derive(draft).choices[2]
    expect(choices.find(choice=>choice.id==='invocations')?.options.some(option=>option.id==='agonizing-blast')).toBe(true)
    expect(choices.find(choice=>choice.id==='invocation-spell-agonizing-blast')?.value).toEqual(['fire-bolt'])
    draft.levels[1].choices.invocations=['armor-of-shadows','agonizing-blast','eldritch-mind']
    expect(derive(draft).choices[2].find(choice=>choice.id==='invocations')?.options.some(option=>option.id==='agonizing-blast')).toBe(false)
    draft.levels[0].choices={cantrips:['friends','mage-hand'],invocations:['armor-of-shadows']}
    draft.levels[1].choices={invocations:['pact-of-the-tome','agonizing-blast','eldritch-mind'],'pact-tome-cantrips':['fire-bolt','guidance','mending'],'invocation-spell-agonizing-blast':['fire-bolt']}
    const sameLevel=derive(draft).choices[2]
    expect(sameLevel.find(choice=>choice.id==='invocation-spell-agonizing-blast')?.value).toEqual(['fire-bolt'])
  })
  it('удаляет заклинания Книги теней при замене договора и сохраняет другие источники', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['friends','mage-hand'],invocations:['pact-of-the-tome'],'pact-tome-cantrips':['fire-bolt','guidance','mage-hand'],'pact-tome-rituals':['detect-magic','identify']}},
      {classId:'warlock',choices:{invocations:['pact-of-the-tome','eldritch-mind','armor-of-shadows']}},
    ]
    const spells=()=>derive(draft).magic.flatMap(source=>source.spells.map(entry=>entry.spell.id))
    expect(spells()).toContain('fire-bolt')
    expect(spells()).toContain('detect-magic')
    draft.levels[1].choices['pact-tome-rituals']=['comprehend-languages','unseen-servant']
    expect(spells()).toContain('fire-bolt')
    expect(spells()).toContain('comprehend-languages')
    expect(spells()).not.toContain('detect-magic')
    draft.levels[1].choices.invocations=['devils-sight','eldritch-mind','armor-of-shadows']
    expect(spells()).not.toContain('fire-bolt')
    expect(spells()).not.toContain('detect-magic')
    expect(spells()).toContain('mage-hand')
  })
  it('сохраняет заклинания Книги теней при добавлении уровня другого класса', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{invocations:['pact-of-the-tome'],'pact-tome-cantrips':['fire-bolt','guidance','mending'],'pact-tome-rituals':['detect-magic','identify']}},
      {classId:'wizard',choices:{}},
    ]
    const spells=derive(draft).magic.flatMap(source=>source.spells.map(entry=>entry.spell.id))
    expect(spells).toContain('fire-bolt')
    expect(spells).toContain('detect-magic')
  })
  it('не предлагает подготовленные заклинания Книге и разрешает атакующий заговор из другого списка', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['friends','mage-hand'],invocations:['pact-of-the-tome'],'pact-tome-cantrips':['thorn-whip','guidance','mending']}},
      {classId:'warlock',choices:{invocations:['pact-of-the-tome','repelling-blast','eldritch-mind'],'invocation-spell-repelling-blast':['thorn-whip']}},
    ]
    const sheet=derive(draft)
    expect(sheet.choices[1].find(choice=>choice.id==='pact-tome-cantrips')?.options.some(option=>option.id==='mage-hand')).toBe(false)
    expect(sheet.choices[2].find(choice=>choice.id==='invocation-spell-repelling-blast')?.value).toEqual(['thorn-whip'])
  })
  it('не считает защитные и бытовые заговоры наносящими урон', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['friends','mage-hand'],invocations:['pact-of-the-tome'],'pact-tome-cantrips':['mending','prestidigitation','resistance']}},
      {classId:'warlock',choices:{invocations:['pact-of-the-tome','eldritch-mind','armor-of-shadows']}},
    ]
    const options=derive(draft).choices[2].find(choice=>choice.id==='invocations')!.options
    expect(options.some(option=>option.id==='agonizing-blast')).toBe(false)
    expect(options.some(option=>option.id==='eldritch-spear')).toBe(false)
    draft.levels[0].choices['pact-tome-cantrips']=['mending','shillelagh','resistance']
    expect(derive(draft).choices[2].find(choice=>choice.id==='invocations')!.options.some(option=>option.id==='agonizing-blast')).toBe(false)
  })
  it('для повторного воззвания с чертой предлагает другую черту происхождения', () => {
    const draft = createDraft('2024')
    draft.target = 2
    draft.levels = [
      {classId:'warlock',choices:{invocations:['armor-of-shadows']}},
      {classId:'warlock',choices:{invocations:['armor-of-shadows','lessons-of-the-first-ones','lessons-of-the-first-ones~2'],
        'invocation-feat':['alert'], 'invocation-feat-lessons-of-the-first-ones~2':['skilled']}},
    ]
    const sheet=derive(draft)
    const second=sheet.choices[2].find(choice=>choice.id==='invocation-feat-lessons-of-the-first-ones~2')!
    expect(second.value).toEqual(['skilled'])
    expect(second.options.some(option=>option.id==='alert')).toBe(false)
  })
  it('не предлагает заговор с дальностью касания для Мистического копья', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['eldritch-blast','chill-touch'],invocations:['armor-of-shadows']}},
      {classId:'warlock',choices:{invocations:['armor-of-shadows','eldritch-spear','eldritch-mind']}},
    ]
    const choice=derive(draft).choices[2].find(entry=>entry.id==='invocation-spell-eldritch-spear')!
    expect(choice.options.some(option=>option.id==='eldritch-blast')).toBe(true)
    expect(choice.options.some(option=>option.id==='chill-touch')).toBe(false)
  })
  it('учитывает дальность и тип броска заговоров дополнений для воззваний', () => {
    const draft=createDraft('2024')
    draft.target=2
    draft.levels=[
      {classId:'warlock',choices:{cantrips:['mind-sliver','thunderclap'],invocations:['armor-of-shadows']}},
      {classId:'warlock',choices:{invocations:['armor-of-shadows','eldritch-spear','eldritch-mind']}},
    ]
    const choices=derive(draft).choices[2]
    const invocation=choices.find(entry=>entry.id==='invocations')!
    expect(invocation.options.some(option=>option.id==='repelling-blast')).toBe(false)
    const spells=choices.find(entry=>entry.id==='invocation-spell-eldritch-spear')!
    expect(spells.options.some(option=>option.id==='mind-sliver')).toBe(true)
    expect(spells.options.some(option=>option.id==='thunderclap')).toBe(false)
  })
  it('содержит 12 классов и списки заклинаний для обеих редакций', () => {
    for (const catalog of Object.values(catalogs)) {
      expect(catalog.classes).toHaveLength(12)
      expect(catalog.spells.length).toBeGreaterThan(250)
    }
  })
  it('считает модификаторы, очки и броски', () => {
    expect(modifier(9)).toBe(-1)
    expect(pointCost([15, 15, 15, 8, 8, 8])).toBe(27)
    expect(pointCost([16, 8, 8, 8, 8, 8])).toBe(Infinity)
    expect(rollScores(() => 0.5)).toEqual([12, 12, 12, 12, 12, 12])
  })
  it('считает хиты, кости хитов и мастерство по порядку классов', () => {
    const draft = createDraft('2014')
    Object.assign(draft, { species: 'human', background: 'acolyte', target: 5, base: [15, 14, 13, 8, 12, 10] })
    draft.options.multiclass = true
    draft.levels = ['fighter', 'rogue', 'fighter', 'fighter', 'fighter'].map(classId => ({ classId, choices: {} }))
    const sheet = derive(draft)
    expect(sheet.classLevels).toEqual({ fighter: 4, rogue: 1 })
    expect(sheet.hitDice).toEqual({ 10: 4, 8: 1 })
    expect(sheet.proficiency).toBe(3)
    expect(sheet.hp).toBe(43)
  })
  it('повторно проверяет требования к мультиклассу после ранней правки', () => {
    const draft = createDraft('2024')
    Object.assign(draft, { target: 2, base: [15, 8, 14, 13, 12, 10] })
    draft.levels = [{ classId: 'fighter', choices: {} }, { classId: 'rogue', choices: {} }]
    expect(derive(draft).issues.some(issue => issue.step === 2 && issue.message.includes('Ловкость'))).toBe(true)
  })
  it('учитывает разное получение подкласса жрецом', () => {
    for (const edition of ['2014', '2024'] as const) {
      const draft = createDraft(edition)
      draft.levels = [{ classId: 'cleric', choices: {} }]
      expect(derive(draft).choices[1]?.some(choice => choice.id === 'subclass')).toBe(edition === '2014')
    }
  })
})

describe('пограничные случаи двух редакций', () => {
  it('не записывает щит в обязательный выбор оружия', () => {
    const draft = createDraft('2014')
    draft.levels = [{classId:'fighter',choices:{'class-kit-1':['martial-shield']}}]
    const weapon=derive(draft).choices[1].find(choice=>choice.id.includes('weapon'))
    expect(weapon?.value).toEqual([])
    expect(weapon?.options.some(option=>option.id==='shield')).toBe(false)
  })
  it('раздельно считает ячейки при раннем мультиклассе жреца с паладином', () => {
    for (const edition of ['2014','2024'] as const) {
      const draft=createDraft(edition)
      Object.assign(draft,{target:2,base:[15,10,12,8,14,13]})
      draft.options.multiclass=true
      draft.levels=[{classId:'cleric',choices:{}},{classId:'paladin',choices:{}}]
      expect(derive(draft).slots).toEqual(edition==='2024'?[3]:[2])
    }
  })
  it('сохраняет минимум одного хита при низком броске каждого уровня', () => {
    const draft=createDraft('2024')
    Object.assign(draft,{target:2,base:[15,14,8,12,13,10]})
    draft.levels=[{classId:'fighter',choices:{}},{classId:'fighter',choices:{},hpMode:'roll',hpRoll:1}]
    expect(derive(draft).hp).toBe(10)
  })
  it('предлагает оружейное мастерство паладину, следопыту и плуту', () => {
    for (const classId of ['paladin','ranger','rogue']) {
      const draft=createDraft('2024')
      draft.levels=[{classId,choices:{}}]
      expect(derive(draft).choices[1].find(choice=>choice.id==='weapon-mastery')?.count).toBe(2)
    }
  })
  it('показывает русское название мастерства при выборе оружия', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    const options=derive(draft).choices[1].find(choice=>choice.id==='weapon-mastery')!.options
    expect(options.find(option=>option.id==='dagger')?.description).toBe('Быстрый удар')
  })
  it('показывает помеху от тяжёлого оружия и отсутствие владения в редакции 2024', () => {
    const draft=createDraft('2024')
    draft.base=[12,12,14,10,10,10]
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'greatsword',quantity:1},{id:'longbow',quantity:1}]
    let sheet=derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='greatsword')?.detail).toContain('Сила ниже 13')
    expect(sheet.attacks.find(attack=>attack.id==='longbow')?.detail).toContain('Ловкость ниже 13')
    expect(sheet.attacks.find(attack=>attack.id==='greatsword')?.detail).toContain('Нет владения оружием')
    draft.base=[13,13,14,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    sheet=derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='greatsword')?.detail).not.toContain('Сила ниже 13')
    expect(sheet.attacks.find(attack=>attack.id==='longbow')?.detail).not.toContain('Ловкость ниже 13')
    expect(sheet.attacks.find(attack=>attack.id==='greatsword')?.detail).not.toContain('Нет владения оружием')
  })
  it('отмечает помеху Скрытности от надетого доспеха 2024 года', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'chain-mail',quantity:1},{id:'breastplate',quantity:1},{id:'half-plate',quantity:1}]
    draft.armor='chain-mail'
    expect(derive(draft).skills.find(skill=>skill.id==='stealth')?.disadvantage).toBe(true)
    draft.armor='half-plate'
    expect(derive(draft).skills.find(skill=>skill.id==='stealth')?.disadvantage).toBe(true)
    draft.armor='breastplate'
    expect(derive(draft).skills.find(skill=>skill.id==='stealth')?.disadvantage).toBe(false)
    draft.armor='none'
    expect(derive(draft).skills.find(skill=>skill.id==='stealth')?.disadvantage).toBe(false)
  })
  it('одинаково рассчитывает оба сохранённых ID полулат 2024 года', () => {
    const draft=createDraft('2024')
    draft.base=[12,14,14,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    for(const id of ['half-plate','half-plate-armor']){
      draft.bonusGear=[{id,quantity:1}]
      draft.armor=id
      const sheet=derive(draft)
      expect(sheet.armor,id).toBe(17)
      expect(sheet.skills.find(skill=>skill.id==='stealth')?.disadvantage,id).toBe(true)
    }
  })
  it('учитывает кольцо защиты только пока оно отмечено как надетое и настроенное', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'ring-of-protection',quantity:1}]
    const base=derive(draft)
    Object.assign(draft,{activeMagic:['ring-of-protection']})
    const active=derive(draft)
    expect(active.armor).toBe(base.armor+1)
    for(const save of base.saves)expect(active.saves.find(entry=>entry.id===save.id)?.value).toBe(save.value+1)
    draft.bonusGear=[]
    expect(derive(draft).armor).toBe(base.armor)
  })
  it('учитывает плащ защиты и складывает его бонус с кольцом', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'ring-of-protection',quantity:1},{id:'cloak-of-protection',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['ring-of-protection','cloak-of-protection']
    const active=derive(draft)
    expect(active.armor).toBe(base.armor+2)
    expect(combatValues(active)).toContainEqual(['Магическая защита','кольцо +1, плащ +1 к КД и спасброскам'])
    for(const save of base.saves)expect(active.saves.find(entry=>entry.id===save.id)?.value).toBe(save.value+2)
    draft.activeMagic=['ring-of-protection']
    expect(derive(draft).armor).toBe(base.armor+1)
  })
  it('учитывает камень удачи только при настройке и наличии в инвентаре', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'stone-of-good-luck-luckstone',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['stone-of-good-luck-luckstone']
    const active=derive(draft)
    expect(active.armor).toBe(base.armor)
    expect(active.values).toEqual(base.values)
    expect(active.initiative).toBe(base.initiative+1)
    expect(active.passive).toBe(base.passive+1)
    for(const skill of base.skills)expect(active.skills.find(entry=>entry.id===skill.id)?.value).toBe(skill.value+1)
    for(const save of base.saves)expect(active.saves.find(entry=>entry.id===save.id)?.value).toBe(save.value+1)
    draft.bonusGear.push({id:'ring-of-protection',quantity:1},{id:'cloak-of-protection',quantity:1})
    draft.activeMagic.push('ring-of-protection','cloak-of-protection')
    const combined=derive(draft)
    expect(combined.armor).toBe(base.armor+2)
    for(const save of base.saves)expect(combined.saves.find(entry=>entry.id===save.id)?.value).toBe(save.value+3)
    expect(combatValues(combined)).toContainEqual(['Камень удачи','+1 к проверкам характеристик и спасброскам'])
    draft.bonusGear=[]
    expect(derive(draft).initiative).toBe(base.initiative)
  })
  it('предупреждает о превышении отмеченного лимита настройки с учётом уровня артефактора', () => {
    const draft=createDraft('2024')
    const ids=['ring-of-protection','cloak-of-protection','stone-of-good-luck-luckstone','amulet-of-health']
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=ids.map(id=>({id,quantity:1}))
    draft.activeMagic=ids
    const sheet=derive(draft)
    expect(sheet.attunementCount).toBe(4)
    expect(sheet.attunementLimit).toBe(3)
    expect(sheet.issues.some(issue=>issue.message.includes('Превышен лимит настройки'))).toBe(true)
    draft.bonusGear.push({id:'ring-of-invisibility',quantity:1})
    draft.activeMagic.push('ring-of-invisibility','ring-of-invisibility')
    expect(derive(draft).attunementCount).toBe(5)
    const ring=derive(draft).items.find(item=>item.id==='ring-of-invisibility')!
    expect(inventoryItemState(derive(draft),ring)).toBe('× 1 · настроен')
    draft.activeMagic=draft.activeMagic.filter(id=>id!=='ring-of-invisibility')
    expect(inventoryItemState(derive(draft),ring)).toBe('× 1')
    draft.activeMagic.push('ring-of-invisibility')
    draft.target=10
    draft.levels=Array.from({length:10},()=>({classId:'artificer',choices:{}}))
    const artificer=derive(draft)
    expect(artificer.attunementLimit).toBe(4)
    expect(artificer.issues.some(issue=>issue.message.includes('Превышен лимит настройки'))).toBe(true)
    draft.target=14
    draft.levels=Array.from({length:14},()=>({classId:'artificer',choices:{}}))
    expect(derive(draft).issues.some(issue=>issue.message.includes('Превышен лимит настройки'))).toBe(false)
    draft.bonusGear=[]
    expect(derive(draft).attunementCount).toBe(0)
  })
  it('учитывает наручи защиты без доспеха и щита при ручном и автоматическом выборе', () => {
    const draft=createDraft('2024')
    draft.base=[10,14,10,10,10,10]
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'bracers-of-defense',quantity:1},{id:'leather-armor',quantity:1},{id:'shield',quantity:1}]
    draft.armor='none'
    draft.shield=false
    const base=derive(draft)
    draft.activeMagic=['bracers-of-defense']
    expect(derive(draft).armor).toBe(base.armor+2)
    draft.armor='auto'
    expect(derive(draft).armorId).toBe('none')
    expect(derive(draft).armor).toBe(base.armor+2)
    draft.armor='leather-armor'
    expect(derive(draft).armor).toBe(13)
    draft.armor='none'
    draft.shield=true
    expect(derive(draft).armor).toBe(base.armor)
    expect(derive(draft).bracersDefenseActive).toBe(false)
  })
  it('учитывает выбранный бонус общей записи магического доспеха', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'leather-armor',quantity:1},{id:'armor-1-2-or-3',quantity:1}]
    draft.armor='leather-armor'
    const base=derive(draft)
    draft.magicArmorTargets={'armor-1-2-or-3':'leather-armor'}
    expect(derive(draft).armor).toBe(base.armor)
    draft.magicArmorBonuses={'armor-1-2-or-3':2}
    expect(derive(draft).armor).toBe(base.armor+2)
    draft.magicArmorBonuses={'armor-1-2-or-3':4}
    expect(derive(draft).armor).toBe(base.armor)
  })
  it('различает обычный и магические экземпляры одного доспеха', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.base=[10,14,10,10,10,10]
    draft.armor='leather-armor'
    draft.bonusGear=[{id:'leather-armor',quantity:3},{id:'armor-1',quantity:1},{id:'armor-3',quantity:1}]
    draft.magicArmorTargets={'armor-1':'leather-armor','armor-3':'leather-armor'}
    expect(derive(draft).magicArmorBonus).toBe(3)
    draft.magicArmorChoices={'leather-armor':'armor-1'}
    expect(derive(draft).magicArmorBonus).toBe(1)
    draft.magicArmorChoices={'leather-armor':'none'}
    expect(derive(draft).magicArmorBonus).toBe(0)
    draft.bonusGear[0].quantity=2
    expect(derive(draft).magicArmorBonus).toBe(3)
  })
  it('учитывает магический доспех при ручном и автоматическом выборе', () => {
    const draft=createDraft('2024')
    draft.base=[10,16,10,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'leather-armor',quantity:1},{id:'armor-3',quantity:1}]
    draft.shield=false
    draft.armor='leather-armor'
    const base=derive(draft)
    draft.magicArmorTargets={'armor-3':'leather-armor'}
    expect(derive(draft).armor).toBe(base.armor+3)
    draft.armor='none'
    const unarmored=derive(draft)
    draft.magicArmorTargets={}
    expect(derive(draft).armor).toBe(unarmored.armor)
    draft.armor='auto'
    draft.magicArmorTargets={'armor-3':'leather-armor'}
    expect(derive(draft).armorId).toBe('leather-armor')
    expect(derive(draft).armor).toBe(base.armor+3)
    draft.bonusGear=draft.bonusGear.filter(item=>item.id!=='armor-3')
    draft.armor='leather-armor'
    expect(derive(draft).armor).toBe(base.armor)
  })
  it('учитывает выбранный бонус общей записи магического щита', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'shield',quantity:1},{id:'shield-1-2-or-3',quantity:1}]
    draft.shield=true
    const base=derive(draft)
    draft.magicShield='shield-1-2-or-3'
    expect(derive(draft).armor).toBe(base.armor)
    draft.magicShieldChoice=3
    expect(derive(draft).armor).toBe(base.armor+3)
    draft.magicShieldChoice=4
    expect(derive(draft).armor).toBe(base.armor)
    draft.shield=false
    draft.magicShieldChoice=2
    expect(derive(draft).magicShieldBonus).toBe(0)
  })
  it('учитывает выбранный магический щит только при его использовании и обучении', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'shield',quantity:1},{id:'shield-2',quantity:1}]
    draft.shield=true
    const base=derive(draft)
    draft.magicShield='shield-2'
    expect(derive(draft).armor).toBe(base.armor+2)
    draft.shield=false
    const stowed=derive(draft)
    draft.magicShield=''
    expect(derive(draft).armor).toBe(stowed.armor)
    draft.magicShield='shield-2'
    draft.shield=true
    draft.bonusGear=[{id:'shield',quantity:1}]
    expect(derive(draft).armor).toBe(base.armor)
    draft.bonusGear=[{id:'shield',quantity:1},{id:'shield-2',quantity:1}]
    draft.levels=[{classId:'wizard',choices:{}}]
    const wizard=derive(draft)
    draft.magicShield=''
    expect(derive(draft).armor).toBe(wizard.armor)
  })
  it('применяет выбранную величину из общей записи магического оружия', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'weapon-1-2-or-3',quantity:1},{id:'longsword',quantity:1}]
    const base=derive(draft).attacks.find(attack=>attack.id==='longsword')!
    draft.magicWeaponTargets={'weapon-1-2-or-3':'longsword'}
    expect(derive(draft).attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.bonus)
    draft.magicWeaponBonuses={'weapon-1-2-or-3':3}
    const active=derive(draft).attacks.find(attack=>attack.id==='longsword')!
    expect(active.bonus).toBe(base.bonus+3)
    expect(active.name).toContain('+3')
    draft.bonusGear.push({id:'weapon-3',quantity:1})
    draft.bonusGear.find(item=>item.id==='longsword')!.quantity=2
    draft.magicWeaponTargets['weapon-3']='longsword'
    expect(derive(draft).attacks.filter(attack=>attack.name==='Длинный меч +3')).toHaveLength(1)
    draft.bonusGear=draft.bonusGear.filter(item=>item.id!=='weapon-3')
    draft.bonusGear.find(item=>item.id==='longsword')!.quantity=1
    draft.magicWeaponBonuses={'weapon-1-2-or-3':4}
    expect(derive(draft).attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.bonus)
  })
  it('показывает отдельные атаки для одинакового оружия с разными бонусами', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'weapon-1',quantity:1},{id:'weapon-2',quantity:1},{id:'longsword',quantity:3}]
    draft.magicWeaponTargets={'weapon-1':'longsword','weapon-2':'longsword'}
    const sheet=derive(draft)
    const attacks=sheet.attacks.filter(attack=>attack.name.startsWith('Длинный меч'))
    expect(attacks.map(attack=>attack.name)).toEqual(['Длинный меч','Длинный меч +1','Длинный меч +2'])
    expect(attacks[1].bonus).toBe(attacks[0].bonus+1)
    expect(attacks[2].bonus).toBe(attacks[0].bonus+2)
    expect(sheet.issues.some(issue=>issue.message.includes('магического оружия больше'))).toBe(false)
    draft.bonusGear[2].quantity=1
    expect(derive(draft).issues.some(issue=>issue.message.includes('магического оружия больше'))).toBe(true)
  })
  it('учитывает выбранный бонус магического оружия только для связанного оружия', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'weapon-2',quantity:1},{id:'longsword',quantity:1},{id:'shortbow',quantity:1}]
    const base=derive(draft)
    draft.magicWeaponTargets={'weapon-2':'longsword'}
    const active=derive(draft)
    expect(active.attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.attacks.find(attack=>attack.id==='longsword')!.bonus+2)
    expect(active.attacks.find(attack=>attack.id==='shortbow')!.bonus).toBe(base.attacks.find(attack=>attack.id==='shortbow')!.bonus)
    expect(active.attacks.find(attack=>attack.id==='longsword')!.detail).toContain('магическое оружие +2')
    draft.bonusGear=draft.bonusGear.filter(item=>item.id!=='weapon-2')
    expect(derive(draft).attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.attacks.find(attack=>attack.id==='longsword')!.bonus)
  })
  it('показывает преимущество эльфийских сапог и плаща и его отмену помехой доспеха', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'boots-of-elvenkind',quantity:1},{id:'cloak-of-elvenkind',quantity:1},{id:'plate-armor',quantity:1}]
    draft.armor='none'
    draft.activeMagic=['boots-of-elvenkind','cloak-of-elvenkind']
    const stealth=derive(draft).skills.find(skill=>skill.id==='stealth')!
    expect(stealth.advantage).toBe(true)
    expect(skillRollStatus(stealth)).toContain('Преимущество')
    draft.armor='plate-armor'
    const armored=derive(draft).skills.find(skill=>skill.id==='stealth')!
    expect(armored.disadvantage).toBe(true)
    expect(skillRollStatus(armored)).toContain('отменяют друг друга')
    draft.activeMagic=[]
    expect(skillRollStatus(derive(draft).skills.find(skill=>skill.id==='stealth')!)).toContain('Помеха')
  })
  it('отдельно показывает скорость плавания от надетого кольца', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'ring-of-swimming',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['ring-of-swimming']
    const active=derive(draft)
    expect(active.speed).toBe(base.speed)
    expect(combatValues(active)).toContainEqual(['Скорость плавания','40 фт. · кольцо плавания'])
    expect(inventoryItemState(active,active.items.find(item=>item.id==='ring-of-swimming')!)).toBe('× 1 · используется')
    expect(active.attunementCount).toBe(0)
    draft.bonusGear=[]
    expect(combatValues(derive(draft)).some(([label])=>label==='Скорость плавания')).toBe(false)
  })
  it('учитывает сапоги скорости и прыжков при недостаточной Силе для тяжёлых доспехов', () => {
    const draft=createDraft('2024')
    draft.base=[10,10,10,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'boots-of-striding-and-springing',quantity:1},{id:'plate-armor',quantity:1}]
    draft.armor='plate-armor'
    const base=derive(draft)
    expect(base.speed).toBe(20)
    draft.activeMagic=['boots-of-striding-and-springing']
    const active=derive(draft)
    expect(active.speed).toBe(30)
    expect(active.stridingBoots).toBe(true)
    expect(itemContext(active,'plate-armor').some(([,value])=>value.includes('−10 футов'))).toBe(false)
    draft.bonusGear=[]
    expect(derive(draft).stridingBoots).toBe(false)
  })
  it('учитывает очи обмана только пока они надеты и не занимает слот настройки', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'eyes-of-deceit',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['eyes-of-deceit']
    const active=derive(draft)
    expect(active.skills.find(skill=>skill.id==='deception')!.value).toBe(base.skills.find(skill=>skill.id==='deception')!.value+5)
    expect(inventoryItemState(active,active.items.find(item=>item.id==='eyes-of-deceit')!)).toBe('× 1 · используется')
    expect(active.skills.find(skill=>skill.id==='persuasion')!.value).toBe(base.skills.find(skill=>skill.id==='persuasion')!.value)
    expect(active.attunementCount).toBe(0)
    draft.bonusGear=[]
    expect(derive(draft).skills.find(skill=>skill.id==='deception')!.value).toBe(base.skills.find(skill=>skill.id==='deception')!.value)
  })
  it('применяет выбранный вид общего пояса силы великана только после настройки', () => {
    const draft=createDraft('2024')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.base=[10,10,10,10,10,10]
    draft.bonusGear=[{id:'belt-of-giant-strength',quantity:1}]
    draft.giantBeltVariant='belt-of-fire-giant-strength'
    expect(derive(draft).values.str).toBe(10)
    draft.activeMagic=['belt-of-giant-strength']
    expect(derive(draft).values.str).toBe(25)
    draft.giantBeltVariant='unknown'
    expect(derive(draft).values.str).toBe(10)
    draft.bonusGear=[]
    draft.giantBeltVariant='belt-of-fire-giant-strength'
    expect(derive(draft).values.str).toBe(10)
  })
  it('учитывает варианты пояса силы великана и не складывает их с рукавицами', () => {
    const draft=createDraft('2024')
    draft.base=[10,10,10,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    for(const [id,score] of Object.entries({'belt-of-hill-giant-strength':21,'belt-of-frost-giant-strength':23,'belt-of-stone-giant-strength':23,'belt-of-fire-giant-strength':25,'belt-of-cloud-giant-strength':27,'belt-of-storm-giant-strength':29})){
      draft.bonusGear=[{id,quantity:1},{id:'gauntlets-of-ogre-power',quantity:1}]
      draft.activeMagic=[id,'gauntlets-of-ogre-power']
      expect(derive(draft).values.str,id).toBe(score)
      draft.activeMagic=['gauntlets-of-ogre-power']
      expect(derive(draft).values.str,id).toBe(19)
    }
  })
  it('учитывает рукавицы силы огра в атаках и требованиях доспеха', () => {
    const draft=createDraft('2024')
    draft.base=[10,10,10,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'gauntlets-of-ogre-power',quantity:1},{id:'greatsword',quantity:1},{id:'plate-armor',quantity:1}]
    draft.armor='plate-armor'
    draft.shield=false
    const base=derive(draft)
    draft.activeMagic=['gauntlets-of-ogre-power']
    const active=derive(draft)
    expect(active.values.str).toBe(19)
    expect(active.attacks.find(a=>a.id==='greatsword')!.bonus).toBe(base.attacks.find(a=>a.id==='greatsword')!.bonus+4)
    expect(active.attacks.find(a=>a.id==='greatsword')!.damage).toContain('+4')
    expect(active.speed).toBe(base.speed+10)
    draft.base=[20,10,10,10,10,10]
    expect(derive(draft).values.str).toBe(20)
    draft.bonusGear=[]
    draft.base=[10,10,10,10,10,10]
    expect(derive(draft).values.str).toBe(10)
  })
  it('применяет повязку интеллекта к магии и проверкам, пока она надета и настроена', () => {
    const draft=createDraft('2024')
    draft.base=[10,10,10,12,10,10]
    draft.levels=[{classId:'wizard',choices:{cantrips:['fire-bolt']}}]
    draft.bonusGear=[{id:'headband-of-intellect',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['headband-of-intellect']
    const active=derive(draft)
    expect(active.values.int).toBe(19)
    expect(active.mods.int).toBe(4)
    expect(active.skills.find(skill=>skill.id==='arcana')!.value).toBe(base.skills.find(skill=>skill.id==='arcana')!.value+3)
    expect(active.magic[0].dc).toBe(base.magic[0].dc+3)
    expect(active.magic[0].attack).toBe(base.magic[0].attack+3)
    draft.base=[10,10,10,20,10,10]
    expect(derive(draft).values.int).toBe(20)
    draft.bonusGear=[]
    draft.base=[10,10,10,12,10,10]
    expect(derive(draft).values.int).toBe(12)
  })
  it('применяет настроенный амулет здоровья к Телосложению и зависимым значениям', () => {
    const draft=createDraft('2024')
    draft.base=[10,10,12,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'amulet-of-health',quantity:1}]
    const base=derive(draft)
    draft.activeMagic=['amulet-of-health']
    const active=derive(draft)
    expect(active.values.con).toBe(19)
    expect(active.mods.con).toBe(4)
    expect(active.hp).toBe(base.hp+3)
    expect(active.saves.find(save=>save.id==='con')?.value).toBe(base.saves.find(save=>save.id==='con')!.value+3)
    draft.base=[10,10,20,10,10,10]
    expect(derive(draft).values.con).toBe(20)
    draft.base=[10,10,12,10,10,10]
    draft.levels=[{classId:'barbarian',choices:{}}]
    expect(derive(draft).armor).toBe(14)
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[]
    expect(derive(draft).values.con).toBe(base.values.con)
  })
  it('рассчитывает КД для всех базовых доспехов редакции 2024', () => {
    const draft=createDraft('2024')
    draft.base=[15,14,14,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    const expected:Record<string,number>={
      'padded-armor':13,'leather-armor':13,'studded-leather-armor':14,
      'hide-armor':14,'chain-shirt':15,'scale-mail':16,'breastplate':16,'half-plate':17,'half-plate-armor':17,
      'ring-mail':14,'chain-mail':16,'splint-armor':17,'plate-armor':18,
    }
    const armor=catalogFor('2024','all').items.filter(item=>item.kind==='armor'&&item.id!=='shield')
    expect(armor.map(item=>item.id).sort()).toEqual(Object.keys(expected).sort())
    for(const item of armor){
      draft.bonusGear=[{id:item.id,quantity:1}]
      draft.armor=item.id
      expect(derive(draft).armor,item.id).toBe(expected[item.id])
    }
  })
})

describe.each(['2014','2024'] as const)('сборка героев %s', edition=>{
  for (const characterClass of catalogs[edition].classes) {
    it('завершает развитие класса «'+characterClass.name+'» до 20-го уровня',()=>{
      const draft=createDraft(edition)
      Object.assign(draft,{target:20,name:'Тестовый герой',species:edition==='2014'?'human':'dwarf',background:edition==='2014'?'acolyte':'soldier',base:[15,14,13,12,10,8]})
      draft.levels=Array.from({length:20},()=>({classId:characterClass.id,choices:{}}))
      for(let pass=0;pass<340;pass++){
        const sheet=derive(draft)
        const pending=Object.entries(sheet.choices).sort(([a],[b])=>Number(a)-Number(b)).flatMap(([step,choices])=>choices.map(choice=>({step:Number(step),choice}))).find(({choice})=>!choice.optional&&choice.value.length<choice.count)
        if(!pending)break
        const {step,choice}=pending
        const value=[...choice.value,...choice.options.filter(option=>!choice.value.includes(option.id)).map(option=>option.id)].slice(0,choice.count)
        if(value.length!==choice.count)throw new Error('Недостаточно вариантов: '+choice.name)
        const settings=step<=0?draft.origin:draft.levels[step-1].choices
        settings[choice.id]=value
      }
      const sheet=derive(draft)
      for(const choices of Object.values(sheet.choices)) expect(new Set(choices.map(choice=>choice.id)).size).toBe(choices.length)
      expect(sheet.issues).toEqual([])
      expect(sheet.classLevels[characterClass.id]).toBe(20)
      expect(sheet.ready).toBe(true)
    })
  }
})

describe('магические предметы в редакции 2014', () => {
  it('применяет настроенные предметы и считает лимит настройки', () => {
    const draft=createDraft('2014')
    draft.base=[10,10,12,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'plate-armor',quantity:1},{id:'amulet-of-health',quantity:1},
      {id:'ring-of-protection',quantity:1},{id:'cloak-of-protection',quantity:1},
      {id:'boots-of-striding-and-springing',quantity:1},{id:'gauntlets-of-ogre-power',quantity:1}]
    draft.armor='plate-armor'
    const base=derive(draft)
    expect(base.values.con).toBe(12)
    expect(base.speed).toBe(20)
    draft.activeMagic=['amulet-of-health','ring-of-protection','cloak-of-protection',
      'boots-of-striding-and-springing','gauntlets-of-ogre-power']
    const active=derive(draft)
    expect(active.values.con).toBe(19)
    expect(active.values.str).toBe(19)
    expect(active.armor).toBe(base.armor+2)
    expect(active.saves.find(save=>save.id==='con')!.value).toBe(base.saves.find(save=>save.id==='con')!.value+5)
    expect(active.speed).toBe(30)
    expect(active.attunementCount).toBe(5)
    expect(active.attunementLimit).toBe(3)
    expect(active.issues.some(issue=>issue.message.includes('Превышен лимит настройки'))).toBe(true)
    draft.activeMagic=[]
    const off=derive(draft)
    expect(off.values.con).toBe(12)
    expect(off.armor).toBe(base.armor)
    expect(off.speed).toBe(20)
    expect(off.attunementCount).toBe(0)
  })

  it('позволяет артефактору 14 уровня игнорировать требования настройки', () => {
    const draft=createDraft('2014')
    draft.base=[10,14,14,16,10,10]
    draft.target=14
    draft.levels=Array.from({length:14},()=>({classId:'artificer',choices:{}}))
    for(let pass=0;pass<340;pass++){
      const sheet=derive(draft)
      const pending=Object.entries(sheet.choices).sort(([a],[b])=>Number(a)-Number(b)).flatMap(([step,choices])=>choices.map(choice=>({step:Number(step),choice}))).find(({choice})=>!choice.optional&&choice.value.length<choice.count)
      if(!pending)break
      const {step,choice}=pending
      const value=[...choice.value,...choice.options.filter(option=>!choice.value.includes(option.id)).map(option=>option.id)].slice(0,choice.count)
      if(value.length!==choice.count)throw new Error('Недостаточно вариантов: '+choice.name)
      const settings=step<=0?draft.origin:draft.levels[step-1].choices
      settings[choice.id]=value
    }
    draft.bonusGear=[{id:'rod-of-the-pact-keeper',quantity:1}]
    draft.activeMagic=['rod-of-the-pact-keeper']
    const sheet=derive(draft)
    expect(sheet.issues.some(issue=>issue.message.includes('Требуется уровень колдуна'))).toBe(false)
    expect(sheet.attunedItems).toContain('rod-of-the-pact-keeper')
  })

  it('сохраняет редкость зелья лечения 2014 при слиянии каталога', () => {
    const potion=catalogFor('2014','all').items.find(item=>item.id==='potion-of-healing')
    expect(potion?.rarity).toBeTruthy()
  })
})

describe('общие магические предметы +1/+2/+3 в редакции 2014', () => {
  it('добавляет выбранный бонус оружия к атаке и урону', () => {
    const draft=createDraft('2014')
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'longsword',quantity:1},{id:'weapon-1-2-or-3',quantity:1}]
    const base=derive(draft).attacks.find(attack=>attack.id==='longsword')!
    draft.magicWeaponTargets={'weapon-1-2-or-3':'longsword'}
    expect(derive(draft).attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.bonus)
    draft.magicWeaponBonuses={'weapon-1-2-or-3':2}
    const active=derive(draft).attacks.find(attack=>attack.id==='longsword')!
    expect(active.bonus).toBe(base.bonus+2)
    expect(active.name).toContain('+2')
    draft.magicWeaponBonuses={'weapon-1-2-or-3':4}
    expect(derive(draft).attacks.find(attack=>attack.id==='longsword')!.bonus).toBe(base.bonus)
  })

  it('добавляет выбранный бонус доспеха к КД', () => {
    const draft=createDraft('2014')
    draft.levels=[{classId:'wizard',choices:{}}]
    draft.bonusGear=[{id:'leather-armor',quantity:1},{id:'armor-1-2-or-3',quantity:1}]
    draft.armor='leather-armor'
    const base=derive(draft).armor
    draft.magicArmorTargets={'armor-1-2-or-3':'leather-armor'}
    expect(derive(draft).armor).toBe(base)
    draft.magicArmorBonuses={'armor-1-2-or-3':2}
    expect(derive(draft).armor).toBe(base+2)
  })

  it('применяет магический бонус щита в 2014 и без владения', () => {
    const wizard=createDraft('2014')
    wizard.levels=[{classId:'wizard',choices:{}}]
    wizard.bonusGear=[{id:'shield',quantity:1},{id:'shield-1-2-or-3',quantity:1}]
    wizard.shield=true
    const base=derive(wizard).armor
    wizard.magicShield='shield-1-2-or-3'
    wizard.magicShieldChoice=3
    expect(derive(wizard).armor).toBe(base+3)
    expect(derive(wizard).magicShieldBonus).toBe(3)

    const fighter=createDraft('2014')
    fighter.levels=[{classId:'fighter',choices:{}}]
    fighter.bonusGear=[{id:'shield',quantity:1},{id:'shield-1-2-or-3',quantity:1}]
    fighter.shield=true
    const fighterBase=derive(fighter).armor
    fighter.magicShield='shield-1-2-or-3'
    fighter.magicShieldChoice=2
    expect(derive(fighter).armor).toBe(fighterBase+2)
  })

  it('добавляет бонус палочки боевого мага к атаке заклинаний', () => {
    const draft=createDraft('2014')
    draft.levels=[{classId:'wizard',choices:{cantrips:['fire-bolt']}}]
    draft.bonusGear=[{id:'wand-of-the-war-mage-1-2-or-3',quantity:1}]
    draft.activeMagic=['wand-of-the-war-mage-1-2-or-3']
    draft.heldMagic=['wand-of-the-war-mage-1-2-or-3']
    const before=derive({...draft,activeMagic:[],heldMagic:[]})
    const after=derive({...draft,magicItemBonuses:{'wand-of-the-war-mage-1-2-or-3':2}})
    expect(after.magic.find(source=>source.id==='wizard')!.attack).toBe(before.magic.find(source=>source.id==='wizard')!.attack+2)
    expect(after.magic.find(source=>source.id==='wizard')!.dc).toBe(before.magic.find(source=>source.id==='wizard')!.dc)
  })

  it('добавляет бонус жезла договора колдуну', () => {
    const draft=createDraft('2014')
    draft.levels=[{classId:'warlock',choices:{cantrips:['eldritch-blast']}}]
    draft.bonusGear=[{id:'rod-of-the-pact-keeper',quantity:1}]
    draft.activeMagic=['rod-of-the-pact-keeper']
    draft.heldMagic=['rod-of-the-pact-keeper']
    const before=derive({...draft,activeMagic:[],heldMagic:[]})
    const after=derive({...draft,magicItemBonuses:{'rod-of-the-pact-keeper':2}})
    const base=before.magic.find(source=>source.id==='warlock')!
    expect(after.magic.find(source=>source.id==='warlock')).toMatchObject({attack:base.attack+2,dc:base.dc+2})
  })
})

describe('стартовое снаряжение 2014 · стабильные выборы', () => {
  it('не теряет выбор инструмента барда при выборе остального набора', () => {
    const draft=createDraft('2014')
    draft.background='entertainer'
    draft.levels=[{classId:'bard',choices:{}}]
    const instrument=derive(draft).choices[1].find(choice=>choice.id.startsWith('class-')&&choice.name.includes('Музыкальный инструмент'))!
    expect(instrument).toBeDefined()
    draft.levels[0].choices[instrument.id]=['Флейта']
    draft.levels[0].choices['starting-gear']=['pack']
    draft.levels[0].choices['class-kit-0']=['rapier']
    draft.levels[0].choices['class-kit-1']=['diplomat-s-pack']
    const after=derive(draft)
    expect(after.choices[1].some(choice=>choice.id===instrument.id)).toBe(true)
    expect(after.choices[1].find(choice=>choice.id===instrument.id)!.value).toEqual(['Флейта'])
    expect(after.items.some(item=>item.id==='instrument:Флейта')).toBe(true)
  })

  it('подписывает инструменты класса и предыстории по-разному', () => {
    const draft=createDraft('2014')
    draft.background='entertainer'
    draft.levels=[{classId:'bard',choices:{}}]
    const names=derive(draft).choices[1].filter(choice=>choice.name.includes('Музыкальный инструмент')).map(choice=>choice.name)
    expect(names).toHaveLength(2)
    expect(names.some(name=>name.includes('класс'))).toBe(true)
    expect(names.some(name=>name.includes('предыстори'))).toBe(true)
  })

  it('не теряет выбор оружия воина при изменении другого выбора набора', () => {
    const draft=createDraft('2014')
    draft.levels=[{classId:'fighter',choices:{'class-kit-1':['martial-shield']}}]
    const weapon=derive(draft).choices[1].find(choice=>choice.id.includes('weapon'))!
    expect(weapon).toBeDefined()
    draft.levels[0].choices[weapon.id]=['longsword']
    draft.levels[0].choices['starting-gear']=['pack']
    draft.levels[0].choices['class-kit-0']=['chain-mail']
    const after=derive(draft)
    expect(after.choices[1].some(choice=>choice.id===weapon.id)).toBe(true)
    expect(after.choices[1].find(choice=>choice.id===weapon.id)!.value).toEqual(['longsword'])
  })
})

describe('подтверждённые аудитом баги правил', () => {
  it('даёт барду 2024 «Коллегии доблести» воинское оружие, средние доспехи и щиты', () => {
    const draft=createDraft('2024')
    draft.target=3
    draft.levels=[{classId:'bard',choices:{}},{classId:'bard',choices:{}},{classId:'bard',choices:{subclass:['valor']}}]
    draft.bonusGear=[{id:'longsword',quantity:1}]
    const sheet=derive(draft)
    expect(sheet.profs).toEqual(expect.arrayContaining(['Воинское оружие','Средние доспехи','Щиты']))
    expect(sheet.attacks.find(attack=>attack.id==='longsword')?.proficient).toBe(true)
  })

  it('не удваивает прибавки характеристик полуэльфа 2014', () => {
    const draft=createDraft('2014')
    draft.species='half-elf'
    draft.base=[15,14,13,12,10,8]
    const sheet=derive(draft)
    expect(sheet.choices[-1].some(choice=>choice.id==='half-elf-boost')).toBe(false)
    expect(sheet.choices[-1].some(choice=>choice.id==='ancestry-scores')).toBe(true)
    draft.origin['ancestry-scores']=['str','dex']
    const values=derive(draft).values
    expect(values.str).toBe(16)
    expect(values.dex).toBe(15)
    expect(values.cha).toBe(10)
  })

  it('даёт Battle Smith владение воинским оружием в обеих редакциях', () => {
    for(const [edition,id] of [['2014','battlesmith'],['2024','battle-smith']] as const){
      const draft=createDraft(edition)
      draft.target=3
      draft.levels=[{classId:'artificer',choices:{}},{classId:'artificer',choices:{}},{classId:'artificer',choices:{subclass:[id]}}]
      expect(derive(draft).profs,edition).toContain('Воинское оружие')
    }
  })

  it('даёт следопыту 2024 две компетентности на 9 уровне и не дублирует языки', () => {
    const draft=createDraft('2024')
    draft.target=9
    draft.levels=Array.from({length:9},(_,index)=>({classId:'ranger',choices:(index===0?{'class-skills':['athletics','insight','survival']}:{}) as Record<string,string[]>}))
    const sheet=derive(draft)
    expect(sheet.choices[9].find(choice=>choice.id==='expertise')?.count).toBe(2)
    expect(sheet.choices[9].some(choice=>choice.id==='ranger-languages')).toBe(false)
    const level2=derive({...draft,target:2,levels:draft.levels.slice(0,2)})
    expect(level2.choices[2].find(choice=>choice.id==='expertise')?.count).toBe(1)
    expect(level2.choices[2].find(choice=>choice.id==='ranger-languages')?.count).toBe(2)
  })

  it('даёт бонусный заговор друида 2014 только Кругу земли', () => {
    const draft=createDraft('2014')
    draft.target=2
    draft.levels=[{classId:'druid',choices:{}},{classId:'druid',choices:{subclass:['moon']}}]
    expect(derive(draft).choices[2].find(choice=>choice.id==='cantrips')?.count).toBe(2)
    draft.levels[1].choices.subclass=['default']
    expect(derive(draft).choices[2].find(choice=>choice.id==='cantrips')?.count).toBe(3)
  })

  it('не выдаёт чародею 2024 Wish автоматически', () => {
    const draft=createDraft('2024')
    draft.target=20
    draft.levels=Array.from({length:20},()=>({classId:'sorcerer',choices:{}}))
    draft.levels[0].choices.cantrips=['fire-bolt']
    const sorcerer=derive(draft).magic.find(source=>source.id==='sorcerer')!
    expect(sorcerer.spells.some(({spell,status})=>spell.id==='wish'&&status.includes('Всегда подготовлено'))).toBe(false)
  })

  it('даёт владения мультикласса монаха 2024', () => {
    const draft=createDraft('2024')
    draft.options.multiclass=true
    draft.target=2
    draft.base=[8,13,8,13,13,10]
    draft.levels=[{classId:'wizard',choices:{}},{classId:'monk',choices:{}}]
    const sheet=derive(draft)
    expect(sheet.profs).toContain('Простое оружие')
    expect(sheet.profs).toContain('Короткий меч')
  })

  it('сохраняет снаряжение предыстории при выборе золота класса в 2014', () => {
    const draft=createDraft('2014')
    draft.background='entertainer'
    draft.target=1
    draft.levels=[{classId:'bard',choices:{'starting-gear':['cash'],'wealth-roll':['1'],'background-tool-instrument':['Флейта']}}]
    const sheet=derive(draft)
    expect(sheet.items.some(item=>item.id==='instrument:Флейта')).toBe(true)
    expect(sheet.items.some(item=>item.id==='costume')).toBe(true)
    expect(sheet.gold).toBe(25)
  })

  it('учитывает Харизму в КД барда «Коллегии танца» 2024', () => {
    const draft=createDraft('2024')
    draft.target=3
    draft.base=[8,14,12,10,10,16]
    draft.armor='none'
    draft.shield=false
    draft.levels=[{classId:'bard',choices:{}},{classId:'bard',choices:{}},{classId:'bard',choices:{subclass:['dance']}}]
    expect(derive(draft).armor).toBe(15)
  })
})

describe('второй раунд аудита: правила', () => {
  it('накладывает помехи за доспех и щит без владения в 2014', () => {
    const armored=createDraft('2014')
    armored.levels=[{classId:'wizard',choices:{}}]
    armored.bonusGear=[{id:'chain-mail',quantity:1}]
    armored.armor='chain-mail'
    const armorSheet=derive(armored)
    expect(armorSheet.armor).toBe(16)
    expect(armorSheet.armorTrainingPenalty).toBe(true)
    expect(armorSheet.saves.find(save=>save.id==='dex')?.disadvantage).toBe(true)
    expect(armorSheet.skills.find(skill=>skill.id==='athletics')?.disadvantage).toBe(true)

    const shielded=createDraft('2014')
    shielded.levels=[{classId:'wizard',choices:{}}]
    shielded.bonusGear=[{id:'shield',quantity:1}]
    shielded.shield=true
    const shieldSheet=derive(shielded)
    expect(shieldSheet.armorTrainingPenalty).toBe(true)
    expect(shieldSheet.saves.find(save=>save.id==='dex')?.disadvantage).toBe(true)
  })

  it('применяет критические попадания и половину мастерства Чемпиона 2014', () => {
    const draft=createDraft('2014')
    draft.target=8
    draft.levels=Array.from({length:8},()=>({classId:'fighter',choices:{}}))
    draft.levels[2].choices.subclass=['default']
    draft.bonusGear=[{id:'longsword',quantity:1}]
    const sheet=derive(draft)
    expect(sheet.attacks.find(attack=>attack.id==='longsword')?.detail).toContain('Критическое попадание: 19–20')
    expect(sheet.initiative).toBe(sheet.mods.dex+2)
    expect(sheet.skills.find(skill=>skill.id==='stealth')?.value).toBe(sheet.mods.dex+2)
  })

  it('даёт эффект именным магическим предметам в 2014 году', () => {
    const draft=createDraft('2014')
    draft.base=[12,14,14,10,10,10]
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.bonusGear=[{id:'sun-blade',quantity:1},{id:'belt-of-dwarvenkind',quantity:1}]
    draft.activeMagic=['sun-blade','belt-of-dwarvenkind']
    const sheet=derive(draft)
    expect(sheet.itemEffects['sun-blade']).toBeDefined()
    expect(sheet.itemEffects['belt-of-dwarvenkind']).toBeDefined()
    expect(sheet.values.con).toBe(16)
    expect(sheet.languages).toContain('Дварфский')
    expect(sheet.attacks.some(attack=>attack.id==='sun-blade')).toBe(true)
  })

  it('учитывает камень удачи в 2014 году для обоих идентификаторов', () => {
    for(const id of ['stone-of-good-luck-luckstone','stone-of-good-luck']){
      const draft=createDraft('2014')
      draft.levels=[{classId:'fighter',choices:{}}]
      draft.bonusGear=[{id,quantity:1}]
      const base=derive(draft)
      draft.activeMagic=[id]
      const active=derive(draft)
      expect(active.initiative,id).toBe(base.initiative+1)
      for(const skill of base.skills)expect(active.skills.find(entry=>entry.id===skill.id)?.value,id).toBe(skill.value+1)
      for(const save of base.saves)expect(active.saves.find(entry=>entry.id===save.id)?.value,id).toBe(save.value+1)
    }
  })

  it('не применяет требование Силы к полулатам в обеих редакциях', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.base=[8,14,14,10,10,10]
      draft.levels=[{classId:'fighter',choices:{}}]
      draft.bonusGear=[{id:'half-plate',quantity:1}]
      draft.armor='half-plate'
      const sheet=derive(draft)
      expect(sheet.catalog.items.find(item=>item.id==='half-plate')?.strength,edition).toBeUndefined()
      expect(sheet.speed,edition).toBe(30)
    }
  })
})

describe('высокоуровневые умения и производные значения', () => {
  it('повышает Силу и Телосложение Первобытным чемпионом на 20-м уровне', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.base=[15,14,13,10,10,10]
      draft.target=20
      draft.levels=Array.from({length:20},()=>({classId:'barbarian',choices:{}}))
      const sheet=derive(draft)
      expect(sheet.values.str,edition).toBe(19)
      expect(sheet.values.con,edition).toBe(17)
      expect(sheet.mods.str,edition).toBe(4)
      expect(sheet.mods.con,edition).toBe(3)
      expect(sheet.hp,edition).toBe(205)
    }
  })

  it('даёт монаху владение всеми спасбросками с 14-го уровня', () => {
    for(const edition of ['2014','2024'] as const){
      for(const target of [13,14]){
        const draft=createDraft(edition)
        draft.base=[12,14,14,10,16,10]
        draft.target=target
        draft.levels=Array.from({length:target},()=>({classId:'monk',choices:{}}))
        const proficient=derive(draft).saves.filter(save=>save.proficient).map(save=>save.id)
        expect(proficient.length,edition+' '+target).toBe(target>=14?6:2)
      }
    }
  })

  it('повышает Ловкость и Мудрость Телом и разумом только в редакции 2024', () => {
    const draft=createDraft('2024')
    draft.base=[12,20,14,10,20,10]
    draft.target=20
    draft.levels=Array.from({length:20},()=>({classId:'monk',choices:{}}))
    const sheet=derive(draft)
    expect(sheet.values.dex).toBe(24)
    expect(sheet.values.wis).toBe(24)
    expect(sheet.mods.dex).toBe(7)
    const old=createDraft('2014')
    old.base=[12,20,14,10,20,10]
    old.target=20
    old.levels=Array.from({length:20},()=>({classId:'monk',choices:{}}))
    const oldSheet=derive(old)
    expect(oldSheet.values.dex).toBe(20)
    expect(oldSheet.values.wis).toBe(20)
  })

  it('даёт плуту дополнительные владения спасбросками на 15-м уровне', () => {
    for(const [edition,expected] of [['2014',['dex','int','wis']],['2024',['dex','int','wis','cha']]] as const){
      const draft=createDraft(edition)
      draft.base=[10,16,12,14,10,14]
      draft.target=15
      draft.levels=Array.from({length:15},()=>({classId:'rogue',choices:{}}))
      const proficient=derive(draft).saves.filter(save=>save.proficient).map(save=>save.id).sort()
      expect(proficient,edition).toEqual([...expected].sort())
    }
  })

  it('даёт варвару преимущество на инициативу с 7-го уровня', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.base=[16,14,14,10,10,10]
      draft.target=6
      draft.levels=Array.from({length:6},()=>({classId:'barbarian',choices:{}}))
      expect(derive(draft).initiativeAdvantage,edition).toBe(false)
      draft.target=7
      draft.levels.push({classId:'barbarian',choices:{}})
      expect(derive(draft).initiativeAdvantage,edition).toBe(true)
    }
  })

  it('добавляет половину бонуса мастерства к инициативе барда только в редакции 2014', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.base=[10,14,12,10,12,16]
      draft.target=9
      draft.levels=Array.from({length:9},()=>({classId:'bard',choices:{}}))
      const sheet=derive(draft)
      expect(sheet.proficiency,edition).toBe(4)
      expect(sheet.initiative,edition).toBe(edition==='2014'?sheet.mods.dex+2:sheet.mods.dex)
    }
  })

  it('даёт прибавку Устойчивого монаху, у которого уже все спасброски во владении', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.options.feats=true
      draft.base=[10,14,14,10,16,10]
      draft.target=16
      draft.levels=Array.from({length:16},()=>({classId:'monk',choices:{}}))
      draft.levels[15].choices={advancement:['resilient'],'Монах · 16-feat-increase':['str']}
      const sheet=derive(draft)
      const increase=sheet.choices[16]?.find(choice=>choice.id==='Монах · 16-feat-increase')
      expect(increase?.value,edition).toEqual(['str'])
      expect(sheet.values.str,edition).toBe(11)
    }
  })

  it('не складывает половину бонуса мастерства барда и чемпиона в 2014', () => {
    const levels=[...Array.from({length:7},()=>({classId:'fighter',choices:{} as Record<string,string[]>})),
      ...Array.from({length:6},()=>({classId:'bard',choices:{} as Record<string,string[]>}))]
    levels[2].choices={subclass:['default']}
    const draft=createDraft('2014')
    draft.options.multiclass=true
    draft.base=[13,14,13,10,10,13]
    draft.target=13
    draft.levels=levels
    const sheet=derive(draft)
    expect(sheet.proficiency).toBe(5)
    expect(sheet.skills.find(skill=>skill.id==='acrobatics')?.value).toBe(sheet.mods.dex+3)
    expect(sheet.skills.find(skill=>skill.id==='athletics')?.value).toBe(sheet.mods.str+3)
    expect(sheet.skills.find(skill=>skill.id==='arcana')?.value).toBe(sheet.mods.int+2)
  })
})

describe('предыстории', () => {
  it('применяет выбор навыков skillChoices у предыстории 2014', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.background='haunted-one'
    draft.origin={'background-skill':['arcana','survival']}
    const sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='arcana')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='survival')?.proficient).toBe(true)
    expect(sheet.choices[0]?.find(choice=>choice.id==='background-skill')?.value).toEqual(['arcana','survival'])
  })

  it('заполняет карточку Дворянина Глубоководья навыками, инструментом и умением', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'fighter',choices:{'background-tool':['Лютня']}}]
    draft.species='human'
    draft.background='waterdhavian-noble'
    const sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='history')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='persuasion')?.proficient).toBe(true)
    expect(sheet.tools).toContain('Лютня')
    expect(sheet.features.some(feature=>feature.name==='Поддержание стиля')).toBe(true)
    expect(sheet.choices[0]?.find(choice=>choice.id==='languages')?.count).toBe(2)
  })

  it('даёт Наследнику фиксированный навык, выбор второго и один инструмент на выбор', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'fighter',choices:{'background-tool':['Игральные кости']}}]
    draft.background='inheritor'
    draft.origin={'background-skill':['history']}
    const sheet=derive(draft)
    expect(sheet.skills.find(skill=>skill.id==='survival')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='history')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='arcana')?.proficient).toBe(false)
    expect(sheet.skills.find(skill=>skill.id==='religion')?.proficient).toBe(false)
    expect(sheet.tools).toEqual(['Игральные кости'])
  })

  it('требует ровно два инструмента у Городского охотника за головами', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.background='urban-bounty-hunter'
    draft.origin={'background-skill':['deception','insight']}
    const withoutTools=derive(draft)
    expect(withoutTools.tools).toEqual([])
    expect(withoutTools.issues.some(issue=>issue.message.includes('Инструменты предыстории'))).toBe(true)
    draft.levels[0].choices={'background-tool':['Игральные кости','Воровские инструменты']}
    const sheet=derive(draft)
    expect(sheet.tools).toEqual(['Игральные кости','Воровские инструменты'])
    expect(sheet.skills.find(skill=>skill.id==='deception')?.proficient).toBe(true)
    expect(sheet.skills.find(skill=>skill.id==='insight')?.proficient).toBe(true)
  })

  it('добавляет Великаний от Великаньего подкидыша вместе с выбором ещё одного языка', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'fighter',choices:{}}]
    draft.species='human'
    draft.background='giant-foundling'
    const sheet=derive(draft)
    expect(sheet.languages).toContain('Великаний')
    expect(sheet.choices[0]?.find(choice=>choice.id==='languages')?.count).toBe(2)
  })

  it('открывает боевой стиль барду Коллегии мечей и применяет выбранный стиль', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=3
    draft.levels=Array.from({length:3},(_,i)=>({classId:'bard',choices:(i===2?{subclass:['swords'],style:['dueling']}:{}) as Record<string,string[]>}))
    const sheet=derive(draft)
    const style=sheet.choices[3]?.find(choice=>choice.id==='style')
    expect(style?.options.map(option=>option.id)).toEqual(['dueling','two-weapon-fighting'])
    expect(style?.value).toEqual(['dueling'])
    expect(sheet.features.some(feature=>feature.name==='Дуэлянт')).toBe(true)
  })

  it('даёт Броннику владение тяжёлыми доспехами в обеих редакциях', () => {
    for(const edition of ['2014','2024'] as const){
      const draft=createDraft(edition)
      draft.options.content='all'
      draft.base=[15,14,13,12,10,8]
      draft.target=3
      draft.levels=Array.from({length:3},(_,i)=>({classId:'artificer',choices:(i===2?{subclass:['armorer']}:{}) as Record<string,string[]>}))
      const sheet=derive(draft)
      expect(sheet.profs,edition).toContain('Тяжёлые доспехи')
    }
  })

  it('даёт жрецу Домена порядка владение тяжёлыми доспехами в 2014', () => {
    const draft=createDraft('2014')
    draft.base=[15,14,13,12,10,8]
    draft.target=1
    draft.levels=[{classId:'cleric',choices:{subclass:['order']}}]
    const sheet=derive(draft)
    expect(sheet.profs).toContain('Тяжёлые доспехи')
  })

  it('подготавливает заклинания домена войны с апострофом в названии', () => {
    const draft=createDraft('2014')
    draft.options.content='all'
    draft.base=[15,14,13,12,10,8]
    draft.target=5
    draft.levels=Array.from({length:5},(_,i)=>({classId:'cleric',choices:(i===0?{subclass:['war']}:{}) as Record<string,string[]>}))
    draft.species='human'
    draft.background='acolyte'
    draft.origin={'boost-method':['2-1'],'boost-2':['wis'],'boost-1':['str'],'languages':['Эльфийский','Дварфский']}
    const sheet=derive(draft)
    const cleric=sheet.magic.find(source=>source.id==='cleric')
    expect(cleric?.spells.some(entry=>entry.spell.id==='crusaders-mantle')).toBe(true)
  })
})

describe('магазин', () => {
  it('скрывает неприсованные боеприпасы-заглушки, но оставляет наборы', () => {
    expect(isUnpricedAmmoAlias({id:'arrow',cost:undefined})).toBe(true)
    expect(isUnpricedAmmoAlias({id:'bolts',cost:undefined})).toBe(true)
    expect(isUnpricedAmmoAlias({id:'crossbow-bolts',cost:undefined})).toBe(true)
    expect(isUnpricedAmmoAlias({id:'bolts',cost:'1 GP'})).toBe(false)
    expect(isUnpricedAmmoAlias({id:'arrows',cost:'1 GP'})).toBe(false)
    expect(isUnpricedAmmoAlias({id:'longsword',cost:undefined})).toBe(false)
  })
})
