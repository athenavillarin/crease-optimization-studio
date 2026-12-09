import { scaleLinear, type ScaleLinear } from 'd3-scale'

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
export function createScales(viewport: Viewport, size: PlotSize): Scales {
  return {
    x: scaleLinear().domain([viewport.xMin, viewport.xMax]).range([0, size.width]),
    y: scaleLinear().domain([viewport.yMin, viewport.yMax]).range([size.height, 0]),
  }
}

/** Shifts the viewport by a pixel drag delta. */
export function panViewport(
  viewport: Viewport,
  dxPx: number,
  dyPx: number,
  size: PlotSize,
): Viewport {
  const isValidViewport = (v: Viewport) =>
    Number.isFinite(v.xMin) &&
    Number.isFinite(v.xMax) &&
    Number.isFinite(v.yMin) &&
    Number.isFinite(v.yMax) &&
    v.xMin < v.xMax &&
    v.yMin < v.yMax
  if (
    !isValidViewport(viewport) ||
    !Number.isFinite(dxPx) ||
    !Number.isFinite(dyPx) ||
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width <= 0 ||
    size.height <= 0
  ) {
    return { ...viewport }
  }

  const xSpan = viewport.xMax - viewport.xMin
  const ySpan = viewport.yMax - viewport.yMin
  if (!Number.isFinite(xSpan) || !Number.isFinite(ySpan)) {
    return { ...viewport }
  }

  // Dragging right (+dxPx) pulls earlier x values into view; dragging down (+dyPx) pulls higher y.
  const dxData = -(dxPx / size.width) * xSpan
  const dyData = (dyPx / size.height) * ySpan

  const next: Viewport = {
    xMin: viewport.xMin + dxData,
    xMax: viewport.xMax + dxData,
    yMin: viewport.yMin + dyData,
    yMax: viewport.yMax + dyData,
  }
  return isValidViewport(next) ? next : { ...viewport }
}

/** Smallest and largest axis span that zooming can reach. */
export const MIN_ZOOM_SPAN = 1e-9
export const MAX_ZOOM_SPAN = 1e9

/** Zooms by `factor` (> 1 zooms in) around a fixed data-space anchor, keeping each axis span within the zoom limits. */
export function zoomViewport(viewport: Viewport, factor: number, anchor: Point): Viewport {
  const isValidViewport = (v: Viewport) =>
    Number.isFinite(v.xMin) &&
    Number.isFinite(v.xMax) &&
    Number.isFinite(v.yMin) &&
    Number.isFinite(v.yMax) &&
    v.xMin < v.xMax &&
    v.yMin < v.yMax
  if (
    !isValidViewport(viewport) ||
    !Number.isFinite(factor) ||
    factor <= 0 ||
    !Number.isFinite(anchor.x) ||
    !Number.isFinite(anchor.y)
  ) {
    return { ...viewport }
  }
  if (factor === 1) return { ...viewport }

  const scaleFor = (span: number) =>
    Math.min(
      Math.max(1 / factor, Math.min(1, MIN_ZOOM_SPAN / span)),
      Math.max(1, MAX_ZOOM_SPAN / span),
    )
  const sx = scaleFor(viewport.xMax - viewport.xMin)
  const sy = scaleFor(viewport.yMax - viewport.yMin)
  const next: Viewport = {
    xMin: anchor.x + (viewport.xMin - anchor.x) * sx,
    xMax: anchor.x + (viewport.xMax - anchor.x) * sx,
    yMin: anchor.y + (viewport.yMin - anchor.y) * sy,
    yMax: anchor.y + (viewport.yMax - anchor.y) * sy,
  }
  return isValidViewport(next) ? next : { ...viewport }
}

/** Picks a readable tick step (1, 2, 5 × 10ⁿ) for a span and target tick count. */
export function niceTickStep(span: number, targetTicks: number): number {
  if (!Number.isFinite(span) || !Number.isFinite(targetTicks) || span <= 0 || targetTicks <= 0) {
    return 1
  }
  const rawStep = span / targetTicks
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1

  const exponent = Math.floor(Math.log10(rawStep))
  const magnitude = 10 ** exponent
  const fraction = rawStep / magnitude

  if (fraction <= 1.5) return Number(`1e${exponent}`)
  if (fraction <= 3.5) return Number(`2e${exponent}`)
  if (fraction <= 7.5) return Number(`5e${exponent}`)
  return Number(`1e${exponent + 1}`)
}

