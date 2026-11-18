import { fireEvent, render, screen } from '@testing-library/react'
import type { RefObject } from 'react'
import Reticle from './Reticle'

beforeAll(() => {
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => true)
})

const container = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 800, height: 450 }) } as unknown as HTMLElement
const containerRef = { current: container } as RefObject<HTMLElement | null>

function setup(videoSize: { w: number; h: number } | null = { w: 1280, h: 720 }) {
  const onChange = vi.fn()
  render(<Reticle containerRef={containerRef} position={{ x: 0.5, y: 0.5 }} onChange={onChange} getVideoSize={() => videoSize} />)
  return { onChange, button: screen.getByRole('button', { name: /Colour reticle/ }) }
}

describe('Reticle', () => {
  it('is placed at its position', () => {
    const { button } = setup()
    expect(button).toHaveStyle({ left: '50%', top: '50%' })
  })
  it('moves with the arrow keys and ignores other keys', () => {
    const { button, onChange } = setup()
    fireEvent.keyDown(button, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].x).toBeGreaterThan(0.5)
    fireEvent.keyDown(button, { key: 'a' })
    expect(onChange).toHaveBeenCalledTimes(1)
  })
  it('moves further with Shift held', () => {
    const { button, onChange } = setup()
    fireEvent.keyDown(button, { key: 'ArrowRight' })
    fireEvent.keyDown(button, { key: 'ArrowRight', shiftKey: true })
    expect(onChange.mock.calls[1][0].x).toBeGreaterThan(onChange.mock.calls[0][0].x)
  })
  it('follows a drag and releases the pointer', () => {
    const { button, onChange } = setup()
    fireEvent.pointerMove(button, { clientX: 300, clientY: 200, pointerId: 1 })
    expect(onChange).not.toHaveBeenCalled() // not dragging yet
    fireEvent.pointerDown(button, { pointerId: 1 })
    fireEvent.pointerMove(button, { clientX: 300, clientY: 200, pointerId: 1 })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].x).toBeCloseTo(0.25, 1)
    fireEvent.pointerUp(button, { pointerId: 1 })
    fireEvent.pointerMove(button, { clientX: 400, clientY: 200, pointerId: 1 })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(Element.prototype.releasePointerCapture).toHaveBeenCalled()
  })
  it('stays inside 0..1 before the first video frame is known', () => {
    const { button, onChange } = setup(null)
    fireEvent.pointerDown(button, { pointerId: 1 })
    fireEvent.pointerMove(button, { clientX: 5000, clientY: -500, pointerId: 1 })
    expect(onChange).toHaveBeenLastCalledWith({ x: 1, y: 0 })
    fireEvent.pointerCancel(button, { pointerId: 1 })
  })
})
