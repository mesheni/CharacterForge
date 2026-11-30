import { Fragment } from 'react'
import { Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Edition } from '../catalog'
import type { DetailField } from '../details'
import { parseDescription, type DescriptionBlock } from '../description-text'
import type { PdfAbilityDetail, PdfItemDetail, PdfResolvedDescriptions, PdfSpellDetail } from './descriptions'
import { SRD_COPYRIGHT, type PdfModel } from './model'
import { PALETTE, PageFooter } from './shared'

export interface PdfExportOptions {
  templateEdition: Edition
  includeReference: boolean
  includeCombatNotes: boolean
  includeOverflowBio: boolean
  /** When defined, only features/spells/items whose key is present in this set are included. */
  includedKeys?: ReadonlySet<string>
}

export function defaultPdfExportOptions(edition: Edition): PdfExportOptions {
  return {
    templateEdition: edition,
    includeReference: true,
    includeCombatNotes: true,
    includeOverflowBio: true,
  }
}

const s = StyleSheet.create({
  page: {
    fontFamily: 'DejaVuSans',
    fontSize: 8.5,
    color: PALETTE.ink,
    backgroundColor: PALETTE.white,
    paddingTop: 26,
    paddingBottom: 34,
    paddingHorizontal: 30,
  },
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: PALETTE.accent,
    paddingBottom: 6,
    marginBottom: 10,
  },
  title: {
    fontFamily: 'DejaVuSans',
    fontWeight: 700,
    fontSize: 13,
    color: PALETTE.ink,
  },
  subTitle: {
    fontSize: 8.5,
    color: PALETTE.muted,
    marginTop: 2,
  },
  section: {
    marginBottom: 10,
  },
  sectionHeading: {
    fontWeight: 700,
    fontSize: 10.5,
    color: PALETTE.accent,
    borderBottomWidth: 0.75,
    borderBottomColor: PALETTE.accentSoft,
    paddingBottom: 2,
    marginBottom: 6,
  },
  card: {
    backgroundColor: PALETTE.white,
    borderWidth: 0.75,
    borderColor: PALETTE.borderLight,
    borderRadius: 3,
    padding: 7,
    marginBottom: 6,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 3,
  },
  cardTitle: {
    flexGrow: 1,
    flexBasis: 0,
    paddingRight: 8,
    fontWeight: 700,
    fontSize: 9.5,
    color: PALETTE.ink,
  },
  cardTag: {
    flexShrink: 0,
    fontSize: 7.5,
    color: PALETTE.accent,
    fontWeight: 700,
  },
  cardSub: {
    fontSize: 7.5,
    color: PALETTE.muted,
    marginBottom: 3,
  },
  metaBox: {
    marginBottom: 4,
    backgroundColor: PALETTE.panel,
    paddingHorizontal: 6,
    paddingVertical: 3.5,
    borderRadius: 2,
  },
  metaLine: {
    fontSize: 7.5,
    lineHeight: 1.35,
    color: PALETTE.ink,
  },
  metaLabel: {
    fontWeight: 700,
    color: PALETTE.muted,
  },
  paragraph: {
    fontSize: 8,
    lineHeight: 1.35,
    color: PALETTE.ink,
    marginBottom: 3,
  },
  lead: {
    fontSize: 8.2,
    fontWeight: 700,
    lineHeight: 1.35,
    color: PALETTE.ink,
    marginBottom: 3,
  },
  blockHeading: {
    fontWeight: 700,
    fontSize: 8.5,
    color: PALETTE.accent,
    marginTop: 3,
    marginBottom: 2,
  },
  blockSubHeading: {
    fontWeight: 700,
    fontSize: 8,
    color: PALETTE.ink,
    marginTop: 2,
    marginBottom: 1.5,
  },
  listItem: {
    fontSize: 8,
    lineHeight: 1.32,
    color: PALETTE.ink,
    marginBottom: 2,
    paddingLeft: 8,
  },
  chips: {
    fontSize: 7.8,
    color: PALETTE.muted,
    marginBottom: 3,
  },
  table: {
    marginTop: 3,
    marginBottom: 4,
    borderWidth: 0.5,
    borderColor: PALETTE.borderLight,
  },
  tableRow: {
    flexDirection: 'row',
    width: '100%',
    borderBottomWidth: 0.5,
    borderBottomColor: PALETTE.borderLight,
  },
  tableHeader: {
    backgroundColor: PALETTE.panel,
  },
  tableCell: {
    flexGrow: 1,
    flexBasis: 0,
    paddingHorizontal: 4,
    paddingVertical: 2.5,
    fontSize: 7.2,
    color: PALETTE.ink,
  },
  tableHeaderCell: {
    fontWeight: 700,
  },
})

