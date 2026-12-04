import { Fragment } from 'react'
import { Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ability } from '../catalog'
import { sign } from '../rules'
import type { PdfResolvedDescriptions } from './descriptions'
import { ABILITY_SHORT_BY_ID, splitEquipment, truncateForBox, type PdfModel } from './model'
import { ReferenceSheetPage, type PdfExportOptions } from './reference-sheet'

export type Sheet2014Templates = {
  page1: string
  page2: string
  page3: string
}

const clip = (text: string, max: number) => truncateForBox(text, max).preview

const PAGE_W = 595.276
const PAGE_H = 841.89

const s = StyleSheet.create({
  page: {
    fontFamily: 'DejaVuSans',
    fontSize: 7.5,
    color: '#171717',
    backgroundColor: '#FFFFFF',
  },
  canvas: {
    width: PAGE_W,
    height: PAGE_H,
    position: 'relative',
  },
  bg: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PAGE_W,
    height: PAGE_H,
  },
  field: {
    position: 'absolute',
    justifyContent: 'center',
  },
  fieldTop: {
    position: 'absolute',
    justifyContent: 'flex-start',
  },
  text: {
    fontFamily: 'DejaVuSans',
    fontSize: 7.5,
    color: '#171717',
    lineHeight: 1.2,
  },
  textSm: {
    fontFamily: 'DejaVuSans',
    fontSize: 6.7,
    color: '#171717',
    lineHeight: 1.18,
  },
  textXs: {
    fontFamily: 'DejaVuSans',
    fontSize: 6.1,
    color: '#171717',
    lineHeight: 1.15,
  },
  centerBold: {
    fontFamily: 'DejaVuSans',
    fontWeight: 700,
    textAlign: 'center',
    color: '#171717',
  },
  centerNum: {
    fontFamily: 'DejaVuSans',
    textAlign: 'center',
    color: '#171717',
  },
  dot: {
    position: 'absolute',
    backgroundColor: '#171717',
    borderRadius: 99,
  },
  check: {
    position: 'absolute',
    fontFamily: 'DejaVuSans',
    fontWeight: 700,
    fontSize: 11.5,
    color: '#171717',
    lineHeight: 1,
  },
})

const ABILITY_ORDER: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha']
const ABILITY_SCORE_TOPS = [185.8, 255.8, 325.1, 395.1, 464.5, 533.8]
const ABILITY_MOD_TOPS = [217.4, 287.4, 356.7, 426.8, 496.1, 565.5]
const SAVE_BOX_TOPS = [237.2, 250.1, 263.5, 276.6, 289.7, 302.8]
const SAVE_VAL_TOPS = [236.7, 249.8, 262.9, 276.1, 289.3, 302.3]

const SKILL_ROWS_2014: Array<{ id: string; boxTop: number; valTop: number }> = [
  { id: 'acrobatics', boxTop: 349.1, valTop: 348.7 },
  { id: 'athletics', boxTop: 362.4, valTop: 361.8 },
  { id: 'perception', boxTop: 375.5, valTop: 375.0 },
  { id: 'survival', boxTop: 388.5, valTop: 388.1 },
  { id: 'performance', boxTop: 401.5, valTop: 401.3 },
  { id: 'intimidation', boxTop: 414.7, valTop: 414.4 },
  { id: 'history', boxTop: 428.0, valTop: 427.5 },
  { id: 'sleight', boxTop: 440.9, valTop: 440.6 },
  { id: 'arcana', boxTop: 454.0, valTop: 453.9 },
  { id: 'medicine', boxTop: 467.2, valTop: 466.9 },
  { id: 'deception', boxTop: 480.5, valTop: 480.1 },
  { id: 'nature', boxTop: 493.7, valTop: 493.2 },
  { id: 'insight', boxTop: 506.9, valTop: 506.3 },
  { id: 'investigation', boxTop: 520.0, valTop: 519.5 },
  { id: 'religion', boxTop: 533.1, valTop: 532.6 },
  { id: 'stealth', boxTop: 546.2, valTop: 545.7 },
  { id: 'persuasion', boxTop: 559.4, valTop: 558.9 },
  { id: 'animals', boxTop: 572.5, valTop: 572.0 },
]

