import type { Ability, Edition, Skill } from './catalog'
import { abilities, abilityName, itemLabel, skillAbility, slug, spellLabel, type Spell } from './catalog'
import type { Draft, Sheet } from './rules'
import slugs14 from './data/lss-spell-slugs-2014.json'
import slugs24 from './data/lss-spell-slugs-2024.json'
import { safeFileName, saveFile } from './save-file'

// Формат персонажа Long Story Short: https://longstoryshort.app/doc/developers/characters/
// Файл загружается на https://longstoryshort.app/characters/list/ кнопкой «Загрузить .json».

type Wrapped<T> = { value: T }
type TextNode = { type: 'text'; text: string; marks?: { type: string }[] }
type DocNode = { type: 'paragraph'; content: (TextNode | ResourceNode)[] }
type ResourceNode = { type: 'resource'; attrs: { id: string; textName: string } }
type SpoilerNode = { type: 'spoiler'; attrs: {open: false}; content: [
  {type: 'spoilerSummary'; content: TextNode[]},
  {type: 'spoilerContent'; content: DocNode[]},
] }
type BlockNode = DocNode | SpoilerNode
type TextBlock = { value: { data: { type: 'doc'; content: BlockNode[] } } }

type BonusEffect = { mode: 'add'; value: number } | { mode: 'advantage' | 'disadvantage' }
type LssBonus = BonusEffect & { id: string; target: string; label: string; source: { kind: 'user' } }

const lssSkills: Record<Skill, string> = {
  athletics: 'athletics', acrobatics: 'acrobatics', sleight: 'sleight of hand', stealth: 'stealth', arcana: 'arcana', history: 'history',
  investigation: 'investigation', nature: 'nature', religion: 'religion', animals: 'animal handling', insight: 'insight', medicine: 'medicine',
  perception: 'perception', survival: 'survival', deception: 'deception', intimidation: 'intimidation', performance: 'performance', persuasion: 'persuasion',
}
const sizeKeys: Record<string, string> = { 'Крошечный': 'tiny', 'Маленький': 'small', 'Средний': 'medium', 'Большой': 'large', 'Огромный': 'huge' }
const damageTypes: Record<string, string> = { bludgeoning: 'дробящий', piercing: 'колющий', slashing: 'рубящий', radiant: 'излучение', necrotic:'некротический' }
const spellIds: Record<Edition, Partial<Record<string,string>>> = { '2014': slugs14, '2024': slugs24 }
// В каталоге 2014 «/» в английском имени превращается в дефис, а карта LSS хранит «-or-».
const spellAliases: Record<string,string> = {
  'blindness-deafness': 'blindness-or-deafness',
  'enlarge-reduce': 'enlarge-or-reduce',
  'antipathy-sympathy': 'antipathy-or-sympathy',
}
export const lssSpellRef = (edition:Edition, spell:{id:string;name:string}) => {
  const english=slug(spell.name)
  const alias=spellAliases[spell.id]
  return spellIds[edition][spell.id] ?? (alias ? spellIds[edition][alias] : undefined) ?? spellIds[edition][english]
}
export const lssDarkvisionRange = (edition:Edition, speciesId:string|undefined, lineage:string|undefined, features:{name:string}[]) => {
  const darkvision=features.find(feature=>/Тёмное зрение/i.test(feature.name))
  if(!darkvision)return 0
  const parsed=Number(darkvision.name.match(/(\d+)\s*(?:фт|feet)/i)?.[1])
  if(parsed)return parsed
  if(lineage==='drow')return 120
  if(edition==='2014')return ['duergar','deep-gnome'].includes(speciesId??'')?120:60
  return ['dwarf','orc'].includes(speciesId??'')?120:60
}
export const lssWeaponDamageType = (
  item:{damage?:string;referenceStats?:{damage?:string}}|undefined,
  weaponEffect?:{damageType?:string},
) => weaponEffect?.damageType ?? (item?.referenceStats?.damage ?? item?.damage)?.match(/bludgeoning|piercing|slashing/i)?.[0]?.toLowerCase()

