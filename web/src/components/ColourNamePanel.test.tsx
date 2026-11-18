import { fireEvent, render, screen } from '@testing-library/react'
import ColourNamePanel from './ColourNamePanel'

type Props = Parameters<typeof ColourNamePanel>[0]
const base: Props = {
  reading: { label: null, swatch: null },
  namingOn: true,
  onNamingChange: vi.fn(),
  speechSupported: true,
  speechOn: false,
  onSpeechChange: vi.fn(),
  muted: false,
  onMutedChange: vi.fn(),
  streaming: true,
}
const show = (over: Partial<Props> = {}) => render(<ColourNamePanel {...base} {...over} />)

describe('ColourNamePanel', () => {
  it('shows the colour name and a swatch', () => {
    show({ reading: { label: 'Green', swatch: [10, 160, 20] } })
    expect(screen.getByText('Green')).toBeInTheDocument()
  })
  it('says Measuring while streaming with no label yet, and Camera off otherwise', () => {
    const a = show()
    expect(screen.getByText('Measuring')).toBeInTheDocument()
    a.unmount()
    show({ streaming: false })
    expect(screen.getByText('Camera off')).toBeInTheDocument()
  })
  it('hides the reading when naming is off and disables speech', () => {
    show({ namingOn: false })
    expect(screen.queryByText('Measuring')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speak colour names' })).toBeDisabled()
  })
  it('turns naming on and off', () => {
    const onNamingChange = vi.fn()
    show({ onNamingChange })
    fireEvent.click(screen.getByLabelText(/Name the colour/))
    expect(onNamingChange).toHaveBeenCalledWith(false)
  })
  it('toggles speech, and shows Mute only while speaking', () => {
    const onSpeechChange = vi.fn()
    const a = show({ onSpeechChange })
    expect(screen.queryByRole('button', { name: 'Mute' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Speak colour names' }))
    expect(onSpeechChange).toHaveBeenCalledWith(true)
    a.unmount()
    const onMutedChange = vi.fn()
    show({ speechOn: true, onMutedChange })
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(onMutedChange).toHaveBeenCalledWith(true)
  })
  it('offers Unmute when muted', () => {
    show({ speechOn: true, muted: true })
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument()
  })
  it('explains when speech is not supported', () => {
    show({ speechSupported: false })
    expect(screen.getByText(/Speech is not available/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Speak colour names' })).toBeDisabled()
  })
})