const COIN_TOPS = [618.4, 643.7, 668.9, 694.2, 719.4]

const SLOT_POSITIONS_2014: Array<{ left: number; top: number }> = [
  { left: 50.4, top: 340.9 },
  { left: 50.4, top: 563.2 },
  { left: 234.3, top: 177.7 },
  { left: 234.3, top: 397.1 },
  { left: 234.3, top: 617.5 },
  { left: 416.3, top: 177.7 },
  { left: 416.3, top: 342.9 },
  { left: 416.3, top: 508.0 },
  { left: 416.3, top: 644.9 },
]

const SPELL_ROW_GROUPS_2014: Record<number, { left: number; width: number; height: number; tops: number[] }> = {
  0: { left: 39.0, width: 154.1, height: 11.8, tops: [203.5, 217.1, 230.6, 244.2, 257.7, 271.4, 285.2, 298.8] },
  1: { left: 40.0, width: 153.6, height: 9.7, tops: [385.6, 399.2, 412.8, 426.5, 440.1, 453.7, 467.3, 481.0, 494.5, 508.1, 521.8, 535.4] },
  2: { left: 40.0, width: 153.6, height: 9.7, tops: [592.4, 606.1, 619.7, 633.2, 646.9, 660.5, 674.0, 687.7, 701.3, 714.9, 728.6, 742.2, 755.8] },
  3: { left: 224.0, width: 153.6, height: 9.7, tops: [206.9, 220.6, 234.2, 247.8, 261.4, 275.0, 288.6, 302.2, 315.8, 329.5, 343.1, 356.7, 370.3] },
  4: { left: 224.0, width: 153.6, height: 9.7, tops: [426.3, 440.0, 453.6, 467.2, 480.8, 494.4, 508.0, 521.6, 535.2, 548.9, 562.5, 576.1, 589.7] },
  5: { left: 224.0, width: 153.6, height: 9.7, tops: [646.7, 660.4, 674.0, 687.6, 701.2, 714.8, 728.4, 742.0, 755.8] },
  6: { left: 406.0, width: 153.6, height: 9.7, tops: [206.9, 220.5, 234.2, 247.8, 261.4, 275.0, 288.6, 302.2, 315.8] },
  7: { left: 406.0, width: 153.6, height: 9.7, tops: [372.0, 385.6, 399.3, 412.9, 426.5, 440.1, 453.7, 467.4, 481.0] },
  8: { left: 406.0, width: 153.6, height: 9.7, tops: [537.2, 550.8, 564.5, 578.0, 591.7, 605.3, 618.9] },
  9: { left: 406.0, width: 153.6, height: 9.7, tops: [674.1, 687.7, 701.4, 715.0, 728.6, 742.2, 755.8] },
}

