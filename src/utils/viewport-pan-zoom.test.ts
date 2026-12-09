import { describe, expect, it } from 'vitest'
import {
  createScales,
  MAX_ZOOM_SPAN,
  MIN_ZOOM_SPAN,
  panViewport,
  zoomViewport,
  type PlotSize,
  type Viewport,
} from './viewport'

const BASE: Viewport = { xMin: 0, xMax: 10, yMin: -5, yMax: 5 }
const SIZE: PlotSize = { width: 500, height: 400 }

describe('panViewport', () => {
  it('shifts data coordinates opposite to x drag and aligned with inverted y drag', () => {
    // +50px right = -1 in x; +40px down = +1 in y
    const next = panViewport(BASE, 50, 40, SIZE)
    expect(next).toEqual({ xMin: -1, xMax: 9, yMin: -4, yMax: 6 })
  })

  it('moves a data point on screen by the exact pixel drag delta', () => {
    const pt = { x: 3, y: 1 }
    const before = createScales(BASE, SIZE)
    const next = panViewport(BASE, -75, 60, SIZE)
    const after = createScales(next, SIZE)

    expect(after.x(pt.x) - before.x(pt.x)).toBeCloseTo(-75, 10)
    expect(after.y(pt.y) - before.y(pt.y)).toBeCloseTo(60, 10)
  })

  it('returns the original viewport unchanged on invalid inputs', () => {
    expect(panViewport(BASE, NaN, 10, SIZE)).toEqual(BASE)
    expect(panViewport(BASE, 10, Infinity, SIZE)).toEqual(BASE)
    expect(panViewport(BASE, 10, 10, { width: 0, height: 400 })).toEqual(BASE)
    expect(panViewport(BASE, 10, 10, { width: 500, height: -1 })).toEqual(BASE)
  })
})

describe('zoomViewport', () => {
  it('halves both spans when factor is 2 and doubles when factor is 0.5', () => {
    const zoomedIn = zoomViewport(BASE, 2, { x: 5, y: 0 })
    expect(zoomedIn).toEqual({ xMin: 2.5, xMax: 7.5, yMin: -2.5, yMax: 2.5 })

    const zoomedOut = zoomViewport(BASE, 0.5, { x: 5, y: 0 })
    expect(zoomedOut).toEqual({ xMin: -5, xMax: 15, yMin: -10, yMax: 10 })
  })

  it('keeps the anchor at the exact same pixel coordinate', () => {
    const anchor = { x: 2.3, y: -1.7 }
    const before = createScales(BASE, SIZE)
    const next = zoomViewport(BASE, 3.2, anchor)
    const after = createScales(next, SIZE)

    expect(after.x(anchor.x)).toBeCloseTo(before.x(anchor.x), 10)
    expect(after.y(anchor.y)).toBeCloseTo(before.y(anchor.y), 10)
  })

  it('guards against invalid factors, anchors, and floating-point collapse', () => {
    expect(zoomViewport(BASE, 0, { x: 5, y: 0 })).toEqual(BASE)
    expect(zoomViewport(BASE, -2, { x: 5, y: 0 })).toEqual(BASE)
    expect(zoomViewport(BASE, NaN, { x: 5, y: 0 })).toEqual(BASE)
    expect(zoomViewport(BASE, 2, { x: Infinity, y: 0 })).toEqual(BASE)
  })

  it('clamps extreme factors to the zoom limits', () => {
    const tiny = zoomViewport(BASE, 1e30, { x: 5, y: 0 })
    expect(tiny.xMax - tiny.xMin).toBeCloseTo(MIN_ZOOM_SPAN, 15)
    expect(tiny.yMax - tiny.yMin).toBeCloseTo(MIN_ZOOM_SPAN, 15)
    const huge = zoomViewport(BASE, 1e-308, { x: 5, y: 0 })
    expect((huge.xMax - huge.xMin) / MAX_ZOOM_SPAN).toBeCloseTo(1, 9)
    expect((huge.yMax - huge.yMin) / MAX_ZOOM_SPAN).toBeCloseTo(1, 9)
  })

  it('stops at the zoom limits under repeated zooming', () => {
    let zoomedIn = BASE
    let zoomedOut = BASE
    for (let i = 0; i < 200; i++) {
      zoomedIn = zoomViewport(zoomedIn, 1.5, { x: 5, y: 0 })
      zoomedOut = zoomViewport(zoomedOut, 1 / 1.5, { x: 5, y: 0 })
    }
    expect(zoomedIn.xMax - zoomedIn.xMin).toBeCloseTo(MIN_ZOOM_SPAN, 15)
    expect((zoomedOut.xMax - zoomedOut.xMin) / MAX_ZOOM_SPAN).toBeCloseTo(1, 9)
  })
})
