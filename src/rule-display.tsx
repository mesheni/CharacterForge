import { Fragment, type ReactNode } from 'react'
import { sign } from './rules'

export type RuleKind = 'stat' | 'bonus' | 'penalty' | 'magic' | 'condition' | 'neutral'

export function RuleMark({ kind, value }: { kind: RuleKind; value: string | number }) {
  return value === '—' ? value : <mark className="rule-mark" data-kind={kind}>{value}</mark>
}

function modifierKind(value: number): RuleKind {
  return value > 0 ? 'bonus' : value < 0 ? 'penalty' : 'neutral'
}

export function RuleModifier({ value }: { value: number }) {
  return <RuleMark kind={modifierKind(value)} value={sign(value)}/>
}

const fields = new Map<string, RuleKind>()
const fieldGroups: Partial<Record<RuleKind, string[]>> = {
  stat: ['кд', 'класс доспеха', 'класс защиты', 'максимум хитов', 'хиты за уровень', 'скорость',
    'скорость плавания', 'размер', 'тип существа', 'пассивная внимательность', 'основная характеристика',
    'основные характеристики', 'характеристики', 'характеристики на выбор', 'навыки',
    'навыки на выбор', 'владение спасбросками', 'владение навыками', 'уровень класса', 'хиты',
    'опыт', 'мировоззрение', 'языки', 'владение языками'],
  bonus: ['бонус атаки', 'бонус атаки вашими заклинаниями', 'бонус мастерства', 'бонус владения',
    'дополнительные хиты за уровень', 'мастерство'],
  magic: ['школа', 'накладывание', 'время сотворения', 'время накладывания', 'дальность', 'дистанция',
    'компоненты', 'длительность', 'концентрация', 'ритуал', 'кость хитов', 'кости хитов', 'урон',
    'уровень', 'характеристика заклинаний', 'сл спасброска от ваших заклинаний', 'магические эффекты',
    'классы', 'подклассы', 'источник', 'время пробуждения'],
  condition: ['требования', 'требование', 'предварительное условие', 'необходимое условие', 'минимальный уровень',
    'требуемый уровень', 'стоимость', 'цена', 'рекомендованная стоимость', 'настройка', 'редкость', 'вес',
    'черта', 'умение', 'инструменты', 'владение инструментами', 'владение оружием', 'снаряжение',
    'тренированность с доспехами', 'оружие', 'начальное снаряжение',
    'сила для ношения без штрафа к скорости'],
  penalty: ['доспех без обучения', 'щит без обучения', 'нет обучения доспеху'],
}
for (const [kind, labels] of Object.entries(fieldGroups)) {
  for (const label of labels) fields.set(label, kind as RuleKind)
}

export function fieldKind(label: string): RuleKind | undefined {
  const key = label.toLowerCase()
  return fields.get(key) ?? (/^(?:итоговый кд |уровень \d+$)/.test(key) ? 'stat' : undefined)
}

// Unicode boundaries keep labels out of words and signed numbers out of ranges and form IDs.
const wordOrNumber = String.raw`[\p{L}\p{N}_]`
const signedInteger = String.raw`[+−-]\d+(?![.,/]\d)`
const terms = [
  String.raw`(?<dice>\d*[dк]\d+)(?<diceModifier>${signedInteger})?`,
  `(?<modifier>${signedInteger})`,
  String.raw`(?<bonus>преимуществ(?:о|а|у|ом|е)|advantage)`,
  String.raw`(?<penalty>помех(?:а|и|е|у|ой|ою)|disadvantage)`,
  String.raw`(?<magic>концентрац(?:ия|ии|ию|ией)|ритуал(?:а|у|ом|е|ы|ов)?|concentration|ritual)`,
  String.raw`(?<condition>\d+(?:[ \u00a0\u202f]\d{3})*[ \u00a0\u202f]+(?:зм|см|мм|эм|пм|gp|sp|cp|ep|pp))`,
].join('|')
const ruleTerms = new RegExp(`(?<!${wordOrNumber})(?:${terms})(?!${wordOrNumber})`, 'giu')

function renderTerms(text: string, kind?: RuleKind) {
  const matches = [...text.matchAll(ruleTerms)]
  if (!matches.length) return kind && text.length <= 40 && text.trim() ? <RuleMark kind={kind} value={text}/> : text

  let end = 0
  const parts: ReactNode[] = []
  for (const match of matches) {
    const [value] = match
    const groups = match.groups!
    const tone = groups.modifier ? modifierKind(Number(value.replace('−', '-')))
      : groups.bonus ? 'bonus' : groups.penalty ? 'penalty' : groups.condition ? 'condition' : 'magic'
    parts.push(text.slice(end, match.index), <RuleMark key={match.index} kind={tone} value={groups.dice ?? value}/>)
    if (groups.diceModifier) {
      const suffix = groups.diceModifier
      parts.push(<RuleMark key={match.index + groups.dice.length} kind={modifierKind(Number(suffix.replace('−', '-')))} value={suffix}/>)
    }
    end = match.index + value.length
  }
  parts.push(text.slice(end))
  return parts
}

export function RuleText({ text, kind, outline = false }: { text: string; kind?: RuleKind; outline?: boolean }) {
  if (!outline) return renderTerms(text, kind)

  return text.split(/(\r?\n)/).map((line, index) => {
    const header = /^([^:\r\n]{1,60}):/.exec(line)?.[0]
    const tone = header && fieldKind(header.slice(0, -1).trim())
    return <Fragment key={index}>{header && tone ? <>
      <RuleMark kind={tone} value={header}/>{renderTerms(line.slice(header.length))}
    </> : renderTerms(line)}</Fragment>
  })
}
