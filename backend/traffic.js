import { readFile } from 'node:fs/promises'

const read = async path => (await readFile(path, 'utf8')).trim()
const TB = 1e12

export function defaultDevice(routes) {
  return routes.split('\n').map(line => line.split(/\s+/))
    .filter(row => row[1] === '00000000' && row[7] === '00000000' && (parseInt(row[3], 16) & 1))
    .sort((a, b) => Number(a[6]) - Number(b[6]))[0]?.[0]
}

async function sample() {
  const device = process.env.TRAFFIC_INTERFACE || defaultDevice(await read('/proc/net/route'))
  if (!device || !/^[\w.:-]+$/.test(device) || device === 'lo') throw Error('Check TRAFFIC_INTERFACE')
  const boot = await read('/proc/sys/kernel/random/boot_id')
  const tx = await read(`/sys/class/net/${device}/statistics/tx_bytes`)
  if (!/^\d+$/.test(tx)) throw Error('Invalid tx_bytes')
  return { device, boot, tx, at: Date.now() }
}

export function accumulate(last, current, env = process.env) {
  const month = new Date(current.at).toISOString().slice(0, 7)
  const offset = Number(env.TRAFFIC_START_MONTH === month ? env.TRAFFIC_START_TB || 0 : 0)
  if (!Number.isFinite(offset) || offset < 0) throw Error('Invalid TRAFFIC_START_TB')
  const fresh = last?.month !== month
  const tx = BigInt(current.tx)
  let delta = 0
  if (last && last.device === current.device) {
    delta = Number(last.boot !== current.boot || tx < BigInt(last.tx) ? tx : tx - BigInt(last.tx))
    // Approximate the part of a sampling interval after midnight.
    if (fresh && current.at > last.at) {
      delta = Math.round(delta * (current.at - Date.parse(month + '-01T00:00:00Z')) / (current.at - last.at))
    }
  }
  return { ...current, month, since: fresh ? current.at : last.since,
    bytes: (fresh ? Math.round(offset * TB) : last.bytes) + delta }
}

export function monitorTraffic(db, sampleNetwork = sample) {
  let snapshot = null
  let busy = false
  async function update() {
    if (busy) return
    busy = true
    try {
      const limitTB = Math.min(20, Number(process.env.TRAFFIC_LIMIT_TB || 20))
      if (!Number.isFinite(limitTB) || limitTB <= 0) throw Error('Invalid TRAFFIC_LIMIT_TB')
      await db.exec('CREATE TABLE IF NOT EXISTS traffic (month TEXT PRIMARY KEY, state TEXT NOT NULL)')
      const row = await db.get('SELECT state FROM traffic ORDER BY month DESC LIMIT 1')
      const next = accumulate(row && JSON.parse(row.state), await sampleNetwork())
      next.stopBytes = Math.floor(limitTB * TB * 0.95)
      await db.run('INSERT OR REPLACE INTO traffic VALUES (?, ?)', next.month, JSON.stringify(next))
      const { month, device, bytes, since, at } = next
      snapshot = { month, device, bytes, since, at, limitTB, stopBytes: next.stopBytes }
    } catch (error) {
      snapshot = null
      console.error('Traffic monitoring:', error.message)
    } finally {
      busy = false
    }
  }
  return { update, get: () => snapshot }
}

// Each process keeps its own cancellation callbacks. Only the API writes SQLite.
export function createTrafficGuard() {
  let state = null
  const active = new Set()
  function blocked(now = Date.now()) {
    return !state || !Number.isFinite(state.at) || state.at > now ||
      now - state.at > 15000 || !(state.bytes >= 0 && state.bytes < state.stopBytes)
  }
  function refresh(next) {
    state = next
    if (blocked()) {
      for (const cancel of active) cancel()
      active.clear()
    }
  }
  function track(cancel) {
    if (blocked()) throw Error('Traffic paused')
    active.add(cancel)
    return () => active.delete(cancel)
  }
  function middleware(req, res, next) {
    if (blocked()) {
      return res.set('Cache-Control', 'no-store').status(503).json({ error: 'Traffic paused' })
    }
    res.once('close', track(() => res.destroy()))
    next()
  }
  return { blocked, refresh, track, middleware }
}

export const trafficGuard = createTrafficGuard()
