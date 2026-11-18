import { InMemoryProfileRepository, type StoredProfile } from '../profile/ProfileRepository'
import { InMemoryRecordRepository, LocalRecordRepository, type RecordRepository } from '../records/RecordRepository'
import { newRecord } from '../test/fakes'
import { importGuestData } from './importGuestData'

const profile: StoredProfile = { type: 'deutan', severity: 0.6, method: 'calibration', savedAt: '2026-11-01T10:00:00.000Z' }

async function setup(count = 2, guestProfile: StoredProfile | null = null) {
  window.localStorage.clear()
  const guestRecords = new LocalRecordRepository('guest', window.localStorage)
  for (let i = 0; i < count; i += 1) await guestRecords.add(newRecord({ trials: 70 + i }))
  const gp = new InMemoryProfileRepository()
  if (guestProfile) await gp.save(guestProfile)
  return { guestRecords, guestProfile: gp, records: new InMemoryRecordRepository(), profile: new InMemoryProfileRepository() }
}

describe('importGuestData', () => {
  it('moves guest records into the account and empties the guest list', async () => {
    const t = await setup(2)
    const result = await importGuestData(t)
    expect(result).toEqual({ records: 2, profile: false })
    expect((await t.records.list()).map((r) => r.trials).sort()).toEqual([70, 71])
    expect(await t.guestRecords.list()).toEqual([])
  })

  it('copies the guest profile only when the account has none', async () => {
    const t = await setup(0, profile)
    expect((await importGuestData(t)).profile).toBe(true)
    expect(await t.profile.load()).toEqual(profile)

    const other = await setup(0, profile)
    const mine: StoredProfile = { ...profile, type: 'protan' }
    await other.profile.save(mine)
    expect((await importGuestData(other)).profile).toBe(false)
    expect(await other.profile.load()).toEqual(mine)
  })

  it('does nothing when there is nothing on this device', async () => {
    expect(await importGuestData(await setup(0))).toEqual({ records: 0, profile: false })
  })

  it('keeps what could not be moved and never throws', async () => {
    const t = await setup(3)
    let n = 0
    const flaky: RecordRepository = {
      list: () => t.records.list(),
      remove: (id) => t.records.remove(id),
      clear: () => t.records.clear(),
      add: (r) => (++n === 2 ? Promise.reject(new Error('down')) : t.records.add(r)),
    }
    const result = await importGuestData({ ...t, records: flaky })
    expect(result.records).toBe(1)
    expect(await t.guestRecords.list()).toHaveLength(2) // the failed one and the one after it stay put
    const broken = { load: () => Promise.reject(new Error('x')), save: () => Promise.resolve(), clear: () => Promise.resolve() }
    await expect(importGuestData({ ...t, guestProfile: broken })).resolves.toBeDefined()
  })
})
