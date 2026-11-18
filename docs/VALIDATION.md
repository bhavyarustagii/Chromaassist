# Calibration validation

Goal: check that the calibration test reports the right type for each Chrome DevTools vision-deficiency emulation.
These are emulations of how a typical person with that deficiency sees the page. They are not people, so this checks
that the test is internally consistent, not that it is clinically accurate.

## How to run each row

1. Open the app in Chrome and go to `/calibrate`.
2. DevTools (F12), three-dot menu, **More tools**, **Rendering**, then **Emulate a vision deficiency**. Pick the mode.
3. Run the whole test. Copy the type, severity and the three axis thresholds from the result screen.
4. Repeat each mode 3 times (the test is random) and write every run in the notes column.
5. Set the emulation back to "No emulation" when finished.

## Results (fill this in)

| DevTools mode | Expected type | Detected type | Severity | L / M / S thresholds | Notes |
|---|---|---|---|---|---|
| No emulation | normal | | | | |
| Protanopia | protan | | | | |
| Deuteranopia | deutan | | | | |
| Tritanopia | tritan | | | | |
| Achromatopsia | inconclusive, or very high on all axes | | | | |

Also record: screen, browser version, brightness, room lighting, date.

## Constants to tune (all in `web/src/core/calibrationConfig.ts`)

| Constant | What it does | How to tune |
|---|---|---|
| `normalThreshold` (per axis L, M, S) | Threshold at or below which an axis counts as normal (severity 0). S starts higher than L and M because healthy eyes are less sensitive on the blue axis. | Run "No emulation" and real normal-vision testers several times. Set each axis near the typical threshold you measure on that axis. |
| `maxThreshold` (per axis) | Threshold at which severity reaches 1. | Run the three deficiency modes. Set it so the affected axis reaches about 1 while the unaffected axes stay near 0. A Machado-model check suggests the blind axis is only roughly 2 to 3 times less visible than normal, so expect a few times `normalThreshold`, not the ceiling. |
| `normalSeverityCutoff` | If the worst axis severity is below this, report normal. | Raise it if "No emulation" is sometimes reported as a deficiency. Lower it if mild cases are missed. |
| `tritanMargin` | How far S must beat both L and M to be called tritan. | Raise it if protan or deutan runs are sometimes called tritan. |
| `startDelta`, `maxDelta` | Where the staircase starts and its ceiling. | Raise `startDelta` if the first trials are too hard to see. Keep `maxDelta` at 0.4 or lower: larger M changes leave the sRGB gamut. |
| `stepFactor` | Multiplicative step size. | Closer to 1 gives finer but slower estimates. |
| `luminanceJitter` | Random brightness change per patch. | Keep at 0.15 unless a mode can still be solved by brightness alone. |

The current values are untuned first guesses.

## Known limits

- Emulations are colour filters applied by the browser, not real eyes.
- The simulated observer in the unit tests checks the staircase maths only. It says nothing about human accuracy.
- Severity is relative to this screen and these constants. It is not a clinical measure.

## Normal-vision runs (fill this in)

A normal-vision tester was reported as mild tritan with a single shared baseline. Record the L / M / S thresholds of every normal-vision run here, with the screen and brightness, then set `normalThreshold` per axis from them. The S values currently in the config are a provisional 2x guess.

| Tester | Screen / brightness | Run | L | M | S | Reported type |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## Lighting checks (fill this in)

| Scene | Auto brightness | Reticle colour name before | After | Notes |
|---|---|---|---|---|
| Normal room |  |  |  |  |
| Dim room (one lamp) |  |  |  |  |
| Bright window behind subject |  |  |  |  |

The `AUTO_TARGET_LINEAR`, `AUTO_SMOOTHING` and slider limits are in `web/src/core/lighting.ts` and are untuned.
