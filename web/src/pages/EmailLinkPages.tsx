import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useEffect } from 'react'
import GlassPanel from '../components/GlassPanel'
import { AuthRequestError } from '../auth/AuthClient'
import { useAuth } from '../auth/AuthContext'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'

const messageFor = (err: unknown): string =>
  err instanceof AuthRequestError
    ? err.message
    : err instanceof ApiUnreachableError
      ? 'The server cannot be reached right now. Try the link again in a moment.'
      : 'Something went wrong. Try the link again.'

/** Opened from the mail we send after an address is added. */
export function VerifyEmailPage() {
  const auth = useAuth()
  const token = useSearchParams()[0].get('token') ?? ''
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed')
  const [message, setMessage] = useState(token ? '' : 'This link is missing its code. Open the link from the mail again.')
  const { verifyEmail } = auth

  useEffect(() => {
    if (!token) return
    let cancelled = false
    verifyEmail(token)
      .then(() => !cancelled && setState('done'))
      .catch((err: unknown) => {
        if (cancelled) return
        setMessage(messageFor(err))
        setState('failed')
      })
    return () => {
      cancelled = true
    }
    // verifyEmail changes when the session changes; the code must only be used once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Confirm email</h1>
      <GlassPanel className="mt-6 max-w-md p-6 md:p-8">
        {state === 'working' && <p role="status">Confirming your address…</p>}
        {state === 'done' && <p role="status">Your email address is confirmed.</p>}
        {state === 'failed' && (
          <p role="alert" className="text-vermillion">
            {message} You can ask for a new link on the Account page.
          </p>
        )}
        <Link to="/account" className="btn btn-secondary mt-5 inline-flex">Go to account</Link>
      </GlassPanel>
    </div>
  )
}

/** Opened from the reset mail. */
export function ResetPasswordPage() {
  const auth = useAuth()
  const token = useSearchParams()[0].get('token') ?? ''
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.resetPassword(token, password)
      setPassword('')
      setDone(true)
    } catch (err) {
      setError(messageFor(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Choose a new password</h1>
      <GlassPanel className="mt-6 max-w-md p-6 md:p-8">
        {!token ? (
          <p role="alert" className="text-vermillion">This link is missing its code. Open the link from the mail again, or ask for a new one on the Account page.</p>
        ) : done ? (
          <>
            <p role="status">Your password is changed. You were signed out everywhere, so sign in with the new one.</p>
            <Link to="/account" className="btn btn-primary mt-5 inline-flex">Go to sign in</Link>
          </>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="grid gap-4">
            <div className="grid gap-1">
              <label htmlFor="reset-password">New password</label>
              <input id="reset-password" className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="reset-password-hint" />
              <span id="reset-password-hint" className="text-sm text-muted">At least 8 characters.</span>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : 'Change password'}</button>
            {error && <p role="alert" className="text-vermillion">{error}</p>}
          </form>
        )}
      </GlassPanel>
    </div>
  )
}
