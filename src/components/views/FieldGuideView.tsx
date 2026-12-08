import katex from 'katex'
import { ArrowRight, Check } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { parseExpression } from '@/engine/parser'
import { PRESETS } from '@/engine/presets'
import type { ParsedFunction, Preset, SolverInput } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { formatNumber } from '@/utils/formatters'
import {
  createScales,
  fitViewport,
  generateTicks,
  niceTickStep,
  sampleCurve,
  type Point,
  type Scales,
  type Viewport,
} from '@/utils/viewport'

type GuideFilter = 'all' | 'valid' | 'pitfall'

const PLOT_WIDTH = 280
const PLOT_HEIGHT = 128
const PLOT_PAD_X = 8
const PLOT_PAD_Y = 8
const INNER_WIDTH = PLOT_WIDTH - PLOT_PAD_X * 2
const INNER_HEIGHT = PLOT_HEIGHT - PLOT_PAD_Y * 2

function normalizeExpr(expr: string): string {
  return expr.trim().replace(/\s+/g, '')
}

function isPresetActive(preset: Preset, input: SolverInput): boolean {
  return (
    normalizeExpr(preset.input.expr) === normalizeExpr(input.expr) &&
    preset.input.a === input.a &&
    preset.input.b === input.b &&
    preset.input.tol === input.tol &&
    preset.input.kMax === input.kMax &&
    preset.input.objective === input.objective
  )
}

function safeParsePreset(expr: string): ParsedFunction | null {
  try {
    return parseExpression(expr)
  } catch {
    return null
  }
}

/** Ensures a finite plotting viewport even for presets with partial domain gaps like ln(x). */
function safeViewport(f: ((x: number) => number) | null, a: number, b: number): Viewport {
  const fitted = fitViewport(f, a, b, { xPadFraction: 0.24, yPadFraction: 0.2 })
  if (Number.isFinite(fitted.yMin) && Number.isFinite(fitted.yMax) && fitted.yMax > fitted.yMin) {
    return fitted
  }

  if (f) {
    const validYs: number[] = []
    const steps = 120
    for (let i = 0; i <= steps; i++) {
      const x = fitted.xMin + (i / steps) * (fitted.xMax - fitted.xMin)
      try {
        const y = f(x)
        if (typeof y === 'number' && Number.isFinite(y)) {
          validYs.push(y)
        }
      } catch {
        // Ignore undefined domain points.
      }
    }
    if (validYs.length > 0) {
      const yLo = Math.min(...validYs)
      const yHi = Math.max(...validYs)
      const pad = yHi - yLo > 1e-9 ? (yHi - yLo) * 0.2 : 1
      return { ...fitted, yMin: yLo - pad, yMax: yHi + pad }
    }
  }

  return { ...fitted, yMin: -5, yMax: 5 }
}

/** Splits sampled segments cleanly across non-finite points so undefined domains never draw artifacts. */
function buildPaths(
  segments: Point[][],
  scales: Scales,
  xOffset: number,
  yOffset: number,
): string[] {
  const paths: string[] = []
  for (const seg of segments) {
    let d = ''
    let count = 0
    for (let i = 0; i < seg.length; i++) {
      const px = xOffset + scales.x(seg[i].x)
      const py = yOffset + scales.y(seg[i].y)
      if (!Number.isFinite(px) || !Number.isFinite(py)) {
        if (count >= 2) paths.push(d)
        d = ''
        count = 0
        continue
      }
      d += `${count === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`
      count++
    }
    if (count >= 2) paths.push(d)
  }
  return paths
}

