import { InMemoryProfileRepository, LocalStorageProfileRepository, PROFILE_STORAGE_KEY, isStoredProfile, type ProfileRepository, type StoredProfile } from './ProfileRepository'

const sample: StoredProfile = { type: 'deutan', severity: 0.6, method: 'calibration', savedAt: '2026-11-19T00:00:00.000Z' }

describe.each([
  ['InMemoryProfileRepository', (): ProfileRepository => new InMemoryProfileRepository()],
  ['LocalStorageProfileRepository', (): ProfileRepository => { localStorage.clear(); return new LocalStorageProfileRepository() }],
])('%s', (_name, make) => {
  it('loads null when empty, round-trips a profile, and clears', async () => {
    const repo = make()
    expect(await repo.load()).toBeNull()
    await repo.save(sample)
    expect(await repo.load()).toEqual(sample)
    await repo.clear()
    expect(await repo.load()).toBeNull()
  })
})

describe('LocalStorageProfileRepository robustness', () => {
  it('treats corrupt JSON and invalid shapes as no profile', async () => {
    localStorage.setItem(PROFILE_STORAGE_KEY, '{not json')
    expect(await new LocalStorageProfileRepository().load()).toBeNull()
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ ...sample, severity: 3 }))
    expect(await new LocalStorageProfileRepository().load()).toBeNull()
  })
  it('isStoredProfile rejects bad types and methods', () => {
    expect(isStoredProfile(sample)).toBe(true)
    expect(isStoredProfile({ ...sample, type: 'x' })).toBe(false)
    expect(isStoredProfile({ ...sample, method: 'guess' })).toBe(false)
    expect(isStoredProfile(null)).toBe(false)
  })
})
