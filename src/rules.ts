import { artificerLegacy, artificerRevision, displaySource, isPlaceholderFeature, spellIdFor, subclassDetailId, subclassKey, type ContentMode, type ReferenceFeat, type ReferenceSubclass } from './reference'
import beasts from './data/beasts2024.json'
import beastStats from './data/beast-stats2024.json'
import beastMechanics from './data/beast-mechanics2024-ru.json'
import featureRu from './data/features-ru.json'
import invocationRu from './data/invocations2024-ru.json'
import invocation14 from './data/invocations2014-ru.json'
import metamagicRu from './data/metamagic2024-ru.json'
import metamagic14 from './data/metamagic2014-ru.json'
import maneuversRu from './data/maneuvers2024-ru.json'
import maneuvers14 from './data/maneuvers2014-ru.json'
import pactBoon14 from './data/pact-boons2014-ru.json'
import hunter14 from './data/hunter-options2014-ru.json'
import arcaneShotsRu from './data/arcane-shots2024-ru.json'
import pugilist24 from './data/pugilist2024.json'
import { itemEffectFor, type ItemEffect } from './item-effects'
import { progressionTotals, type Progression } from './progression'
import {
  abilities, abilityName, artisanTools, catalogFor, catalogs, fixedPackages, games, goldDice14, fighterPack24, instruments, itemLabel, masteryLabel,
  languages14, languages24, packageLabel, skillAbility, skillIds, skillNames, slug, spellLabel, weaponGroups,
  type Ability, type Catalog, type ClassInfo, type Edition, type Item, type Option, type Package, type Progress, type Skill, type Spell,
} from './catalog'

export type Choice = { id:string; name:string; count:number; options:Option[]; value:string[]; optional?:boolean }
export type Issue = { step:number; message:string }
export type Level = { classId:string; choices:Record<string,string[]>; hpRoll?:number; hpMode?:'fixed'|'roll' }
export type Gear = { id:string; name?:string; quantity:number; price?:number }
export type Draft = {
  id:string; schema:1; rules:string; edition:Edition; target:number; step:string; updated:number;
  options:{ feats:boolean; multiclass:boolean; content?:ContentMode };
  species:string; background:string; origin:Record<string,string[]>;
  method:'array'|'points'|'roll'; base:number[]; rolls:number[];
  levels:Level[]; name:string; portrait:string; appearance:string; story:string; bonds:string; goals:string; alignment:string;
  customRules?:{features:string; proficiencies:string; hp:number; ac:number; speed:number; initiative:number};
  bonusGear:Gear[]; bonusGold:number; otherCoins:{cp:number;sp:number;ep:number;pp:number}; armor:string; shield:boolean; spentGold:number; activeMagic?:string[]; magicWeaponTargets?:Record<string,string>; magicWeaponBonuses?:Record<string,number>; magicArmorTargets?:Record<string,string>; magicArmorBonuses?:Record<string,number>; magicArmorChoices?:Record<string,string>; magicShield?:string; magicShieldChoice?:number; giantBeltVariant?:string; pugilistFisticuffs?:boolean;
  magicItemBases?:Record<string,string>; magicItemBonuses?:Record<string,number>; heldMagic?:string[];
  progression?:Progression;
}
export type Feature = {name:string; detail?:string; source:string; level?:number; url?:string; detailRef?:Option['detailRef']}
export type MagicSource = {id:string; name:string; ability:Ability; dc:number; attack:number; spells:{spell:Spell; status:string}[]}
export type Attack = {id:string; name:string; bonus:number; damage:string; detail?:string; ability:Ability; proficient:boolean; disadvantage?:boolean}

type ItemEffectState = { item:Item; effect:ItemEffect; bases:Item[]; base?:Item; spellBonus:number; canAttune:boolean; reason?:string; holdReason?:string }

export const STANDARD = [15, 14, 13, 12, 10, 8]
export const POINT_COSTS = [0,1,2,3,4,5,7,9]
const XP = [0,300,900,2700,6500,14000,23000,34000,48000,64000,85000,100000,120000,140000,165000,195000,225000,265000,305000,355000]
const FULL_SLOTS = [
  [],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],
  [4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],
  [4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1],
]
const HALF = ['paladin','ranger','artificer']
const THIRD_KNOWN=[0,0,0,3,4,4,4,5,6,6,7,8,8,9,10,10,11,11,11,12,13]
const subclassCaster = (entry:ReferenceSubclass|undefined) => !!entry && (['eldritch-knight','arcane-trickster'].includes(entry.id)||/eldritch knight|arcane trickster/i.test(entry.name))
const subclassSpells = (entry:ReferenceSubclass|undefined, level:number) => Object.entries(entry?.features??{})
  .filter(([threshold])=>Number(threshold)<=level).flatMap(([,features])=>(features??[]).flatMap(feature=>(feature.spellIds??[]).map(spellIdFor)))
