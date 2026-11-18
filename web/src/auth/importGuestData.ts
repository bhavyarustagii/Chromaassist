import { LocalStorageProfileRepository, type ProfileRepository } from '../profile/ProfileRepository'
import { LocalRecordRepository, toNewRecord, type RecordRepository } from '../records/RecordRepository'

export interface ImportResult {
  /** Tests moved from this device into the account. */
  records: number
  /** True when the profile made without an account was copied because the account had none. */
  profile: boolean
}

export interface ImportTargets {
  records: RecordRepository
  profile: ProfileRepository
  /** Defaults to the browser's guest storage. */
  guestRecords?: LocalRecordRepository
  guestProfile?: ProfileRepository
}

/**
 * Moves what was saved on this device before signing in into the account.
 * Each test is removed from the guest list only after the account has it, so a failure part-way loses nothing
 * and the rest is tried again at the next sign-in. The guest profile is copied only when the account has none.
 * Never throws: signing in must not fail because of this.
 */
export async function importGuestData({ records, profile, guestRecords, guestProfile }: ImportTargets): Promise<ImportResult> {
  const result: ImportResult = { records: 0, profile: false }
  const guestList = guestRecords ?? new LocalRecordRepository('guest')
  try {
    for (const r of await guestList.list()) {
      await records.add(toNewRecord(r))
      await guestList.remove(r.id)
      result.records += 1
    }
  } catch {
    /* keep what is left on this device */
  }
  try {
    const mine = guestProfile ?? new LocalStorageProfileRepository()
    const saved = await mine.load()
    if (saved && (await profile.load()) === null) {
      await profile.save(saved)
      result.profile = true
    }
  } catch {
    /* the profile stays on this device */
  }
  return result
}
