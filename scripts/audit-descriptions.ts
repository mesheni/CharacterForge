import fs from 'node:fs'
import path from 'node:path'
import { detailEntries, descriptionFor, classFeatureDescription, subclassFeatureDescription, type RuleDescriptions } from '../src/details'
import type { Edition } from '../src/catalog'

// Проверка точных описаний: каждая карточка должна показывать текст dnd.su,
// а не пересказ из features.json, если его можно собрать из описания класса.

const root = path.resolve('public/reference-details')
const editions: Edition[] = ['2014', '2024']

for (const edition of editions) {
  const read = (section: string): RuleDescriptions => JSON.parse(fs.readFileSync(path.join(root, edition, section + '.json'), 'utf8'))
  const data = {
    species: read('species'), backgrounds: read('backgrounds'), feats: read('feats'),
    spells: read('spells'), items: read('items'), classes: read('classes'),
    subclasses: read('subclasses'), features: read('features'),
  }
  const sections = detailEntries(edition)
  const missing: string[] = []
  const fallbackOnly: string[] = []
  const paraphrases: string[] = []
  let featureCards = 0

  for (const section of ['species', 'backgrounds', 'feats', 'spells', 'items', 'classes', 'subclasses'] as const) {
    for (const [id, card] of sections.get(section) ?? []) {
      const url = card.url ?? ''
      if (!url) continue
      const text = descriptionFor(data[section], section, card.descriptionId ?? id)
      if (!text) missing.push(`${section}/${id}`)
    }
  }

  for (const [id, card] of sections.get('features') ?? []) {
    featureCards++
    const own = descriptionFor(data.features, 'features', id)
    const viaClass = card.classFeature && classFeatureDescription(data.classes, card.classFeature)
    const viaSubclass = card.subclassFeature && (() => {
      const descriptionId = detailEntries(edition).get('subclasses')?.get(card.subclassFeature!.subclassId)?.descriptionId
      return subclassFeatureDescription(data.subclasses, {...card.subclassFeature!, subclassId: descriptionId ?? card.subclassFeature!.subclassId})
    })()
    const resolved = own || viaClass || viaSubclass
    if (!resolved) missing.push(`features/${id}`)
    else if (!own && (viaClass || viaSubclass)) fallbackOnly.push(`features/${id}`)
    else if (own && (viaClass || viaSubclass) && own !== (viaClass || viaSubclass)) {
      const squash = (value: string) => value.replace(/\s+/g, ' ').trim()
      if (squash(own) !== squash(viaClass || viaSubclass!)) paraphrases.push(`features/${id}`)
    }
  }

  console.log(`\n=== ${edition}: карточек умений ${featureCards}, описаний в features.json ${Object.keys(data.features).length}`)
  console.log(`нет описания вовсе: ${missing.length}`)
  for (const line of missing) console.log('  · ' + line)
  console.log(`описание только из класса/подкласса: ${fallbackOnly.length}`)
  for (const line of fallbackOnly.slice(0, 20)) console.log('  · ' + line)
  console.log(`features.json расходится с текстом класса: ${paraphrases.length}`)
  for (const line of paraphrases) console.log('  · ' + line)
}
