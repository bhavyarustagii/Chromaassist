import { fireEvent, render, screen } from '@testing-library/react'
import ControlsPanel, { type ControlsState } from './ControlsPanel'

const base: ControlsState = { type: 'deutan', severity: 0.7, strength: 1, split: 0.5, simulateView: false }

function setup() {
  const onChange = vi.fn()
  render(<ControlsPanel value={base} onChange={onChange} />)
  return onChange
}

describe('ControlsPanel', () => {
  it('shows the current type and slider values', () => {
    setup()
    expect(screen.getByLabelText('Deficiency type')).toHaveValue('deutan')
    expect(screen.getByLabelText(/^Severity/)).toHaveValue('0.7')
  })
  it('changes the type', () => {
    const onChange = setup()
    fireEvent.change(screen.getByLabelText('Deficiency type'), { target: { value: 'tritan' } })
    expect(onChange).toHaveBeenCalledWith({ ...base, type: 'tritan' })
  })
  it('changes severity, strength and split', () => {
    const onChange = setup()
    fireEvent.change(screen.getByLabelText(/^Severity/), { target: { value: '0.2' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...base, severity: 0.2 })
    fireEvent.change(screen.getByLabelText(/Correction strength/), { target: { value: '0.4' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...base, strength: 0.4 })
    fireEvent.change(screen.getByLabelText(/Split/), { target: { value: '0.9' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...base, split: 0.9 })
  })
  it('toggles the simulated view', () => {
    const onChange = setup()
    fireEvent.click(screen.getByLabelText(/Simulate view/))
    expect(onChange).toHaveBeenCalledWith({ ...base, simulateView: true })
  })
})
