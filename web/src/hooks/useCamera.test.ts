import { act, renderHook, waitFor } from '@testing-library/react'
import { FakeCameraSource } from '../camera/CameraSource'
import { buildConstraints, classifyCameraError, useCamera } from './useCamera'

const noDevices = async () => []
const twoDevices = async () => [
  { deviceId: 'a', label: 'Cam A' },
  { deviceId: 'b', label: 'Cam B' },
]

describe('classifyCameraError', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'no-camera'],
    ['NotReadableError', 'error'],
    ['NotSupportedError', 'error'],
  ])('%s -> %s', (name, expected) => {
    expect(classifyCameraError(new DOMException('x', name))).toBe(expected)
  })
  it('handles non-error values', () => {
    expect(classifyCameraError(undefined)).toBe('error')
    expect(classifyCameraError('boom')).toBe('error')
  })
})

describe('buildConstraints', () => {
  it('asks for ideal 1280x720 and user-facing camera by default', () => {
    expect(buildConstraints()).toEqual({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' },
      audio: false,
    })
  })
  it('uses an exact deviceId instead of facingMode when given', () => {
    const c = buildConstraints('abc')
    expect(c.video).toMatchObject({ deviceId: { exact: 'abc' } })
    expect(c.video).not.toHaveProperty('facingMode')
  })
})

describe('useCamera', () => {
  it('starts idle with recovery text', () => {
    const { result } = renderHook(() => useCamera(new FakeCameraSource(), noDevices))
    expect(result.current.state).toBe('idle')
    expect(result.current.message).toMatch(/Start camera/)
  })

  it('goes requesting -> streaming and lists devices', async () => {
    const source = new FakeCameraSource({ delayMs: 5 })
    const { result } = renderHook(() => useCamera(source, twoDevices))
    act(() => { void result.current.start() })
    expect(result.current.state).toBe('requesting')
    await waitFor(() => expect(result.current.state).toBe('streaming'))
    expect(result.current.stream).not.toBeNull()
    await waitFor(() => expect(result.current.devices).toHaveLength(2))
  })

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'no-camera'],
    ['AbortError', 'error'],
  ])('maps %s to %s with recovery text', async (name, expected) => {
    const { result } = renderHook(() => useCamera(new FakeCameraSource({ failWith: name }), noDevices))
    await act(async () => { await result.current.start() })
    expect(result.current.state).toBe(expected)
    expect(result.current.message.length).toBeGreaterThan(10)
    expect(result.current.stream).toBeNull()
  })

  it('stop() returns to idle and stops the source', async () => {
    const source = new FakeCameraSource()
    const { result } = renderHook(() => useCamera(source, noDevices))
    await act(async () => { await result.current.start() })
    act(() => result.current.stop())
    expect(result.current.state).toBe('idle')
    expect(source.stopCount).toBe(1)
  })

  it('stops the camera on unmount', async () => {
    const source = new FakeCameraSource()
    const { result, unmount } = renderHook(() => useCamera(source, noDevices))
    await act(async () => { await result.current.start() })
    unmount()
    expect(source.stopCount).toBeGreaterThanOrEqual(1)
  })

  it('selecting a device while streaming restarts with that deviceId', async () => {
    const source = new FakeCameraSource()
    const { result } = renderHook(() => useCamera(source, twoDevices))
    await act(async () => { await result.current.start() })
    await act(async () => { await result.current.selectDevice('b') })
    expect(source.startCount).toBe(2)
    expect(source.lastConstraints?.video).toMatchObject({ deviceId: { exact: 'b' } })
    expect(result.current.deviceId).toBe('b')
  })

  it('ignores a stale start that resolves after stop()', async () => {
    const source = new FakeCameraSource({ delayMs: 20 })
    const { result } = renderHook(() => useCamera(source, noDevices))
    act(() => { void result.current.start() })
    act(() => result.current.stop())
    await new Promise((r) => setTimeout(r, 40))
    expect(result.current.state).toBe('idle')
    expect(result.current.stream).toBeNull()
  })
})
