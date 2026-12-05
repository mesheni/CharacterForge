import { Fragment } from 'react'
import { Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { sign } from '../rules'
import type { PdfResolvedDescriptions } from './descriptions'
import { ABILITY_SHORT_BY_ID, attackOverflowNotes, attunedLayout, preparedSpellRows, spellcastingModifier, truncateForBox, type PdfModel } from './model'
import { ReferenceSheetPage, type PdfExportOptions } from './reference-sheet'

export type Sheet2024Templates = {
  page1: string
  page2: string
}

const clip = (text: string, max: number) => truncateForBox(text, max).preview

const PAGE_W = 603
const PAGE_H = 774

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
    fontSize: 6.0,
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
    fontSize: 12.5,
    color: '#171717',
    lineHeight: 1,
  },
  whiteCover: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
})

const WEAPON_TOPS_2024 = [195, 215, 234, 253, 273, 292]

const SPELL_ROW_TOPS_2024 = [
  177, 196, 216, 235, 255, 274, 293, 313, 332, 352,
  371, 391, 411, 430, 449, 468, 488, 507, 527, 546,
  566, 585, 605, 624, 643, 663, 683, 702, 722, 741,
]

const SLOT_POS_2024: Array<{ left: number; top: number }> = [
  { left: 181, top: 84 },
  { left: 181, top: 98 },
  { left: 181, top: 112 },
  { left: 269, top: 84 },
  { left: 269, top: 98 },
  { left: 269, top: 112 },
  { left: 347, top: 84 },
  { left: 347, top: 98 },
  { left: 347, top: 112 },
]

const ATTUNE_TOPS_2024 = [594, 614, 635]
const COIN_LEFTS_2024 = [414, 450, 486, 521, 556]

