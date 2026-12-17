import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { catalogFor } from '../src/catalog'
import { descriptionFor, detailEntries, detailFor, itemContext, subclassFeatureDescription, classFeatureDescription, type RuleDescriptions } from '../src/details'
import { createDraft, derive } from '../src/rules'
import { combatValues } from '../src/sheet'
import { artificerRevision, reference, subclassDetailId, subclassKey } from '../src/reference'
import type { Edition } from '../src/catalog'
import type { DetailSection } from '../src/details'
import itemAttunement24 from '../src/data/item-attunement2024.json'
import pugilist24 from '../src/data/pugilist2024.json'

function load(edition: Edition, section: DetailSection): RuleDescriptions {
  const source = readFileSync(new URL('../public/reference-details/'+edition+'/'+section+'.json', import.meta.url), 'utf8')
  const data: RuleDescriptions = JSON.parse(source)
  const declaredKeyCount = [...source.matchAll(/"(?:[^"\\]|\\.)*"\s*:/g)].length
  expect(declaredKeyCount, edition+'/'+section+' · повторяющиеся ключи').toBe(Object.keys(data).length)
  return data
}

it('показывает таблицу развития Кулачника в карточке класса', () => {
  const fields=detailFor('2024','classes','pugilist')!.fields
  expect(fields).toContainEqual(['Кость хитов','1к10'])
  expect(fields).toContainEqual(['1 ур.','Кость кулачного боя 1к8 · Очки удали —'])
  expect(fields).toContainEqual(['10 ур.','Кость кулачного боя 1к10 · Очки удали 6'])
  expect(fields).toContainEqual(['20 ур.','Кость кулачного боя 2к6 · Очки удали 12'])
  expect(fields).toContainEqual(['Умения · 1 ур.','Кулачный бой, Железная челюсть'])
  expect(fields).toContainEqual(['Умения · 10 ур.','Геркулес, Встал-встряхнулся'])
  expect(fields).toContainEqual(['Умения · 20 ур.','Пик физической формы'])
})

it('открывает отдельные описания умений Кулачника по уровню', () => {
  const card=detailFor('2024','features','pugilist/1/Железная челюсть')!
  expect(card.classFeature).toBeTruthy()
  expect(classFeatureDescription(load('2024','classes'),card.classFeature!)).toContain('12 + ваш модификатор Телосложения')
  const attack=detailFor('2024','features','pugilist/5/Размашистый удар')!
  expect(classFeatureDescription(load('2024','classes'),attack.classFeature!)).toContain('максимальный урон')
  const descriptions=load('2024','classes')
  for(const [level,features] of Object.entries(pugilist24.features))for(const name of features){
    if(['Подкласс кулачника','Умение подкласса'].includes(name))continue
    const feature=detailFor('2024','features','pugilist/'+level+'/'+name)
    expect(classFeatureDescription(descriptions,feature!.classFeature!),level+' · '+name).toBeTruthy()
  }
})

it('находит описание умения только у нужного подкласса и уровня', () => {
  const data = load('2024', 'subclasses')
  const id = 'dog-and-hound|https://next.dnd.su/class/pugilist/dog-and-hound'
  const card = detailFor('2024', 'features', id+'/6/Скоординированная атака')
  expect(card?.subclassFeature).toBeTruthy()
  expect(subclassFeatureDescription(data, card!.subclassFeature!)).toContain('3к4')
  expect(subclassFeatureDescription(data, card!.subclassFeature!)).not.toContain('Лучший друг дворняги')
  expect(subclassFeatureDescription(data, {...card!.subclassFeature!, level: 3})).toBeUndefined()
  expect(subclassFeatureDescription(data, {...card!.subclassFeature!, subclassId: 'missing'})).toBeUndefined()
})

it('находит русское описание английского умения базового подкласса', () => {
  const card = detailFor('2024', 'features', 'rogue:default/3/Fast Hands')!
  expect(subclassFeatureDescription(load('2024', 'subclasses'), card.subclassFeature!)).toContain('Бонусным действием')
  expect(subclassFeatureDescription(load('2024', 'subclasses'), {...card.subclassFeature!, level: 9})).toBeUndefined()
})

it('не создаёт пустые карточки для технических меток умений подкласса', () => {
  expect(detailFor('2024','features','fighter/7/Subclass feature')).toBeUndefined()
  expect(detailFor('2024','features','fighter:default/7/Additional Fighting Style')).toBeTruthy()
})

