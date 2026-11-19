# ChromaAssist

[![CI](https://github.com/YOUR-USER/chromaassist-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USER/chromaassist-v2/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A522.13-339933)
![License](https://img.shields.io/badge/license-MIT-blue)

A browser app that recolours a live webcam feed to help people with colour vision deficiency (CVD) tell colours apart.

> **Not a medical device and not a diagnosis.** ChromaAssist is an assistive tool. It does not cure or correct colour blindness, and its calibration test is not a clinical test. See a qualified eye-care professional for diagnosis.

<!-- TODO: add screenshot or demo GIF: docs/demo.gif -->

## Why it matters

Roughly 1 in 12 men and 1 in 200 women have some form of CVD. Everyday tasks such as reading charts, checking whether fruit is ripe or telling wires apart depend on colour. This app shifts hard-to-separate colours into ones the user can distinguish, and can say the colour under a crosshair out loud.

## Features

- **Live recolouring** of the webcam feed on the GPU (WebGL fragment shader), with a split view: original on the left, corrected on the right.
- **Simulation view** to show how the scene looks with the selected deficiency.
- **Adaptive calibration test** (2-down-1-up staircase) that estimates type (protan, deutan, tritan or normal) and severity. Manual selection is available too.
- **Lighting controls**: brightness (in stops), contrast and an auto-brightness mode, applied to the picture and to the colour names, so a dim room is easier to work in. The camera itself is never changed.
- **Colour naming**: point the reticle at something and the app names the colour (12 names) and can speak it.
- **Profiles**: stored on the device by default, and optionally on the API as an anonymous profile with an edit token.
- **How it works page** (`/architecture`): a clickable, playable diagram of the three data flows (live recolouring, calibration, saving and accounts). A packet moves step by step; the live example colours a real pixel using the app's own functions.
- **Privacy**: video frames are processed in the browser and never uploaded. Only `{type, severity, method}` is ever sent, and only if the API is configured.

## Architecture

```mermaid
flowchart LR
  Cam[Webcam] --> CS[CameraSource]
  CS --> VR[VideoRenderer<br/>WebGL shader]
  Rec[Recolourer<br/>matrices] --> VR
  CS --> VS[VideoSampler<br/>median of crop]
  VS --> CD[ColourDetector]
  CD --> SA[SpeechAnnouncer] --> SO[SpeechOutput]
  Cal[CalibrationSession] --> Prof[ProfileRepository]
  Prof --> Rec
  Prof -->|optional| API[(Express API<br/>SQLite)]
```

| Layer | Where | Notes |
|---|---|---|
| Interfaces | `CameraSource`, `SpeechOutput`, `ProfileRepository` | Real and fake implementations, so logic is testable without hardware |
| Core logic | `web/src/core` | `Recolourer`, `ColourDetector`, `CalibrationSession`, `Staircase`, `classify`. No DOM access |
| Rendering | `web/src/render` | WebGL1 renderer, FPS meter, reticle geometry, sampler |
| Profiles | `web/src/profile` | Local, in-memory, API and fallback repositories |
| Server | `server/src` | Express 5, node:sqlite, zod validation, helmet, CORS allowlist, rate limiting |

## Run locally

Requirements: **Node 22.13 or newer** (24 LTS recommended) and Chrome or Edge. No native build tools are needed, because the server uses Node's built-in `node:sqlite`.

```
npm install
npm run dev:all                         # web on :5173 (or the next free port), API on :3001
```

No `.env` files are needed in development: `web/.env.development` points the app at `http://localhost:3001`, and the API accepts any `localhost` port. Without a mail key, confirmation and reset links are printed in the API's terminal.

Web only (no accounts; profiles and records stay on the device): `npm run dev:web`.

## Tests and checks

```
npm run lint
npm run typecheck
npm test
npm run coverage --workspaces --if-present
npm run build
```

Test counts and coverage are measured by CI on every push. The renderer is tested against a fake WebGL context, so shader maths and real-camera behaviour are not proven by the unit tests. Those are checked by hand (see Validation). CI fails if web coverage drops below the floors set in `web/vite.config.ts`.

## Environment variables

| Variable | Where | Meaning |
|---|---|---|
| `VITE_API_URL` | `web/.env` | API base URL. Leave empty for device-only profiles |
| `PORT` | `server/.env` | API port (default 3001) |
| `DATABASE_PATH` | `server/.env` | SQLite file (holds accounts, profiles and test records; keep it on a persistent disk), or `:memory:` |
| `AUTH_RATE_LIMIT_MAX`, `SESSION_DAYS` | `server/.env` | Sign-in attempts per window, and login lifetime in days |
| `ADMIN_USERNAMES` | `server/.env` | Comma-separated usernames that get the read-only **Admin** page (all accounts and tests, CSV export) |
| `APP_URL` | `server/.env` | Public address of the web app. Used to build the links in confirmation and reset mails |
| `RESEND_API_KEY`, `MAIL_FROM` | `server/.env` | Sends mail through Resend. Without a key, mails are printed to the server log instead |
| `CORS_ORIGINS` | `server/.env` | Comma-separated browser origins allowed to call the API |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` | `server/.env` | Requests per IP per window |
| `TRUST_PROXY` | `server/.env` | Number of reverse proxies in front of the server |

## Design decisions

- **GPU recolouring.** A single fragment shader does sRGB to linear, matrix multiply and back, so the cost per frame stays small.
- **Machado et al. (2009) matrices** for simulation. Severity is a linear blend from identity, which is an approximation.
- **Staircase calibration** with luminance jitter, so a patch cannot be solved by brightness alone, and a seeded RNG so tests are reproducible.
- **Frame-rate work**: the renderer uploads a texture only when the camera supplies a new frame, never draws more pixels than the camera sends, precomputes uniforms so a frame allocates nothing, skips the sRGB maths for untouched pixels, and asks the camera for 30 fps. The FPS shown counts real video frames.
- **Median sampling** of a small crop from the original video (not the recoloured one) for stable colour names, with a stability check before anything is spoken.
- **Interfaces at the edges** (camera, speech, storage) so each can be faked in tests.
- **Anonymous profiles**: no accounts. Only a SHA-256 hash of the edit token is stored.
- **`node:sqlite`** instead of a native module, so installs work on Windows without Visual Studio.

## Honest limitations

- The Machado matrices were typed from republished tables and not checked against the paper.
- The tritan shift matrix and all calibration thresholds are untuned first guesses. See `docs/VALIDATION.md`.
- Validation uses Chrome DevTools vision-deficiency emulation, not people with CVD. It shows the test is self-consistent, not clinically accurate.
- Results depend on the screen, brightness and room light. Stimulus colours are built to stay inside the sRGB range, but a poorly set display can still change them.
- Accounts need the server (`VITE_API_URL`). Without it, calibration records stay in this browser only. Password reset needs an email address on the account, so an account made without one cannot recover a lost password. Tests and the profile saved on this device as a guest are added to the account when you sign in.
- `node:sqlite` is marked experimental by Node and prints a warning at start-up.
- Anonymous profiles: whoever holds the edit token can change or delete the profile, and a lost token cannot be recovered.
- Camera access needs HTTPS (or localhost). Chrome and Edge only.
- The `AppController` state machine from the original design is not implemented. Page-level state is handled by the routes and hooks.

## Validation

How the calibration was checked against DevTools emulation, with the results table and the constants that were tuned: [`docs/VALIDATION.md`](docs/VALIDATION.md).

Measured frame rate (the FPS the app shows counts real video frames; each device was measured on the Live view):

| Device | Browser | Camera | App FPS | Notes |
|---|---|---|---|---|
| MacBook Air, Apple M1 | **[FILL: browser and version]** | **[FILL: resolution]** | 30 | Steady at the camera's 30 FPS maximum. **[FILL: lowest value seen]** |
| Windows laptop **[FILL: model, CPU, GL_RENDERER]**, Windows 11 (build 26200) | Chrome 157.0.8103.79, WebGL hardware accelerated | 1280x720 and 640x480 | 9.8 | Camera-limited: the same camera alone, with no app code, also delivers 9.8 FPS at both sizes |

The app keeps up with every frame the camera delivers. A frame rate at the camera's own limit says nothing about spare capacity, so a figure for the app's processing time per frame would still be worth adding.

## Deploy

Short version: the web app on Vercel, the API on a host with a **persistent disk** (Fly.io, Railway, or Render on a paid plan). Free tiers with an ephemeral disk lose every account and record when the server restarts. Step by step, with costs and a checklist: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Roadmap

- Tune constants from real validation runs.
- Real-user testing with people who have CVD.
- `AppController` state machine.
- Per-user accounts with recoverable profiles.

## Licence

MIT, see [`LICENSE`](LICENSE).
