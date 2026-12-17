import featureNames from './data/features-ru.json'
import pugilist24 from './data/pugilist2024.json'
import { abilityName, canonicalItemId, catalogFor, itemLabel, masteryLabel, packageLabel, packageNames, skillNames, spellLabel, type Edition } from './catalog'
import { featName, featureLabel, giantStrengthBelts, sign, type Sheet } from './rules'
import { categoryLabel, displaySource, isPlaceholderFeature, reference, referenceIdFor, spellIdFor, subclassKey } from './reference'

export type DetailSection = 'spells' | 'items' | 'classes' | 'subclasses' | 'species' | 'backgrounds' | 'feats' | 'features'
export type DetailRef = { section: DetailSection; id: string }
export type DetailField = [label: string, value: string]
export type DetailCard = {
  name: string
  source?: string
  url?: string
  fields: DetailField[]
  original?: string
  summary?: string
  descriptionId?: string
  classFeature?: { classId: string; level: number; name: string }
  subclassFeature?: { subclassId: string; level: number; name: string; spellNames?: string[] }
}


const indexes = new Map<Edition, Map<DetailSection, Map<string, DetailCard>>>()
// Метки классов World of Warcraft в заклинаниях dnd.su; страницы классов есть не у всех.
const wowClassNames: Record<string, string> = {
  'wow-death-knight': 'Рыцарь смерти', 'wow-warlock': 'Чернокнижник', 'wow-mage': 'Маг', 'wow-evoker': 'Пробудитель',
  'wow-druid': 'Друид', 'wow-priest': 'Жрец', 'wow-paladin': 'Паладин', 'wow-demon-hunter': 'Охотник на демонов', 'wow-hunter': 'Охотник',
}
const add = (fields: DetailField[], label: string, value?: string | number) => {
  if (value !== undefined && value !== '') fields.push([label, String(value)])
}

function localizeRange(value:string) {
  const self=value.match(/^Self\s*\((.*)\)$/i)
  if(self){
    const shapes:Record<string,string>={cone:'конус',line:'линия',radius:'радиус',cube:'куб',sphere:'сфера'}
    const body=self[1].replace(/(\d+)\s*-{1,2}\s*foot\s+(cone|line|radius|cube|sphere)/gi,(_all,n,shape)=>shapes[shape.toLowerCase()]+' '+n+' фт.')
      .replace(/(\d+)\s*feet/gi,'$1 фт.').replace(/feet/gi,'фт.')
    return 'На себя ('+body+')'
  }
  return value
}

function castingLabel(value:string) {
  const conditions:Record<string,string> = {
    'Reaction, which you take when you see a creature within 60 feet of yourself casting a spell with Verbal, Somatic, or Material components':'Реакция, когда вы видите, как существо в пределах 60 футов сотворяет заклинание с вербальным, соматическим или материальным компонентом',
    'Reaction, which you take when you or a creature you can see within 60 feet of you falls':'Реакция, когда вы или видимое вами существо в пределах 60 футов падаете',
    'Reaction, which you take in response to taking damage from a creature that you can see within 60 feet of yourself':'Реакция при получении урона от видимого существа в пределах 60 футов',
    'Reaction, which you take when you are hit by an attack roll or targeted by the Magic Missile spell':'Реакция, когда по вам попадает атака или вы становитесь целью заклинания «Волшебная стрела»',
    'Bonus Action, which you take immediately after hitting a target with a Melee weapon or an Unarmed Strike':'Бонусное действие сразу после попадания по цели рукопашным оружием или безоружным ударом',
    'Bonus Action, which you take immediately after hitting a creature with a Melee weapon or an Unarmed Strike':'Бонусное действие сразу после попадания по существу рукопашным оружием или безоружным ударом',
    'Bonus Action, which you take immediately after hitting a creature with a weapon':'Бонусное действие сразу после попадания по существу оружием',
    'Action (Overgrowth) or 8 hours (Enrichment)':'Действие (буйный рост) или 8 часов (обогащение)',
  }
  const exact=conditions[value]
  if(exact)return exact
  if(/^(?:\d+\s+)?reaction/i.test(value))return '1 реакция (особое условие)'
  return value.replace(/^(?:1 )?bonus action$/i,'Бонусное действие')
    .replace(/^(?:1 )?action$/i,'Действие').replace(/^action or ritual$/i,'Действие или ритуал')
    .replace(/^(?:1 )?reaction$/i,'Реакция').replace(/\bminutes?\b/gi,'мин.').replace(/\bhours?\b/gi,'ч.')
    .replace(/\bor ritual\b/gi,'или ритуал')
}

const weaponPropertyNames: Record<string,string> = {
  ammunition:'Боеприпас', finesse:'Фехтовальное', heavy:'Тяжёлое', light:'Лёгкое', loading:'Перезарядка',
  reach:'Досягаемость', special:'Особое', thrown:'Метательное', 'two-handed':'Двуручное', versatile:'Универсальное',
}

