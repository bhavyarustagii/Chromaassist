import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import GlassPanel from '../components/GlassPanel'
import { useAuth } from '../auth/AuthContext'
import { AuthRequestError } from '../auth/AuthClient'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'

type Mode = 'signIn' | 'signUp'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'signIn') await auth.signIn(username.trim(), password)
      else await auth.signUp(username.trim(), password)
      setPassword('')
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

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
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/records" className="btn btn-primary">Open recorded data</Link>
            <button type="button" className="btn btn-secondary" onClick={() => void auth.signOut()}>Sign out</button>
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
            <button type="button" className={`btn ${mode === 'signIn' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={mode === 'signIn'} onClick={() => { setMode('signIn'); setError(null) }}>Sign in</button>
            <button type="button" className={`btn ${mode === 'signUp' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={mode === 'signUp'} onClick={() => { setMode('signUp'); setError(null) }}>Create account</button>
          </div>
          <form onSubmit={(e) => void submit(e)} className="grid gap-4">
            <div className="grid gap-1">
              <label htmlFor="account-username">Username</label>
              <input
                id="account-username"
                className="field"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                minLength={3}
                maxLength={24}
                aria-describedby={mode === 'signUp' ? 'account-username-hint' : undefined}
              />
              {mode === 'signUp' && <span id="account-username-hint" className="text-sm text-muted">3 to 24 letters, numbers, dots, dashes or underscores.</span>}
            </div>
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
              {mode === 'signUp' && <span id="account-password-hint" className="text-sm text-muted">At least 8 characters. We cannot recover a lost password.</span>}
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : 'Create account'}
            </button>
            {error && <p role="alert" className="text-vermillion">{error}</p>}
          </form>
          <p className="mt-5 text-sm text-muted">
            You can use ChromaAssist without an account. Records are then kept on this device only.
          </p>
        </GlassPanel>
      )}
    </div>
  )
}
