import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { IterationRecord, SolverResult } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import {
  autoViewport,
  createScales,
  fitViewport,
  generateTicks,
  niceTickStep,
  panViewport,
  sampleCurve,
  tangentSegment,
  zoomViewport,
  type PlotSize,
  type Point,
  type Scales,
  type Viewport,
} from '@/utils/viewport'

const FALLBACK_SIZE: PlotSize = { width: 640, height: 460 }
/** Top clearance above the drafting ruler so sibling GraphControls never cover markers. */
const TOP_CLEARANCE = 52
const RULER_HEIGHT = 22
const PLOT_TOP = TOP_CLEARANCE + RULER_HEIGHT
const MARGIN_LEFT = 60
const MARGIN_RIGHT = 24
const MARGIN_BOTTOM = 36
const DERIVATIVE_GAP = 22
const CURVE_SAMPLES = 320
const TANGENT_LENGTH_PX = 88

type SolverSuccess = Extract<SolverResult, { ok: true }>

interface PlotLayout {
  left: number
  right: number
  width: number
  mainTop: number
  mainBottom: number
  mainHeight: number
  derivTop: number
  derivBottom: number
  derivHeight: number
  bottomAxisY: number
}

function computeLayout(size: PlotSize, showDerivative: boolean): PlotLayout {
  const left = MARGIN_LEFT
  const right = Math.max(left + 40, size.width - MARGIN_RIGHT)
  const width = right - left
  const usableBottom = Math.max(PLOT_TOP + 80, size.height - MARGIN_BOTTOM)
  const totalPlotHeight = usableBottom - PLOT_TOP

  if (!showDerivative) {
    return {
      left,
      right,
      width,
      mainTop: PLOT_TOP,
      mainBottom: usableBottom,
      mainHeight: totalPlotHeight,
      derivTop: usableBottom,
      derivBottom: usableBottom,
      derivHeight: 0,
      bottomAxisY: usableBottom,
    }
  }

  const available = Math.max(120, totalPlotHeight - DERIVATIVE_GAP)
  const mainHeight = Math.round(available * 0.68)
  const derivHeight = available - mainHeight
  const mainTop = PLOT_TOP
  const mainBottom = mainTop + mainHeight
  const derivTop = mainBottom + DERIVATIVE_GAP
  const derivBottom = derivTop + derivHeight

  return {
    left,
    right,
    width,
    mainTop,
    mainBottom,
    mainHeight,
    derivTop,
    derivBottom,
    derivHeight,
    bottomAxisY: derivBottom,
  }
}

function safeEval(fn: (x: number) => number, x: number): number | null {
  try {
    const y = fn(x)
    return typeof y === 'number' && Number.isFinite(y) ? y : null
  } catch {
    return null
  }
}

function minorTickStep(majorStep: number, pxPerUnit: number): number | null {
  if (
    !Number.isFinite(majorStep) ||
    majorStep <= 0 ||
    !Number.isFinite(pxPerUnit) ||
    pxPerUnit <= 0
  ) {
    return null
  }
  const exponent = Math.floor(Math.log10(majorStep))
  const leading = Math.round(majorStep / 10 ** exponent)
  const subdivisions = leading === 2 ? 4 : 5
  const candidate = majorStep / subdivisions
  if (candidate * pxPerUnit >= 9) return candidate
  const half = majorStep / 2
  if (half * pxPerUnit >= 9) return half
  return null
}

function isMajorMultiple(value: number, majorStep: number): boolean {
  const ratio = value / majorStep
  return Math.abs(ratio - Math.round(ratio)) < 1e-6
}

const MAX_DECIMALS = 20
/** Longest y-axis label that fits the left margin before ticks switch to offsets. */
const MAX_Y_LABEL_CHARS = 7

function clampDecimals(n: number): number {
  return Math.min(Math.max(n, 0), MAX_DECIMALS)
}

/** Formats a value with just enough digits to tell apart values `resolution` apart. */
function formatAtResolution(value: number, resolution: number): string {
  if (!Number.isFinite(value)) return '—'
  const magnitude = Math.abs(value)
  const res = Number.isFinite(resolution) && resolution > 0 ? resolution : magnitude || 1
  if (magnitude < res * 1e-9) return '0'
  if (magnitude >= 1e5 || (magnitude < 1e-4 && res < 1e-4)) {
    const digits = clampDecimals(Math.ceil(Math.log10(magnitude / res) - 1e-9))
    return value.toExponential(digits).replace(/\.?0+e/, 'e')
  }
  const rounded = Number(value.toFixed(clampDecimals(Math.ceil(-Math.log10(res) - 1e-9))))
  return rounded === 0 ? '0' : String(rounded)
}

interface AxisLabels {
  /** Label per tick, in tick order. */
  labels: string[]
  /** Value subtracted from every tick, or null when labels show the ticks themselves. */
  base: number | null
}

/**
 * Labels y-axis ticks. When full labels are too long for the margin (a deep zoom far from 0),
 * ticks are labelled as offsets from a short base value shown in the axis title.
 */
function yAxisLabels(ticks: number[], step: number): AxisLabels {
  const full = ticks.map((t) => formatAtResolution(t, step))
  if (ticks.length === 0 || full.every((label) => label.length <= MAX_Y_LABEL_CHARS)) {
    return { labels: full, base: null }
  }
  const span = Math.max(ticks[ticks.length - 1] - ticks[0], step)
  const coarse = 10 ** Math.ceil(Math.log10(span))
  const mid = (ticks[0] + ticks[ticks.length - 1]) / 2
  const base = Number(formatAtResolution(Math.round(mid / coarse) * coarse, coarse))
  return { labels: ticks.map((t) => formatAtResolution(t - base, step)), base }
}

/** Axis title for offset labels, e.g. `f(x) + 4` when ticks are measured from −4. */
function offsetTitle(name: string, base: number | null): string {
  if (base === null || base === 0) return name
  const magnitude = formatAtResolution(Math.abs(base), Math.abs(base) * 1e-6)
  return `${name} ${base < 0 ? '+' : '−'} ${magnitude}`
}