/** Generates evenly spaced tick coordinates within [min, max] for a positive step. */
export function generateTicks(min: number, max: number, step: number): number[] {
  if (
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    !Number.isFinite(step) ||
    step <= 0 ||
    min > max
  ) {
    return []
  }

  const startIdx = Math.ceil(min / step - 1e-9)
  const endIdx = Math.floor(max / step + 1e-9)
  if (endIdx - startIdx > 10_000) return []

  // Round to the step's own decimal places so ticks stay distinct however far the view zooms in.
  const decimals = Math.min(Math.max(Math.ceil(-Math.log10(step) - 1e-9) + 1, 0), 100)
  const ticks: number[] = []
  for (let i = startIdx; i <= endIdx; i++) {
    const raw = i * step
    const value = Math.abs(raw) < step * 1e-9 ? 0 : Number(raw.toFixed(decimals))
    const inRange = value >= min - step * 1e-9 && value <= max + step * 1e-9
    if (inRange && value !== ticks[ticks.length - 1]) ticks.push(value)
  }
  return ticks
}

function safeEval(f: (x: number) => number, x: number): number {
  try {
    const y = f(x)
    return typeof y === 'number' && Number.isFinite(y) ? y : NaN
  } catch {
    return NaN
  }
}

/** Samples f across [xMin, xMax], splitting the polyline at non-finite values or jumps. */
export function sampleCurve(
  f: (x: number) => number,
  xMin: number,
  xMax: number,
  samples: number,
): Point[][] {
  const count = Math.floor(samples)
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMin >= xMax || count < 1) {
    return []
  }

  const raw: { x: number; y: number }[] = []
  const finiteYs: number[] = []
  const dx = xMax - xMin

  for (let i = 0; i <= count; i++) {
    const x = i === count ? xMax : xMin + (i / count) * dx
    const y = safeEval(f, x)
    raw.push({ x, y })
    if (Number.isFinite(y)) finiteYs.push(y)
  }

  if (finiteYs.length === 0) return []

  const sorted = [...finiteYs].sort((a, b) => a - b)
  const totalSpan = sorted[sorted.length - 1] - sorted[0]
  const p10 = sorted[Math.floor(0.1 * (sorted.length - 1))]
  const p90 = sorted[Math.floor(0.9 * (sorted.length - 1))]
  const spread = p90 - p10

  const segments: Point[][] = []
  let current: Point[] = []

  for (let i = 0; i < raw.length; i++) {
    const pt = raw[i]
    if (!Number.isFinite(pt.y)) {
      if (current.length > 0) {
        segments.push(current)
        current = []
      }
      continue
    }

    if (current.length > 0 && count >= 8 && totalSpan > 0) {
      const prev = current[current.length - 1]
      const jump = Math.abs(pt.y - prev.y)
      const prevStep = current.length >= 2 ? Math.abs(prev.y - current[current.length - 2].y) : jump
      const nextPt = i + 1 < raw.length ? raw[i + 1] : null
      const nextStep = nextPt && Number.isFinite(nextPt.y) ? Math.abs(nextPt.y - pt.y) : jump

      const isPoleFlip = spread > 0 && jump > spread * 3 && pt.y * prev.y <= 0
      const isIsolatedJump =
        jump > totalSpan * 0.45 && prevStep < jump * 0.1 && nextStep < jump * 0.1

      // A pole whose sides share a sign: the curve runs one way on both sides of the gap,
      // but the jump across it goes the other way.
      const before = current.length >= 2 ? prev.y - current[current.length - 2].y : 0
      const after = nextPt && Number.isFinite(nextPt.y) ? nextPt.y - pt.y : 0
      const across = pt.y - prev.y
      const isReversedJump =
        spread > 0 &&
        jump > spread * 3 &&
        Math.sign(before) === Math.sign(after) &&
        Math.sign(before) !== 0 &&
        Math.sign(across) === -Math.sign(before) &&
        jump > 2 * Math.max(prevStep, nextStep)

      if (isPoleFlip || isIsolatedJump || isReversedJump) {
        segments.push(current)
        current = []
      }
    }

    current.push(pt)
  }

  if (current.length > 0) segments.push(current)
  return segments
}

export interface FitViewportOptions {
  xPadFraction?: number
  yPadFraction?: number
  samples?: number
}

