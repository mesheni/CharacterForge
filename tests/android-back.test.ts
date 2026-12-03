import { describe, expect, it } from 'vitest'
import { nextBackAction } from '../src/android-back'

describe('nextBackAction', () => {
  it('closes a pending confirmation before anything else', () => {
    expect(nextBackAction({ confirm: true, modal: true, overview: true })).toBe('close-confirm')
  })

  it('closes an open dialog when there is no confirmation', () => {
    expect(nextBackAction({ confirm: false, modal: true, overview: true })).toBe('close-modal')
  })

  it('closes the mobile overview when it is the topmost layer', () => {
    expect(nextBackAction({ confirm: false, modal: false, overview: true })).toBe('close-overview')
  })

  it('leaves the app from the main screen', () => {
    expect(nextBackAction({ confirm: false, modal: false, overview: false })).toBe('exit')
  })
})