function buildPaths(
  segments: Point[][],
  scales: Scales,
  xOffset: number,
  yOffset: number,
): string[] {
  const paths: string[] = []
  for (const seg of segments) {
    if (seg.length < 2) continue
    let d = ''
    for (let i = 0; i < seg.length; i++) {
      const px = xOffset + scales.x(seg[i].x)
      const py = yOffset + scales.y(seg[i].y)
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue
      d += `${d === '' ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`
    }
    if (d !== '') paths.push(d)
  }
  return paths
}

function clampRectX(x: number, width: number, left: number, right: number): number {
  return Math.max(left + 4, Math.min(right - width - 4, x))
}

function clampRectY(y: number, height: number, top: number, bottom: number): number {
  return Math.max(top + 4, Math.min(bottom - height - 4, y))
}

function stationaryTitle(result: SolverSuccess, objective: 'minimize' | 'maximize'): string {
  if (result.stopReason !== 'stationary') {
    return objective === 'minimize' ? 'Minimizer' : 'Maximizer'
  }
  switch (result.stationaryClass) {
    case 'inflection':
      return 'Inflection'
    case 'localMin':
      return 'Local min'
    case 'localMax':
      return 'Local max'
    default:
      return 'Stationary'
  }
}

function pillWidth(text: string): number {
  return Math.max(20, Math.round(text.length * 6.6 + 12))
}

interface PillBadgeProps {
  x: number
  y: number
  text: string
  stroke?: string
  fill?: string
  textColor?: string
  tabular?: boolean
}

function PillBadge({
  x,
  y,
  text,
  stroke = 'var(--hairline)',
  fill = 'var(--paper-active)',
  textColor = 'var(--ink)',
  tabular = true,
}: PillBadgeProps) {
  const width = pillWidth(text)
  const height = 20
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        x={0}
        y={0}
        width={width}
        height={height}
        rx={4}
        fill={fill}
        stroke={stroke}
        strokeWidth={1}
      />
      <text
        x={width / 2}
        y={13.5}
        textAnchor="middle"
        fontSize={11}
        fontWeight={500}
        fill={textColor}
        className={tabular ? 'tabular' : undefined}
        style={{ fontFamily: 'var(--mono)' }}
      >
        {text}
      </text>
    </g>
  )
}