function thirdProgress(at:number,old:boolean,rogue:boolean):Progress {
  if(at<3)return {}
  return {slots:FULL_SLOTS[Math.ceil(at/3)],cantrips:at>=10?3:2,
    ...(old?{known:THIRD_KNOWN[at]}:{prepared:THIRD_KNOWN[at]}),factor:rogue?'trickster':'knight'}
}
export const modifier = (score:number) => Math.floor((score - 10) / 2)
export const rollDie = (die:number, random=Math.random) => 1 + Math.floor(random() * die)
export const rollScores = (random=Math.random) => Array.from({length:6},()=>Array.from({length:4},()=>rollDie(6,random)).sort((a,b)=>b-a).slice(0,3).reduce((sum,value)=>sum+value,0))
export const pointCost = (scores:number[]) => scores.reduce((sum,score)=>sum+(POINT_COSTS[score-8]??Infinity),0)
export const sign = (n:number) => n>=0 ? '+'+n : String(n)
export const giantStrengthBelts:Record<string,number>={'belt-of-hill-giant-strength':21,'belt-of-frost-giant-strength':23,'belt-of-stone-giant-strength':23,'belt-of-fire-giant-strength':25,'belt-of-cloud-giant-strength':27,'belt-of-storm-giant-strength':29}
export function createDraft(edition:Edition):Draft {
  return {id:globalThis.crypto.randomUUID(),schema:1,rules:edition==='2014'?'5.1':'5.2.1',edition,target:1,step:'setup',updated:Date.now(),
    options:{feats:edition==='2024',multiclass:edition==='2024',content:'official'},species:'',background:'',origin:{},method:'array',base:[],rolls:[],levels:[],
    name:'',portrait:'',appearance:'',story:'',bonds:'',goals:'',alignment:'',bonusGear:[],bonusGold:0,otherCoins:{cp:0,sp:0,ep:0,pp:0},spentGold:0,armor:'auto',shield:true}
}
export const equipmentProfs:Record<string,string> = {light:'Лёгкие доспехи',medium:'Средние доспехи',heavy:'Тяжёлые доспехи',shield:'Щиты',simple:'Простое оружие',improvised:'Импровизированное оружие',martial:'Воинское оружие',monk:'Оружие монаха',rogue:'Лёгкое и фехтовальное воинское оружие',thieves:'Воровские инструменты',instrument:'Музыкальный инструмент'}
const translations = new Map(Object.entries({
  'Rage':'Ярость','Unarmored Defense':'Защита без доспехов','Danger Sense':'Чувство опасности','Reckless Attack':'Безрассудная атака',
  'Extra Attack':'Дополнительная атака','Fast Movement':'Быстрое передвижение','Feral Instinct':'Дикий инстинкт',
  'Spellcasting':'Использование заклинаний','Pact Magic':'Магия договора','Bardic Inspiration':'Вдохновение барда','Jack of All Trades':'Мастер на все руки',
  'Expertise':'Компетентность','Magical Secrets':'Тайны магии','Divine Domain':'Божественный домен','Divine Order':'Божественный орден','Channel Divinity':'Божественный канал',
  'Divine Intervention':'Божественное вмешательство','Wild Shape':'Дикий облик','Primal Order':'Первобытный орден',
  'Fighting Style':'Боевой стиль','Second Wind':'Второе дыхание','Action Surge':'Всплеск действий','Weapon Mastery':'Мастерство оружия',
  'Martial Arts':'Боевые искусства','Ki':'Ци','Monk’s Focus':'Сосредоточение монаха','Unarmored Movement':'Движение без доспехов',
  'Lay on Hands':'Наложение рук','Divine Sense':'Божественное чувство','Divine Smite':'Божественная кара',
  'Favored Enemy':'Избранный враг','Favored Foe':'Избранный противник','Natural Explorer':'Природный исследователь','Deft Explorer':'Умелый исследователь',
  'Sneak Attack':'Скрытая атака','Thieves’ Cant':'Воровской жаргон','Cunning Action':'Хитрое действие','Uncanny Dodge':'Невероятное уклонение',
  'Evasion':'Увёртливость','Reliable Talent':'Надёжный талант','Font of Magic':'Источник магии','Metamagic':'Метамагия','Innate Sorcery':'Врождённое чародейство',
  'Otherworldly Patron':'Потусторонний покровитель','Eldritch Invocations':'Таинственные воззвания','Pact Boon':'Дар договора','Mystic Arcanum':'Таинственный арканум',
  'Arcane Recovery':'Магическое восстановление','Ritual Adept':'Знаток ритуалов','Spell Mastery':'Мастерство заклинаний','Signature Spells':'Фирменные заклинания',
  'Ability Score Improvement':'Повышение характеристик','Epic Boon':'Эпический дар','Alert':'Бдительный','Savage Attacker':'Свирепый атакующий',
  'Grappler':'Борец','Skilled':'Умелый','Magic Initiate':'Посвящённый в магию','Archery':'Стрельба','Defense':'Оборона','Dueling':'Дуэлянт',
  'Great Weapon Fighting':'Сражение большим оружием','Two-Weapon Fighting':'Бой двумя оружиями','Protection':'Защита','Superior Critical':'Улучшенный критический удар',
  'Improved Critical':'Улучшенный критический удар','Survivor':'Выживший','Indomitable':'Несгибаемый','Tactical Mind':'Тактический ум',
  'Pact of the Blade':'Договор клинка','Pact of the Chain':'Договор цепи','Pact of the Tome':'Договор гримуара',
}))
export function featureLabel(name:string) {
  const translated = (featureRu as Record<string,string>)[name]
  if (translated) return translated
  const bare = name.replace(/\s+\(.*$/, '')
  return translations.has(bare) ? translations.get(bare)+name.slice(bare.length) : name
}
const opt = (id:string,name=id,description?:string,section?:NonNullable<Option['detailRef']>['section']):Option =>
  ({id,name,description,detailRef:section?{section,id}:undefined})
const formatSkills = (ids:Skill[]) => ids.map(id=>opt(id,skillNames[id]))
const abilityOptions = abilities.map(id=>opt(id,abilityName[id]))
const lookup = (values:Option[],id:string) => values.find(value=>value.id===id)
const only = (ids:string[]) => ids.map(id=>opt(id))
const uniq = <T,>(values:T[]) => [...new Set(values)]
const sum = (values:number[]) => values.reduce((a,b)=>a+b,0)
const samePool = (a:number[],b:number[]) => a.length===b.length && [...a].sort((x,y)=>x-y).every((x,index)=>x===[...b].sort((y,z)=>y-z)[index])
const featNames:Record<string,string> = { alert:'Бдительный','savage-attacker':'Свирепый атакующий',skilled:'Умелый','magic-initiate':'Посвящённый в магию',grappler:'Борец','initiate-cleric':'Посвящённый в магию жреца','initiate-druid':'Посвящённый в магию друида','initiate-wizard':'Посвящённый в магию волшебника' }
export const featName = (id:string) => featNames[id]
const schoolLevel = (spell:Spell) => spell.level === 0 ? 'Заговор' : 'Уровень '+spell.level
const schoolNames:Record<string,string>={abjuration:'Ограждение',conjuration:'Вызов',divination:'Прорицание',enchantment:'Очарование',evocation:'Воплощение',illusion:'Иллюзия',necromancy:'Некромантия',transmutation:'Преобразование'}
const spellOpts = (spells:Spell[]) => spells.map(spell=>opt(spell.id,spellLabel(spell),[schoolLevel(spell),schoolNames[spell.school?.toLowerCase()??''],spell.ritual?'ритуал':undefined,spell.concentration?'концентрация':undefined,spell.source].filter(Boolean).join(' · '),'spells'))
const familiar24 = ['Find Familiar']
const subclassSpellLists:Record<Edition,Record<string,Record<number,string[]>>> = {
  '2014':{
    cleric:{1:['bless','cure-wounds'],3:['lesser-restoration','spiritual-weapon'],5:['beacon-of-hope','revivify'],7:['death-ward','freedom-of-movement'],9:['mass-cure-wounds','raise-dead']},
    paladin:{3:['protection-from-evil-and-good','sanctuary'],5:['lesser-restoration','zone-of-truth'],9:['beacon-of-hope','dispel-magic'],13:['freedom-of-movement','guardian-of-faith'],17:['commune','flame-strike']},
  },
  '2024':{
    cleric:{3:['aid','bless','cure-wounds','lesser-restoration'],5:['mass-healing-word','revivify'],7:['aura-of-life','death-ward'],9:['greater-restoration','mass-cure-wounds']},
    paladin:{3:['protection-from-evil-and-good','shield-of-faith'],5:['aid','zone-of-truth'],9:['beacon-of-hope','dispel-magic'],13:['freedom-of-movement','guardian-of-faith'],17:['commune','flame-strike']},
    sorcerer:{3:['alter-self','chromatic-orb','command','dragons-breath'],5:['fear','fly'],7:['arcane-eye','charm-monster'],9:['legend-lore','summon-dragon']},
    warlock:{3:['burning-hands','command','scorching-ray','suggestion'],5:['fireball','stinking-cloud'],7:['fire-shield','wall-of-fire'],9:['geas','insect-plague']},
  },
}
const druidLand14:Record<string,string[][]> = {
  Арктика:[['hold-person','spike-growth'],['sleet-storm','slow'],['freedom-of-movement','ice-storm'],['commune-with-nature','cone-of-cold']],
  Побережье:[['mirror-image','misty-step'],['water-breathing','water-walk'],['control-water','freedom-of-movement'],['conjure-elemental','scrying']],
  Пустыня:[['blur','silence'],['create-food-and-water','protection-from-energy'],['blight','hallucinatory-terrain'],['insect-plague','wall-of-stone']],
  Лес:[['barkskin','spider-climb'],['call-lightning','plant-growth'],['divination','freedom-of-movement'],['commune-with-nature','tree-stride']],
  Луга:[['invisibility','pass-without-trace'],['daylight','haste'],['divination','freedom-of-movement'],['dream','insect-plague']],
  Горы:[['spider-climb','spike-growth'],['lightning-bolt','meld-into-stone'],['stone-shape','stoneskin'],['passwall','wall-of-stone']],
  Болото:[['darkness','acid-arrow'],['water-walk','stinking-cloud'],['freedom-of-movement','locate-creature'],['insect-plague','scrying']],
  Подземье:[['spider-climb','web'],['gaseous-form','stinking-cloud'],['greater-invisibility','stone-shape'],['cloudkill','insect-plague']],
}
const druidLand24:Record<string,string[][]> = {
  Засушливая:[['blur','burning-hands','fire-bolt'],['fireball'],['blight'],['wall-of-stone']],
  Полярная:[['fog-cloud','hold-person','ray-of-frost'],['sleet-storm'],['ice-storm'],['cone-of-cold']],
  Умеренная:[['misty-step','shocking-grasp','sleep'],['lightning-bolt'],['freedom-of-movement'],['tree-stride']],
  Тропическая:[['acid-splash','ray-of-sickness','web'],['stinking-cloud'],['polymorph'],['insect-plague']],
}
const landResistance24:Record<string,{name:string;inflected:string}> = {
  Засушливая:{name:'Огонь',inflected:'огню'}, Полярная:{name:'Холод',inflected:'холоду'},
  Умеренная:{name:'Электричество',inflected:'электричеству'}, Тропическая:{name:'Яд',inflected:'яду'},
}
type BeastStats = {url:string;size:string;ac:number;speed:string;abilities:Record<string,number>;skills?:string;senses?:string;entries?:{section:string;name:string;attackBonus?:string;reach?:string;range?:string;damage?:string;extraDamage?:string[]}[]}
function beastDetail(id:string) {
  const stats=(beastStats as Record<string,BeastStats>)[id]
  if(!stats)return undefined
  const attributes=Object.entries(stats.abilities).map(([ability,value])=>ability+' '+value).join(', ')
  const blocks=['Размер: '+stats.size+'. КД: '+stats.ac+'. Скорость: '+stats.speed+'. Характеристики зверя: '+attributes+'. В Диком облике вы сохраняете свои Интеллект, Мудрость, Харизму и хиты; остальные показатели берутся из формы с учётом правил Дикого облика.']
  if(stats.skills)blocks.push('Навыки зверя: '+stats.skills+'. Ваши владения сохраняются; если и вы, и зверь владеете навыком, используется больший бонус.')
  if(stats.senses)blocks.push('Чувства зверя: '+stats.senses+'.')
  if(stats.entries?.length){
    const rows=stats.entries.map(entry=>{
      const numbers=[entry.attackBonus?'атака '+entry.attackBonus:undefined,entry.damage?'урон '+entry.damage:undefined].filter(Boolean)
      const rule=(beastMechanics as Record<string,Record<string,string>>)[id]?.[entry.name]
      const details=[entry.reach?'досягаемость '+entry.reach:undefined,entry.range?'дистанция '+entry.range:undefined,entry.extraDamage?.length?'дополнительный урон '+entry.extraDamage.join(', '):undefined,rule].filter(Boolean)
      return entry.section+' — '+entry.name+(numbers.length?' ('+numbers.join(', ')+')':'')+(details.length?': '+details.join('; '):'')
    })
    blocks.push(rows.join('\n')+'\nНекоторые правила и эффекты могут отсутствовать; полное описание доступно в источнике.')
  }else blocks.push(id==='giant-fly'?'В блоке характеристик гигантской мухи отдельные действия и особенности не указаны.':'Действия и особенности в карточке пока отсутствуют; проверьте источник.')
  return blocks.join('\n\n')
}
function replicaItemRef(id:string,kind:string) {
  if(kind!=='item')return undefined
  const numbered=id.match(/^([12])-(.+)$/)
  return {section:'items' as const,id:numbered?numbered[2]+'-'+numbered[1]:id}
}
function statsMap(values:number[]) {
  return Object.fromEntries(abilities.map((id,i)=>[id,values[i]??10])) as Record<Ability,number>
}
export function multiclassRequirements(current:ClassInfo, next:ClassInfo, scores:Record<Ability,number>) {
  const unmet = (cls:ClassInfo) => {
    if(cls.id==='fighter') return scores.str>=13 || scores.dex>=13 ? [] : ['Сила или Ловкость 13']
    return cls.primary.filter(id=>scores[id]<13).map(id=>abilityName[id]+' 13')
  }
  return uniq([...unmet(current),...unmet(next)])
}

function progress(catalog:Catalog, edition:Edition, id:string, level:number):Progress {
  if(id==='artificer'&&level>0){
    if(edition==='2024')return artificerRevision.progression[String(level) as keyof typeof artificerRevision.progression]??{}
    return artificerLegacy.progression[String(level) as keyof typeof artificerLegacy.progression]??{}
  }
  const row = catalog.progressions[id]?.[String(level)]
  if(row&&!Array.isArray(row)) return row
  if(edition==='2024'||!row) return {}
  const vals = row.map(x=>Number(x)||0)
  if(id==='warlock') return {cantrips:vals[0],known:vals[1],pactSlots:vals[2],pactLevel:vals[3],invocations:vals[4]}
  if(id==='bard'||id==='sorcerer') {
    const offset=id==='sorcerer'?1:0
    return {cantrips:vals[offset],known:vals[offset+1],slots:vals.slice(offset+2)}
  }
  if(id==='ranger') return {known:vals[0],slots:vals.slice(1)}
  if(id==='paladin') return {slots:vals}
  if(['cleric','druid','wizard'].includes(id)) return {cantrips:vals[0],slots:vals.slice(1)}
  return {}
}
const strictFirst = (edition:Edition) => edition==='2014'
function expandPackage(values:string[]) {
  const expanded:Gear[] = []
  for (const value of values) {
    if (fixedPackages[value]) { expanded.push(...expandPackage(fixedPackages[value])); continue }
    const [id,count] = value.split('*')
    expanded.push({id,quantity:Number(count)||1})
  }
  return expanded
}
const clamp = (value:number,min:number,max:number) => Math.max(min,Math.min(max,value))
const choiceFeatures:Record<string,Option[]> = {
  'fighting-style': [
    ...['Archery','Defense','Dueling','Great Weapon Fighting','Protection','Two-Weapon Fighting'].map(name=>opt(slug(name),featureLabel(name))),
    opt('blind-fighting','Слепой бой'),
    opt('interception','Перехват'),
    opt('thrown-weapon-fighting','Бой метательным оружием'),
    opt('unarmed-fighting','Бой без оружия'),
    opt('superior-technique','Высшая техника'),
  ],
  'divine-order':[
    {...opt('protector','Защитник','Воинское оружие и тяжёлые доспехи.'),detail:'Вы получаете владение воинским оружием и обученность тяжёлым доспехам.'},
    {...opt('thaumaturge','Чудотворец','Дополнительный заговор жреца и бонус к проверкам Магии и Религии.'),detail:'Вы знаете один дополнительный заговор из списка жреца. К проверкам Интеллекта (Магия или Религия) добавляйте бонус, равный модификатору Мудрости, минимум +1.'},
  ],
  'primal-order':[
    {...opt('warden','Страж','Воинское оружие и средние доспехи.'),detail:'Вы получаете владение воинским оружием и обученность средним доспехам.'},
    {...opt('magician','Чародей природы','Дополнительный заговор друида и бонус к проверкам Магии и Природы.'),detail:'Вы знаете один дополнительный заговор из списка друида. К проверкам Интеллекта (Магия или Природа) добавляйте бонус, равный модификатору Мудрости, минимум +1.'},
  ],
  'metamagic': ['Careful Spell','Distant Spell','Empowered Spell','Extended Spell','Heightened Spell','Quickened Spell','Seeking Spell','Subtle Spell','Transmuted Spell','Twinned Spell'].map(name=>opt(slug(name),({'Careful Spell':'Осторожное заклинание','Distant Spell':'Далёкое заклинание','Empowered Spell':'Усиленное заклинание','Extended Spell':'Продлённое заклинание','Heightened Spell':'Обострённое заклинание','Quickened Spell':'Ускоренное заклинание','Seeking Spell':'Ищущее заклинание','Subtle Spell':'Неуловимое заклинание','Transmuted Spell':'Преобразованное заклинание','Twinned Spell':'Удвоенное заклинание'} as Record<string,string>)[name])),
  'pact-boon':['Pact of the Blade','Pact of the Chain','Pact of the Tome'].map(name=>opt(slug(name),featureLabel(name))),
  'element':['Кислота','Холод','Огонь','Электричество','Яд'].map(name=>opt(name)),
  'hunter-prey':['Colossus Slayer','Horde Breaker','Giant Killer'].map((name,i)=>opt(slug(name),['Убийца колоссов','Сокрушитель орд','Убийца великанов'][i])),
  'defensive-tactics':['Escape the Horde','Multiattack Defense','Steel Will','Hunter’s Evasion','Uncanny Dodge'].map((name,i)=>opt(slug(name),['Уход от орды','Защита от мультиатаки','Стальная воля','Уклонение охотника','Невероятное уклонение'][i])),
}
const hunterOptions24:Record<string,string> = {
  'colossus-slayer':'Раз за ход при попадании оружием по существу, у которого не все хиты, нанесите дополнительно 1к8 урона. После короткого или продолжительного отдыха этот вариант можно заменить «Сокрушителем орд».',
  'horde-breaker':'Раз в свой ход при атаке оружием можно совершить ещё одну атаку тем же оружием по другому существу в пределах 5 футов от первой цели и дальности оружия, если вы ещё не атаковали его в этот ход. После короткого или продолжительного отдыха этот вариант можно заменить «Убийцей колоссов».',
  'escape-the-horde':'Провоцированные атаки против вас совершаются с помехой. После короткого или продолжительного отдыха этот вариант можно заменить «Защитой от мультиатаки».',
  'multiattack-defense':'Когда существо попадает по вам броском атаки, все его последующие броски атаки по вам в этом ходу совершаются с помехой. После короткого или продолжительного отдыха этот вариант можно заменить «Уходом от орды».',
}
const invocationReq:Record<string,number> = {'agonizing-blast':2,'armor-of-shadows':1,'ascendant-step':5,'eldritch-mind':1,'devils-sight':2,'eldritch-sight':1,'eldritch-spear':2,'fiendish-vigor':2,'gaze-of-two-minds':5,'lifedrinker':9,'mask-of-many-faces':2,'master-of-myriad-forms':5,'misty-visions':2,'one-with-shadows':5,'otherworldly-leap':2,'repelling-blast':2,'thirsting-blade':5,'devouring-blade':12,'visions-of-distant-realms':9,'whispers-of-the-grave':7,'witch-sight':15,'gift-of-the-depths':5,'gift-of-the-protectors':9,'lessons-of-the-first-ones':2}
const invocations14 = ['Agonizing Blast','Armor of Shadows','Ascendant Step','Beast Speech','Beguiling Influence','Bewitching Whispers','Book of Ancient Secrets','Chains of Carceri','Devil’s Sight','Dreadful Word','Eldritch Sight','Eldritch Spear','Eyes of the Rune Keeper','Fiendish Vigor','Gaze of Two Minds','Lifedrinker','Mask of Many Faces','Master of Myriad Forms','Minions of Chaos','Mire the Mind','Misty Visions','One with Shadows','Otherworldly Leap','Repelling Blast','Sculptor of Flesh','Sign of Ill Omen','Thief of Five Fates','Thirsting Blade','Visions of Distant Realms','Voice of the Chain Master','Whispers of the Grave','Witch Sight']
const invocations24 = ['Agonizing Blast','Armor of Shadows','Ascendant Step','Devil’s Sight','Devouring Blade','Eldritch Mind','Eldritch Smite','Eldritch Spear','Fiendish Vigor','Gaze of Two Minds','Gift of the Depths','Gift of the Protectors','Investment of the Chain Master','Lessons of the First Ones','Lifedrinker','Mask of Many Faces','Master of Myriad Forms','Misty Visions','One with Shadows','Otherworldly Leap','Pact of the Blade','Pact of the Chain','Pact of the Tome','Repelling Blast','Thirsting Blade','Visions of Distant Realms','Whispers of the Grave','Witch Sight']
const oldInvocationMin:Record<string,number> = {'ascendant-step':9,'bewitching-whispers':7,'chains-of-carceri':15,'dreadful-word':7,lifedrinker:12,'master-of-myriad-forms':15,'minions-of-chaos':9,'mire-the-mind':5,'one-with-shadows':5,'otherworldly-leap':9,'sculptor-of-flesh':7,'sign-of-ill-omen':5,'thirsting-blade':5,'visions-of-distant-realms':15,'whispers-of-the-grave':9,'witch-sight':15}
const trimSlots = (slots:number[] = []) => slots.slice(0,slots.reduce((last,slot,index)=>slot>0?index+1:last,0))

export function derive(draft:Draft) {
  const catalog = catalogFor(draft.edition,draft.options.content)
  const old = strictFirst(draft.edition)
  const target = clamp(draft.target,1,20)
  const species = lookup(catalog.species,draft.species) as typeof catalog.species[number] | undefined
  const background = lookup(catalog.backgrounds,draft.background) as typeof catalog.backgrounds[number] | undefined
  const issues:Issue[] = []
  const choices:Record<number,Choice[]> = {}
  const gained:Record<number,Feature[]> = {}
  const choicesFor = (step:number, stored:Record<string,string[]>) => (id:string,name:string,count:number,options:Option[],fallback?:string[],optional=false) => {
    if(count===0 || options.length===0) return []
    const valid = uniq((stored[id]??fallback??[]).filter(value=>options.some(option=>option.id===value))).slice(0,count)
    const entry = {id,name,count,options,value:valid,optional}
    ;(choices[step]??=[]).push(entry)
    if(!optional && valid.length!==count) issues.push({step,message:name+' — осталось выбрать '+(count-valid.length)})
    return valid
  }
  const origin = choicesFor(0,draft.origin)
  const values = draft.base.length===6 ? statsMap(draft.base) : statsMap(STANDARD)
  const baseValues = {...values}
  if (!species) issues.push({step:0,message:old?'Выберите народ':'Выберите вид'})
  if (!background) issues.push({step:0,message:'Выберите предысторию'})
  if (!catalog.classes.some(cls=>cls.id===draft.levels[0]?.classId)) issues.push({step:0,message:'Выберите начальный класс'})
  if (draft.base.length!==6 || (draft.method==='points' ? pointCost(draft.base)>27 : !samePool(draft.base,draft.method==='roll'?draft.rolls:STANDARD))) issues.push({step:-1,message:'Распределите шесть характеристик'})
  const boosts = choicesFor(-1,draft.origin)
  if (species?.bonuses) for(const stat of abilities) values[stat]+=species.bonuses[stat]??0
  const ancestryBoost=species?.reference?.abilityBoost
  if(ancestryBoost)for(const id of boosts('ancestry-scores','Прибавки вида',ancestryBoost.count,abilityOptions.filter(option=>!ancestryBoost.exclude?.includes(option.id as Ability))) as Ability[])values[id]+=ancestryBoost.amount
  const ancestryPattern=species?.reference?.abilityPatterns
  if(old&&ancestryPattern?.length){
    const selected=boosts('ancestry-pattern','Распределение прибавок вида',1,ancestryPattern.map(pattern=>opt(pattern.join(','),pattern.map(n=>'+'+n).join(' и '))),[ancestryPattern[0].join(',')])[0]
    const pattern=selected?.split(',').map(Number)??[]
    const top=pattern.indexOf(2)>=0?boosts('ancestry-fixed-two','Прибавка вида +2',1,abilityOptions)[0] as Ability|undefined:undefined
    if(top)values[top]+=2
    for(const id of boosts('ancestry-fixed-one','Прибавки вида +1',pattern.filter(n=>n===1).length,abilityOptions.filter(entry=>entry.id!==top)) as Ability[])values[id]++
  }
  if(species?.id==='half-elf'&&!ancestryBoost) for(const id of boosts('half-elf-boost','Прибавки полуэльфа',2,abilityOptions.filter(option=>option.id!=='cha')) as Ability[]) values[id]++
  if(background?.scores.length) {
    const method = boosts('boost-method','Бонусы предыстории',1,[opt('2-1','+2 и +1'),opt('1-1-1','+1, +1 и +1')],['2-1'])[0]
    if(method==='1-1-1') for(const id of background.scores) values[id]++
    if(method==='2-1') {
      const first = boosts('boost-2','Характеристика +2',1,abilityOptions.filter(option=>background.scores.includes(option.id as Ability)))[0] as Ability|undefined
      const second = boosts('boost-1','Характеристика +1',1,abilityOptions.filter(option=>option.id!==first&&background.scores.includes(option.id as Ability)))[0] as Ability|undefined
      if(first) values[first]+=2
      if(second) values[second]++
    }
  }
  for(const id of abilities) values[id]=Math.min(values[id],20)
  const originValues = {...values}
  const languages=new Set(['Общий',...(species?.languages??[])])
  for(const language of background?.languages??[])languages.add(language)
  const skillSet=new Set<Skill>(background?.skills)
  if(background?.skillChoices)for(const id of origin('background-skill','Навыки предыстории',background.skillChoices.count,formatSkills(background.skillChoices.options.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(id)
  const expert=new Set<Skill>()
  const tools=new Set<string>()
  const profs = new Set<string>()
  const saves = new Set<Ability>()
  const features:Feature[]=[]
  const magic = new Map<string,{name:string;ability:Ability; spells:Map<string,string>}>()
  const featIds = new Set<string>()
  const featDetails=new Map(catalog.referenceFeats.map(entry=>[entry.id,entry]))
  const custom = draft.customRules
  const styles = new Set<string>()
  const masteries = new Map<string,string[]>()
  let knownForms:string[]=[]
  const classLevels:Record<string,number>={}
  const subclasses:Record<string,string>={}
  const selectedSubclasses:Record<string,ReferenceSubclass>={}
  let darkMagic:string[]=[]
  let darkMagicStarted=false
  const srdSubclass=(id:string)=>selectedSubclasses[id]?.id==='default'
  const hitDice:Record<number,number>={}
  const acquired = new Map<string,{cantrips:string[]; known:string[]; prepared:string[]; book:string[]; invocations:string[]; arcanum:string[]; secrets:string[]; freeSpells:string[]}>()
  let tomeCantrips:string[]=[]
  let tomeRituals:string[]=[]
  let arcaneShots:string[]=[]
  const invocationSpells = new Map<string, Set<string>>()
  const invocationFeats = new Set<string>()
  const bonusFeatures= new Map<string,string>()
  const plannedProficiency = 2+Math.floor((target-1)/4)
  const items:Gear[]=[]
  const landTypes = old ? druidLand14 : druidLand24
  let gold=0, speed=species?.speed??30
  const hpDice:number[]=[]
  let size=species?.size??'—'
  let progressions:Record<string,Progress>={}
  const addSpells = (key:string,name:string,ability:Ability,ids:string[],status:string) => {
    if(!ids.length) return
    const book = magic.get(key) ?? {name,ability,spells:new Map<string,string>()}
    for(const id of ids) {
      if(!catalog.spells.some(spell=>spell.id===id)) continue
      const previous = book.spells.get(id)
      book.spells.set(id,previous&&previous!==status?uniq([...previous.split(' / '),status]).join(' / '):status)
    }
    magic.set(key,book)
  }
  const hasMartialWeaponProf = () =>
    profs.has('martial') ||
    profs.has('rogue') ||
    bonusFeatures.get('pact-boon') === 'pact-of-the-blade' ||
    [...profs].some(id => catalog.items.find(item => item.id === id)?.category?.startsWith('martial'))
  const fightingStylePool = (clsId?:string):Option[] => {
    const published = catalog.referenceFeats.filter(entry => entry.category === 'Fighting Style')
    const baseIds = ['archery','defense','dueling','great-weapon-fighting','protection','two-weapon-fighting']
    const tceIds = draft.options.content !== 'srd' ? ['blind-fighting','interception','thrown-weapon-fighting','unarmed-fighting','superior-technique'] : []
    const permitted = !old
      ? ['archery','defense','great-weapon-fighting','two-weapon-fighting']
      : clsId === 'ranger'
        ? ['archery','defense','dueling','two-weapon-fighting', ...(draft.options.content !== 'srd' ? ['blind-fighting','thrown-weapon-fighting'] : [])]
        : clsId === 'bard'
          ? ['dueling','two-weapon-fighting']
        : clsId === 'paladin'
          ? ['defense','dueling','great-weapon-fighting','protection', ...(draft.options.content !== 'srd' ? ['blind-fighting','interception'] : [])]
          : [...baseIds, ...tceIds]
    const options:Option[] = (!old && published.length
      ? published.map(entry => ({id:entry.id, name:entry.ru, url:entry.url, description:displaySource(entry)}))
      : choiceFeatures['fighting-style'].filter(option => permitted.includes(option.id))
    ).filter(option => !styles.has(option.id))
    if (clsId === 'paladin' && (!old || draft.options.content !== 'srd') && !styles.has('blessed-warrior')) options.push(opt('blessed-warrior','Благословенный воин'))
    if (clsId === 'ranger' && (!old || draft.options.content !== 'srd') && !styles.has('druidic-warrior')) options.push(opt('druidic-warrior','Друидический воин'))
    return options
  }
  const addFightingStyle = (
    style:string,
    source:string,
    step:number,
    select:ReturnType<typeof choicesFor>,
    pool:Option[],
    record:(name:string,detail?:string,url?:string)=>void,
  ) => {
    styles.add(style)
    const pick = lookup(pool, style)!
    record(pick.name, styleEffect[style], pick.url)
    if (style === 'blessed-warrior') addSpells(source, pick.name, 'cha', select('style-cantrips', 'Заговоры благословенного воина', 2, spellOpts(acquiredSpells(0, 'cleric'))), 'Заговор')
    if (style === 'druidic-warrior') addSpells(source, pick.name, 'wis', select('style-cantrips', 'Заговоры друидического воина', 2, spellOpts(acquiredSpells(0, 'druid'))), 'Заговор')
    if (style === 'superior-technique') {
      const maneuverOptions = maneuvers
        .filter(entry => !features.some(feature => feature.name === entry.name) && (!old || !['ambush','commanding-presence','bait-and-switch','tactical-assessment'].includes(entry.id)))
        .map(entry => ({...entry, detail:((old ? maneuvers14 : maneuversRu) as Record<string,string>)[entry.id]}))
      for (const maneuverId of select('style-maneuver', 'Боевой приём высшей техники', 1, maneuverOptions)) {
        const maneuver = maneuverOptions.find(entry => entry.id === maneuverId)!
        record(maneuver.name, maneuver.detail ?? maneuver.description, pick.url)
      }
    }
  }
  const featPicks=(step:number,originOnly=false,boonsOnly=false):Option[] => {
    const variants = (old?['bard','cleric','druid','sorcerer','warlock','wizard']:['cleric','druid','wizard']).map(id=>{
      const name=catalog.classes.find(cls=>cls.id===id)?.name??id
      return {id:'initiate-'+id,name:'Посвящённый в магию · '+name,description:'Два заговора и заклинание 1-го уровня.',url:featDetails.get('magic-initiate')?.url}
    })
    const eligible=(entry:ReferenceFeat)=>{
      const requiredLevel=entry.minimumLevel??Number(entry.prerequisite?.match(/(\d+)\s*уров/)?.[1]??1)
      if(requiredLevel>step||entry.id==='ability-score-improvement'||entry.category==='Fighting Style')return false
      if(originOnly&&entry.category!=='Origin'&&!old)return false
      if(boonsOnly&&entry.category!=='Epic Boon')return false
      if(entry.category==='Epic Boon'&&step<19)return false
      if(!old&&entry.category&&!['Origin','General','Epic Boon'].includes(entry.category))return false
      const initialFirstLevel=initialClass?progress(catalog,draft.edition,initialClass.id,1):undefined
      const knownMagic=magic.size>0||Object.entries(progressions).some(([,p])=>!!p.pactSlots||trimSlots(p.slots).length>0)||!!initialFirstLevel?.pactSlots||trimSlots(initialFirstLevel?.slots).length>0
      if(entry.id==='rune-shaper')return knownMagic||background?.id==='rune-carver'
      if(entry.id==='strike-of-the-giants')return hasMartialWeaponProf()||background?.id==='giant-foundling'
      if(entry.id==='fighting-initiate'&&!hasMartialWeaponProf())return false
      if(['soul-of-the-storm-giant','guile-of-the-cloud-giant','fury-of-the-frost-giant','embar-of-the-fire-giant','vigor-of-the-hill-giant','keenness-of-the-stone-giant'].includes(entry.id)&&!featIds.has('strike-of-the-giants'))return false
      if(entry.id==='strixhaven-mascot'&&!featIds.has('strixhaven-initiate'))return false
      if(['adept-of-the-white-robes','adept-of-the-red-robes','adept-of-the-black-robes'].includes(entry.id)&&!featIds.has('initiate-of-high-sorcery'))return false
      if(['agent-of-order','baleful-scion','cohort-of-chaos','outlands-envoy','righteous-heritor'].includes(entry.id)&&!featIds.has('scion-of-the-outer-planes'))return false
      if(entry.id==='squire-of-solamnia'&&!(classLevels.fighter||classLevels.paladin||background?.id==='knight-of-solamnia'))return false
      if(entry.id==='initiate-of-high-sorcery'&&!(classLevels.sorcerer||classLevels.wizard||background?.id==='mage-of-high-sorcery'))return false
      if(['knight-of-the-crown','knight-of-the-sword','knight-of-the-rose'].includes(entry.id)&&!(featIds.has('squire-of-solamnia')||background?.id==='knight-of-solamnia'))return false
      if((entry.requirementTags?.includes('requires.spellcasting')||/накладывать хотя бы одно заклинание|сотворение заклинаний или магия договора|использование заклинаний/i.test(entry.prerequisite??''))&&!knownMagic)return false
      const ancestry=ancestryFeats[entry.id]
      if(ancestry&&!ancestry.some(id=>id==='small'?size==='Маленький':species?.id===id||species?.id.startsWith(id+'-')))return false
      if(entry.id==='ritual-caster'&&old)return values.int>=13||values.wis>=13
      const abilityNames:Record<string,Ability>={сил:'str',ловкост:'dex',телосложен:'con',интеллект:'int',мудрост:'wis',харизм:'cha'}
      const minimums=[...(entry.prerequisite??'').toLowerCase().matchAll(/(сил|ловкост|телосложен|интеллект|мудрост|харизм)[а-яё]*\s*(?:со значением\s*)?(13|14|15)/g)]
      if(minimums.length){
        const tests=minimums.map(match=>values[abilityNames[match[1]]]>=Number(match[2]))
        if((entry.prerequisite?.includes(' или ')?!tests.some(Boolean):!tests.every(Boolean)))return false
      }
      if(/владение лёгкими доспехами|подготовка к ношению лёгких/i.test(entry.prerequisite??'')&&!profs.has('light'))return false
      if(/владение средними доспехами|подготовка к ношению средних/i.test(entry.prerequisite??'')&&!profs.has('medium'))return false
      if(/владение тяжёлыми доспехами|подготовка к ношению тяжёлых/i.test(entry.prerequisite??'')&&!profs.has('heavy'))return false
      return true
    }
    const standard = catalog.referenceFeats.length?catalog.referenceFeats.filter(eligible).flatMap(entry=>entry.id==='magic-initiate'?variants:[{
      id:entry.id,name:entry.ru,description:[entry.prerequisite,displaySource(entry)].filter(Boolean).join(' · '),url:entry.url,source:entry.source,detailRef:{section:'feats' as const,id:entry.id},
    }]):[
      ...(!old&&!boonsOnly?[opt('alert',featNames.alert),opt('skilled',featNames.skilled),opt('savage-attacker',featNames['savage-attacker']),...variants]:[]),
      ...(!originOnly&&!boonsOnly&&(old?values.str>=13:values.str>=13||values.dex>=13)?[opt('grappler','Борец')]:[]),
      ...(!old&&!originOnly&&step>=19?(catalog.feats['Epic Boon']??[]).filter(entry=>entry.id!=='boon-of-spell-recall'||Object.entries(progressions).some(([id,entry])=>id!=='warlock'&&trimSlots(entry.slots).length)).map(entry=>opt(entry.id,featureLabel(entry.name))):[]),
    ]
    return standard.filter(entry=>entry.id==='skilled'||!featIds.has(entry.id))
  }
  const addFeat = (id:string, source:string, step:number, select:ReturnType<typeof choicesFor>) => {
    if(!id)return
    featIds.add(id)
    const ref=featDetails.get(id)??(id.startsWith('initiate-')?featDetails.get('magic-initiate'):undefined)
    const raw = Object.values(catalog.feats).flat().find(entry=>entry.id===id)
    const initiateClass = id.startsWith('initiate-') ? catalog.classes.find(cls=>cls.id===id.slice(9))?.name : undefined
    const title = featNames[id]??(initiateClass?'Посвящённый в магию · '+initiateClass:undefined)??ref?.ru??featureLabel(raw?.name??id)
    const description = ref?.prerequisite
    features.push({name:title,source,level:step||undefined,detail:description,url:ref?.url,detailRef:{section:'feats',id:ref?.id??id}})
    if(id==='skilled') {
      const available = [...formatSkills(skillIds.filter(skill=>!skillSet.has(skill))),...[...artisanTools.map(tool=>'Инструменты '+tool.toLowerCase()),...instruments,...games,'Воровские инструменты','Набор для грима','Набор травника','Инструменты навигатора','Набор для фальсификации','Набор отравителя','Инструменты ремонтника'].filter(name=>!tools.has(name)).map(name=>opt('tool:'+name,name))]
      for(const entry of select(source+'-skilled','Владения черты «Умелый»',3,available)) {
        if(entry.startsWith('tool:'))tools.add(entry.slice(5)); else skillSet.add(entry as Skill)
      }
    }
    if(id==='musician')for(const name of select(source+'-music','Инструменты музыканта',3,only(instruments.filter(tool=>!tools.has(tool)))))tools.add(name)
    if(id==='crafter')for(const name of select(source+'-crafter','Ремесленные инструменты черты',3,only(artisanTools.map(tool=>'Инструменты '+tool.toLowerCase()).filter(tool=>!tools.has(tool)))))tools.add(name)
    if(id==='chef')tools.add('Инструменты повара')
    if(id==='poisoner')tools.add('Набор отравителя')
    if(id==='fighting-initiate'){
      const pool=fightingStylePool()
      const style=select(source+'-fighting-initiate','Боевой стиль черты',1,pool)[0]
      if(style)addFightingStyle(style,source,step,select,pool,(name,detail,url)=>{
        features.push({name,source:title,level:step||undefined,detail,url})
      })
    }
    if(id==='martial-adept'){
      const options=maneuvers.filter(entry=>!features.some(feature=>feature.name===entry.name)&&(!old||!['ambush','commanding-presence','bait-and-switch','tactical-assessment'].includes(entry.id)))
        .map(entry=>({...entry,detail:((old?maneuvers14:maneuversRu) as Record<string,string>)[entry.id]}))
      for(const maneuverId of select(source+'-martial-adept','Боевые приёмы черты',Math.min(2,options.length),options)){
        const maneuver=options.find(entry=>entry.id===maneuverId)!
        features.push({name:maneuver.name,source:title,level:step||undefined,detail:maneuver.detail??maneuver.description})
      }
    }
    if(id==='metamagic-adept'){
      const previous=features.filter(feature=>feature.source==='Метамагия'||feature.source===title).map(feature=>feature.name)
      const options=choiceFeatures.metamagic.filter(option=>!previous.includes(option.name)&&(!old||!['seeking-spell','transmuted-spell'].includes(option.id)))
        .map(option=>({...option,detail:((old?metamagic14:metamagicRu) as Record<string,string>)[option.id]}))
      for(const metaId of select(source+'-metamagic-adept','Варианты метамагии черты',Math.min(2,options.length),options)){
        const option=lookup(options,metaId)!
        features.push({name:option.name,source:title,level:step||undefined,detail:option.detail})
      }
    }
    if(id==='eldritch-adept'){
      const warlockLevel=classLevels.warlock??0
      const options=invocations14.filter(name=>{
        const invId=slug(name)
        const min=oldInvocationMin[invId]??0
        if(min>warlockLevel)return false
        if(!warlockLevel&&['agonizing-blast','book-of-ancient-secrets','eldritch-spear','repelling-blast','voice-of-the-chain-master'].includes(invId))return false
        return !features.some(feature=>feature.name===featureLabel(name))
      }).map(name=>{
        const invId=slug(name)
        return {...opt(invId,featureLabel(name)),detail:(invocation14 as Record<string,string>)[invId]}
      })
      const invId=select(source+'-eldritch-adept','Таинственное воззвание черты',1,options)[0]
      if(invId){
        const option=lookup(options,invId)!
        features.push({name:option.name,source:title,level:step||undefined,detail:option.detail})
        const granted=invocationGrants[invId]
        if(granted){
          const invAbility=(catalog.classes.find(cls=>cls.id==='warlock')?.spellAbility??'cha')
          addSpells(source,title,invAbility,[granted.id],granted.status)
        }
      }
    }
    if(id==='artificer-initiate'){
      const artificerSpells=catalog.spells.filter(spell=>spell.classes.includes('artificer'))
      const cantrips=select(source+'-artificer-cantrip','Заговор изобретателя',1,spellOpts(artificerSpells.filter(spell=>spell.level===0)))
      const first=select(source+'-artificer-spell','Заклинание изобретателя 1-го уровня',1,spellOpts(artificerSpells.filter(spell=>spell.level===1)))
      for(const tool of select(source+'-artificer-tool','Ремесленные инструменты черты',1,artisanTools.map(name=>opt(name,'Инструменты '+name.toLowerCase())).filter(entry=>!tools.has(entry.name))))tools.add('Инструменты '+tool.toLowerCase())
      addSpells(source,title,'int',cantrips,'Заговор')
      addSpells(source,title,'int',first,'1/долгий отдых')
    }
    if(id==='elemental-adept'){
      const chosen=select(source+'-element','Стихия черты',1,choiceFeatures.element)[0]
      if(chosen)features.push({name:'Стихия: '+chosen,source:title,level:step||undefined})
    }
    if(id==='spell-sniper'&&old){
      const casterClasses=['bard','cleric','druid','sorcerer','warlock','wizard']
      const attackCantrips=catalog.spells.filter(spell=>spell.level===0&&casterClasses.some(c=>spell.classes.includes(c))&&(spell.attackRoll||/spell attack|attack roll/i.test(spell.text??'')))
      const chosen=select(source+'-spell-sniper','Атакующий заговор черты',1,spellOpts(attackCantrips))
      const firstBook=[...magic.values()][0]
      const sniperAbility=firstBook?.ability??'int'
      if(chosen.length)addSpells(source,title,sniperAbility,chosen,'Заговор')
    }
    if(id==='fey-teleportation'){
      languages.add('Сильван')
      addSpells(source,title,'cha',['misty-step'],'1/короткий или долгий отдых')
    }
    if(id==='drow-high-magic'){
      addSpells(source,title,'cha',['detect-magic'],'По желанию')
      addSpells(source,title,'cha',['levitate','dispel-magic'],'1/долгий отдых')
    }
    if(id==='wood-elf-magic'){
      const druidCantrips=select(source+'-wood-elf-cantrip','Заговор друида',1,spellOpts(catalog.spells.filter(spell=>spell.level===0&&spell.classes.includes('druid'))))
      addSpells(source,title,'wis',druidCantrips,'Заговор')
      addSpells(source,title,'wis',['longstrider','pass-without-trace'],'1/долгий отдых')
    }
    if(id==='svirfneblin-magic'){
      addSpells(source,title,'int',['nondetection'],'По желанию')
      addSpells(source,title,'int',['blindness-deafness','blur','disguise-self'],'1/долгий отдых')
    }
    if(id==='linguist')for(const lang of select(source+'-linguist','Языки черты «Языковед»',3,only((old?languages14:languages24).filter(lang=>!languages.has(lang)))))languages.add(lang)
    if(id==='weapon-master'&&old){
      const weaponPool=catalog.items.filter(item=>item.kind==='weapon'&&item.id!=='unarmed'&&!weaponProficient(profs,item.id,item.category,item.properties)).map(item=>opt(item.id,itemLabel(item),item.damage,'items'))
      for(const w of select(source+'-weapon-master','Владение оружием черты',Math.min(4,weaponPool.length),weaponPool))profs.add(w)
    }
    if(id==='prodigy'){
      for(const skill of select(source+'-prodigy-skill','Навык черты «Вундеркинд»',1,formatSkills(skillIds.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(skill)
      const toolPool=[...artisanTools.map(tool=>'Инструменты '+tool.toLowerCase()),...instruments,...games,'Воровские инструменты','Набор для грима','Набор травника','Инструменты навигатора','Набор для фальсификации','Набор отравителя','Инструменты ремонтника'].filter(name=>!tools.has(name))
      for(const tool of select(source+'-prodigy-tool','Инструмент черты «Вундеркинд»',1,only(toolPool)))tools.add(tool)
      for(const lang of select(source+'-prodigy-lang','Язык черты «Вундеркинд»',1,only(languages14.filter(lang=>!languages.has(lang)))))languages.add(lang)
      for(const skill of select(source+'-prodigy-expert','Компетентность черты «Вундеркинд»',1,formatSkills([...skillSet].filter(skill=>!expert.has(skill)))) as Skill[])expert.add(skill)
    }
    if(id.startsWith('initiate-')){
      const spellClass=id.replace('initiate-','')
      const ability=old?catalog.classes.find(cls=>cls.id===spellClass)?.spellAbility:select(source+'-initiate-ability','Характеристика магии черты',1,abilityOptions.filter(x=>['int','wis','cha'].includes(x.id)))[0] as Ability|undefined
      const spells=catalog.spells.filter(spell=>spell.classes.includes(spellClass))
      const cantrips=select(source+'-initiate-cantrips','Заговоры черты',2,spellOpts(spells.filter(spell=>spell.level===0)))
      const first=select(source+'-initiate-spell','Заклинание черты 1-го уровня',1,spellOpts(spells.filter(spell=>spell.level===1)))
      if(ability) {addSpells(source,title,ability,cantrips,'Заговор'); addSpells(source,title,ability,first,'1/долгий отдых')}
    }
    const boost = id==='resilient'?abilities:ref?.abilityOptions?.length?ref.abilityOptions:
      !old&&id==='grappler'||id==='boon-of-irresistible-offense'?['str','dex']:id==='boon-of-spell-recall'?['int','wis','cha']:id.startsWith('boon-')?abilities:[]
    const ceiling = id.startsWith('boon-')||ref?.category==='Epic Boon'?30:20
    const ability=select(source+'-feat-increase','Прибавка характеристики от черты',boost.length?1:0,
      abilityOptions.filter(entry=>boost.includes(entry.id as Ability)&&values[entry.id as Ability]<ceiling))[0] as Ability|undefined
    if(ability){
      values[ability]++
      if(id==='resilient')saves.add(ability)
      if(id==='fey-touched'||id==='shadow-touched'){
        const eligible=id==='fey-touched'?['divination','enchantment']:['illusion','necromancy']
        const selected=select(source+'-touched-spell','Заклинание черты 1-го уровня',1,spellOpts(catalog.spells.filter(spell=>spell.level===1&&eligible.includes(spell.school?.toLowerCase()??''))))
        addSpells(source,title,ability,[id==='fey-touched'?'misty-step':'invisibility',...selected],'1/долгий отдых')
      }
      if(id==='telekinetic')addSpells(source,title,ability,['mage-hand'],'Заговор')
      if(id==='telepathic')addSpells(source,title,ability,['detect-thoughts'],'1/долгий отдых')
    }
    if(id==='ritual-caster'){
      const variants=old?['bard','cleric','druid','sorcerer','warlock','wizard']:[]
      const pick=old?select(source+'-ritual-class','Список заклинаний ритуалиста',1,variants.map(id=>opt(id,catalog.classes.find(cls=>cls.id===id)?.name??id)))[0]:undefined
      const ritualAbility=old?catalog.classes.find(cls=>cls.id===pick)?.spellAbility:ability
      if(ritualAbility){
        const ritual=catalog.spells.filter(spell=>spell.level===1&&(spell.ritual||/ritual/i.test(spell.text?.slice(0,180)??''))&&(!old||spell.classes.includes(pick??'')))
        addSpells(source,title,ritualAbility,select(source+'-rituals','Ритуалы 1-го уровня',old?2:plannedProficiency,spellOpts(ritual)),'Ритуал')
      }
    }
    if(id==='weapon-master'&&!old){
      const options=catalog.items.filter(item=>item.kind==='weapon'&&item.id!=='unarmed'&&weaponProficient(profs,item.id,item.category,item.properties)).map(item=>opt(item.id,itemLabel(item),masteryLabel(item.mastery),'items'))
      const chosen=select(source+'-feat-mastery','Оружие для мастерства',1,options)
      if(chosen.length)masteries.set(source,chosen)
    }
    if(id==='skill-expert'){
      for(const skill of select(source+'-feat-skill','Навык черты',1,formatSkills(skillIds.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(skill)
      for(const skill of select(source+'-feat-expert','Компетентность черты',1,formatSkills([...skillSet].filter(skill=>!expert.has(skill)))) as Skill[])expert.add(skill)
    }
    if(!old&&['observant','keen-mind'].includes(id)){
      const pool: Skill[] = id==='observant'?['perception','insight','investigation']:['history','nature','investigation','religion','arcana']
      for(const skill of select(source+'-feat-skill','Навык черты',1,formatSkills(pool.filter(skill=>!expert.has(skill)))) as Skill[]){
        if(skillSet.has(skill))expert.add(skill)
        else skillSet.add(skill)
      }
    }
    if(!old&&id==='boon-of-skill'){
      for(const skill of skillIds)skillSet.add(skill)
      for(const skill of select(source+'-feat-expert','Компетентность черты',1,formatSkills(skillIds.filter(skill=>!expert.has(skill)))) as Skill[])expert.add(skill)
    }
    if(id==='lightly-armored'){profs.add('light');if(!old)profs.add('shield')}
    if(id==='moderately-armored'){profs.add('medium');if(old)profs.add('shield')}
    if(id==='heavily-armored')profs.add('heavy')
  }
  const addLevelFeature = (level:number,name:string,source:string,detail?:string,url?:string,detailRef?:Option['detailRef']) => {
    const entry={name:featureLabel(name),source,detail,level,url,detailRef}
    features.push(entry)
    ;(gained[level]??=[]).push(entry)
  }
  const rawGearOptions = (ids:string[]) => ids.map(id=>({
    ...opt(id,packageLabel(id,catalog)),detailRef:catalog.items.some(item=>item.id===id.split('*')[0])?{section:'items' as const,id:id.split('*')[0]}:undefined,
  }))
  const choosePack = (pack:Package, prefix:string, select:ReturnType<typeof choicesFor>, martial:boolean) => {
    gold+=pack.gold
    // Ключи выборов привязаны к номеру группы набора, а не к позиции в selected:
    // иначе выбор инструмента/оружия теряется, когда меняются другие выборы набора.
    const selected:{id:string;key:string}[] = pack.items.map((id,index)=>({id,key:prefix+'-pack-'+index}))
    for(const [i,group] of (pack.selects??[]).entries()) {
      const filtered=martial?group:group.filter(id=>id!=='warhammer'&&id!=='chain-mail')
      if(filtered.length===1){ selected.push({id:filtered[0],key:prefix+'-single-'+i}); continue }
      for(const id of select(prefix+'-kit-'+i,'Снаряжение · выбор '+(i+1),1,rawGearOptions(filtered)))
        selected.push({id,key:prefix+'-kitpick-'+i})
    }
    const packSource = prefix.startsWith('class') ? ' · снаряжение класса' : prefix==='background' ? ' · предыстория' : ''
    selected.forEach(({id,key})=>{
      if(id==='pugilist-game') {
        const game=choices[1]?.find(choice=>choice.id==='pugilist-game')?.value[0]
        if(game)items.push({id:'game:'+game,name:game,quantity:1})
      } else if(id==='monk-tool') {
        const tool=choices[1]?.find(choice=>choice.id==='monk-tools')?.value[0]
        if(tool)items.push({id:'tool:'+tool,name:artisanTools.includes(tool)?'Инструменты '+tool.toLowerCase():tool,quantity:1})
      } else if(id==='instrument'||id==='artisan'||id==='game') {
        const options = id==='instrument'?instruments:id==='artisan'?artisanTools:games
        const toolField=id===background?.tool?'background-tool':'background-tool-'+id
        const toolChoice=prefix==='background'?choices[1]?.find(choice=>choice.id===toolField):undefined
        const picked=toolChoice ? toolChoice.value[0] : select(key+'-tool',packageLabel(id,catalog)+packSource,1,only(options))[0]
        if(picked)items.push({id:id+':'+picked,name:id==='artisan'?'Инструменты '+picked.toLowerCase():picked,quantity:1})
      } else if(weaponGroups.includes(id)) {
        const pool=catalog.items.filter(item=>item.kind==='weapon' && (
          id.startsWith('simple') ? item.category?.startsWith('simple') && (id==='simple-weapon'||!item.category.includes('ranged')) :
          item.category?.startsWith('martial') && (id!=='martial-melee'||!item.category.includes('ranged'))
        ))
    const group = pool.map(item=>opt(item.id,itemLabel(item),item.damage,'items'))
        const picked=[...select(key+'-weapon','Выберите оружие',1,group)]
        if(id.endsWith('pair'))picked.push(...select(key+'-weapon-second','Выберите второе оружие',1,group))
        if(id==='martial-shield')picked.push('shield')
        items.push(...expandPackage(picked))
      } else items.push(...expandPackage([id]))
    })
  }
  const initialClass=catalog.classes.find(cls=>cls.id===draft.levels[0]?.classId)
  if(initialClass){
    for(const id of initialClass.saves)saves.add(id)
    for(const id of initialClass.profs)if(id!=='instrument')profs.add(id)
  }
  if(species) {
    const lineage = species.lineages ? origin('lineage','Наследие',1,species.lineages)[0] : undefined
    if (lineage) bonusFeatures.set('lineage',lookup(species.lineages!,lineage)?.name??'')
    if(!old && size==='Маленький или средний') size=origin('size','Размер',1,only(['Маленький','Средний']))[0]??size
    if (species.id==='elf') {
      if(old) { skillSet.add('perception'); for(const id of ['longsword','shortsword','shortbow','longbow'])profs.add(id) }
      else {
        for(const id of origin('keen-senses','Обострённые чувства',1,formatSkills(['insight','perception','survival'])) as Skill[])skillSet.add(id)
        if(lineage==='wood')speed=35
      }
      if(old||lineage) {
        const ability=old?'int':origin('lineage-ability','Характеристика врождённой магии',1,abilityOptions.filter(option=>['int','wis','cha'].includes(option.id)))[0] as Ability|undefined
        const entries:Record<string,string[]>={drow:['dancing-lights','faerie-fire','darkness'],high:['prestidigitation','detect-magic','misty-step'],wood:['druidcraft','longstrider','pass-without-trace']}
        const spells=old?origin('elf-cantrip','Заговор высшего эльфа',1,spellOpts(catalog.spells.filter(spell=>spell.level===0&&spell.classes.includes('wizard')))):entries[lineage??'']?.slice(0,target>=5?3:target>=3?2:1)??[]
        if(!old&&lineage==='high') spells[0]=origin('elf-cantrip','Заговор высшего эльфа',1,spellOpts(catalog.spells.filter(spell=>spell.level===0&&spell.classes.includes('wizard'))),['prestidigitation'])[0]
        if(ability)addSpells('species',species.name,ability,spells.filter(Boolean),'Врождённое')
      }
    }
    if(species.id==='half-orc')skillSet.add('intimidation')
    if((species.id==='dwarf'||species.id==='dwarf-mountain')&&old) {
      for(const id of ['battleaxe','handaxe','light-hammer','warhammer'])profs.add(id)
      for(const tool of origin('dwarf-tool','Ремесло дварфа',1,only(['Инструменты кузнеца','Инструменты пивовара','Инструменты каменщика']))) tools.add(tool)
    }
    if(species.id==='human'&&!old) {
      for(const id of origin('human-skill','Навык человека',1,formatSkills(skillIds.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(id)
      const feat=origin('human-feat','Черта происхождения человека',1,featPicks(1,true).filter(option=>option.id==='skilled'||option.id!==background?.feat))[0]
      if(feat)addFeat(feat,'Человек',0,origin)
    }
    const profile=species.reference
    if(profile&&(!catalogs[draft.edition].species.some(entry=>entry.id===species.id)||species.id==='aasimar')){
      for(const id of profile.profs??[])profs.add(id)
      for(const id of profile.skills??[])skillSet.add(id)
      if(profile.skillCount)for(const id of origin('species-skill','Навыки происхождения',profile.skillCount,formatSkills(skillIds.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(id)
      for(const innate of profile.innateSpells??[])if(innate.level<=target)addSpells('species',species.name,innate.ability,[spellIdFor(innate.id)],'Врождённое')
      if(profile.featChoice){
        const choices=featPicks(1,true)
        if(choices.length)for(const id of origin('species-feat','Черта происхождения',1,choices))addFeat(id,species.name,0,origin)
      }
      if(!old&&species.id==='aasimar'&&target>=3){
        const profiles=['Небесные крылья','Сияющая душа','Саван смерти']
        for(const form of origin('aasimar-revelation','Небесное откровение',1,only(profiles)))features.push({name:form,source:species.name,url:species.url})
      }
    }
    if(species.id==='half-elf') for(const id of origin('half-elf-skills','Навыки полуэльфа',2,formatSkills(skillIds.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(id)
    if(species.id==='tiefling') {
      const list:Record<string,string[]>={abyssal:['poison-spray','ray-of-sickness','hold-person'],chthonic:['chill-touch','false-life','ray-of-enfeeblement'],infernal:['fire-bolt','hellish-rebuke','darkness']}
      const ability = old?'cha':lineage?origin('lineage-ability','Характеристика врождённой магии',1,abilityOptions.filter(option=>['int','wis','cha'].includes(option.id)))[0] as Ability|undefined:undefined
      const picked=old?['thaumaturgy','hellish-rebuke','darkness']:list[lineage??'']??[]
      if(ability)addSpells('species',species.name,ability,[...picked.slice(0,target>=5?3:target>=3?2:1),...(!old?['thaumaturgy']:[])],'Врождённое')
    }
    if(species.id==='gnome'&&!old&&lineage) {
      const ability=origin('lineage-ability','Характеристика врождённой магии',1,abilityOptions.filter(option=>['int','wis','cha'].includes(option.id)))[0] as Ability|undefined
      if(ability)addSpells('species',species.name,ability,lineage==='forest'?['minor-illusion','speak-with-animals']:['mending','prestidigitation'],'Врождённое')
    }
    if(species.id==='gnome'&&old)tools.add('Инструменты ремонтника')
    for(const trait of species.traits.filter(name=>!(species.id==='elf'&&lineage==='drow'&&name.includes('Тёмное зрение'))))features.push({name:trait,source:species.name,url:species.url,detailRef:{section:'species',id:species.id}})
    if(!old&&species.id==='elf'&&lineage==='drow')features.push({name:'Тёмное зрение 120 фт.',source:species.name,url:species.url})
    if(!old&&species.id==='goliath'){
      if(lineage)bonusFeatures.set('giant-gift',lineage)
      if(target>=5)features.push({name:'Великанская форма',source:species.name,url:species.url,detail:'Бонусным действием на 10 минут: большой размер при наличии места, +10 фт. скорости и преимущество на проверки Силы. Восстанавливается после долгого отдыха.'})
    }
    if(species.manual)features.push({name:'Особенности вида по источнику',source:species.name,url:species.url,detail:'Проверьте карточку и внесите недостающие свойства в «Дополнительные правила».'})
    if(lineage)features.push({name:lookup(species.lineages!,lineage)?.name??lineage,detail:lookup(species.lineages!,lineage)?.description,source:species.name})
    if(species.id==='dragonborn'&&lineage){
      const resistance=lookup(species.lineages!,lineage)?.description
      if(resistance)bonusFeatures.set('breath',resistance)
      if(!old&&target>=5)features.push({name:'Драконий полёт',source:species.name,detail:'С 5-го уровня. Полёт на 10 минут, скорость равна скорости ходьбы. 1 раз за долгий отдых.'})
    }
  }
  if(species&&background){
    const count=old?(species.languageCount??(species.id==='human'||species.id==='half-elf'?1:0))+(background.languageCount??(background.id==='acolyte'?2:0)):2
    for(const id of origin('languages','Дополнительные языки',count,only((old?languages14:languages24).filter(lang=>!languages.has(lang)))))languages.add(id)
  }
  const acquiredSpells = (level:number,id:string) => {
    const cls = catalog.classes.find(entry=>entry.id===id)!
    return catalog.spells.filter(spell=>spell.classes.includes(cls.id)&&spell.level===level)
  }
  const automaticSpells=(id:string,level:number)=>{
    const specialization=selectedSubclasses[id]
    const domain=srdSubclass(id)
      ? Object.entries(subclassSpellLists[draft.edition][id]??{}).filter(([at])=>Number(at)<=level).flatMap(([,ids])=>ids)
      : old&&id==='warlock'?[]:subclassSpells(specialization,level)
    const land=bonusFeatures.get('circle-land')
    if(id==='druid'&&srdSubclass(id)&&land)domain.push(...landTypes[land].slice(0,Math.max(0,Math.min(4,Math.floor((level-1)/2)))).flat())
    if(subclassCaster(specialization)&&id==='rogue')domain.push('mage-hand')
    if(old&&id==='cleric'&&specialization?.id==='light')domain.push('light')
    if(!old){
      if(id==='paladin'&&level>=2)domain.push('divine-smite')
      if(id==='ranger')domain.push('hunters-mark')
      if(id==='druid')domain.push('speak-with-animals')
      if(id==='bard'&&level===20)domain.push('power-word-heal','power-word-kill')
      if(id==='warlock'&&level>=9)domain.push('contact-other-plane')
      if(id==='artificer')domain.push('mending')
    }
    return uniq(domain)
  }
  for(let step=1;step<=target;step++) {
    const row=draft.levels[step-1]
    const cls=catalog.classes.find(entry=>entry.id===row?.classId)
    if(!row||!cls){ issues.push({step,message:'Выберите класс для уровня '+step}); continue }
    const previousClassLevels={...classLevels}
    const at=(classLevels[cls.id]??0)+1
    if(step>1&&at===1&&initialClass) {
      if(!draft.options.multiclass) {issues.push({step,message:'Включите мультиклассирование в настройках кампании'});continue}
      const unmet=uniq([...Object.keys(previousClassLevels).flatMap(id=>multiclassRequirements(catalog.classes.find(entry=>entry.id===id)!,cls,values)),...multiclassRequirements(initialClass,cls,values)])
      if(unmet.length){issues.push({step,message:'Требования мультикласса: '+unmet.join(', ')});continue}
    }
    classLevels[cls.id]=at
    const select=choicesFor(step,row.choices)
    let prev=progress(catalog,draft.edition,cls.id,at-1)
    let now=progress(catalog,draft.edition,cls.id,at)
    progressions={...progressions,[cls.id]:now}
    hitDice[cls.hp]=(hitDice[cls.hp]??0)+1
    if(step>1&&row.hpMode==='roll'&&!row.hpRoll)issues.push({step,message:'Бросьте кость хитов'})
    const hpDie=step===1?cls.hp:row.hpMode==='roll'&&row.hpRoll?clamp(row.hpRoll,1,cls.hp):cls.hp/2+1
    hpDice.push(hpDie)
    if(step===1) {
      const clericChoice=old&&cls.id==='cleric'?row.choices.subclass?.[0]:undefined
      const armorOrWeapon=initialClass?.profs.includes('martial')||initialClass?.profs.includes('heavy')||!!clericChoice&&['default','nature','tempest','war','forge'].includes(clericChoice)
      if(background){
        if(background.toolChoices?.count){
          const pool:Option[]=[]
          for(const token of background.toolChoices.options){
            if(token==='game')pool.push(...games.map(name=>opt(name,name)))
            else if(token==='instrument')pool.push(...instruments.map(name=>opt(name,name)))
            else if(token==='artisan')pool.push(...artisanTools.map(name=>opt(name,'Инструменты '+name.toLowerCase())))
            else pool.push(opt(token,token))
          }
          for(const chosen of select('background-tool','Инструменты предыстории',background.toolChoices.count,uniq(pool)))tools.add(artisanTools.includes(chosen)?'Инструменты '+chosen.toLowerCase():chosen)
        } else {
          const selectedTools=uniq([background.tool,...(background.reference?.tools??[])].filter((tool):tool is string=>!!tool))
          for(const tool of selectedTools){
            const choicesByTool:Record<string,string[]>={game:games,instrument:instruments,artisan:artisanTools}
            const pool=choicesByTool[tool]
            if(!pool){tools.add(tool);continue}
            const field=tool===background.tool?'background-tool':'background-tool-'+tool
            for(const chosen of select(field,packageLabel(tool,catalog)+' · предыстория',1,only(pool)))tools.add(tool==='artisan'?'Инструменты '+chosen.toLowerCase():chosen)
          }
        }
      }
      const skillPool=cls.skills.filter(id=>!skillSet.has(id))
      const count=Math.min(cls.skillCount,skillPool.length)
      for(const id of select('class-skills','Владения навыками',count,formatSkills(skillPool)) as Skill[])skillSet.add(id)
      if(count<cls.skillCount) for(const id of select('class-extra-skills','Дополнительные навыки',cls.skillCount-count,formatSkills(skillIds.filter(id=>!skillSet.has(id)))) as Skill[])skillSet.add(id)
      if(cls.id==='bard')for(const tool of select('bard-tools','Владение инструментами барда',3,only(instruments)))tools.add(tool)
      if(cls.id==='druid')tools.add('Набор травника')
      if(cls.id==='artificer'){
        tools.add('Воровские инструменты');tools.add('Инструменты ремонтника')
        for(const tool of select('artificer-tool','Ремесло изобретателя',1,artisanTools.map(name=>opt(name,'Инструменты '+name.toLowerCase()))))tools.add('Инструменты '+tool.toLowerCase())
      }
      if(cls.id==='rogue')tools.add('Воровские инструменты')
      if(cls.id==='pugilist')for(const game of select('pugilist-game','Игровой набор кулачника',1,only(games)))tools.add(game)
      if(cls.id==='monk') for(const tool of select('monk-tools','Владение инструментом монаха',1,[...only(instruments),...artisanTools.map(name=>opt(name,'Инструменты '+name.toLowerCase()))]))tools.add(artisanTools.includes(tool)?'Инструменты '+tool.toLowerCase():tool)
      const starting=select('starting-gear','Стартовое снаряжение класса',1,[opt('pack','Набор класса'+(!old&&cls.id==='fighter'?' · тяжёлые доспехи':'')),...(!old&&cls.id==='fighter'?[opt('pack-light','Набор класса · лёгкие доспехи')]:[]),...(cls.id==='pugilist'?[]:[opt('cash',old?'Бросок начального золота':cls.cash+' зм')])],['pack'])[0]
      if(starting==='pack')choosePack(cls.pack,'class',select,!!armorOrWeapon || old&&cls.id==='cleric'&&row.choices.subclass?.includes('default'))
      if(starting==='pack-light')choosePack(fighterPack24,'class-light',select,true)
      if(starting==='cash') {
        if(!old)gold+=cls.cash
        else {
          const roll=Number(row.choices['wealth-roll']?.[0]??0)
          if(roll>0)gold+=roll*(cls.id==='monk'?1:10)
          else issues.push({step,message:'Бросьте '+goldDice14(cls.id)+'к4 для начального золота'})
        }
      }
      if(background) {
        const pack=old||select('background-gear','Снаряжение предыстории',1,[opt('pack','Набор предыстории'),opt('cash',(background.cash??50)+' зм')],['pack'])[0]==='pack'
        if(pack)choosePack(background.pack,'background',select,true)
        else gold+=background.cash??50
      }
      if(background?.feat)addFeat(background.feat,'Предыстория',step,select)
      if(background?.featCategory){
        const pool=catalog.referenceFeats.filter(feat=>feat.category===background.featCategory).map(feat=>({id:feat.id,name:feat.ru,url:feat.url,description:displaySource(feat)}))
        for(const id of select('background-feat','Черта предыстории',1,pool))addFeat(id,'Предыстория',step,select)
      }
      if(background?.trait)features.push({name:background.trait,source:background.name,url:background.url})
      if(background?.manual)features.push({name:'Особенности предыстории по источнику',source:background.name,url:background.url,detail:'Навыки, черты и вещи из карточки можно дополнить вручную.'})
      if(old&&background?.id==='acolyte'&&!background.trait)features.push({name:'Приют единоверцев',source:background.name,detail:'Единоверцы узнают вас и могут оказать поддержку в храме вашей веры.'})
    } else if(at===1) {
      for(const id of cls.multiclass)if(id!=='instrument')profs.add(id)
      if(['bard','ranger','rogue'].includes(cls.id)) {
        const pool=cls.skills.filter(id=>!skillSet.has(id))
        for(const id of select('multiclass-skill','Навык нового класса',1,formatSkills(pool.length?pool:skillIds.filter(id=>!skillSet.has(id)))) as Skill[])skillSet.add(id)
      }
      if(cls.id==='artificer'){
        if(old)tools.add('Воровские инструменты')
        tools.add('Инструменты ремонтника')
        if(!old)for(const id of select('multiclass-skill','Навык артефактора',1,formatSkills(cls.skills.filter(skill=>!skillSet.has(skill)))) as Skill[])skillSet.add(id)
      }
      if(cls.id==='bard')for(const tool of select('multiclass-tool','Инструмент барда',1,only(instruments.filter(tool=>!tools.has(tool)))))tools.add(tool)
      if(cls.id==='rogue')tools.add('Воровские инструменты')
    }
    const automatic = catalog.features[cls.id]?.[String(at)]??[]
    for(const feature of automatic.filter(feature=>!/Subclass feature|Subclass$|^Подкласс кулачника$|^Умение подкласса$/i.test(feature)&&!(old&&isPlaceholderFeature(feature)))) {
      const bare=feature.replace(/\s+\(.*$/, '')
      const ref=cls.id==='artificer'?((old?artificerLegacy:artificerRevision).features as Partial<Record<string,{name:string;ru:string;detail?:string;url?:string}[]>>)[String(at)]?.find(entry=>entry.name===feature||entry.ru===feature):undefined
      addLevelFeature(step,ref?.ru??feature,cls.name,ref?.detail,ref?.url,
        {section:'features',id:cls.id+'/'+at+'/'+feature})
    }
    if(at===cls.subclassAt) {
      const options=catalog.subclassOptions[cls.id]??[]
      const id=select('subclass','Подкласс',1,options.map(entry=>({id:entry.id,name:entry.ru,description:displaySource(entry),url:entry.url,source:entry.source,
        detailRef:{section:'subclasses',id:subclassDetailId(entry)}})))[0]
      const entry=options.find(option=>option.id===id)
      if(entry){
        subclasses[cls.id]=entry.ru
        selectedSubclasses[cls.id]=entry
      }
    }
    const specialization=selectedSubclasses[cls.id]
    if(specialization){
      if(srdSubclass(cls.id)){
        if(cls.id==='bard'&&at===3)for(const id of select('lore-skills','Владения коллегии знаний',3,formatSkills(skillIds.filter(id=>!skillSet.has(id)))) as Skill[])skillSet.add(id)
        if(old&&cls.id==='cleric'&&at===1)profs.add('heavy')
        for(const feature of catalog.subclassFeatures[cls.id]?.[String(at)]??[])addLevelFeature(step,feature,specialization.ru,undefined,specialization.url,
          {section:'features',id:cls.id+':default/'+at+'/'+feature})
      } else {
        if(!old&&cls.id==='pugilist'&&at===3){
          if(specialization.id==='squared-circle'){
            for(const skill of select('pugilist-muscle','Мышечная масса',1,formatSkills(['acrobatics','athletics'])) as Skill[]){
              if(skillSet.has(skill))expert.add(skill)
              else skillSet.add(skill)
            }
          }
          if(specialization.id==='piss-and-vinegar')skillSet.add('intimidation')
        }
        if(!old&&cls.id==='pugilist'&&at===6&&specialization.id==='hand-of-dread'){
          const chosen=select('pugilist-devils-bargain','Сделка с дьяволом',1,[opt('invisibility','Плащ теней · Невидимость'),opt('disguise-self','Маска многих лиц · Маскировка'),opt('misty-step','Потусторонний шаг · Туманный шаг')])[0]
          if(chosen)bonusFeatures.set('pugilist-devils-bargain',chosen)
        }
        if(old&&cls.id==='cleric'&&at===1){
          if(['nature','tempest','war','forge','twilight','order'].includes(specialization.id))profs.add('heavy')
          if(['tempest','war','death','twilight'].includes(specialization.id))profs.add('martial')
          if(specialization.id==='knowledge'){
            for(const lang of select('knowledge-languages','Языки домена знаний',2,only(languages14.filter(lang=>!languages.has(lang)))))languages.add(lang)
            for(const id of select('knowledge-skills','Компетентность домена знаний',2,formatSkills(['arcana','history','nature','religion'])) as Skill[]){skillSet.add(id);expert.add(id)}
          }
          if(specialization.id==='nature'){
            for(const id of select('nature-skill','Навык домена природы',1,formatSkills(['animals','nature','survival'])) as Skill[])skillSet.add(id)
            addSpells('nature-cleric',specialization.ru,'wis',select('nature-cantrip','Заговор друида',1,spellOpts(acquiredSpells(0,'druid'))),'Заговор')
          }
        }
        if(old&&cls.id==='warlock'&&at===1&&specialization.id==='hexblade'){
          profs.add('medium');profs.add('shield');profs.add('martial')
        }
        if(cls.id==='bard'&&at===3){
          if(specialization.id==='valor'){profs.add('medium');profs.add('shield');profs.add('martial')}
          if(old&&specialization.id==='swords'){profs.add('medium');profs.add('scimitar')}
        }
        if(cls.id==='artificer'&&at===3&&(specialization.id==='battle-smith'||specialization.id==='battlesmith'))profs.add('martial')
        if(cls.id==='artificer'&&at===3&&specialization.id==='armorer')profs.add('heavy')
        if(old&&cls.id==='wizard'&&at===2&&specialization.id==='bladesinging'){
          profs.add('light')
          const oneHanded=catalog.items.filter(item=>item.kind==='weapon'&&!item.category?.includes('ranged')&&!/Two-Handed/.test(String(item.properties??''))&&!weaponProficient(profs,item.id,item.category,item.properties)).map(item=>opt(item.id,itemLabel(item),item.damage,'items'))
          for(const w of select('bladesinging-weapon','Оружие Песни клинка',1,oneHanded))profs.add(w)
        }
        for(const feature of specialization.features?.[String(at)]??[])addLevelFeature(step,feature.name,specialization.ru,feature.detail,specialization.url,
          {section:'features',id:subclassKey(specialization.id,specialization.url)+'/'+at+'/'+feature.name})
        if(at===cls.subclassAt)addLevelFeature(step,specialization.ru,displaySource(specialization),undefined,specialization.url,{section:'subclasses',id:subclassDetailId(specialization)})
        if(cls.id==='fighter'&&(specialization.id==='battlemaster'||/^battle master$/i.test(specialization.name))) {
          const choiceCount=at===3?3:[7,10,15].includes(at)?2:0
          const options=maneuvers.filter(entry=>!features.some(feature=>feature.name===entry.name)&&(!old||!['ambush','commanding-presence','bait-and-switch','tactical-assessment'].includes(entry.id)))
            .map(entry=>({...entry,detail:((old?maneuvers14:maneuversRu) as Record<string,string>)[entry.id]}))
          for(const id of select('maneuvers','Боевые приёмы',choiceCount,options)) {
            const maneuver=options.find(entry=>entry.id===id)!
            addLevelFeature(step,maneuver.name,specialization.ru,maneuver.detail??maneuver.description,specialization.url)
          }
          if(at===3)for(const id of select('maneuver-stat','Характеристика приёмов',1,abilityOptions.filter(entry=>['str','dex'].includes(entry.id))))bonusFeatures.set('maneuver-stat',id)
        }
        if(!old&&cls.id==='fighter'&&specialization.id==='arcane-archer'){
          if(at===3){
            for(const skill of ['nature','arcana'] as Skill[]){
              if(!skillSet.has(skill))skillSet.add(skill)
              else for(const replacement of select('arcane-archer-replace-'+skill,'Замена навыка «'+skillNames[skill]+'»',1,formatSkills(cls.skills.filter(id=>!skillSet.has(id)))) as Skill[])skillSet.add(replacement)
            }
            addSpells('arcane-archer',specialization.ru,'int',select('arcane-archer-cantrip','Заговор чародейного стрелка',1,spellOpts(catalog.spells.filter(spell=>['druidcraft','prestidigitation'].includes(spell.id)))),'Заговор')
          }
          const shotCount=({3:2,7:3,10:4,15:5,18:6} as Record<number,number>)[at]
          if(shotCount){
            const previous=arcaneShots
            const options=Object.entries(arcaneShotsRu).map(([id,entry])=>({...opt(id,entry.name),detail:entry.detail}))
            arcaneShots=select('arcane-shots','Чародейные выстрелы',shotCount,options,previous)
            for(const id of arcaneShots.filter(id=>!previous.includes(id))){
              const shot=(arcaneShotsRu as Record<string,{name:string;detail:string}>)[id]
              ;(gained[step]??=[]).push({name:'Чародейный выстрел: '+shot.name,source:specialization.ru,detail:shot.detail,level:step})
            }
          }
        }
      }
      if(cls.id==='monk'&&(specialization.id==='shadow'||/shadow|тени/i.test(specialization.name))&&at===cls.subclassAt){
        addSpells('shadow-monk',specialization.ru,'wis',['minor-illusion'],'Заговор')
        addSpells('shadow-monk',specialization.ru,'wis',old?['darkness','darkvision','pass-without-trace','silence']:['darkness'],old?'2 очка ци':'1 очко сосредоточения')
      }
      if(subclassCaster(specialization)){
        prev=thirdProgress(at-1,old,cls.id==='rogue')
        now=thirdProgress(at,old,cls.id==='rogue')
        progressions[cls.id]=now
      }
    }
    const has=(name:string)=>automatic.some(feature=>feature.toLowerCase().includes(name))
    if(cls.id==='pugilist'&&at===20){values.str=Math.min(23,values.str+2);values.con=Math.min(23,values.con+2)}
    if(cls.id==='barbarian'&&at===20){const cap=old?24:25;values.str=Math.min(cap,values.str+4);values.con=Math.min(cap,values.con+4)}
    if(!old&&cls.id==='monk'&&at===20){values.dex=Math.min(25,values.dex+4);values.wis=Math.min(25,values.wis+4)}
    if(cls.id==='monk'&&at>=14)for(const ability of abilities)saves.add(ability)
    if(cls.id==='rogue'&&at>=15){saves.add('wis');if(!old)saves.add('cha')}
    const subclassFightingStyle=!!specialization?.features?.[String(at)]?.some(feature=>/^(боевой стиль|fighting style)$/i.test(feature.name.trim()))
    if(has('fighting style')||subclassFightingStyle||cls.id==='fighter'&&at===1||cls.id==='fighter'&&at===(old?10:7)&&srdSubclass('fighter')){
      const available=fightingStylePool(cls.id)
      const style=select('style','Боевой стиль',1,available)[0]
      if(style)addFightingStyle(style,cls.id,step,select,available,(name,detail,url)=>{
        addLevelFeature(step,name,cls.name,detail,url)
      })
    }
    for(const [id, title, profGroup] of [['divine-order','Божественный орден','heavy'],['primal-order','Первобытный орден','medium']] as const) {
      if(has(id.replace('-',' '))) {
        const order=select(id,title,1,choiceFeatures[id])[0]
        if(['protector','warden'].includes(order)){profs.add('martial');profs.add(profGroup)}
        if(order){bonusFeatures.set(id,order);const option=lookup(choiceFeatures[id],order)!;addLevelFeature(step,option.name,title,option.detail)}
      }
    }
    const deftExplorer=has('deft explorer')&&at===2
    if(has('expertise') || deftExplorer) {
      const eligible=old&&cls.id==='rogue'? [...formatSkills([...skillSet].filter(skill=>!expert.has(skill))),...(!tools.has('Экспертиза: воровские инструменты')?[opt('thieves','Воровские инструменты')]:[])]:formatSkills([...skillSet].filter(skill=>!expert.has(skill)))
      const num=cls.id==='ranger'&&deftExplorer?1:2
      for(const id of select('expertise','Компетентность',Math.min(eligible.length,num),eligible)) {
        if(id==='thieves')tools.add('Экспертиза: воровские инструменты')
        else expert.add(id as Skill)
      }
      if(deftExplorer)for(const lang of select('ranger-languages','Языки исследователя',2,only(languages24.filter(lang=>!languages.has(lang)))))languages.add(lang)
    }
    if(cls.id==='artificer'){
      const count=Number(old?now.infusions:now.plans)||0
      const previous=Number(old?prev.infusions:prev.plans)||0
      if(count>0&&count!==previous){
        const current=bonusFeatures.get('artificer-plans')?.split('|')??[]
        const options=(old?[...artificerLegacy.infusions.filter(item=>item.id!=='replicate-magic-item'),...artificerLegacy.replicas]:artificerRevision.plans)
          .filter(item=>item.minLevel<=at).map(item=>({id:item.id,name:item.ru,url:item.url,description:'С '+item.minLevel+' ур.',
            detailRef:!old&&'kind' in item?replicaItemRef(item.id,item.kind):undefined,
            detail:!old&&'kind' in item&&item.kind==='category'?'Схема доступна с '+item.minLevel+' уровня артефактора. Выберите предмет категории: '+item.ru+'.':undefined}))
        const selected=select('replica-plans',old?'Инфузии предметов':'Схемы магических реплик',count,options,current)
        bonusFeatures.set('artificer-plans',selected.join('|'))
      }
    }
    if(cls.id==='druid'&&at===1)languages.add('Друидический')
    if(cls.id==='rogue'&&at===1)languages.add('Воровской жаргон')
    if(!old&&cls.id==='druid'&&[2,4,8].includes(at)){
      const maxCR=at===2?.25:at===4?.5:1
      const pool=beasts.filter(beast=>beast.cr<=maxCR&&(at>=8||!beast.fly)).map(beast=>({
        ...opt(beast.id,beast.ru,'ПО '+beast.cr+(beast.fly?' · полёт':'')),detail:beastDetail(beast.id),url:(beastStats as Record<string,BeastStats>)[beast.id]?.url,
      }))
      knownForms=select('wild-shapes','Знакомые звериные облики',at===2?4:at===4?6:8,pool,knownForms)
    }
    if(!old&&cls.id==='barbarian'&&at===3){
      const pool=formatSkills(cls.skills.filter(id=>!skillSet.has(id)))
      for(const id of select('primal-skill','Навык первобытного знания',1,pool) as Skill[])skillSet.add(id)
    }
    if(!old&&cls.id==='wizard'&&at===2){
      const pool=formatSkills((['arcana','history','investigation','medicine','nature','religion'] as Skill[]).filter(id=>skillSet.has(id)&&!expert.has(id)))
      for(const id of select('scholar','Специализация учёного',1,pool) as Skill[])expert.add(id)
    }
    if(!old&&at===7&&['cleric','druid'].includes(cls.id)){
      const cleric=cls.id==='cleric'
      const alternatives=[
        {...opt('potent-spellcasting','Могущественное колдовство','Прибавьте модификатор Мудрости к урону заговоров класса.'),detail:'Добавляйте модификатор Мудрости к урону любого вашего заговора '+(cleric?'жреца':'друида')+'.'},
        cleric
          ? {...opt('divine-strike','Божественный удар','Раз за свой ход добавьте 1к8 урона к попаданию оружием.'),detail:'Один раз в свой ход при попадании по существу броском атаки оружием нанесите дополнительно 1к8 некротического урона или урона излучением на ваш выбор.'}
          : {...opt('primal-strike','Первобытный удар','Раз за свой ход добавьте 1к8 урона к попаданию оружием или атакой зверя.'),detail:'Один раз в свой ход при попадании по существу броском атаки оружием или атакой звериной формы Дикого облика нанесите дополнительно 1к8 урона холодом, огнём, электричеством или звуком на выбор при попадании.'},
      ]
      const chosen=lookup(alternatives,select('damage-feature',cleric?'Благословенные удары':'Стихийная ярость',1,alternatives)[0])
      if(chosen){bonusFeatures.set('damage-feature:'+cls.id,chosen.id);addLevelFeature(step,chosen.name,cls.name,chosen.detail)}
    }
    if(!old&&(cls.id==='cleric'&&at===14||cls.id==='druid'&&at===15)){
      const selected=bonusFeatures.get('damage-feature:'+cls.id)
      const details:Record<string,string>={
        'divine-strike':'Дополнительный урон Божественного удара увеличивается до 2к8.',
        'primal-strike':'Дополнительный урон Первобытного удара увеличивается до 2к8.',
        'cleric-potent':'Когда ваш заговор жреца наносит урон существу, вы можете дать себе или другому существу в пределах 60 футов временные хиты в количестве, равном удвоенному модификатору Мудрости.',
        'druid-potent':'Дальность заговора друида с дальностью не менее 10 футов увеличивается на 300 футов.',
      }
      const detail=selected==='potent-spellcasting'?details[cls.id+'-potent']:selected?details[selected]:undefined
      if(detail)addLevelFeature(step,'Улучшение выбранного умения',cls.name,detail)
    }
    if(old&&cls.id==='ranger'&&(at===1||at===6||at===14)){
      const enemies=['Аберрации','Звери','Небожители','Конструкты','Драконы','Элементали','Феи','Исчадия','Великаны','Монстры','Слизи','Растения','Нежить','Два народа гуманоидов']
      const chosen=select('favored-enemy','Избранный враг',1,only(enemies.filter(id=>!features.some(feature=>feature.name===id&&feature.source==='Избранный враг'))))[0]
      if(chosen) addLevelFeature(step,chosen,'Избранный враг')
      if(chosen==='Два народа гуманоидов')for(const humanoid of select('humanoid-enemies','Народы гуманоидов',2,only(['Люди','Дварфы','Эльфы','Гномы','Полурослики','Орки','Гоблины','Кобольды','Гноллы','Хобгоблины'])))addLevelFeature(step,humanoid,'Избранный враг')
      for(const lang of select('enemy-language','Язык избранного врага',1,only(languages14.filter(lang=>!languages.has(lang))),undefined,true))languages.add(lang)
    }
    if(old&&cls.id==='ranger'&&(at===1||at===6||at===10)){
      for(const part of select('favored-terrain','Излюбленная местность',1,only(Object.keys(druidLand14).filter(id=>!features.some(feature=>feature.name===id&&feature.source==='Излюбленная местность')))))addLevelFeature(step,part,'Излюбленная местность')
    }
    if(!old&&cls.id==='rogue'&&at===1)for(const lang of select('rogue-language','Дополнительный язык плута',1,only([...new Set([...languages24,...languages14])].filter(lang=>!languages.has(lang)))))languages.add(lang)
    if(cls.id==='sorcerer'&&at===cls.subclassAt&&srdSubclass('sorcerer')&&old) {
      const ancestor = select('ancestor','Драконий предок',1,speciesAncestorOptions())[0]
      if(ancestor) addLevelFeature(step,lookup(speciesAncestorOptions(),ancestor)?.name??ancestor,subclasses.sorcerer)
    }
    if(cls.id==='druid'&&at===cls.subclassAt&&srdSubclass('druid')) {
      const options=only(Object.keys(landTypes)).map(option=>{
        if(old)return option
        const lists=landTypes[option.id].map((ids,index)=>{
          const names=ids.map(id=>{const spell=catalog.spells.find(entry=>entry.id===id);return spell?spellLabel(spell):id})
          return [3,5,7,9][index]+'-й уровень друида: '+names.join(', ')+'.'
        })
        return {...option,detail:'После продолжительного отдыха вы можете выбрать местность заново. Её заклинания всегда подготовлены по уровню друида. '+lists.join(' ')+' С 10-го уровня друида: иммунитет к состоянию «Отравленный» и сопротивление '+landResistance24[option.id].inflected+'.'}
      })
      const land=select('circle-land','Местность круга земли',1,options)[0]
      if(land){bonusFeatures.set('circle-land',land);if(!old)addLevelFeature(step,'Местность: '+land,subclasses.druid,lookup(options,land)?.detail)}
    }
    if(cls.id==='ranger'&&srdSubclass('ranger')) {
      if(at===3) {
        const options=old?choiceFeatures['hunter-prey'].map(option=>({...option,detail:(hunter14 as Record<string,string>)[option.id]})):choiceFeatures['hunter-prey'].slice(0,2).map(option=>({...option,detail:hunterOptions24[option.id]}))
        const prey=select('hunter-prey','Приём охотника',1,options)[0]
        if(prey){const option=lookup(options,prey)!;addLevelFeature(step,option.name,subclasses.ranger,option.detail)}
      }
      if(at===7) {
        const options=old?choiceFeatures['defensive-tactics'].slice(0,3).map(option=>({...option,detail:(hunter14 as Record<string,string>)[option.id]})):choiceFeatures['defensive-tactics'].slice(0,2).map(option=>({...option,detail:hunterOptions24[option.id]}))
        const tactic=select('defensive-tactics','Оборонительная тактика',1,options)[0]
        if(tactic){const option=lookup(options,tactic)!;addLevelFeature(step,option.name,subclasses.ranger,option.detail)}
      }
      if(old&&(at===11||at===15)){
        const special=select('hunter-special',at===11?'Мультиатака':'Превосходная защита',1,only(at===11?['Залп','Вихревая атака']:['Увёртливость','Стоять против всех','Невероятное уклонение']))[0]
        if(special)addLevelFeature(step,special,subclasses.ranger)
      }
    }
    if(has('metamagic')) {
      const previous=features.filter(feature=>feature.source==='Метамагия').map(feature=>feature.name)
      const count=old?at===3?2:at===10||at===17?1:0:at===2||at===10||at===17?2:0
      const options=choiceFeatures.metamagic.filter(option=>!previous.includes(option.name)&&(!old||!['seeking-spell','transmuted-spell'].includes(option.id)))
        .map(option=>({...option,detail:((old?metamagic14:metamagicRu) as Record<string,string>)[option.id]}))
      for(const id of select('metamagic','Метамагия',count,options)){
        const option=lookup(options,id)!
        addLevelFeature(step,option.name,'Метамагия',option.detail)
      }
    }
    if(has('pact boon')){
      const pact=select('pact-boon','Дар договора',1,choiceFeatures['pact-boon'])[0]
      if(pact) {
        bonusFeatures.set('pact-boon',pact)
        addLevelFeature(step,lookup(choiceFeatures['pact-boon'],pact)!.name,cls.name,(pactBoon14 as Record<string,string>)[pact])
        if(pact==='pact-of-the-tome') addSpells(cls.id,cls.name,'cha',select('pact-tome-cantrips','Заговоры книги теней',3,spellOpts(catalog.spells.filter(spell=>spell.level===0))),'Заговор')
      }
    }
    const masteryCount=now.mastery??(!old&&['paladin','ranger','rogue'].includes(cls.id)?2:0)
    if(masteryCount && (at===1||masteryCount!==(prev.mastery??masteryCount))) {
      const options=catalog.items.filter(item=>item.kind==='weapon'&&item.id!=='unarmed'&&weaponProficient(profs,item.id,item.category,item.properties)).map(item=>opt(item.id,itemLabel(item),masteryLabel(item.mastery),'items'))
      const selected=select('weapon-mastery','Мастерство оружия',masteryCount,options,masteries.get(cls.id))
      masteries.set(cls.id,selected)
    }
    if(has('ability score improvement')||has('epic boon')||cls.id==='pugilist'&&(has('увеличение характеристик')||has('эпический дар'))) {
      const epic=has('epic boon')||cls.id==='pugilist'&&has('эпический дар')
      const featChoices=!old||draft.options.feats?featPicks(step):[]
      const picked=select('advancement',epic?'Эпический дар или доступная черта':'Повышение характеристик или черта',1,[opt('asi','Повысить характеристики'),...featChoices],epic?undefined:['asi'])[0]
      if(picked==='asi') {
        const available=abilityOptions.filter(option=>values[option.id as Ability]<20)
        const plan=select('asi-mode','Распределение прибавки',1,[...(available.some(option=>values[option.id as Ability]<19)?[opt('2','Одна характеристика +2')]:[]),...(available.length>=2?[opt('1-1','Две характеристики +1')]:[])],['2'])[0]
        if(plan==='2')for(const id of select('asi-2','Характеристика +2',1,available.filter(option=>values[option.id as Ability]<19)) as Ability[]) values[id]+=2
        if(plan==='1-1')for(const id of select('asi-1','Характеристики +1',2,available) as Ability[])values[id]++
      } else if(picked)addFeat(picked,cls.name+' · '+step,step,select)
    }
    if(!old&&selectedSubclasses.pugilist?.id==='hand-of-dread'){
      const warlockSpells=catalog.spells.filter(spell=>spell.classes.includes('warlock'))
      if(!darkMagicStarted){
        darkMagic=[...select('pugilist-dark-cantrips','Заговоры чёрной магии',2,spellOpts(warlockSpells.filter(spell=>spell.level===0))),
          ...select('pugilist-dark-spell','Заклинание чёрной магии',1,spellOpts(warlockSpells.filter(spell=>spell.level===1)))]
        darkMagicStarted=true
      }else{
        const removed=select('pugilist-dark-remove','Заменить заклинание чёрной магии',1,spellOpts(warlockSpells.filter(spell=>darkMagic.includes(spell.id))),undefined,true)[0]
        if(removed){
          const level=warlockSpells.find(spell=>spell.id===removed)?.level
          const replacement=select('pugilist-dark-replacement','Новое заклинание чёрной магии',1,spellOpts(warlockSpells.filter(spell=>spell.level===level&&!darkMagic.includes(spell.id))))[0]
          if(replacement)darkMagic=darkMagic.map(id=>id===removed?replacement:id)
        }
      }
    }
    const spellAbility=cls.spellAbility??(subclassCaster(specialization)?'int':undefined)
    if(spellAbility) {
      const ledger=acquired.get(cls.id)??{cantrips:[],known:[],prepared:[],book:[],invocations:[],arcanum:[],secrets:[],freeSpells:[]}
      const classList=catalog.spells.filter(spell=>spell.classes.includes(subclassCaster(specialization)?'wizard':cls.id)||specialization?.id.includes('divine-soul')&&spell.classes.includes('cleric'))
      const borrowedList=catalog.spells.filter(spell=>spell.classes.some(id=>['cleric','druid','wizard'].includes(id)))
      const domain=automaticSpells(cls.id,at)
      const bonusCantrip= Number(cls.id==='cleric'&&bonusFeatures.get('divine-order')==='thaumaturge'||cls.id==='druid'&&bonusFeatures.get('primal-order')==='magician')+Number(old&&cls.id==='druid'&&srdSubclass('druid'))
      const cantripCount=(now.cantrips??0)+bonusCantrip
      if(cantripCount && (cantripCount!==ledger.cantrips.length || row.choices.cantrips))ledger.cantrips=select('cantrips','Заговоры · '+cls.name,cantripCount,spellOpts(classList.filter(spell=>spell.level===0&&!domain.includes(spell.id)&&!ledger.secrets.includes(spell.id))),ledger.cantrips)
      const maxSpell=now.pactLevel??trimSlots(now.slots).length
      let eligible=classList.filter(spell=>spell.level>0&&spell.level<=maxSpell&&!domain.includes(spell.id)&&!ledger.secrets.includes(spell.id))
      if(!old&&cls.id==='bard'&&at>=10)eligible=[...new Map([...eligible,...borrowedList.filter(spell=>spell.level>0&&spell.level<=maxSpell)].map(spell=>[spell.id,spell])).values()]
      if(!old&&cls.id==='bard'&&at===6&&srdSubclass('bard')){
        const discovered=select('magical-discoveries','Магические открытия',2,spellOpts(borrowedList.filter(spell=>spell.level<=maxSpell&&!ledger.cantrips.includes(spell.id)&&!ledger.prepared.includes(spell.id)&&!ledger.secrets.includes(spell.id))))
        ledger.secrets.push(...discovered)
        addSpells(cls.id,cls.name,spellAbility,discovered,'Магические открытия')
      }
      if(old&&cls.id==='warlock'&&specialization){
        const expanded=srdSubclass('warlock')?[['burning-hands','command'],['blindness-deafness','scorching-ray'],['fireball','stinking-cloud'],['fire-shield','wall-of-fire'],['flame-strike','hallow']].slice(0,maxSpell).flat():subclassSpells(specialization,20)
        eligible=[...new Map([...eligible,...catalog.spells.filter(spell=>expanded.includes(spell.id)&&spell.level<=maxSpell&&!ledger.secrets.includes(spell.id))].map(spell=>[spell.id,spell])).values()]
      }
      if(cls.id==='wizard'&&maxSpell) {
        const count=at===1?6:2
        const bookAdd=select('spellbook','Новые заклинания в книгу',count,spellOpts(eligible.filter(spell=>!ledger.book.includes(spell.id))))
        ledger.book=uniq([...ledger.book,...bookAdd])
        if(!old&&srdSubclass('wizard')&&(at===3||maxSpell>trimSlots(prev.slots).length)){
          const bonus=select('evocation-savant','Заклинания школы воплощения',at===3?2:1,spellOpts(eligible.filter(spell=>spell.school?.toLowerCase().includes('evocation')&&!ledger.book.includes(spell.id))))
          ledger.book=uniq([...ledger.book,...bonus])
        }
        eligible=eligible.filter(spell=>ledger.book.includes(spell.id))
      }
      const learnedSecrets=old&&cls.id==='bard'?[10,14,18].filter(gainedAt=>gainedAt<=at).length*2:0
      const knownCount=(now.known??0)-learnedSecrets
      const learnedSpells = (previous:string[], count:number, kind:'known'|'limited-prepared', title:string)=>{
        const valid=previous.filter(id=>eligible.some(spell=>spell.id===id)).slice(0,count)
        const newSpells=select(kind,title,Math.min(count-valid.length,eligible.length-valid.length),spellOpts(eligible.filter(spell=>!valid.includes(spell.id))))
        if(at===1||!valid.length)return [...valid,...newSpells]
        const removing=select(kind+'-remove','Заменить · '+title.toLowerCase(),1,spellOpts(eligible.filter(spell=>valid.includes(spell.id))),undefined,true)[0]
        if(!removing)return [...valid,...newSpells]
        const next=select(kind+'-replacement','Новое заклинание взамен',1,spellOpts(eligible.filter(spell=>!valid.includes(spell.id)&&!newSpells.includes(spell.id))))[0]
        return [...valid.filter(id=>id!==removing),...newSpells,...(next?[next]:[removing])]
      }
      if(knownCount&&old&&subclassCaster(specialization)){
        const schools=cls.id==='rogue'?['enchantment','illusion']:['abjuration','evocation']
        const regular=(spell:Spell)=>schools.includes(spell.school?.toLowerCase()??'')
        const base=ledger.known.filter(id=>eligible.some(spell=>spell.id===id))
        const freeCount=[3,8,14,20].filter(level=>at>=level).length
        const existingFree=ledger.freeSpells.filter(id=>base.includes(id))
        const free=select('known-free','Заклинание волшебника любой школы',freeCount-existingFree.length,
          spellOpts(eligible.filter(spell=>!base.includes(spell.id))))
        const learned=select('known','Заклинания школ подкласса',Math.max(0,knownCount-base.length-free.length),
          spellOpts(eligible.filter(spell=>regular(spell)&&!base.includes(spell.id)&&!free.includes(spell.id))))
        const removing=at>3?select('known-remove','Заменить известное заклинание',1,spellOpts(eligible.filter(spell=>base.includes(spell.id))),undefined,true)[0]:undefined
        const replacement=removing?select('known-replacement','Новое заклинание взамен',1,spellOpts(eligible.filter(spell=>!base.includes(spell.id)&&!learned.includes(spell.id)&&!free.includes(spell.id)&&(existingFree.includes(removing)||regular(spell)))))[0]:undefined
        ledger.known=[...base.filter(id=>!replacement||id!==removing),...learned,...free,...(replacement?[replacement]:[])]
        ledger.freeSpells=[...existingFree.map(id=>id===removing&&replacement?replacement:id),...free]
      } else if(knownCount)ledger.known=learnedSpells(ledger.known,knownCount,'known','Известные заклинания · '+cls.name)
      const formula=old&&maxSpell&&['cleric','druid','paladin','wizard','artificer'].includes(cls.id)?Math.max(1,modifier(values[spellAbility])+(['paladin','artificer'].includes(cls.id)?Math.floor(at/2):at)):0
      const preparedCount = now.prepared??formula
      if(preparedCount&&eligible.length){
        const limit=Math.min(preparedCount,eligible.length)
        if(!old&&(['bard','ranger','sorcerer','warlock'].includes(cls.id)||subclassCaster(specialization))){
          ledger.prepared=learnedSpells(ledger.prepared,limit,'limited-prepared','Подготовленные заклинания · '+cls.name)
        } else if(limit!==ledger.prepared.length||row.choices.prepared||ledger.prepared.some(id=>!eligible.some(spell=>spell.id===id))) {
          ledger.prepared=select('prepared','Подготовленные заклинания · '+cls.name,limit,spellOpts(eligible),ledger.prepared)
        }
      }
      if(old&&cls.id==='bard'&&(at===10||at===14||at===18||at===6&&srdSubclass('bard'))){
        const chosen=select('secret-spells','Тайны магии',2,spellOpts(catalog.spells.filter(spell=>spell.level<=maxSpell&&!ledger.known.includes(spell.id)&&!ledger.cantrips.includes(spell.id)&&!ledger.secrets.includes(spell.id))))
        ledger.secrets.push(...chosen)
        addSpells(cls.id,cls.name,spellAbility,chosen,'Тайны магии')
      }
      const invCount=now.invocations??0
      const beforeInvocations=[...ledger.invocations]
      const hadTome=beforeInvocations.includes('pact-of-the-tome')
      const preparedOutsideTome=new Set([
        ...ledger.cantrips,...ledger.prepared,...ledger.secrets,...ledger.freeSpells,...domain,
        ...[...acquired.entries()].flatMap(([id,other])=>[...other.cantrips,...other.prepared,...other.secrets,...other.freeSpells,...automaticSpells(id,classLevels[id]??0)]),
        ...[...magic.values()].flatMap(source=>[...source.spells.keys()]),
      ])
      const keepsTome=row.choices.invocations?row.choices.invocations.includes('pact-of-the-tome'):hadTome
      const selectedTome=keepsTome?(row.choices['pact-tome-cantrips']??tomeCantrips):[]
      const invocationCantrips=uniq([...ledger.cantrips,...selectedTome.filter(id=>!preparedOutsideTome.has(id)&&catalog.spells.some(spell=>spell.id===id&&spell.level===0)).slice(0,3)])
      if(invCount&&(invCount!==ledger.invocations.length||row.choices.invocations)){
        const options=(old?invocations14:catalog.invocations.map(item=>item.name)).filter(name=>{
          const id=slug(name)
          const pact=old?[bonusFeatures.get('pact-boon')]:ledger.invocations
          const rule=catalog.invocations.find(entry=>entry.id===id)
          if((old?oldInvocationMin[id]??1:rule?.minLevel??invocationReq[id]??1)>at)return false
          if(!old&&rule?.requiresInvocation&&!pact.includes(rule.requiresInvocation))return false
          if(!old&&['agonizing-blast','eldritch-spear','repelling-blast'].includes(id)&&!invocationCantrips.some(spell=>invocationCantrip(id,spell,catalog)))return false
          if(['agonizing-blast','eldritch-spear','repelling-blast'].includes(id)&&old&&!ledger.cantrips.includes('eldritch-blast'))return false
          if(['thirsting-blade','lifedrinker','eldritch-smite','devouring-blade'].includes(id)&&!pact.includes('pact-of-the-blade'))return false
          if(id==='devouring-blade'&&!ledger.invocations.includes('thirsting-blade'))return false
          if(['chains-of-carceri','voice-of-the-chain-master','investment-of-the-chain-master'].includes(id)&&!pact.includes('pact-of-the-chain'))return false
          if(['book-of-ancient-secrets','gift-of-the-protectors'].includes(id)&&!pact.includes('pact-of-the-tome'))return false
          return true
        }).flatMap(name=>{
          const id=slug(name)
          const rule=catalog.invocations.find(entry=>entry.id===id)
          const selected=new Set([...ledger.invocations,...(row.choices.invocations??[])])
          const variants=[id]
          const repeatLimit=['agonizing-blast','eldritch-spear','repelling-blast'].includes(id)
            ? invocationCantrips.filter(spell=>invocationCantrip(id,spell,catalog)).length : invCount
          if(!old&&rule?.repeatable)for(let n=2;n<=Math.min(invCount,repeatLimit);n++){
            const previous=n===2?id:id+'~'+(n-1)
            if(!selected.has(previous))break
            variants.push(id+'~'+n)
          }
          return variants.map((variant,index)=>({ ...opt(variant,featureLabel(name)+(index?' · повтор '+(index+1):'')), detail:((old?invocation14:invocationRu) as Record<string,string>)[id] }))
        })
        ledger.invocations=select('invocations','Таинственные воззвания',invCount,options,ledger.invocations)
      }
      if(!old&&cls.id==='warlock'&&ledger.invocations.includes('pact-of-the-tome')){
        if(!hadTome||row.choices['pact-tome-cantrips'])tomeCantrips=select('pact-tome-cantrips','Заговоры книги теней',3,spellOpts(catalog.spells.filter(spell=>spell.level===0&&!preparedOutsideTome.has(spell.id))))
        if(!hadTome||row.choices['pact-tome-rituals'])tomeRituals=select('pact-tome-rituals','Ритуалы книги теней',2,spellOpts(catalog.spells.filter(spell=>spell.level===1&&!preparedOutsideTome.has(spell.id)&&(spell.ritual||/ritual/i.test(spell.text?.slice(0,350)??'')))))
      }
      if(!old&&cls.id==='warlock'&&!ledger.invocations.includes('pact-of-the-tome')){tomeCantrips=[];tomeRituals=[]}
      if(cls.id==='warlock'){
        const fromPact=old?bonusFeatures.get('pact-boon')==='pact-of-the-chain':ledger.invocations.includes('pact-of-the-chain')
        if(fromPact)addSpells(cls.id,cls.name,'cha',familiar24.map(slug),'Дар договора')
        for(const instance of ledger.invocations.filter(id=>!beforeInvocations.includes(id))){
          const id=instance.split('~')[0]
          if(!old&&['agonizing-blast','eldritch-spear','repelling-blast'].includes(id)){
            const used=invocationSpells.get(id)??new Set<string>()
            const eligibleCantrips=uniq([...ledger.cantrips,...tomeCantrips])
            const options=spellOpts(catalog.spells.filter(spell=>eligibleCantrips.includes(spell.id)&&invocationCantrip(id,spell.id,catalog)&&!used.has(spell.id)))
            const chosen=select('invocation-spell-'+instance,'Заговор для воззвания '+featureLabel(catalog.invocations.find(entry=>entry.id===id)?.name??id),1,options)[0]
            if(!options.length)issues.push({step,message:'Для повторного воззвания нужен другой подходящий заговор'})
            if(chosen){used.add(chosen);invocationSpells.set(id,used);addLevelFeature(step,spellLabel(catalog.spells.find(spell=>spell.id===chosen)!),featureLabel(catalog.invocations.find(entry=>entry.id===id)?.name??id))}
          }
          if(!old&&id==='lessons-of-the-first-ones')for(const feat of select(instance===id?'invocation-feat':'invocation-feat-'+instance,'Черта происхождения от воззвания',1,featPicks(step,true).filter(entry=>!invocationFeats.has(entry.id)))){invocationFeats.add(feat);addFeat(feat,'Воззвание',step,select)}
          if(old&&id==='book-of-ancient-secrets'){
            const rituals=select('pact-book-rituals','Ритуалы Книги древних секретов',2,spellOpts(catalog.spells.filter(spell=>spell.level===1&&(spell.ritual||/ritual/i.test(spell.text?.slice(0,350)??'')))))
            addSpells(cls.id,cls.name,'cha',rituals,'Ритуал')
          }
        }
      }
      if(cls.id==='warlock'&&[11,13,15,17].includes(at)){
        const level=[11,13,15,17].indexOf(at)+6
        ledger.arcanum.push(...select('arcanum','Арканум · уровень '+level,1,spellOpts(classList.filter(spell=>spell.level===level))))
      }
      if(cls.id==='wizard'&&at===18){
        for(const spellLevel of [1,2])addSpells(cls.id,cls.name,spellAbility,select('spell-mastery-'+spellLevel,'Мастерство заклинаний · уровень '+spellLevel,1,spellOpts(classList.filter(spell=>spell.level===spellLevel&&ledger.book.includes(spell.id)&&(old||!spell.text||/Casting Time:\s*(?:1 )?Action\b/i.test(spell.text.slice(0,260)))))),'Мастерство')
      }
      if(cls.id==='wizard'&&at===20)addSpells(cls.id,cls.name,spellAbility,select('signature-spells','Фирменные заклинания',2,spellOpts(classList.filter(spell=>spell.level===3&&ledger.book.includes(spell.id)))),'Фирменное')
      acquired.set(cls.id,ledger)
    }
  }
  addSpells('pugilist-dark','Чёрная магия','con',darkMagic.filter(id=>catalog.spells.find(spell=>spell.id===id)?.level===0),'Заговор')
  addSpells('pugilist-dark','Чёрная магия','con',darkMagic.filter(id=>catalog.spells.find(spell=>spell.id===id)?.level===1),'Подготовлено · 1/долгий отдых без ячейки')
  const bargainSpell=bonusFeatures.get('pugilist-devils-bargain')
  if(bargainSpell)addSpells('pugilist-bargain','Сделка с дьяволом','con',[bargainSpell],bargainSpell==='disguise-self'?'Без ячейки':'1/короткий или долгий отдых без ячейки')
  for(const [id,ledger] of acquired) {
    const cls=catalog.classes.find(entry=>entry.id===id)!
    const ability=cls.spellAbility??'int'
    const classLevel=classLevels[id]
    const domain=automaticSpells(id,classLevel)
    for(const [status,ids] of [['Заговор',ledger.cantrips],['Известно',ledger.known],['Подготовлено',ledger.prepared],['В книге',ledger.book.filter(spell=>!ledger.prepared.includes(spell))],['Арканум · 1/долгий отдых',ledger.arcanum],['Всегда подготовлено',domain]] as const)addSpells(id,cls.name,ability,ids,status)
    if(!old&&id==='warlock'&&ledger.invocations.includes('pact-of-the-tome')){
      addSpells(id,cls.name,'cha',tomeCantrips,'Заговор')
      addSpells(id,cls.name,'cha',tomeRituals,'Ритуал')
    }
    for(const instance of ledger.invocations){
      const invocation=instance.split('~')[0]
      const source=catalog.invocations.find(entry=>entry.id===invocation)
      const original=source?.name??(old?invocations14:invocations24).find(name=>slug(name)===invocation)??invocation
      features.push({name:featureLabel(original),source:'Таинственные воззвания',detail:(old?(invocation14 as Record<string,string>)[invocation]:(invocationRu as Record<string,string>)[invocation])??source?.text,url:!old?'https://next.dnd.su/class/warlock/invocations':undefined})
      const spell=invocationGrants[invocation]
      if(spell)addSpells(id,cls.name,ability,[spell.id],spell.status)
    }
  }
  if(bonusFeatures.has('artificer-plans')){
    const chosen=bonusFeatures.get('artificer-plans')!.split('|').filter(Boolean)
    for(const id of chosen){
      const plan=(old?[...artificerLegacy.infusions,...artificerLegacy.replicas]:artificerRevision.plans).find(entry=>entry.id===id)
      if(plan)features.push({name:plan.ru,source:old?'Инфузия':'Схема реплики',url:plan.url,
        detailRef:!old&&'kind' in plan?replicaItemRef(plan.id,plan.kind):undefined,
        detail:!old&&'kind' in plan&&plan.kind==='category'?'Схема доступна с '+plan.minLevel+' уровня артефактора. Выберите предмет категории: '+plan.ru+'.':undefined})
    }
    features.push({name:(old?'Активные инфузии · ':'Активные реплики · ')+(old?progressions.artificer?.infusedItems??0:progressions.artificer?.replicas??0),source:old?'Изобретатель':'Артефактор'})
  }
  if(knownForms.length){
    features.push({name:'Знакомые звериные облики',source:'Друид',detail:knownForms.map(id=>beasts.find(beast=>beast.id===id)?.ru??id).join(', ')})
    for(const id of knownForms){
      const beast=beasts.find(entry=>entry.id===id)
      if(beast)features.push({name:beast.ru,source:'Звериный облик',detail:beastDetail(id),url:(beastStats as Record<string,BeastStats>)[id]?.url})
    }
  }
  const spellcasting=Object.entries(progressions).filter(([id,entry])=>id!=='warlock'&&trimSlots(entry.slots).length)
  const casterLevel=sum(spellcasting.map(([id])=>subclassCaster(selectedSubclasses[id])?Math.floor(classLevels[id]/3):HALF.includes(id)?(old&&id!=='artificer'?Math.floor(classLevels[id]/2):Math.ceil(classLevels[id]/2)):classLevels[id]))
  const slots=spellcasting.length>1?FULL_SLOTS[clamp(casterLevel,0,20)]:trimSlots(spellcasting[0]?.[1]?.slots)
  const pact = progressions.warlock?.pactSlots?{count:progressions.warlock.pactSlots,level:progressions.warlock.pactLevel??1}:undefined
  const resources:Feature[] = []
  for(const [id, number] of Object.entries(classLevels)){
    const cls=catalog.classes.find(entry=>entry.id===id)!
    const pb=progressions[id]
    const named:Record<string,string>={rage:'Ярость',rages:'Ярость',rageDamage:'Урон ярости',sneakAttack:'Скрытая атака',bardicDie:'Кость вдохновения',channelDivinity:'Божественный канал',sorceryPoints:'Очки чародейства',focusPoints:'Очки сосредоточения',secondWind:'Второе дыхание',wildShape:'Дикий облик',favoredEnemy:'Метка охотника',indomitable:'Несгибаемый',layOnHands:'Наложение рук',martialArts:'Кость боевых искусств',ki:'Очки ци'}
    for(const [key,value] of Object.entries(pb??{}))if(value&&named[key]&&key!=='layOnHands'&&key!=='sneakAttack')resources.push({name:named[key]+' · '+value,source:cls.name,detail:resourceRecovery(id,key,old,number)})
    if(id==='paladin')resources.push({name:'Наложение рук · '+number*5+' хитов',source:cls.name,detail:'Восстанавливается после долгого отдыха.'})
    if(id==='bard')resources.push({name:'Вдохновение барда · '+Math.max(1,modifier(values.cha))+' использ.',source:cls.name,detail:number>=5?'Восстанавливается после короткого или долгого отдыха.':'Восстанавливается после долгого отдыха.'})
    if(id==='rogue')resources.push({name:'Скрытая атака · '+Math.ceil(number/2)+'d6',source:cls.name})
    if(id==='pugilist'){
      const level=pugilist24.progression[number-1]
      if(selectedSubclasses.pugilist?.id==='street-saint')resources.push({name:'Возложение рук · '+number*3+' хитов',source:'Святой улиц',detail:'Резерв восстанавливается после долгого отдыха; 5 хитов можно потратить на снятие отравления.'})
      if(level.moxie)resources.push({name:'Очки удали · '+level.moxie,source:cls.name,detail:'Восстанавливаются после короткого или продолжительного отдыха.'})
      resources.push({name:'Кость кулачного боя · '+level.die,source:cls.name,detail:'При соблюдении условий умения «Кулачный бой» отметьте подходящее оружие в руках в настройках инвентаря.'})
      features.push({name:'Кулачник: эффекты вручную',source:cls.name,detail:'Проверяйте условия кулачного оружия, временные эффекты и числовые эффекты подкласса: они не рассчитываются автоматически.'})
    }
  }
  features.push(...resources)
  const inventory = new Map<string,Gear>()
  const journalTotals = progressionTotals(draft.progression)
  for(const item of draft.bonusGear)if(!item.id.startsWith('custom-')&&!catalog.items.some(card=>card.id===item.id)){
    issues.push({step:target+1,message:'В выбранных материалах нет предмета «'+(item.name??item.id)+'»'})
  }
  for(const item of [...items,...draft.bonusGear,...journalTotals.items]) {
    if(item.quantity<=0)continue
    const recent=inventory.get(item.id)
    inventory.set(item.id,{...recent,...item,quantity:item.quantity+(recent?.quantity??0)})
  }
  const progressionValues = {...values}
  const completedLevel = hpDice.length
  const proficiency = 2+Math.floor((Math.max(1,completedLevel)-1)/4)
  const giantGift = bonusFeatures.get('giant-gift')
  if(giantGift&&species)features.push({name:'Дар великана',source:species.name,url:species.url,detail:giantGifts[giantGift]+' Использований за долгий отдых: '+proficiency+'.'})
  const activeItems = new Set(draft.activeMagic)
  const itemEffects: Record<string, ItemEffectState> = {}
  const catalogItems = new Map(catalog.items.map(item=>[item.id,item]))
  const canCast = magic.size>0 || spellcasting.length>0 || !!pact
  const arcane = ['wizard','warlock','sorcerer'].some(id=>classLevels[id])
  for(const id of inventory.keys()){
    const item = catalogItems.get(id)
    const effect = itemEffectFor(id)
    if(!item||!effect)continue
    const baseIds = effect.weapon?.bases ?? effect.armor?.bases ?? []
    const bases = baseIds.flatMap(baseId=>catalogItems.get(baseId)??[])
    const base = bases.length===1 ? bases[0] : bases.find(option=>option.id===draft.magicItemBases?.[id])
    const chosenBonus = draft.magicItemBonuses?.[id]
    const spellBonus = effect.spell?.bonus==='choice' ? (chosenBonus===1||chosenBonus===2||chosenBonus===3?chosenBonus:0) : effect.spell?.bonus??0
    const ignoresItemRequirements = old && (classLevels.artificer??0)>=14
    const requirement = ignoresItemRequirements ? undefined
      : effect.requires==='warlock'&&!classLevels.warlock?'Требуется уровень колдуна.'
      : effect.requires==='arcane'&&!arcane?'Требуется уровень волшебника, колдуна или чародея.'
      : effect.requires==='caster'&&!canCast?'Требуется способность сотворять заклинания.'
      : effect.requires==='dwarf'&&species?.id!=='dwarf'&&!(inventory.has('belt-of-dwarvenkind')&&activeItems.has('belt-of-dwarvenkind'))?'Требуется вид дварфа или настройка на Пояс дварфов.'
      : undefined
    if(requirement&&activeItems.has(id))issues.push({step:target+1,message:itemLabel(item)+': '+requirement})
    const reason = requirement ?? (baseIds.length&&!base?'Выберите базовый тип предмета.':undefined)
      ?? (item.attunement&&!activeItems.has(id)?'Отметьте настройку и использование предмета.':undefined)
      ?? (effect.spell?.bonus==='choice'&&!spellBonus?'Выберите величину магического бонуса.':undefined)
    itemEffects[id] = {item,effect,bases,base,spellBonus,canAttune:!requirement,reason}
  }
  const registeredEffects = Object.values(itemEffects)
  const focusedFamilies = new Set<string>()
  for(const entry of [...registeredEffects].sort((a,b)=>b.spellBonus-a.spellBonus)){
    const family=entry.effect.spell?.family
    if(!family||!entry.canAttune||!activeItems.has(entry.item.id))continue
    if(focusedFamilies.has(family)){
      entry.canAttune=false
      entry.reason='Учтена настройка на другую разновидность этого предмета.'
    }else focusedFamilies.add(family)
  }
  const appliedItems = registeredEffects.filter(item=>!item.reason)
  const shield=inventory.has('shield')&&draft.shield
  let freeHands=shield?1:2
  for(const entry of appliedItems){
    if(entry.effect.spell)entry.holdReason='Отметьте, что держите предмет в руке.'
  }
  for(const id of new Set(draft.heldMagic)){
    const entry=itemEffects[id]
    if(!entry||entry.reason||!entry.effect.spell)continue
    if(freeHands>0){
      freeHands--
      entry.holdReason=undefined
    }else{
      entry.holdReason='Нет свободной руки для этого предмета.'
      issues.push({step:target+1,message:itemLabel(entry.item)+': '+entry.holdReason})
    }
  }
  const focusItems=appliedItems.filter(item=>item.effect.spell&&!item.holdReason)
  const dwarvenBelt=appliedItems.find(({item})=>item.id==='belt-of-dwarvenkind')
  if(dwarvenBelt){
    values.con+=Math.min(dwarvenBelt.effect.constitution??0,Math.max(0,20-values.con))
    languages.add('Дварфский')
    if(!['dwarf','duergar','dwarf-duergar'].includes(species?.id??''))features.push({name:'Тёмное зрение 60 фт. и сопротивление яду',source:itemLabel(dwarvenBelt.item)})
  }
  const healthAmulet=inventory.has('amulet-of-health')&&!!draft.activeMagic?.includes('amulet-of-health')
  const intellectHeadband=inventory.has('headband-of-intellect')&&!!draft.activeMagic?.includes('headband-of-intellect')
  const ogreGauntlets=inventory.has('gauntlets-of-ogre-power')&&!!draft.activeMagic?.includes('gauntlets-of-ogre-power')
  const activeGiantBelts=Object.keys(giantStrengthBelts).filter(id=>inventory.has(id)&&draft.activeMagic?.includes(id))
  const genericGiantBeltScore=inventory.has('belt-of-giant-strength')&&draft.activeMagic?.includes('belt-of-giant-strength')&&Object.hasOwn(giantStrengthBelts,draft.giantBeltVariant??'')?giantStrengthBelts[draft.giantBeltVariant!]:0
  if(healthAmulet)values.con=Math.max(values.con,19)
  if(intellectHeadband)values.int=Math.max(values.int,19)
  if(ogreGauntlets)values.str=Math.max(values.str,19)
  for(const id of activeGiantBelts)values.str=Math.max(values.str,giantStrengthBelts[id])
  if(genericGiantBeltScore)values.str=Math.max(values.str,genericGiantBeltScore)
  const mods=statsMap(abilities.map(id=>modifier(values[id])))
  const protectionRing=inventory.has('ring-of-protection')&&!!draft.activeMagic?.includes('ring-of-protection')
  const protectionCloak=inventory.has('cloak-of-protection')&&!!draft.activeMagic?.includes('cloak-of-protection')
  const protectionBonus=Number(protectionRing)+Number(protectionCloak)+sum(focusItems.map(({effect})=>effect.defense??0))
  const luckstone=['stone-of-good-luck-luckstone','stone-of-good-luck'].some(id=>inventory.has(id)&&!!draft.activeMagic?.includes(id))
  const eyesOfDeceit=!old&&inventory.has('eyes-of-deceit')&&!!draft.activeMagic?.includes('eyes-of-deceit')
  const stridingBoots=inventory.has('boots-of-striding-and-springing')&&!!draft.activeMagic?.includes('boots-of-striding-and-springing')
  const swimmingRing=inventory.has('ring-of-swimming')&&!!draft.activeMagic?.includes('ring-of-swimming')
  const elvenBoots=inventory.has('boots-of-elvenkind')&&!!draft.activeMagic?.includes('boots-of-elvenkind')
  const elvenCloak=inventory.has('cloak-of-elvenkind')&&!!draft.activeMagic?.includes('cloak-of-elvenkind')
  const attunedItems=[...activeItems].filter(id=>inventory.has(id)&&catalogItems.get(id)?.attunement&&itemEffects[id]?.canAttune!==false)
  const attunementCount=attunedItems.length
  const artificerLevel=classLevels.artificer??0
  const attunementLimit=artificerLevel>=18?6:artificerLevel>=14?5:artificerLevel>=10?4:3
  if(attunementCount>attunementLimit)issues.push({step:target+1,message:'Превышен лимит настройки: отмечено '+attunementCount+' из '+attunementLimit+'. Снимите лишние отметки.'})
  if(arcaneShots.length){
    const level=classLevels.fighter??0
    const die=level>=18?12:level>=15?10:level>=10?8:6
    features.push({name:'Чародейный выстрел · '+Math.max(1,mods.int)+' использ.',source:'Чародейный стрелок',detail:'Кость выстрела: к'+die+'. Сл спасброска: '+(8+mods.int+proficiency)+'. Использования восстанавливаются после короткого или продолжительного отдыха.'})
    for(const id of arcaneShots){
      const shot=(arcaneShotsRu as Record<string,{name:string;detail:string}>)[id]
      if(shot)features.push({name:'Чародейный выстрел: '+shot.name,source:'Чародейный стрелок',detail:shot.detail})
    }
  }
  const withBase = ({item,base}:ItemEffectState):Item => ({...base!,id:item.id,name:item.name,ru:item.ru})
  const armorItems=[...catalog.items.filter(item=>item.kind==='armor'&&item.id!=='shield'&&inventory.has(item.id)),
    ...registeredEffects.filter(item=>item.effect.armor&&item.base).map(withBase)]
  const magicArmors:Record<string,{id:string;bonus:number;quantity:number}[]>={}
  for(const id of ['armor-1','armor-2','armor-3','armor-1-2-or-3']){
    const bonus=id==='armor-1-2-or-3'?draft.magicArmorBonuses?.[id]:Number(id.slice(-1)),targetId=draft.magicArmorTargets?.[id]
    if(!bonus||![1,2,3].includes(bonus))continue
    if(!targetId||!inventory.has(id)||itemEffects[targetId]?.effect.armor||!armorItems.some(item=>item.id===targetId))continue
    ;(magicArmors[targetId]??=[]).push({id,bonus,quantity:inventory.get(id)!.quantity})
  }
  for(const [id,variants] of Object.entries(magicArmors))if(sum(variants.map(variant=>variant.quantity))>(inventory.get(id)?.quantity??0))
    issues.push({step:target+1,message:'Для «'+itemLabel(armorItems.find(item=>item.id===id)!)+'» магических доспехов больше, чем экземпляров в инвентаре.'})
  const magicArmorVariantOf=(id:string)=>{
    const variants=magicArmors[id]??[],choice=draft.magicArmorChoices?.[id]
    const ordinary=(inventory.get(id)?.quantity??0)>sum(variants.map(variant=>variant.quantity))
    if(choice==='none'&&ordinary)return undefined
    const chosen=variants.find(variant=>variant.id===choice)
    return chosen??[...variants].sort((a,b)=>b.bonus-a.bonus)[0]
  }
  const magicArmorBonusOf=(id:string)=>magicArmorVariantOf(id)?.bonus??(!itemEffects[id]?.reason?itemEffects[id]?.effect.armor?.bonus??0:0)
  const armorTrained=(item:Item)=>profs.has(item.category??'')||!!itemEffects[item.id]?.effect.armor?.training
  const bracersDefense=inventory.has('bracers-of-defense')&&!!draft.activeMagic?.includes('bracers-of-defense')
  const magicShieldId=/^shield-(?:[123]|1-2-or-3)$/.test(draft.magicShield??'')&&inventory.has(draft.magicShield!)?draft.magicShield:undefined
  const chosenShieldBonus=magicShieldId==='shield-1-2-or-3'?draft.magicShieldChoice:Number(magicShieldId?.slice(-1))
  const magicShieldBonus=shield&&(old||profs.has('shield'))&&chosenShieldBonus&&[1,2,3].includes(chosenShieldBonus)?chosenShieldBonus:0
  const acWithShield=shield&&(old||profs.has('shield'))?2+magicShieldBonus:0
  const unarmored=[10+mods.dex]
  const firstUnarmored=Object.keys(classLevels).find(id=>id==='barbarian'||id==='monk')
  if(classLevels.barbarian&&(!old||firstUnarmored==='barbarian'))unarmored.push(10+mods.dex+mods.con)
  if(classLevels.pugilist&&!shield)unarmored.push(12+mods.con)
  if(classLevels.monk&&!shield&&(!old||firstUnarmored==='monk'))unarmored.push(10+mods.dex+mods.wis)
  if(classLevels.sorcerer&&srdSubclass('sorcerer'))unarmored.push((old?13:10+mods.cha)+mods.dex)
  if(!old&&classLevels.bard&&!shield&&selectedSubclasses.bard?.id==='dance')unarmored.push(10+mods.dex+mods.cha)
  const acOf=(id:string)=>{
    const item=armorItems.find(object=>object.id===id)
    if(!item)return Math.max(...unarmored)+acWithShield+(bracersDefense&&!shield?2:0)
    const base=Number(item.ac)+(item.category==='light'?mods.dex:item.category==='medium'?Math.min(2,mods.dex):0)
    const armorBase=classLevels.pugilist&&!shield&&item.category==='light'?Math.max(base,12+mods.con):base
    return armorBase+acWithShield+Number(styles.has('defense'))+magicArmorBonusOf(id)
  }
  const armorId=draft.armor==='auto'?[...armorItems.filter(armorTrained).map(entry=>entry.id),'none'].sort((a,b)=>acOf(b)-acOf(a))[0]:draft.armor
  for(const entry of registeredEffects){
    if(entry.effect.armor&&!entry.reason&&entry.item.id!==armorId)entry.reason='Выберите этот доспех как надетый.'
  }
  if(armorId!=='none'&&!armorItems.some(item=>item.id===armorId))issues.push({step:target+1,message:'Выбранный доспех отсутствует в инвентаре'})
  const baseBalance=(gold+draft.bonusGold-draft.spentGold)*100
  const balanceCopper=(draft.progression?Math.round(baseBalance):baseBalance)+journalTotals.copper
  if(balanceCopper<0)issues.push({step:target+1,message:'Покупки превышают доступное золото'})
  if(!draft.name.trim())issues.push({step:target+1,message:'Укажите имя персонажа'})
  const clazz = classLevels
  const wornArmor=armorItems.find(item=>item.id===armorId)
  const pugilistFisticuffsActive=!!clazz.pugilist&&!!draft.pugilistFisticuffs&&!shield&&(!wornArmor||wornArmor.category==='light')
  const bracersDefenseActive=bracersDefense&&!wornArmor&&!shield
  const armorTrainingPenalty=(!!wornArmor&&!armorTrained(wornArmor))||(shield&&!profs.has('shield'))
  const armorDisadvantage=(ability:Ability)=>armorTrainingPenalty&&(ability==='str'||ability==='dex')
  const roving=!old&&clazz.ranger>=6
  if(wornArmor?.category!=='heavy'){
    if(clazz.barbarian>=5)speed+=10
    if(roving)speed+=10
  }
  if(clazz.monk>=2&&!wornArmor&&!shield)speed+=clazz.monk>=18?30:10+5*Math.floor((clazz.monk-2)/4)
  if(wornArmor?.strength&&values.str<wornArmor.strength&&!(old&&species?.id==='dwarf')&&!stridingBoots)speed=Math.max(0,speed-10)
  const attacks:Attack[]=[]
  const magicWeapons:Record<string,{id:string;bonus:number;quantity:number}[]>={}
  for(const id of ['weapon-1','weapon-2','weapon-3','weapon-1-2-or-3']){
    const bonus=id==='weapon-1-2-or-3'?draft.magicWeaponBonuses?.[id]:Number(id.slice(-1)),targetId=draft.magicWeaponTargets?.[id]
    if(!bonus||![1,2,3].includes(bonus))continue
    if(!targetId||!inventory.has(id)||!inventory.has(targetId)||!catalog.items.some(item=>item.id===targetId&&item.kind==='weapon'&&item.id!=='unarmed'))continue
    ;(magicWeapons[targetId]??=[]).push({id,bonus,quantity:inventory.get(id)!.quantity})
  }
  const weapons=[...catalog.items.filter(item=>item.kind==='weapon'&&(item.id==='unarmed'||inventory.has(item.id))),
    ...registeredEffects.filter(item=>item.effect.weapon&&item.base).map(withBase)]
  for(const item of weapons) {
    const named = itemEffects[item.id]
    const weaponEffect = !named?.reason ? named?.effect.weapon : undefined
    const baseId = named?.base?.id??item.id
    const props = (Array.isArray(item.properties)?item.properties.join(', '):item.properties??'')+(weaponEffect?.finesse?', Finesse':'')
    const ranged = !!item.category?.includes('ranged')
    const monkWeapon=!!clazz.monk&&!wornArmor&&!shield&&(baseId==='unarmed'||(old?(baseId==='shortsword'||!!item.category?.startsWith('simple')&&!item.category.includes('ranged')&&!/Heavy|Two-Handed/.test(props)):weaponProficient(new Set(['monk']),baseId,item.category,props)))
    const attackMod=props.includes('Finesse')||monkWeapon?Math.max(mods.str,mods.dex):ranged?mods.dex:mods.str
    const attackAbility:Ability=(props.includes('Finesse')||monkWeapon?(mods.dex>mods.str?'dex':'str'):ranged?'dex':'str')
    const known=weaponProficient(profs,baseId,item.category,props)||monkWeapon||!!weaponEffect?.finesse&&weaponProficient(profs,'shortsword','martial','Light, Finesse')
    const defaultDie=item.id==='unarmed'&&styles.has('unarmed-fighting')?'1d6':(item.damage??'1').split(' ')[0]
    const normalDie=monkWeapon?monkDamage(clazz.monk,old,defaultDie):defaultDie
    const pugilistWeapon=pugilistFisticuffsActive&&(item.id==='unarmed'||!!item.category?.startsWith('simple')&&!ranged)
    const pugilistDie=pugilistWeapon?pugilist24.progression[clazz.pugilist-1].die.replace('к','d'):undefined
    const dieAverage=(die:string)=>{const match=die.match(/^(\d+)d(\d+)$/);return match?Number(match[1])*(Number(match[2])+1)/2:Number(die)||0}
    const damageDie=pugilistDie&&dieAverage(pugilistDie)>dieAverage(normalDie)?pugilistDie:normalDie
    const variants=magicWeapons[item.id]??[]
    const magicQuantity=sum(variants.map(variant=>variant.quantity))
    const quantity=inventory.get(item.id)?.quantity??0
    if(magicQuantity>quantity)issues.push({step:target+1,message:'Для «'+itemLabel(item)+'» магического оружия больше, чем экземпляров в инвентаре.'})
    const bonuses=[...(item.id==='unarmed'||quantity>magicQuantity||!variants.length?[weaponEffect?.bonus??0]:[]),...new Set(variants.map(variant=>variant.bonus))]
    const critical=Math.min(weaponEffect?.critical??20,srdSubclass('fighter')&&clazz.fighter>=3?(clazz.fighter>=15?18:19):20,
      !old&&item.id==='unarmed'&&clazz.pugilist>=3&&selectedSubclasses.pugilist?.id==='sweet-science'?19:20)
    const heavyPenalty=!old&&/\bheavy\b/i.test(props)&&(ranged?values.dex:values.str)<13
    for(const magicBonus of bonuses){
    const damageBonus=attackMod+magicBonus+ (styles.has('dueling')&&!ranged&&!props.includes('Two-Handed')&&item.id!=='unarmed'?2:0)
    attacks.push({id:item.id,name:itemLabel(item)+(magicBonus&&!named?' +'+magicBonus:''),bonus:attackMod+magicBonus+(known?proficiency:0)+(ranged&&styles.has('archery')?2:0),damage:damageDie+(damageBonus?' '+sign(damageBonus):''),ability:attackAbility,proficient:known,disadvantage:armorDisadvantage(attackAbility)||heavyPenalty,detail:[magicBonus?'магическое оружие +'+magicBonus:undefined,weaponEffect?.damageType==='radiant'?'Урон излучением':undefined,weaponEffect?.onHitDamage?'Дополнительно при попадании: '+weaponEffect.onHitDamage.roll+' некротического урона':undefined,pugilistWeapon?'кулачный бой':undefined,ranged?'Дальнобойное':undefined,
      critical<20?'Критическое попадание: '+critical+'–20':undefined,
      armorDisadvantage(attackAbility)?'Помеха от доспеха без тренированности':undefined,
      !old&&!known?'Нет владения оружием: бонус мастерства не добавляется':undefined,
      heavyPenalty?'Помеха атаке: '+(ranged?'Ловкость':'Сила')+' ниже 13':undefined,
      props.includes('Thrown')&&styles.has('thrown-weapon-fighting')?'+2 к урону при броске':undefined,
      item.id==='unarmed'&&styles.has('unarmed-fighting')?'1к8 урона без оружия и щита':undefined,
      [...masteries.values()].some(list=>list.includes(baseId))?masteryLabel(item.mastery):undefined].filter(Boolean).join(' · ')})
    }
  }
  if(pugilistFisticuffsActive){
    const die=pugilist24.progression[clazz.pugilist-1].die.replace('к','d')
    const trained=profs.has('improvised')
    attacks.push({id:'improvised',name:'Импровизированное оружие',bonus:mods.str+(trained?proficiency:0),damage:die+(mods.str?' '+sign(mods.str):''),ability:'str',proficient:trained,
      detail:['Рукопашная атака','Ослабляющее','Тип урона определяет мастер',!trained?'Нет владения оружием: бонус мастерства не добавляется':undefined].filter(Boolean).join(' · ')})
  }
  const skills = skillIds.map(id=>{
    const clValue=Number(bonusFeatures.get('divine-order')==='thaumaturge'&&['arcana','religion'].includes(id))*Math.max(1,mods.wis)
    const drValue=Number(bonusFeatures.get('primal-order')==='magician'&&['arcana','nature'].includes(id))*Math.max(1,mods.wis)
    const disadvantage=armorDisadvantage(skillAbility[id])||id==='stealth'&&!!wornArmor&&(wornArmor.referenceStats?.stealth===true||wornArmor.referenceStats?.stealth==='Disadvantage')
    const advantage=id==='stealth'&&(elvenBoots||elvenCloak)||!old&&id==='athletics'&&srdSubclass('fighter')&&clazz.fighter>=3
    const jackOfAllTrades=clazz.bard>=2?Math.floor(proficiency/2):0
    const remarkableAthlete=old&&srdSubclass('fighter')&&clazz.fighter>=7&&['str','dex','con'].includes(skillAbility[id])?Math.ceil(proficiency/2):0
    const halfProficiency=Math.max(jackOfAllTrades,remarkableAthlete)
    return {id,name:skillNames[id],value:mods[skillAbility[id]]+(expert.has(id)?2*proficiency:skillSet.has(id)?proficiency:halfProficiency)+clValue+drValue+Number(luckstone)+(id==='deception'&&eyesOfDeceit?5:0)+(id==='intimidation'&&!old&&clazz.pugilist>=3&&selectedSubclasses.pugilist?.id==='piss-and-vinegar'?Math.max(1,mods.str):0),proficient:skillSet.has(id),expert:expert.has(id),advantage,disadvantage}
  })
  const magicSources:MagicSource[]=[...magic].filter(([,book])=>book.spells.size).map(([source,book])=>{
    const applicable=focusItems.filter(({effect})=>!effect.spell?.source||effect.spell.source===source)
    const dcBonus=sum(applicable.filter(({effect})=>effect.spell?.dc).map(item=>item.spellBonus))
    const attackBonus=sum(applicable.map(item=>item.spellBonus))
    return {id:source,name:book.name,ability:book.ability,dc:8+mods[book.ability]+proficiency+dcBonus,attack:mods[book.ability]+proficiency+attackBonus,
      spells:[...book.spells].map(([id,status])=>({spell:catalog.spells.find(spell=>spell.id===id)!,status})).sort((a,b)=>a.spell.level-b.spell.level||spellLabel(a.spell).localeCompare(spellLabel(b.spell),'ru'))}
  })
  const initiate = featIds.has('alert')
  const durableBase = (species?.id==='dwarf'?1:species?.reference?.hpPerLevel??0)*sum(Object.values(clazz))
  const itemHp=sum(registeredEffects.filter(({item,canAttune})=>canAttune&&activeItems.has(item.id)).map(({effect})=>effect.hpPerLevel??0))*completedLevel
  const hp=Math.max(0,(custom?.hp??0)+2*completedLevel*Number(featIds.has('tough'))+sum(hpDice.map(die=>Math.max(1,die+mods.con)))+durableBase+(clazz.sorcerer&&srdSubclass('sorcerer')?clazz.sorcerer:0)+40*Number(!old&&featIds.has('boon-of-fortitude'))+itemHp)
  speed=Math.max(stridingBoots?30:0,speed+(custom?.speed??0)+(featIds.has('mobile')||featIds.has('speedy')?10:0)+30*Number(!old&&featIds.has('boon-of-speed')))
  if(bonusFeatures.has('breath'))features.push({name:'Оружие дыхания · '+bonusFeatures.get('breath'),source:species?.name??'Вид',url:species?.url,
    detail:breathDetails(old,draft.origin.lineage?.[0],completedLevel,8+mods.con+proficiency,proficiency)})
  const maneuverAbility=bonusFeatures.get('maneuver-stat') as Ability|undefined
  if(maneuverAbility)features.push({name:'Сл боевых приёмов · '+(8+mods[maneuverAbility]+proficiency),source:subclasses.fighter})
  if(custom?.features.trim())features.push({name:'Дополнительные правила кампании',source:'Вручную',detail:custom.features.trim()})
  const aura=clazz.paladin>=6?Math.max(1,mods.cha):0
  if(aura)features.push({name:'Аура защиты · '+sign(aura)+' к спасброскам',source:'Паладин',detail:'Действует, пока паладин в сознании.'})
  return {
    name:draft.name.trim()||'Безымянный герой',catalog,edition:draft.edition,level:target,completedLevel,issues,choices,gained,classLevels,subclasses,
    species,background,lineage:bonusFeatures.get('lineage'),size,values,baseValues,originValues,progressionValues,mods,proficiency,experience:XP[target-1], hp,hitDice,armor:Math.max(0,acOf(armorId)+(custom?.ac??0)+protectionBonus),
    armorId,armorItems,magicArmors,magicArmorWornId:magicArmorVariantOf(armorId)?.id,magicArmorBonus:magicArmorBonusOf(armorId),shieldEquipped:shield,shieldBonus:acWithShield,magicShieldId,magicShieldBonus,armorTrainingPenalty,pugilistFisticuffsActive,landDefense:!old&&clazz.druid>=10&&srdSubclass('druid')?landResistance24[bonusFeatures.get('circle-land')??'']?.name:undefined,initiative:mods.dex+(custom?.initiative??0)+(initiate?old?5:proficiency:0)+Math.max(old&&clazz.bard>=2?Math.floor(proficiency/2):0,old&&srdSubclass('fighter')&&clazz.fighter>=7?Math.ceil(proficiency/2):0)+Number(luckstone),initiativeAdvantage:(!old&&srdSubclass('fighter')&&clazz.fighter>=3)||clazz.barbarian>=7,
    speed,climbSpeed:roving||!old&&featIds.has('athlete')?speed:0,swimSpeed:Math.max(roving?speed:0,swimmingRing?40:0),initiativeDisadvantage:armorDisadvantage('dex'),passive:10+(skills.find(skill=>skill.id==='perception')?.value??mods.wis)+(old&&featIds.has('observant')?5:0), skills,
    saves:abilities.map(id=>({id,name:abilityName[id],proficient:saves.has(id),advantage:(clazz.pugilist??0)>=14&&(['str','dex','con'] as Ability[]).includes(id),disadvantage:armorDisadvantage(id),value:mods[id]+(saves.has(id)?proficiency:0)+aura+protectionBonus+Number(luckstone)})),protectionRing,protectionCloak,luckstone,eyesOfDeceit,stridingBoots,swimmingRing,elvenBoots,elvenCloak,healthAmulet,intellectHeadband,ogreGauntlets,activeGiantBelts,genericGiantBeltScore,bracersDefense,bracersDefenseActive,attunedItems,attunementCount,attunementLimit,itemEffects,resources,
    profs:[...profs].map(id=>equipmentProfs[id]??(catalog.items.find(item=>item.id===id)?.name??id)),tools:[...tools,...(custom?.proficiencies.split(/[,\n]/).map(x=>x.trim()).filter(Boolean)??[])],languages:[...languages],
    features,items:[...inventory.values()].map(entry=>({...entry,name:entry.name??packageLabel(entry.id,catalog)})),gold:Math.max(0,balanceCopper/100), slots,pact,magic:magicSources,magicWeapons,attacks,ready:issues.length===0,
  }
}
export type Sheet = ReturnType<typeof derive>

function speciesAncestorOptions(){
  return catalogs['2014'].species.find(option=>option.id==='dragonborn')?.lineages??[]
}
function weaponProficient(profs:Set<string>,id:string,category?:string,raw?:string|string[]){
  const props=Array.isArray(raw)?raw.join(', '):raw??''
  return id==='unarmed'||profs.has(id)||!!category&&(
    profs.has(category.split(' ')[0]) ||
    (profs.has('rogue')&&category.startsWith('martial')&&/Finesse|Light/.test(props)) ||
    (profs.has('monk')&&(category.startsWith('simple')&&!category.includes('ranged')&&!/Heavy|Two-Handed/.test(props)||category.startsWith('martial')&&props.includes('Light')))
  )
}
function monkDamage(level:number,old:boolean,damage:string){
  const die=old?level>=17?10:level>=11?8:level>=5?6:4:level>=17?12:level>=11?10:level>=5?8:6
  return die>=(Number(damage.match(/d(\d+)/)?.[1])||0)?'1d'+die:damage
}
function resourceRecovery(id:string,key:string,old:boolean,level:number){
  if(['focusPoints','ki'].includes(key)||old&&key==='channelDivinity')return 'Восстанавливается после короткого или долгого отдыха по правилам класса.'
  if(key==='channelDivinity')return '1 использование после короткого отдыха, все после долгого.'
  if(key==='rage'||key==='rages')return old?'Восстанавливается после долгого отдыха.':'1 использование после короткого отдыха, все после долгого.'
  if(key==='wildShape')return old?'Восстанавливается после короткого или долгого отдыха.':'1 использование после короткого отдыха, все после долгого.'
  if(key==='secondWind')return '1 использование после короткого отдыха, все после долгого.'
  if(['sorceryPoints','indomitable','layOnHands','favoredEnemy'].includes(key))return 'Восстанавливается после долгого отдыха.'
  return undefined
}

const giantGifts:Record<string,string> = {
  cloud:'Телепортация на 30 фт. бонусным действием.', fire:'При попадании добавьте 1к10 огнём.',
  frost:'При попадании добавьте 1к6 холодом и замедлите цель на 10 фт. до начала своего следующего хода.',
  hill:'При попадании можно сбить с ног цель большого размера или меньше.',
  stone:'Реакцией уменьшите полученный урон на 1к12 + модификатор Телосложения.',
  storm:'Реакцией нанесите 1к8 звуком существу в 60 фт., нанёсшему вам урон.',
}
function breathDetails(old:boolean,lineage:string|undefined,level:number,dc:number,pb:number) {
  const dice=old?(level>=16?5:level>=11?4:level>=6?3:2)+'к6':(level>=17?4:level>=11?3:level>=5?2:1)+'к10'
  const line=old&&['black','blue','brass','bronze','copper'].includes(lineage??'')
  const area=old?(line?'Линия 30 × 5 фт.':'Конус 15 фт.'):'Конус 15 фт. или линия 30 × 5 фт.'
  const save=old&&['green','silver','white'].includes(lineage??'')?'Телосложение':'Ловкость'
  return [area,dice+' урона. Спасбросок — '+save+' Сл '+dc+', половина урона при успехе.',
    old?'Одно применение за короткий или долгий отдых.':pb+' применений за долгий отдых. Заменяет одну атаку.'].join(' ')
}
const maneuvers = [
  ['commanders-strike','Командирский удар'],['disarming-attack','Обезоруживающая атака'],['distracting-strike','Отвлекающий удар'],
  ['evasive-footwork','Уклончивый манёвр'],['feinting-attack','Обманная атака'],['goading-attack','Провоцирующая атака'],
  ['lunging-attack','Атака с выпадом'],['maneuvering-attack','Маневрирующая атака'],['menacing-attack','Угрожающая атака'],
  ['parry','Парирование'],['precision-attack','Точная атака'],['pushing-attack','Толкающая атака'],
  ['rally','Сплочение'],['riposte','Ответный удар'],['sweeping-attack','Размашистая атака'],['trip-attack','Сбивающая атака'],
  ['ambush','Засада'],['commanding-presence','Командирский напор'],['bait-and-switch','Подмена'],['tactical-assessment','Тактическая оценка'],
].map(([id,name])=>opt(id,name))

function damageCantrip(id:string,catalog:Catalog) {
  const spell=catalog.spells.find(spell=>spell.id===id)
  return !!spell && spell.level===0 && (spell.dealsDamage??(/damage/i.test(spell.text??'')||['eldritch-blast','booming-blade','green-flame-blade','sword-burst','lightning-lure','toll-the-dead','mind-sliver','thunderclap'].includes(id)))
}
function invocationCantrip(invocation:string,id:string,catalog:Catalog) {
  if (!damageCantrip(id,catalog)) return false
  const spell=catalog.spells.find(entry=>entry.id===id)!
  if (invocation==='eldritch-spear') {
    const range=spell.range??spell.text?.match(/\bRange:\s*(.*?)\s+Components?:/i)?.[1]
    if (range && /^(?:touch|self|касание|на себя)(?:\s|$|\()/i.test(range)) return false
    const distance=range?.match(/^(\d+)\s*(?:feet|foot|ft\.?|фут|фт\.?)/i)
    if (distance && Number(distance[1])<10) return false
  }
  if (invocation==='repelling-blast' && (spell.attackRoll===false || spell.attackRoll===undefined && spell.text && !/(?:spell attack|attack roll|attack with)/i.test(spell.text))) return false
  return true
}
const invocationGrants:Record<string,{id:string;status:string}> = {
  'armor-of-shadows':{id:'mage-armor',status:'По желанию'},
  'ascendant-step':{id:'levitate',status:'По желанию'},
  'beast-speech':{id:'speak-with-animals',status:'По желанию'},
  'eldritch-sight':{id:'detect-magic',status:'По желанию'},
  'fiendish-vigor':{id:'false-life',status:'По желанию'},
  'gift-of-the-depths':{id:'water-breathing',status:'1/долгий отдых'},
  'mask-of-many-faces':{id:'disguise-self',status:'По желанию'},
  'master-of-myriad-forms':{id:'alter-self',status:'По желанию'},
  'misty-visions':{id:'silent-image',status:'По желанию'},
  'otherworldly-leap':{id:'jump',status:'По желанию'},
  'visions-of-distant-realms':{id:'arcane-eye',status:'По желанию'},
  'whispers-of-the-grave':{id:'speak-with-dead',status:'По желанию'},
}
const styleEffect:Record<string,string> = {
  archery:'+2 к броскам атаки дальнобойным оружием.',
  defense:'+1 к классу доспеха, пока надет доспех.',
  dueling:'+2 к урону рукопашным оружием в одной руке, когда в другой руке нет оружия.',
  'great-weapon-fighting':'При атаке двуручным или универсальным оружием в обеих руках можно перебросить 1 и 2 на костях урона.',
  protection:'Реакцией со щитом наложите помеху на атаку по союзнику в 5 фт. от вас.',
  'two-weapon-fighting':'Модификатор характеристики применяется к урону дополнительной атаки лёгким оружием.',
  'blind-fighting':'Слепое зрение на 10 футов.',
  interception:'Реакцией уменьшите урон, нанесённый союзнику в 5 фт., на 1к10 + бонус мастерства.',
  'thrown-weapon-fighting':'+2 к урону дальнобойной атаки метательным оружием.',
  'unarmed-fighting':'Безоружный удар наносит 1к6 + модификатор Силы. Без оружия и щита используйте 1к8.',
  'superior-technique':'Вы получаете 1 боевой приём и 1 кость превосходства к6 (восстанавливается в короткий или долгий отдых).',
  'blessed-warrior':'Вы знаете два заговора из списка жреца (характеристика — Харизма).',
  'druidic-warrior':'Вы знаете два заговора из списка друида (характеристика — Мудрость).',
}
const ancestryFeats:Record<string,string[]> = {
  'elven-accuracy':['elf','half-elf'], 'dragon-fear':['dragonborn'], 'dragon-hide':['dragonborn'],
  'revenant-blade':['elf'], 'dwarven-fortitude':['dwarf'], 'infernal-constitution':['tiefling'], 'flames-of-phlegethos':['tiefling'],
  'bountiful-luck':['halfling'], 'second-chance':['halfling'], 'prodigy':['human','half-elf','half-orc'],
  'drow-high-magic':['elf-drow','drow'], 'wood-elf-magic':['elf-wood','wood-elf'], 'fey-teleportation':['elf','high-elf'],
  'fade-away':['gnome'], 'svirfneblin-magic':['deep-gnome','svirfneblin'], 'orcish-fury':['half-orc'], 'squat-nimbleness':['dwarf','small'],
}
