import { act, render } from '@testing-library/react'
import { createRef } from 'react'
import { DEFAULT_UNIFORMS } from '../render/VideoRenderer'
import LiveStage from './LiveStage'

const h = vi.hoisted(() => {
  const instances: Array<Record<string, ReturnType<typeof vi.fn> | { value: number }>> = []
  return { instances }
})
vi.mock('../render/VideoRenderer', async (orig) => {
  const actual = await orig<typeof import('../render/VideoRenderer')>()
  return {
    ...actual,
    VideoRenderer: class {
      fps = { value: 27 }
      start = vi.fn()
      dispose = vi.fn()
      setMirror = vi.fn()
      setUniforms = vi.fn()
      constructor() {
        h.instances.push(this as unknown as Record<string, ReturnType<typeof vi.fn>>)
      }
    },
  }
})

beforeEach(() => {
  h.instances.length = 0
  vi.useFakeTimers()
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve())
})
afterEach(() => vi.useRealTimers())

const props = () => ({ stream: null, mirror: true, uniforms: DEFAULT_UNIFORMS, onFps: vi.fn(), videoRef: createRef<HTMLVideoElement>() })

describe('LiveStage', () => {
  it('creates and starts a renderer, and disposes it on unmount', () => {
    const p = props()
    const { unmount } = render(<LiveStage {...p} />)
    expect(h.instances).toHaveLength(1)
    expect(h.instances[0].start).toHaveBeenCalled()
    unmount()
    expect(h.instances[0].dispose).toHaveBeenCalled()
  })
  it('reports the frame rate twice a second', () => {
    const p = props()
    render(<LiveStage {...p} />)
    act(() => void vi.advanceTimersByTime(1000))
    expect(p.onFps).toHaveBeenCalledWith(27)
    expect(p.onFps.mock.calls.length).toBe(2)
  })
  it('passes mirror and uniforms changes to the renderer', () => {
    const p = props()
    const { rerender } = render(<LiveStage {...p} />)
    const next = { ...DEFAULT_UNIFORMS, exposure: 1 }
    rerender(<LiveStage {...p} mirror={false} uniforms={next} />)
    expect(h.instances[0].setMirror).toHaveBeenLastCalledWith(false)
    expect(h.instances[0].setUniforms).toHaveBeenLastCalledWith(next)
  })
  it('attaches the stream to the video and plays it', () => {
    const p = props()
    const stream = {} as MediaStream
    const { rerender } = render(<LiveStage {...p} />)
    rerender(<LiveStage {...p} stream={stream} />)
    expect(p.videoRef.current?.srcObject).toBe(stream)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
  })
  it('labels the canvas for screen readers', () => {
    const { getByRole } = render(<LiveStage {...props()} />)
    expect(getByRole('img', { name: /Live camera view/ })).toBeInTheDocument()
  })
})
