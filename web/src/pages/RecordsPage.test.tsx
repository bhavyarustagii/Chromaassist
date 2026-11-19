import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthClient } from '../auth/AuthClient'
import { AuthProvider } from '../auth/AuthContext'
import { SESSION_STORAGE_KEY, setActiveSession } from '../auth/activeSession'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { InMemoryRecordRepository, type RecordRepository } from '../records/RecordRepository'
import { fakeFetch, json, newRecord } from '../test/fakes'
import RecordsPage from './RecordsPage'

function mount(repo: RecordRepository, client: AuthClient | null = null) {
  render(
    <MemoryRouter>
      <AuthProvider client={client}>
        <RecordsPage repository={repo} />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  setActiveSession(null)
})

async function seeded() {
  const repo = new InMemoryRecordRepository()
  await repo.add(newRecord({ takenAt: '2026-11-01T10:00:00.000Z', type: 'deutan', severity: 0.62, durationSec: 125 }))
  await repo.add(newRecord({ takenAt: '2026-11-02T10:00:00.000Z', status: 'inconclusive', type: null, severity: null, durationSec: null }))
  return repo
}

describe('RecordsPage', () => {
  it('shows an empty state with a link to the test', async () => {
    mount(new InMemoryRecordRepository())
    expect(await screen.findByText('No tests recorded yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Take the calibration test' })).toHaveAttribute('href', '/calibrate')
    expect(screen.getByText(/kept on this device only/)).toBeInTheDocument()
  })

  it('lists the recorded tests with thresholds, severity and time', async () => {
    mount(await seeded())
    const table = await screen.findByRole('table', { name: /Calibration tests/ })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3) // header + 2
    expect(within(rows[1]).getByText('Inconclusive')).toBeInTheDocument() // newest first
    expect(within(rows[2]).getByText('Deutan (green-weak)')).toBeInTheDocument()
    expect(within(rows[2]).getByText('0.62')).toBeInTheDocument()
    expect(within(rows[2]).getByText('0.090')).toBeInTheDocument()
    expect(within(rows[2]).getByText('2:05')).toBeInTheDocument()
    expect(screen.getByText('2 tests')).toBeInTheDocument()
  })

  it('deletes one record', async () => {
    mount(await seeded())
    const buttons = await screen.findAllByRole('button', { name: /^Delete the test from/ })
    fireEvent.click(buttons[0])
    await waitFor(() => expect(screen.getByText('1 test')).toBeInTheDocument())
  })

  it('deletes all records after a confirmation', async () => {
    mount(await seeded())
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep them' }))
    expect(screen.getByText('2 tests')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete all' }))
    expect(await screen.findByText('No tests recorded yet.')).toBeInTheDocument()
  })

  it('downloads a CSV', async () => {
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    mount(await seeded())
    fireEvent.click(await screen.findByRole('button', { name: 'Download CSV' }))
    expect(create).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:x')
    click.mockRestore()
  })

  it('shows an error when records cannot be loaded or deleted', async () => {
    const bad: RecordRepository = {
      list: () => Promise.reject(new ApiUnreachableError()),
      add: () => Promise.reject(new Error('x')),
      remove: () => Promise.reject(new Error('x')),
      clear: () => Promise.reject(new Error('x')),
    }
    mount(bad)
    expect(await screen.findByRole('alert')).toHaveTextContent(/server cannot be reached/)
  })

  it('shows an error when a delete fails', async () => {
    const repo = await seeded()
    vi.spyOn(repo, 'remove').mockRejectedValue(new ApiUnreachableError())
    vi.spyOn(repo, 'clear').mockRejectedValue(new Error('x'))
    mount(repo)
    fireEvent.click((await screen.findAllByRole('button', { name: /^Delete the test from/ }))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not delete that record\. The server cannot be reached/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete all' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Could not clear the records\. Try again/))
  })

  it('offers sign-in when a server exists but nobody is signed in', async () => {
    mount(new InMemoryRecordRepository(), new AuthClient('http://api', fakeFetch(() => json(200, {})).fetchFn))
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account')
  })

  it('tells a signed-in person their records are on the account, and counts pending tests', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 't', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }))
    const repo = new InMemoryRecordRepository()
    const pending = await repo.add(newRecord())
    Object.assign(repo, { mode: 'server' })
    vi.spyOn(repo, 'list').mockResolvedValue([{ ...pending, pending: true }])
    mount(repo, new AuthClient('http://api', fakeFetch(() => json(200, { user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } })).fetchFn))
    expect(await screen.findByText(/Saved to the account “bhavya”/)).toBeInTheDocument()
    expect(screen.getByText(/1 test is waiting to be sent/)).toBeInTheDocument()
    expect(screen.getByText(/not sent yet/)).toBeInTheDocument()
  })

  it('says when it is showing the device copy because the server is down', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 't', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }))
    const repo = new InMemoryRecordRepository()
    Object.assign(repo, { mode: 'local' })
    mount(repo, new AuthClient('http://api', () => Promise.reject(new TypeError('down'))))
    expect(await screen.findByText(/server cannot be reached right now/)).toBeInTheDocument()
  })
})
