import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthClient } from '../auth/AuthClient'
import { AuthProvider } from '../auth/AuthContext'
import { SESSION_STORAGE_KEY, setActiveSession } from '../auth/activeSession'
import { fakeFetch, json } from '../test/fakes'
import AccountPage from './AccountPage'

const session = { token: 'tok', user: { id: 'u1', username: 'bhavya' } }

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
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: user } })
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
    fireEvent.submit(screen.getByLabelText('Username').closest('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.')
  })

  it('create account mode registers and shows the rules', async () => {
    const f = mount(() => json(201, session))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText(/At least 8 characters/)).toBeInTheDocument()
    fill('bhavya', 'long enough pw')
    fireEvent.submit(screen.getByLabelText('Username').closest('form') as HTMLFormElement)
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
    fireEvent.submit(screen.getByLabelText('Username').closest('form') as HTMLFormElement)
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
    fireEvent.submit(screen.getByLabelText('Username').closest('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })
})