function indexFor(edition: Edition) {
  const existing = indexes.get(edition)
  if (existing) return existing
  const catalog = catalogFor(edition, 'all')
  const ref = reference[edition]
  const sections = new Map<DetailSection, Map<string, DetailCard>>()
  const put = (section: DetailSection, id: string, card: DetailCard) => {
    let index = sections.get(section)
    if (!index) sections.set(section, index = new Map())
    index.set(id, card)
  }

  for (const spell of catalog.spells) {
    const fields: DetailField[] = [['Уровень', spell.level === 0 ? 'Заговор' : String(spell.level)]]
    const original = spell.text
    const header = original?.match(/^Casting Time: (.*?) Range: (.*?) Components?: (.*?) Duration: (.*)$/s)
    const duration = header?.[4].match(/^(Special|Instantaneous|Until Dispelled(?: or triggered)?|(?:Concentration,?\s+)?(?:Up to )?\d+ (?:rounds?|minutes?|hours?|days?|years?))/i)
    const school = spell.school?.toLowerCase()
    const schools: Record<string, string> = { abjuration: 'Ограждение', conjuration: 'Вызов', divination: 'Прорицание', enchantment: 'Очарование', evocation: 'Воплощение', illusion: 'Иллюзия', necromancy: 'Некромантия', transmutation: 'Преобразование' }
    add(fields, 'Школа', school && (schools[school] ?? spell.school))
    const casting = spell.casting ?? header?.[1]
    const range = spell.range ?? header?.[2]
    const components = spell.components ?? header?.[3]
    const time = spell.duration ?? duration?.[0]
    add(fields, 'Накладывание', casting && castingLabel(casting))
    add(fields, 'Дальность', range && localizeRange(range).replace(/^self$/i,'На себя').replace(/^touch$/i,'Касание').replace(/^special$/i,'Особая: см. описание')
      .replace(/^sight$/i,'В пределах видимости').replace(/^unlimited$/i,'Не ограничена').replace(/\b1 mile\b/gi,'1 миля')
      .replace(/\bmiles\b/gi,'миль').replace(/\bfeet\b/gi,'фт.'))
    add(fields, 'Компоненты', components?.replace(/^[VSMВСМC](?:, [VSMВСМC])*/, codes=>codes.replace(/V/g,'В').replace(/[SC]/g,'С').replace(/M/g,'М')).replace(/\(([^)]*)\)/, (all, inner)=> /[A-Za-z]/.test(inner) ? '(материальный компонент)' : all))
    add(fields, 'Длительность', time?.replace(/^special$/i,'Особая: см. описание').replace(/^until dispelled or triggered$/i,'До рассеивания или срабатывания').replace(/^until dispelled$/i,'До рассеивания').replace(/^concentration,?\s*/i,'Концентрация, ')
      .replace(/\bup to\b/i,'до').replace(/^instantaneous$/i,'Мгновенно').replace(/\bminutes?\b/gi,'мин.')
      .replace(/\bhours?\b/gi,'ч.').replace(/\brounds?\b/gi,'раунд.').replace(/\bdays?\b/gi,'дн.').replace(/\byears?\b/gi,'лет'))
    if (spell.concentration || /concentration/i.test(time ?? '')) add(fields, 'Концентрация', 'Требуется')
    if (spell.ritual) add(fields, 'Ритуал', 'Можно наложить ритуалом при наличии такой возможности')
    add(fields, 'Классы', spell.classes.map(id => catalog.classes.find(cls => cls.id === id)?.name ?? reference[edition].classes.find(cls => cls.id === id)?.ru ?? wowClassNames[id] ?? id).join(', '))
    put('spells', spell.id, { name: spellLabel(spell), source: spell.source, url: spell.url, fields, original })
  }

  for (const item of catalog.items) {
    const fields: DetailField[] = []
    const groups: Record<string, string> = { gear: 'Снаряжение', weapon: 'Оружие', armor: 'Доспех', magic: 'Магический предмет', shield: 'Щит', light: 'Лёгкий доспех', medium: 'Средний доспех', heavy: 'Тяжёлый доспех', simple: 'Простое оружие', martial: 'Воинское оружие', 'simple ranged': 'Простое дальнобойное оружие', 'martial ranged': 'Воинское дальнобойное оружие' }
    const group = item.category ?? item.kind
    add(fields, 'Тип', groups[group] ?? group)
    add(fields, 'Стоимость', typeof item.cost === 'number' ? item.cost + ' зм' : item.cost)
    add(fields, 'Редкость', item.rarity)
    if (item.attunement) add(fields, 'Настройка', 'Требуется'+(item.attunementCondition?' · '+item.attunementCondition:edition==='2024'&&item.attunementCondition===undefined?' · ограничения пока не уточнены':''))
    const stats = item.referenceStats
    const damage = stats?.damage ?? item.damage
    add(fields, 'Урон', damage?.replace(/(\d)d(\d)/gi, '$1к$2')
      .replace(/\bbludgeoning\b/gi,'дробящий').replace(/\bpiercing\b/gi,'колющий').replace(/\bslashing\b/gi,'рубящий'))
    add(fields, 'Дальность', item.range)
    const armor = item.ac === undefined ? undefined : String(item.ac)
    const suffix = item.category === 'light' ? ' + модификатор Ловкости' : item.category === 'medium' ? ' + модификатор Ловкости (не более +2)' : ''
    add(fields, 'КД', armor && (/^\d+$/.test(armor) ? (group === 'shield' ? '+' : '') + armor + suffix : armor))
    add(fields, 'Сила для ношения без штрафа к скорости', item.strength)
    if (stats?.stealth===true || stats?.stealth==='Disadvantage') add(fields, 'Скрытность', 'Помеха')
    add(fields, 'Вес', stats?.weight?.replace(/\blbs?\.?/gi,'фунт.'))
    const properties = stats?.properties ?? item.properties
    const propertyText = Array.isArray(properties) ? properties.join(', ') : properties
    add(fields, 'Свойства', propertyText?.replace(/\b(?:ammunition|finesse|heavy|light|loading|reach|special|thrown|two-handed|versatile)\b/gi,
      word=>weaponPropertyNames[word.toLowerCase()]).replace(/unless mounted/gi,'вне седла').replace(/(\d)d(\d)/gi,'$1к$2'))
    add(fields, 'Мастерство оружия', masteryLabel(item.mastery))
    put('items', item.id, { name: itemLabel(item), source: item.source, url: item.url, fields, original: item.text })
  }
  // Старые ссылки на dnd.su id (например, weapon-1-2-3) открывают каноническую карточку.
  for (const card of ref.items) {
    const id = canonicalItemId(card.id)
    if (id === card.id) continue
    const target = sections.get('items')?.get(id)
    if (target) put('items', card.id, target)
  }

  for (const cls of catalog.classes) {
    const fields: DetailField[] = [
      ['Кость хитов', '1к' + cls.hp], ['Основные характеристики', cls.primary.map(id => abilityName[id]).join(', ')],
      ['Владение спасбросками', cls.saves.map(id => abilityName[id]).join(', ')],
      ['Навыки на выбор', cls.skillCount + ' из списка: ' + cls.skills.map(id => skillNames[id]).join(', ')],
    ]
    if(edition==='2024'&&cls.id==='pugilist'){
      add(fields,'Владение оружием',pugilist24.weaponTraining)
      add(fields,'Доспехи',pugilist24.armorTraining)
      add(fields,'Инструменты',pugilist24.tools)
      pugilist24.progression.forEach((level,index)=>add(fields,(index+1)+' ур.','Кость кулачного боя '+level.die+' · Очки удали '+(level.moxie||'—')))
      for(const [level,features] of Object.entries(pugilist24.features))add(fields,'Умения · '+level+' ур.',features.join(', '))
    }
    add(fields, 'Характеристика заклинаний', cls.spellAbility && abilityName[cls.spellAbility])
    add(fields, 'Выбор подкласса', cls.subclassAt + ' ур.')
    for (const [level,names] of Object.entries(catalog.features[cls.id] ?? {})) {
      const listed = edition==='2024'?names:names.filter(name=>!isPlaceholderFeature(name))
      if(!(edition==='2024'&&cls.id==='pugilist')) add(fields, level + ' ур.', listed.map(name=>edition==='2024'?(/Subclass feature/i.test(name)?'Умение подкласса':/Subclass$/i.test(name)?'Выбор подкласса':featureLabel(name)):featureLabel(name)).join(', '))
      for (const name of names) {
        if (edition==='2024' && /Subclass feature|Subclass$|^Подкласс кулачника$|^Умение подкласса$/i.test(name)) continue
        if (edition!=='2024' && isPlaceholderFeature(name)) continue
        const bare = name.replace(/\s+\(.*$/, '')
        const original = catalog.classDescriptions[cls.id]?.[name] ?? catalog.classDescriptions[cls.id]?.[bare] ?? catalog.descriptions[name] ?? catalog.descriptions[bare]
        put('features', cls.id+'/'+level+'/'+name, {name, source:cls.name, fields:[['Уровень класса',level]], original, classFeature: {classId:cls.id, level:Number(level), name} })
      }
    }
    put('classes', cls.id, { name: cls.name, source: cls.source, url: cls.url, fields, summary: cls.description })
  }
  for (const kind of ['classes', 'subclasses', 'species', 'backgrounds', 'feats'] as const) {
    for (const entry of ref[kind]) {
      if (kind === 'classes' && sections.get(kind)?.has(entry.id)) continue
      const fields: DetailField[] = []
      add(fields, 'Категория', categoryLabel(entry.category))
      if(edition==='2024'&&kind==='classes'&&entry.id==='pugilist'){
        add(fields,'Кость хитов',pugilist24.hitDie)
        add(fields,'Основные характеристики',pugilist24.primary)
        add(fields,'Владение спасбросками',pugilist24.saves)
        add(fields,'Навыки на выбор',pugilist24.skills)
        add(fields,'Владение оружием',pugilist24.weaponTraining)
        add(fields,'Доспехи',pugilist24.armorTraining)
        add(fields,'Инструменты',pugilist24.tools)
        pugilist24.progression.forEach((level,index)=>add(fields,(index+1)+' ур.','Кость кулачного боя '+level.die+' · Очки удали '+(level.moxie||'—')))
        for(const [level,features] of Object.entries(pugilist24.features)){
          add(fields,'Умения · '+level+' ур.',features.join(', '))
          for(const name of features.filter(name=>!['Подкласс кулачника','Умение подкласса'].includes(name)))
            put('features','pugilist/'+level+'/'+name,{name,source:entry.ru,url:entry.url,fields:[['Уровень класса',level]],classFeature:{classId:'pugilist',level:Number(level),name}})
        }
      }
      if ('classId' in entry) {
        add(fields, 'Класс', catalog.classes.find(cls => cls.id === entry.classId)?.name ?? entry.classId)
        for (const [level, features] of Object.entries(entry.features ?? {})) {
          add(fields, level + ' ур.', features?.map(feature => feature.name).join(', '))
          for (const feature of features ?? []) {
            const featureFields: DetailField[] = [['Уровень класса',level]]
            const spellNames = feature.spellIds?.map(id => {
              const spell = catalog.spells.find(candidate => candidate.id === spellIdFor(id))
              return spell ? spellLabel(spell) : ref.spells.find(candidate => candidate.id === id)?.ru ?? id
            })
            add(featureFields, 'Заклинания', spellNames?.join(', '))
            put('features', subclassKey(entry.id,entry.url)+'/'+level+'/'+feature.name, {
              name:feature.name, source:entry.ru, url:entry.url, fields:featureFields, summary:feature.detail,
              subclassFeature: { subclassId: subclassKey(entry.id,entry.url), level:Number(level), name:feature.name, spellNames },
            })
          }
        }
      }
      if ('speed' in entry) add(fields, 'Скорость', entry.speed === undefined ? undefined : entry.speed + ' фт.')
      if ('size' in entry) add(fields, 'Размер', entry.size)
      if ('bonuses' in entry) add(fields, 'Характеристики', Object.entries(entry.bonuses ?? {}).map(([id, value]) => abilityName[id as keyof typeof abilityName] + ' +' + value).join(', '))
      if ('traits' in entry) add(fields, 'Особенности', entry.traits?.join(', '))
      if ('skills' in entry) add(fields, 'Навыки', entry.skills?.map(id => skillNames[id]).join(', '))
      if ('skillChoices' in entry && entry.skillChoices) add(fields, 'Навыки на выбор', entry.skillChoices.count + ' из: ' + entry.skillChoices.options.map(id => skillNames[id]).join(', '))
      if ('scores' in entry) add(fields, 'Характеристики на выбор', entry.scores?.map(id => abilityName[id]).join(', '))
      if ('feat' in entry && entry.feat) add(fields, 'Черта', catalog.referenceFeats.find(feat => feat.id === entry.feat)?.ru ?? featName(entry.feat) ?? entry.feat)
      if ('tool' in entry && entry.tool) add(fields, 'Инструмент', packageNames[entry.tool] ?? entry.tool)
      if ('tools' in entry && entry.tools?.length && !('toolChoices' in entry && entry.toolChoices?.options?.length === entry.tools.length)) add(fields, 'Инструменты', entry.tools.map(tool => packageNames[tool] ?? tool).join(', '))
      if ('toolChoices' in entry && entry.toolChoices) add(fields, 'Инструменты на выбор', entry.toolChoices.count + ' из: ' + entry.toolChoices.options.map(tool => packageNames[tool] ?? tool).join(', '))
      if ('languages' in entry && entry.languages?.length) add(fields, 'Языки', entry.languages.join(', '))
      if ('languageCount' in entry && entry.languageCount) add(fields, 'Языки на выбор', entry.languageCount)
      if ('hpPerLevel' in entry) add(fields, 'Дополнительные хиты за уровень', entry.hpPerLevel)
      if ('items' in entry) add(fields, 'Стартовое снаряжение', entry.items?.map(id => packageLabel(id,catalog)).join(', '))
      if ('prerequisite' in entry) add(fields, 'Требования', entry.prerequisite)
      if ('minimumLevel' in entry) add(fields, 'Минимальный уровень', entry.minimumLevel)
      if ('abilityOptions' in entry) add(fields, 'Характеристики на выбор', entry.abilityOptions?.map(id => abilityName[id]).join(', '))
      put(kind, kind === 'subclasses' ? subclassKey(entry.id,entry.url) : entry.id, { name: entry.ru, source: displaySource(entry), url: entry.url, fields })
    }
  }
  for (const [classId, options] of Object.entries(catalog.subclassOptions)) {
    for (const option of options) {
      const matching = ref.subclasses.find(entry => entry.classId === classId && entry.url === option.url)
      const card = matching && sections.get('subclasses')?.get(subclassKey(matching.id,matching.url))
      const id = classId + ':' + option.id
      if (card && option.id === 'default') card.descriptionId = id
      if (option.id !== 'default' && card) continue
      put('subclasses', id, card ? {...card,name:option.ru} : {
        name: option.ru, source: option.source, url: option.url,
        fields: Object.entries(catalog.subclassFeatures[classId] ?? {}).map(([level, names]) => [level + ' ур.', (edition==='2024'?names.map(featureLabel):names).join(', ')]),
      })
      if (option.id === 'default') {
        for (const [level,names] of Object.entries(catalog.subclassFeatures[classId] ?? {})) {
          for (const name of names) {
            put('features', id+'/'+level+'/'+name, {name, source:option.ru, url:option.url, fields:[['Уровень класса',level]], original:catalog.descriptions[name], subclassFeature:{subclassId:id,level:Number(level),name}})
          }
        }
      }
    }
  }
  for (const kind of ['species', 'backgrounds'] as const) {
    for (const entry of catalog[kind]) {
      if (sections.get(kind)?.has(entry.id)) continue
      const fields: DetailField[] = []
      if ('speed' in entry) {
        add(fields, 'Скорость', entry.speed + ' фт.')
        add(fields, 'Размер', entry.size)
        add(fields, 'Особенности', entry.traits.join(', '))
      } else {
        add(fields, 'Навыки', entry.skills.map(id=>skillNames[id]).join(', '))
        add(fields, 'Характеристики на выбор', entry.scores.map(id=>abilityName[id]).join(', '))
      }
      put(kind, entry.id, {name: entry.name, source: entry.source, fields, summary: entry.description})
    }
  }
  indexes.set(edition, sections)
  return sections
}

