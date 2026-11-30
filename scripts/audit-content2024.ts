// Reads the 2024 catalog the same way the editor does and reports gaps.
// Run: npx vite-node scripts/audit-content2024.ts
import { catalogFor } from '../src/catalog'
import { reference, spellIdFor } from '../src/reference'
import srd from '../src/data/srd2024.json'
import { detailEntries } from '../src/details'
import artificer from '../src/data/dndsu/artificer2024.json'
import pugilist from '../src/data/pugilist2024.json'
import beasts from '../src/data/beasts2024.json'
import beastStats from '../src/data/beast-stats2024.json'
import invocationsRu from '../src/data/invocations2024-ru.json'
import metamagicRu from '../src/data/metamagic2024-ru.json'
import maneuversRu from '../src/data/maneuvers2024-ru.json'
import arcaneShotsRu from '../src/data/arcane-shots2024-ru.json'

const catalog = catalogFor('2024', 'all')
const ref = reference['2024']
const problems: string[] = []
const note = (message: string) => problems.push(message)

const itemIds = new Set(catalog.items.map(item => item.id))
const spellIds = new Set(catalog.spells.map(spell => spell.id))
const classIds = new Set([...catalog.classes.map(cls => cls.id), ...ref.classes.map(cls => cls.id)])
const featIds = new Set([...ref.feats.map(feat => feat.id), ...Object.values(catalog.feats).flat().map(feat => feat.id)])
const details = detailEntries('2024')
const specialGear = new Set(['monk-tool', 'pugilist-game', 'instrument', 'artisan', 'game'])
const isId = (value: string) => /^[a-z][a-z0-9-]*$/.test(value)

// --- Классы и стартовое снаряжение ---
const separateClasses: Record<string, any> = { artificer, pugilist }
for (const cls of catalog.classes) {
  if (!cls.hp || !cls.primary.length || !cls.saves.length) note(`класс ${cls.id}: неполные характеристики`)
  if (!cls.profs.length) note(`класс ${cls.id}: нет владений`)
  if (!cls.skills.length) note(`класс ${cls.id}: нет списка навыков`)
  if (!cls.pack) note(`класс ${cls.id}: нет стартового набора`)
  else {
    for (const raw of cls.pack.items) {
      const id = raw.replace(/\*\d+$/, '')
      if (!specialGear.has(id) && !itemIds.has(id)) note(`класс ${cls.id}: предмет набора «${raw}» отсутствует в каталоге`)
    }
  }
  const options = catalog.subclassOptions[cls.id] ?? []
  if (!options.length) note(`класс ${cls.id}: нет подклассов`)
  const refCount = ref.subclasses.filter(sub => sub.classId === cls.id && sub.id !== 'default').length
  if (options.length !== refCount) note(`класс ${cls.id}: подклассов в редакторе ${options.length}, в справочнике ${refCount}`)
}
for (const [id, data] of Object.entries(separateClasses)) {
  const levelCount = Object.keys(data.progression ?? {}).length
  if (levelCount !== 20) note(`класс ${id}: прогрессия на ${levelCount} уровней вместо 20`)
  const subclassAt = catalog.classes.find(cls => cls.id === id)?.subclassAt
  if (!data.subclassLevels?.length && !subclassAt) note(`класс ${id}: нет уровней умений подкласса`)
  const absent = Array.from({ length: 20 }, (_, index) => String(index + 1)).filter(level => !data.features[level])
  // У артефактора 13 и 17 — только новые ячейки заклинаний, отдельных умений на сайте нет.
  const expectedAbsent = id === 'artificer' ? ['13', '17'] : []
  const missing = absent.filter(level => !expectedAbsent.includes(level))
  if (missing.length) note(`класс ${id}: нет умений на уровнях ${missing.join(', ')}`)
}
for (const cls of catalog.classes) {
  if (cls.id in separateClasses) continue
  const levels = Object.keys(catalog.progressions[cls.id] ?? {}).length
  if (levels !== 20) note(`класс ${cls.id}: прогрессия на ${levels} уровней вместо 20`)
  const featureLevels = Object.keys(catalog.features[cls.id] ?? {}).length
  if (featureLevels !== 20) note(`класс ${cls.id}: умения описаны для ${featureLevels} уровней вместо 20`)
  const subclassLevels = Object.keys(catalog.subclassFeatures[cls.id] ?? {}).length
  if (!subclassLevels) note(`класс ${cls.id}: нет уровней умений подкласса`)
}