/** Computes a padded viewport framing f over [xMin, xMax] while clamping outliers. */
export function fitViewport(
  f: ((x: number) => number) | null,
  xMin: number,
  xMax: number,
  options: FitViewportOptions = {},
): Viewport {
  const { xPadFraction = 0.22, yPadFraction = 0.18, samples = 200 } = options
  const hasValidRange = Number.isFinite(xMin) && Number.isFinite(xMax) && xMin < xMax
  const lo = hasValidRange ? xMin : -5
  const hi = hasValidRange ? xMax : 5

  const mid = (lo + hi) / 2
  const xSpan = Math.max(hi - lo, 1e-9)
  const halfWidth = xSpan * (0.5 + xPadFraction)
  const vxMin = mid - halfWidth
  const vxMax = mid + halfWidth

  if (!f) {
    return { xMin: vxMin, xMax: vxMax, yMin: -5, yMax: 5 }
  }

  const ys: number[] = []
  const count = Math.max(2, Math.floor(samples))
  for (let i = 0; i <= count; i++) {
    const x = i === count ? hi : lo + (i / count) * (hi - lo)
    const y = safeEval(f, x)
    if (Number.isFinite(y)) ys.push(y)
  }

  if (ys.length === 0) {
    return { xMin: vxMin, xMax: vxMax, yMin: -5, yMax: 5 }
  }

  ys.sort((a, b) => a - b)
  let yLo = ys[0]
  let yHi = ys[ys.length - 1]

  if (ys.length >= 20) {
    const p5 = ys[Math.floor(0.05 * (ys.length - 1))]
    const p95 = ys[Math.floor(0.95 * (ys.length - 1))]
    const coreSpan = p95 - p5
    if (coreSpan > 0) {
      if (yLo < p5 - 3 * coreSpan) yLo = p5 - 1.5 * coreSpan
      if (yHi > p95 + 3 * coreSpan) yHi = p95 + 1.5 * coreSpan
    }
  }

  if (yHi - yLo < 1e-12) {
    const pad = Math.max(Math.abs(yLo) * 0.25, 1)
    return { xMin: vxMin, xMax: vxMax, yMin: yLo - pad, yMax: yHi + pad }
  }

  const yPad = (yHi - yLo) * yPadFraction
  return { xMin: vxMin, xMax: vxMax, yMin: yLo - yPad, yMax: yHi + yPad }
}

/**
 * Pixel endpoints of a tangent segment at (c, f(c)) with fixed on-screen length,
 * so its visual tilt matches f'(c) under the current aspect ratio.
 */
export function tangentSegment(
  c: number,
  fc: number,
  dfc: number,
  scales: Scales,
  lengthPx: number,
): [Point, Point] {
  const cx = scales.x(c)
  const cy = scales.y(fc)
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(lengthPx) || lengthPx <= 0) {
    return [
      { x: cx, y: cy },
      { x: cx, y: cy },
    ]
  }

  const [dx0, dx1] = scales.x.domain()
  const [rx0, rx1] = scales.x.range()
  const [dy0, dy1] = scales.y.domain()
  const [ry0, ry1] = scales.y.range()
  const kx = (rx1 - rx0) / (dx1 - dx0)
  const ky = (ry1 - ry0) / (dy1 - dy0)

  if (!Number.isFinite(kx) || !Number.isFinite(ky) || kx === 0 || ky === 0) {
    return [
      { x: cx, y: cy },
      { x: cx, y: cy },
    ]
  }

  const half = lengthPx / 2
  if (dfc === Infinity || dfc === -Infinity) {
    const dir = (dfc > 0 ? 1 : -1) * Math.sign(ky)
    return [
      { x: cx, y: cy - dir * half },
      { x: cx, y: cy + dir * half },
    ]
  }

  if (!Number.isFinite(dfc)) {
    return [
      { x: cx, y: cy },
      { x: cx, y: cy },
    ]
  }

  const vx = kx
  const vy = dfc * ky
  const len = Math.hypot(vx, vy)
  if (len === 0) {
    return [
      { x: cx, y: cy },
      { x: cx, y: cy },
    ]
  }

  const ux = vx / len
  const uy = vy / len
  return [
    { x: cx - ux * half, y: cy - uy * half },
    { x: cx + ux * half, y: cy + uy * half },
  ]
}

/** The automatic view: the active bracket in Loupe, otherwise the initial bracket. */
export function autoViewport(
  f: ((x: number) => number) | null,
  run: { history: { a: number; b: number }[] } | null,
  iteration: number,
  mode: 'full' | 'loupe',
  input: { a: number; b: number },
): Viewport {
  if (run && mode === 'loupe') {
    const rec = run.history[Math.min(Math.max(iteration, 0), run.history.length - 1)]
    return fitViewport(f, rec.a, rec.b, { xPadFraction: 0.45, yPadFraction: 0.2 })
  }
  const valid = Number.isFinite(input.a) && Number.isFinite(input.b) && input.a < input.b
  const a = run ? run.history[0].a : valid ? input.a : -5
  const b = run ? run.history[0].b : valid ? input.b : 5
  return fitViewport(f, a, b, { xPadFraction: 0.22, yPadFraction: 0.18 })
}
