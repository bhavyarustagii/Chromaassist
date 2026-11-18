import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { fakeFetch, json, newRecord, savedRecord } from '../test/fakes'
import { recordsToCsv } from './csv'
import { ApiRecordRepository, InMemoryRecordRepository, LocalRecordRepository, SyncedRecordRepository, isLocalId, recordsStorageKey } from './RecordRepository'
import { isCalibrationRecord } from './types'

beforeEach(() => window.localStorage.clear())

describe('isCalibrationRecord', () => {
  it('accepts a full record and rejects broken ones', () => {
    expect(isCalibrationRecord(savedRecord('a'))).toBe(true)
    expect(isCalibrationRecord(savedRecord('a', { status: 'inconclusive', type: null, severity: null, durationSec: null }))).toBe(true)
    expect(isCalibrationRecord(null)).toBe(false)
    expect(isCalibrationRecord({ ...savedRecord('a'), type: 'purple' })).toBe(false)
    expect(isCalibrationRecord({ ...savedRecord('a'), thresholds: { L: 1 } })).toBe(false)
    expect(isCalibrationRecord({ ...savedRecord('a'), trials: '70' })).toBe(false)
  })
})

describe('InMemoryRecordRepository', () => {
  it('adds, lists newest first, removes and clears', async () => {
    const repo = new InMemoryRecordRepository()
    const a = await repo.add(newRecord({ takenAt: '2026-11-01T00:00:00.000Z' }))
    const b = await repo.add(newRecord({ takenAt: '2026-11-02T00:00:00.000Z' }))
    expect((await repo.list()).map((r) => r.id)).toEqual([b.id, a.id])
    await repo.remove(a.id)
    expect(await repo.list()).toHaveLength(1)
    await repo.clear()
    expect(await repo.list()).toEqual([])
  })
})

describe('LocalRecordRepository', () => {
  it('keeps records in localStorage so a new instance (a restart) still sees them', async () => {
    const first = new LocalRecordRepository('guest')
    const saved = await first.add(newRecord())
    expect(isLocalId(saved.id)).toBe(true)
    const second = new LocalRecordRepository('guest')
    expect((await second.list()).map((r) => r.id)).toEqual([saved.id])
  })

  it('keeps each owner separate', async () => {
    await new LocalRecordRepository('guest').add(newRecord())
    expect(await new LocalRecordRepository('user-1').list()).toEqual([])
  })

  it('ignores corrupt storage and bad entries', async () => {
    window.localStorage.setItem(recordsStorageKey('guest'), '{not json')
    expect(await new LocalRecordRepository('guest').list()).toEqual([])
    window.localStorage.setItem(recordsStorageKey('guest'), JSON.stringify([savedRecord('ok'), { nonsense: true }]))
    expect((await new LocalRecordRepository('guest').list()).map((r) => r.id)).toEqual(['ok'])
    window.localStorage.setItem(recordsStorageKey('guest'), '"a string"')
    expect(await new LocalRecordRepository('guest').list()).toEqual([])
  })

  it('put replaces by id; replaceAll keeps pending records; remove and clear work', async () => {
    const repo = new LocalRecordRepository('u')
    await repo.put(savedRecord('a', { trials: 1 }))
    await repo.put(savedRecord('a', { trials: 2 }))
    await repo.put(savedRecord('p', { pending: true }))
    expect((await repo.list()).find((r) => r.id === 'a')?.trials).toBe(2)
    await repo.replaceAll([savedRecord('s')])
    expect((await repo.list()).map((r) => r.id).sort()).toEqual(['p', 's'])
    await repo.remove('s')
    expect((await repo.list()).map((r) => r.id)).toEqual(['p'])
    await repo.clear()
    expect(await repo.list()).toEqual([])
  })
})

describe('ApiRecordRepository', () => {
  const make = (handler: Parameters<typeof fakeFetch>[0]) => {
    const f = fakeFetch(handler)
    return { repo: new ApiRecordRepository('http://api', () => 'tok', f.fetchFn), calls: f.calls }
  }

  it('lists (dropping bad entries), adds, removes and clears with the token', async () => {
    const { repo, calls } = make(({ method, url }) => {
      if (method === 'GET') return json(200, { records: [savedRecord('a', { takenAt: '2026-11-01T00:00:00.000Z' }), { bad: 1 }, savedRecord('b', { takenAt: '2026-11-02T00:00:00.000Z' })] })
      if (method === 'POST') return json(201, savedRecord('new'))
      return url.endsWith('/records') ? json(204) : json(404, {})
    })
    expect((await repo.list()).map((r) => r.id)).toEqual(['b', 'a'])
    expect((await repo.add(newRecord())).id).toBe('new')
    await repo.remove('a/b') // also checks the id is URL-encoded, and that 404 counts as already gone
    await repo.clear()
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET http://api/api/records',
      'POST http://api/api/records',
      'DELETE http://api/api/records/a%2Fb',
      'DELETE http://api/api/records',
    ])
    expect(calls.every((c) => c.headers.Authorization === 'Bearer tok')).toBe(true)
  })

  it('treats a non-array list as empty and rejects an unexpected add answer', async () => {
    expect(await make(() => json(200, { records: 'x' })).repo.list()).toEqual([])
    await expect(make(() => json(201, { nope: true })).repo.add(newRecord())).rejects.toThrow(/Unexpected/)
  })

  it('throws with the server message on a client error', async () => {
    await expect(make(() => json(401, { error: { message: 'Sign in again.' } })).repo.list()).rejects.toThrow('Sign in again.')
    await expect(make(() => json(400, {})).repo.add(newRecord())).rejects.toThrow()
    await expect(make(() => json(403, {})).repo.remove('x')).rejects.toThrow()
    await expect(make(() => json(403, {})).repo.clear()).rejects.toThrow()
  })
})