function InlineFields({ fields }: { fields: ReadonlyArray<readonly [string, string]> }) {
  if (fields.length === 0) return null
  return (
    <View style={s.metaBox}>
      <Text style={s.metaLine}>
        {fields.map(([label, value], i) => (
          <Fragment key={i}>
            {i > 0 ? '  ·  ' : ''}
            <Text style={s.metaLabel}>{label}: </Text>
            {value}
          </Fragment>
        ))}
      </Text>
    </View>
  )
}

function renderDescriptionBlock(block: DescriptionBlock, idx: number) {
  switch (block.type) {
    case 'kicker':
      return <Text key={idx} style={s.cardSub}>{block.parts.join(' · ')}</Text>
    case 'meta':
      return <InlineFields key={idx} fields={block.fields} />
    case 'section':
      return <Text key={idx} style={s.blockHeading}>{block.level} ур. — {block.title}</Text>
    case 'heading':
      return <Text key={idx} style={block.sub ? s.blockSubHeading : s.blockHeading}>{block.text}</Text>
    case 'term':
      return <Text key={idx} style={s.blockSubHeading}>{block.text}</Text>
    case 'fact':
      return (
        <Text key={idx} style={s.paragraph}>
          <Text style={s.metaLabel}>{block.label}: </Text>{block.value}
        </Text>
      )
    case 'lead':
      return <Text key={idx} style={s.lead}>{block.text}</Text>
    case 'lore':
      return (
        <View key={idx}>
          {block.paragraphs.map((p, i) => <Text key={i} style={s.paragraph}>{p}</Text>)}
        </View>
      )
    case 'paragraph':
      return <Text key={idx} style={s.paragraph}>{block.text}</Text>
    case 'list':
      return (
        <View key={idx}>
          {block.items.map((item, i) => (
            <Text key={i} style={s.listItem}>{block.ordered ? `${i + 1}. ` : '• '}{item}</Text>
          ))}
        </View>
      )
    case 'chips':
      return <Text key={idx} style={s.chips}>{block.items.join(' • ')}</Text>
    case 'die':
      return <Text key={idx} style={s.blockSubHeading}>{block.text}</Text>
    case 'table':
      return (
        <View key={idx} style={s.table}>
          <View style={[s.tableRow, s.tableHeader]}>
            {block.headers.map((h, i) => (
              <Text key={i} style={[s.tableCell, s.tableHeaderCell]}>{h}</Text>
            ))}
          </View>
          {block.rows.map((row, r) => (
            <View key={r} style={s.tableRow}>
              {row.map((cell, c) => (
                <Text key={c} style={s.tableCell}>{cell}</Text>
              ))}
            </View>
          ))}
        </View>
      )
  }
}

function stripDuplicatePrereq(text: string, fields: DetailField[]): string {
  if (!fields.some(([label]) => label === 'Требования')) return text
  return text.replace(/^Требовани[ея]:[^\n]*(?:\n+|$)/i, '')
}

function ParsedBody({ text, species }: { text: string; species?: boolean }) {
  if (!text.trim()) return null
  const blocks = parseDescription(text, { species })
  return <>{blocks.map(renderDescriptionBlock)}</>
}

function isIncluded(key: string, options: PdfExportOptions): boolean {
  return !options.includedKeys || options.includedKeys.has(key)
}

function bioEntries(model: PdfModel): Array<[string, string]> {
  const out: Array<[string, string]> = []
  if (model.appearance) out.push(['Внешность', model.appearance])
  if (model.story) out.push(['Предыстория и заметки', model.story])
  if (model.bonds) out.push(['Привязанности', model.bonds])
  if (model.goals) out.push(['Цели и идеалы', model.goals])
  if (model.languages.length > 0) out.push(['Языки', model.languages.join(', ')])
  if (model.allProfs.length > 0) out.push(['Владения', model.allProfs.join(', ')])
  if (model.tools.length > 0) out.push(['Инструменты', model.tools.join(', ')])
  return out
}

export function selectIncludedReference(
  model: PdfModel,
  details: PdfResolvedDescriptions | undefined,
  options: PdfExportOptions,
) {
  if (!options.includeReference) {
    return {
      features: [] as PdfAbilityDetail[],
      spells: [] as PdfSpellDetail[],
      items: [] as PdfItemDetail[],
      combatNotes: [] as Array<[string, string]>,
      bio: [] as Array<[string, string]>,
    }
  }
  const features = (details?.features ?? []).filter((f) => isIncluded(f.key, options))
  const spells = (details?.spells ?? []).filter((sp) => isIncluded(sp.key, options))
  const items = (details?.items ?? []).filter((it) => isIncluded(it.key, options))
  const combatNotes = options.includeCombatNotes ? model.combatNotes : []
  const bio = options.includeOverflowBio ? bioEntries(model) : []
  return { features, spells, items, combatNotes, bio }
}

