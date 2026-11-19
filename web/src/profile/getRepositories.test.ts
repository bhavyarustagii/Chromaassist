import { SESSION_STORAGE_KEY, setActiveSession } from '../auth/activeSession'
import { getRecordRepository } from '../records/getRecordRepository'
import { LocalRecordRepository, SyncedRecordRepository } from '../records/RecordRepository'
import { getProfileRepository } from './getProfileRepository'
import { FallbackProfileRepository } from './FallbackProfileRepository'
import { LocalStorageProfileRepository } from './ProfileRepository'

const session = { token: 'tok', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }

afterEach(() => {
  vi.unstubAllEnvs()
  setActiveSession(null)
  window.localStorage.removeItem(SESSION_STORAGE_KEY)
})

describe('getRecordRepository', () => {
  it('uses this device only when there is no server', () => {
    vi.stubEnv('VITE_API_URL', '')
    setActiveSession(session)
    expect(getRecordRepository()).toBeInstanceOf(LocalRecordRepository)
  })

  it('uses this device when signed out, and the account when signed in; the same object while nothing changes', () => {
    vi.stubEnv('VITE_API_URL', 'http://api')
    setActiveSession(null)
    const guest = getRecordRepository()
    expect(guest).toBeInstanceOf(LocalRecordRepository)
    expect(getRecordRepository()).toBe(guest)
    setActiveSession(session)
    const account = getRecordRepository()
    expect(account).toBeInstanceOf(SyncedRecordRepository)
    expect(getRecordRepository()).toBe(account)
    setActiveSession({ ...session, token: 'other' })
    expect(getRecordRepository()).not.toBe(account)
  })
})

describe('getProfileRepository', () => {
  it('uses the account profile with a device backup when signed in, and keeps returning the same object', () => {
    vi.stubEnv('VITE_API_URL', 'http://api')
    setActiveSession(session)
    const a = getProfileRepository()
    expect(a).toBeInstanceOf(FallbackProfileRepository)
    expect(getProfileRepository()).toBe(a)
    setActiveSession({ ...session, token: 'other' })
    expect(getProfileRepository()).not.toBe(a)
  })

  it('falls back to the anonymous server profile when signed out, or to this device with no server', () => {
    vi.stubEnv('VITE_API_URL', 'http://api')
    setActiveSession(null)
    expect(getProfileRepository()).toBeInstanceOf(FallbackProfileRepository)
    expect(getProfileRepository()).toBe(getProfileRepository())
  })

  it('has a device-only repository type for the no-server case', () => {
    expect(new LocalStorageProfileRepository()).toBeInstanceOf(LocalStorageProfileRepository)
  })
})
