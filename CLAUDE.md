# ChromaAssist v2 (read this every session)
Goal: a browser app. Webcam video -> real-time recolour for the user's colour
vision deficiency (CVD) type and severity -> smooth processed video on screen.
It is ASSISTIVE only. Never claim it cures, corrects, diagnoses or lets users
"see colours". Show a "not a medical device or diagnosis" notice.

Novelty (be honest in all copy): (1) adaptive staircase calibration giving type
+ numeric severity, (2) personalised GPU recolouring driven by that severity,
(3) colour naming + speech at a reticle, all in the browser; frames never leave
the device. The severity is a relative screening estimate, not a diagnosis.

Stack: web/ = Vite + React + TypeScript (strict, no "any") + Tailwind +
react-router. Recolouring runs in a WebGL fragment shader. server/ = Node +
Express + TypeScript + SQLite (built-in node:sqlite) + zod. Tests: Vitest (+ supertest).
CI: GitHub Actions. npm workspaces at the root.

OOAD (keep these names): interfaces CameraSource, SpeechOutput,
ProfileRepository, each with a real and a fake/in-memory implementation.
Classes: Recolourer, ColourDetector, CalibrationSession, AppController
(states Idle, Calibration, ProfileSaved, SelectMode, Streaming). Pure logic
lives in plain TS modules, separate from React components, so it is testable.

Rules: small commits with conventional messages; ask before adding any
dependency; reply with the code plus a 3-line summary, no long explanations;
never invent numbers, sources or results; if unsure about a constant or a
matrix value, say so instead of guessing; list what you could not test.
Definition of done for each step: it builds, lints, tests pass, and I can see
it work in the browser.