export function hasReferenceContent(
  model: PdfModel,
  details: PdfResolvedDescriptions | undefined,
  options: PdfExportOptions,
): boolean {
  const sel = selectIncludedReference(model, details, options)
  return (
    sel.features.length > 0 ||
    sel.spells.length > 0 ||
    sel.items.length > 0 ||
    sel.combatNotes.length > 0 ||
    sel.bio.length > 0
  )
}

export function ReferenceSheetPage({
  model,
  details,
  options,
}: {
  model: PdfModel
  details?: PdfResolvedDescriptions
  options: PdfExportOptions
}) {
  const sel = selectIncludedReference(model, details, options)
  if (
    sel.features.length === 0 &&
    sel.spells.length === 0 &&
    sel.items.length === 0 &&
    sel.combatNotes.length === 0 &&
    sel.bio.length === 0
  ) {
    return null
  }

  return (
    <Page size="A4" style={s.page} wrap>
      <View style={s.header}>
        <Text style={s.title}>{model.name} — Справочник персонажа</Text>
        <Text style={s.subTitle}>{model.classesWithSubclasses} • {model.speciesSummary} • {model.backgroundName} • {model.rules}</Text>
      </View>

      {sel.features.length > 0 && (
        <View style={s.section}>
          <Text minPresenceAhead={24} style={s.sectionHeading}>Способности, умения и черты</Text>
          {sel.features.map((f) => (
            <View key={f.key} style={s.card}>
              <View style={s.cardHead}>
                <Text minPresenceAhead={18} style={s.cardTitle}>{f.name}</Text>
                <Text style={s.cardTag}>{f.source}{f.level ? ` · ${f.level} ур.` : ''}</Text>
              </View>
              <InlineFields fields={f.fields} />
              {f.note ? <Text style={s.cardSub}>{f.note}</Text> : null}
              {f.description ? <ParsedBody text={stripDuplicatePrereq(f.description, f.fields)} species={f.isSpecies} /> : null}
            </View>
          ))}
        </View>
      )}

      {sel.spells.length > 0 && (
        <View style={s.section}>
          <Text minPresenceAhead={24} style={s.sectionHeading}>Заклинания</Text>
          {sel.spells.map((sp) => (
            <View key={sp.key} style={s.card}>
              <View style={s.cardHead}>
                <Text minPresenceAhead={18} style={s.cardTitle}>{sp.name}</Text>
                <Text style={s.cardTag}>{sp.level === 0 ? 'Заговор' : `${sp.level} ур.`} · {sp.status}</Text>
              </View>
              <InlineFields fields={sp.fields} />
              {sp.description ? <ParsedBody text={sp.description} /> : null}
            </View>
          ))}
        </View>
      )}

      {sel.items.length > 0 && (
        <View style={s.section}>
          <Text minPresenceAhead={24} style={s.sectionHeading}>Снаряжение и предметы</Text>
          {sel.items.map((it) => (
            <View key={it.key} style={s.card}>
              <View style={s.cardHead}>
                <Text minPresenceAhead={18} style={s.cardTitle}>{it.name}</Text>
                <Text style={s.cardTag}>{it.isMagic ? 'Магический предмет' : it.state}</Text>
              </View>
              <InlineFields fields={it.fields} />
              {it.description ? <ParsedBody text={it.description} /> : null}
            </View>
          ))}
        </View>
      )}

      {sel.combatNotes.length > 0 && (
        <View style={s.section}>
          <Text minPresenceAhead={24} style={s.sectionHeading}>Боевые особенности и эффекты</Text>
          <View style={s.card}>
            {sel.combatNotes.map(([label, value], idx) => (
              <Text key={idx} style={s.listItem}>
                <Text style={s.metaLabel}>{label}: </Text>{value}
              </Text>
            ))}
          </View>
        </View>
      )}

      {sel.bio.length > 0 && (
        <View style={s.section}>
          <Text minPresenceAhead={24} style={s.sectionHeading}>Биография, внешность и владения</Text>
          {sel.bio.map(([label, value], idx) => (
            <View key={idx} style={s.card}>
              <Text style={s.blockSubHeading}>{label}</Text>
              <Text style={s.paragraph}>{value}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={[s.cardSub, { marginTop: 4 }]}>{SRD_COPYRIGHT[model.edition]}</Text>
      <PageFooter name={model.name} edition={model.edition} />
    </Page>
  )
}
