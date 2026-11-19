import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthClient } from '../auth/AuthClient'
import { AuthProvider } from '../auth/AuthContext'
import { SESSION_STORAGE_KEY, setActiveSession } from '../auth/activeSession'
import { fakeFetch, json } from '../test/fakes'
import AccountPage from './AccountPage'

const session = { token: 'tok', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }

function mount(handler: Parameters<typeof fakeFetch>[0], stored = false) {
  if (stored) window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  const f = fakeFetch(handler)
  render(
    <MemoryRouter>
      <AuthProvider client={new AuthClient('http://api', f.fetchFn)}>
        <AccountPage />
      </AuthProvider>
    </MemoryRouter>,
  )
  return f
}

const fill = (user: string, pw: string) => {
  fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: user } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: pw } })
}

beforeEach(() => {
  window.localStorage.clear()
  setActiveSession(null)
})

describe('AccountPage', () => {
  it('signed out: signs in with username and password', async () => {
    const f = mount(() => json(200, session))
    fill(' bhavya ', 'long enough pw')
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in' }).at(-1) as HTMLElement)
    await waitFor(() => expect(screen.getByText(/Signed in as/)).toBeInTheDocument())
    expect(f.calls[0].body).toEqual({ username: 'bhavya', password: 'long enough pw' }) // trimmed
    expect(screen.getByRole('link', { name: 'Open recorded data' })).toHaveAttribute('href', '/records')
  })

  it('shows the server message when sign-in fails', async () => {
    mount(() => json(401, { error: { message: 'Wrong username or password.' } }))
    fill('bhavya', 'wrong password')
    fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.')
  })

  it('create account mode registers and shows the rules', async () => {
    const f = mount(() => json(201, session))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText(/At least 8 characters/)).toBeInTheDocument()
    fill('bhavya', 'long enough pw')
    fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
    await waitFor(() => expect(screen.getByText(/Signed in as/)).toBeInTheDocument())
    expect(f.calls[0].url).toBe('http://api/api/auth/register')
  })

  it('says so when the server cannot be reached', async () => {
    render(
      <MemoryRouter>
        <AuthProvider client={new AuthClient('http://api', () => Promise.reject(new TypeError('down')))}>
          <AccountPage />
        </AuthProvider>
      </MemoryRouter>,
    )
    fill('bhavya', 'long enough pw')
    fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be reached/)
  })

  it('shows a checking message while a stored session is verified, then the signed-in view', async () => {
    mount(() => json(200, { user: session.user }), true)
    expect(screen.getByText(/Checking your session/)).toBeInTheDocument()
    expect(await screen.findByText(/Signed in as/)).toBeInTheDocument()
  })

  it('signs out', async () => {
    mount(() => json(200, { user: session.user }), true)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('button', { name: 'Create account' })).toBeInTheDocument()
  })

  it('deleting the account takes two steps', async () => {
    const f = mount((c) => (c.method === 'DELETE' ? json(204) : json(200, { user: session.user })), true)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('button', { name: 'Delete this account' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete this account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument())
    expect(f.calls.some((c) => c.method === 'DELETE')).toBe(true)
  })

  it('shows an error if the account could not be deleted', async () => {
    mount((c) => (c.method === 'DELETE' ? json(403, { error: { message: 'Not allowed.' } }) : json(200, { user: session.user })), true)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }))
    expect(await screen.findByRole('alert', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getByText('Not allowed.')).toBeInTheDocument()
  })

  it('shows a generic message for unexpected errors', async () => {
    const boom = new AuthClient('http://api', fakeFetch(() => json(200, {})).fetchFn)
    vi.spyOn(boom, 'login').mockRejectedValue(new Error('weird'))
    render(
      <MemoryRouter>
        <AuthProvider client={boom}>
          <AccountPage />
        </AuthProvider>
      </MemoryRouter>,
    )
    fill('bhavya', 'long enough pw')
    fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })

  describe('email', () => {
    const withMail = { ...session.user, email: 'b@example.com', emailVerified: false, isAdmin: false }

    it('sign-up sends the optional email', async () => {
      const f = mount(() => json(201, session))
      fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
      fill('bhavya', 'long enough pw')
      fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: ' b@example.com ' } })
      fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
      await waitFor(() => expect(screen.getByText(/Signed in as/)).toBeInTheDocument())
      expect(f.calls[0].body).toEqual({ username: 'bhavya', password: 'long enough pw', email: 'b@example.com' })
    })

    it('sign-in field accepts an email address', async () => {
      const f = mount(() => json(200, session))
      expect(screen.getByLabelText('Username or email')).toBeInTheDocument()
      fill('b@example.com', 'long enough pw')
      fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
      await waitFor(() => expect(screen.getByText(/Signed in as/)).toBeInTheDocument())
      expect(f.calls[0].body).toEqual({ username: 'b@example.com', password: 'long enough pw' })
    })

    it('forgot password asks for an email and gives the same answer either way', async () => {
      const f = mount(() => json(200, { ok: true }))
      fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
      fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'b@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
      expect(await screen.findByRole('status')).toHaveTextContent('If that address belongs to a confirmed account')
      expect(f.calls[0].url).toBe('http://api/api/auth/forgot-password')
      fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
      expect(screen.getByLabelText('Username or email')).toBeInTheDocument()
    })

    it('adds an email to a signed-in account and says to confirm it', async () => {
      const f = mount((c) => (c.method === 'PUT' ? json(200, { user: withMail, mailSent: true }) : json(200, { user: session.user })), true)
      fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'b@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add email' }))
      expect(await screen.findByText(/Open the link we sent/)).toBeInTheDocument()
      expect(screen.getByText('(not confirmed yet)')).toBeInTheDocument()
      expect(f.calls.find((c) => c.method === 'PUT')?.body).toEqual({ email: 'b@example.com' })
    })

    it('warns when the confirmation mail could not be sent', async () => {
      mount((c) => (c.method === 'PUT' ? json(200, { user: withMail, mailSent: false }) : json(200, { user: session.user })), true)
      fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'b@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add email' }))
      expect(await screen.findByText(/could not be sent/)).toBeInTheDocument()
    })

    it('resends the confirmation, then removes the email', async () => {
      const f = mount((c) => {
        if (c.method === 'DELETE' && c.url.endsWith('/me/email')) return json(204)
        if (c.url.endsWith('/resend')) return json(200, { mailSent: true })
        return json(200, { user: withMail })
      }, true)
      fireEvent.click(await screen.findByRole('button', { name: 'Resend confirmation' }))
      expect(await screen.findByText('Confirmation mail sent.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Remove email' }))
      expect(await screen.findByText('Email address removed.')).toBeInTheDocument()
      expect(screen.getByText(/No email on this account/)).toBeInTheDocument()
      expect(f.calls.some((c) => c.url.endsWith('/resend'))).toBe(true)
    })

    it('shows a confirmed address without a resend button, and the server error when taken', async () => {
      mount((c) => (c.method === 'PUT' ? json(409, { error: { message: 'That email is already used.' } }) : json(200, { user: { ...withMail, emailVerified: true, isAdmin: false } })), true)
      expect(await screen.findByText('(confirmed)')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Resend confirmation' })).not.toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('New email address'), { target: { value: 'x@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Change email' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('already used')
    })
  })

  it('tells the user what was added from this device after signing in', async () => {
    const { LocalRecordRepository } = await import('../records/RecordRepository')
    const { newRecord } = await import('../test/fakes')
    await new LocalRecordRepository('guest', window.localStorage).add(newRecord())
    await new LocalRecordRepository('guest', window.localStorage).add(newRecord({ trials: 71 }))
    vi.stubEnv('VITE_API_URL', 'http://api')
    try {
      const f = mount((c) => (c.url.endsWith('/api/records') && c.method === 'POST' ? json(201, { ...(c.body as object), id: 'r1' }) : json(200, session)))
      // The record repository uses the global fetch, so route it through the same recorder.
      vi.stubGlobal('fetch', (url: string, init?: RequestInit) => f.fetchFn(url, init))
      fill('bhavya', 'long enough pw')
      fireEvent.submit(screen.getByLabelText(/^Username/).closest('form') as HTMLFormElement)
      expect(await screen.findByText(/Added 2 tests from this device/)).toBeInTheDocument()
      expect(f.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/api/records'))).toHaveLength(2)
      expect(await new LocalRecordRepository('guest', window.localStorage).list()).toEqual([])
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
      expect(screen.queryByText(/Added 2 tests/)).not.toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })
})