export function Sheet2024Pages({
  model,
  details,
  templates,
  options,
}: {
  model: PdfModel
  details?: PdfResolvedDescriptions
  templates: Sheet2024Templates
  options: PdfExportOptions
}) {
  const abilityMap = new Map(model.abilities.map((a) => [a.id, a]))
  const skillMap = new Map(model.skillsAlphabetical.map((sk) => [sk.id, sk]))

  const strAb = abilityMap.get('str')
  const dexAb = abilityMap.get('dex')
  const conAb = abilityMap.get('con')
  const intAb = abilityMap.get('int')
  const wisAb = abilityMap.get('wis')
  const chaAb = abilityMap.get('cha')

  const skillBoxes: Array<{ id: string; boxLeft: number; boxTop: number; valLeft: number; valTop: number }> = [
    // STR (left col)
    { id: 'athletics', boxLeft: 16, boxTop: 279, valLeft: 28, valTop: 276 },
    // DEX (left col: Акробатика, Ловкость рук, Скрытность)
    { id: 'acrobatics', boxLeft: 16, boxTop: 397, valLeft: 29, valTop: 394 },
    { id: 'sleight', boxLeft: 16, boxTop: 410, valLeft: 28, valTop: 408 },
    { id: 'stealth', boxLeft: 16, boxTop: 425, valLeft: 28, valTop: 422 },
    // INT (right col: История, Природа, Расследование, Религия, Тайная магия)
    { id: 'history', boxLeft: 121, boxTop: 201, valLeft: 135, valTop: 199 },
    { id: 'nature', boxLeft: 122, boxTop: 215, valLeft: 134, valTop: 213 },
    { id: 'investigation', boxLeft: 122, boxTop: 230, valLeft: 134, valTop: 227 },
    { id: 'religion', boxLeft: 122, boxTop: 244, valLeft: 135, valTop: 241 },
    { id: 'arcana', boxLeft: 123, boxTop: 258, valLeft: 134, valTop: 255 },
    // WIS (right col: Внимательность, Выживание, Медицина, Проницательность, Уход за животными)
    { id: 'perception', boxLeft: 121, boxTop: 375, valLeft: 134, valTop: 373 },
    { id: 'survival', boxLeft: 122, boxTop: 390, valLeft: 135, valTop: 387 },
    { id: 'medicine', boxLeft: 122, boxTop: 403, valLeft: 134, valTop: 402 },
    { id: 'insight', boxLeft: 122, boxTop: 417, valLeft: 134, valTop: 415 },
    { id: 'animals', boxLeft: 122, boxTop: 432, valLeft: 134, valTop: 429 },
    // CHA (right col: Выступление, Запугивание, Обман, Убеждение)
    { id: 'performance', boxLeft: 122, boxTop: 549, valLeft: 135, valTop: 547 },
    { id: 'intimidation', boxLeft: 122, boxTop: 564, valLeft: 135, valTop: 561 },
    { id: 'deception', boxLeft: 122, boxTop: 579, valLeft: 134, valTop: 576 },
    { id: 'persuasion', boxLeft: 122, boxTop: 592, valLeft: 134, valTop: 589 },
  ]

  const classLines = model.classFeatures.map((f) => {
    const uses = f.uses ? ` [${f.uses}]` : ''
    return `• ${f.name}${uses}`
  })
  const halfIdx = Math.ceil(classLines.length / 2)
  const classCol1 = classLines.slice(0, halfIdx).join('\n')
  const classCol2 = classLines.slice(halfIdx).join('\n')

  const speciesText = model.speciesFeatures
    .map((f) => `• ${f.name}`)
    .join('\n')

  const extraAttacks = attackOverflowNotes(model.attacks, 6)
  const featText = [
    ...model.featFeatures.map((f) => `• ${f.name}`),
    ...model.combatNotes.map(([k, v]) => `${k}: ${v}`),
    ...(extraAttacks.length ? ['Другие атаки: ' + extraAttacks.join('; ')] : []),
  ].join('\n')

  const equipmentText = model.items
    .map((it) => `• ${it.name}${it.quantity > 1 ? ` ×${it.quantity}` : ''}`)
    .join('\n')
  const attuned = attunedLayout(model.attunedNames)

  const primaryMagic = model.magicSources[0]
  const magicAbilityLabel = primaryMagic ? ABILITY_SHORT_BY_ID[primaryMagic.ability] : ''
  const magicMod = spellcastingModifier(primaryMagic, model.abilities)
  const magicSaveDc = primaryMagic ? String(primaryMagic.dc) : ''
  const magicAtk = primaryMagic ? sign(primaryMagic.attack) : ''

  const coinValues = [model.coins.cp, model.coins.sp, model.coins.ep, model.coins.gp, model.coins.pp]

  const backstoryCombined = [model.story, model.bonds ? `Привязанности: ${model.bonds}` : '', model.goals ? `Цели: ${model.goals}` : '']
    .filter(Boolean)
    .join('\n\n')

  return (
    <Fragment>
      {/* Page 1 */}
      <Page size={{ width: PAGE_W, height: PAGE_H }} style={s.page} wrap={false}>
        <View style={s.canvas}>
          <Image src={templates.page1} style={s.bg} />

          {/* Header */}
          <View style={[s.field, { left: 25, top: 16, width: 224, height: 14 }]}>
            <Text style={[s.text, { fontSize: 10, fontWeight: 700 }]}>{clip(model.name, 34)}</Text>
          </View>
          <View style={[s.field, { left: 25, top: 38, width: 118, height: 13 }]}>
            <Text style={s.textSm}>{clip(model.backgroundName, 20)}</Text>
          </View>
          <View style={[s.field, { left: 149, top: 38, width: 100, height: 13 }]}>
            <Text style={s.textSm}>{clip(model.classesSummary, 18)}</Text>
          </View>
          <View style={[s.field, { left: 24, top: 60, width: 119, height: 14 }]}>
            <Text style={s.textSm}>{clip(model.speciesSummary, 22)}</Text>
          </View>
          <View style={[s.field, { left: 149, top: 60, width: 100, height: 14 }]}>
            <Text style={s.textSm}>{clip(model.subclassesSummary, 18)}</Text>
          </View>

          <View style={[s.field, { left: 262, top: 29, width: 28, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 11 }]}>{model.level}</Text>
          </View>
          <View style={[s.field, { left: 255, top: 53, width: 43, height: 15 }]}>
            <Text style={[s.centerNum, { fontSize: 7.5 }]}>{model.experience}</Text>
          </View>
          <View style={[s.field, { left: 325, top: 31, width: 28, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 11 }]}>{model.ac}</Text>
          </View>
          {model.shieldEquipped && <View style={[s.dot, { left: 336.5, top: 72.5, width: 6, height: 6 }]} />}
          <View style={[s.field, { left: 439, top: 56, width: 37, height: 15 }]}>
            <Text style={[s.centerBold, { fontSize: 10.5 }]}>{model.hp}</Text>
          </View>
          <View style={[s.field, { left: 491, top: 57, width: 37, height: 15 }]}>
            <Text style={[s.centerBold, { fontSize: 8.5 }]}>{model.hitDice}</Text>
          </View>

          {/* Combat Strip */}
          <View style={[s.field, { left: 45, top: 136, width: 24, height: 31 }]}>
            <Text style={[s.centerBold, { fontSize: 11 }]}>{model.proficiency}</Text>
          </View>
          <View style={[s.field, { left: 244, top: 128, width: 37, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 10.5 }]}>{model.initiative}</Text>
          </View>
          <View style={[s.field, { left: 339, top: 128, width: 37, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 9 }]}>{model.speed}</Text>
          </View>
          <View style={[s.field, { left: 414, top: 127, width: 75, height: 17 }]}>
            <Text style={[s.centerNum, { fontSize: 8 }]}>{model.size}</Text>
          </View>
          <View style={[s.field, { left: 528, top: 127, width: 37, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 10.5 }]}>{model.passive}</Text>
          </View>

          {/* Ability Scores & Saves */}
          {strAb && (
            <Fragment>
              <View style={[s.field, { left: 31, top: 213, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{strAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 64, top: 219, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{strAb.score}</Text>
              </View>
              {strAb.save.proficient && <Text style={[s.check, { left: 15, top: 257.5 }]}>✓</Text>}
              <View style={[s.field, { left: 28, top: 257, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{strAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}
          {dexAb && (
            <Fragment>
              <View style={[s.field, { left: 31, top: 331, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{dexAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 64, top: 337, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{dexAb.score}</Text>
              </View>
              {dexAb.save.proficient && <Text style={[s.check, { left: 16, top: 375.5 }]}>✓</Text>}
              <View style={[s.field, { left: 28, top: 375, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{dexAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}
          {conAb && (
            <Fragment>
              <View style={[s.field, { left: 31, top: 478, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{conAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 64, top: 483, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{conAb.score}</Text>
              </View>
              {conAb.save.proficient && <Text style={[s.check, { left: 15, top: 521.5 }]}>✓</Text>}
              <View style={[s.field, { left: 29, top: 520, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{conAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}
          {intAb && (
            <Fragment>
              <View style={[s.field, { left: 137, top: 135, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{intAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 170, top: 142, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{intAb.score}</Text>
              </View>
              {intAb.save.proficient && <Text style={[s.check, { left: 122, top: 180.5 }]}>✓</Text>}
              <View style={[s.field, { left: 135, top: 179, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{intAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}
          {wisAb && (
            <Fragment>
              <View style={[s.field, { left: 138, top: 310, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{wisAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 170, top: 315, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{wisAb.score}</Text>
              </View>
              {wisAb.save.proficient && <Text style={[s.check, { left: 122, top: 354.5 }]}>✓</Text>}
              <View style={[s.field, { left: 134, top: 353, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{wisAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}
          {chaAb && (
            <Fragment>
              <View style={[s.field, { left: 137, top: 483, width: 24, height: 21 }]}>
                <Text style={[s.centerBold, { fontSize: 11 }]}>{chaAb.signedMod}</Text>
              </View>
              <View style={[s.field, { left: 171, top: 489, width: 19, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 9 }]}>{chaAb.score}</Text>
              </View>
              {chaAb.save.proficient && <Text style={[s.check, { left: 122, top: 527.5 }]}>✓</Text>}
              <View style={[s.field, { left: 134, top: 527, width: 17, height: 13 }]}>
                <Text style={[s.centerNum, { fontSize: 7.2 }]}>{chaAb.save.signedValue}</Text>
              </View>
            </Fragment>
          )}

          {/* Skills */}
          {skillBoxes.map((sb) => {
            const sk = skillMap.get(sb.id)
            if (!sk) return null
            return (
              <Fragment key={sb.id}>
                {sk.proficient && (
                  <Text style={[s.check, { left: sb.boxLeft + 0.5, top: sb.boxTop - 1.5 }]}>✓</Text>
                )}
                <View style={[s.field, { left: sb.valLeft, top: sb.valTop, width: 17, height: 13 }]}>
                  <Text style={[s.centerNum, { fontSize: 7.2 }]}>{sk.signedValue}</Text>
                </View>
              </Fragment>
            )
          })}

          {/* Armor Training & Weapons/Tools */}
          {model.armorTraining.light && <View style={[s.dot, { left: 60.5, top: 646.5, width: 5, height: 5 }]} />}
          {model.armorTraining.medium && <View style={[s.dot, { left: 94.5, top: 645.5, width: 5, height: 5 }]} />}
          {model.armorTraining.heavy && <View style={[s.dot, { left: 138.5, top: 644.5, width: 5, height: 5 }]} />}
          {model.armorTraining.shields && <View style={[s.dot, { left: 176.5, top: 645.5, width: 5, height: 5 }]} />}

          <View style={[s.fieldTop, { left: 12, top: 669, width: 199, height: 49 }]}>
            <Text style={s.textXs}>{clip(model.weaponProfs.join(', '), 240)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 13, top: 728, width: 198, height: 35 }]}>
            <Text style={s.textXs}>{clip(model.tools.join(', '), 180)}</Text>
          </View>

          {/* Weapons table (6 rows) */}
          {model.attacks.slice(0, 6).map((atk, idx) => (
            <Fragment key={idx}>
              <View style={[s.field, { left: 227, top: WEAPON_TOPS_2024[idx], width: 107, height: 17 }]}>
                <Text style={s.textSm}>{clip(atk.name, 22)}</Text>
              </View>
              <View style={[s.field, { left: 337, top: WEAPON_TOPS_2024[idx], width: 43, height: 17 }]}>
                <Text style={[s.centerBold, { fontSize: 7.5 }]}>{clip(atk.bonus, 8)}</Text>
              </View>
              <View style={[s.field, { left: 384, top: WEAPON_TOPS_2024[idx], width: 74, height: 17 }]}>
                <Text style={s.textXs}>{clip(atk.damage, 18)}</Text>
              </View>
              <View style={[s.field, { left: 462, top: WEAPON_TOPS_2024[idx], width: 127, height: 17 }]}>
                <Text style={s.textXs}>{clip(atk.notes, 30)}</Text>
              </View>
            </Fragment>
          ))}

          {/* Class Features, Species Traits, Feats */}
          <View style={[s.fieldTop, { left: 223, top: 350, width: 184, height: 208 }]}>
            <Text style={s.textXs}>{clip(classCol1, 880)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 407, top: 350, width: 184, height: 208 }]}>
            <Text style={s.textXs}>{clip(classCol2, 880)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 223, top: 591, width: 173, height: 171 }]}>
            <Text style={s.textXs}>{clip(speciesText, 720)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 408, top: 591, width: 184, height: 171 }]}>
            <Text style={s.textXs}>{clip(featText, 750)}</Text>
          </View>
        </View>
      </Page>

      {/* Page 2 */}
      <Page size={{ width: PAGE_W, height: PAGE_H }} style={s.page} wrap={false}>
        <View style={s.canvas}>
          <Image src={templates.page2} style={s.bg} />

          {/* Spellcasting Header */}
          <View style={[s.field, { left: 25, top: 17, width: 107, height: 15 }]}>
            <Text style={[s.text, { fontWeight: 700 }]}>{magicAbilityLabel}</Text>
          </View>
          <View style={[s.field, { left: 17, top: 50, width: 28, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 10 }]}>{magicMod}</Text>
          </View>
          <View style={[s.field, { left: 17, top: 78, width: 28, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 10 }]}>{magicSaveDc}</Text>
          </View>
          <View style={[s.field, { left: 17, top: 105, width: 28, height: 17 }]}>
            <Text style={[s.centerBold, { fontSize: 10 }]}>{magicAtk}</Text>
          </View>

          {/* Spell Slots (cover baked '0's cleanly with white boxes) */}
          {SLOT_POS_2024.map((pos, idx) => {
            const count = model.slots[idx] ?? 0
            return (
              <View key={idx} style={[s.whiteCover, { left: pos.left, top: pos.top, width: 15, height: 13 }]}>
                <Text style={[s.centerBold, { fontSize: 8.5 }]}>{count > 0 ? count : ''}</Text>
              </View>
            )
          })}

          {/* Spell Rows (up to 30) */}
          {preparedSpellRows(model.spells, SPELL_ROW_TOPS_2024.length).map((sp, idx) => {
            const top = SPELL_ROW_TOPS_2024[idx]
            return (
              <Fragment key={sp.id}>
                <View style={[s.field, { left: 17, top, width: 21, height: 16 }]}>
                  <Text style={[s.centerBold, { fontSize: 7.5 }]}>{sp.level === 0 ? 'Заг' : sp.level}</Text>
                </View>
                <View style={[s.field, { left: 41, top, width: 110, height: 16 }]}>
                  <Text style={s.textXs}>{clip(sp.name, 24)}</Text>
                </View>
                <View style={[s.field, { left: 155, top, width: 31, height: 15 }]}>
                  <Text style={s.textXs}>{clip(sp.casting, 8)}</Text>
                </View>
                <View style={[s.field, { left: 188, top, width: 41, height: 15 }]}>
                  <Text style={s.textXs}>{clip(sp.range, 10)}</Text>
                </View>
                {sp.concentration && <View style={[s.dot, { left: 240.5, top: top + 4.5, width: 5, height: 5 }]} />}
                {sp.ritual && <View style={[s.dot, { left: 262.5, top: top + 4.5, width: 5, height: 5 }]} />}
                {sp.material && <View style={[s.dot, { left: 284.5, top: top + 4.5, width: 5, height: 5 }]} />}
                <View style={[s.field, { left: 303, top, width: 92, height: 15 }]}>
                  <Text style={s.textXs}>{clip(sp.status, 20)}</Text>
                </View>
              </Fragment>
            )
          })}

          {/* Right Column: Appearance, Backstory, Alignment, Languages, Equipment, Attunement, Coins */}
          <View style={[s.field, { left: 409, top: 31, width: 182, height: 75, alignItems: 'center', justifyContent: 'center' }]}>
            {model.portrait ? (
              <Image src={model.portrait} style={{ width: 65, height: 73, objectFit: 'cover' }} />
            ) : (
              <Text style={[s.textXs, { textAlign: 'center' }]}>{clip(model.appearance, 320)}</Text>
            )}
          </View>
          <View style={[s.fieldTop, { left: 409, top: 136, width: 182, height: 144 }]}>
            <Text style={s.textXs}>{clip(backstoryCombined, 620)}</Text>
          </View>
          <View style={[s.field, { left: 413, top: 286, width: 174, height: 17 }]}>
            <Text style={s.textSm}>{clip(model.alignment, 30)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 409, top: 342, width: 184, height: 35 }]}>
            <Text style={s.textXs}>{clip(model.languages.join(', '), 160)}</Text>
          </View>
          <View style={[s.fieldTop, { left: 412, top: 410, width: 179, height: 178 }]}>
            <Text style={s.textXs}>{clip(equipmentText, 780)}</Text>
          </View>

          {attuned.slots.map((itemName, idx) => (
            <Fragment key={idx}>
              <View style={[s.dot, { left: 413.5, top: ATTUNE_TOPS_2024[idx] + 5.5, width: 5, height: 5 }]} />
              <View style={[s.field, { left: 429, top: ATTUNE_TOPS_2024[idx], width: 158, height: 17 }]}>
                <Text style={s.textXs}>{clip(itemName, 30)}</Text>
              </View>
            </Fragment>
          ))}
          {attuned.extra.length > 0 && (
            <View style={[s.fieldTop, { left: 412, top: 654, width: 179, height: 40 }]}>
              <Text style={s.textXs}>{clip('Ещё настроено: ' + attuned.extra.join(', '), 90)}</Text>
            </View>
          )}

          {coinValues.map((val, idx) => (
            <View key={idx} style={[s.field, { left: COIN_LEFTS_2024[idx], top: 705, width: 28, height: 17 }]}>
              <Text style={[s.centerBold, { fontSize: 8.5 }]}>{val > 0 ? val : ''}</Text>
            </View>
          ))}
        </View>
      </Page>

      {/* Optional Reference Pages */}
      <ReferenceSheetPage model={model} details={details} options={options} />
    </Fragment>
  )
}
