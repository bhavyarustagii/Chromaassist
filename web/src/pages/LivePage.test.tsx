import { fireEvent, render, screen } from '@testing-library/react'
import LivePage from './LivePage'

const h = vi.hoisted(() => ({
  webgl: true,
  camera: {
    state: 'idle',
    message: 'Camera is off.',
    stream: null as MediaStream | null,
    devices: [] as Array<{ deviceId: string; label: string }>,
    deviceId: undefined as string | undefined,
    errorName: null as string | null,
    start: vi.fn(),
    stop: vi.fn(),
    selectDevice: vi.fn(),
  },
}))

vi.mock('../hooks/useCamera', () => ({ useCamera: () => h.camera }))
vi.mock('../components/LiveStage', () => ({ default: () => <div data-testid="stage" /> }))
vi.mock('../render/FrameBrightness', () => ({ FrameBrightness: class { measure = () => null } }))
vi.mock('../render/VideoRenderer', async (orig) => ({
  ...(await orig<typeof import('../render/VideoRenderer')>()),
  isWebGLSupported: () => h.webgl,
}))

beforeEach(() => {
  h.webgl = true
  Object.assign(h.camera, { state: 'idle', message: 'Camera is off.', stream: null, devices: [], errorName: null })
  h.camera.start.mockReset()
  h.camera.stop.mockReset()
  h.camera.selectDevice.mockReset()
  localStorage.clear()
})

describe('LivePage', () => {
  it('explains when WebGL is missing', () => {
    h.webgl = false
    render(<LivePage />)
    expect(screen.getByRole('alert')).toHaveTextContent(/WebGL is not available/)
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument()
  })

  it('offers to start the camera when it is off', () => {
    render(<LivePage />)
    expect(screen.getByText('Camera is off.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
    expect(h.camera.start).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Colour reticle/ })).not.toBeInTheDocument()
  })

  it('shows failures as an alert with the technical detail', () => {
    Object.assign(h.camera, { state: 'error', message: 'Something went wrong.', errorName: 'NotReadableError' })
    render(<LivePage />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByText(/NotReadableError/)).toBeInTheDocument()
  })

  it('disables the start button while the camera is starting', () => {
    Object.assign(h.camera, { state: 'requesting', message: 'Waiting for permission.' })
    render(<LivePage />)
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeDisabled()
  })

  describe('while streaming', () => {
    beforeEach(() => Object.assign(h.camera, { state: 'streaming', stream: {} as MediaStream }))

    it('shows the reticle and a Stop camera button', () => {
      render(<LivePage />)
      expect(screen.getByRole('button', { name: /Colour reticle/ })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }))
      expect(h.camera.stop).toHaveBeenCalled()
    })

    it('hides the reticle when colour naming is switched off', () => {
      render(<LivePage />)
      fireEvent.click(screen.getByLabelText(/Name the colour/))
      expect(screen.queryByRole('button', { name: /Colour reticle/ })).not.toBeInTheDocument()
    })

    it('O flips between original and recoloured, and ignores typing in text fields', () => {
      render(<LivePage />)
      const split = screen.getByLabelText(/Split/)
      expect(split).toHaveValue('0.5')
      fireEvent.keyDown(window, { key: 'o' })
      expect(split).toHaveValue('1')
      fireEvent.keyDown(window, { key: 'O' })
      expect(split).toHaveValue('0.5')
      fireEvent.keyDown(window, { key: 'o', ctrlKey: true })
      expect(split).toHaveValue('0.5')
      const input = document.createElement('input')
      input.type = 'text'
      document.body.appendChild(input)
      fireEvent.keyDown(input, { key: 'o' })
      expect(split).toHaveValue('0.5')
      input.remove()
    })

    it('lighting controls change and reset', () => {
      render(<LivePage />)
      const reset = screen.getByRole('button', { name: 'Reset lighting' })
      expect(reset).toBeDisabled()
      fireEvent.change(screen.getByLabelText(/Brightness/), { target: { value: '1' } })
      expect(reset).toBeEnabled()
      expect(screen.getByText('+1.00 stops')).toBeInTheDocument()
      fireEvent.click(reset)
      expect(screen.getByText('0.00 stops')).toBeInTheDocument()
    })

    it('auto brightness locks the manual slider', () => {
      render(<LivePage />)
      fireEvent.click(screen.getByLabelText('Auto brightness'))
      expect(screen.getByLabelText(/Brightness/)).toBeDisabled()
    })

    it('uses the type and severity of a saved profile', async () => {
      localStorage.setItem('chromaassist.profile.v1', JSON.stringify({ type: 'protan', severity: 0.4, method: 'calibration', savedAt: '2026-01-01T00:00:00.000Z' }))
      render(<LivePage />)
      expect(await screen.findByDisplayValue(/Protan/i)).toBeInTheDocument()
    })
  })

  it('lets the person pick a camera', () => {
    Object.assign(h.camera, { state: 'streaming', stream: {} as MediaStream, devices: [{ deviceId: 'a', label: 'Cam A' }, { deviceId: 'b', label: 'Cam B' }], deviceId: 'a' })
    render(<LivePage />)
    fireEvent.change(screen.getByLabelText('Device'), { target: { value: 'b' } })
    expect(h.camera.selectDevice).toHaveBeenCalledWith('b')
  })
})