it('локализует названия умений и метки подкласса в карточке класса 2024 года', () => {
  const fields=detailFor('2024','classes','fighter')!.fields
  expect(fields).toContainEqual(['7 ур.','Умение подкласса'])
  expect(fields.find(([label])=>label==='1 ур.')?.[1]).toContain('Боевой стиль')
})

it('не показывает английские названия умений базовых классов 2024 года', () => {
  for(const cls of catalogFor('2024','srd').classes){
    const fields=detailFor('2024','classes',cls.id)!.fields.filter(([label])=>/^\d+ ур\.$/.test(label))
    expect(fields.length,cls.id).toBeGreaterThan(0)
    for(const [,value] of fields)expect(value,cls.id).not.toMatch(/[a-z]/i)
  }
})

it('показывает заклинания, получаемые подклассом на конкретном уровне', () => {
  const id = 'gloom-stalker|https://next.dnd.su/class/ranger/gloom-stalker/5/Заклинания подкласса'
  const card = detailFor('2024', 'features', id)!
  expect(card.fields).toContainEqual(['Заклинания', 'Трюк с верёвкой'])
  expect(subclassFeatureDescription(load('2024', 'subclasses'), card.subclassFeature!)).toContain('всегда будут подготовлены')
  // Названия в таблице сайта могут отличаться от карточных, поэтому при
  // несовпадении остаётся единственная секция-список заклинаний подкласса.
  expect(subclassFeatureDescription(load('2024', 'subclasses'), {...card.subclassFeature!, spellNames:['Несуществующее заклинание']})).toContain('Заклинания')
})

it('показывает названия заклинаний подкласса согласно каталогу 2024 года', () => {
  const data=load('2024','subclasses')
  for (const [id,level,spells] of [
    ['alchemist|https://next.dnd.su/class/artificer/alchemist',17,['Облако смерти','Оживление']],
    ['sea|https://next.dnd.su/class/druid/sea',9,['Призыв элементаля','Удержание чудовища']],
    ['celestial-patron|https://next.dnd.su/class/warlock/celestial',5,['Дневной свет','Возрождение']],
  ] as const) {
    const card=detailFor('2024','features',id+'/'+level+'/Заклинания подкласса')!
    const description=subclassFeatureDescription(data,card.subclassFeature!)
    for(const spell of spells) expect(description,id+' · '+spell).toContain(spell)
  }
})

it('находит описание способности базового подкласса с другим переводом', () => {
  const card = detailFor('2024', 'features', 'sorcerer:default/3/Draconic Resilience')!
  expect(subclassFeatureDescription(load('2024', 'subclasses'), card.subclassFeature!)).toMatch(/максимум [Хх]итов увеличивается на 3/)
  const champion = detailFor('2024', 'features', 'fighter:default/18/Survivor')!
  expect(subclassFeatureDescription(load('2024', 'subclasses'), champion.subclassFeature!)).toContain('спасброски от Смерти')
})

it('показывает правила улучшений на соответствующем уровне класса', () => {
  const data=load('2024','features')
  expect(descriptionFor(data,'features','fighter/17/Action Surge (two uses)')).toContain('дважды')
  expect(descriptionFor(data,'features','warlock/13/Mystic Arcanum (level 7 spell)')).toContain('7-го уровня')
  expect(descriptionFor(data,'features','monk/8/Ability Score Improvement')).toContain('черту')
})

it('сопоставляет заголовки подклассов с разными разделителями и знаками', () => {
  const data = load('2024', 'subclasses')
  const alchemist = detailFor('2024', 'features', 'alchemist|https://next.dnd.su/class/artificer/alchemist/5/Учёный-алхимик')!
  expect(subclassFeatureDescription(data, alchemist.subclassFeature!)).toContain('Интеллекта')
  const battlerager = detailFor('2024', 'features', 'battlerager|https://next.dnd.su/class/barbarian/e-battlerager/3/Славная смерть!')!
  expect(subclassFeatureDescription(data, battlerager.subclassFeature!)).toContain('достойно того')
  const moon = detailFor('2024', 'features', 'moon|https://next.dnd.su/class/druid/moon/6/Улучшенные облики Круга')!
  expect(subclassFeatureDescription(data, moon.subclassFeature!)).toContain('урон')
  const reanimator = detailFor('2024', 'features', 'reanimator|https://next.dnd.su/class/artificer/reanimator/9/Ужасные модификации')!
  expect(subclassFeatureDescription(data, reanimator.subclassFeature!)).toContain('не один вариант Чуждых модификаций, а два')
})

