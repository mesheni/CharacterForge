import { catalogs, catalogFor, itemLabel, spellLabel, type Edition } from '../src/catalog'
import { reference } from '../src/reference'

// Сверка названий и механических данных с русскими записями dnd.su / next.dnd.su.
// Для записей, которых нет на сайте (перевод SRD), расхождений быть не должно по определению.

const limit = 200
const editions: Edition[] = ['2014', '2024']

for (const edition of editions) {
  const catalog = catalogFor(edition, 'all')
  const ref = reference[edition]
  const problems: string[] = []
  const add = (section: string, id: string, field: string, ours: unknown, theirs: unknown) => {
    if (JSON.stringify(ours) === JSON.stringify(theirs)) return
    problems.push(`[${section}] ${id} · ${field}\n    у нас:  ${JSON.stringify(ours)}\n    dnd.su: ${JSON.stringify(theirs)}`)
  }

  const refSpecies = new Map(ref.species.map(entry => [entry.id, entry]))
  for (const species of catalog.species) {
    const card = refSpecies.get(species.id)
    if (!card) continue
    add('виды', species.id, 'name', species.name, card.ru)
    if (card.speed !== undefined) add('виды', species.id, 'speed', species.speed, card.speed)
    if (card.size) add('виды', species.id, 'size', species.size, card.size)
    if (card.traits) add('виды', species.id, 'traits', species.traits, card.traits)
    if (card.lineages) add('виды', species.id, 'lineages', species.lineages?.map(entry => ({ id: entry.id, name: entry.name })), card.lineages.map(entry => ({ id: entry.id, name: entry.name })))
  }

  const refBackgrounds = new Map(ref.backgrounds.map(entry => [entry.id, entry]))
  for (const background of catalog.backgrounds) {
    const card = refBackgrounds.get(background.id)
    if (!card) continue
    add('предыстории', background.id, 'name', background.name, card.ru)
    if (card.trait || card.feature) add('предыстории', background.id, 'trait', background.trait, card.feature ?? card.trait)
    if (card.tool !== undefined) add('предыстории', background.id, 'tool', background.tool, card.tool)
    if (card.skills) add('предыстории', background.id, 'skills', [...background.skills].sort(), [...card.skills].sort())
    if (card.scores) add('предыстории', background.id, 'scores', [...background.scores].sort(), [...card.scores].sort())
    if (card.gold !== undefined) add('предыстории', background.id, 'gold', background.pack?.gold, card.gold)
  }

  for (const entry of catalog.referenceFeats) {
    add('черты', entry.id, 'name', entry.ru, entry.ru)
  }

  const baseClasses = new Map(catalogs[edition].classes.map(entry => [entry.id, entry]))
  for (const card of ref.classes) {
    const current = baseClasses.get(card.id)
    if (!current) continue
    add('классы', card.id, 'name', current.name, card.ru)
  }

  for (const [classId, options] of Object.entries(catalog.subclassOptions)) {
    const cards = ref.subclasses.filter(entry => entry.classId === classId)
    for (const option of options) {
      const card = cards.find(entry => entry.id === option.id) ?? (option.id === 'default'
        ? cards.find(entry => {
            const names = [entry.name, entry.ru, entry.id].map(name => name.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim())
            const ours = option.name.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
            return names.includes(ours)
          })
        : undefined)
      if (!card || option.id === 'default' && !cards.some(entry => entry.id === option.id)) {
        if (card && card.ru && option.id !== 'default') add('подклассы', classId + '/' + option.id, 'name', option.name, card.ru)
        continue
      }
      if (option.id !== 'default') add('подклассы', classId + '/' + option.id, 'name', option.name, card.ru)
    }
  }

  for (const spell of catalog.spells) {
    const card = ref.spells.find(entry => (entry.id === spell.id || spell.id === (entry as { alias?: string }).alias))
    if (card?.ru) add('заклинания', spell.id, 'name', spellLabel(spell), card.ru)
  }

  const refItems = new Map(ref.items.map(entry => [entry.id, entry]))
  for (const item of catalog.items) {
    const card = refItems.get(item.id)
    if (card?.ru) add('предметы', item.id, 'name', itemLabel(item), card.ru)
  }

  console.log(`\n=== ${edition}: расхождений ${problems.length} ===`)
  console.log(problems.slice(0, limit).join('\n'))
  if (problems.length > limit) console.log(`… ещё ${problems.length - limit}`)
}
