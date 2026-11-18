import { fireEvent, render, screen } from '@testing-library/react'
import LightingPanel, { NEUTRAL_LIGHTING_STATE, type LightingState } from './LightingPanel'

const setup = (value: LightingState = NEUTRAL_LIGHTING_STATE) => {
  const onChange = vi.fn()
  render(<LightingPanel value={value} onChange={onChange} />)
  return onChange
}

describe('LightingPanel', () => {
  it('shows the current values with units', () => {
    setup({ exposure: 0.5, contrast: 1.25, auto: false })
    expect(screen.getByText('+0.50 stops')).toBeInTheDocument()
    expect(screen.getByText('1.25')).toBeInTheDocument()
  })
  it('reports brightness and contrast changes', () => {
    const onChange = setup()
    fireEvent.change(screen.getByLabelText(/Brightness/), { target: { value: '1.5' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...NEUTRAL_LIGHTING_STATE, exposure: 1.5 })
    fireEvent.change(screen.getByLabelText(/Contrast/), { target: { value: '1.2' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...NEUTRAL_LIGHTING_STATE, contrast: 1.2 })
  })
  it('auto brightness locks the brightness slider', () => {
    const onChange = setup()
    fireEvent.click(screen.getByLabelText('Auto brightness'))
    expect(onChange).toHaveBeenLastCalledWith({ ...NEUTRAL_LIGHTING_STATE, auto: true })
  })
  it('disables the brightness slider while auto is on', () => {
    setup({ ...NEUTRAL_LIGHTING_STATE, auto: true })
    expect(screen.getByLabelText(/Brightness/)).toBeDisabled()
  })
  it('reset is disabled at neutral, and restores neutral otherwise', () => {
    const { unmount } = render(<LightingPanel value={NEUTRAL_LIGHTING_STATE} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Reset lighting' })).toBeDisabled()
    unmount()
    const onChange = setup({ exposure: 1, contrast: 1.3, auto: true })
    fireEvent.click(screen.getByRole('button', { name: 'Reset lighting' }))
    expect(onChange).toHaveBeenCalledWith(NEUTRAL_LIGHTING_STATE)
  })
})
