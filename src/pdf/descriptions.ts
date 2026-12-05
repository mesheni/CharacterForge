import { itemLabel, spellLabel, type Edition } from '../catalog'
import {
  classFeatureDescription,
  descriptionFor,
  detailFor,
  speciesTraitDescription,
  subclassFeatureDescription,
  type DetailField,
  type DetailSection,
  type RuleDescriptions,
} from '../details'
import type { Sheet } from '../rules'
import { inventoryItemState } from '../sheet'

export type PdfAbilityDetail = {
  key: string
  name: string
  source: string
  level?: number
  note?: string
  fields: DetailField[]
  description?: string
  isSpecies?: boolean
}

export type PdfSpellDetail = {
  key: string
  id: string
  name: string
  level: number
  status: string
  fields: DetailField[]
  description?: string
}

export type PdfItemDetail = {
  key: string
  id: string
  name: string
  state: string
  isMagic: boolean
  fields: DetailField[]
  description?: string
}

export type PdfResolvedDescriptions = {
  features: PdfAbilityDetail[]
  spells: PdfSpellDetail[]
  items: PdfItemDetail[]
}

export type SectionLoader = (edition: Edition, section: DetailSection) => Promise<RuleDescriptions>

const cachedSections = new Map<string, Promise<RuleDescriptions>>()

export function defaultSectionLoader(edition: Edition, section: DetailSection): Promise<RuleDescriptions> {
  const key = `${edition}/${section}`
  const existing = cachedSections.get(key)
  if (existing) return existing
  const base = import.meta.env?.BASE_URL ?? '/'
  const load = (path: string) =>
    fetch(`${base}reference-details/${path}.json`).then((response) => {
      if (!response.ok) throw new Error('Не удалось загрузить правила')
      return response.json() as Promise<RuleDescriptions>
    })
  // Точные тексты черт видов лежат в отдельном файле с ключами species/<вид>/<черта>.
  const request = (section === 'species'
    ? Promise.all([load(key), load(`${key}-traits`).catch(() => ({} as RuleDescriptions))]).then(([data, traits]) => ({ ...data, ...traits }))
    : load(key)).catch((error) => {
      cachedSections.delete(key)
      throw error
    })
  cachedSections.set(key, request)
  return request
}

export async function loadPdfDescriptions(
  edition: Edition,
  sheet: Sheet,
  loader: SectionLoader = defaultSectionLoader,
): Promise<PdfResolvedDescriptions> {
  const needed = new Set<DetailSection>()

  const featureCards = sheet.features.map((feature, index) => {
    const entry = feature.detailRef
    const card = entry ? detailFor(edition, entry.section, entry.id) : undefined
    if (entry) needed.add(entry.section)
    if (card?.classFeature) needed.add('classes')
    if (card?.subclassFeature) needed.add('subclasses')
    return { index, feature, entry, card }
  })

  const uniqueSpells = new Map<string, { spell: Sheet['magic'][number]['spells'][number]['spell']; status: string }>()
  for (const source of sheet.magic) {
    for (const { spell, status } of source.spells) {
      const existing = uniqueSpells.get(spell.id)
      if (existing) {
        if (!existing.status.includes(status)) existing.status += ' / ' + status
      } else {
        uniqueSpells.set(spell.id, { spell, status })
      }
    }
  }
  if (uniqueSpells.size > 0) needed.add('spells')
  if (sheet.items.length > 0) needed.add('items')

  const loadedEntries = await Promise.all(
    [...needed].map(async (section) => [section, await loader(edition, section).catch(() => ({} as RuleDescriptions))] as const),
  )
  const sections = new Map<DetailSection, RuleDescriptions>(loadedEntries)
  const classesData = sections.get('classes')
  const subclassesData = sections.get('subclasses')

  const features: PdfAbilityDetail[] = featureCards.map(({ index, feature, entry, card }) => {
    const sectionData = entry ? sections.get(entry.section) : undefined
    const subclassFeature = card?.subclassFeature
    const subclassId =
      subclassFeature &&
      (detailFor(edition, 'subclasses', subclassFeature.subclassId)?.descriptionId ?? subclassFeature.subclassId)

    const fullDescription =
      (sectionData && entry && descriptionFor(sectionData, entry.section, card?.descriptionId ?? entry.id)) ||
      (classesData && card?.classFeature && classFeatureDescription(classesData, card.classFeature)) ||
      (subclassesData &&
        subclassFeature &&
        subclassId &&
        subclassFeatureDescription(subclassesData, { ...subclassFeature, subclassId })) ||
      card?.summary ||
      card?.original

    // Черта вида: только её описание, без таблицы параметров вида.
    const isSpeciesTrait = entry?.section === 'species' && Boolean(card) && feature.name !== card?.name
    const speciesTraits = (card?.fields.find(([label]) => label === 'Особенности')?.[1] ?? '').split(', ')
    // Точный текст черты из species-traits.json; старый разбор по заголовкам — запасной вариант.
    const traitDescription = isSpeciesTrait && sectionData
      ? descriptionFor(sectionData, 'species', `${entry.id}/${feature.name}`)
      : undefined
    const description = isSpeciesTrait
      ? traitDescription || (fullDescription && speciesTraitDescription(fullDescription, feature.name, speciesTraits)) || undefined
      : fullDescription

    const note =
      feature.detail && (!description || !description.includes(feature.detail.trim()))
        ? feature.detail.trim()
        : undefined

    return {
      key: `feature:${index}:${feature.name}`,
      name: feature.name,
      source: feature.source,
      level: feature.level,
      note,
      fields: isSpeciesTrait ? [] : card?.fields ?? [],
      description: description || (!note ? feature.detail : undefined),
      isSpecies: entry?.section === 'species',
    }
  })

  const spellsData = sections.get('spells')
  const spells: PdfSpellDetail[] = [...uniqueSpells.values()]
    .sort((a, b) => a.spell.level - b.spell.level || spellLabel(a.spell).localeCompare(spellLabel(b.spell), 'ru'))
    .map(({ spell, status }) => {
      const card = detailFor(edition, 'spells', spell.id)
      const fullDescription =
        (spellsData && descriptionFor(spellsData, 'spells', card?.descriptionId ?? spell.id)) ||
        card?.summary ||
        card?.original
      return {
        key: `spell:${spell.id}`,
        id: spell.id,
        name: spellLabel(spell),
        level: spell.level,
        status,
        fields: card?.fields ?? [],
        description: fullDescription,
      }
    })

  const itemsData = sections.get('items')
  const items: PdfItemDetail[] = sheet.items.map((item, index) => {
    const card = detailFor(edition, 'items', item.id)
    const catalogItem = sheet.catalog.items.find((entry) => entry.id === item.id)
    const isMagic =
      sheet.attunedItems.includes(item.id) ||
      Boolean(sheet.itemEffects[item.id]) ||
      Boolean(catalogItem?.rarity) ||
      catalogItem?.kind === 'magic'
    const fullDescription =
      (itemsData && descriptionFor(itemsData, 'items', card?.descriptionId ?? item.id)) ||
      card?.summary ||
      card?.original
    return {
      key: `item:${index}:${item.id}`,
      id: item.id,
      name: catalogItem ? itemLabel(catalogItem) : item.name,
      state: inventoryItemState(sheet, item),
      isMagic,
      fields: card?.fields ?? [],
      description: fullDescription,
    }
  })

  return { features, spells, items }
}
