import fs from 'node:fs'
import path from 'node:path'
import { detailEntries, descriptionFor, detailFor, classFeatureDescription, subclassFeatureDescription, type RuleDescriptions } from '../src/details'
import type { Edition } from '../src/catalog'

// Диагностика покрытия: группирует карточки умений без описания по причинам
// (нет текста класса/подкласса, нет заголовков уровня, имя не совпало и т. п.).
// Запуск: npx vite-node scripts/diagnose-features.ts [2014|2024]

const root = path.resolve('public/reference-details')
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, '')
const wanted = process.argv[2] as Edition | undefined

for (const edition of (wanted ? [wanted] : ['2014', '2024']) as Edition[]) {
  const read = (section: string): RuleDescriptions => JSON.parse(fs.readFileSync(path.join(root, edition, section + '.json'), 'utf8'))
  const classes = read('classes')
  const subclasses = read('subclasses')
  const data = { species: read('species'), backgrounds: read('backgrounds'), feats: read('feats'), spells: read('spells'), items: read('items'), classes, subclasses, features: read('features') }
  const stats = new Map<string, number>()
  const samples = new Map<string, string[]>()
  for (const [id, card] of detailEntries(edition).get('features') ?? []) {
    const own = descriptionFor(data.features, 'features', id)
    let owner = ''
    let text: string | undefined
    let exact: string | undefined
    if (card.classFeature) {
      owner = 'class'
      text = descriptionFor(classes, 'classes', card.classFeature.classId)
      exact = classFeatureDescription(classes, card.classFeature)
    } else if (card.subclassFeature) {
      owner = 'subclass'
      const descriptionId = detailEntries(edition).get('subclasses')?.get(card.subclassFeature.subclassId)?.descriptionId ?? card.subclassFeature.subclassId
      text = descriptionFor(subclasses, 'subclasses', descriptionId)
      exact = subclassFeatureDescription(subclasses, {...card.subclassFeature, subclassId: descriptionId})
    } else owner = 'none'
    if (own || exact) continue
    const level = card.classFeature?.level ?? card.subclassFeature?.level
    const headings = text ? [...text.matchAll(/(?:^|\n)(?:(?:\d+)-й уровень [—·]|Уровень \d+:)\s*[^\n]+/gu)].map(match => match[0].trim()).filter(line => level === undefined || /(\d+)-й|Уровень (\d+)/.test(line) && new RegExp(`(?:^|\\D)${level}(?:-й|:)`).test(line)) : []
    const key = !text ? `${owner}/нет текста` : headings.length === 0 ? `${owner}/нет заголовков уровня` : headings.length > 1 ? `${owner}/несколько заголовков уровня (${headings.length})` : `${owner}/один заголовок, имя не совпало`
    stats.set(key, (stats.get(key) ?? 0) + 1)
    if (!samples.has(key)) samples.set(key, [])
    if (samples.get(key)!.length < 6) samples.get(key)!.push(`${id} → ${card.name} [${level}] :: ${headings.join(' | ')}`)
  }
  console.log(`\n=== ${edition}`)
  for (const [key, count] of [...stats].sort((a, b) => b[1] - a[1])) {
    console.log(`${key}: ${count}`)
    for (const sample of samples.get(key)!) console.log('   · ' + sample)
  }
}
