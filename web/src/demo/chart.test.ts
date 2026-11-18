import { CHART_DESCRIPTION, CHART_H, CHART_LINES, CHART_W, drawChart } from './chart'

function recorder() {
  const calls: Array<[string, unknown[]]> = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, name: string) => (...args: unknown[]) => void calls.push([name, args]),
    set: (_t, name: string, value: unknown) => {
      calls.push([`set:${name}`, [value]])
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, count: (n: string) => calls.filter((c) => c[0] === n).length }
}

describe('drawChart', () => {
  it('paints the background across the whole canvas first', () => {
    const r = recorder()
    drawChart(r.ctx)
    const first = r.calls.find((c) => c[0] === 'fillRect')!
    expect(first[1]).toEqual([0, 0, CHART_W, CHART_H])
  })
  it('draws every line with its own colour and a legend entry with its name', () => {
    const r = recorder()
    drawChart(r.ctx)
    for (const line of CHART_LINES) {
      expect(r.calls.some((c) => c[0] === 'set:strokeStyle' && c[1][0] === line.color)).toBe(true)
      expect(r.calls.some((c) => c[0] === 'fillText' && c[1][0] === `${line.name} line`)).toBe(true)
    }
    expect(r.count('fillText')).toBe(CHART_LINES.length)
  })
  it('draws 6 stops per line as outlined dots', () => {
    const r = recorder()
    drawChart(r.ctx)
    expect(r.count('arc')).toBe(CHART_LINES.length * 6)
  })
  it('is deterministic', () => {
    const a = recorder()
    const b = recorder()
    drawChart(a.ctx)
    drawChart(b.ctx)
    expect(JSON.stringify(a.calls)).toBe(JSON.stringify(b.calls))
  })
  it('has a text description that names all six lines', () => {
    for (const line of CHART_LINES) expect(CHART_DESCRIPTION.toLowerCase()).toContain(line.name.toLowerCase())
  })
})
