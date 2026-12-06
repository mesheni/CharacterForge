import {
  abilities, abilityName, abilityShort, itemLabel, skillAbility, spellLabel,
  type Ability, type Spell,
} from '../catalog'
import { sign, type Draft, type Feature, type MagicSource, type Sheet } from '../rules'
import { combatValues, inventoryItemState, saveRollStatus, skillRollStatus } from '../sheet'

export const ABILITY_SHORT_BY_ID: Record<Ability, string> = {
  str: abilityShort[0],
  dex: abilityShort[1],
  con: abilityShort[2],
  int: abilityShort[3],
  wis: abilityShort[4],
  cha: abilityShort[5],
}

export type PdfSkill = {
  id: string
  name: string
  ability: Ability
  abilityShort: string
  value: number
  signedValue: string
  proficient: boolean
  expert: boolean
  advantage: boolean
  disadvantage: boolean
  note: string
}

export type PdfSave = {
  id: Ability
  name: string
  value: number
  signedValue: string
  proficient: boolean
  advantage: boolean
  disadvantage: boolean
  note: string
}

export type PdfAbilityBlock = {
  id: Ability
  name: string
  short: string
  score: number
  mod: number
  signedMod: string
  save: PdfSave
  skills: PdfSkill[]
}

export type PdfAttack = {
  name: string
  bonus: string
  damage: string
  notes: string
}

export type PdfFeature = {
  name: string
  source: string
  detail?: string
  url?: string
  uses?: number
}

export type PdfSpellEntry = {
  id: string
  level: number
  name: string
  prepared: boolean
  status: string
  casting: string
  range: string
  concentration: boolean
  ritual: boolean
  material: boolean
  sources: string[]
}

export type PdfItemEntry = {
  id: string
  name: string
  quantity: number
  state: string
  attuned: boolean
}

export const splitEquipment = (lines: string[], maxChars = 520, charsPerRow = 32, maxRows = 20) => {
  let end = 0
  let used = 0
  let rows = 0
  while (end < lines.length) {
    const cost = lines[end].length + (end ? 1 : 0)
    const rowCost = Math.max(1, Math.ceil(lines[end].length / charsPerRow))
    if (end && (used + cost > maxChars || rows + rowCost > maxRows)) break
    used += cost
    rows += rowCost
    end++
  }
  return [lines.slice(0, end), lines.slice(end)] as const
}
export const preparedSpellRows = (spells: PdfSpellEntry[], max = 30) =>
  spells.filter((spell) => spell.prepared).slice(0, max)
export const attackOverflowNotes = (attacks: PdfAttack[], max = 6) =>
  attacks.slice(max).map((attack) => `${attack.name}: ${attack.bonus}, ${attack.damage}`)
export const attunedLayout = (names: string[]) => ({ slots: names.slice(0, 3), extra: names.slice(3) })
export const spellcastingModifier = (source: { ability: string } | undefined, abilities: { id: string; mod: number }[]) =>
  source ? sign(abilities.find((ability) => ability.id === source.ability)?.mod ?? 0) : ''

export type PdfModel = {
  edition: Draft['edition']
  rules: string
  name: string
  level: number
  experience: string
  classesSummary: string
  classesWithSubclasses: string
  subclassesSummary: string
  speciesSummary: string
  backgroundName: string
  alignment: string
  size: string
  proficiency: string
  ac: number
  shieldEquipped: boolean
  hp: number
  initiative: string
  initiativeNote: string
  speed: string
  extraSpeeds: string
  hitDice: string
  passive: number
  abilities: PdfAbilityBlock[]
  skillsAlphabetical: PdfSkill[]
  armorTraining: { light: boolean; medium: boolean; heavy: boolean; shields: boolean }
  weaponProfs: string[]
  allProfs: string[]
  tools: string[]
  languages: string[]
  attacks: PdfAttack[]
  combatNotes: [string, string][]
  allFeatures: PdfFeature[]
  classFeatures: PdfFeature[]
  speciesFeatures: PdfFeature[]
  featFeatures: PdfFeature[]
  resources: PdfFeature[]
  hasMagic: boolean
  magicSources: MagicSource[]
  slots: number[]
  pact?: { count: number; level: number }
  spells: PdfSpellEntry[]
  spellsByLevel: Record<number, PdfSpellEntry[]>
  items: PdfItemEntry[]
  attunedNames: string[]
  attunementLimit: number
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number }
  portrait: string
  appearance: string
  story: string
  bonds: string
  goals: string
}

const ARMOR_PROF_LABELS = new Set([
  'Лёгкие доспехи',
  'Средние доспехи',
  'Тяжёлые доспехи',
  'Щиты',
])

