/// <reference types="node" />
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { adjustLinear } from '../core/lighting'
import { applyToRgb, srgbToLinear, type CvdProfile } from '../core/Recolourer'
import { edgeGeometry } from './geometry'
import { FLOWS, NODE_H, NODE_W } from './flows'
import { advance, INITIAL_PLAYER, playerReducer, travelProgress, TRAVEL_SHARE } from './player'
import { hexOf, rgbOfHex, stageFor, tracePixel } from './pixelTrace'
import { runStaircaseDemo } from './staircaseDemo'

// Vitest runs from the web folder, so the repo root is one level up.
const root = resolve(process.cwd(), '..')
const deutan: CvdProfile = { type: 'deutan', severity: 1, strength: 1 }

describe('tracePixel', () => {
  const rgb = rgbOfHex('#c8472a')

  it('ends where the app’s own recolour function ends', () => {
    for (const simulate of [false, true]) {
      const t = tracePixel(rgb, deutan, { simulateView: simulate })
      const expected = applyToRgb(rgb, deutan, 'corrected', simulate)
      for (let i = 0; i < 3; i++) expect(Math.abs(t.final255[i] - Math.round(expected[i] * 255))).toBeLessThanOrEqual(1)
    }
  })

  it('leaves out stages that do nothing', () => {
    const keys = tracePixel(rgb, deutan).stages.map((s) => s.key)
    expect(keys).not.toContain('light')
    expect(keys).not.toContain('simulate')
    const all = tracePixel(rgb, deutan, { lighting: { exposure: 1, contrast: 1.2 }, simulateView: true }).stages.map((s) => s.key)
    expect(all).toEqual(['source', 'decode', 'light', 'lost', 'shift', 'corrected', 'simulate', 'encode'])
  })

  it('applies lighting with the real adjust function', () => {
    const lighting = { exposure: 1, contrast: 1.2 }
    const light = stageFor(tracePixel(rgb, deutan, { lighting }), 'light')
    expect(light.values[0]).toBeCloseTo(adjustLinear(srgbToLinear(rgb[0]), lighting), 10)
  })

  it('changes nothing for normal vision', () => {
    const t = tracePixel(rgb, { type: 'normal', severity: 0, strength: 1 })
    const dec = stageFor(t, 'decode')
    const cor = stageFor(t, 'corrected')
    for (let i = 0; i < 3; i++) expect(cor.values[i]).toBeCloseTo(dec.values[i], 6)
  })

  it('falls back to the nearest earlier stage', () => {
    const t = tracePixel(rgb, deutan)
    expect(stageFor(t, 'light').key).toBe('decode')
    expect(stageFor(t, 'simulate').key).toBe('corrected')
  })

  it('converts hex both ways and tolerates bad input', () => {
    expect(hexOf([200, 71, 42])).toBe('#c8472a')
    expect(rgbOfHex('#ff0000')).toEqual([1, 0, 0])
    expect(rgbOfHex('nope')).toEqual([0.5, 0.5, 0.5])
  })
})

describe('player', () => {
  it('carries leftover time into the next step', () => {
    const s = advance({ index: 0, t: 0.9, playing: true }, 300, 1000, 5)
    expect(s.index).toBe(1)
    expect(s.t).toBeCloseTo(0.2, 6)
  })

  it('stops at the last step and ignores ticks when paused', () => {
    expect(advance({ index: 4, t: 0.9, playing: true }, 500, 1000, 4)).toEqual({ index: 4, t: 1, playing: false })
    const paused = { index: 2, t: 0.3, playing: false }
    expect(advance(paused, 500, 1000, 4)).toBe(paused)
  })

  it('maps progress to the travel part of a step', () => {
    expect(travelProgress(0)).toBe(0)
    expect(travelProgress(TRAVEL_SHARE)).toBe(1)
    expect(travelProgress(1)).toBe(1)
  })

  it('restarts from the top when played at the end', () => {
    expect(playerReducer({ index: 3, t: 1, playing: false }, { type: 'play', last: 3 })).toEqual({ index: 0, t: 0, playing: true })
    expect(playerReducer({ index: 1, t: 1, playing: false }, { type: 'play', last: 3 }).index).toBe(1)
  })

  it('jumps to a step, clamped, with the packet at rest unless playing', () => {
    expect(playerReducer(INITIAL_PLAYER, { type: 'goto', index: 99, last: 3 })).toEqual({ index: 3, t: 1, playing: false })
    expect(playerReducer({ index: 0, t: 0.5, playing: true }, { type: 'goto', index: -4, last: 3 })).toEqual({ index: 0, t: 0, playing: true })
    expect(playerReducer({ index: 2, t: 0.5, playing: true }, { type: 'pause' }).playing).toBe(false)
    expect(playerReducer({ index: 2, t: 0.5, playing: true }, { type: 'reset' })).toEqual(INITIAL_PLAYER)
  })
})

describe('flows', () => {
  it.each(FLOWS.map((f) => [f.id, f] as const))('%s is consistent', (_id, flow) => {
    const ids = flow.nodes.map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of flow.edges) {
      expect(ids).toContain(e.from)
      expect(ids).toContain(e.to)
    }
    for (const n of flow.nodes) {
      expect(n.x + NODE_W).toBeLessThanOrEqual(flow.width)
      expect(n.y + NODE_H).toBeLessThanOrEqual(flow.height)
      expect(flow.steps.some((s) => s.node === n.id)).toBe(true)
    }
    const stepIds = flow.steps.map((s) => s.id)
    expect(new Set(stepIds).size).toBe(stepIds.length)
    for (const s of flow.steps) {
      expect(ids).toContain(s.node)
      expect(s.text.length).toBeGreaterThan(20)
      expect(s.output.length).toBeLessThanOrEqual(40)
      expect(existsSync(resolve(root, s.file))).toBe(true)
      if (s.from) {
        expect(ids).toContain(s.from)
        expect(flow.edges.some((e) => e.from === s.from && e.to === s.node)).toBe(true)
      }
    }
  })
})

describe('geometry', () => {
  it('starts and ends at the box edges', () => {
    const a = { x: 20, y: 30 }
    const b = { x: 210, y: 30 }
    const g = edgeGeometry(a, b)
    expect(g.at(0).x).toBeCloseTo(a.x + NODE_W, 5)
    expect(g.at(1).x).toBeCloseTo(b.x, 5)
    const v = edgeGeometry({ x: 20, y: 30 }, { x: 20, y: 180 })
    expect(v.at(0).y).toBeCloseTo(30 + NODE_H, 5)
    expect(v.at(1).y).toBeCloseTo(180, 5)
    expect(v.mid.y).toBeGreaterThan(30)
  })
})

describe('runStaircaseDemo', () => {
  it('is repeatable, finishes, and lands near the true threshold', () => {
    const a = runStaircaseDemo(0.2, 7)
    expect(runStaircaseDemo(0.2, 7)).toEqual(a)
    expect(a.trials.some((t) => t.reversal)).toBe(true)
    expect(a.trials.length).toBeLessThanOrEqual(25)
    expect(a.threshold).toBeGreaterThan(0.05)
    expect(a.threshold).toBeLessThan(0.6)
    expect(a.severity).toBeGreaterThanOrEqual(0)
    expect(a.severity).toBeLessThanOrEqual(1)
  })
})
