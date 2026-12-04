import { describe, expect, it } from 'vitest'
import { isStaleSave } from '../src/storage'

describe('защита от перезаписи чужой вкладки', () => {
  it('считает сохранение устаревшим, только если сохранённый черновик новее базовой версии', () => {
    expect(isStaleSave({ updated: 5 }, 3)).toBe(true)
    expect(isStaleSave({ updated: 5 }, 5)).toBe(false)
    expect(isStaleSave({ updated: 5 }, undefined)).toBe(false)
    expect(isStaleSave(undefined, 3)).toBe(false)
  })
})