it('различает редакции и типы записей', () => {
  expect(detailFor('2014', 'spells', 'cure-wounds')?.name).toBe('Лечение ран')
  expect(descriptionFor(load('2014','spells'),'spells','cure-wounds')).toContain('1к8 +')
  expect(descriptionFor(load('2024','spells'),'spells','cure-wounds')).toContain('2к8 +')
  expect(detailFor('2024', 'items', 'shield')?.fields).toContainEqual(['КД', '+2'])
  expect(detailFor('2024', 'spells', 'shield')?.fields).not.toContainEqual(['КД', '+2'])
  expect(detailFor('2024', 'spells', 'mind-sliver')?.fields).toContainEqual(['Дальность', '60 футов'])
  expect(detailFor('2024', 'spells', 'thunderclap')?.fields).toContainEqual(['Дальность', 'На себя'])
  expect(detailFor('2024', 'spells', 'compelled-duel')?.fields).toContainEqual(['Накладывание', 'Бонусное действие'])
  expect(detailFor('2024', 'spells', 'compelled-duel')?.fields).toContainEqual(['Дальность', '30 футов'])
  expect(detailFor('2024', 'items', 'lance')?.fields).toContainEqual(['Урон', '1к10 колющий'])
  expect(detailFor('2024', 'items', 'lance')?.fields.find(([label])=>label==='Свойства')?.[1]).toContain('Двуручное (вне седла)')
  expect(descriptionFor(load('2014','items'),'items','bag-of-holding')).toContain('15 фунтов')
  expect(descriptionFor(load('2024','items'),'items','bag-of-holding')).toContain('5 фунтов')
})

it('показывает влияние надетого и убранного щита на КД персонажа', () => {
  const draft = createDraft('2024')
  draft.levels = [{classId:'fighter', choices:{}}]
  draft.bonusGear = [{id:'shield', quantity:1}]
  draft.shield = true
  const equipped = derive(draft)
  expect(itemContext(equipped, 'shield')).toContainEqual(['Щит', 'Используется: +2 к КД'])
  expect(itemContext(equipped, 'shield')).toContainEqual(['Итоговый КД со щитом', String(equipped.armor)])
  draft.shield = false
  const stowed = derive(draft)
  expect(equipped.armor - stowed.armor).toBe(2)
  expect(itemContext(stowed, 'shield')).toContainEqual(['Щит', 'Не используется'])
  expect(itemContext(stowed, 'shield').some(([label]) => label === 'Итоговый КД со щитом')).toBe(false)
})

it('объясняет штраф скорости только для надетого тяжёлого доспеха', () => {
  const draft = createDraft('2024')
  draft.base = [8, 10, 10, 10, 10, 10]
  draft.levels = [{classId:'fighter', choices:{}}]
  draft.bonusGear = [{id:'chain-mail', quantity:1}]
  draft.armor = 'chain-mail'
  const equipped = derive(draft)
  expect(itemContext(equipped, 'chain-mail')).toContainEqual(['Скорость', '−10 футов: недостаточно Силы для доспеха'])
  draft.armor = 'none'
  const stowed = derive(draft)
  expect(itemContext(stowed, 'chain-mail')).toContainEqual(['Доспех', 'Не надет'])
  expect(itemContext(stowed, 'chain-mail').some(([label]) => label === 'Скорость')).toBe(false)
})

it('хранит исходные эффекты магических предметов SRD 5.2.1', () => {
  expect(detailFor('2024','items','amulet-of-the-planes')?.original).toMatch(/Intelligence \(Arcana\) check/)
  expect(detailFor('2024','items','winged-boots')?.original).toMatch(/4 charges/)
})

it('имеет локальные карточки и описания для предметов схем артефактора 2024 года', () => {
  const data=load('2024','items')
  for(const plan of artificerRevision.plans.filter(entry=>entry.kind==='item')) {
    const id=plan.id.replace(/^([12])-(.+)$/,'$2-$1')
    expect(detailFor('2024','items',id), plan.id).toBeTruthy()
    expect(descriptionFor(data,'items',id), plan.id).toBeTruthy()
  }
})