export function detailFor(edition: Edition, section: DetailSection, id: string) {
  return indexFor(edition).get(section)?.get(section === 'spells' ? spellIdFor(id) : id)
}

export function detailEntries(edition: Edition) {
  return indexFor(edition)
}

export function itemContext(sheet: Sheet, id: string): DetailField[] {
  const fields: DetailField[] = []
  const item=sheet.catalog.items.find(entry=>entry.id===id)
  const named=sheet.itemEffects[id]
  if(named){
    const {effect,reason,holdReason,spellBonus}=named
    const applied=[!reason&&effect.weapon?.bonus?'+'+effect.weapon.bonus+' к атаке и урону этим оружием':undefined,
      !reason&&effect.armor?'+'+effect.armor.bonus+' к КД этого доспеха':undefined,
      !reason&&!holdReason&&effect.defense?'+'+effect.defense+' к КД и спасброскам':undefined,
      !reason&&!holdReason&&spellBonus&&effect.spell?'+'+spellBonus+' к '+(effect.spell.dc?'Сл и ':'')+'броскам атаки заклинаниями'+(effect.spell.source==='warlock'?' колдуна':''):undefined,
      !reason&&effect.constitution?'+'+effect.constitution+' к Телосложению (до 20), дварфский язык':undefined,
      effect.hpPerLevel&&sheet.attunedItems.includes(id)?'+'+effect.hpPerLevel*sheet.completedLevel+' к максимуму хитов':undefined].filter(Boolean).join(' · ')
    add(fields,'Магические эффекты',[applied?'Учтено: '+applied+'.':undefined,reason??holdReason].filter(Boolean).join(' ')||'Базовые параметры оружия учтены.')
    if(named.base)add(fields,'Базовый тип',itemLabel(named.base))
  }
  else if(sheet.items.some(entry=>entry.id===id)&&/^weapon-(?:1|2|3|1-2-or-3)$/.test(id)){
    const target=Object.entries(sheet.magicWeapons).find(([,values])=>values.some(value=>value.id===id))
    const selected=target?.[1].find(value=>value.id===id)
    add(fields,'Тип оружия',target&&selected?'Связано с оружием «'+(sheet.catalog.items.find(entry=>entry.id===target[0])?.ru??target[0])+'»: бонус +'+selected.bonus+' учтён в атаке и уроне.':'Эта общая запись не задаёт тип оружия и не создаёт атаку. Добавьте конкретное оружие и выберите его тип и бонус в настройках инвентаря.')
  }
  if(/^armor-(?:[123]|1-2-or-3)$/.test(id)&&sheet.items.some(entry=>entry.id===id)){
    const target=Object.entries(sheet.magicArmors).find(([,values])=>values.some(value=>value.id===id))
    const selected=target?.[1].find(value=>value.id===id)
    const worn=target&&selected&&sheet.armorId===target[0]&&sheet.magicArmorWornId===id
    add(fields,'Магические эффекты',target&&selected?'Связан с доспехом «'+(sheet.catalog.items.find(entry=>entry.id===target[0])?.ru??target[0])+'»: '+(worn?'этот экземпляр надет, +'+selected.bonus+' к КД учтён.':'этот экземпляр не надет; выберите нужный экземпляр в настройках инвентаря.'):'Добавьте доспех и выберите его тип в настройках инвентаря; бонус применяется, когда этот доспех надет.')
  }
  else if(/^shield-(?:[123]|1-2-or-3)$/.test(id)&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.magicShieldId!==id?'Добавьте обычный щит и выберите этот вариант в настройках инвентаря.':!sheet.shieldEquipped?'Вариант выбран, но щит не используется: бонус к КД не применяется.':!sheet.shieldBonus?'Щит используется, но нет обучения: бонус к КД не применяется.':!sheet.magicShieldBonus?'Выберите величину магического бонуса в настройках инвентаря.':'Выбран и используется: дополнительный бонус +'+sheet.magicShieldBonus+' к КД учтён.')
  else if(['boots-of-elvenkind','cloak-of-elvenkind'].includes(id)&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',(id==='boots-of-elvenkind'?sheet.elvenBoots:sheet.elvenCloak)?'Преимущество к проверкам Ловкости (Скрытность) учтено; помеха от доспеха его отменяет.':'Отметьте в инвентаре, что предмет надет'+(id==='cloak-of-elvenkind'?' и настроен':'')+', чтобы учесть преимущество к Скрытности.')
  else if(id==='ring-of-swimming'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.swimmingRing?'Кольцо надето: скорость плавания 40 фт. указана в листе.':'Отметьте в инвентаре, что кольцо надето, чтобы добавить скорость плавания 40 фт.')
  else if(id==='boots-of-striding-and-springing'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.stridingBoots?'Сапоги надеты и настроены: скорость не ниже 30 фт., штраф за тяжёлый доспех не применяется.':'Отметьте в инвентаре, что сапоги надеты и настроены, чтобы учесть их влияние на скорость.')
  else if(sheet.edition==='2024'&&id==='eyes-of-deceit'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.eyesOfDeceit?'Очи надеты: +5 к проверкам Харизмы (Обман) учтено.':'Отметьте в инвентаре, что очи надеты, чтобы учесть +5 к проверкам Харизмы (Обман).')
  else if(id==='belt-of-giant-strength'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.genericGiantBeltScore?'Пояс надет и настроен: Сила не ниже '+sheet.genericGiantBeltScore+' учтена.':'Выберите вид великана и отметьте, что пояс надет и настроен, чтобы учесть его эффект.')
  else if(giantStrengthBelts[id]&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.activeGiantBelts.includes(id)?'Пояс надет и настроен: Сила не ниже '+giantStrengthBelts[id]+' учтена.':'Отметьте в инвентаре, что пояс надет и настроен, чтобы учесть Силу '+giantStrengthBelts[id]+'.')
  else if(id==='gauntlets-of-ogre-power'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.ogreGauntlets?'Рукавицы надеты и настроены: Сила не ниже 19 учтена.':'Отметьте в инвентаре, что рукавицы надеты и настроены, чтобы учесть Силу 19.')
  else if(id==='headband-of-intellect'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.intellectHeadband?'Повязка надета и настроена: Интеллект не ниже 19 учтён.':'Отметьте в инвентаре, что повязка надета и настроена, чтобы учесть Интеллект 19.')
  else if(id==='bracers-of-defense'&&sheet.items.some(entry=>entry.id===id))
    add(fields,'Магические эффекты',sheet.bracersDefenseActive?'Наручи надеты и настроены: +2 к КД учтено.':sheet.bracersDefense?'Наручи настроены, но бонус не действует с доспехом или щитом.':'Отметьте в инвентаре, что наручи надеты и настроены; +2 к КД действует без доспеха и щита.')
  else if(item?.kind==='magic'&&!/^weapon-(?:1|2|3|1-2-or-3)$/.test(id)&&sheet.items.some(entry=>entry.id===id))
    add(fields, 'Магические эффекты', id==='ring-of-protection'?(sheet.protectionRing?'Кольцо надето и настроено: +1 к КД и спасброскам учтены.':'Отметьте в инвентаре, что кольцо надето и настроено, чтобы учесть +1 к КД и спасброскам.'):id==='cloak-of-protection'?(sheet.protectionCloak?'Плащ надет и настроен: +1 к КД и спасброскам учтены.':'Отметьте в инвентаре, что плащ надет и настроен, чтобы учесть +1 к КД и спасброскам.'):id==='amulet-of-health'?(sheet.healthAmulet?'Амулет надет и настроен: Телосложение не ниже 19 учтено.':'Отметьте в инвентаре, что амулет надет и настроен, чтобы учесть Телосложение 19.'):id==='stone-of-good-luck-luckstone'?(sheet.luckstone?'Камень при себе и настроен: +1 к проверкам характеристик и спасброскам учтён.':'Отметьте в инвентаре, что камень при себе и настроен, чтобы учесть +1 к проверкам характеристик и спасброскам.'):'Не учитываются автоматически в характеристиках; при необходимости внесите изменения вручную в дополнительных правилах кампании.')
  const attack = sheet.attacks.find(entry => entry.id === id)
  if (attack) {
    add(fields, 'Бонус атаки', sign(attack.bonus))
    add(fields, 'Урон', attack.damage.replace(/(\d)d(\d)/gi, '$1к$2'))
    add(fields, 'Особенности атаки', attack.detail)
  }
  const armor = sheet.armorItems.find(item => item.id === id)
  if (armor) {
    if (sheet.armorId === id) {
      add(fields, 'Итоговый КД с этим доспехом', sheet.armor)
      if (sheet.armorTrainingPenalty) add(fields, 'Нет обучения доспеху', 'Помеха проверкам, спасброскам и атакам с Силой или Ловкостью; нельзя сотворять заклинания.')
      if (sheet.skills.find(skill=>skill.id==='stealth')?.disadvantage) add(fields, 'Скрытность персонажа', 'Помеха из-за надетого доспеха')
      if (armor.strength && sheet.values.str < armor.strength && !(sheet.edition === '2014' && sheet.species?.id === 'dwarf')&&!sheet.stridingBoots)
        add(fields, 'Скорость', '−10 футов: недостаточно Силы для доспеха')
    } else add(fields, 'Доспех', 'Не надет')
  }
  if (id === 'shield' && sheet.items.some(item => item.id === id)) {
    add(fields, 'Щит', sheet.shieldEquipped ? sheet.shieldBonus?'Используется: +'+sheet.shieldBonus+' к КД':'Используется без обучения: бонус к КД не применяется' : 'Не используется')
    if (sheet.shieldEquipped) add(fields, 'Итоговый КД со щитом', sheet.armor)
  }
  return fields
}

export type RuleDescriptions = Record<string, string>

// Абзац одной черты вида из общего текста вида. Текст вида: заголовки черт («Название.»)
// на отдельных строках, после последней черты идёт общее описание расы — его отрезаем.
export function speciesTraitDescription(text: string, trait: string, traits: string[]) {
  const norm = (value: string) => value.trim().replace(/\.$/, '').replace(/\s+\d+\s*фт\.?$/i, '').replace(/ё/gi, 'е').toLocaleLowerCase('ru')
  const target = norm(trait)
  const headers = new Set(traits.map(norm))
  const lines = text.split('\n')
  const start = lines.findIndex(line => norm(line) === target)
  if (start < 0) return undefined
  const isLast = norm(traits[traits.length - 1] ?? '') === target
  // Последняя черта: за заголовком идёт один абзац описания, дальше начинается общее описание вида.
  const end = isLast ? start + 2 : lines.findIndex((line, index) => index > start && headers.has(norm(line)))
  const body = lines.slice(start, end < 0 ? lines.length : Math.min(end, lines.length))
  return body.join('\n').trim() || undefined
}

// В данных 2014 года имена черт могут содержать величину («Тёмное зрение 60 фт.»), а в карточке её нет.
// Сопоставляем по имени без числового суффикса; точное совпадение всегда имеет приоритет.
const stripTraitUnits = (name: string) => name.replace(/\s+\d+\s*(фт\.?|футов)$/iu, '').trim()
function speciesTraitByBaseName(data: RuleDescriptions, id: string) {
  // id имеет вид «<вид>/<черта>»; ключи в данных — «species/<вид>/<черта>».
  const slash = id.indexOf('/')
  if (slash < 0) return undefined
  const prefix = 'species/' + id.slice(0, slash) + '/'
  const wanted = stripTraitUnits(id.slice(slash + 1))
  const match = Object.keys(data).find(key => key.startsWith(prefix) && stripTraitUnits(key.slice(prefix.length)) === wanted)
  return match ? data[match] : undefined
}

export function descriptionFor(data: RuleDescriptions, section: DetailSection, id: string) {
  const key = section + '/'
  if (section === 'spells') return data[key + spellIdFor(id)] ?? data[key + referenceIdFor(id)]
  const text = data[key + id] ?? speciesTraitByBaseName(data, id)
  // Для простого снаряжения dnd.su отдаёт не описание, а строку параметров вида «Мыло · 2 мм · —».
  if (section === 'items' && text && /^[^·\n]{1,60} · [^·\n]{1,40} · —$/u.test(text.trim())) return undefined
  return text
}

type FeatureHeading = { level: number; name: string; index: number }

// Заголовки умений встречаются в трёх вариантах разметки dnd.su:
// «3-й уровень — Название» (страницы подклассов 2014), «Уровень 3: Название»
// (страницы подклассов 2024) и «Название\n3-й уровень, умение …» (страницы классов 2014).
function featureHeadings(text: string): FeatureHeading[] {
  const headings: FeatureHeading[] = []
  for (const match of text.matchAll(/(?:^|\n)(?:(\d+)-й уровень [—·]\s*([^\n]+)|Уровень\s+(\d+):\s*([^\n]+)|([^\n]+)\n(\d+)-й уровень,\s*умени[ея][^\n]*)/gu)) {
    if (match[1]) headings.push({ level: Number(match[1]), name: match[2], index: match.index! + (match[0].startsWith('\n') ? 1 : 0) })
    else if (match[3]) headings.push({ level: Number(match[3]), name: match[4], index: match.index! + (match[0].startsWith('\n') ? 1 : 0) })
    else headings.push({ level: Number(match[6]), name: match[5], index: match.index! + (match[0].startsWith('\n') ? 1 : 0) })
  }
  return headings
}

function headingNameMatches(heading: string, accepted: Set<string>, normalize: (value: string) => string) {
  return normalize(heading) && (accepted.has(normalize(heading)) ||
    heading.split(/[.:!?]/).some(part => accepted.has(normalize(part))) ||
    heading.split(/[,;]|\s+и\s+/).some(part => accepted.has(normalize(part))))
}

export function subclassFeatureDescription(data: RuleDescriptions, feature: NonNullable<DetailCard['subclassFeature']>) {
  const text = descriptionFor(data, 'subclasses', feature.subclassId)
  if (!text) return undefined
  const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, '')
  const headings = featureHeadings(text)
  const names = featureNames as Record<string,string>
  const scopedAliases: Record<string,Record<string,string|string[]>> = {
    'moon|https://next.dnd.su/class/druid/moon': {'Улучшенные облики Круга':'Улучшенные облики'},
    'armorer|https://next.dnd.su/class/artificer/armorer': {'Модель доспеха':'Арканный доспех'},
    'reanimator|https://next.dnd.su/class/artificer/reanimator': {'Ужасные модификации':'Улучшенная реанимация'},
    'cartographer|https://next.dnd.su/class/artificer/cartographer': {'Инструменты специализации':'инструменты и заклинания'},
    'warrior-of-the-mystic-arts|https://next.dnd.su/class/monk/mystic': {'Улучшенный стиль мистического воина':'Улучшенный стиль'},
    'wild-magic-sorcery|https://next.dnd.su/class/sorcerer/wild-magic': {'Укрощённый всплеск дикой магии':'Укрощённый всплеск'},
  }
  const aliases: Record<string,string|string[]> = {
    'Frenzy':'Бешенство', 'Retaliation':'Ответный удар',
    'Action Surge':'Всплеск действий', 'Sneak Attack':['Скрытая атака','Коварная атака'],
    'Bonus Proficiencies':'Дополнительные навыки', 'Cutting Words':'Острое словцо',
    'Improved Critical':'Улучшенные критические попадания', 'Remarkable Athlete':'Выдающийся атлет',
    'Additional Fighting Style':'Дополнительный боевой стиль', 'Heroic Warrior':'Героический воин',
    'Superior Critical':'Превосходные критические попадания', 'Survivor':'Вызов смерти',
    'Life Domain Spells':'Заклинания домена', 'Natural Recovery':'Естественное восстановление',
    'Nature’s Ward':'Покровительство природы', 'Nature’s Sanctuary':'Природное убежище',
    'Open Hand Technique':'Техники открытой ладони', 'Fleet Step':'Быстрые ноги',
    'Oath of Devotion Spells':'Заклинания клятвы', 'Smite of Protection':'Кара защитника',
    'Hunter’s Lore':'Знания охотника', 'Defensive Tactics':'Оборонительная тактика',
    'Superior Hunter’s Prey':'Добыча превосходного охотника', 'Superior Hunter’s Defense':'Защита превосходного охотника',
    'Second-Story Work':['Взлом с проникновением','Форточник'], 'Supreme Sneak':'Совершенная скрытность',
    'Bonus Proficiency':'Бонусное владение',
    'Draconic Resilience':'Драконья устойчивость', 'Elemental Affinity':'Родство со стихией',
    'Dragon Wings':'Крылья дракона', 'Dragon Companion':'Дракон-спутник',
    'Dark One’s Blessing':'Благословение темнейшего', 'Dark One’s Own Luck':'Удача темнейшего',
    'Fiendish Resilience':'Устойчивость исчадия', 'Hurl Through Hell':'Бросок через преисподнюю',
    'Evocation Savant':['Учёный-Воплотитель','Мастер воплощения'], 'Potent Cantrip':'Мощные заговоры',
    'Sculpt Spells':'Построение заклинаний', 'Overchannel':'Перегрузка',
  }
  const variants = (value?: string | string[]) => (Array.isArray(value) ? value : value ? [value] : [])
  const name = scopedAliases[feature.subclassId]?.[feature.name] ?? aliases[feature.name]
  const bare = feature.name.replace(/\s+\(.*$/, '')
  const accepted = new Set([
    ...variants(name), ...variants(aliases[bare]), names[feature.name], names[bare], feature.name, bare,
  ].filter((value): value is string => !!value).map(normalize))
  // Сначала точное совпадение с названием умения: оно надёжнее алиасов,
  // если на том же уровне есть похожее умение подкласса.
  const exact = new Set([names[feature.name], names[bare], feature.name, bare].filter((value): value is string => !!value).map(normalize))
  let matching = headings.filter(match => match.level === feature.level && headingNameMatches(match.name, exact, normalize))
  if (matching.length !== 1) matching = headings.filter(match => match.level === feature.level && headingNameMatches(match.name, accepted, normalize))
  // Если на уровне есть «Арканический канал» и «Арканический канал: Божественная
  // аркана», точное совпадение целого заголовка надёжнее частичного.
  if (matching.length > 1) {
    const full = matching.filter(match => exact.has(normalize(match.name)))
    if (full.length === 1) matching = full
  }
  if (!matching.length && /\(.+\)/.test(feature.name)) {
    // Умения с уточнением в названии («Bardic Inspiration (d8)») не имеют
    // собственного заголовка — берём единственное умение с тем же названием.
    const anywhere = headings.filter(match => headingNameMatches(match.name, accepted, normalize))
    if (anywhere.length === 1) matching = anywhere
  }
  if (matching.length !== 1 && feature.spellNames?.length) {
    const spells = (heading: FeatureHeading, index: number) => {
      const next = headings[index + 1]
      const body = normalize(text.slice(heading.index, next?.index))
      return heading.level <= feature.level && feature.spellNames!.every(spell => body.includes(normalize(spell)))
    }
    matching = headings.filter((heading, index) => spells(heading, index) && /заклинани|магия/iu.test(heading.name))
    if (!matching.length) matching = headings.filter((heading, index) => spells(heading, index))
    if (!matching.length) {
      // Названия заклинаний в таблице сайта могут отличаться от названий карточек,
      // поэтому для списка подкласса достаточно единственной секции с заклинаниями.
      matching = headings.filter(heading => /заклинани|магия/iu.test(heading.name))
    }
    if (!matching.length) {
      // Некоторые списки заклинаний на страницах подклассов оформлены строкой
      // без номера уровня («заклинания домена жизни» перед таблицей).
      const lines: { text: string; start: number }[] = []
      let offset = 0
      for (const line of text.split('\n')) {
        lines.push({ text: line, start: offset })
        offset += line.length + 1
      }
      const candidates = lines.filter(line => /заклинани/iu.test(line.text) && !/^\d+-й уровень/iu.test(line.text) &&
        (line.text.includes(' ') || /^заклинани/iu.test(line.text.trim())) && line.text.length < 80 && !/[.!?]$/.test(line.text.trim()))
      if (candidates.length >= 1) {
        // Первая такая строка открывает список заклинаний; следующие могут быть
        // подзаголовком таблицы («Заклинания круга крови»), поэтому берём первую.
        // Если перед ней идёт строка «Уровень жреца» — это заголовок таблицы.
        const index = lines.indexOf(candidates[0])
        const start = index > 0 && /^Уровень/iu.test(lines[index - 1].text.trim()) ? lines[index - 1].start : candidates[0].start
        const next = headings.find(heading => heading.index > start)
        return text.slice(start, next?.index).trim()
      }
    }
  }
  if (matching.length !== 1 && !feature.spellNames?.length &&
    !headings.some(heading => headingNameMatches(heading.name, accepted, normalize))) {
    // Единственное умение на уровне берём, только если перевода названия нет
    // нигде на странице: иначе это чужое умение того же уровня.
    const atLevel = headings.filter(heading => heading.level === feature.level)
    if (atLevel.length === 1) matching = atLevel
  }
  if (matching.length !== 1) {
    // Отдельные разделы на страницах подклассов оформлены заголовком без номера
    // уровня («ВАРИАНТЫ МАГИЧЕСКОГО ВЫСТРЕЛА»).
    const line = text.split('\n').reduce<{ text: string; start: number }[]>((lines, value) => {
      const start = lines.length ? lines[lines.length - 1].start + lines[lines.length - 1].text.length + 1 : 0
      lines.push({ text: value, start })
      return lines
    }, []).filter(entry => entry.text.length < 120 && !/[.!?]$/.test(entry.text.trim()) &&
      headingNameMatches(entry.text.trim(), accepted, normalize) && !headings.some(heading => heading.index === entry.start))
    if (line.length === 1) {
      const next = headings.find(heading => heading.index > line[0].start)
      return text.slice(line[0].start, next?.index).trim()
    }
    return undefined
  }
  const match = matching[0]
  const next = headings.find(heading => heading.index > match.index)
  return text.slice(match.index, next?.index).trim()
}

export function classFeatureDescription(data: RuleDescriptions, feature: NonNullable<DetailCard['classFeature']>) {
  const text = descriptionFor(data, 'classes', feature.classId)
  if (!text) return undefined
  const names = featureNames as Record<string,string>
  const aliases: Record<string,string|string[]> = {
    'Weapon Mastery':'Оружейное мастерство',
    'Ability Score Improvement':['Увеличение характеристик','Увеличение характеристики'],
    'Action Surge':'Всплеск действий',
    'Sneak Attack':['Скрытая атака','Коварная атака'],
    'Brutal Critical':'Сильный критический удар',
    'Destroy Undead':'Уничтожение нежити',
    'Song of Rest':'Песнь отдыха',
    'Primeval Awareness':'Первозданная осведомлённость',
    'Timeless Body':'Безвременное тело',
    'Ki-Empowered Strikes':'Энергетические удары',
    'Cleansing Touch':'Очищающее касание',
    'Lay on Hands':'Наложение рук',
    'Primal Path':'Путь дикости',
    'Sorcerous Origin':'Происхождение чародея',
    'Bard College':'Коллегия бардов',
    'Divine Domain feature':'Божественный домен',
    'Land’s Stride':'Тропами земли',
    'Blindsense':'Слепое зрение',
    'Arcane Tradition':'Магические традиции',
    'Signature Spells':'Фирменное заклинание',
    'Stroke of Luck':['Удача','Улыбка фортуны'],
    'Pact Boon':'Предмет договора',
    'Bonus Proficiency':'Бонусное владение',
    'Second-Story Work':'Форточник',
    'Evocation Savant':'Мастер воплощения',
    'Магическое мастерство':'Магический мастеровой',
    'Инфузии предметов':'Инфузирование предмета',
    'Правильный инструмент для работы':'Подходящий инструмент',
    'Экспертиза в инструментах':'Компетентность во владении инструментами',
    'Мастер магических предметов':'Эксперт в обращении с магическими предметами',
    'Хранящий заклинание предмет':'Хранящий заклинания предмет',
    'Знаток магических предметов':'Учёный по магическим предметам',
    'Великий мастер магических предметов':'Мастер в обращении с магическими предметами',
    'Душа изобретателя':'Душа изобретения',
    'Tactical Mind':'Тактическое мышление',
    'Tactical Shift':['Тактическое перемещение','Тактическое смещение'],
    'Tactical Master':['Тактическое мастерство','Тактическое решение'],
    'Studied Attacks':['Изученные атаки','Изучающие выпады'],
    'Spellcasting':'Сотворение заклинаний',
    'Expertise':'Экспертность',
    'Primal Knowledge':'Первобытное знание',
    'Fast Movement':'Быстрое передвижение',
    'Instinctive Pounce':'Инстинктивный прыжок',
    'Relentless Rage':'Непреклонная ярость',
    'Persistent Rage':'Непрерывная ярость',
    'Indomitable Might':'Неукротимая мощь',
    'Primal Champion':'Дикий чемпион',
    'Bardic Inspiration':'Бардовское вдохновение',
    'Superior Inspiration':'Превосходное вдохновение',
    'Channel Divinity':'Проведение божественности',
    'Blessed Strikes':'Благословлённые удары',
    'Improved Blessed Strikes':'Улучшенные Благословлённые удары',
    'Greater Divine Intervention':'Великое божественное вмешательство',
    'Primal Order':'Природный орден',
    'Wild Resurgence':'Дикое восстановление',
    'Elemental Fury':'Ярость стихий',
    'Improved Elemental Fury':'Улучшенная ярость стихий',
    'Beast Spells':'Заклинания зверя',
    'Indomitable':['Неукротимый','Упорный'],
    'Monk’s Focus':'Монашеская сосредоточенность',
    'Unarmored Movement':'Движение без доспехов',
    'Uncanny Metabolism':'Феноменальный метаболизм',
    'Slow Fall':'Медленное падение',
    'Acrobatic Movement':'Движение акробата',
    'Heightened Focus':'Повышенная сосредоточенность',
    'Self-Restoration':'Восстановление себя',
    'Disciplined Survivor':'Дисциплина сохранения',
    'Perfect Focus':'Полная сосредоточенность',
    'Superior Defense':'Совершенная защита',
    'Body and Mind':'Тело и разум',
    'Abjure Foes':'Порицание врагов',
    'Radiant Strikes':'Сияющие удары',
    'Restoring Touch':'Восстанавливающее касание',
    'Roving':'Вездеходность',
    'Tireless':'Неутомимость',
    'Relentless Hunter':'Неустанный охотник',
    'Nature’s Veil':'Завеса природы',
    'Precise Hunter':'Меткий охотник',
    'Foe Slayer':'Истребитель врагов',
    'Thieves’ Cant':'Воровской жаргон',
    'Devious Strikes':'Бесчестные удары',
    'Slippery Mind':'Скользкий ум',
    'Sorcery Incarnate':'Воплощение чародейства',
    'Arcane Apotheosis':'Апофеоз чародейства',
    'Eldritch Invocations':'Таинственные воззвания',
    'Magical Cunning':'Магическая искусность',
    'Mystic Arcanum':'Таинственный арканум',
    'Eldritch Master':'Таинственный мастер',
    'Scholar':'Академические знания',
    'Memorize Spell':'Запомнить заклинание',
    'Spell Mastery':'Мастерство заклинателя',
    "Tinker's Magic":'Магия вещей',
    'Replicate Magic Item':'Реплики магических предметов',
    'Artificer Subclass':'Подкласс артефактора',
    'Magic Item Tinker':'Магический мастеровой',
    'Flash of Genius':'Проблеск гениальности',
    'Magic Item Adept':'Искусник магических предметов',
    'Spell-Storing Item':'Хранящий заклинания предмет',
    'Advanced Artifice':'Изобретательность',
    'Magic Item Master':'Мастер магических предметов',
    'Soul of Artifice':'Душа творения',
  }
  const bare = feature.name.replace(/\s+\(.*$/, '')
  const normalize = (value:string) => value.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,'')
  const variants = (value?: string | string[]) => (Array.isArray(value) ? value : value ? [value] : [])
  const accepted = new Set([
    ...variants(aliases[bare]), ...variants(aliases[feature.name]), names[feature.name], names[bare], feature.name, bare,
  ].filter((name): name is string => !!name).map(normalize))
  const headings = featureHeadings(text)
  const exact = new Set([names[feature.name], names[bare], feature.name, bare].filter((name): name is string => !!name).map(normalize))
  let matches = headings.filter(match => match.level === feature.level && headingNameMatches(match.name, exact, normalize))
  if (matches.length !== 1) matches = headings.filter(match => match.level === feature.level && headingNameMatches(match.name, accepted, normalize))
  if (!matches.length) {
    // Повторяющиеся умения («Тайны магии» на 10, 14 и 18 уровнях) описаны
    // на странице класса одним заголовком, поэтому ищем единственный
    // заголовок с тем же названием на любом уровне.
    const anywhere = headings.filter(match => headingNameMatches(match.name, accepted, normalize))
    if (anywhere.length === 1) matches = anywhere
  }
  if (matches.length !== 1) return undefined
  const match = matches[0]
  const next = headings.find(heading => heading.index > match.index)
  return text.slice(match.index, next?.index).trim()
}
