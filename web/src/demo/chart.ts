export const CHART_W = 560
export const CHART_H = 340

/** Lines are deliberately colours that are hard to tell apart with red-green or blue-yellow deficiency. */
export const CHART_LINES = [
  { name: 'Red', color: '#d1372f' },
  { name: 'Green', color: '#4e9a3a' },
  { name: 'Orange', color: '#e08a1e' },
  { name: 'Brown', color: '#8a5a2b' },
  { name: 'Olive', color: '#8c9a2b' },
  { name: 'Blue', color: '#2a6fb5' },
] as const

/** Deterministic procedural transit map. Draws onto any 2D context of CHART_W x CHART_H. */
export function drawChart(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#f6f5f0'
  ctx.fillRect(0, 0, CHART_W, CHART_H)

  const stops = 6
  CHART_LINES.forEach((line, i) => {
    const pts: Array<[number, number]> = []
    for (let k = 0; k < stops; k++) {
      const x = 36 + (k * (CHART_W - 72)) / (stops - 1)
      const y = 42 + i * 30 + 26 * Math.sin(k * (0.9 + 0.17 * i) + i * 1.3)
      pts.push([x, y])
    }
    ctx.strokeStyle = line.color
    ctx.lineWidth = 9
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    pts.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#222222'
    ctx.lineWidth = 2
    pts.forEach(([x, y]) => {
      ctx.beginPath()
      ctx.arc(x, y, 5.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  })

  // Legend: each swatch sits next to its text name.
  ctx.font = '15px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  CHART_LINES.forEach((line, i) => {
    const col = i % 3
    const row = Math.floor(i / 3)
    const x = 36 + col * 170
    const y = 268 + row * 32
    ctx.fillStyle = line.color
    ctx.fillRect(x, y - 5, 26, 10)
    ctx.fillStyle = '#222222'
    ctx.fillText(`${line.name} line`, x + 36, y)
  })
}

export const CHART_DESCRIPTION =
  'A transit map with six wavy lines that cross each other: red, green, orange, brown, olive and blue. A legend at the bottom names each line.'