it('показывает особую длительность и концентрацию без запятой в SRD 2024', () => {
  const protection=detailFor('2024','spells','protection-from-evil-and-good')!
  expect(protection.fields).toContainEqual(['Длительность','Концентрация, до 10 мин.'])
  expect(protection.fields).toContainEqual(['Концентрация','Требуется'])
  expect(detailFor('2024','spells','creation')?.fields).toContainEqual(['Длительность','Особая: см. описание'])
  expect(detailFor('2024','spells','arcane-lock')?.fields).toContainEqual(['Длительность','До рассеивания'])
  expect(detailFor('2024','spells','glyph-of-warding')?.fields).toContainEqual(['Длительность','До рассеивания или срабатывания'])
  expect(detailFor('2024','spells','contagion')?.fields).toContainEqual(['Длительность','7 дн.'])
  expect(detailFor('2024','spells','counterspell')?.fields).toContainEqual(['Накладывание','Реакция, когда вы видите, как существо в пределах 60 футов сотворяет заклинание с вербальным, соматическим или материальным компонентом'])
  expect(detailFor('2024','spells','clairvoyance')?.fields).toContainEqual(['Накладывание','10 мин.'])
  expect(detailFor('2024','spells','clairvoyance')?.fields).toContainEqual(['Дальность','1 миля'])
  expect(detailFor('2024','spells','sending')?.fields).toContainEqual(['Дальность','Не ограничена'])
})

it('показывает основные параметры каждого заклинания 2024 года', () => {
  for (const [id, card] of detailEntries('2024').get('spells') ?? []) {
    for (const field of ['Накладывание','Дальность','Компоненты','Длительность']) {
      expect(card.fields.some(([label,value])=>label===field && value.trim()), id+' · '+field).toBe(true)
    }
    expect(card.fields.find(([label])=>label==='Компоненты')?.[1], id+' · компоненты').not.toMatch(/[A-Za-z]{2}/)
  }
})

it('показывает стартовое снаряжение каждой предыстории 2024 года', () => {
  const descriptions=load('2024','backgrounds')
  for (const [id,description] of Object.entries(descriptions)) {
    expect(description.toLowerCase(),id).toContain('снаряжени')
  }
  expect(descriptions['backgrounds/soldier'].toLowerCase()).toContain('14 зм')
  expect(descriptions['backgrounds/soldier'].toLowerCase()).toContain('50 зм')
})

it('сохраняет атаки из блоков характеристик в описаниях заклинаний SRD 5.2.1', () => {
  expect(detailFor('2024','spells','animate-objects')?.original).toContain('Slam. Melee Attack Roll')
  expect(detailFor('2024','spells','find-steed')?.original).toMatch(/2d8 plus the spell.s level/)
  expect(detailFor('2024','spells','giant-insect')?.original).toContain('Poisoned condition')
  expect(detailFor('2024','spells','summon-dragon')?.original).toContain('30-foot Cone')
  expect(detailFor('2024','spells','find-steed')?.fields).toContainEqual(['Компоненты','В, С'])
  expect(detailFor('2024','spells','animate-objects')?.fields).toContainEqual(['Компоненты','В, С'])
  expect(detailFor('2024','spells','giant-insect')?.fields).toContainEqual(['Компоненты','В, С'])
  expect(detailFor('2024','spells','summon-dragon')?.fields.find(([label])=>label==='Компоненты')?.[1]).toContain('не менее 500 ЗМ')
})

it('различает официальный подкласс и одноимённый партнёрский вариант', () => {
  const variants = reference['2024'].subclasses.filter(entry=>entry.id==='archfey')
  expect(variants.length).toBeGreaterThan(1)
  expect(new Set(variants.map(subclassDetailId)).size).toBe(variants.length)
  for (const entry of variants) {
    expect(detailFor('2024','subclasses',subclassDetailId(entry))?.url).toBe(entry.url)
  }
})

