import { FakeSpeechOutput, SpeechAnnouncer, SpeechSynthesisOutput, type SynthLike } from './SpeechOutput'

function setup(supported = true) {
  const out = new FakeSpeechOutput(supported)
  out.unlock()
  return { out, a: new SpeechAnnouncer(out, 600) }
}

describe('SpeechAnnouncer debounce', () => {
  it('speaks only after the name has been stable for 600 ms', () => {
    const { out, a } = setup()
    expect(a.update('Red', 0)).toBe(false)
    expect(a.update('Red', 500)).toBe(false)
    expect(a.update('Red', 600)).toBe(true)
    expect(out.spoken).toEqual(['Red'])
  })
  it('does not repeat the same name, and does not speak flicker', () => {
    const { out, a } = setup()
    ;[0, 300, 600, 900, 1200].forEach((t) => a.update('Red', t))
    expect(out.spoken).toEqual(['Red'])
    a.update('Blue', 1300)
    a.update('Green', 1500)
    a.update('Blue', 1700)
    expect(out.spoken).toEqual(['Red'])
  })
  it('speaks a new name once it is stable, and can repeat an earlier name after another', () => {
    const { out, a } = setup()
    ;[0, 600].forEach((t) => a.update('Red', t))
    ;[700, 1300].forEach((t) => a.update('Blue', t))
    ;[1400, 2000].forEach((t) => a.update('Red', t))
    expect(out.spoken).toEqual(['Red', 'Blue', 'Red'])
  })
  it('stays silent while muted and speaks the current name after unmuting', () => {
    const { out, a } = setup()
    out.setMuted(true)
    ;[0, 600, 1200].forEach((t) => a.update('Green', t))
    expect(out.spoken).toEqual([])
    out.setMuted(false)
    a.update('Green', 1300)
    expect(out.spoken).toEqual(['Green'])
  })
  it('does nothing before unlock (no user gesture) or when speech is unsupported', () => {
    const locked = new FakeSpeechOutput(true)
    const a = new SpeechAnnouncer(locked)
    ;[0, 600, 1200].forEach((t) => a.update('Red', t))
    expect(locked.spoken).toEqual([])
    const { out, a: b } = setup(false)
    ;[0, 600, 1200].forEach((t) => b.update('Red', t))
    expect(out.spoken).toEqual([])
  })
  it('reset allows the same name to be spoken again', () => {
    const { out, a } = setup()
    ;[0, 600].forEach((t) => a.update('Red', t))
    a.reset()
    ;[1000, 1600].forEach((t) => a.update('Red', t))
    expect(out.spoken).toEqual(['Red', 'Red'])
  })
})

describe('SpeechSynthesisOutput', () => {
  function makeSynth(initialVoices: SpeechSynthesisVoice[] = []) {
    let voices = initialVoices
    let onVoices: (() => void) | null = null
    const spoken: Array<{ text: string; voice?: unknown; lang?: string; volume?: number }> = []
    const synth: SynthLike = {
      speak: (u) => { spoken.push({ text: u.text, voice: u.voice, lang: u.lang, volume: u.volume }) },
      cancel: () => undefined,
      getVoices: () => voices,
      addEventListener: (_t, l) => { onVoices = l },
    }
    return { synth, spoken, setVoices: (v: SpeechSynthesisVoice[]) => { voices = v; onVoices?.() } }
  }
  const utter = (text: string) => ({ text, voice: null, lang: '', volume: 1 }) as unknown as SpeechSynthesisUtterance
  const voice = (lang: string, local = true) => ({ lang, localService: local, name: lang }) as SpeechSynthesisVoice

  it('does not speak until unlock() is called, then speaks', () => {
    const { synth, spoken } = makeSynth()
    const out = new SpeechSynthesisOutput(synth, utter, 'en-US')
    out.speak('Red')
    expect(spoken).toEqual([])
    out.unlock()
    out.speak('Red')
    expect(spoken.filter((s) => s.text === 'Red')).toHaveLength(1)
  })
  it('picks a matching voice once voices have loaded asynchronously', () => {
    const { synth, spoken, setVoices } = makeSynth([])
    const out = new SpeechSynthesisOutput(synth, utter, 'en-GB')
    out.unlock()
    out.speak('Blue') // voices not loaded yet: still speaks with the default voice
    setVoices([voice('de-DE'), voice('en-US')])
    out.speak('Green')
    const last = spoken[spoken.length - 1]
    expect((last.voice as SpeechSynthesisVoice).lang).toBe('en-US')
  })
  it('mute stops speech, and a missing synth is harmless', () => {
    const { synth, spoken } = makeSynth()
    const out = new SpeechSynthesisOutput(synth, utter, 'en-US')
    out.unlock()
    out.setMuted(true)
    out.speak('Red')
    expect(spoken.filter((s) => s.text === 'Red')).toHaveLength(0)
    const none = new SpeechSynthesisOutput(null, utter, 'en-US')
    expect(none.supported).toBe(false)
    expect(() => { none.unlock(); none.speak('x'); none.setMuted(true) }).not.toThrow()
  })
})
