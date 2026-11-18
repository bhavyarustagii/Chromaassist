import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import GlassPanel from '../components/GlassPanel'
import { useAuth } from '../auth/AuthContext'
import { AuthRequestError } from '../auth/AuthClient'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'

type Mode = 'signIn' | 'signUp' | 'forgot'

function describe(err: unknown): string {
  if (err instanceof AuthRequestError) return err.message
  if (err instanceof ApiUnreachableError) return 'The server cannot be reached right now. Check that it is running, then try again.'
  return 'Something went wrong. Try again.'
}

export default function AccountPage() {
  const auth = useAuth()
  const [mode, setMode] = useState<Mode>('signIn')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (mode === 'forgot') {
        await auth.forgotPassword(email.trim())
        setNotice('If that address belongs to a confirmed account, a reset link is on its way. It works for one hour.')
        return
      }
      if (mode === 'signIn') await auth.signIn(username.trim(), password)
      else await auth.signUp(username.trim(), password, email.trim() || undefined)
      setPassword('')
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      setNotice(await work())
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  const saveEmail = () =>
    run(async () => {
      const sent = await auth.setEmail(email.trim())
      setEmail('')
      return sent
        ? 'Saved. Open the link we sent to confirm this address.'
        : 'Saved, but the confirmation mail could not be sent. Try "Resend confirmation" in a minute.'
    })

  const resend = () =>
    run(async () => ((await auth.resendVerification()) ? 'Confirmation mail sent.' : 'The mail could not be sent right now. Try again in a minute.'))

  const dropEmail = () =>
    run(async () => {
      await auth.removeEmail()
      return 'Email address removed.'
    })

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      await auth.deleteAccount()
      setConfirmDelete(false)
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Account</h1>

      {!auth.available ? (
        <GlassPanel className="mt-6 max-w-2xl p-6 md:p-8">
          <p>
            Accounts need the ChromaAssist server. This copy of the app was built without a server address, so your profile and
            test records stay on this device only.
          </p>
          <p className="mt-3 text-sm text-muted">Set VITE_API_URL to the server address and start the server to turn accounts on.</p>
        </GlassPanel>
      ) : auth.status === 'loading' ? (
        <p className="mt-6 text-muted" role="status">Checking your session…</p>
      ) : auth.status === 'signedIn' && auth.user ? (
        <GlassPanel className="mt-6 max-w-2xl p-6 md:p-8">
          <p className="text-lg">Signed in as <strong>{auth.user.username}</strong>.</p>
          <p className="mt-2 text-muted">Your profile and calibration records are saved to this account and stay after you close the app.</p>
          {auth.imported && (
            <p role="status" className="mt-4 rounded-lg border border-white/20 p-3">
              {auth.imported.records > 0 && <>Added {auth.imported.records} {auth.imported.records === 1 ? 'test' : 'tests'} from this device to your account. </>}
              {auth.imported.profile && <>Your profile from this device is now saved to the account. </>}
              <button type="button" className="underline" onClick={auth.dismissImported}>Dismiss</button>
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/records" className="btn btn-primary">Open recorded data</Link>
            <button type="button" className="btn btn-secondary" onClick={() => void auth.signOut()}>Sign out</button>
          </div>
          <div className="mt-8 border-t border-white/15 pt-5">
            <h2 className="text-xl">Email</h2>
            {auth.user.email ? (
              <p className="mt-2">
                {auth.user.email}{' '}
                <span className="text-muted">{auth.user.emailVerified ? '(confirmed)' : '(not confirmed yet)'}</span>
              </p>
            ) : (
              <p className="mt-2 text-muted">No email on this account. Add one to be able to reset a forgotten password.</p>
            )}
            <form
              className="mt-3 flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void saveEmail()
              }}
            >
              <div className="grid gap-1">
                <label htmlFor="account-email">{auth.user.email ? 'New email address' : 'Email address'}</label>
                <input id="account-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={busy}>{auth.user.email ? 'Change email' : 'Add email'}</button>
            </form>
            {auth.user.email && (
              <div className="mt-3 flex flex-wrap gap-3">
                {!auth.user.emailVerified && (
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void resend()}>Resend confirmation</button>
                )}
                <button type="button" className="text-sm text-muted underline" disabled={busy} onClick={() => void dropEmail()}>Remove email</button>
              </div>
            )}
            {notice && <p role="status" className="mt-3">{notice}</p>}
          </div>
          <div className="mt-8 border-t border-white/15 pt-5">
            {confirmDelete ? (
              <div role="alert">
                <p>This permanently deletes the account, its profile and all its records.</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void remove()}>Yes, delete my account</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Keep it</button>
                </div>
              </div>
            ) : (
              <button type="button" className="text-sm text-muted underline" onClick={() => setConfirmDelete(true)}>Delete this account</button>
            )}
          </div>
          {error && <p role="alert" className="mt-4 text-vermillion">{error}</p>}
        </GlassPanel>
      ) : (
        <GlassPanel className="mt-6 max-w-md p-6 md:p-8">
          <div role="group" aria-label="Sign in or create an account" className="mb-5 flex gap-2">
            <button type="button" className={`btn ${mode !== 'signUp' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={mode === 'signIn' || mode === 'forgot'} onClick={() => switchMode('signIn')}>Sign in</button>
            <button type="button" className={`btn ${mode === 'signUp' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={mode === 'signUp'} onClick={() => switchMode('signUp')}>Create account</button>
          </div>
          <form onSubmit={(e) => void submit(e)} className="grid gap-4">
            {mode === 'forgot' ? (
              <div className="grid gap-1">
                <label htmlFor="account-forgot-email">Email address</label>
                <input id="account-forgot-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} aria-describedby="account-forgot-hint" />
                <span id="account-forgot-hint" className="text-sm text-muted">We only send a link to an address that was confirmed on the account.</span>
              </div>
            ) : (
              <>
                <div className="grid gap-1">
                  <label htmlFor="account-username">{mode === 'signIn' ? 'Username or email' : 'Username'}</label>
                  <input
                    id="account-username"
                    className="field"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                    minLength={3}
                    maxLength={mode === 'signUp' ? 24 : 254}
                    aria-describedby={mode === 'signUp' ? 'account-username-hint' : undefined}
                  />
                  {mode === 'signUp' && <span id="account-username-hint" className="text-sm text-muted">3 to 24 letters, numbers, dots, dashes or underscores.</span>}
                </div>
                {mode === 'signUp' && (
                  <div className="grid gap-1">
                    <label htmlFor="account-signup-email">Email (optional)</label>
                    <input id="account-signup-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} aria-describedby="account-signup-email-hint" />
                    <span id="account-signup-email-hint" className="text-sm text-muted">Lets you reset a forgotten password. We send one mail to confirm it.</span>
                  </div>
                )}
                <div className="grid gap-1">
                  <label htmlFor="account-password">Password</label>
                  <input
                    id="account-password"
                    className="field"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                    required
                    minLength={8}
                    maxLength={128}
                    aria-describedby={mode === 'signUp' ? 'account-password-hint' : undefined}
                  />
                  {mode === 'signUp' && <span id="account-password-hint" className="text-sm text-muted">At least 8 characters. Without an email on the account, a lost password cannot be recovered.</span>}
                </div>
              </>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : mode === 'signUp' ? 'Create account' : 'Send reset link'}
            </button>
            {mode === 'signIn' && (
              <button type="button" className="justify-self-start text-sm text-muted underline" onClick={() => switchMode('forgot')}>Forgot password?</button>
            )}
            {mode === 'forgot' && (
              <button type="button" className="justify-self-start text-sm text-muted underline" onClick={() => switchMode('signIn')}>Back to sign in</button>
            )}
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert" className="text-vermillion">{error}</p>}
          </form>
          <p className="mt-5 text-sm text-muted">
            You can use ChromaAssist without an account. Records are then kept on this device only, and are added to your account when you sign in.
          </p>
        </GlassPanel>
      )}
    </div>
  )
}
