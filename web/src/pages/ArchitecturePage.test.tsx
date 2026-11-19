import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { FLOWS } from '../architecture/flows'
import ArchitecturePage from './ArchitecturePage'

const live = FLOWS[0]
const mount = () => render(<MemoryRouter><ArchitecturePage /></MemoryRouter>)
const detail = () => screen.getByTestId('step-detail')
const goto = (n: number) => fireEvent.change(screen.getByLabelText('Go to step'), { target: { value: String(n) } })

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ArchitecturePage', () => {
  it('starts on the first step of the live flow', () => {
    mount()
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[0].title)
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
  })

  it('steps with Next, Back and Restart', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[1].title)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[0].title)
    goto(5)
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[0].title)
  })

  it('jumps from the step list, the slider and a clicked box', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(live.steps[3].title) }))
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[3].title)
    goto(live.steps.length)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    const target = live.steps[7]
    const box = document.querySelector(`[data-node="${target.node}"]`) as HTMLElement
    fireEvent.click(box)
    const first = live.steps.find((s) => s.node === target.node)!
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(first.title)
    fireEvent.keyDown(document.querySelector(`[data-node="${live.steps[0].node}"]`) as HTMLElement, { key: 'Enter' })
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(live.steps[0].title)
  })

  it('plays forward on a timer and pauses', () => {
    vi.useFakeTimers()
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Play', exact: true }))
    const title = () => within(detail()).getByRole('heading', { level: 2 }).textContent
    act(() => { vi.advanceTimersByTime(3400 * 2 + 200) })
    const moved = title()
    expect(moved).not.toBe(live.steps[0].title)
    fireEvent.click(screen.getByRole('button', { name: 'Pause', exact: true }))
    act(() => { vi.advanceTimersByTime(10000) })
    expect(title()).toBe(moved)
  })

  it('plays faster at 2x and stops at the end', () => {
    vi.useFakeTimers()
    mount()
    fireEvent.change(screen.getByLabelText('Speed'), { target: { value: '2' } })
    goto(live.steps.length - 1)
    fireEvent.click(screen.getByRole('button', { name: 'Play', exact: true }))
    act(() => { vi.advanceTimersByTime(1700 * 3) })
    expect(screen.getByRole('button', { name: 'Play', exact: true })).toBeInTheDocument()
  })

  it('shows the packet at rest when reduced motion is on', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    mount()
    expect(document.querySelector('[data-packet]')).toBeTruthy()
  })

  it('recalculates the pixel trace when the vision type changes', () => {
    mount()
    const pixelStep = live.steps.findIndex((s) => s.panel === 'pixel')
    goto(pixelStep + 1)
    const before = screen.getByRole('table').textContent
    fireEvent.change(screen.getByLabelText(/vision type/i), { target: { value: 'tritan' } })
    expect(screen.getByRole('table').textContent).not.toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Use Green' }))
    fireEvent.click(screen.getByLabelText(/simulate/i))
    fireEvent.change(screen.getByLabelText(/^Severity/), { target: { value: '0.4' } })
    fireEvent.change(screen.getByLabelText(/^Strength/), { target: { value: '0.5' } })
    fireEvent.change(screen.getByLabelText(/^Exposure/), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText(/^Contrast/), { target: { value: '1.2' } })
    expect(screen.getByRole('table').textContent).toMatch(/Brightness and contrast/)
  })

  it('shows the colour naming steps', () => {
    mount()
    const i = live.steps.findIndex((s) => s.panel === 'naming')
    goto(i + 1)
    expect(within(detail()).getByRole('table')).toBeInTheDocument()
  })

  it('runs the staircase demo and redraws it', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Calibration test' }))
    const i = FLOWS[1].steps.findIndex((s) => s.panel === 'staircase')
    goto(i + 1)
    const chart = () => screen.getByRole('img').getAttribute('aria-label')
    const before = chart()
    fireEvent.change(screen.getByLabelText(/true threshold/i), { target: { value: '0.4' } })
    expect(chart()).not.toBe(before)
    fireEvent.click(screen.getByRole('button', { name: /another random draw/i }))
    expect(chart()).toBeTruthy()
  })

  it('switches flows', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Saving data and accounts' }))
    expect(within(detail()).getByRole('heading', { level: 2 }).textContent).toBe(FLOWS[2].steps[0].title)
    expect(screen.getByRole('tab', { name: 'Saving data and accounts' })).toHaveAttribute('aria-selected', 'true')
  })
})
