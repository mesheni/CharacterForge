import fs from 'node:fs'
import path from 'node:path'
import { detailFor, classFeatureDescription, subclassFeatureDescription, type RuleDescriptions } from '../src/details'
import type { Edition } from '../src/catalog'

// Заменяет пересказы умений в features.json точными фрагментами описаний
// классов и подклассов, опубликованных из dnd.su. Ключи, для которых
// фрагмент не находится, выводятся для ручной проверки.

const root = path.resolve('public/reference-details')
const apply = process.argv.includes('--apply')
const editions: Edition[] = ['2014', '2024']

for (const edition of editions) {
  const read = (section: string): RuleDescriptions => JSON.parse(fs.readFileSync(path.join(root, edition, section + '.json'), 'utf8'))
  const classes = read('classes')
  const subclasses = read('subclasses')
  const file = path.join(root, edition, 'features.json')
  const features: RuleDescriptions = JSON.parse(fs.readFileSync(file, 'utf8'))
  let replaced = 0
  const unresolved: string[] = []
  for (const [key, current] of Object.entries(features)) {
    const match = /^features\/(.+)\/(\d+)\/([^/]+)$/.exec(key)
    if (!match) {
      unresolved.push(key + ' · не разобрать ключ')
      continue
    }
    const [, owner, level, name] = match
    let exact: string | undefined
    if (owner.includes('|')) {
      const descriptionId = detailFor(edition, 'subclasses', owner)?.descriptionId ?? owner
      exact = subclassFeatureDescription(subclasses, {subclassId: descriptionId, level: Number(level), name})
    } else {
      exact = classFeatureDescription(classes, {classId: owner, level: Number(level), name})
    }
    if (!exact) {
      unresolved.push(key + ' · нет фрагмента в тексте')
      continue
    }
    if (exact !== current) {
      features[key] = exact
      replaced++
    }
  }
  console.log(`=== ${edition}: заменено ${replaced} из ${Object.keys(features).length}; не найдено ${unresolved.length}`)
  for (const line of unresolved) console.log('  · ' + line)
  if (apply && replaced) {
    fs.writeFileSync(file, JSON.stringify(features, null, 2) + '\n', 'utf8')
    console.log(`  записано в ${path.relative(process.cwd(), file)}`)
  } else if (!apply) {
    console.log('  сухой запуск, добавьте --apply для записи')
  }
}
