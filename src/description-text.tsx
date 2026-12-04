import { useMemo } from 'react'
import { fieldKind, RuleText } from './rule-display'

type Field = [label: string, value: string]

export type DescriptionBlock =
  | { type: 'kicker'; parts: string[] }
  | { type: 'meta'; fields: Field[] }
  | { type: 'section'; level: string; title: string }
  | { type: 'heading'; text: string; sub?: boolean }
  | { type: 'term'; text: string }
  | { type: 'fact'; label: string; value: string }
  | { type: 'lead'; text: string }
  | { type: 'lore'; paragraphs: string[] }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'chips'; items: string[] }
  | { type: 'die'; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }

const fieldLine = /^([\p{L}][^:\n]{0,44}?):\s+(\S.*)$/u

// Тексты каталога свёрстаны в строки: переносы иногда рвут предложение посередине.
// Склеиваем строку с предыдущей, если она начинается со строчной буквы, а предыдущая не завершена.
function splitLines(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(line => line.trim())
  const merged: string[] = []
  for (const line of lines) {
    if (!line) { merged.push(''); continue }
    const previous = merged[merged.length - 1]
    if (previous && !fieldLine.test(previous) && !/[.!?:;…]$/u.test(previous) && /^[а-яёa-z(«"„]/u.test(line)) {
      merged[merged.length - 1] = previous + ' ' + line
    } else merged.push(line)
  }
  return merged
}

function isCapsHeading(line: string) {
  return /[\p{L}]/u.test(line) && line.length <= 64 && line === line.toUpperCase() &&
    /[А-ЯЁ]{2}|[A-Z]{2}/u.test(line) && !/[.!?…]$/u.test(line)
}

function isBullet(line: string) {
  return /^[-–—•·▪]\s+/u.test(line) || /^[([]\s*[А-Яа-яЁёA-Za-z0-9][)\]]\s+/u.test(line)
}

function stripBullet(line: string) {
  return line.replace(/^[-–—•·▪]\s+/u, '').replace(/^[([]\s*([А-Яа-яЁёA-Za-z0-9])[)\]]\s+/u, '$1) ')
}

const isValueLine = (line: string) => /^[-\d., ]+$/u.test(line)
const isHeaderLine = (line: string) =>
  Boolean(line) && line.length <= 46 && /[\p{L}]/u.test(line) &&
  !/[.!?,:;…]$/u.test(line) && !/^[-–—•·([]/u.test(line)

function readTable(lines: string[], start: number): { block: DescriptionBlock; next: number } | undefined {
  if (!isHeaderLine(lines[start])) return
  let head = start
  while (head < lines.length && isHeaderLine(lines[head])) head++
  let headers = lines.slice(start, head)
  if (headers.length < 2 || headers.length > 7) return
  // Числовые подзаголовки (1, 2, 3, 4) — продолжение строки заголовка, а не данные.
  let numeric = 0
  while (head + numeric < lines.length && /^[1-9]$/.test(lines[head + numeric]) &&
    Number(lines[head + numeric]) === numeric + 1) numeric++
  if (numeric > 0) {
    const candidate = [...headers, ...lines.slice(head, head + numeric)]
    let end = head + numeric
    while (end < lines.length && isValueLine(lines[end])) end++
    const values = lines.slice(head + numeric, end)
    if (candidate.length <= 7 && values.length >= 4 && values.length % candidate.length === 0) {
      headers = candidate
      head += numeric
    }
  }
  let value = head
  while (value < lines.length && isValueLine(lines[value])) value++
  const values = lines.slice(head, value)
  if (values.length < 4 || values.length % headers.length !== 0) return
  const rows: string[][] = []
  for (let index = 0; index < values.length; index += headers.length) rows.push(values.slice(index, index + headers.length))
  return { block: { type: 'table', headers, rows }, next: value }
}

const isTableCell = (line: string) => line === '—' || line === '-' || /^\d{1,3}(?:-\d{2,3})?$/u.test(line)

function readRowTable(lines: string[], start: number): { block: DescriptionBlock; next: number } | undefined {
  if (!/^[А-ЯЁA-Z]/u.test(lines[start]) || isTableCell(lines[start])) return
  const rows: string[][] = []
  let index = start
  while (index < lines.length) {
    const label = lines[index]
    if (!label || isTableCell(label) || !/^[А-ЯЁA-Z]/u.test(label)) break
    let cursor = index + 1
    const cells: string[] = []
    while (cursor < lines.length && isTableCell(lines[cursor])) cells.push(lines[cursor++])
    if (cells.length < 3 || cells.length > 6) break
    rows.push([label, ...cells])
    index = cursor
  }
  if (rows.length < 3) return
  const columns = rows[0].length
  if (rows.some(row => row.length !== columns)) return
  return { block: { type: 'table', headers: [], rows }, next: index }
}

function readOrdered(lines: string[], start: number): { block: DescriptionBlock; next: number } | undefined {
  if (!/^\d{1,2}$/.test(lines[start])) return
  const items: string[] = []
  let index = start
  let previous = -1
  while (index + 1 < lines.length) {
    const number = lines[index]
    const text = lines[index + 1]
    if (!/^\d{1,2}$/.test(number) || !text || /^\d{1,2}$/.test(text)) break
    const value = Number(number)
    if (previous >= 0 && value !== previous + 1) break
    items.push(text)
    previous = value
    index += 2
  }
  if (items.length < 2) return
  return { block: { type: 'list', ordered: true, items }, next: index }
}

const isChipLine = (line: string) =>
  Boolean(line) && line.length <= 40 && /^[А-ЯЁA-Z]/u.test(line) &&
  !/[.!?:;,…]$/u.test(line) && !/[·•]/u.test(line) && line.split(/\s+/).length <= 4

function readChips(lines: string[], start: number): { blocks: DescriptionBlock[]; next: number } | undefined {
  let end = start
  while (end < lines.length && isChipLine(lines[end])) end++
  const run = lines.slice(start, end)
  if (run.length < 4) return
  // Первая строка серии обычно является заголовком таблицы («Амплуа»), остальные — значения.
  return run.length >= 6
    ? { blocks: [{ type: 'heading', text: run[0] }, { type: 'chips', items: run.slice(1) }], next: end }
    : { blocks: [{ type: 'chips', items: run }], next: end }
}

function nextContentLine(lines: string[], start: number) {
  let index = start + 1
  while (index < lines.length && !lines[index]) index++
  return lines[index]
}

function isStandaloneHeading(lines: string[], index: number) {
  const line = lines[index]
  if (line.length > 60 || /[.!?…:;]$/u.test(line)) return false
  if (!/^[А-ЯЁA-Z]/u.test(line) || line.split(/\s+/).length > 6) return false
  const next = nextContentLine(lines, index)
  if (!next) return false
  if (/^\d{1,2}$/.test(next)) return true
  const field = fieldLine.exec(next)
  if (field && fieldKind(field[1].trim())) return true
  return next.length >= 80 && /^[А-ЯЁA-Z]/u.test(next)
}

const sentenceStart = /^(?:Вы|Ваш|Ваша|Ваши|Если|Когда|Каждый|Каждая|Каждое|Каждые|Это|Он|Она|Оно|Они|Один|Одна|После|Во время|В конце|В начале|В течение|Чтобы|Вместо|Что|Пока)\s/u

// Длинный текст без переносов строк читается как сплошная стена. Делим его
// на абзацы по границам предложений, не меняя ни одного слова.
function splitSentences(text: string) {
  if (typeof Intl.Segmenter === 'function') {
    const sentences = Array.from(new Intl.Segmenter('ru', { granularity: 'sentence' }).segment(text),
      part => part.segment.trim()).filter(Boolean)
    if (sentences.length > 1) return sentences
  }
  return text.split(/(?<=[.!?…])\s+(?=[«"(]?[А-ЯЁA-Z])/u).map(part => part.trim()).filter(Boolean)
}

function paragraphParts(text: string) {
  if (text.length <= 420) return [text]
  const sentences = splitSentences(text)
  if (sentences.length < 3) return [text]
  const result: string[] = []
  let current = ''
  for (const sentence of sentences) {
    if (current && current.length >= 170 && current.length + sentence.length > 340) {
      result.push(current)
      current = sentence
    } else current = current ? current + ' ' + sentence : sentence
  }
  if (current) {
    if (result.length && current.length < 70) result[result.length - 1] += ' ' + current
    else result.push(current)
  }
  return result.length > 1 ? result : [text]
}

function isTerm(line: string) {
  if (line.length > 70 || !/^[А-ЯЁA-Z]/u.test(line) || !/[.]$/u.test(line)) return false
  if (line.split(/\s+/).length > 4 || sentenceStart.test(line)) return false
  return (line.match(/[.!?]/gu) ?? []).length === 1
}

// Механические абзацы вида начинаются с прямого обращения к персонажу или
// с условия срабатывания. Всё остальное в хвосте описания — художественный текст.
const mechanicStart = /^(?:Вы|Ваш(?:а|и|ей|его|ему|им|их|ем|ею|ими|ыми|ым)?|У вас|Когда|Каждый|Каждая|Каждое|Каждые|Если|Пока|После|В момент|Достигнув|Бонусным|Действием|Реакцией|Начиная|Кроме|В каждый|Также|В конце|В начале|Потратив|Используя|Выбрав|Совершая|Сотворяя|Один раз)\s/u
const secondPerson = /(?<![\p{L}])(?:вы|вас|вам|вами|ваш(?:а|и|ей|его|ему|им|их|ем|ею|ими|ыми|ым)?)(?![\p{L}])/iu

function isLoreParagraph(text: string) {
  return text.length >= 80 && /^[А-ЯЁA-Z]/u.test(text) && !mechanicStart.test(text) && !secondPerson.test(text)
}

// Названия подвидов в конце описания («Дроу», «Высшие эльфы») — короткие
// заголовки без завершающей точки. Их пары с абзацами остаются внизу.
function isSubraceHeading(block: DescriptionBlock) {
  if (block.type !== 'heading' || block.sub) return false
  const text = block.text.trim()
  return text.length <= 40 && !/[.!?…:;]$/u.test(text) && text.split(/\s+/).length <= 3
}

// Хвостовые абзацы вида — художественное описание внешности и нравов. В каталоге
// они идут после механики, но по смыслу относятся к шапке вида: поднимаем их
// наверх отдельным выделенным блоком.
function liftSpeciesLore(blocks: DescriptionBlock[]) {
  let tail = blocks.length - 1
  while (tail >= 1 && blocks[tail].type === 'paragraph' && isSubraceHeading(blocks[tail - 1])) tail -= 2
  const lore: string[] = []
  let start = tail
  while (start >= 0) {
    const block = blocks[start]
    if (block.type !== 'paragraph' || !isLoreParagraph(block.text)) break
    lore.unshift(block.text)
    start--
  }
  if (!lore.length) return blocks
  const result = blocks.slice()
  const loreBlock: DescriptionBlock = { type: 'lore', paragraphs: lore }
  result.splice(start + 1, tail - start)
  let insert = 0
  while (insert < result.length && (result[insert].type === 'kicker' || result[insert].type === 'meta')) insert++
  result.splice(insert, 0, loreBlock)
  return result
}

export function parseDescription(text: string, options?: { species?: boolean }): DescriptionBlock[] {
  const lines = splitLines(text)
  const blocks: DescriptionBlock[] = []
  let index = 0
  while (index < lines.length && !lines[index]) index++

  if (index < lines.length) {
    const first = lines[index]
    const spell = /^(\d+)\s+(?:уровень|круг),\s*(.+)$/iu.exec(first)
    if (spell) {
      blocks.push({ type: 'kicker', parts: [spell[1] + ' уровень', spell[2]] })
      index++
    } else if (!fieldLine.test(first) && first.length <= 100 && !/[.!?…]$/u.test(first)) {
      blocks.push({ type: 'kicker', parts: [first] })
      index++
    }
  }

  const meta: Field[] = []
  let cursor = index
  while (cursor < lines.length) {
    const line = lines[cursor]
    if (!line) break
    const match = fieldLine.exec(line)
    if (!match) break
    meta.push([match[1].trim(), match[2].trim()])
    cursor++
  }
  if (meta.length >= 2 || (meta.length === 1 && fieldKind(meta[0][0]))) {
    blocks.push({ type: 'meta', fields: meta })
    index = cursor
  }

  while (index < lines.length) {
    const line = lines[index]
    if (!line) { index++; continue }

    const level = /^(\d+)-[йя]\s+уровень\s*[—–-]\s*(.+)$/iu.exec(line)
    if (level) {
      blocks.push({ type: 'section', level: level[1], title: level[2] })
      index++
      continue
    }

    if (/^как\s+(?:персонаж|мультиклассовый)/iu.test(line)) {
      blocks.push({ type: 'heading', text: line, sub: true })
      index++
      continue
    }

    if (/^(?:на больших уровнях|на более высоких уровнях|используя ячейку|использование ячейки)/iu.test(line)) {
      blocks.push({ type: 'heading', text: line.replace(/[.:]$/u, '') })
      index++
      continue
    }

    if (isCapsHeading(line)) {
      blocks.push({ type: 'heading', text: line })
      index++
      continue
    }

    const table = readTable(lines, index)
    if (table) {
      blocks.push(table.block)
      index = table.next
      continue
    }

    const rowTable = readRowTable(lines, index)
    if (rowTable) {
      blocks.push(rowTable.block)
      index = rowTable.next
      continue
    }

    const ordered = readOrdered(lines, index)
    if (ordered) {
      blocks.push(ordered.block)
      index = ordered.next
      continue
    }

    if (isBullet(line)) {
      const items: string[] = []
      while (index < lines.length && isBullet(lines[index])) {
        items.push(stripBullet(lines[index]))
        index++
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    if (/^[кд]\d{1,2}$/iu.test(line)) {
      blocks.push({ type: 'die', text: line })
      index++
      continue
    }

    const chips = readChips(lines, index)
    if (chips) {
      blocks.push(...chips.blocks)
      index = chips.next
      continue
    }

    const fact = fieldLine.exec(line)
    if (fact && fieldKind(fact[1].trim())) {
      blocks.push({ type: 'fact', label: fact[1].trim(), value: fact[2].trim() })
      index++
      continue
    }

    if (isStandaloneHeading(lines, index)) {
      blocks.push({ type: 'heading', text: line })
      index++
      continue
    }

    if (isTerm(line)) {
      blocks.push({ type: 'term', text: line.replace(/[.]$/u, '') })
      index++
      continue
    }

    if (line.length <= 140 && /:$/u.test(line)) {
      blocks.push({ type: 'lead', text: line })
      index++
      continue
    }

    blocks.push({ type: 'paragraph', text: line })
    index++
  }

  const ordered = options?.species ? liftSpeciesLore(blocks) : blocks
  const result: DescriptionBlock[] = []
  for (const block of ordered) {
    if (block.type === 'paragraph') {
      for (const text of paragraphParts(block.text)) result.push({ type: 'paragraph', text })
    } else if (block.type === 'lore') {
      result.push({ type: 'lore', paragraphs: block.paragraphs.flatMap(paragraphParts) })
    } else result.push(block)
  }
  return result
}

function renderText(text: string, outline = false) {
  return <RuleText text={text} outline={outline}/>
}

function renderBlock(block: DescriptionBlock, index: number) {
  switch (block.type) {
    case 'kicker':
      return <p className="desc-kicker" key={index}>{block.parts.map((part, partIndex) =>
        <span className="desc-kicker-part" key={partIndex}>{renderText(part)}{partIndex < block.parts.length - 1 && <span className="desc-kicker-sep" aria-hidden="true"/>}</span>)}
      </p>
    case 'meta':
      return <dl className="desc-meta" key={index}>{block.fields.map(([label, value], fieldIndex) =>
        <div key={label + fieldIndex}><dt>{label}</dt><dd>{renderText(value)}</dd></div>)}
      </dl>
    case 'section':
      return <h3 className="desc-section" key={index}><span className="desc-level">{block.level} ур.</span><span>{block.title}</span></h3>
    case 'heading':
      return <h4 className={'desc-heading' + (block.sub ? ' desc-heading-sub' : '')} key={index}>{renderText(block.text)}</h4>
    case 'term':
      return <h5 className="desc-term" key={index}>{renderText(block.text)}</h5>
    case 'fact':
      return <div className="desc-fact" key={index}><span className="desc-fact-label">{block.label + ': '}</span>
        <span className="desc-fact-value">{renderText(block.value)}</span></div>
    case 'lead':
      return <p className="desc-lead" key={index}>{renderText(block.text, true)}</p>
    case 'lore':
      return <section className="desc-lore" key={index}>
        <h3 className="desc-lore-title">Описание вида</h3>
        {block.paragraphs.map((paragraph, paragraphIndex) =>
          <p key={paragraphIndex}>{renderText(paragraph, true)}</p>)}
      </section>
    case 'paragraph':
      return <p className="desc-paragraph" key={index}>{renderText(block.text, true)}</p>
    case 'list':
      return block.ordered
        ? <ol className="desc-list desc-list-ordered" key={index}>{block.items.map((item, itemIndex) =>
          <li key={itemIndex}>{renderText(item, true)}</li>)}</ol>
        : <ul className="desc-list" key={index}>{block.items.map((item, itemIndex) =>
          <li key={itemIndex}>{renderText(item, true)}</li>)}</ul>
    case 'chips':
      return <ul className="desc-chips" key={index}>{block.items.map((item, itemIndex) =>
        <li key={itemIndex}>{renderText(item)}</li>)}</ul>
    case 'die':
      return <p className="desc-die" key={index}><span>{block.text}</span></p>
    case 'table':
      return <div className="desc-table-wrap" key={index}><table className="desc-table">
        <thead><tr>{block.headers.map((header, headerIndex) => <th key={headerIndex}>{header.replace(/(\d)-/gu, '$1‑')}</th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) =>
          <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}
        </tbody>
      </table></div>
  }
}

export function DescriptionText({text, className, variant}:{text:string; className?:string; variant?:'species'}) {
  const blocks = useMemo(() => parseDescription(text, {species: variant === 'species'}), [text, variant])
  if (!blocks.length) return null
  return <div className={'description' + (className ? ' ' + className : '')}>{blocks.map(renderBlock)}</div>
}
