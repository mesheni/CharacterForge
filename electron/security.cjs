const path = require('node:path')

function isAllowedNavigation(targetUrl, startUrl) {
  try {
    const target = new URL(targetUrl)
    const start = new URL(startUrl)
    return target.protocol === start.protocol && target.host === start.host
  } catch {
    return false
  }
}

function isInsideDirectory(candidate, directory) {
  const relative = path.relative(directory, candidate)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

module.exports = { isAllowedNavigation, isInsideDirectory }
