import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthClient } from '../auth/AuthClient'
import { AuthProvider } from '../auth/AuthContext'
import { setActiveSession } from '../auth/activeSession'
import { fakeFetch, json } from '../test/fakes'
import { ResetPasswordPage, VerifyEmailPage } from './EmailLinkPages'

function mount(ui: React.ReactElement, url: string, handler: Parameters<typeof fakeFetch>[0]) {
  const f = fakeFetch(handler)
  render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider client={new AuthClient('http://api', f.fetchFn)}>{ui}</AuthProvider>
    </MemoryRouter>,
  )
  return f
}

beforeEach(() => {
  window.localStorage.clear()
  setActiveSession(null)
})

describe('VerifyEmailPage', () => {
  it('confirms the address from the link, once', async () => {
    const f = mount(<VerifyEmailPage />, '/verify-email?token=abc', () => json(200, { ok: true }))
    expect(await screen.findByText('Your email address is confirmed.')).toBeInTheDocument()
    expect(f.calls.filter((c) => c.url.endsWith('/verify-email'))).toHaveLength(1)
    expect(f.calls[0].body).toEqual({ token: 'abc' })
  })

  it('shows the server message for an expired link', async () => {
    mount(<VerifyEmailPage />, '/verify-email?token=abc', () => json(400, { error: { message: 'This link is invalid or has expired.' } }))
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or has expired')
  })

  it('explains a link without a code and calls nothing', () => {
    const f = mount(<VerifyEmailPage />, '/verify-email', () => json(200, {}))
    expect(screen.getByRole('alert')).toHaveTextContent('missing its code')
    expect(f.calls).toHaveLength(0)
  })

  it('says when the server cannot be reached', async () => {
    render(
      <MemoryRouter initialEntries={['/verify-email?token=abc']}>
        <AuthProvider client={new AuthClient('http://api', () => Promise.reject(new TypeError('down')))}>
          <VerifyEmailPage />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be reached')
  })
})

describe('ResetPasswordPage', () => {
  it('sets a new password from the link', async () => {
    const f = mount(<ResetPasswordPage />, '/reset-password?token=tok', () => json(200, { ok: true }))
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'brand new password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText(/Your password is changed/)).toBeInTheDocument()
    expect(f.calls[0].body).toEqual({ token: 'tok', password: 'brand new password' })
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/account')
  })

  it('shows why a reset failed and keeps the form', async () => {
    mount(<ResetPasswordPage />, '/reset-password?token=tok', () => json(400, { error: { message: 'This link is invalid or has expired.' } }))
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'brand new password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or has expired')
    expect(screen.getByLabelText('New password')).toBeInTheDocument()
  })

  it('explains a link without a code', () => {
    mount(<ResetPasswordPage />, '/reset-password', () => json(200, {}))
    expect(screen.getByRole('alert')).toHaveTextContent('missing its code')
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('shows a generic message for unexpected errors', async () => {
    const c = new AuthClient('http://api', fakeFetch(() => json(200, {})).fetchFn)
    vi.spyOn(c, 'resetPassword').mockRejectedValue(new Error('weird'))
    render(
      <MemoryRouter initialEntries={['/reset-password?token=tok']}>
        <AuthProvider client={c}>
          <ResetPasswordPage />
        </AuthProvider>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'brand new password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong'))
  })
})
