import { NODE_H, NODE_W, type FlowNode } from './flows'

export interface Point {
  x: number
  y: number
}

export interface EdgeGeometry {
  /** SVG path data. */
  d: string
  /** The point a fraction t (0..1) of the way along the arrow. */
  at(t: number): Point
  /** Where the arrow label sits. */
  mid: Point
}

type Bezier = [Point, Point, Point, Point]

function bezierAt([p0, p1, p2, p3]: Bezier, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y }
}

/** A curved arrow from the edge of one box to the edge of another, leaving and arriving straight on. */
export function edgeGeometry(from: Pick<FlowNode, 'x' | 'y'>, to: Pick<FlowNode, 'x' | 'y'>): EdgeGeometry {
  const fcx = from.x + NODE_W / 2
  const fcy = from.y + NODE_H / 2
  const tcx = to.x + NODE_W / 2
  const tcy = to.y + NODE_H / 2
  const dx = tcx - fcx
  const dy = tcy - fcy
  let curve: Bezier
  if (Math.abs(dx) >= Math.abs(dy)) {
    const s = { x: dx >= 0 ? from.x + NODE_W : from.x, y: fcy }
    const e = { x: dx >= 0 ? to.x : to.x + NODE_W, y: tcy }
    const mx = (s.x + e.x) / 2
    curve = [s, { x: mx, y: s.y }, { x: mx, y: e.y }, e]
  } else {
    const s = { x: fcx, y: dy >= 0 ? from.y + NODE_H : from.y }
    const e = { x: tcx, y: dy >= 0 ? to.y : to.y + NODE_H }
    const my = (s.y + e.y) / 2
    curve = [s, { x: s.x, y: my }, { x: e.x, y: my }, e]
  }
  const [p0, p1, p2, p3] = curve
  const r = (n: number) => Math.round(n * 10) / 10
  return {
    d: `M ${r(p0.x)} ${r(p0.y)} C ${r(p1.x)} ${r(p1.y)}, ${r(p2.x)} ${r(p2.y)}, ${r(p3.x)} ${r(p3.y)}`,
    at: (t) => bezierAt(curve, Math.min(1, Math.max(0, t))),
    mid: bezierAt(curve, 0.5),
  }
}

export const nodeCentre = (n: Pick<FlowNode, 'x' | 'y'>): Point => ({ x: n.x + NODE_W / 2, y: n.y + NODE_H / 2 })