const BASE_COMBAT_LABELS = new Set([
  'Класс доспеха',
  'Максимум хитов',
  'Инициатива',
  'Скорость',
  'Бонус мастерства',
  'Пассивная внимательность',
  'Кости хитов',
  'Размер',
  'Опыт',
  'Скорость лазания',
  'Скорость плавания',
])

export function formatDiceRu(value: string) {
  return value.replace(/(\d+)d(\d+)/gi, '$1к$2')
}

function shortRollNote(advantage: boolean, disadvantage: boolean) {
  if (advantage && disadvantage) return 'преим./пом.'
  if (advantage) return 'преим.'
  if (disadvantage) return 'пом.'
  return ''
}

export const rollNoteText = (advantage: boolean, disadvantage: boolean) =>
  advantage && disadvantage ? 'преимущество и помеха отменяют друг друга' : advantage ? 'преимущество' : 'помеха'

export function shortCastingTime(spell: {casting?: string; text?: string}) {
  const raw = spell.casting ?? spell.text?.match(/Casting Time:\s*(.*?)\s+Range:/i)?.[1] ?? ''
  if (!raw) return ''
  if (/бонусн[а-яё]*\s+действ|bonus action/i.test(raw)) return 'БД'
  if (/реакци|reaction/i.test(raw)) return 'Реакция'
  const duration = raw.match(/^(\d+)\s*(минут|час|minute|hour)/i)
  if (duration) return duration[1] + (/мин|minute/i.test(duration[2]) ? ' мин.' : ' ч.')
  if (/^действ|^(?:1\s+)?action/i.test(raw)) return 'Действ.'
  return raw
    .replace(/\bminutes?\b/gi, 'мин.')
    .replace(/\bhours?\b/gi, 'ч.')
    .replace(/\bor ritual\b/gi, '(Р)')
    .slice(0, 14)
}

function shortRange(spell: Spell) {
  const raw = spell.range ?? spell.text?.match(/Range:\s*(.*?)\s+Components?:/i)?.[1] ?? ''
  if (!raw) return ''
  return raw
    .replace(/^self$/i, 'На себя')
    .replace(/^touch$/i, 'Касание')
    .replace(/^sight$/i, 'Видим.')
    .replace(/^unlimited$/i, 'Неогр.')
    .replace(/^special$/i, 'Особая')
    .replace(/\bfeet\b/gi, 'фт.')
    .replace(/\bmiles?\b/gi, 'миль')
    .replace(/\bself\s*\(([^)]+)\)/i, 'На себя ($1)')
    .slice(0, 18)
}

