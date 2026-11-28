const storageKey = 'galleryshare.pendingUpload.v1'

export function loadUploadSession() {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return null
  const session = JSON.parse(raw)
  if (session.expiresAt <= Date.now()) {
    clearUploadSession()
    return null
  }
  return session
}

export function saveUploadSession(session) {
  localStorage.setItem(storageKey, JSON.stringify(session))
}

export function clearUploadSession() {
  localStorage.removeItem(storageKey)
}

export function fileIdentity(file) {
  return JSON.stringify([file.name, file.size, file.lastModified, file.webkitRelativePath || ''])
}

// Restore the original selection order even if the user reselects files in a different order.
export function matchUploadFiles(manifest, files) {
  if (manifest.length !== files.length) return null
  const byIdentity = new Map()
  for (const file of files) {
    const identity = fileIdentity(file)
    if (!byIdentity.has(identity)) byIdentity.set(identity, [])
    byIdentity.get(identity).push(file)
  }
  const ordered = manifest.map(item => byIdentity.get(item.identity)?.pop())
  return ordered.every(Boolean) ? ordered : null
}
