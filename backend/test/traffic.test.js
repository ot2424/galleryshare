import test from 'node:test'
import assert from 'node:assert/strict'
import { open } from 'sqlite'
import sqlite3 from 'sqlite3'
import { accumulate, createTrafficGuard, defaultDevice, monitorTraffic } from '../traffic.js'

const first = { device: 'eth0', boot: 'a', tx: '9007199254740992', at: Date.parse('2026-12-31T23:59:30Z') }

test('selects default route with lowest metric', () => {
  assert.equal(defaultDevice('eth1 00000000 0 0003 0 0 20 00000000\neth0 00000000 0 0003 0 0 10 00000000'), 'eth0')
})

test('applies provider reading once and handles reboot and month boundary', () => {
  const env = { TRAFFIC_START_MONTH: '2026-12', TRAFFIC_START_TB: '90' }
  const state = accumulate(null, first, env)
  assert.equal(state.bytes, 90e12)
  assert.equal(accumulate(state, { ...first, boot: 'b', tx: '123' }, env).bytes, 90e12 + 123)
  assert.equal(accumulate(state, { ...first, at: first.at + 60000, tx: '9007199254741092' }, env).bytes, 50)
})

test('restart resumes from SQLite without counting old traffic twice', async () => {
  const db = await open({ filename: ':memory:', driver: sqlite3.Database })
  try {
    const initial = monitorTraffic(db, async () => first)
    await initial.update()
    const resumed = monitorTraffic(db, async () => ({ ...first, tx: '9007199254740993' }))
    await resumed.update()
    assert.equal(resumed.get().bytes, initial.get().bytes + 1)
    assert.equal(resumed.get().tx, undefined)
  } finally {
    await db.close()
  }
})

test('guard stops active transfers at 19 TB and resumes on fresh monthly reading', async () => {
  const db = await open({ filename: ':memory:', driver: sqlite3.Database })
  try {
    const guard = createTrafficGuard()
    assert.equal(guard.blocked(), true)
    const monitor = monitorTraffic(db, async () => first)
    await monitor.update()
    const { stopBytes } = monitor.get()
    assert.equal(stopBytes, 19e12)
    const refresh = bytes => guard.refresh({ at: Date.now(), bytes, stopBytes })
    refresh(stopBytes - 1)
    let cancelled = 0
    guard.track(() => cancelled++)
    const release = guard.track(() => cancelled++)
    release()
    refresh(stopBytes)
    refresh(stopBytes + 1)
    assert.equal(cancelled, 1)
    assert.throws(() => guard.track(() => {}), /paused/)
    const next = accumulate({ ...first, month: '2026-12', bytes: stopBytes },
      { ...first, at: first.at + 60000 }, {})
    refresh(next.bytes)
    assert.equal(guard.blocked(), false)
    assert.equal(guard.blocked(Date.now() + 16000), true)
    guard.refresh(null)
    assert.equal(guard.blocked(), true)
  } finally {
    await db.close()
  }
})
