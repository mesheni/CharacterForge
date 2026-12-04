type BackHandler = () => void
const handlers: BackHandler[] = []

export function registerBackHandler(handler: BackHandler) {
  handlers.push(handler)
  return () => {
    const index = handlers.indexOf(handler)
    if (index >= 0) handlers.splice(index, 1)
  }
}

export function closeTopBackHandler() {
  const handler = handlers[handlers.length - 1]
  if (!handler) return false
  handler()
  return true
}
