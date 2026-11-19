# Deploying ChromaAssist

Two parts, hosted separately:

| Part | What it is | Needs |
|---|---|---|
| Web (`web/`) | Static files | Any static host with HTTPS. Vercel is the easy choice |
| API (`server/`) | Node 22.13+, Express, one SQLite file | A host that keeps a **persistent disk** |

## The one rule

Accounts, profiles and test records all live in one SQLite file (`DATABASE_PATH`). If the host wipes that file, every account is gone. So the API host must mount a volume and `DATABASE_PATH` must point inside it.

Render's free web service has an ephemeral filesystem and also sleeps after about 15 minutes idle. Do not use it for the API if you want data to stay. A persistent disk on Render needs a paid service.

## Suggested setup

1. **Web on Vercel** (free plan is enough for a project).
   - Root directory `web`, build `npm run build`, output `dist`.
   - Environment variable `VITE_API_URL` = the API's public https address, without a trailing slash.
   - `web/vercel.json` already rewrites every path to `index.html`, so `/records`, `/reset-password` and the rest work on refresh.
2. **API on Fly.io or Railway**, with a volume.
   - Root `server`, build `npm run build`, start `npm run start`, Node 22.13 or newer.
   - Mount a volume at, say, `/data` and set `DATABASE_PATH=/data/chromaassist.db`.
   - Run **one instance only**. SQLite is a single file, so two instances would each have their own copy.
3. **Mail through Resend** (HTTPS API, so it works on hosts that block SMTP ports).
   - Make an API key, set `RESEND_API_KEY`.
   - Without your own verified domain, Resend only delivers to your own account address. Verify a domain, then set `MAIL_FROM` to an address on it.
4. **Server environment variables**

   | Variable | Value |
   |---|---|
   | `DATABASE_PATH` | path on the volume |
   | `CORS_ORIGINS` | the web address exactly, e.g. `https://chromaassist.vercel.app` |
   | `APP_URL` | the same web address (mail links point here) |
   | `TRUST_PROXY` | `1` |
   | `RESEND_API_KEY`, `MAIL_FROM` | from step 3 |
   | `ADMIN_USERNAMES` | your own username(s). Register that account first, straight after deploying |

5. Check: open the web address, create an account with an email, open the mailed link, sign in on a second browser, take a test, restart the server, and confirm the record is still there.

## Costs

Prices change. Check each pricing page before you commit.

- **Fly.io**: volumes are billed per GB per month on the size you provision (about $0.15/GB/month when last checked), plus the machine itself.
- **Railway**: a small volume exists on the trial/free plan, and the Hobby plan (about $5/month when last checked) has bigger volumes. Volume storage is also about $0.15/GB/month.
- **Render**: free tier loses data; persistent disks need a paid service from roughly $7/month.

The database for this app is tiny (a few KB per account and per test), so the smallest volume is plenty.

## Admin access and participant data

The Admin page (`/admin`, shown in the menu only for admins) lists every account and every test and exports CSV. It shows usernames, not emails. Because it exposes other people's results, tell participants what is collected and who can see it, and get their agreement before you use the data in the paper. Ask your supervisor or ethics committee if the study needs formal approval.

## Backups

A volume is not a backup. Copy the file now and then: with the server stopped or using SQLite's `.backup` command, since the database runs in WAL mode and a plain copy of `chromaassist.db` alone can miss recent writes. Fly and Railway also offer volume snapshots.

## Before sharing the link

- Everything must be served over HTTPS. Camera access needs it, and the login token sits in the browser's localStorage.
- Set `AUTH_RATE_LIMIT_MAX` low enough for your size; the default is 20 attempts per window per IP.
- Remember what the app is: a screening and assist tool for research. It does not diagnose or treat colour vision deficiency.
