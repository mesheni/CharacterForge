import { describe, expect, it } from 'vitest'
import { closeTopBackHandler, registerBackHandler } from '../src/back-handlers'

describe('стек обработчиков кнопки «Назад»', () => {
  it('закрывает последний зарегистрированный обработчик первым', () => {
    const calls: string[] = []
    const offA = registerBackHandler(() => calls.push('a'))
    const offB = registerBackHandler(() => calls.push('b'))
    expect(closeTopBackHandler()).toBe(true)
    expect(calls).toEqual(['b'])
    offB()
    expect(closeTopBackHandler()).toBe(true)
    expect(calls).toEqual(['b', 'a'])
    offA()
    expect(closeTopBackHandler()).toBe(false)
  })
})
