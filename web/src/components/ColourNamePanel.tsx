import type { ColourReading } from '../hooks/useColourNaming'
import GlassPanel from './GlassPanel'

interface Props {
  reading: ColourReading
  namingOn: boolean
  onNamingChange: (on: boolean) => void
  speechSupported: boolean
  speechOn: boolean
  onSpeechChange: (on: boolean) => void
  muted: boolean
  onMutedChange: (m: boolean) => void
  streaming: boolean
}

export default function ColourNamePanel(p: Props) {
  const { label, swatch } = p.reading
  return (
    <GlassPanel className="p-5">
      <h2 className="text-xl">Colour naming</h2>
      <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={p.namingOn} onChange={(e) => p.onNamingChange(e.target.checked)} />
        Name the colour under the reticle
      </label>

      {p.namingOn && (
        <div className="mt-3 flex items-center gap-4">
          <span
            aria-hidden="true"
            className="size-14 shrink-0 rounded-xl border-2 border-white/60"
            style={{ background: swatch ? `rgb(${swatch[0]} ${swatch[1]} ${swatch[2]})` : 'transparent' }}
          />
          <p aria-live="polite" aria-atomic="true" className="font-display text-4xl leading-none">
            {label ?? (p.streaming ? 'Measuring' : 'Camera off')}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={p.speechOn}
          disabled={!p.speechSupported || !p.namingOn}
          onClick={() => p.onSpeechChange(!p.speechOn)}
        >
          {p.speechOn ? 'Stop speaking names' : 'Speak colour names'}
        </button>
        {p.speechOn && (
          <button type="button" className="btn btn-secondary" aria-pressed={p.muted} onClick={() => p.onMutedChange(!p.muted)}>
            {p.muted ? 'Unmute' : 'Mute'}
          </button>
        )}
      </div>
      {!p.speechSupported && <p className="mt-3 text-sm text-muted">Speech is not available in this browser. The name still appears as text.</p>}
      <p className="mt-3 text-sm text-muted">
        The name comes from the original camera image, not the recoloured one. Light, shadows and the webcam can change it.
      </p>
    </GlassPanel>
  )
}
