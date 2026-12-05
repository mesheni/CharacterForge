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

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

const CONTENT_SECURITY_POLICY =
  "default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"

function contentSecurityPolicy() {
  return CONTENT_SECURITY_POLICY
}

module.exports = { isAllowedNavigation, isInsideDirectory, isSafeExternalUrl, contentSecurityPolicy }
