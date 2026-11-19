# ChromaAssist API

Small Express + SQLite service. It stores anonymous colour-vision profiles, and optional user accounts (username and password) with a saved profile and a history of calibration tests. Everything lives in one SQLite file (`DATABASE_PATH`), so it is still there after the server or the app is closed. Keep that file on a persistent disk when you deploy.

## Run

```
cp .env.example .env
npm run dev -w server      # http://localhost:3001, restarts on change
npm test -w server
npm run build -w server && npm run start -w server
```

## Endpoints

| Method | Path | Auth | Result |
|---|---|---|---|
| GET | `/api/health` | none | `200 {status:"ok"}` |
| POST | `/api/profiles` | none | `201 {id, editToken}` for body `{type, severity, method}` |
| GET | `/api/profiles/:id` | none | `200` profile (never the token) |
| PUT | `/api/profiles/:id` | `x-edit-token` | `200` updated profile |
| DELETE | `/api/profiles/:id` | `x-edit-token` | `204` |

### Accounts, profile and records

Sign in returns a session token. Send it as `Authorization: Bearer <token>`. Sessions last `SESSION_DAYS` (default 30).

| Method | Path | Auth | Result |
|---|---|---|---|
| POST | `/api/auth/register` | none | `201 {token, user}` for `{username, password, email?}`. An email gets a confirmation mail |
| POST | `/api/auth/login` | none | `200 {token, user}`. The `username` field may hold the username or the email |
| POST | `/api/auth/verify-email` | none | `200`, body `{token}` from the mailed link (valid 24 hours, one use) |
| POST | `/api/auth/forgot-password` | none | `200 {ok:true}` for `{email}`, the same answer whether or not the address exists. A link is mailed only for a confirmed address |
| POST | `/api/auth/reset-password` | none | `200`, body `{token, password}` (link valid 1 hour, one use). Signs the account out everywhere |
| PUT / DELETE | `/api/me/email` | Bearer | Add or change the email (it becomes unconfirmed and a mail is sent), or remove it |
| POST | `/api/me/email/resend` | Bearer | New confirmation link for an unconfirmed email |
| POST | `/api/auth/logout` | Bearer | `204` |
| GET | `/api/auth/me` | Bearer | `200 {user}` |
| DELETE | `/api/auth/me` | Bearer | `204`, deletes the account, its profile and records |
| GET / PUT / DELETE | `/api/me/profile` | Bearer | the account's profile `{type, severity, method}` |
| GET | `/api/records` | Bearer | `200 {records}`, newest first |
| POST | `/api/records` | Bearer | `201` record: `{status, type, severity, thresholds{L,M,S}, severities{L,M,S}, trials, durationSec?, takenAt?}` |
| DELETE | `/api/records/:id` | Bearer | `204` |
| DELETE | `/api/records` | Bearer | `204`, clears the user's records |

Usernames are 3 to 24 characters (letters, numbers, dot, dash, underscore) and are unique ignoring case. Passwords are 8 to 128 characters and are stored only as a salted scrypt hash. Sign-in and sign-up have their own rate limit (`AUTH_RATE_LIMIT_MAX` per window). A wrong username and a wrong password give the same answer. Extra error codes: `username_taken` 409, `invalid_credentials` 401, `auth_required` 401.

`user` is `{id, username, email, emailVerified, isAdmin}`.

**Admin (read-only).** Accounts whose username is in `ADMIN_USERNAMES` (case-insensitive) have `isAdmin: true`. The role comes only from this server setting, never from a request.

| Method | Path | Auth | Result |
|---|---|---|---|
| GET | `/api/admin/users` | Admin | every account with profile, test count and last test. No emails or password data |
| GET | `/api/admin/records` | Admin | test records from all accounts, newest first, each with `userId` and `username`. `?userId=<uuid>` filters to one account |

Others get `403 admin_only`. There is no admin route that edits or deletes data. Register the admin account yourself right after deploying, so nobody else can take that username first.
 Extra codes: `email_taken` 409, `invalid_token` 400, `no_email` 400. A mail that cannot be sent never fails the request; the answer carries `mailSent: false` and the error goes to the server log.

Mail: set `RESEND_API_KEY` and `MAIL_FROM` to send through Resend over HTTPS (no SMTP ports needed). With no key the server prints each mail, including its link, to the log, which is what you want on a laptop. `APP_URL` must be the public web address, because links point there (`/verify-email?token=` and `/reset-password?token=`). Link tokens are stored only as hashes. Resend's test sender (`onboarding@resend.dev`) can only mail the account owner; verify your own domain to mail anyone.

Account limits: an account with no email cannot recover a lost password. Session tokens are kept in the browser's localStorage, so the XSS and plain-HTTP cautions below apply to them too.

`type`: protan, deutan, tritan, normal. `severity`: number 0 to 1. `method`: calibration or manual. Unknown fields are rejected.

Errors always look like `{"error": {"code", "message", "details?"}}`. Codes: `validation_error` 400, `invalid_json` 400, `token_required` 401 (header missing), `forbidden` 403 (wrong token), `not_found` 404, `payload_too_large` 413, `rate_limited` 429, `internal_error` 500 (generic message, details only in server logs).

## Limitations of anonymous profiles

- The edit token is the only credential. Whoever has it can change or delete the profile. It is shown once, at creation.
- The browser keeps id and token in localStorage. Clearing site data, switching browser or device loses the token, and the server copy can then never be edited or deleted. There is no recovery.
- Any script running on the page origin (for example through an XSS bug) can read the token.
- Profiles are readable by anyone who knows the id. Ids are random UUIDs, so they cannot be guessed, but they are not secret once shared. A profile is only type, severity and method, but it still describes someone's colour vision.
- Over plain HTTP the token can be intercepted, so deploy behind HTTPS.
- Rate limiting is per IP address only. CORS stops other websites in browsers but is not authentication for scripts.
- Abandoned profiles are never deleted automatically.
- Only a SHA-256 hash of the token is stored. A plain hash is fine for a 256-bit random token, but it would not be for a password.