export function Sheet2014Pages({
  model,
  details,
  templates,
  options,
}: {
  model: PdfModel
  details?: PdfResolvedDescriptions
  templates: Sheet2014Templates
  options: PdfExportOptions
}) {
  const abilityMap = new Map(model.abilities.map((a) => [a.id, a]))
  const skillMap = new Map(model.skillsAlphabetical.map((sk) => [sk.id, sk]))

  const profLines: string[] = []
  if (model.languages.length > 0) profLines.push(`Языки: ${model.languages.join(', ')}`)
  if (model.allProfs.length > 0) profLines.push(`Владения: ${model.allProfs.join(', ')}`)
  if (model.tools.length > 0) profLines.push(`Инструменты: ${model.tools.join(', ')}`)

  const equipmentLines = model.items.map((it) => {
    const qty = it.quantity > 1 ? ` ×${it.quantity}` : ''
    const att = it.attuned ? ' [настр.]' : ''
    return `• ${it.name}${qty}${att}`
  })
  const [equipmentFirst, equipmentRest] = splitEquipment(equipmentLines)

  const attackLines: string[] = []
  for (const atk of model.attacks) {
    attackLines.push(`• ${atk.name}: ${atk.bonus}, ${atk.damage}${atk.notes ? ` (${atk.notes})` : ''}`)
  }
  for (const [label, value] of model.combatNotes) {
    attackLines.push(`${label}: ${value}`)
  }

  const featureLines = model.allFeatures.map((f) => {
    const uses = f.uses ? ` [${f.uses}]` : ''
    return `• ${f.name}${uses}`
  })

  const primaryMagic = model.magicSources[0]
  const magicClassesLabel = model.magicSources.map((m) => m.name).join(' / ')
  const magicAbilityLabel = primaryMagic ? ABILITY_SHORT_BY_ID[primaryMagic.ability] : ''
  const magicSaveDc = primaryMagic ? String(primaryMagic.dc) : ''
  const magicAtk = primaryMagic ? sign(primaryMagic.attack) : ''

  const coinValues = [model.coins.cp, model.coins.sp, model.coins.ep, model.coins.gp, model.coins.pp]

  const extraFeaturesText = [
    model.resources.length > 0
      ? 'Ресурсы: ' + model.resources.map((r) => `${r.name}${r.uses ? ` (${r.uses})` : ''}`).join(', ')
      : '',
    model.pact ? `Магия договора: ячеек ${model.pact.count} (${model.pact.level} ур.)` : '',
    model.attunedNames.length > 0 ? `Настройка (${model.attunedNames.length}/${model.attunementLimit}): ${model.attunedNames.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <Fragment>
      {/* Page 1 */}
      <Page size={{ width: PAGE_W, height: PAGE_H }} style={s.page} wrap={false}>
        <View style={s.canvas}>
          <Image src={templates.page1} style={s.bg} />

          {/* Header */}
          <View style={[s.field, { left: 46.3, top: 95.4, width: 168.4, height: 20.3 }]}>
            <Text style={[s.text, { fontSize: 10, fontWeight: 700 }]}>{clip(model.name, 28)}</Text>
          </View>
          <View style={[s.field, { left: 262.7, top: 82.6, width: 102.9, height: 15.2 }]}>
            <Text style={s.textSm}>{clip(model.classesWithSubclasses, 24)}</Text>
          </View>
          <View style={[s.field, { left: 373.6, top: 82.6, width: 83.7, height: 15.2 }]}>
            <Text style={s.textSm}>{clip(model.backgroundName, 18)}</Text>
          </View>
          <View style={[s.field, { left: 261.7, top: 108.0, width: 103.9, height: 15.2 }]}>
            <Text style={s.textSm}>{clip(model.speciesSummary, 22)}</Text>
          </View>
          <View style={[s.field, { left: 373.0, top: 108.0, width: 87.5, height: 15.2 }]}>
            <Text style={s.textSm}>{clip(model.alignment, 18)}</Text>
          </View>
          <View style={[s.field, { left: 467.2, top: 108.0, width: 87.5, height: 15.2 }]}>
            <Text style={s.textSm}>{model.experience}</Text>
          </View>

          {/* ProfBonus & Passive */}
          <View style={[s.field, { left: 94.2, top: 200.2, width: 20.7, height: 16.1 }]}>
            <Text style={[s.centerBold, { fontSize: 9 }]}>{model.proficiency}</Text>
          </View>
          <View style={[s.field, { left: 31.4, top: 610.8, width: 20.7, height: 16.1 }]}>
            <Text style={[s.centerBold, { fontSize: 9 }]}>{model.passive}</Text>
          </View>

          {/* Abilities */}
          {ABILITY_ORDER.map((id, idx) => {
            const ab = abilityMap.get(id)
            if (!ab) return null
            return (
              <Fragment key={id}>
                <View style={[s.field, { left: 35.8, top: ABILITY_SCORE_TOPS[idx], width: 39.9, height: 24.8 }]}>
                  <Text style={[s.centerBold, { fontSize: 13 }]}>{ab.score}</Text>
                </View>
                <View style={[s.field, { left: 45.2, top: ABILITY_MOD_TOPS[idx], width: 20.7, height: 12.5 }]}>
                  <Text style={[s.centerBold, { fontSize: 8.5 }]}>{ab.signedMod}</Text>
                </View>
                {ab.save.proficient && (
                  <Text style={[s.check, { left: 96.5, top: SAVE_BOX_TOPS[idx] - 2.0 }]}>✓</Text>
                )}
                <View style={[s.field, { left: 109.6, top: SAVE_VAL_TOPS[idx], width: 14.0, height: 8.4 }]}>
                  <Text style={[s.centerNum, { fontSize: 6.8 }]}>{ab.save.signedValue}</Text>
                </View>
              </Fragment>
            )
          })}

          {/* Skills */}
          {SKILL_ROWS_2014.map((row) => {
            const sk = skillMap.get(row.id)
            if (!sk) return null
            return (
              <Fragment key={row.id}>
                {sk.proficient && (
                  <Text style={[s.check, { left: 96.5, top: row.boxTop - 2.0 }]}>✓</Text>
                )}
                <View style={[s.field, { left: 108.9, top: row.valTop, width: 14.0, height: 8.4 }]}>
                  <Text style={[s.centerNum, { fontSize: 6.8 }]}>{sk.signedValue}</Text>
                </View>
              </Fragment>
            )
          })}

          {/* Combat */}
          <View style={[s.field, { left: 227.6, top: 172.4, width: 26.6, height: 25.2 }]}>
            <Text style={[s.centerBold, { fontSize: 12 }]}>{model.ac}</Text>
          </View>
          <View style={[s.field, { left: 278.1, top: 172.4, width: 35.0, height: 32.2 }]}>
            <Text style={[s.centerBold, { fontSize: 12 }]}>{model.initiative}</Text>
          </View>
          <View style={[s.field, { left: 334.8, top: 172.4, width: 35.0, height: 32.2 }]}>
            <Text style={[s.centerBold, { fontSize: 10 }]}>{model.speed}</Text>
          </View>
          <View style={[s.field, { left: 283.0, top: 227.1, width: 86.8, height: 10.5 }]}>
            <Text style={[s.centerBold, { fontSize: 8.5 }]}>{model.hp}</Text>
          </View>
          <View style={[s.field, { left: 240.3, top: 345.4, width: 46.9, height: 8.9 }]}>
            <Text style={[s.centerNum, { fontSize: 7 }]}>{`${model.level}`}</Text>
          </View>
          <View style={[s.field, { left: 225.5, top: 358.0, width: 61.6, height: 20.3 }]}>
            <Text style={[s.centerBold, { fontSize: 9.5 }]}>{model.hitDice}</Text>
          </View>

          {/* Attacks & Combat Notes (below the grey weapon slots) */}
          <View style={[s.fieldTop, { left: 217.0, top: 476.9, width: 160.0, height: 111.0 }]}>
            <Text style={s.textXs}>{clip(attackLines.join('\n'), 450)}</Text>
          </View>

          {/* Coins & Equipment */}
          {coinValues.map((val, idx) => (
            <View key={idx} style={[s.field, { left: 223.4, top: COIN_TOPS[idx], width: 28.4, height: 17.1 }]}>
              <Text style={[s.centerBold, { fontSize: 8 }]}>{val > 0 ? val : ''}</Text>
            </View>
          ))}
          <View style={[s.fieldTop, { left: 266.0, top: 612.9, width: 112.0, height: 158.0 }]}>
            <Text style={s.textXs}>{clip(equipmentLines.join('\n'), 520)}</Text>
          </View>

          {/* Proficiencies & Languages */}
          <View style={[s.fieldTop, { left: 33.0, top: 645.9, width: 160.0, height: 126.0 }]}>
            <Text style={s.textXs}>{clip(profLines.join('\n\n'), 480)}</Text>
          </View>

          {/* Personality & Features */}
          <View style={[s.fieldTop, { left: 407.0, top: 239.9, width: 148.0, height: 34.0 }]}>
            <Text style={s.textXs}>{clip(model.goals, 140)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 407.0, top: 293.9, width: 148.0, height: 34.0 }]}>
            <Text style={s.textXs}>{clip(model.bonds, 140)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 401.0, top: 411.9, width: 160.0, height: 360.0 }]}>
            <Text style={s.textXs}>{clip(featureLines.join('\n'), 1350)}</Text>
          </View>
        </View>
      </Page>

      {/* Page 2 */}
      <Page size={{ width: PAGE_W, height: PAGE_H }} style={s.page} wrap={false}>
        <View style={s.canvas}>
          <Image src={templates.page2} style={s.bg} />

          <View style={[s.field, { left: 45.0, top: 98.9, width: 202.0, height: 23.0 }]}>
            <Text style={[s.text, { fontSize: 10, fontWeight: 700 }]}>{clip(model.name, 34)}</Text>
          </View>
          <View style={[s.field, { left: 368.0, top: 87.9, width: 90.0, height: 11.0 }]}>
            <Text style={s.textSm}>{model.size}</Text>
          </View>

          <View style={[s.fieldTop, { left: 31.0, top: 160.9, width: 164.0, height: 215.0 }]}>
            {model.portrait ? (
              <Image src={model.portrait} style={{ width: 164.0, height: 215.0, objectFit: 'cover' }} />
            ) : (
              <Text style={s.textSm}>{clip(model.appearance, 650)}</Text>
            )}
          </View>

          <View style={[s.fieldTop, { left: 215.0, top: 161.9, width: 181.0, height: 215.0 }]}>
            <Text style={s.textSm}>{clip(model.bonds, 750)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 217.0, top: 397.9, width: 346.0, height: 203.0 }]}>
            <Text style={s.textSm}>{clip(extraFeaturesText, 1200)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 32.0, top: 410.9, width: 164.0, height: 361.0 }]}>
            <Text style={s.textSm}>{clip(model.story, 1250)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 216.0, top: 622.9, width: 347.0, height: 156.0 }]}>
            <Text style={s.textSm}>{clip(equipmentLines.slice(18).join('\n'), 900)}</Text>
          </View>
        </View>
      </Page>

      {/* Page 3 (Spells) */}
      {(model.hasMagic || model.spells.length > 0) && (
        <Page size={{ width: PAGE_W, height: PAGE_H }} style={s.page} wrap={false}>
          <View style={s.canvas}>
            <Image src={templates.page3} style={s.bg} />

            <View style={[s.field, { left: 46.2, top: 99.2, width: 202.7, height: 20.3 }]}>
              <Text style={[s.text, { fontSize: 9, fontWeight: 700 }]}>{clip(magicClassesLabel, 34)}</Text>
            </View>
            <View style={[s.field, { left: 276.0, top: 90.5, width: 63.1, height: 23.7 }]}>
              <Text style={[s.centerBold, { fontSize: 10 }]}>{magicAbilityLabel}</Text>
            </View>
            <View style={[s.field, { left: 374.0, top: 90.5, width: 63.1, height: 23.7 }]}>
              <Text style={[s.centerBold, { fontSize: 11 }]}>{magicSaveDc}</Text>
            </View>
            <View style={[s.field, { left: 474.9, top: 90.5, width: 63.1, height: 23.7 }]}>
              <Text style={[s.centerBold, { fontSize: 11 }]}>{magicAtk}</Text>
            </View>

            {SLOT_POSITIONS_2014.map((pos, idx) => {
              const count = model.slots[idx] ?? 0
              if (count <= 0) return null
              return (
                <View key={idx} style={[s.field, { left: pos.left, top: pos.top, width: 24, height: 14 }]}>
                  <Text style={[s.centerBold, { fontSize: 8.5 }]}>{count}</Text>
                </View>
              )
            })}

            {Object.entries(SPELL_ROW_GROUPS_2014).map(([lvlStr, group]) => {
              const lvl = Number(lvlStr)
              const list = model.spellsByLevel[lvl] ?? []
              return list.slice(0, group.tops.length).map((sp, rowIdx) => (
                <View
                  key={`${lvl}-${rowIdx}`}
                  style={[s.field, { left: group.left, top: group.tops[rowIdx], width: group.width, height: group.height }]}
                >
                  <Text style={s.textXs}>{clip(sp.name, 30)}</Text>
                </View>
              ))
            })}
          </View>
        </Page>
      )}

      {/* Optional Reference Pages */}
      <ReferenceSheetPage model={model} details={details} options={options} />
    </Fragment>
  )
}
