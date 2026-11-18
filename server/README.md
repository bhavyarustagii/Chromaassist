# ChromaAssist API

Small Express + SQLite service that stores anonymous colour-vision profiles (type, severity, method). No accounts, no passwords.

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