it('показывает условия настройки магического предмета редакции 2024', () => {
  expect(detailFor('2024','items','holy-avenger')?.fields).toContainEqual(['Настройка','Требуется · Паладином'])
  expect(detailFor('2024','items','staff-of-the-magi')?.fields).toContainEqual(['Настройка','Требуется · Волшебником, Колдуном или Чародеем'])
  expect(detailFor('2024','items','axe-of-the-dwarvish-lords')?.fields).toContainEqual(['Настройка','Требуется'])
  expect(detailFor('2024','items','rod-of-the-pact-keeper')?.fields).toContainEqual(['Настройка','Требуется · Колдуном'])
})

it('показывает мастерство оружия 2024 года по-русски', () => {
  expect(detailFor('2024','items','dagger')?.fields).toContainEqual(['Мастерство оружия','Быстрый удар'])
  expect(detailFor('2024','items','club')?.fields).toContainEqual(['Мастерство оружия','Замедление'])
})

it('показывает помеху Скрытности в карточке полулат', () => {
  expect(detailFor('2024','items','half-plate')?.fields).toContainEqual(['Скрытность','Помеха'])
  expect(detailFor('2024','items','half-plate-armor')?.fields).toContainEqual(['КД','15 + модификатор Ловкости (не более +2)'])
})

it('учитывает обучение щитам и поясняет ношение доспеха без обучения в 2024 году', () => {
  const draft=createDraft('2024')
  draft.base=[10,14,12,13,10,8]
  draft.levels=[{classId:'wizard',choices:{}}]
  draft.bonusGear=[{id:'shield',quantity:1},{id:'chain-mail',quantity:1}]
  draft.armor='none'
  const untrained=derive(draft)
  expect(untrained.armor).toBe(12)
  expect(itemContext(untrained,'shield')).toContainEqual(['Щит','Используется без обучения: бонус к КД не применяется'])
  expect(combatValues(untrained)).toContainEqual(['Щит без обучения','Бонус щита к КД не применяется.'])
  draft.armor='chain-mail'
  const armored=derive(draft)
  expect(itemContext(armored,'chain-mail').some(([,value])=>value.includes('нельзя сотворять заклинания'))).toBe(true)
  expect(combatValues(armored).some(([label,value])=>label==='Доспех без обучения'&&value.includes('нельзя сотворять заклинания'))).toBe(true)
  draft.levels=[{classId:'fighter',choices:{}}]
  draft.armor='none'
  const trained=derive(draft)
  expect(trained.armor).toBe(14)
  expect(itemContext(trained,'shield')).toContainEqual(['Щит','Используется: +2 к КД'])
  expect(combatValues(trained).some(([label])=>label==='Щит без обучения')).toBe(false)
})

it('поясняет, что эффекты магического предмета не применяются автоматически', () => {
  const draft=createDraft('2024')
  draft.bonusGear=[{id:'goggles-of-night',quantity:1}]
  const sheet=derive(draft)
  expect(itemContext(sheet,'goggles-of-night')).toContainEqual(['Магические эффекты','Не учитываются автоматически в характеристиках; при необходимости внесите изменения вручную в дополнительных правилах кампании.'])
})

it('объясняет, что магическое оружие без выбранного типа не создаёт атаку', () => {
  const draft=createDraft('2024')
  draft.bonusGear=[{id:'weapon-1',quantity:1}]
  const fields=itemContext(derive(draft),'weapon-1')
  expect(fields.some(([,value])=>value.includes('тип оружия')&&value.includes('не создаёт атаку'))).toBe(true)
})

it('показывает, учтён ли конкретный магический доспех в КД', () => {
  const draft=createDraft('2024')
  draft.levels=[{classId:'wizard',choices:{}}]
  draft.bonusGear=[{id:'leather-armor',quantity:2},{id:'armor-3',quantity:1}]
  draft.magicArmorTargets={'armor-3':'leather-armor'}
  draft.armor='leather-armor'
  expect(itemContext(derive(draft),'armor-3').some(([,value])=>value.includes('+3 к КД учтён'))).toBe(true)
  draft.magicArmorChoices={'leather-armor':'none'}
  expect(itemContext(derive(draft),'armor-3').some(([,value])=>value.includes('этот экземпляр не надет'))).toBe(true)
  draft.armor='none'
  expect(itemContext(derive(draft),'armor-3').some(([,value])=>value.includes('этот экземпляр не надет'))).toBe(true)
  draft.armor='leather-armor'
  draft.bonusGear.push({id:'armor-1-2-or-3',quantity:1})
  draft.magicArmorTargets['armor-1-2-or-3']='leather-armor'
  draft.magicArmorBonuses={'armor-1-2-or-3':3}
  draft.magicArmorChoices={'leather-armor':'armor-1-2-or-3'}
  expect(itemContext(derive(draft),'armor-3').some(([,value])=>value.includes('этот экземпляр не надет'))).toBe(true)
  expect(itemContext(derive(draft),'armor-1-2-or-3').some(([,value])=>value.includes('+3 к КД учтён'))).toBe(true)
})

