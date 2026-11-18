import { fireEvent, render, screen } from '@testing-library/react'
import { CHART_H, CHART_W } from '../demo/chart'
import BeforeAfterDemo from './BeforeAfterDemo'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('BeforeAfterDemo', () => {
  it('shows both charts with descriptions and switches the simulated type', () => {
    render(<BeforeAfterDemo />)
    expect(screen.getAllByRole('img')).toHaveLength(2)
    const [deutan, protan] = screen.getAllByRole('radio')
    expect(deutan).toBeChecked()
    fireEvent.click(protan)
    expect(protan).toBeChecked()
    expect(screen.getAllByText(/as seen with/i).length).toBeGreaterThanOrEqual(2)
  })
  it('paints the original and corrected chart when a 2D canvas exists', () => {
    const putImageData = vi.fn()
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      lineJoin: '',
      lineCap: '',
      font: '',
      textBaseline: '',
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(),
      fillText: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(CHART_W * CHART_H * 4) })),
      putImageData,
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    vi.stubGlobal(
      'ImageData',
      class {
        data: Uint8ClampedArray
        width: number
        height: number
        constructor(data: Uint8ClampedArray, width: number, height: number) {
          this.data = data
          this.width = width
          this.height = height
        }
      },
    )
    render(<BeforeAfterDemo />)
    expect(putImageData).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getAllByRole('radio')[2])
    expect(putImageData).toHaveBeenCalledTimes(4)
  })
})
