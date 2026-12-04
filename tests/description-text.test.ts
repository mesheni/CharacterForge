import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { DescriptionText, parseDescription, type DescriptionBlock } from '../src/description-text'
import type { Edition } from '../src/catalog'
import type { DetailSection } from '../src/details'

function load(edition: Edition, section: DetailSection): Record<string, string> {
  return JSON.parse(readFileSync(new URL('../public/reference-details/' + edition + '/' + section + '.json', import.meta.url), 'utf8'))
}

const types = (blocks: DescriptionBlock[]) => blocks.map(block => block.type)
const blocksOf = <T extends DescriptionBlock['type']>(blocks: DescriptionBlock[], type: T) =>
  blocks.filter(block => block.type === type) as Extract<DescriptionBlock, { type: T }>[]

it('разбирает карточку заклинания: заголовок, параметры, подзаголовки и абзацы', () => {
  const text = load('2024', 'spells')['spells/emberstorm']
  const blocks = parseDescription(text)

  expect(blocks[0]).toEqual({ type: 'kicker', parts: ['4 уровень', 'Воплощение'] })
  const meta = blocksOf(blocks, 'meta')[0]
  expect(meta.fields.map(([label]) => label)).toEqual(expect.arrayContaining(['Время сотворения', 'Дистанция', 'Компоненты', 'Длительность']))
  expect(blocksOf(blocks, 'heading').map(heading => heading.text)).toContain('Используя ячейку заклинания большего уровня')
  expect(blocksOf(blocks, 'paragraph').length).toBeGreaterThan(1)
})

it('разбирает карточку класса: девиз, параметры, разделы по уровням и названия умений', () => {
  const text = load('2024', 'classes')['classes/fighter']
  const blocks = parseDescription(text)

  expect(blocks[0]).toEqual({ type: 'kicker', parts: ['Мастер всех видов оружия и доспехов'] })
  expect(blocksOf(blocks, 'heading').map(heading => heading.text)).toEqual(expect.arrayContaining(['Ключевые атрибуты Воина']))
  expect(blocksOf(blocks, 'section').map(section => section.title)).toEqual(expect.arrayContaining(['Боевой стиль', 'Второе дыхание', 'Оружейное мастерство']))
  expect(blocksOf(blocks, 'fact').map(fact => fact.label)).toEqual(expect.arrayContaining(['Кость хитов', 'Начальное снаряжение']))
  expect(blocksOf(blocks, 'list').length).toBeGreaterThan(0)
})

it('разбирает карточку вида: параметры вынесены в блок характеристик', () => {
  const data = load('2024', 'species')
  const key = Object.keys(data).find(entry => data[entry].includes('Тип существа:'))!
  const blocks = parseDescription(data[key])

  const meta = blocksOf(blocks, 'meta')[0]
  expect(meta.fields.map(([label]) => label)).toEqual(expect.arrayContaining(['Тип существа', 'Размер', 'Скорость']))
  expect(blocksOf(blocks, 'term').length).toBeGreaterThan(0)
})

it('поднимает художественное описание вида наверх отдельным блоком', () => {
  const blocks = parseDescription(load('2024', 'species')['species/human'], { species: true })

  expect(blocks[0].type).toBe('meta')
  const lore = blocksOf(blocks, 'lore')[0]
  expect(lore.paragraphs.length).toBeGreaterThan(1)
  expect(lore.paragraphs[0]).toMatch(/^Встречающиеся/)
  expect(blocks.at(-1)!.type).not.toBe('lore')
})

it('оставляет описания подвидов внизу вида', () => {
  const blocks = parseDescription(load('2024', 'species')['species/elf'], { species: true })
  const lore = blocksOf(blocks, 'lore')[0]

  expect(lore.paragraphs[0]).toMatch(/^Созданные богом/)
  expect(lore.paragraphs.join(' ')).not.toContain('На Дроу повлияло')
  expect(blocksOf(blocks, 'heading').map(heading => heading.text)).toEqual(expect.arrayContaining(['Дроу', 'Высшие эльфы', 'Лесные эльфы']))
  expect(blocks.slice(-6).filter(block => block.type === 'heading')).toHaveLength(3)
})