function MiniPlot({ preset, f }: { preset: Preset; f: ((x: number) => number) | null }) {
  const clipId = useId()
  const { a, b } = preset.input

  const { xTicks, yTicks, xA, xB, zeroX, zeroY, xZeroInView, yZeroInView, curvePaths } =
    useMemo(() => {
      const viewport = safeViewport(f, a, b)
      const scales = createScales(viewport, { width: INNER_WIDTH, height: INNER_HEIGHT })
      const toX = (x: number) => PLOT_PAD_X + scales.x(x)
      const toY = (y: number) => PLOT_PAD_Y + scales.y(y)

      const xStep = niceTickStep(viewport.xMax - viewport.xMin, 5)
      const yStep = niceTickStep(viewport.yMax - viewport.yMin, 4)

      const segments = f ? sampleCurve(f, viewport.xMin, viewport.xMax, 180) : []

      return {
        xTicks: generateTicks(viewport.xMin, viewport.xMax, xStep).map(toX),
        yTicks: generateTicks(viewport.yMin, viewport.yMax, yStep).map(toY),
        xA: Math.max(PLOT_PAD_X, Math.min(PLOT_PAD_X + INNER_WIDTH, toX(a))),
        xB: Math.max(PLOT_PAD_X, Math.min(PLOT_PAD_X + INNER_WIDTH, toX(b))),
        zeroX: toX(0),
        zeroY: toY(0),
        xZeroInView: viewport.xMin <= 0 && viewport.xMax >= 0,
        yZeroInView: viewport.yMin <= 0 && viewport.yMax >= 0,
        curvePaths: buildPaths(segments, scales, PLOT_PAD_X, PLOT_PAD_Y),
      }
    }, [f, a, b])

  const innerRight = PLOT_PAD_X + INNER_WIDTH
  const innerBottom = PLOT_PAD_Y + INNER_HEIGHT

  return (
    <svg
      width={PLOT_WIDTH}
      height={PLOT_HEIGHT}
      viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
      role="img"
      aria-label={`Graph preview of ${preset.title}`}
      className="block aspect-[35/16] h-auto w-full select-none"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={PLOT_PAD_X} y={PLOT_PAD_Y} width={INNER_WIDTH} height={INNER_HEIGHT} />
        </clipPath>
      </defs>

      <rect x={0} y={0} width={PLOT_WIDTH} height={PLOT_HEIGHT} fill="var(--paper)" />

      <g clipPath={`url(#${clipId})`}>
        {xA > PLOT_PAD_X && (
          <rect
            x={PLOT_PAD_X}
            y={PLOT_PAD_Y}
            width={xA - PLOT_PAD_X}
            height={INNER_HEIGHT}
            fill="var(--frame)"
            fillOpacity={0.55}
          />
        )}
        {xB < innerRight && (
          <rect
            x={xB}
            y={PLOT_PAD_Y}
            width={innerRight - xB}
            height={INNER_HEIGHT}
            fill="var(--frame)"
            fillOpacity={0.55}
          />
        )}
        {xB > xA && (
          <rect
            x={xA}
            y={PLOT_PAD_Y}
            width={xB - xA}
            height={INNER_HEIGHT}
            fill="var(--paper-active)"
          />
        )}

        {xTicks.map((px, i) => (
          <line
            key={`x-${i}`}
            x1={px}
            y1={PLOT_PAD_Y}
            x2={px}
            y2={innerBottom}
            stroke="var(--grid-minor)"
            strokeWidth={1}
          />
        ))}
        {yTicks.map((py, i) => (
          <line
            key={`y-${i}`}
            x1={PLOT_PAD_X}
            y1={py}
            x2={innerRight}
            y2={py}
            stroke="var(--grid-minor)"
            strokeWidth={1}
          />
        ))}

        {xZeroInView && (
          <line
            x1={zeroX}
            y1={PLOT_PAD_Y}
            x2={zeroX}
            y2={innerBottom}
            stroke="var(--ink-muted)"
            strokeOpacity={0.55}
            strokeWidth={1}
          />
        )}
        {yZeroInView && (
          <line
            x1={PLOT_PAD_X}
            y1={zeroY}
            x2={innerRight}
            y2={zeroY}
            stroke="var(--ink-muted)"
            strokeOpacity={0.55}
            strokeWidth={1}
          />
        )}

        <line
          x1={xA}
          y1={PLOT_PAD_Y}
          x2={xA}
          y2={innerBottom}
          stroke="var(--ink-muted)"
          strokeOpacity={0.75}
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <line
          x1={xB}
          y1={PLOT_PAD_Y}
          x2={xB}
          y2={innerBottom}
          stroke="var(--ink-muted)"
          strokeOpacity={0.75}
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {curvePaths.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  )
}

/** Grid of Field Guide lesson cards with mini plots and Load Lesson actions. */
export function FieldGuideView() {
  const solvedInput = useCreaseStore((s) => s.solvedInput)
  const isStale = useCreaseStore(selectIsStale)
  const loadPreset = useCreaseStore((s) => s.loadPreset)
  const [filter, setFilter] = useState<GuideFilter>('all')

  const cards = useMemo(
    () =>
      PRESETS.map((preset, index) => {
        const parsed = safeParsePreset(preset.input.expr)
        const fHtml = parsed
          ? katex.renderToString(parsed.fTex, { throwOnError: false, displayMode: false })
          : null
        return {
          preset,
          indexLabel: String(index + 1).padStart(2, '0'),
          f: parsed?.f ?? null,
          fHtml,
        }
      }),
    [],
  )

  const validCount = cards.filter((c) => c.preset.tag === 'valid').length
  const pitfallCount = cards.filter((c) => c.preset.tag === 'pitfall').length

  const visibleCards = useMemo(() => {
    if (filter === 'all') return cards
    return cards.filter((c) => c.preset.tag === filter)
  }, [cards, filter])

  const filterOptions: { id: GuideFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: cards.length },
    { id: 'valid', label: 'Valid', count: validCount },
    { id: 'pitfall', label: 'Pitfalls', count: pitfallCount },
  ]

  return (
    <section
      aria-label="Field Guide"
      className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-4 px-3 py-3 sm:gap-5 sm:px-5 sm:py-4 lg:px-6 lg:py-6"
    >
      <header className="flex flex-col gap-3 border-b border-hairline pb-4 min-[960px]:flex-row min-[960px]:items-end min-[960px]:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Field Guide
          </h2>
          <p className="mt-1 text-xs text-ink-muted sm:text-sm">
            Curated lessons illustrating clean convergence and classic Bisection Method pitfalls.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter lessons"
          className="grid w-full grid-cols-3 rounded-md border border-hairline bg-frame p-0.5 sm:inline-flex sm:w-auto sm:self-start"
        >
          {filterOptions.map((option) => {
            const active = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.id)}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 sm:min-h-0 ${
                  active ? 'bg-paper-active text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span>{option.label}</span>
                <span className="tabular text-ink-muted">{option.count}</span>
              </button>
            )
          })}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleCards.map(({ preset, indexLabel, f, fHtml }) => {
          const isLoaded = solvedInput !== null && !isStale && isPresetActive(preset, solvedInput)
          const isValid = preset.tag === 'valid'
          const objectiveLabel = preset.input.objective === 'minimize' ? 'Minimize' : 'Maximize'

          return (
            <article
              key={preset.id}
              className={`flex min-w-0 flex-col rounded-lg border bg-paper-active p-4 transition-colors duration-150 ${
                isLoaded ? 'border-accent/60' : 'border-hairline'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-baseline gap-2">
                  <span className="tabular font-mono text-xs text-ink-muted">{indexLabel}</span>
                  <h3 className="truncate font-serif text-lg font-semibold text-ink">
                    {preset.title}
                  </h3>
                </div>

                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${
                    isValid ? 'bg-valid-surface text-valid' : 'bg-danger-surface text-danger'
                  }`}
                >
                  {isValid ? 'Valid' : 'Pitfall'}
                </span>
              </div>

              <div className="mt-3 overflow-hidden rounded-md border border-hairline bg-paper">
                <MiniPlot preset={preset} f={f} />
              </div>

              <div className="mt-3 rounded-md border border-hairline bg-paper px-3 py-2">
                <div className="flex items-center gap-2 text-sm text-ink">
                  <span className="shrink-0 select-none font-serif italic text-ink-muted">
                    f(x) =
                  </span>
                  {fHtml ? (
                    <span
                      className="block min-w-0 max-w-full overflow-x-auto overflow-y-hidden py-1 leading-normal"
                      dangerouslySetInnerHTML={{ __html: fHtml }}
                    />
                  ) : (
                    <code className="font-mono text-xs text-ink">{preset.input.expr}</code>
                  )}
                </div>

                <div className="tabular mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-1.5 text-xs text-ink-muted">
                  <span>{objectiveLabel}</span>
                  <span>
                    [{formatNumber(preset.input.a)}, {formatNumber(preset.input.b)}]
                  </span>
                  <span>ε = {formatNumber(preset.input.tol)}</span>
                </div>
              </div>

              <div className="mt-3 flex-1 space-y-1.5">
                <p className="text-sm font-medium leading-snug text-ink">{preset.objective}</p>
                <p className="text-xs leading-relaxed text-ink-muted">{preset.explanation}</p>
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-hairline pt-3">
                {isLoaded && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                    <Check size={13} aria-hidden="true" />
                    <span>Currently loaded</span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => loadPreset(preset.id)}
                  className={`inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors duration-150 sm:min-h-0 ${
                    isLoaded
                      ? 'border-hairline-strong bg-frame text-ink hover:bg-paper'
                      : 'border-accent bg-accent text-paper-active hover:bg-accent/90'
                  }`}
                >
                  <span>Load Lesson</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
