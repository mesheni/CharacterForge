export type BackAction = 'close-confirm' | 'close-modal' | 'close-overview' | 'exit'

export function nextBackAction(state: { confirm: boolean; modal: boolean; overview: boolean }): BackAction {
  if (state.confirm) return 'close-confirm'
  if (state.modal) return 'close-modal'
  if (state.overview) return 'close-overview'
  return 'exit'
}