const wrapped = <T,>(value: T): Wrapped<T> => ({ value })
const paragraph = (text: string): DocNode => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const documentBlock = (content: BlockNode[]): TextBlock => ({
  value: { data: { type: 'doc', content } },
})
const textBlock = (paragraphs: string[]) => documentBlock(paragraphs.filter(Boolean).map(paragraph))
function featureBlock(name: string, source: string, description?: string, hasCard?: boolean): BlockNode {
  const title = source ? `${name} · ${source}` : name
  const details = description?.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    ?? (hasCard ? ['Подробное описание — в карточке справочника персонажа.'] : undefined)
  return details?.length ? {
    type: 'spoiler', attrs: {open: false}, content: [
      {type: 'spoilerSummary', content: [{type: 'text', text: title}]},
      {type: 'spoilerContent', content: details.map(paragraph)},
    ],
  } : paragraph(title)
}
const signed = (value: number) => (value >= 0 ? '+' + value : String(value))
const dice = (value: string) => value.replace(/(\d+)d(\d+)/gi, '$1к$2')

function skillValue(skill: Sheet['skills'][number]) {
  return skill.expert ? 2 : skill.proficient ? 1 : false
}

function attackFormula(attack: Sheet['attacks'][number], sheet: Sheet) {
  const die = attack.damage.match(/\d+d\d+/i)?.[0] ?? attack.damage.match(/^\d+/)?.[0] ?? '1'
  const flat = Number(attack.damage.match(/([+-]\d+)\s*$/)?.[1] ?? 0)
  const extra = flat - sheet.mods[attack.ability]
  // Урон в листе уже включает модификатор характеристики: заменяем его переменной, чтобы значение
  // пересчитывалось при изменении характеристик в Long Story Short.
  return die + (extra ? signed(extra) : '') + '+[' + attack.ability.toUpperCase() + ']'
}

export type LssDocument = {
  tags: string[]
  disabledBlocks: Record<'info-left' | 'info-right' | 'subinfo-left' | 'subinfo-right' | 'notes-left' | 'notes-right', string[]>
  spells: { mode: 'cards'; prepared: string[]; book: string[]; slotless: string[] }
  edition: Edition
  sheetEdition: Edition
  data: string
  jsonType: 'character'
  version: '2'
}

