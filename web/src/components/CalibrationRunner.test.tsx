import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { InMemoryProfileRepository } from '../profile/ProfileRepository'
import { InMemoryRecordRepository, type RecordRepository } from '../records/RecordRepository'
import CalibrationRunner from './CalibrationRunner'

function setup(repo = new InMemoryProfileRepository(), records: RecordRepository = new InMemoryRecordRepository()) {
  render(
    <MemoryRouter>
      <CalibrationRunner repository={repo} recordRepository={records} />
    </MemoryRouter>,
  )
  return repo
}

describe('CalibrationRunner', () => {
  it('shows instructions first, then four squares after Start', () => {
    setup()
    expect(screen.getByText(/full brightness/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    expect(screen.getAllByRole('button', { name: /^Square \d$/ })).toHaveLength(4)
  })

  it('advances on keys 1-4 and reaches a result screen with the notice', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByText('Your result')).toBeInTheDocument()
    expect(screen.getByText(/screening estimate, not a diagnosis/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retake' })).toBeInTheDocument()
  })

  it('saves the profile through the repository when the result is conclusive', async () => {
    const repo = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '2' })
    const save = screen.queryByRole('button', { name: 'Save profile' })
    if (save) {
      fireEvent.click(save)
      await waitFor(async () => expect(await repo.load()).not.toBeNull())
      expect((await repo.load())?.method).toBe('calibration')
    } else {
      expect(screen.getByText(/Inconclusive: check display/)).toBeInTheDocument()
    }
  })

  it('records every finished test, with thresholds, trials and duration', async () => {
    const records = new InMemoryRecordRepository()
    setup(new InMemoryProfileRepository(), records)
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '1' })
    await waitFor(async () => expect(await records.list()).toHaveLength(1))
    const [rec] = await records.list()
    expect(rec.trials).toBeGreaterThan(10)
    expect(rec.thresholds.L).toBeGreaterThan(0)
    expect(rec.durationSec).toBeGreaterThanOrEqual(0)
    expect(['ok', 'inconclusive']).toContain(rec.status)
    expect(await screen.findByRole('link', { name: 'recorded data' })).toHaveAttribute('href', '/records')
  })

  it('does not record a test that was not finished, and records a retake separately', async () => {
    const records = new InMemoryRecordRepository()
    setup(new InMemoryProfileRepository(), records)
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    fireEvent.keyDown(window, { key: '1' })
    expect(await records.list()).toHaveLength(0)
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '1' })
    await waitFor(async () => expect(await records.list()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Retake' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '3' })
    await waitFor(async () => expect(await records.list()).toHaveLength(2))
  })

  it('says so when the record could not be saved', async () => {
    const broken: RecordRepository = {
      list: async () => [],
      add: () => Promise.reject(new Error('storage blocked')),
      remove: async () => undefined,
      clear: async () => undefined,
    }
    setup(new InMemoryProfileRepository(), broken)
    fireEvent.click(screen.getByRole('button', { name: 'Start the test' }))
    for (let i = 0; i < 200 && !screen.queryByText('Your result'); i++) fireEvent.keyDown(window, { key: '1' })
    expect(await screen.findByText(/could not be added to your recorded data/)).toBeInTheDocument()
  })
})