// --- Подклассы ---
const subclassLevelsByClass = new Map<string, Set<string>>()
for (const [classId, levels] of Object.entries(catalog.subclassFeatures)) subclassLevelsByClass.set(classId, new Set(Object.keys(levels)))
for (const sub of ref.subclasses) {
  if (!classIds.has(sub.classId)) note(`подкласс ${sub.id}: неизвестный класс ${sub.classId}`)
  const features = Object.entries(sub.features ?? {})
  if (!features.length) note(`подкласс ${sub.id}: нет списка умений`)
  const expected = subclassLevelsByClass.get(sub.classId)
  for (const [level, list] of features) {
    if (!/^\d+$/.test(level)) note(`подкласс ${sub.id}: некорректный уровень «${level}»`)
    // Уровни с одним списком дополнительных заклинаний подкласса не совпадают с уровнями умений.
    const onlySpells = list.every(feature => feature.spellIds?.length && !feature.en)
    if (!onlySpells && expected && !expected.has(level)) note(`подкласс ${sub.id}: умение на уровне ${level}, а у класса уровни ${[...expected].join(', ')}`)
    for (const feature of list) {
      if (!feature.name) note(`подкласс ${sub.id}: умение без названия`)
      if (feature.spellIds) for (const id of feature.spellIds) {
        const resolved = spellIdFor(id)
        if (!spellIds.has(resolved)) note(`подкласс ${sub.id} · ${feature.name}: заклинание «${id}» отсутствует`)
      }
    }
  }
}

// --- Виды ---
for (const species of ref.species) {
  if (species.speed === undefined) note(`вид ${species.id}: нет скорости`)
  if (!species.size) note(`вид ${species.id}: нет размера`)
  if (!species.traits?.length && !species.lineages?.length && !species.innateSpells?.length) note(`вид ${species.id}: нет черт, линий и заклинаний`)
  for (const lineage of species.lineages ?? []) if (!lineage.name) note(`вид ${species.id}: линия без названия`)
  for (const spell of species.innateSpells ?? []) {
    const id = spellIdFor(spell.id)
    if (!spellIds.has(id)) note(`вид ${species.id}: врождённое заклинание «${spell.id}» отсутствует`)
  }
}

// --- Предыстории ---
for (const bg of ref.backgrounds) {
  if ((bg.skills?.length ?? 0) !== 2) note(`предыстория ${bg.id}: навыков ${bg.skills?.length ?? 0} вместо 2`)
  if ((bg.scores?.length ?? 0) !== 3) note(`предыстория ${bg.id}: характеристик ${bg.scores?.length ?? 0} вместо 3`)
  if (bg.feat && !featIds.has(bg.feat) && !bg.feat.startsWith('initiate-')) note(`предыстория ${bg.id}: черта «${bg.feat}» отсутствует`)
  for (const raw of bg.items ?? []) {
    const id = raw.replace(/\*\d+$/, '')
    if (isId(id) && !specialGear.has(id) && !itemIds.has(id)) note(`предыстория ${bg.id}: предмет «${raw}» отсутствует в каталоге`)
  }
}

// --- Черты ---
const featCards = details.get('feats')
for (const feat of ref.feats) {
  if (!feat.category) note(`черта ${feat.id}: нет категории`)
  if (!featCards?.get(feat.id)) note(`черта ${feat.id}: нет карточки`)
}