it('рендерит описание вида отдельной карточкой', () => {
  const markup = renderToStaticMarkup(createElement(DescriptionText, {
    text: load('2024', 'species')['species/human'], variant: 'species',
  }))

  expect(markup).toContain('class="desc-lore"')
  expect(markup).toContain('Описание вида')
  expect(markup.indexOf('class="desc-lore"')).toBeLessThan(markup.indexOf('class="desc-term"'))
})

it('собирает таблицу развития подкласса', () => {
  const data = load('2024', 'subclasses')
  const key = 'subclasses/warrior-of-the-mystic-arts|https://next.dnd.su/class/monk/mystic'
  const table = blocksOf(parseDescription(data[key]), 'table')[0]

  expect(table.headers).toEqual(['Уровень Монаха', 'Подготовленные заклинания', 'Ячейки 1-го уровня', 'Ячейки 2-го уровня', 'Ячейки 3-го уровня', 'Ячейки 4-го уровня'])
  expect(table.rows[0]).toEqual(['3', '3', '2', '-', '-', '-'])
  expect(table.rows.length).toBeGreaterThan(5)
})

it('превращает таблицы предыстории в пронумерованные списки и наборы значений', () => {
  const blocks = parseDescription(load('2014', 'backgrounds')['backgrounds/urchin'])

  expect(blocksOf(blocks, 'heading').map(heading => heading.text)).toEqual(expect.arrayContaining(['Черта характера', 'Идеал']))
  expect(blocksOf(blocks, 'die').map(die => die.text)).toEqual(expect.arrayContaining(['к8', 'к6']))
  const ordered = blocksOf(blocks, 'list').filter(list => list.ordered)
  expect(ordered.length).toBeGreaterThan(2)
  expect(ordered.some(list => list.items.includes('Я не люблю мыться.'))).toBe(true)
})

it('склеивает разорванные переносом строки и выделяет названия умений', () => {
  expect(parseDescription('Жизнь вдали от этого\nменя раздражает.'))
    .toEqual([{ type: 'paragraph', text: 'Жизнь вдали от этого меня раздражает.' }])

  const blocks = parseDescription('Что даёт умение.\n\nКрылья.\nНа вашей спине вырастает пара призрачных крыльев, и вы получаете Скорость полёта 60 футов.')
  expect(blocks.map(block => block.type)).toEqual(['paragraph', 'term', 'paragraph'])
})

it('рендерит структурные элементы с семантическими классами', () => {
  const markup = renderToStaticMarkup(createElement(DescriptionText, {
    text: '5 уровень, Ограждение\nВремя сотворения: Действие\nДлительность: 1 минута\n\n1-й уровень — Защита\nКрылья.\nВы получаете Скорость полёта 30 футов.',
  }))

  expect(markup).toContain('class="desc-kicker"')
  expect(markup).toContain('class="desc-meta"')
  expect(markup).toContain('class="desc-section"')
  expect(markup).toContain('class="desc-level"')
  expect(markup).toContain('class="desc-term"')
  expect(markup).toContain('class="desc-paragraph"')
})


it('не приклеивает эпиграф к мета-строке источника', () => {
  const data = load('2014', 'species')
  const meta = blocksOf(parseDescription(data['species/dwarf']), 'meta')[0]
  const source = meta.fields.find(([label]) => label === 'Источник')?.[1] ?? ''
  expect(source).toContain('Player')
  expect(source).not.toContain('опоздал')
})

it('распознаёт числовые подзаголовки таблицы подкласса', () => {
  const data = load('2024', 'subclasses')
  const key = Object.keys(data).find(key => key.includes('eldritch-knight'))!
  const table = blocksOf(parseDescription(data[key]), 'table')[0]
  expect(table).toBeDefined()
  expect(table.headers).toHaveLength(6)
  expect(table.headers).toEqual(expect.arrayContaining(['1', '2', '3', '4']))
})


it('собирает построчную таблицу Teleport', () => {
  const data = load('2014', 'spells')
  const table = blocksOf(parseDescription(data['spells/teleport']), 'table')[0]
  expect(table).toBeDefined()
  expect(table.rows.length).toBeGreaterThanOrEqual(3)
  expect(table.rows[0][0]).toContain('Связанный предмет')
})
