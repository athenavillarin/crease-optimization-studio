import type { ScaleLinear } from 'd3-scale'

/** Visible region of the graph in data coordinates. */
export interface Viewport {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

/** Drawable area of the SVG in pixels. */
export interface PlotSize {
  width: number
  height: number
}

export interface Scales {
  x: ScaleLinear<number, number>
  y: ScaleLinear<number, number>
}

export interface Point {
  x: number
  y: number
}

/** Maps the viewport to pixel space (y inverted). */
export function createScales(_viewport: Viewport, _size: PlotSize): Scales {
  throw new Error('TODO')
}

/** Shifts the viewport by a pixel drag delta. */
export function panViewport(
  _viewport: Viewport,
  _dxPx: number,
  _dyPx: number,
  _size: PlotSize,
): Viewport {
  throw new Error('TODO')
}

/** Zooms by `factor` (> 1 zooms in) around a fixed data-space anchor. */
export function zoomViewport(_viewport: Viewport, _factor: number, _anchor: Point): Viewport {
  throw new Error('TODO')
}

/** Picks a readable tick step (1, 2, 5 × 10ⁿ) for a span and target tick count. */
export function niceTickStep(_span: number, _targetTicks: number): number {
  throw new Error('TODO')
}

/** Samples f across [xMin, xMax], splitting the polyline at non-finite values. */
export function sampleCurve(
  _f: (x: number) => number,
  _xMin: number,
  _xMax: number,
  _samples: number,
): Point[][] {
  throw new Error('TODO')
}

/**
 * Pixel endpoints of a tangent segment at (c, f(c)) with fixed on-screen length,
 * so its visual tilt matches f'(c) under the current aspect ratio.
 */
export function tangentSegment(
  _c: number,
  _fc: number,
  _dfc: number,
  _scales: Scales,
  _lengthPx: number,
): [Point, Point] {
  throw new Error('TODO')
}