// --- Заклинания ---
const casterLevels: Record<string, [number, number]> = { bard: [0, 9], cleric: [0, 9], druid: [0, 9], paladin: [1, 5], ranger: [1, 5], sorcerer: [0, 9], warlock: [0, 9], wizard: [0, 9], artificer: [0, 5] }
for (const spell of catalog.spells) {
  // Метки wow-* у заклинаний приходят с dnd.su, отдельные страницы классов есть только у рыцаря смерти и колдуна.
  for (const id of spell.classes) if (!classIds.has(id) && !id.startsWith('wow-')) note(`заклинание ${spell.id}: неизвестный класс ${id}`)
  if (!spell.text) for (const key of ['casting', 'range', 'components', 'duration'] as const) {
    if (!spell[key]) note(`заклинание ${spell.id}: нет поля ${key}`)
  }
}
for (const [classId, [min, max]] of Object.entries(casterLevels)) {
  for (let level = min; level <= max; level++) {
    const count = catalog.spells.filter(spell => spell.classes.includes(classId) && spell.level === level).length
    if (!count) note(`заклинания класса ${classId}: пуст список уровня ${level}`)
  }
}
for (const [table, value] of Object.entries({ bonusSpells: srd.bonusSpells, landSpells: srd.landSpells })) {
  for (const [owner, byLevel] of Object.entries(value as Record<string, Record<string, string[]>>)) {
    for (const [level, ids] of Object.entries(byLevel)) for (const id of ids) {
      if (!spellIds.has(spellIdFor(id))) note(`${table} ${owner} · ${level} ур.: заклинание «${id}» отсутствует`)
    }
  }
}

// --- Предметы ---
for (const item of catalog.items) {
  if (!item.name) note(`предмет ${item.id}: нет названия`)
  if (item.kind === 'magic' && item.attunement && item.attunementCondition === undefined) note(`предмет ${item.id}: не уточнено условие настройки`)
  if (item.kind === 'weapon' && !item.mastery && item.id !== 'unarmed') note(`оружие ${item.id}: нет свойства мастерства`)
  if (item.kind === 'armor' && (item.ac === undefined || item.ac === '')) note(`доспех ${item.id}: нет КД`)
}

// --- Звериные облики друида ---
const stats = beastStats as Record<string, any>
for (const beast of beasts as any[]) {
  const entry = stats[beast.id]
  if (!entry) { note(`зверь ${beast.id}: нет характеристик`); continue }
  for (const key of ['size', 'ac', 'speed', 'abilities', 'senses']) if (entry[key] === undefined || entry[key] === '') note(`зверь ${beast.id}: нет поля ${key}`)
  const abilities = entry.abilities ?? {}
  for (const key of ['СИЛ', 'ЛОВ', 'ТЕЛ', 'ИНТ', 'МДР', 'ХАР']) if (abilities[key] === undefined) note(`зверь ${beast.id}: нет характеристики ${key}`)
}

// --- Воззвания, метамагия, манёвры, выстрелы ---
const invocationIds = catalog.invocations.map(entry => entry.id)
for (const id of invocationIds) if (!(invocationsRu as Record<string, string>)[id]) note(`воззвание ${id}: нет русского описания`)
for (const id of Object.keys(metamagicRu)) if (!(metamagicRu as Record<string, string>)[id]) note(`метамагия ${id}: нет русского описания`)
for (const [id, text] of Object.entries(maneuversRu as Record<string, string>)) if (!text) note(`манёвр ${id}: пустое описание`)
for (const [id, entry] of Object.entries(arcaneShotsRu as Record<string, { name?: string; detail?: string }>)) {
  if (!entry.name || !entry.detail) note(`чародейный выстрел ${id}: неполное описание`)
}

console.log('сводка:', {
  classes: catalog.classes.length, subclasses: ref.subclasses.length, species: ref.species.length,
  backgrounds: ref.backgrounds.length, feats: ref.feats.length, spells: catalog.spells.length,
  items: catalog.items.length, beasts: (beasts as any[]).length,
  invocations: invocationIds.length, metamagic: Object.keys(metamagicRu).length,
  maneuvers: Object.keys(maneuversRu).length, arcaneShots: Object.keys(arcaneShotsRu).length,
})
console.log(`проблем: ${problems.length}`)
for (const problem of problems) console.log(' -', problem)
