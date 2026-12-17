import spells14 from './data/dndsu/spells2014.json'
import homebrew14 from './data/dndsu/spells2014-homebrew.json'
import spells24 from './data/dndsu/spells2024.json'
import spellAliases from './data/dndsu/spell-aliases.json'
import subclasses14 from './data/dndsu/subclasses2014.json'
import subclasses24 from './data/dndsu/subclasses2024.json'
import origins14 from './data/dndsu/origins2014.json'
import origins24 from './data/dndsu/origins2024.json'
import items14 from './data/dndsu/items2014.json'
import items24 from './data/dndsu/items2024.json'
import artificer14 from './data/dndsu/artificer2014.json'
import artificer24 from './data/dndsu/artificer2024.json'
import extraClasses from './data/dndsu/classes-index.json'
import type { Ability, Edition, Option, Skill } from './catalog'

export type ContentMode = 'srd' | 'official' | 'all'
export type ReferenceEntry = {
  id:string; name:string; ru:string; url:string; source?:string; sourceGroup?:string; sourceId?:number;
  category?:string; kind?:string; edition?:Edition; group?:string; unofficial?:boolean; homebrew?:boolean; ua?:boolean; referenceOnly?:boolean
}
export type ReferenceSpell = ReferenceEntry & { level:number; classes:string[]; optionalClasses?:string[]; school?:string; ritual?:boolean; concentration?:boolean; subclassIds?:number[] }
export type SubclassFeature = { name:string; detail?:string; spellIds?:string[]; spellMode?:string }
export type ReferenceSubclass = ReferenceEntry & {
  classId:string; features?:Partial<Record<string,SubclassFeature[]>>; pageId?:number; subclassId?:number; dndsuId?:number; numericId?:number
}
export type ReferenceSpecies = ReferenceEntry & {
  speed?:number; size?:string; languageCount?:number; hpPerLevel?:number; profs?:string[]; skills?:Skill[]; skillCount?:number; featChoice?:boolean;
  abilityBoost?:{count:number;amount:number;exclude?:Ability[]}; abilityPatterns?:number[][]; innateSpells?:{id:string;level:number;ability:Ability}[]; traits?:string[]; bonuses?:Partial<Record<Ability,number>>; languages?:string[]; lineages?:Option[];
}
export type ReferenceBackground = ReferenceEntry & {
  skills?:Skill[]; skillChoices?:{count:number; options:Skill[] }; toolChoices?:{count:number; options:string[]}; languages?:string[]; scores?:Ability[]; feat?:string; featCategory?:string; tool?:string; tools?:string[]; gold?:number; cashGold?:number; items?:string[]; languageCount?:number; feature?:string; trait?:string;
}
export type ReferenceFeat = ReferenceEntry & { prerequisite?:string; minimumLevel?:number; abilityOptions?:Ability[]; requirementTags?:string[]; category?:string }
export type ReferenceItem = ReferenceEntry & { rarity?:string; attunement?:boolean; cost?:number|string; damage?:string; ac?:number|string; mastery?:string; properties?:string; category?:string }
type Origins = { species:ReferenceSpecies[]; backgrounds:ReferenceBackground[]; feats:ReferenceFeat[] }
type Reference = Origins & { spells:ReferenceSpell[]; subclasses:ReferenceSubclass[]; items:ReferenceItem[]; classes:ReferenceEntry[] }

export const normalizeName = (name:string) => name.toLowerCase().replace(/ё/g,'е').normalize('NFKD').replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export const subclassKey = (id:string,url:string) => id+'|'+url
export const subclassDetailId = (entry:ReferenceSubclass) =>
  entry.id==='default'||!entry.url ? entry.classId+':'+entry.id : subclassKey(entry.id,entry.url)
const extra = extraClasses as ReferenceEntry[]
const suffixes = /homebrew|\bhb\b|\bwow\b|\bsetting\b|неофициал|самодел|unearthed arcana|playtest|партн[её]р|partnered|third.party|warcraft|warlock.htmt|\bua\b|\bhtmt\b|обитель льда/i
export const isUnofficial = (entry:ReferenceEntry) => !!(entry.unofficial || entry.homebrew || entry.ua || /\/homebrew\//i.test(entry.url) ||
  suffixes.test([entry.source,entry.sourceGroup,entry.category,entry.group].join(' ')) || entry.id.startsWith('wow-'))
export const inMode = (entry:ReferenceEntry,mode:ContentMode) => mode==='all' || mode==='official'&&!isUnofficial(entry)