export function buildLss(draft: Draft, sheet: Sheet): LssDocument {
  const catalog = sheet.catalog
  const level = sheet.level
  const resources: Record<string, unknown> = {}
  const resourceNodes: ResourceNode[] = []
  const features = {traits: [] as BlockNode[], features: [] as BlockNode[], feats: [] as BlockNode[], 'notes-2': [] as BlockNode[]}
  const addResource = (name:string, max:number, isShortRest:boolean, isLongRest:boolean, shortRestRegain?:string) => {
    const id = 'resource-' + (resourceNodes.length+1)
    resources[id] = {id,name,current:max,max,location:'traits',isShortRest,isLongRest,...(shortRestRegain?{shortRestRegain}:{})}
    resourceNodes.push({ type: 'resource', attrs: { id, textName: 'traits' } })
    return id
  }
  const caster = sheet.magic.find(source=>sheet.classLevels[source.id]) ?? sheet.magic[0]
  const casterAbility = caster?.ability ?? Object.keys(sheet.classLevels).map(id => catalog.classes.find(cls => cls.id === id)?.spellAbility).find(Boolean)
  const {lists,spellAbilities,charges,notes:spellNotes} = exportSpells(draft.edition,sheet,casterAbility,addResource)
  const counted = new Set<string>()
  for (const feature of sheet.features) {
    const section = feature.detailRef?.section
    const block = section === 'feats' ? 'feats'
      : feature.source === 'Вручную' ? 'notes-2'
      : section === 'species' || section === 'backgrounds' || feature.source === 'Вид' ||
        feature.source === sheet.species?.name || feature.source === sheet.background?.name ? 'features'
      : 'traits'
    features[block].push(featureBlock(feature.name, feature.source, feature.detail, !!feature.detailRef))
    const counter = feature.name.match(/^(.+?) · (\d+)(?:\s*(?:использ\.|применени[йя]|хитов))?$/)
    if (!counter || counter[1] === 'Урон ярости' || counted.has(counter[1])) continue
    if (!sheet.resources.includes(feature)&&!/(?:использ\.|применени[йя])$/u.test(feature.name))continue
    counted.add(counter[1])
    const shortRestRegain = feature.detail?.match(/^(\d+) использован[а-яё]+ после короткого/i)?.[1]
    const id=addResource(counter[1],Number(counter[2]),/коротк/i.test(feature.detail??''),/долг|продолжительн/i.test(feature.detail??''),shortRestRegain)
    const markId=spellIds[draft.edition]['hunters-mark']
    if(counter[1]==='Метка охотника'&&markId&&lists.prepared.includes(markId))charges[markId]??=id
  }

  const equipment = sheet.items.filter(item => item.quantity > 0).map(item => item.name + (item.quantity > 1 ? ' ×' + item.quantity : ''))
  if(sheet.climbSpeed)features.features.push(paragraph(`Скорость лазания: ${sheet.climbSpeed} фт.`))
  if(sheet.swimSpeed)features.features.push(paragraph(`Скорость плавания: ${sheet.swimSpeed} фт.`))
  for (const node of resourceNodes) features.traits.push({type: 'paragraph', content: [node]})
  const profLines = [...sheet.profs, ...sheet.tools, ...sheet.languages]
  const text: Record<string, TextBlock> = {
    ...Object.fromEntries(Object.entries(features).filter(([, nodes]) => nodes.length).map(([key,nodes]) => [key,documentBlock(nodes)])),
    equipment: textBlock(equipment),
    prof: textBlock(profLines),
  }
  if (draft.appearance.trim()) text.appearance = textBlock(draft.appearance.split(/\n{2,}/).map(part => part.trim()))
  if (draft.story.trim()) text.background = textBlock(draft.story.split(/\n{2,}/).map(part => part.trim()))
  if (draft.bonds.trim()) text.bonds = textBlock(draft.bonds.split(/\n{2,}/).map(part => part.trim()))
  if (draft.goals.trim()) text.quests = textBlock(draft.goals.split(/\n{2,}/).map(part => part.trim()))

  const classEntries = Object.entries(sheet.classLevels)
  const singleClass = classEntries.length === 1 ? classEntries[0][0] : undefined
  const classNames = classEntries.map(([id, count]) => {
    const name = catalog.classes.find(cls => cls.id === id)?.name ?? id
    return singleClass ? name : name + ' ' + count
  })
  const subclasses = Object.values(sheet.subclasses)
  const casterClasses = new Set(Object.keys(sheet.classLevels).filter(id => catalog.classes.find(cls => cls.id === id)?.spellAbility))
  if(sheet.magic.some(source=>source.id==='fighter'||source.id==='rogue'))casterClasses.add('wizard')
  if(sheet.magic.some(source=>source.id==='pugilist-dark'))casterClasses.add('warlock')
  const hitDice = Object.entries(sheet.hitDice)
  const primaryClass = Object.keys(sheet.classLevels)[0]
  const primaryDie = sheet.catalog.classes.find(cls => cls.id === primaryClass)?.hp
  const multiDice = Object.fromEntries(hitDice.map(([faces, count]) => ['d' + faces, { current: count, max: count }]))
  // В записях dnd.su дальность тёмного зрения часто не входит в название черты,
  // поэтому для известных видов дальность задаётся явно с учётом редакции.
  const darkvisionRange = lssDarkvisionRange(draft.edition, sheet.species?.id, draft.origin.lineage?.[0], sheet.features)
  const shieldBonus = sheet.shieldEquipped ? sheet.shieldBonus : 0
  const bonuses: LssBonus[] = []
  const addBonus = (target: string, effect: BonusEffect, label='CharacterForge') => {
    if(effect.mode==='add'&&!effect.value)return
    bonuses.push({id:'characterforge-'+bonuses.length,target,label,source:{kind:'user'},...effect})
  }
  const rollEffects = (target:string, advantage:boolean, disadvantage:boolean) => {
    if(advantage)addBonus(target,{mode:'advantage'})
    if(disadvantage)addBonus(target,{mode:'disadvantage'})
  }
  const checkBonus=Number(sheet.luckstone)
  addBonus('check.all',{mode:'add',value:checkBonus},'Камень удачи')
  addBonus('initiative',{mode:'add',value:sheet.initiative-sheet.mods.dex-checkBonus})
  rollEffects('initiative',sheet.initiativeAdvantage,sheet.initiativeDisadvantage)
  for(const save of sheet.saves){
    const target='save.'+save.id
    addBonus(target,{mode:'add',value:save.value-sheet.mods[save.id]-(save.proficient?sheet.proficiency:0)})
    rollEffects(target,save.advantage,save.disadvantage)
  }
  for(const skill of sheet.skills){
    const target='skill.'+lssSkills[skill.id]
    const base=sheet.mods[skillAbility[skill.id]]+(Number(skillValue(skill))*sheet.proficiency)
    addBonus(target,{mode:'add',value:skill.value-base-checkBonus})
    rollEffects(target,skill.advantage,skill.disadvantage)
  }
  const magicBonuses=sheet.magic.filter(source=>source.spells.some(entry=>entry.status!=='В книге')).map(source=>({source,
    dc:source.dc-8-sheet.mods[source.ability]-sheet.proficiency,
    attack:source.attack-sheet.mods[source.ability]-sheet.proficiency,
  }))
  if(magicBonuses.length){
    const dcBonus=Math.min(...magicBonuses.map(entry=>entry.dc))
    const attackBonus=Math.min(...magicBonuses.map(entry=>entry.attack))
    addBonus('spellDC',{mode:'add',value:dcBonus})
    addBonus('spellAttack',{mode:'add',value:attackBonus})
    for(const {source,dc,attack} of magicBonuses){
      if(dc!==dcBonus||attack!==attackBonus)spellNotes.push(`${source.name}: Сл ${source.dc}, атака ${signed(source.attack)}. Бонус этого источника отмечен отдельно.`)
    }
  }
  if(spellNotes.length)text['notes-1']=textBlock(spellNotes)

  const weapons = sheet.attacks.map((attack, index) => {
    const named = sheet.itemEffects[attack.id]
    const item = named?.base ?? catalog.items.find(entry => entry.id === attack.id)
    const weaponEffect = named&&!named.reason?named.effect.weapon:undefined
    const type = lssWeaponDamageType(item, weaponEffect)
    const additionalDamage=weaponEffect?.onHitDamage
    const damage=dice(attackFormula(attack,sheet))+(additionalDamage?` + ${additionalDamage.roll} ${damageTypes[additionalDamage.type]}`:'')
    const id='weapon-' + (attack.id || 'attack') + '-' + index
    const target=`weapon.${id}.attack`
    addBonus(target,{mode:'add',value:attack.bonus-sheet.mods[attack.ability]-(attack.proficient?sheet.proficiency:0)},attack.name)
    if(attack.disadvantage)addBonus(target,{mode:'disadvantage'},attack.name)
    return {
      id,
      name: wrapped(attack.name),
      dmg: wrapped(damage),
      ability: attack.ability,
      isProf: attack.proficient,
      ...(type ? { dmgType: wrapped(damageTypes[type] ?? type) } : attack.id === 'unarmed' || attack.id === 'improvised' ? { dmgType: wrapped('дробящий') } : {}),
      ...(attack.detail ? { notes: wrapped(attack.detail), notesVisibility: true } : {}),
    }
  })

  const prof = {
    'armor-light': wrapped(sheet.profs.includes('Лёгкие доспехи')),
    'armor-medium': wrapped(sheet.profs.includes('Средние доспехи')),
    'armor-heavy': wrapped(sheet.profs.includes('Тяжёлые доспехи')),
    'armor-label': wrapped(sheet.profs.includes('Щиты')),
    'weapon-simple': wrapped(sheet.profs.includes('Простое оружие')),
    'weapon-martial': wrapped(sheet.profs.includes('Воинское оружие')),
    'weapon-other': wrapped(sheet.profs.some(name => /Импровизированное|монаха|фехтовальное/.test(name))),
  }

  const data = {
    jsonType: 'character',
    template: 'default',
    name: wrapped(sheet.name),
    info: {
      charClass: { name: 'charClass', value: classNames.join(' / '), ...(singleClass ? { id: singleClass } : {}) },
      charSubclass: { name: 'charSubclass', value: subclasses.join(' / ') },
      level: { name: 'level', value: level },
      background: { name: 'background', value: sheet.background?.name ?? '', ...(sheet.background?.id && !sheet.background.id.includes('-') ? { id: sheet.background.id } : {}) },
      playerName: { name: 'playerName', value: '' },
      race: { name: 'race', value: (sheet.species?.name ?? '') + (sheet.lineage ? ' · ' + sheet.lineage : '') },
      alignment: { name: 'alignment', value: draft.alignment },
      experience: { name: 'experience', value: sheet.experience },
      ...(sheet.size in sizeKeys ? { size: wrapped(sizeKeys[sheet.size]) } : {}),
    },
    subInfo: {
      age: { name: 'age', value: '' }, height: { name: 'height', value: '' }, weight: { name: 'weight', value: '' },
      eyes: { name: 'eyes', value: '' }, skin: { name: 'skin', value: '' }, hair: { name: 'hair', value: '' },
    },
    spellsInfo: {
      base: { name: 'base', value: '', ...(casterAbility ? { code: casterAbility } : {}) },
      save: { name: 'save', value: '' }, mod: { name: 'mod', value: '' },
      available: { classes: [...casterClasses] },
      ...(Object.keys(spellAbilities).length?{abilities:spellAbilities}:{}),
      ...(Object.keys(charges).length?{charges}:{}),
    },
    spells: Object.fromEntries((sheet.slots ?? []).flatMap((count, index) => (count > 0 ? [['slots-' + (index + 1), { value: count, filled: 0 }]] : []))),
    spellsPact: sheet.pact ? { ['slots-' + sheet.pact.level]: { value: sheet.pact.count, filled: 0 } } : {},
    bonuses,
    proficiency: sheet.proficiency,
    stats: Object.fromEntries(abilities.map(id => [id, { name: id, score: sheet.values[id] }])),
    saves: Object.fromEntries(sheet.saves.map(save => [save.id, { name: save.id, isProf: save.proficient }])),
    skills: Object.fromEntries(sheet.skills.map(skill => [lssSkills[skill.id], { name: lssSkills[skill.id], baseStat: skillAbility[skill.id], isProf: skillValue(skill) }])),
    vitality: {
      'hp-current': wrapped(sheet.hp),
      'hp-temp': wrapped(0),
      'hp-max': wrapped(sheet.hp),
      'hp-max-bonus': wrapped(0),
      'hit-die': wrapped(primaryDie ? 'd' + primaryDie : hitDice.length ? 'd' + hitDice[0][0] : ''),
      'hp-dice-current': wrapped(level),
      'hp-dice-multi': hitDice.length>1?multiDice:{},
      darkvision: wrapped(darkvisionRange),
      speed: wrapped(String(sheet.speed)),
      ac: wrapped(String(sheet.armor - shieldBonus)),
      shield: { value: sheet.shieldEquipped, mod: String(sheet.shieldBonus) },
      initiative: { value: null },
      isDying: false,
      deathFails: 0,
      deathSuccesses: 0,
    },
    attunementsList: sheet.attunedItems.map((id, index) => {
      const item = catalog.items.find(entry => entry.id === id)
      return { id: 'attunement-' + (index + 1), checked: true, value: item ? itemLabel(item) : id }
    }),
    weaponsList: weapons,
    text,
    coins: {
      cp: wrapped(draft.otherCoins.cp), sp: wrapped(draft.otherCoins.sp), ep: wrapped(draft.otherCoins.ep),
      pp: wrapped(draft.otherCoins.pp), gp: wrapped(sheet.gold),
    },
    resources,
    conditions: [],
    exhaustion: 0,
    inspiration: false,
    avatar: /^data:image\/jpeg;base64,/i.test(draft.portrait)?{jpeg:draft.portrait}
      : /^data:image\/webp;base64,/i.test(draft.portrait)?{webp:draft.portrait}:null,
    prof,
  }

  return {
    tags: [],
    disabledBlocks: { 'info-left': [], 'info-right': [], 'subinfo-left': [], 'subinfo-right': [], 'notes-left': [], 'notes-right': [] },
    spells: {mode:'cards',...lists},
    edition: draft.edition,
    sheetEdition: draft.edition,
    data: JSON.stringify(data),
    jsonType: 'character',
    version: '2',
  }
}