/** SVG graph paper: grid, axes, curve, bracket, crease, tangent, shading, labels and drafting ruler. */
export function GraphPaperCanvas() {
  const containerRef = useRef<HTMLElement>(null)
  const mainClipId = useId()
  const derivClipId = useId()
  const leftFoldShadowId = useId()
  const rightFoldShadowId = useId()

  const view = useCreaseStore((s) => s.view)
  const input = useCreaseStore((s) => s.input)
  const parsed = useCreaseStore((s) => s.parsed)
  const parseError = useCreaseStore((s) => s.parseError)
  const result = useCreaseStore((s) => s.result)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  const viewportMode = useCreaseStore((s) => s.viewportMode)
  const layers = useCreaseStore((s) => s.layers)
  const isStale = useCreaseStore(selectIsStale)
  const customViewport = useCreaseStore((s) => s.customViewport)
  const setCustomViewport = useCreaseStore((s) => s.setCustomViewport)
  const setInput = useCreaseStore((s) => s.setInput)

  const [size, setSize] = useState<PlotSize>(FALLBACK_SIZE)
  const [frozen, setFrozen] = useState<{ main: Viewport; deriv: Viewport } | null>(null)
  const dragRef = useRef<
    | { kind: 'pan'; x: number; y: number; inDeriv: boolean }
    | { kind: 'a' | 'b'; x: number; y: number; offsetX: number; didChange: boolean }
    | null
  >(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
      }
    }

    update(el.clientWidth, el.clientHeight)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      update(Math.round(entry.contentRect.width), Math.round(entry.contentRect.height))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(
    () => computeLayout(size, layers.derivativePlot),
    [size, layers.derivativePlot],
  )

  const validRun = result !== null && result.ok && !isStale ? result : null
  const idx = validRun ? Math.min(Math.max(activeIteration, 0), validRun.history.length - 1) : 0
  const rec: IterationRecord | null = validRun ? validRun.history[idx] : null
  const isFinal = validRun !== null && idx === validRun.history.length - 1
  const isPractice = view === 'practice'

  const hasValidInputBounds =
    Number.isFinite(input.a) && Number.isFinite(input.b) && input.a < input.b
  const a0 = validRun ? validRun.history[0].a : hasValidInputBounds ? input.a : -5
  const b0 = validRun ? validRun.history[0].b : hasValidInputBounds ? input.b : 5

  const autoMain = useMemo(
    () => autoViewport(parsed?.f ?? null, validRun, idx, viewportMode, input),
    [parsed, validRun, idx, viewportMode, input],
  )
  const mainViewport: Viewport = frozen?.main ?? customViewport ?? autoMain

  const derivViewport: Viewport = useMemo(() => {
    if (frozen) return frozen.deriv
    const df = parsed?.df ?? null
    const fitLo = validRun && rec && viewportMode === 'loupe' ? rec.a : a0
    const fitHi = validRun && rec && viewportMode === 'loupe' ? rec.b : b0
    const fitted = fitViewport(df, fitLo, fitHi, { xPadFraction: 0.22, yPadFraction: 0.18 })
    return {
      xMin: mainViewport.xMin,
      xMax: mainViewport.xMax,
      yMin: fitted.yMin,
      yMax: fitted.yMax,
    }
  }, [frozen, parsed, validRun, rec, viewportMode, a0, b0, mainViewport.xMin, mainViewport.xMax])

  const mainScales = useMemo(
    () => createScales(mainViewport, { width: layout.width, height: layout.mainHeight }),
    [mainViewport, layout.width, layout.mainHeight],
  )

  const derivScales = useMemo(
    () =>
      createScales(derivViewport, {
        width: layout.width,
        height: Math.max(1, layout.derivHeight),
      }),
    [derivViewport, layout.width, layout.derivHeight],
  )

  const canInteract = view === 'solver' && parsed !== null

  const wheelRef = useRef({ canInteract, mainViewport, layout })
  wheelRef.current = { canInteract, mainViewport, layout }

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const live = wheelRef.current
      if (!live.canInteract || dragRef.current) return
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const state = useCreaseStore.getState()
      const current = state.customViewport ?? live.mainViewport
      const { left, mainTop, width, mainHeight } = live.layout
      const rect = el.getBoundingClientRect()
      const px = e.clientX - rect.left - el.clientLeft - left
      const py = e.clientY - rect.top - el.clientTop - mainTop
      const scales = createScales(current, { width, height: mainHeight })
      const anchor = {
        x: scales.x.invert(Math.min(Math.max(px, 0), width)),
        y: py >= 0 && py <= mainHeight ? scales.y.invert(py) : (current.yMin + current.yMax) / 2,
      }
      const deltaPx =
        e.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? e.deltaY * 16
          : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? e.deltaY * el.clientHeight
            : e.deltaY
      const factor = Math.min(2, Math.max(0.5, Math.exp(-deltaPx * 0.002)))
      state.setCustomViewport(zoomViewport(current, factor, anchor))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const pointerPosition = (e: ReactPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!canInteract || e.button !== 0) return
    const p = pointerPosition(e)
    const bound = (e.target as Element).closest('[data-bound]')?.getAttribute('data-bound')
    const inX = p.x >= layout.left && p.x <= layout.right
    const inMain = inX && p.y >= layout.mainTop && p.y <= layout.mainBottom
    const inDeriv =
      inX && layers.derivativePlot && p.y >= layout.derivTop && p.y <= layout.derivBottom

    if (bound === 'a' || bound === 'b') {
      const pointerX = Math.min(Math.max(p.x - layout.left, 0), layout.width)
      const boundValue = bound === 'a' ? a0 : b0
      dragRef.current = {
        kind: bound,
        ...p,
        offsetX: boundValue - mainScales.x.invert(pointerX),
        didChange: false,
      }
      setFrozen({ main: mainViewport, deriv: derivViewport })
    } else if (inMain || inDeriv) {
      dragRef.current = { kind: 'pan', ...p, inDeriv }
    } else {
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const p = pointerPosition(e)

    if (drag.kind === 'pan') {
      const dx = p.x - drag.x
      const dy = drag.inDeriv ? 0 : p.y - drag.y
      if (dx === 0 && dy === 0) return
      const current = useCreaseStore.getState().customViewport ?? mainViewport
      setCustomViewport(
        panViewport(current, dx, dy, { width: layout.width, height: layout.mainHeight }),
      )
      drag.x = p.x
      drag.y = p.y
      return
    }

    const px = Math.min(Math.max(p.x, layout.left), layout.right) - layout.left
    const step = niceTickStep(mainViewport.xMax - mainViewport.xMin, 200)
    const minValue = Math.ceil(mainViewport.xMin / step) * step
    const maxValue = Math.floor(mainViewport.xMax / step) * step
    let value = Math.min(
      Math.max(Math.round((mainScales.x.invert(px) + drag.offsetX) / step) * step, minValue),
      maxValue,
    )
    if (drag.kind === 'a' && Number.isFinite(input.b)) value = Math.min(value, input.b - step)
    if (drag.kind === 'b' && Number.isFinite(input.a)) value = Math.max(value, input.a + step)
    value = Number(value.toPrecision(12))
    if (!Object.is(value, useCreaseStore.getState().input[drag.kind])) {
      drag.didChange = true
      setInput(drag.kind === 'a' ? { a: value } : { b: value })
    }
  }

  const endDrag = () => {
    const drag = dragRef.current
    if (drag && drag.kind !== 'pan' && drag.didChange && frozen) {
      useCreaseStore.getState().setCustomViewport(frozen.main)
    }
    dragRef.current = null
    setFrozen(null)
  }

  const toMainX = (x: number) => layout.left + mainScales.x(x)
  const toMainY = (y: number) => layout.mainTop + mainScales.y(y)
  const toDerivY = (y: number) => layout.derivTop + derivScales.y(y)

  const xSpan = mainViewport.xMax - mainViewport.xMin
  const ySpan = mainViewport.yMax - mainViewport.yMin
  const xMajorStep = niceTickStep(xSpan, Math.max(4, Math.min(9, Math.round(layout.width / 95))))
  const yMajorStep = niceTickStep(
    ySpan,
    Math.max(4, Math.min(8, Math.round(layout.mainHeight / 70))),
  )

  const xMajorTicks = generateTicks(mainViewport.xMin, mainViewport.xMax, xMajorStep)
  const yMajorTicks = generateTicks(mainViewport.yMin, mainViewport.yMax, yMajorStep)

  const xMinorStep = minorTickStep(xMajorStep, layout.width / xSpan)
  const yMinorStep = minorTickStep(yMajorStep, layout.mainHeight / ySpan)
  const xMinorTicks = xMinorStep
    ? generateTicks(mainViewport.xMin, mainViewport.xMax, xMinorStep).filter(
        (t) => !isMajorMultiple(t, xMajorStep),
      )
    : []
  const yMinorTicks = yMinorStep
    ? generateTicks(mainViewport.yMin, mainViewport.yMax, yMinorStep).filter(
        (t) => !isMajorMultiple(t, yMajorStep),
      )
    : []

  const derivYMajorStep = layers.derivativePlot
    ? niceTickStep(
        derivViewport.yMax - derivViewport.yMin,
        Math.max(3, Math.min(5, Math.round(layout.derivHeight / 50))),
      )
    : 1
  const derivYTicks = layers.derivativePlot
    ? generateTicks(derivViewport.yMin, derivViewport.yMax, derivYMajorStep)
    : []
  const yLabels = yAxisLabels(yMajorTicks, yMajorStep)
  const derivYLabels = yAxisLabels(derivYTicks, derivYMajorStep)

  const mainCurvePaths = useMemo(() => {
    if (!parsed) return []
    const segments = sampleCurve(parsed.f, mainViewport.xMin, mainViewport.xMax, CURVE_SAMPLES)
    return buildPaths(segments, mainScales, layout.left, layout.mainTop)
  }, [parsed, mainViewport.xMin, mainViewport.xMax, mainScales, layout.left, layout.mainTop])

  const derivCurvePaths = useMemo(() => {
    if (!parsed || !layers.derivativePlot) return []
    const segments = sampleCurve(parsed.df, derivViewport.xMin, derivViewport.xMax, CURVE_SAMPLES)
    return buildPaths(segments, derivScales, layout.left, layout.derivTop)
  }, [
    parsed,
    layers.derivativePlot,
    derivViewport.xMin,
    derivViewport.xMax,
    derivScales,
    layout.left,
    layout.derivTop,
  ])

  const activeA = validRun && rec ? rec.a : hasValidInputBounds ? input.a : null
  const activeB = validRun && rec ? rec.b : hasValidInputBounds ? input.b : null

  const activeCrease = useMemo(() => {
    if (!validRun || !rec) return null
    if (isPractice) {
      if (isFinal || !parsed) return null
      const c = (rec.a + rec.b) / 2
      return {
        c,
        fc: safeEval(parsed.f, c),
        dfc: safeEval(parsed.df, c),
      }
    }
    if (rec.c === null) return null
    return { c: rec.c, fc: rec.fc, dfc: rec.dfc }
  }, [validRun, rec, isPractice, isFinal, parsed])

  const prevCreases = useMemo(() => {
    if (!validRun || !layers.prevCreases) return []
    const sliceEnd = isPractice ? idx + 1 : idx
    return validRun.history
      .slice(1, sliceEnd)
      .map((r) => r.c)
      .filter((c): c is number => c !== null)
  }, [validRun, layers.prevCreases, isPractice, idx])

  const tangentEndpoints = useMemo(() => {
    if (
      !layers.tangent ||
      !activeCrease ||
      activeCrease.fc === null ||
      activeCrease.dfc === null ||
      !Number.isFinite(activeCrease.fc) ||
      !Number.isFinite(activeCrease.dfc)
    ) {
      return null
    }
    const [p0, p1] = tangentSegment(
      activeCrease.c,
      activeCrease.fc,
      activeCrease.dfc,
      mainScales,
      TANGENT_LENGTH_PX,
    )
    return [
      { x: layout.left + p0.x, y: layout.mainTop + p0.y },
      { x: layout.left + p1.x, y: layout.mainTop + p1.y },
    ] as const
  }, [layers.tangent, activeCrease, mainScales, layout.left, layout.mainTop])

  const clampToMainX = (px: number) => Math.max(layout.left, Math.min(layout.right, px))

  const showInitialBracketHighlight = validRun !== null || (parsed !== null && hasValidInputBounds)
  const pxA0 = toMainX(a0)
  const pxB0 = toMainX(b0)
  const boundGapPx = Math.max(0, pxB0 - pxA0)
  const boundHitTargets =
    boundGapPx < 32
      ? {
          a: { x: -24, width: 24 + boundGapPx / 2 },
          b: { x: -boundGapPx / 2, width: 24 + boundGapPx / 2 },
        }
      : {
          a: { x: -16, width: 32 },
          b: { x: -16, width: 32 },
        }
  const pxActiveA = activeA !== null ? toMainX(activeA) : pxA0
  const pxActiveB = activeB !== null ? toMainX(activeB) : pxB0

  const a0Visible = pxA0 >= layout.left - 4 && pxA0 <= layout.right + 4
  const b0Visible = pxB0 >= layout.left - 4 && pxB0 <= layout.right + 4
  const cX = activeCrease ? toMainX(activeCrease.c) : null
  const cVisible = cX !== null && cX >= layout.left - 2 && cX <= layout.right + 2

  // Nudge the `c` ruler badge horizontally if it approaches pinned `a` or `b` markers.
  let cBadgeX = cX ?? 0
  if (cX !== null) {
    if (a0Visible && Math.abs(cX - pxA0) < 20) {
      cBadgeX = pxA0 + 20
    } else if (b0Visible && Math.abs(cX - pxB0) < 20) {
      cBadgeX = pxB0 - 20
    }
    cBadgeX = Math.max(layout.left + 12, Math.min(layout.right - 12, cBadgeX))
  }

  const showOptimumMarker =
    validRun !== null &&
    isFinal &&
    Number.isFinite(validRun.xStar) &&
    Number.isFinite(validRun.fxStar)
  const optX = showOptimumMarker ? toMainX(validRun.xStar) : 0
  const optY = showOptimumMarker ? toMainY(validRun.fxStar) : 0

  const showActiveBoundLabels =
    validRun !== null &&
    rec !== null &&
    layers.labels &&
    (viewportMode === 'loupe' || pxActiveB - pxActiveA >= 50)

  const showStatusError =
    parsed !== null && result !== null && !result.ok && !isStale ? result.error.message : null
  const showInvalidBoundsNotice =
    parsed !== null && (result === null || isStale) && !hasValidInputBounds

  const zeroX = toMainX(0)
  const zeroY = toMainY(0)
  const derivZeroY = toDerivY(0)
  const xZeroInView = mainViewport.xMin <= 0 && mainViewport.xMax >= 0
  const yZeroInView = mainViewport.yMin <= 0 && mainViewport.yMax >= 0
  const derivZeroInView =
    layers.derivativePlot && derivViewport.yMin <= 0 && derivViewport.yMax >= 0

  const renderBracketRegions = (top: number, height: number) => {
    if (!showInitialBracketHighlight) return null
    const leftClampedA0 = clampToMainX(pxA0)
    const rightClampedB0 = clampToMainX(pxB0)
    const leftClampedA = clampToMainX(pxActiveA)
    const rightClampedB = clampToMainX(pxActiveB)

    const leftDiscardWidth =
      validRun && rec && idx >= 1 && rec.a > a0 ? Math.max(0, leftClampedA - leftClampedA0) : 0
    const rightDiscardWidth =
      validRun && rec && idx >= 1 && rec.b < b0 ? Math.max(0, rightClampedB0 - rightClampedB) : 0

    return (
      <g>
        {leftClampedA0 > layout.left && (
          <rect
            x={layout.left}
            y={top}
            width={leftClampedA0 - layout.left}
            height={height}
            fill="var(--frame)"
            fillOpacity={0.55}
          />
        )}
        {rightClampedB0 < layout.right && (
          <rect
            x={rightClampedB0}
            y={top}
            width={layout.right - rightClampedB0}
            height={height}
            fill="var(--frame)"
            fillOpacity={0.55}
          />
        )}
        {rightClampedB > leftClampedA && (
          <rect
            x={leftClampedA}
            y={top}
            width={rightClampedB - leftClampedA}
            height={height}
            fill="var(--paper-active)"
          />
        )}
        {layers.shading && leftDiscardWidth > 0 && (
          <g>
            <rect
              x={leftClampedA0}
              y={top}
              width={leftDiscardWidth}
              height={height}
              fill="var(--vellum)"
            />
            <rect
              x={leftClampedA - Math.min(8, leftDiscardWidth)}
              y={top}
              width={Math.min(8, leftDiscardWidth)}
              height={height}
              fill={`url(#${rightFoldShadowId})`}
            />
          </g>
        )}
        {layers.shading && rightDiscardWidth > 0 && (
          <g>
            <rect
              x={rightClampedB}
              y={top}
              width={rightDiscardWidth}
              height={height}
              fill="var(--vellum)"
            />
            <rect
              x={rightClampedB}
              y={top}
              width={Math.min(8, rightDiscardWidth)}
              height={height}
              fill={`url(#${leftFoldShadowId})`}
            />
          </g>
        )}
      </g>
    )
  }

  return (
    <section
      ref={containerRef}
      aria-label="GraphPaperCanvas"
      className={`relative w-full rounded-lg border border-hairline bg-paper overflow-hidden transition-[height] duration-200 ${
        layers.derivativePlot ? 'h-[580px]' : 'h-[460px]'
      }`}
    >
      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="block w-full h-full select-none"
        role="img"
        aria-label="Bisection optimization graph"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        style={{ touchAction: canInteract ? 'pan-y' : undefined }}
      >
        <defs>
          <clipPath id={mainClipId}>
            <rect
              x={layout.left}
              y={layout.mainTop}
              width={layout.width}
              height={layout.mainHeight}
            />
          </clipPath>
          {layers.derivativePlot && (
            <clipPath id={derivClipId}>
              <rect
                x={layout.left}
                y={layout.derivTop}
                width={layout.width}
                height={layout.derivHeight}
              />
            </clipPath>
          )}
          <linearGradient id={leftFoldShadowId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.1} />
            <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={rightFoldShadowId} x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.1} />
            <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
          </linearGradient>
        </defs>

        {/* Main plot base surface & bracket shading */}
        <rect
          x={layout.left}
          y={layout.mainTop}
          width={layout.width}
          height={layout.mainHeight}
          fill="var(--paper)"
        />
        {renderBracketRegions(layout.mainTop, layout.mainHeight)}

        {/* Adaptive minor & major drafting gridlines (main plot) */}
        <g clipPath={`url(#${mainClipId})`}>
          {xMinorTicks.map((t) => (
            <line
              key={`xmin-${t}`}
              x1={toMainX(t)}
              y1={layout.mainTop}
              x2={toMainX(t)}
              y2={layout.mainBottom}
              stroke="var(--grid-minor)"
              strokeWidth={1}
            />
          ))}
          {yMinorTicks.map((t) => (
            <line
              key={`ymin-${t}`}
              x1={layout.left}
              y1={toMainY(t)}
              x2={layout.right}
              y2={toMainY(t)}
              stroke="var(--grid-minor)"
              strokeWidth={1}
            />
          ))}
          {xMajorTicks.map((t) => (
            <line
              key={`xmaj-${t}`}
              x1={toMainX(t)}
              y1={layout.mainTop}
              x2={toMainX(t)}
              y2={layout.mainBottom}
              stroke="var(--grid-major)"
              strokeWidth={1}
            />
          ))}
          {yMajorTicks.map((t) => (
            <line
              key={`ymaj-${t}`}
              x1={layout.left}
              y1={toMainY(t)}
              x2={layout.right}
              y2={toMainY(t)}
              stroke="var(--grid-major)"
              strokeWidth={1}
            />
          ))}
          {xMajorTicks.flatMap((tx) =>
            yMajorTicks.map((ty) => (
              <circle
                key={`dot-${tx}-${ty}`}
                cx={toMainX(tx)}
                cy={toMainY(ty)}
                r={0.9}
                fill="var(--grid-major)"
                fillOpacity={0.65}
              />
            )),
          )}

          {/* Stronger x = 0 and y = 0 axes when visible */}
          {xZeroInView && (
            <line
              x1={zeroX}
              y1={layout.mainTop}
              x2={zeroX}
              y2={layout.mainBottom}
              stroke="var(--ink-muted)"
              strokeOpacity={0.6}
              strokeWidth={1.25}
            />
          )}
          {yZeroInView && (
            <line
              x1={layout.left}
              y1={zeroY}
              x2={layout.right}
              y2={zeroY}
              stroke="var(--ink-muted)"
              strokeOpacity={0.6}
              strokeWidth={1.25}
            />
          )}

          {/* Initial bracket lines when unsolved/stale */}
          {showInitialBracketHighlight &&
            !validRun &&
            [pxA0, pxB0].map((px, i) => (
              <line
                key={`init-bound-${i}`}
                x1={px}
                y1={layout.mainTop}
                x2={px}
                y2={layout.mainBottom}
                stroke="var(--ink-muted)"
                strokeOpacity={0.5}
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
            ))}

          {/* Active bracket boundary lines */}
          {validRun && rec && (
            <g>
              {rec.a > a0 && a0Visible && (
                <line
                  x1={pxA0}
                  y1={layout.mainTop}
                  x2={pxA0}
                  y2={layout.mainBottom}
                  stroke="var(--hairline)"
                  strokeWidth={1}
                />
              )}
              {rec.b < b0 && b0Visible && (
                <line
                  x1={pxB0}
                  y1={layout.mainTop}
                  x2={pxB0}
                  y2={layout.mainBottom}
                  stroke="var(--hairline)"
                  strokeWidth={1}
                />
              )}
              <line
                x1={pxActiveA}
                y1={layout.mainTop}
                x2={pxActiveA}
                y2={layout.mainBottom}
                stroke="var(--ink-muted)"
                strokeOpacity={0.65}
                strokeWidth={1.25}
              />
              <line
                x1={pxActiveB}
                y1={layout.mainTop}
                x2={pxActiveB}
                y2={layout.mainBottom}
                stroke="var(--ink-muted)"
                strokeOpacity={0.65}
                strokeWidth={1.25}
              />
            </g>
          )}

          {/* Earlier crease trails */}
          {prevCreases.map((cVal, i) => {
            const px = toMainX(cVal)
            return (
              <line
                key={`prev-crease-${i}-${cVal}`}
                x1={px}
                y1={layout.mainTop}
                x2={px}
                y2={layout.mainBottom}
                stroke="var(--ink-muted)"
                strokeOpacity={0.35}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )
          })}

          {/* f(x) curve */}
          {mainCurvePaths.map((d, i) => (
            <path
              key={`f-seg-${i}`}
              d={d}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Active midpoint crease, tangent, and open-ring marker */}
          {activeCrease && cX !== null && (
            <g>
              <line
                x1={cX}
                y1={layout.mainTop}
                x2={cX}
                y2={layout.mainBottom}
                stroke="var(--accent)"
                strokeWidth={1.75}
                strokeDasharray="5 3"
              />
              {tangentEndpoints && (
                <line
                  x1={tangentEndpoints[0].x}
                  y1={tangentEndpoints[0].y}
                  x2={tangentEndpoints[1].x}
                  y2={tangentEndpoints[1].y}
                  stroke="var(--accent)"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                />
              )}
              {activeCrease.fc !== null && Number.isFinite(activeCrease.fc) && (
                <circle
                  cx={cX}
                  cy={toMainY(activeCrease.fc)}
                  r={4.5}
                  fill="var(--paper-active)"
                  stroke="var(--accent)"
                  strokeWidth={2}
                />
              )}
            </g>
          )}

          {/* Optimum / Stationary point marker */}
          {showOptimumMarker && (
            <circle
              cx={optX}
              cy={optY}
              r={4.5}
              fill="var(--accent)"
              stroke="var(--paper-active)"
              strokeWidth={1.5}
            />
          )}
        </g>

        {/* Main plot border */}
        <rect
          x={layout.left}
          y={layout.mainTop}
          width={layout.width}
          height={layout.mainHeight}
          fill="none"
          stroke="var(--hairline)"
          strokeWidth={1}
        />

        {/* Point & bracket labels inside main plot (clipped only if needed, kept inside bounds) */}
        {layers.labels && (
          <g>
            {activeCrease &&
              activeCrease.fc !== null &&
              Number.isFinite(activeCrease.fc) &&
              cVisible &&
              (() => {
                const cy = toMainY(activeCrease.fc)
                if (cy < layout.mainTop - 4 || cy > layout.mainBottom + 4) return null
                const labelText = `(${formatAtResolution(activeCrease.c, rec!.width / 10)}, ${formatAtResolution(activeCrease.fc, yMajorStep / 10)})`
                const width = pillWidth(labelText)
                const preferRight = cX! + 10 + width <= layout.right - 4
                const rawX = preferRight ? cX! + 10 : cX! - 10 - width
                const placeBelow = showOptimumMarker || cy - 28 < layout.mainTop + 4
                const rawY = placeBelow ? cy + 12 : cy - 26
                return (
                  <PillBadge
                    x={clampRectX(rawX, width, layout.left, layout.right)}
                    y={clampRectY(rawY, 20, layout.mainTop, layout.mainBottom)}
                    text={labelText}
                    stroke="var(--accent)"
                  />
                )
              })()}

            {showOptimumMarker &&
              optX >= layout.left - 4 &&
              optX <= layout.right + 4 &&
              optY >= layout.mainTop - 4 &&
              optY <= layout.mainBottom + 4 &&
              (() => {
                const title = stationaryTitle(validRun, input.objective)
                const labelText = `${title}: x* = ${formatAtResolution(validRun.xStar, validRun.finalWidth / 10)}`
                const width = pillWidth(labelText)
                const rawX = optX - width / 2
                const rawY = optY - 28 < layout.mainTop + 4 ? optY + 12 : optY - 28
                return (
                  <PillBadge
                    x={clampRectX(rawX, width, layout.left, layout.right)}
                    y={clampRectY(rawY, 20, layout.mainTop, layout.mainBottom)}
                    text={labelText}
                    stroke="var(--accent)"
                    textColor="var(--accent)"
                  />
                )
              })()}

            {showActiveBoundLabels &&
              rec &&
              (() => {
                const aText = `a=${formatAtResolution(rec.a, rec.width / 10)}`
                const bText = `b=${formatAtResolution(rec.b, rec.width / 10)}`
                const aW = pillWidth(aText)
                const bW = pillWidth(bText)
                const fitsInside = pxActiveB - pxActiveA >= aW + bW + 14
                const aX = clampRectX(
                  fitsInside ? pxActiveA + 4 : pxActiveA - aW - 4,
                  aW,
                  layout.left,
                  layout.right,
                )
                const bX = clampRectX(
                  fitsInside ? pxActiveB - bW - 4 : pxActiveB + 4,
                  bW,
                  layout.left,
                  layout.right,
                )
                const showA = pxActiveA >= layout.left - 4 && pxActiveA <= layout.right - aW - 4
                const showB =
                  pxActiveB >= layout.left + bW + 4 &&
                  pxActiveB <= layout.right + 4 &&
                  (!showA || bX >= aX + aW + 6)
                return (
                  <g>
                    {showA && <PillBadge x={aX} y={layout.mainBottom - 26} text={aText} />}
                    {showB && <PillBadge x={bX} y={layout.mainBottom - 26} text={bText} />}
                  </g>
                )
              })()}
          </g>
        )}

        {/* Top drafting ruler (below the 52px top clearance for GraphControls) */}
        <g aria-label="Drafting ruler">
          <line
            x1={layout.left}
            y1={layout.mainTop}
            x2={layout.right}
            y2={layout.mainTop}
            stroke="var(--ink-muted)"
            strokeWidth={1}
          />
          {xMinorTicks.map((t) => (
            <line
              key={`rmin-${t}`}
              x1={toMainX(t)}
              y1={layout.mainTop - 4}
              x2={toMainX(t)}
              y2={layout.mainTop}
              stroke="var(--ink-muted)"
              strokeOpacity={0.45}
              strokeWidth={1}
            />
          ))}
          {xMajorTicks.map((t) => (
            <line
              key={`rmaj-${t}`}
              x1={toMainX(t)}
              y1={layout.mainTop - 7}
              x2={toMainX(t)}
              y2={layout.mainTop}
              stroke="var(--ink-muted)"
              strokeWidth={1}
            />
          ))}

          {/* Initial [a0, b0] base track and active [rec.a, rec.b] ruler bar */}
          {showInitialBracketHighlight && (
            <g>
              {clampToMainX(pxB0) > clampToMainX(pxA0) && (
                <line
                  x1={clampToMainX(pxA0)}
                  y1={layout.mainTop - 2}
                  x2={clampToMainX(pxB0)}
                  y2={layout.mainTop - 2}
                  stroke="var(--hairline)"
                  strokeWidth={3}
                />
              )}
              {clampToMainX(pxActiveB) > clampToMainX(pxActiveA) && (
                <rect
                  x={clampToMainX(pxActiveA)}
                  y={layout.mainTop - 3.5}
                  width={clampToMainX(pxActiveB) - clampToMainX(pxActiveA)}
                  height={3}
                  rx={1.5}
                  fill="var(--accent)"
                  fillOpacity={0.45}
                />
              )}
            </g>
          )}

          {/* Earlier crease ruler ticks */}
          {prevCreases.map((cVal, i) => {
            const px = toMainX(cVal)
            if (px < layout.left || px > layout.right) return null
            return (
              <line
                key={`rprev-${i}-${cVal}`}
                x1={px}
                y1={layout.mainTop - 8}
                x2={px}
                y2={layout.mainTop}
                stroke="var(--ink-muted)"
                strokeOpacity={0.55}
                strokeWidth={1.25}
              />
            )
          })}

          {/* Pinned `a` and `b` markers at [a0, b0] */}
          {showInitialBracketHighlight && a0Visible && (
            <g
              className={canInteract ? 'cursor-ew-resize' : undefined}
              transform={`translate(${pxA0}, ${layout.mainTop})`}
            >
              <rect
                data-bound="a"
                style={{ touchAction: canInteract ? 'none' : undefined }}
                x={boundHitTargets.a.x}
                y={-28}
                width={boundHitTargets.a.width}
                height={40}
                fill="transparent"
                pointerEvents="all"
              />
              <g pointerEvents="none">
                <polygon points="0,0 -4,-6 4,-6" fill="var(--ink)" />
                <rect
                  x={-9}
                  y={-22}
                  width={18}
                  height={15}
                  rx={3}
                  fill="var(--paper-active)"
                  stroke="var(--hairline)"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={-11}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={600}
                  fill="var(--ink)"
                  style={{ fontFamily: 'var(--mono)' }}
                >
                  a
                </text>
              </g>
            </g>
          )}
          {showInitialBracketHighlight && b0Visible && (
            <g
              className={canInteract ? 'cursor-ew-resize' : undefined}
              transform={`translate(${pxB0}, ${layout.mainTop})`}
            >
              <rect
                data-bound="b"
                style={{ touchAction: canInteract ? 'none' : undefined }}
                x={boundHitTargets.b.x}
                y={-28}
                width={boundHitTargets.b.width}
                height={40}
                fill="transparent"
                pointerEvents="all"
              />
              <g pointerEvents="none">
                <polygon points="0,0 -4,-6 4,-6" fill="var(--ink)" />
                <rect
                  x={-9}
                  y={-22}
                  width={18}
                  height={15}
                  rx={3}
                  fill="var(--paper-active)"
                  stroke="var(--hairline)"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={-11}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={600}
                  fill="var(--ink)"
                  style={{ fontFamily: 'var(--mono)' }}
                >
                  b
                </text>
              </g>
            </g>
          )}

          {/* Contrasting `c` ruler badge */}
          {cVisible && cX !== null && (
            <g>
              <polygon
                points={`${cX},${layout.mainTop} ${cX - 4},${layout.mainTop - 6} ${cX + 4},${layout.mainTop - 6}`}
                fill="var(--accent)"
              />
              <rect
                x={cBadgeX - 9}
                y={layout.mainTop - 22}
                width={18}
                height={15}
                rx={3}
                fill="var(--accent)"
              />
              <text
                x={cBadgeX}
                y={layout.mainTop - 11}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--paper-active)"
                style={{ fontFamily: 'var(--mono)' }}
              >
                c
              </text>
            </g>
          )}
        </g>

        {/* Left Y axis ticks & f(x) title */}
        <g>
          {yMajorTicks.map((t, i) => {
            const py = toMainY(t)
            if (py < layout.mainTop + 6 || py > layout.mainBottom - 6) return null
            return (
              <g key={`ytick-${t}`}>
                <line
                  x1={layout.left - 4}
                  y1={py}
                  x2={layout.left}
                  y2={py}
                  stroke="var(--ink-muted)"
                  strokeWidth={1}
                />
                <text
                  x={layout.left - 8}
                  y={py + 3.5}
                  textAnchor="end"
                  fontSize={11}
                  fill="var(--ink-muted)"
                  className="tabular"
                  style={{ fontFamily: 'var(--mono)' }}
                >
                  {yLabels.labels[i]}
                </text>
              </g>
            )
          })}
          <text
            x={16}
            y={layout.mainTop + layout.mainHeight / 2}
            textAnchor="middle"
            fontSize={12}
            fontStyle="italic"
            fill="var(--ink)"
            transform={`rotate(-90 16 ${layout.mainTop + layout.mainHeight / 2})`}
            style={{ fontFamily: 'var(--serif)' }}
          >
            {offsetTitle('f(x)', yLabels.base)}
          </text>
        </g>

        {/* Synchronized f'(x) subplot */}
        {layers.derivativePlot && (
          <g>
            <text
              x={layout.left}
              y={layout.derivTop - 7}
              fontSize={11.5}
              fontWeight={600}
              fill="var(--accent-2)"
              style={{ fontFamily: 'var(--serif)' }}
            >
              {offsetTitle('f′(x)', derivYLabels.base)}
            </text>
            <rect
              x={layout.left}
              y={layout.derivTop}
              width={layout.width}
              height={layout.derivHeight}
              fill="var(--paper)"
            />
            {renderBracketRegions(layout.derivTop, layout.derivHeight)}

            <g clipPath={`url(#${derivClipId})`}>
              {xMajorTicks.map((t) => (
                <line
                  key={`dxmaj-${t}`}
                  x1={toMainX(t)}
                  y1={layout.derivTop}
                  x2={toMainX(t)}
                  y2={layout.derivBottom}
                  stroke="var(--grid-minor)"
                  strokeWidth={1}
                />
              ))}
              {derivYTicks.map((t) => (
                <line
                  key={`dymaj-${t}`}
                  x1={layout.left}
                  y1={toDerivY(t)}
                  x2={layout.right}
                  y2={toDerivY(t)}
                  stroke="var(--grid-major)"
                  strokeWidth={1}
                />
              ))}
              {xMajorTicks.flatMap((tx) =>
                derivYTicks.map((ty) => (
                  <circle
                    key={`ddot-${tx}-${ty}`}
                    cx={toMainX(tx)}
                    cy={toDerivY(ty)}
                    r={0.9}
                    fill="var(--grid-major)"
                    fillOpacity={0.65}
                  />
                )),
              )}
              {derivZeroInView && (
                <line
                  x1={layout.left}
                  y1={derivZeroY}
                  x2={layout.right}
                  y2={derivZeroY}
                  stroke="var(--ink-muted)"
                  strokeDasharray="4 3"
                  strokeWidth={1.25}
                />
              )}
              {prevCreases.map((cVal, i) => {
                const px = toMainX(cVal)
                return (
                  <line
                    key={`dprev-${i}-${cVal}`}
                    x1={px}
                    y1={layout.derivTop}
                    x2={px}
                    y2={layout.derivBottom}
                    stroke="var(--ink-muted)"
                    strokeOpacity={0.3}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )
              })}
              {derivCurvePaths.map((d, i) => (
                <path
                  key={`df-seg-${i}`}
                  d={d}
                  fill="none"
                  stroke="var(--accent-2)"
                  strokeWidth={1.85}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {activeCrease && cX !== null && (
                <g>
                  <line
                    x1={cX}
                    y1={layout.derivTop}
                    x2={cX}
                    y2={layout.derivBottom}
                    stroke="var(--accent)"
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                  />
                  {activeCrease.dfc !== null && Number.isFinite(activeCrease.dfc) && (
                    <circle
                      cx={cX}
                      cy={toDerivY(activeCrease.dfc)}
                      r={4}
                      fill="var(--accent-2)"
                      stroke="var(--paper-active)"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              )}
            </g>

            <rect
              x={layout.left}
              y={layout.derivTop}
              width={layout.width}
              height={layout.derivHeight}
              fill="none"
              stroke="var(--hairline)"
              strokeWidth={1}
            />

            {derivYTicks.map((t, i) => {
              const py = toDerivY(t)
              if (py < layout.derivTop + 6 || py > layout.derivBottom - 6) return null
              return (
                <g key={`dytick-${t}`}>
                  <line
                    x1={layout.left - 4}
                    y1={py}
                    x2={layout.left}
                    y2={py}
                    stroke="var(--ink-muted)"
                    strokeWidth={1}
                  />
                  <text
                    x={layout.left - 8}
                    y={py + 3.5}
                    textAnchor="end"
                    fontSize={10.5}
                    fill="var(--ink-muted)"
                    className="tabular"
                    style={{ fontFamily: 'var(--mono)' }}
                  >
                    {derivYLabels.labels[i]}
                  </text>
                </g>
              )
            })}
          </g>
        )}

        {/* Bottom X axis ticks & title */}
        <g>
          {xMajorTicks.map((t) => {
            const px = toMainX(t)
            if (px < layout.left + 8 || px > layout.right - 8) return null
            return (
              <g key={`xtick-${t}`}>
                <line
                  x1={px}
                  y1={layout.bottomAxisY}
                  x2={px}
                  y2={layout.bottomAxisY + 4}
                  stroke="var(--ink-muted)"
                  strokeWidth={1}
                />
                <text
                  x={px}
                  y={layout.bottomAxisY + 17}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--ink-muted)"
                  className="tabular"
                  style={{ fontFamily: 'var(--mono)' }}
                >
                  {formatAtResolution(t, xMajorStep)}
                </text>
              </g>
            )
          })}
          <text
            x={layout.left + layout.width / 2}
            y={size.height - 6}
            textAnchor="middle"
            fontSize={12}
            fontStyle="italic"
            fill="var(--ink)"
            style={{ fontFamily: 'var(--serif)' }}
          >
            x
          </text>
        </g>
      </svg>

      {/* Non-crashing state notices */}
      {parsed === null && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="rounded-md border border-hairline bg-paper-active/95 px-4 py-2.5 text-sm text-ink-muted shadow-xs">
            {parseError ?? 'Enter a valid expression in x.'}
          </div>
        </div>
      )}

      {showInvalidBoundsNotice && (
        <div className="pointer-events-none absolute bottom-10 left-16 rounded-md border border-hairline bg-paper-active/95 px-3 py-1.5 text-xs text-ink-muted">
          Left bound a must be less than right bound b.
        </div>
      )}

      {showStatusError && (
        <div className="tabular pointer-events-none absolute bottom-11 left-18 max-w-md rounded-md border border-accent/40 bg-paper-active/95 px-3 py-1.5 text-xs text-ink">
          {showStatusError}
        </div>
      )}
    </section>
  )
}