export function hasMaterialComponent(spell: {components?: string; text?: string}) {
  const raw = spell.components ?? spell.text?.match(/Components?:\s*(.*?)\s+Duration:/i)?.[1] ?? ''
  return raw.split(/[,;]/).some((part) => /^[MМ](?=$|[\s(])/u.test(part.trim()))
}

function extractUses(feature: Feature, resourceSet: Set<Feature>) {
  if (!resourceSet.has(feature)) return undefined
  const match = feature.name.match(/·\s*(\d+)(?:\s*(?:использ\.|применени[йя]|хитов))?$/)
  if (!match) return undefined
  const count = Number(match[1])
  return Number.isFinite(count) && count > 0 ? count : undefined
}

function toPdfFeature(feature: Feature, resourceSet: Set<Feature>): PdfFeature {
  return {
    name: feature.name,
    source: feature.source,
    detail: feature.detail,
    url: feature.url,
    uses: extractUses(feature, resourceSet),
  }
}

export function buildPdfModel(draft: Draft, sheet: Sheet): PdfModel {
  const classEntries = Object.entries(sheet.classLevels).map(([id, lvl]) => {
    const className = sheet.catalog.classes.find((cls) => cls.id === id)?.name ?? id
    const sub = sheet.subclasses[id]
    return { id, className, lvl, sub }
  })

  const classesSummary = classEntries.map(({ className, lvl }) => `${className} ${lvl}`).join(' / ')
  const classesWithSubclasses = classEntries
    .map(({ className, lvl, sub }) => (sub ? `${className} ${lvl} (${sub})` : `${className} ${lvl}`))
    .join(' / ')
  const subclassesSummary = classEntries.map(({ sub }) => sub).filter(Boolean).join(' / ')
  const speciesSummary = [sheet.species?.name, sheet.lineage].filter(Boolean).join(' · ')

  const savesById = new Map<Ability, PdfSave>()
  for (const save of sheet.saves) {
    savesById.set(save.id, {
      id: save.id,
      name: save.name,
      value: save.value,
      signedValue: sign(save.value),
      proficient: save.proficient,
      advantage: save.advantage,
      disadvantage: save.disadvantage,
      note: saveRollStatus(save) ? shortRollNote(save.advantage, save.disadvantage) : '',
    })
  }

  const allSkills: PdfSkill[] = sheet.skills.map((skill) => {
    const ability = skillAbility[skill.id]
    return {
      id: skill.id,
      name: skill.name,
      ability,
      abilityShort: ABILITY_SHORT_BY_ID[ability],
      value: skill.value,
      signedValue: sign(skill.value),
      proficient: skill.proficient,
      expert: skill.expert,
      advantage: skill.advantage,
      disadvantage: skill.disadvantage,
      note: skillRollStatus(skill) ? shortRollNote(skill.advantage, skill.disadvantage) : '',
    }
  })

  const skillsAlphabetical = [...allSkills].sort((a, b) => a.name.localeCompare(b.name, 'ru'))

  const abilityBlocks: PdfAbilityBlock[] = abilities.map((id) => ({
    id,
    name: abilityName[id],
    short: ABILITY_SHORT_BY_ID[id],
    score: sheet.values[id],
    mod: sheet.mods[id],
    signedMod: sign(sheet.mods[id]),
    save: savesById.get(id)!,
    skills: allSkills
      .filter((skill) => skill.ability === id)
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  }))

  const armorTraining = {
    light: sheet.profs.includes('Лёгкие доспехи'),
    medium: sheet.profs.includes('Средние доспехи'),
    heavy: sheet.profs.includes('Тяжёлые доспехи'),
    shields: sheet.profs.includes('Щиты'),
  }
  const weaponProfs = sheet.profs.filter((prof) => !ARMOR_PROF_LABELS.has(prof))

  const extraSpeeds = [
    sheet.climbSpeed ? `лаз. ${sheet.climbSpeed}` : '',
    sheet.swimSpeed ? `плав. ${sheet.swimSpeed}` : '',
  ].filter(Boolean).join(', ')

  const hitDice = Object.entries(sheet.hitDice)
    .map(([die, count]) => `${count}d${die}`)
    .join(' + ') || '—'

  const attacks: PdfAttack[] = sheet.attacks.map((attack) => ({
    name: attack.name,
    bonus: sign(attack.bonus) + (attack.disadvantage ? ' (пом.)' : ''),
    damage: formatDiceRu(attack.damage),
    notes: attack.detail ?? '',
  }))

  const combatNotes: [string, string][] = combatValues(sheet).filter(([label]) => !BASE_COMBAT_LABELS.has(label))
  if (sheet.climbSpeed) combatNotes.push(['Скорость лазания', `${sheet.climbSpeed} фт.`])
  if (sheet.swimSpeed) combatNotes.push(['Скорость плавания', `${sheet.swimSpeed} фт.`])
  if (sheet.edition === '2024' && sheet.pact) combatNotes.push(['Магия договора', `${sheet.pact.count} яч. ${sheet.pact.level}-го уровня`])
  if (sheet.initiativeAdvantage || sheet.initiativeDisadvantage) {
    combatNotes.push(['Инициатива', rollNoteText(sheet.initiativeAdvantage, sheet.initiativeDisadvantage)])
  }
  const rollNotes = [
    ...sheet.skills.filter((skill) => skill.advantage || skill.disadvantage)
      .map((skill) => `${skill.name}: ${rollNoteText(skill.advantage, skill.disadvantage)}`),
    ...sheet.saves.filter((save) => save.advantage || save.disadvantage)
      .map((save) => `${save.name}: ${rollNoteText(save.advantage, save.disadvantage)}`),
  ]
  if (rollNotes.length) combatNotes.push(['Проверки и спасброски', rollNotes.join(', ')])

  const resourceSet = new Set(sheet.resources)
  const allFeatures = sheet.features.map((feature) => toPdfFeature(feature, resourceSet))
  const speciesFeatures: PdfFeature[] = []
  const featFeatures: PdfFeature[] = []
  const classFeatures: PdfFeature[] = []

  for (let i = 0; i < sheet.features.length; i++) {
    const raw = sheet.features[i]
    const mapped = allFeatures[i]
    const section = raw.detailRef?.section
    if (section === 'species' || raw.source === 'Вид' || (sheet.species && raw.source === sheet.species.name)) {
      speciesFeatures.push(mapped)
    } else if (
      section === 'feats' ||
      section === 'backgrounds' ||
      raw.source === 'Черта' ||
      (sheet.background && raw.source === sheet.background.name)
    ) {
      featFeatures.push(mapped)
    } else {
      classFeatures.push(mapped)
    }
  }

  const resources = sheet.resources.map((feature) => toPdfFeature(feature, resourceSet))

  const mergedSpells = new Map<string, PdfSpellEntry>()
  for (const source of sheet.magic) {
    for (const { spell, status } of source.spells) {
      const prepared = status !== 'В книге'
      const existing = mergedSpells.get(spell.id)
      if (existing) {
        existing.prepared = existing.prepared || prepared
        if (!existing.status.includes(status)) existing.status += ' / ' + status
        if (!existing.sources.includes(source.name)) existing.sources.push(source.name)
      } else {
        const duration = spell.duration ?? spell.text?.match(/Duration:\s*(.*?)(?:\n|$)/i)?.[1] ?? ''
        mergedSpells.set(spell.id, {
          id: spell.id,
          level: spell.level,
          name: spellLabel(spell),
          prepared,
          status,
          casting: shortCastingTime(spell),
          range: shortRange(spell),
          concentration: Boolean(spell.concentration || /concentration/i.test(duration)),
          ritual: Boolean(spell.ritual),
          material: hasMaterialComponent(spell),
          sources: [source.name],
        })
      }
    }
  }

  const spells = [...mergedSpells.values()].sort(
    (a, b) => a.level - b.level || a.name.localeCompare(b.name, 'ru'),
  )
  const spellsByLevel: Record<number, PdfSpellEntry[]> = {}
  for (let lvl = 0; lvl <= 9; lvl++) spellsByLevel[lvl] = []
  for (const spell of spells) {
    const bucket = spellsByLevel[spell.level] ?? (spellsByLevel[spell.level] = [])
    bucket.push(spell)
  }

  const items: PdfItemEntry[] = sheet.items.map((item) => ({
    id: item.id,
    name: item.name,
    quantity: item.quantity,
    state: inventoryItemState(sheet, item),
    attuned: sheet.attunedItems.includes(item.id),
  }))

  const attunedNames = sheet.attunedItems.map((id) => {
    const owned = sheet.items.find((entry) => entry.id === id)
    if (owned) return owned.name
    const cat = sheet.catalog.items.find((entry) => entry.id === id)
    return cat ? itemLabel(cat) : id
  })

  return {
    edition: draft.edition,
    rules: draft.rules,
    name: sheet.name,
    level: sheet.level,
    experience: sheet.experience.toLocaleString('ru'),
    classesSummary,
    classesWithSubclasses,
    subclassesSummary,
    speciesSummary,
    backgroundName: sheet.background?.name ?? '',
    alignment: draft.alignment,
    size: sheet.size,
    proficiency: sign(sheet.proficiency),
    ac: sheet.armor,
    shieldEquipped: sheet.shieldEquipped,
    hp: sheet.hp,
    initiative: sign(sheet.initiative),
    initiativeNote: shortRollNote(sheet.initiativeAdvantage, sheet.initiativeDisadvantage),
    speed: `${sheet.speed} фт.`,
    extraSpeeds,
    hitDice,
    passive: sheet.passive,
    abilities: abilityBlocks,
    skillsAlphabetical,
    armorTraining,
    weaponProfs,
    allProfs: sheet.profs,
    tools: sheet.tools,
    languages: sheet.languages,
    attacks,
    combatNotes,
    allFeatures,
    classFeatures,
    speciesFeatures,
    featFeatures,
    resources,
    hasMagic: sheet.magic.length > 0 || sheet.slots.length > 0 || Boolean(sheet.pact),
    magicSources: sheet.magic,
    slots: sheet.slots,
    pact: sheet.pact,
    spells,
    spellsByLevel,
    items,
    attunedNames,
    attunementLimit: sheet.attunementLimit,
    coins: {
      cp: draft.otherCoins.cp,
      sp: draft.otherCoins.sp,
      ep: draft.otherCoins.ep,
      gp: sheet.gold,
      pp: draft.otherCoins.pp,
    },
    portrait: draft.portrait,
    appearance: draft.appearance.trim(),
    story: draft.story.trim(),
    bonds: draft.bonds.trim(),
    goals: draft.goals.trim(),
  }
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .flatMap((part) =>
      part.length < 1600
        ? [part.trim()]
        : Array.from(part.matchAll(/[^\n]{1,1000}(?:\s|$)|[^\n]{1,1000}/gu), (match) => match[0].trim()),
    )
    .filter(Boolean)
}

export function truncateForBox(text: string, maxChars: number): { preview: string; overflow: boolean } {
  const clean = text.trim()
  if (clean.length <= maxChars) return { preview: clean, overflow: false }
  const slice = clean.slice(0, maxChars)
  const lastSpace = slice.lastIndexOf(' ')
  const cut = lastSpace > maxChars * 0.65 ? slice.slice(0, lastSpace) : slice
  return { preview: cut.trim() + '…', overflow: true }
}

const LICENSE_TEXT =
  'The material is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'

export const SRD_COPYRIGHT: Record<Draft['edition'], string> = {
  '2014':
    'This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. ' +
    LICENSE_TEXT,
  '2024':
    'This work includes material taken from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC and available at https://www.dndbeyond.com/srd. ' +
    LICENSE_TEXT,
}
