import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { RuleText } from '../src/rule-display'

test('выделяет игровые выражения, сохраняя исходный текст и переносы', () => {
  const text = 'Требования: настройка\n\nПолучите +1, −2 или +0. Бросьте 8к6 и 1d4+2 с преимуществом.'
  const markup = renderToStaticMarkup(createElement(RuleText, { text, outline: true }))

  expect(markup.replace(/<\/?mark[^>]*>/g, '')).toBe(text)
  expect([...markup.matchAll(/data-kind="(\w+)">([^<]+)<\/mark>/g)].map(([, kind, text]) => [kind, text])).toEqual([
    ['condition', 'Требования:'], ['bonus', '+1'], ['penalty', '−2'], ['neutral', '+0'],
    ['magic', '8к6'], ['magic', '1d4'], ['bonus', '+2'], ['bonus', 'преимуществом'],
  ])
})

test('оставляет обычный текст, диапазоны и идентификаторы без меток', () => {
  const text = 'Сюжет: книга 2024 года. Страницы 10-20, форма wolf-1.'

  expect(renderToStaticMarkup(createElement(RuleText, { text, outline: true }))).toBe(text)
})