it('объясняет, почему выбранный магический щит не даёт бонус к КД', () => {
  const draft=createDraft('2024')
  draft.levels=[{classId:'fighter',choices:{}}]
  draft.bonusGear=[{id:'shield',quantity:1},{id:'shield-2',quantity:1}]
  draft.magicShield='shield-2'
  draft.shield=false
  expect(itemContext(derive(draft),'shield-2').some(([,value])=>value.includes('не используется'))).toBe(true)
  draft.shield=true
  draft.levels=[{classId:'wizard',choices:{}}]
  expect(itemContext(derive(draft),'shield-2').some(([,value])=>value.includes('нет обучения'))).toBe(true)
})

it('хранит проверенные условия для всех предметов 2024 года с настройкой', () => {
  const data=itemAttunement24 as Record<string,string>
  const expected=reference['2024'].items.filter(item=>item.attunement).map(item=>item.id)
  expect(expected.length).toBeGreaterThan(0)
  expect(expected.filter(id=>!Object.hasOwn(data,id))).toEqual([])
  expect(Object.keys(data).filter(id=>!expected.includes(id))).toEqual([])
  expect(Object.values(data).every(value=>typeof value==='string')).toBe(true)
})

it('содержит предметы World of Warcraft и их проверенные описания', () => {
  const ids=['potion-of-mana','potion-of-rejuvenation','ashbringer','avianas-feather','crown-of-the-ogre-king',
    'defias-leather','doomhammer','experimental-goblin-jetpack','figurine-of-wondrous-power-jeweled-panther',
    'flask-of-the-titans','frostmourne','goblin-jumper-cables','hearthstone','helm-of-domination',
    'judgment-armor','noggenfogger-elixir','philosophers-stone','life-staff-of-the-web-lair']
  const texts=load('2024','items')
  for(const id of ids){
    expect(reference['2024'].items.find(item=>item.id===id)?.source).toBe('World of Warcraft')
    expect(catalogFor('2024','all').items.some(item=>item.id===id)).toBe(true)
    expect(catalogFor('2024','official').items.some(item=>item.id===id)).toBe(false)
    expect(descriptionFor(texts,'items',id),id).toBeTruthy()
  }
  expect(detailFor('2024','items','doomhammer')?.fields).toContainEqual(['Настройка','Требуется · Варваром'])
  expect(descriptionFor(texts,'items','potion-of-mana')).toContain('1–5')
})

it('сохраняет ID предыстории Арфист при обновлении ссылки источника', () => {
  const entry=reference['2024'].backgrounds.find(background=>background.id==='arfist')
  expect(entry?.url).toBe('https://next.dnd.su/backgrounds/913-harper/')
  expect(descriptionFor(load('2024','backgrounds'),'backgrounds','arfist')).toBeTruthy()
})

it('показывает общие умения специализаций рыцаря смерти 2024 года', () => {
  const texts=load('2024','features')
  for(const specialization of ['blood','frost','unholy']){
    const id=specialization+'|https://next.dnd.su/class/wow/death-knight/'+specialization
    expect(descriptionFor(texts,'features',id+'/1/Оружейное мастерство')).toContain('двух видов оружия')
    expect(descriptionFor(texts,'features',id+'/2/Боевой стиль')).toContain('два заговора Жреца')
    expect(descriptionFor(texts,'features',id+'/16/Увеличение характеристик')).toContain('черту')
  }
})

