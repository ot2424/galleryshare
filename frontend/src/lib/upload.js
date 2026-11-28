const PART_SIZE = 64 * 1024 * 1024
const PARALLEL_PARTS = 3
let activeParts = 0
const waitingParts = []

// Shared by all files: one large video can use three connections, while
// several files share the same limit instead of multiplying connections.
function withPartSlot(signal, run) {
  return new Promise((resolve, reject) => {
    waitingParts.push({ signal, run, resolve, reject })
    drainParts()
  })
}
function drainParts() {
  while (activeParts < PARALLEL_PARTS && waitingParts.length) {
    const item = waitingParts.shift()
    if (item.signal.aborted) { item.reject(item.signal.reason); continue }
    activeParts++
    Promise.resolve().then(() => {
      item.signal.throwIfAborted()
      return item.run()
    }).then(item.resolve, item.reject).finally(() => { activeParts--; drainParts() })
  }
}

async function api(action, data, signal) {
  const response = await fetch(`/api/multipart/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal
  })
  if (!response.ok) throw new Error(`Upload-Schritt fehlgeschlagen (${response.status})`)
  return response.json()
}

export async function uploadToR2(url, body, signal, onBytes, contentType) {
  let reported = 0
  try {
    return await new Promise((resolve, reject) => {
      signal.throwIfAborted()
      const request = new XMLHttpRequest()
      const abort = () => request.abort()
      request.open('PUT', url)
      if (contentType) request.setRequestHeader('Content-Type', contentType)
      request.upload.onprogress = event => {
        const bytes = Math.min(event.loaded, body.size)
        if (bytes > reported) onBytes(bytes - reported)
        reported = Math.max(reported, bytes)
      }
      request.onload = () => {
        if (request.status < 200 || request.status >= 300) {
          reject(new Error(`Upload zu R2 fehlgeschlagen (${request.status})`))
          return
        }
        if (reported < body.size) onBytes(body.size - reported)
        resolve(request.getResponseHeader('ETag'))
      }
      request.onerror = () => reject(new Error('Verbindung zu R2 fehlgeschlagen'))
      request.onabort = () => reject(signal.reason)
      request.onloadend = () => signal.removeEventListener('abort', abort)
      signal.addEventListener('abort', abort, { once: true })
      try {
        request.send(body)
      } catch (error) {
        signal.removeEventListener('abort', abort)
        reject(error)
      }
    })
  } catch (error) {
    if (reported) onBytes(-reported)
    throw error
  }
}

export async function uploadMultipart(file, galleryId, signal, onBytes, resume) {
  const count = Math.ceil(file.size / PART_SIZE)
  if (count > 10_000) throw new Error('Datei überschreitet die unterstützte Upload-Größe.')
  const parts = new Array(count)
  let upload = resume?.record
  if (upload) {
    const status = await api('status', { galleryId, ...upload }, signal)
    if (status.uploadedSize === file.size) {
      onBytes(file.size, 'recovered')
      return upload.key
    }
    if (status.missing || status.uploadedSize != null) {
      upload = null
    } else {
      for (const { PartNumber, ETag, Size } of status.parts) {
        const index = PartNumber - 1
        const expected = Math.min(PART_SIZE, file.size - index * PART_SIZE)
        if (index >= 0 && index < count && ETag && Size === expected) {
          parts[index] = { PartNumber, ETag }
          onBytes(Size, 'recovered')
        }
      }
    }
  }
  if (!upload) {
    upload = await api('start', { galleryId, filename: file.name, contentType: file.type || 'application/octet-stream' }, signal)
    resume?.save(upload)
  }
  const { key, uploadId } = upload
  const data = { galleryId, key, uploadId }
  let completed = false
  const controller = new AbortController()
  const cancel = () => controller.abort(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  if (signal.aborted) cancel()
  const requestSignal = controller.signal
  try {
    let nextPart = 0
    let failure
    async function worker() {
      while (!failure && nextPart < count) {
        const index = nextPart++
        if (parts[index]) continue
        const partNumber = index + 1
        const start = index * PART_SIZE
        const chunk = file.slice(start, Math.min(start + PART_SIZE, file.size))
        try {
          const queuedAt = performance.now()
          const etag = await withPartSlot(requestSignal, async () => {
            resume?.measure?.('queueMs', performance.now() - queuedAt)
            let url
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                requestSignal.throwIfAborted()
                if (!url) {
                  const signStarted = performance.now()
                  url = (await api('part', { ...data, partNumber }, requestSignal)).url
                  resume?.measure?.('signMs', performance.now() - signStarted)
                }
                const value = await uploadToR2(url, chunk, requestSignal, onBytes)
                if (!value) {
                  onBytes(-chunk.size)
                  throw new Error('R2-CORS muss ETag freigeben (ExposeHeaders).')
                }
                return value
              } catch (error) {
                if (requestSignal.aborted || attempt === 2 || /ExposeHeaders/.test(error.message)) throw error
                resume?.measure?.('retries', 1)
                await waitToRetry(attempt, requestSignal)
              }
            }
          })
          parts[index] = { PartNumber: partNumber, ETag: etag }
        } catch (error) {
          if (!failure) { failure = error; controller.abort() }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(PARALLEL_PARTS, count) }, worker))
    if (failure) throw failure
    await api('complete', { ...data, parts }, requestSignal)
    completed = true
    return key
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!completed && !resume) {
      // All part requests have settled before the remote upload is aborted.
      await api('abort', data, AbortSignal.timeout(10000)).catch(() => {})
    }
  }
}

function waitToRetry(attempt, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, 250 * 2 ** attempt)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function uploadDirect(file, galleryId, signal, onBytes, resume) {
  const contentType = file.type || 'application/octet-stream'
  let key = resume.record?.key
  for (let attempt = 0; ; attempt++) {
    try {
      const signStarted = performance.now()
      const response = await fetch('/api/get-upload-url', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
        body: JSON.stringify({ galleryId, filename: file.name, contentType, key })
      })
      if (!response.ok) throw new Error(`Upload-URL konnte nicht erzeugt werden (${response.status})`)
      const target = await response.json()
      resume.measure('signMs', performance.now() - signStarted)
      key = target.key
      resume.save({ key })
      if (target.uploadedSize === file.size) {
        onBytes(file.size, 'recovered')
      } else {
        const queuedAt = performance.now()
        await withPartSlot(signal, () => {
          resume.measure('queueMs', performance.now() - queuedAt)
          return uploadToR2(target.uploadUrl, file, signal, onBytes, contentType)
        })
      }
      return key
    } catch (error) {
      if (signal.aborted || attempt === 2) throw error
      resume.measure('retries', 1)
      await waitToRetry(attempt, signal)
    }
  }
}
