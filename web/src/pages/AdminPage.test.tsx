import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AdminClient, type AdminRecord, type AdminUser } from '../admin/AdminClient'
import { AuthClient } from '../auth/AuthClient'
import { AuthProvider } from '../auth/AuthContext'
import { SESSION_STORAGE_KEY, setActiveSession } from '../auth/activeSession'
import { fakeFetch, json, savedRecord } from '../test/fakes'
import AdminPage from './AdminPage'

const admin = { id: 'a1', username: 'boss', email: null, emailVerified: false, isAdmin: true }
const plain = { ...admin, id: 'u1', username: 'alice', isAdmin: false }

const users: AdminUser[] = [
  { id: 'u1', username: 'alice', createdAt: '2026-11-01T09:00:00.000Z', profile: null, recordCount: 2, lastTestAt: '2026-11-02T10:00:00.000Z' },
  { id: 'u2', username: 'bob', createdAt: '2026-11-01T09:00:00.000Z', profile: { type: 'protan', severity: 0.7, method: 'calibration' }, recordCount: 1, lastTestAt: '2026-11-03T10:00:00.000Z' },
  { id: 'u3', username: '-sneaky', createdAt: '2026-11-01T09:00:00.000Z', profile: null, recordCount: 0, lastTestAt: null },
]
const records: AdminRecord[] = [
  { ...savedRecord('r1', { type: 'protan', trials: 80 }), userId: 'u2', username: 'bob' },
  { ...savedRecord('r2', { type: 'deutan', trials: 70 }), userId: 'u1', username: 'alice' },
  { ...savedRecord('r3', { status: 'inconclusive', type: null, severity: null, trials: 71 }), userId: 'u1', username: 'alice' },
]

function mount(user: typeof admin | null, handler: Parameters<typeof fakeFetch>[0] = (c) => json(200, c.url.endsWith('/users') ? { users } : { records })) {
  if (user) window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 'tok', user }))
  const f = fakeFetch((c) => (c.url.endsWith('/auth/me') ? json(200, { user }) : handler(c)))
  render(
    <MemoryRouter>
      <AuthProvider client={new AuthClient('http://api', f.fetchFn)}>
        <AdminPage client={new AdminClient('http://api', f.fetchFn)} />
      </AuthProvider>
    </MemoryRouter>,
  )
  return f
}

beforeEach(() => {
  window.localStorage.clear()
  setActiveSession(null)
})

describe('AdminPage', () => {
  it('asks signed-out visitors to sign in and loads nothing', () => {
    const f = mount(null)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account')
    expect(f.calls).toHaveLength(0)
  })

  it('tells an ordinary account it has no access and does not call the admin API', async () => {
    const f = mount(plain)
    expect(await screen.findByRole('alert')).toHaveTextContent('not an administrator')
    expect(f.calls.some((c) => c.url.includes('/admin/'))).toBe(false)
  })

  it('shows totals, every account and every test for an admin', async () => {
    const f = mount(admin)
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument()
    expect(f.calls.filter((c) => c.url.includes('/admin/')).every((c) => c.headers.Authorization === 'Bearer tok')).toBe(true)
    expect(screen.getByText('Protan 1 · Deutan 1 · Tritan 0 · Inconclusive 1', { exact: false })).toBeInTheDocument()
    const accounts = within(screen.getByRole('table', { name: 'All accounts' }))
    expect(accounts.getByText('Protan (red-weak), 0.70')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Calibration tests, newest first' })).getAllByRole('row')).toHaveLength(4)
    expect(screen.getByText('3 from all accounts')).toBeInTheDocument()
  })

  it('filters the tests to one account and back', async () => {
    mount(admin)
    fireEvent.click(await screen.findByRole('button', { name: 'Show tests from alice' }))
    expect(screen.getByText('2 from alice')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Calibration tests, newest first' })).queryByText('bob')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all accounts' }))
    expect(screen.getByText('3 from all accounts')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show tests from -sneaky' })).toBeDisabled()
  })

  it('downloads a CSV of what is shown, with usernames', async () => {
    let text = ''
    const create = vi.fn((b: Blob) => {
      void b.text().then((t) => (text = t))
      return 'blob:x'
    })
    vi.stubGlobal('URL', { ...URL, createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    try {
      mount(admin)
      fireEvent.click(await screen.findByRole('button', { name: 'Show tests from alice' }))
      fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
      await waitFor(() => expect(text).not.toBe(''))
      const lines = text.trim().split('\n')
      expect(lines[0].startsWith('username,taken_at')).toBe(true)
      expect(lines).toHaveLength(3)
      expect(lines.slice(1).every((l) => l.startsWith('alice,'))).toBe(true)
      expect(click).toHaveBeenCalled()
    } finally {
      click.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('shows the server message if the admin API refuses', async () => {
    mount(admin, () => json(403, { error: { message: 'This page is for administrators.' } }))
    expect(await screen.findByRole('alert')).toHaveTextContent('for administrators')
  })

  it('says so when the server cannot be reached', async () => {
    mount(admin, () => Promise.reject(new TypeError('down')))
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be reached')
  })

  it('shows empty states', async () => {
    mount(admin, (c) => json(200, c.url.endsWith('/users') ? { users: [] } : { records: [] }))
    expect(await screen.findByText('No accounts yet.')).toBeInTheDocument()
    expect(screen.getByText('No tests recorded yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download CSV' })).not.toBeInTheDocument()
  })
})