for (const edition of ['2014', '2024'] as const) {
  it('D&D '+edition+' · проверяет покрытие каталога', () => {
    const catalog = catalogFor(edition, 'all')
    const ref = reference[edition]
    const expected = {
      spells: catalog.spells,
      items: catalog.items,
      classes: [...catalog.classes, ...ref.classes],
      subclasses: ref.subclasses.map(entry=>({id:subclassKey(entry.id,entry.url)})),
      species: [...catalog.species, ...ref.species],
      backgrounds: [...catalog.backgrounds, ...ref.backgrounds],
      feats: ref.feats,
      features: [...(detailEntries(edition).get('features')?.keys()??[])].map(id=>({id})),
    }
    const coverage = []
    const classTexts = load(edition, 'classes')
    const subclassTexts = load(edition, 'subclasses')
    for (const [section, entries] of detailEntries(edition)) {
      const data = load(edition,section)
      const ids = new Set(expected[section].map(entry => entry.id))
      for (const id of ids) expect(entries.get(id)?.name?.trim(), section+'/'+id).toBeTruthy()
      for (const [key, value] of Object.entries(data)) {
        expect(key.startsWith(section+'/')).toBe(true)
        expect(entries.has(key.slice(section.length+1)), key).toBe(true)
        expect(value.trim(), key).toBeTruthy()
      }
      const hasRussianText = (id: string) => {
        const card = entries.get(id)
        if (descriptionFor(data, section, card?.descriptionId ?? id)) return true
        if (card?.classFeature && classFeatureDescription(classTexts, card.classFeature)) return true
        if (card?.subclassFeature) {
          const subclassId = detailFor(edition, 'subclasses', card.subclassFeature.subclassId)?.descriptionId ?? card.subclassFeature.subclassId
          if (subclassFeatureDescription(subclassTexts, {...card.subclassFeature, subclassId})) return true
        }
        return false
      }
      const missing = [...ids].filter(id => !hasRussianText(id))
      if (edition === '2024') {
        expect(missing, 'Записи D&D 2024 без русского описания: '+section).toEqual([])
      }
      const original = missing.filter(id => entries.get(id)?.original).length
      coverage.push({section,total:ids.size,ru:ids.size-missing.length,original,withoutText:missing.length-original})
      if (process.env.REFERENCE_COVERAGE_VERBOSE==='1') {
        console.table(missing.map(id=>({
          section,id,reason:entries.get(id)?.original?'Требуется русский текст':'Нет подробного текста',
          source:entries.get(id)?.url??entries.get(id)?.source,
        })))
      }
    }
    console.table(coverage)
  })
}

 it("находит русское описание классового умения по классу и уровню", () => {
  const card = detailFor("2024", "features", "barbarian/1/Rage")
  expect(card?.classFeature).toBeTruthy()
  const data = load("2024", "classes")
  expect(classFeatureDescription(data, card!.classFeature!)).toContain('стойкость')
  // Незнакомое название не должно получать чужой текст.
  expect(classFeatureDescription(data, {...card!.classFeature!, name: 'Несуществующее умение', level: 2})).toBeUndefined()
 })

it('находит описание умения при другом переводе названия и перечислении уровней', () => {
  const data = load('2024', 'classes')
  const mastery = detailFor('2024', 'features', 'barbarian/1/Weapon Mastery')!.classFeature!
  expect(classFeatureDescription(data, mastery)).toContain('двух видов')
  const improvement = detailFor('2024', 'features', 'fighter/8/Ability Score Improvement')!.classFeature!
  expect(classFeatureDescription(data, improvement)).toContain('черту')
  expect(classFeatureDescription(data, {...improvement, level: 7})).toBeUndefined()
  const body = detailFor('2024', 'features', 'monk/20/Body and Mind')!.classFeature!
  expect(classFeatureDescription(data, body)).toContain('Ловкости и Мудрости увеличиваются на 4')
  const magic = detailFor('2024', 'features', "artificer/1/Tinker's Magic")!.classFeature!
  expect(classFeatureDescription(data, magic)).toContain('заговор')
})

