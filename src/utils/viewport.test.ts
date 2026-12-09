import { describe, expect, it } from 'vitest'
import { autoViewport, generateTicks, niceTickStep, sampleCurve } from './viewport'

describe('generateTicks', () => {
  it('keeps ticks distinct on a deep zoom far from zero', () => {
    const min = -4 - 2e-11
    const max = -4 + 2e-11
    const ticks = generateTicks(min, max, niceTickStep(max - min, 8))
    expect(ticks.length).toBeGreaterThan(4)
    expect(new Set(ticks).size).toBe(ticks.length)
    expect(ticks).toContain(-4)
  })

  it('returns clean values for ordinary steps', () => {
    expect(generateTicks(0, 1, 0.1)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
    expect(generateTicks(100000, 100010, 2)).toEqual([
      100000, 100002, 100004, 100006, 100008, 100010,
    ])
  })
})

describe('sampleCurve', () => {
  it('splits at a pole whose sides share a sign', () => {
    const segments = sampleCurve((x) => 1 / (x - 1) + 1000, -5, 5, 320)
    expect(segments.length).toBe(2)
    expect(segments[0][segments[0].length - 1].x).toBeLessThan(1)
    expect(segments[1][0].x).toBeGreaterThan(1)
  })

  it('still splits at a pole that changes sign', () => {
    expect(sampleCurve((x) => 1 / (x - 1), -5, 5, 320).length).toBe(2)
  })

  it('keeps smooth curves in one piece', () => {
    for (const f of [(x: number) => x ** 3, Math.exp, Math.sin, (x: number) => Math.abs(x)]) {
      expect(sampleCurve(f, -5, 5, 320).length).toBe(1)
    }
  })
})

describe('autoViewport', () => {
  const run = {
    history: [
      { a: -2, b: 2 },
      { a: 1, b: 2 },
    ],
  }

  it('frames the clamped active bracket in loupe mode', () => {
    const viewport = autoViewport(null, run, 20, 'loupe', { a: 10, b: 20 })
    expect(viewport).toEqual({ xMin: 0.55, xMax: 2.45, yMin: -5, yMax: 5 })
  })

  it('frames the initial run bracket in full mode', () => {
    const viewport = autoViewport(null, run, 1, 'full', { a: 10, b: 20 })
    expect(viewport).toEqual({ xMin: -2.88, xMax: 2.88, yMin: -5, yMax: 5 })
  })
})