export const reference:Record<Edition,Reference> = {
  '2014':{...origins14 as Origins,spells:[...spells14,...homebrew14],subclasses:subclasses14 as ReferenceSubclass[],items:items14 as ReferenceItem[],classes:extra.filter(entry=>String(entry.edition)==='2014')},
  '2024':{...origins24 as Origins,spells:spells24,subclasses:subclasses24 as ReferenceSubclass[],items:items24 as ReferenceItem[],classes:extra.filter(entry=>String(entry.edition)==='2024')},
}
const aliases = spellAliases as Record<string,string>
const reverse = Object.fromEntries(Object.entries(aliases).map(([srd,ref])=>[ref,srd]))
export const spellIdFor = (id:string) => reverse[id]??id
export const referenceIdFor = (id:string) => aliases[id]??id
export const artificerRevision = artificer24
export const artificerLegacy = artificer14
const sourceTitles:Record<string,string> = {
  'Player\'s Handbook':'Книга игрока','Player\'s Handbook 2024':'Книга игрока (2024)','PH14':'Книга игрока (2014)','PH24':'Книга игрока (2024)',
  'Dungeon Master\'s Guide':'Руководство мастера','Dungeon Master\'s Guide 2024':'Руководство мастера (2024)','Dungeon Master Guide':'Руководство мастера',
  'Xanathar\'s Guide to Everything':'Руководство Ксанатара ко всему','XGE':'Руководство Ксанатара ко всему',
  'Tasha\'s Cauldron of Everything':'Котёл Таши со всякой всячиной','TCE':'Котёл Таши со всякой всячиной',
  'Mordenkainen Presents: Monsters of the Multiverse':'Морденкайнен представляет: Чудовища Мультивселенной','MPMM':'Морденкайнен представляет: Чудовища Мультивселенной',
  'Mordenkainen\'s Tome of Foes':'Фолиант Морденкайнена о врагах','MTF':'Фолиант Морденкайнена о врагах',
  'Volo\'s guide to monsters':'Руководство Воло по монстрам','Volo\'s Guide to Monsters':'Руководство Воло по монстрам','VGM':'Руководство Воло по монстрам',
  'Sword Coast Adventurer\'s Guide':'Путеводитель приключенца по Побережью Меча','SCAG':'Путеводитель приключенца по Побережью Меча',
  'Explorer\'s Guide to Wildemount':'Путеводитель исследователя по Уайлдмаунту','EGW':'Путеводитель исследователя по Уайлдмаунту',
  'Van Richten\'s Guide to Ravenloft':'Руководство ван Рихтена по Равенлофту','VRGR':'Руководство ван Рихтена по Равенлофту',
  'Fizban\'s Treasury of Dragons':'Сокровищница драконов Физбана','FTD':'Сокровищница драконов Физбана',
  'Bigby Presents: Glory of the Giants':'Бигби представляет: Слава великанов','BPGG':'Бигби представляет: Слава великанов',
  'Guildmasters\' guide to Ravnica':'Руководство мастера гильдий по Равнике','GGR':'Руководство мастера гильдий по Равнике',
  'Mythic Odysseys of Theros':'Мифические одиссеи Тероса','MOT':'Мифические одиссеи Тероса',
  'The Wild Beyond The Witchlight: A Feywild Adventure':'Дикая пустота за Ведьмовым светом: приключение в Стране фей','WBW':'Дикая пустота за Ведьмовым светом: приключение в Стране фей',
  'Storm King\'s Thunder':'Гром Короля бурь','SKT':'Гром Короля бурь',
  'Curse of Strahd':'Проклятие Страда','COS':'Проклятие Страда',
  'Tomb of Annihilation':'Гробница аннигиляции','TOA':'Гробница аннигиляции',
  'Waterdeep: Dungeon of the Mad Mage':'Глубоководье: Подземелье безумного мага','WDMM':'Глубоководье: Подземелье безумного мага',
  'Waterdeep: Dragon Heist':'Глубоководье: Драконий налёт','WDH':'Глубоководье: Драконий налёт',
  'Icewind Dale: Rime of the Frostmaiden':'Долина Ледяного Ветра: Иней Девы Льда','IDRotF':'Долина Ледяного Ветра: Иней Девы Льда',
  'Princes of the Apocalypse':'Принцы апокалипсиса','POA':'Принцы апокалипсиса',
  'Out of the Abyss':'Из Бездны',
  'Lost Mine of Phandelver':'Затерянные шахты Фанделвера',
  'Tales from the Yawning Portal':'Сказания Зияющего портала',
  'Baldur\'s Gate: Descent Into Avernus':'Врата Балдура: Нисхождение в Авернус','BGDA':'Врата Балдура: Нисхождение в Авернус',
  'Eberron: Rising from the Last War':'Эберрон: Восход из Последней войны',
  'Eberron: Forge of the Artificer':'Эберрон: Кузница артефактора','EFA':'Эберрон: Кузница артефактора',
  'Spelljammer: Adventures in Space':'Спеллджаммер: Приключения в космосе',
  'Dragonlance: Shadow of the Dragon Queen':'Dragonlance: Тень Королевы драконов',
  'Vecna: Eve of Ruin':'Векна: Канун разрушения',
  'The Book of Many Things':'Книга многих вещей','BMT':'Книга многих вещей',
  'Keys from the Golden Vault':'Ключи от Золотого хранилища',
  'Phandelver and Below: The Shattered Obelisk':'Фанделвер и ниже: Расколотый обелиск',
  'Journeys through the Radiant Citadel':'Путешествия по Сияющей цитадели',
  'Candlekeep Mysteries':'Тайны Свечного замка',
  'Ghosts of Saltmarsh':'Призраки Салтмарша','GOS':'Призраки Салтмарша',
  'Hoard of the Dragon Queen':'Клад Королевы драконов',
  'The Rise of Tiamat':'Восход Тиамат',
  'Forgotten Realms: Heroes of Faerun':'Забытые королевства: Герои Фаэруна','FRHoF':'Забытые королевства: Герои Фаэруна',
  'Forgotten Realms: Adventures in Faerun':'Забытые королевства: Приключения в Фаэруне',
  'Ravenloft: The Horrors Within':'Равенлофт: Ужасы внутри',
  'Homebrew':'Домашнее',
  'World of Warcraft':'World of Warcraft','WoW':'World of Warcraft',
  'DnD One':'D&D One',
  'Dungeons of Drakkenheim':'Подземелья Драккенхейма',
  'Valda\'s Spire of Secrets':'Шпиль секретов Вальды',
  'Humblewood Campaign Setting':'Кампания «Скромный лес»',
  'Tal\'Dorei Campaign Setting Reborn':'Кампания Тал\'Дорей, переиздание',
  'Tal\'Dorei Campaign Guide':'Путеводитель по кампании Тал\'Дорей',
  'Grim Hollow':'Мрачная лощина',
  'Grim Hollow\'s The Players Guide':'Мрачная лощина: Книга игрока',
  'Midgard Heroes Handbook':'Справочник героев Мидгарда',
  'Steinhardt\'s Guide to the Eldritch Hunt':'Руководство Штайнхардта по охоте на потустороннее',
  'Arcana Unleashed':'Раскованная аркана','AU':'Раскованная аркана',
  'The Pugilist Class':'Класс «Кулачник»',
  'Adventurers League':'Лига приключений',
  'Planescape: Adventures in the Multiverse':'Плейнскейп: Приключения в Мультивселенной',
  'Acquisition Incorporated':'Acquisition Incorporated','AI':'Acquisitions Incorporated',
  'laserllama':'laserllama',
  'RLW':'Эберрон: Восход из Последней войны','SDQ':'Dragonlance: Тень Королевы драконов',
  'SAS':'Спеллджаммер: Приключения в космосе','PAM':'Плейнскейп: Приключения в Мультивселенной',
  'SCC':'Стриксхейвен: Учебный план хаоса','HDQ':'Клад Королевы драконов',
  'Unearthed Arcana':'Неопубликованные арканы (UA)','HB':'Домашнее содержимое',
  'Dungeon Masters Guild':'Гильдия мастеров подземелий','Exploring Eberron':'Исследуя Эберрон',
  'Chronicles of Eberron':'Хроники Эберрона','Morgrave Miscellany':'Сборник Моргрейва',
  'Odyssey of the Dragonlords':'Одиссея повелителей драконов','Plane Shift: Amonkhet':'Сдвиг планов: Амонхет',
  'Plane Shift: Kaladesh':'Сдвиг планов: Каладеш','Taverns & Tankards':'Таверны и кружки',
  'Mundus forge':'Кузница Мундуса','Dread Metrol: Into the Mists':'Дред Метрол: В туман',
}
export function sourceLabel(source:string) {
  return source.replace(/’/g,"'").split(' · ').map(part=>part.trim()).map(part=>sourceTitles[part]??part).filter(Boolean).join(' · ')
}
export function displaySource(entry:{source?:string;sourceGroup?:string;url?:string}) {
  return sourceLabel(entry.source??entry.sourceGroup??(entry.url?'dnd.su':'SRD'))
}
const categoryLabels:Record<string,string> = {
  published:'Официальный',homebrew:'Домашнее',ua:'Unearthed Arcana',setting:'Сеттинг',sidekick:'Класс-спутник',
  Origin:'Происхождение',General:'Общая',Epic:'Эпический дар','Epic Boon':'Эпический дар',Dragonmark:'Драконья метка','Dark Gift':'Тёмный дар',
  'Fighting Style':'Боевой стиль',
}
export function categoryLabel(category:string|undefined) {
  if(!category) return ''
  return categoryLabels[category]??category
}
export const isPlaceholderFeature = (name:string) =>
  /\sfeature$/i.test(name) || /\b(?:Divine Intervention|Wild Shape|Unarmored Movement|Aura|Favored Enemy(?: and Natural Explorer)?|Natural Explorer)\s+improvements?$/i.test(name)
export function numericPageId(url:string|undefined) {
  return Number(url?.match(/\/(\d+)-[^/]+\/?$/)?.[1])||0
}