it('объясняет учёт общих магических предметов в редакции 2014', () => {
  const draft=createDraft('2014')
  draft.levels=[{classId:'fighter',choices:{}}]
  draft.bonusGear=[{id:'longsword',quantity:1},{id:'weapon-1-2-or-3',quantity:1}]
  draft.magicWeaponTargets={'weapon-1-2-or-3':'longsword'}
  draft.magicWeaponBonuses={'weapon-1-2-or-3':3}
  expect(itemContext(derive(draft),'weapon-1-2-or-3').some(([,value])=>value.includes('бонус +3 учтён в атаке и уроне'))).toBe(true)

  draft.bonusGear.push({id:'leather-armor',quantity:1},{id:'armor-1-2-or-3',quantity:1})
  draft.armor='leather-armor'
  draft.magicArmorTargets={'armor-1-2-or-3':'leather-armor'}
  draft.magicArmorBonuses={'armor-1-2-or-3':2}
  draft.magicArmorChoices={'leather-armor':'armor-1-2-or-3'}
  expect(itemContext(derive(draft),'armor-1-2-or-3').some(([,value])=>value.includes('+2 к КД учтён'))).toBe(true)

  draft.bonusGear.push({id:'shield',quantity:1},{id:'shield-1-2-or-3',quantity:1})
  draft.shield=true
  draft.magicShield='shield-1-2-or-3'
  draft.magicShieldChoice=2
  expect(itemContext(derive(draft),'shield-1-2-or-3').some(([,value])=>value.includes('дополнительный бонус +2 к КД учтён'))).toBe(true)
})

describe('descriptionFor · черты видов 2014 с величиной в имени', () => {
  it('находит текст черты «Тёмное зрение» по имени без суффикса «60 фт.»', () => {
    const data = {
      'species/dwarf/Тёмное зрение 60 фт.': 'Текст тёмного зрения.',
    }
    expect(descriptionFor(data as never, 'species', 'dwarf/Тёмное зрение')).toBe('Текст тёмного зрения.')
  })
})


it('переводит поля заклинаний 2014 для листа и PDF', () => {
  const range = detailFor('2014', 'spells', 'burning-hands')?.fields.find(([label]) => label === 'Дальность')?.[1]
  expect(range).toBe('На себя (конус 15 фт.)')
  const components = detailFor('2014', 'spells', 'dancing-lights')?.fields.find(([label]) => label === 'Компоненты')?.[1]
  expect(components).toBe('В, С, М (материальный компонент)')
  const casting = detailFor('2014', 'spells', 'feather-fall')?.fields.find(([label]) => label === 'Накладывание')?.[1]
  expect(casting).toBe('1 реакция (особое условие)')
})

describe('описания предысторий и классов', () => {
  it('показывает русское название синтетической черты предыстории 2024', () => {
    const fields = detailFor('2024', 'backgrounds', 'acolyte')!.fields
    expect(fields).toContainEqual(['Черта', 'Посвящённый в магию жреца'])
    expect(fields.some(([, value]) => String(value).includes('initiate-'))).toBe(false)
  })

  it('показывает снаряжение, инструменты и выборы предысторий по-русски', () => {
    const soldier = detailFor('2024', 'backgrounds', 'soldier')!.fields
    const gear = soldier.find(([label]) => label === 'Стартовое снаряжение')?.[1] ?? ''
    expect(gear).toContain('Копьё')
    expect(gear).toContain('Стрела × 20')
    expect(gear).not.toContain('spear')
    expect(soldier).toContainEqual(['Инструмент', 'Игровой набор'])
    const noble = detailFor('2014', 'backgrounds', 'waterdhavian-noble')!.fields
    expect(noble).toContainEqual(['Навыки', 'История, Убеждение'])
    expect(noble).toContainEqual(['Инструменты на выбор', '1 из: Музыкальный инструмент, Игровой набор'])
    expect(noble).toContainEqual(['Языки на выбор', '1'])
  })

  it('не дублирует строки уровней в карточке Кулачника', () => {
    const fields = detailFor('2024', 'classes', 'pugilist')!.fields
    expect(fields.filter(([label]) => label === '1 ур.')).toHaveLength(1)
    expect(fields.filter(([label]) => label === 'Умения · 1 ур.')).toHaveLength(1)
  })

  it('показывает умения Артефактора 2024 по-русски', () => {
    const fields = detailFor('2024', 'classes', 'artificer')!.fields
    expect(fields).toContainEqual(['1 ур.', 'Использование заклинаний, Магия вещей'])
    expect(fields.some(([, value]) => String(value).includes("Tinker's Magic"))).toBe(false)
  })

  it('показывает источник и ссылку Кулачника в каталоге', () => {
    const catalog = catalogFor('2024', 'all')
    const pugilist = catalog.classes.find(cls => cls.id === 'pugilist')
    expect(pugilist?.source).toBeTruthy()
    expect(pugilist?.url).toBe('https://next.dnd.su/class/pugilist')
  })
})