function exportSpells(edition:Edition,sheet:Sheet,base:Ability|undefined,
  addResource:(name:string,max:number,short:boolean,long:boolean)=>string){
  const lists = {prepared:[] as string[],book:[] as string[],slotless:[] as string[]}
  const spellAbilities:Record<string,Ability>={}
  const charges:Record<string,string>={}
  const notes:string[]=[]
  const entries=new Map<string,{spell:Spell;id?:string;sources:{id:string;name:string;ability:Ability;statuses:string[]}[]}>()
  for(const source of sheet.magic){
    for(const {spell,status} of source.spells){
      const english=slug(spell.name)
      const id=lssSpellRef(edition,spell)
      const ref=id??(english||spell.id)
      const entry=entries.get(ref)??{spell,id,sources:[]}
      entry.sources.push({id:source.id,name:source.name,ability:source.ability,statuses:status.split(' / ')})
      entries.set(ref,entry)
    }
  }
  for(const [ref,{spell,id,sources}] of entries){
    const castable=sources.filter(source=>source.statuses.some(status=>status!=='В книге'))
    const name=spellLabel(spell)
    if(!id){
      notes.push(`${name} — не сопоставлено с Long Story Short; добавьте заклинание в гримуаре вручную.`)
      continue
    }
    if(castable.length)lists.prepared.push(ref)
    if(spell.level&&sources.some(source=>source.id==='wizard'&&source.statuses.some(status=>['В книге','Подготовлено','Мастерство','Фирменное'].includes(status))))lists.book.push(ref)
    const castingSource=castable.find(source=>sheet.classLevels[source.id])??castable[0]
    if(!castingSource)continue
    if(castingSource.ability!==base)spellAbilities[id]=castingSource.ability
    const alternates=castable.filter(source=>source.ability!==castingSource.ability)
    if(alternates.length)notes.push(`${name} — другие источники магии: ${alternates.map(source=>`${source.name} (${abilityName[source.ability]})`).join(', ')}.`)
    const usage=castingSource.statuses.join(' ').match(/(\d+)\/(короткий или долгий|короткий|долгий) отдых/i)
    if(usage)charges[id]=addResource(name,Number(usage[1]),usage[2].includes('короткий'),usage[2].includes('долгий'))
    else if(castingSource.statuses.includes('Фирменное'))charges[id]=addResource(name,1,true,true)
    if(spell.level&&castable.every(source=>source.statuses.every(status=>/арканум|без ячейки/i.test(status))))lists.slotless.push(id)
  }
  return {lists,spellAbilities,charges,notes}
}

export async function downloadLss(draft: Draft, sheet: Sheet) {
  const payload = buildLss(draft, sheet)
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  await saveFile(blob, `${safeFileName(sheet.name)} — Long Story Short.json`)
}