describe('SyncedRecordRepository', () => {
  const setup = (online: { value: boolean }) => {
    const server: ReturnType<typeof savedRecord>[] = []
    let n = 0
    const f = fakeFetch(({ method, url, body }) => {
      if (!online.value) return Promise.reject(new TypeError('offline')) as unknown as Response
      if (method === 'GET') return json(200, { records: server })
      if (method === 'POST') {
        const rec = savedRecord(`srv-${++n}`, body as object)
        server.push(rec)
        return json(201, rec)
      }
      if (method === 'DELETE' && url.endsWith('/api/records')) {
        server.length = 0
        return json(204)
      }
      if (method === 'DELETE') {
        const id = url.split('/').pop() as string
        const i = server.findIndex((r) => r.id === id)
        if (i >= 0) server.splice(i, 1)
        return json(204)
      }
      return json(404, {})
    })
    const local = new LocalRecordRepository('u1')
    return { repo: new SyncedRecordRepository(new ApiRecordRepository('http://api', () => 'tok', f.fetchFn), local), local, server }
  }

  it('saves to the server and mirrors to this device', async () => {
    const online = { value: true }
    const { repo, local, server } = setup(online)
    const saved = await repo.add(newRecord())
    expect(saved.id).toBe('srv-1')
    expect(repo.mode).toBe('server')
    expect(server).toHaveLength(1)
    expect((await local.list()).map((r) => r.id)).toEqual(['srv-1'])
  })

  it('keeps a test taken offline as pending, then sends it when the server is back', async () => {
    const online = { value: false }
    const { repo, server } = setup(online)
    const pending = await repo.add(newRecord())
    expect(pending.pending).toBe(true)
    expect(isLocalId(pending.id)).toBe(true)
    expect(repo.mode).toBe('local')
    expect((await repo.list()).map((r) => r.id)).toEqual([pending.id]) // offline: shows the device copy
    expect(server).toHaveLength(0)

    online.value = true
    const after = await repo.list()
    expect(server).toHaveLength(1)
    expect(after).toHaveLength(1)
    expect(after[0].pending).toBeUndefined()
    expect(repo.mode).toBe('server')
  })

  it('deleting a server record needs the server; deleting a pending one does not', async () => {
    const online = { value: true }
    const { repo, local, server } = setup(online)
    const saved = await repo.add(newRecord())
    online.value = false
    await expect(repo.remove(saved.id)).rejects.toBeInstanceOf(ApiUnreachableError)
    expect(await local.list()).toHaveLength(1) // not removed locally either: it still exists on the server
    const pending = await repo.add(newRecord())
    await repo.remove(pending.id)
    expect((await local.list()).map((r) => r.id)).toEqual([saved.id])
    online.value = true
    await repo.remove(saved.id)
    expect(server).toHaveLength(0)
    expect(await local.list()).toEqual([])
  })

  it('clear removes from the server and the device', async () => {
    const online = { value: true }
    const { repo, local } = setup(online)
    await repo.add(newRecord())
    await repo.add(newRecord())
    await repo.clear()
    expect(await local.list()).toEqual([])
    expect(await repo.list()).toEqual([])
  })

  it('lets a real (non-network) error through', async () => {
    const f = fakeFetch(() => json(401, { error: { message: 'Sign in again.' } }))
    const repo = new SyncedRecordRepository(new ApiRecordRepository('http://api', () => 'tok', f.fetchFn), new LocalRecordRepository('u1'))
    await expect(repo.list()).rejects.toThrow('Sign in again.')
    await expect(repo.add(newRecord())).rejects.toThrow('Sign in again.')
  })
})

describe('recordsToCsv', () => {
  it('writes a header and one row per record, oldest first, with blanks for missing values', () => {
    const csv = recordsToCsv([
      savedRecord('b', { takenAt: '2026-11-02T00:00:00.000Z', status: 'inconclusive', type: null, severity: null, durationSec: null }),
      savedRecord('a', { takenAt: '2026-11-01T00:00:00.000Z' }),
    ])
    const lines = csv.trim().split('\n')
    expect(lines[0]).toBe('taken_at,status,type,severity,threshold_L,threshold_M,threshold_S,severity_L,severity_M,severity_S,trials,duration_s')
    expect(lines[1].startsWith('2026-11-01T00:00:00.000Z,ok,')).toBe(true)
    expect(lines[2]).toBe('2026-11-02T00:00:00.000Z,inconclusive,,,0.03,0.09,0.06,0,0.6,0,70,')
  })

  it('quotes cells that contain commas or quotes', () => {
    const csv = recordsToCsv([savedRecord('a', { takenAt: 'a,"b"' })])
    expect(csv.split('\n')[1].startsWith('"a,""b""",ok')).toBe(true)
  })
})
