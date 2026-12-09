import katex from 'katex'
import { ArrowUpRight, RotateCcw } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { isTinyTolerance, MAX_BOUND, resolveKMax, theoreticalBound } from '@/engine/bisection'
import { useCreaseStore } from '@/store/useCreaseStore'
import { formatNumber } from '@/utils/formatters'

const TOL_PRESETS = ['0.1', '0.01', '1e-4', '1e-6', '1e-9'] as const

const CAVEATS: {
  title: string
  summary: string
  detail: ReactNode
  presetId?: string
  presetLabel?: string
}[] = [
  {
    title: 'Multiple local optima (non-unimodal)',
    summary: 'Bisection requires a single sign change of f′(x) inside [a, b].',
    detail:
      'If f′ changes sign more than once, the algorithm still converges to one stationary point, ' +
      'but it can discard a deeper valley or higher peak in the other half.',
    presetId: 'double-valley',
    presetLabel: 'Double Valley',
  },
  {
    title: 'Flat inflection points',
    summary: 'f′(c) = 0 alone does not prove c is a minimum or maximum.',
    detail:
      'When a midpoint hits a smooth f′(c) = 0, the run always stops—even at an inflection. ' +
      'Crease checks slopes just left and right of c to label it a local min, local max, or inflection.',
    presetId: 'flat-inflection',
    presetLabel: 'Flat Inflection',
  },
  {
    title: 'Boundary optima & monotonic curves',
    summary: 'An extremum can sit on an endpoint instead of inside (a, b).',
    detail: (
      <>
        If f′(a) and f′(b) share the same sign, there is no sign change to bisect and the solver
        reports an error. If an endpoint has a zero slope or corner that is already the optimum,
        Crease returns it immediately in <span className="tabular">0</span> iterations.
      </>
    ),
    presetId: 'boundary-optimum',
    presetLabel: 'Boundary Optimum',
  },
  {
    title: 'Mismatched objective',
    summary: 'Minimize and Maximize require opposite endpoint slope signs.',
    detail:
      'A bracket with f′(a) > 0 and f′(b) < 0 frames a peak, not a valley. If the objective ' +
      'does not match, Crease does not iterate. It reports an error and suggests switching.',
    presetId: 'wrong-direction',
    presetLabel: 'Wrong Direction',
  },
  {
    title: 'Discontinuities, poles & domain gaps',
    summary: 'f(x) must be finite and f′(x) must not blow up on [a, b].',
    detail:
      'Functions like ln(x), √x, or 1/x fail if the bracket crosses an undefined region or ' +
      'vertical asymptote. Corners where f stays finite (like |x|) are supported using one-sided slopes.',
    presetId: 'off-the-map',
    presetLabel: 'Off the Map',
  },
  {
    title: 'Floating-point limits & iteration cap',
    summary: 'Double precision limits how small ε can get relative to |a| and |b|.',
    detail:
      'When ε approaches machine precision, (a + b) / 2 can stop separating from a or b before ' +
      'the theoretical bound is reached. The safeguard kMax also stops very long runs early.',
  },
]

const INPUT_CLASS =
  'tabular w-full rounded-md border border-hairline bg-paper-active px-2.5 py-1.5 font-mono text-sm text-ink focus:border-accent-2 focus:outline-none'

/** Memoized KaTeX formula block. */
function MathTex({ tex, display = false }: { tex: string; display?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: display, throwOnError: false }),
    [tex, display],
  )
  return display ? (
    <div
      className="w-full max-w-full overflow-x-auto overflow-y-hidden py-2"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  )
}

function parseFinite(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function toFieldText(value: number): string {
  return Number.isFinite(value) ? String(value) : ''
}

type BoundEvaluation =
  | { ok: false; message: string }
  | {
      ok: true
      a: number
      b: number
      tol: number
      width: number
      bound: number
      hitCap: boolean
      exceedsKMax: boolean
      alreadyWithinTol: boolean
      tinyTol: boolean
      rawLog2: number
      ratio: number
      finalWidth: number
      maxError: number
    }

function evaluateBound(
  aText: string,
  bText: string,
  tolText: string,
  kMaxLimit: number,
): BoundEvaluation {
  const a = parseFinite(aText)
  const b = parseFinite(bText)
  const tol = parseFinite(tolText)

  if (a === null || b === null || tol === null) {
    return { ok: false, message: 'Enter finite numbers for a, b, and ε.' }
  }
  if (a >= b) {
    return { ok: false, message: 'Left bound a must be less than right bound b.' }
  }
  const width = b - a
  if (!Number.isFinite(width)) {
    return { ok: false, message: 'The interval width b − a is too large to calculate.' }
  }
  if (tol <= 0) {
    return { ok: false, message: 'Tolerance ε must be greater than 0.' }
  }

  const bound = theoreticalBound(a, b, tol)
  let finalWidth = width
  for (let i = 0; i < bound; i++) {
    finalWidth /= 2
  }

  const hitCap = bound >= MAX_BOUND && finalWidth > tol
  const alreadyWithinTol = width <= tol
  const exceedsKMax = hitCap || bound > kMaxLimit
  const tinyTol = isTinyTolerance(a, b, tol)
  const rawLog2 = Math.log2(width) - Math.log2(tol)

  return {
    ok: true,
    a,
    b,
    tol,
    width,
    bound,
    hitCap,
    exceedsKMax,
    alreadyWithinTol,
    tinyTol,
    rawLog2,
    ratio: width / tol,
    finalWidth,
    maxError: finalWidth / 2,
  }
}

/** Algorithm walkthrough, caveats and live theoretical bound calculator. */
export function ReferenceView() {
  const solverInput = useCreaseStore((s) => s.input)
  const loadPreset = useCreaseStore((s) => s.loadPreset)

  const [aText, setAText] = useState(() => toFieldText(solverInput.a))
  const [bText, setBText] = useState(() => toFieldText(solverInput.b))
  const [tolText, setTolText] = useState(() => toFieldText(solverInput.tol))
  const [kMaxLimit, setKMaxLimit] = useState(() => resolveKMax(solverInput.kMax))

  const calc = useMemo(
    () => evaluateBound(aText, bText, tolText, kMaxLimit),
    [aText, bText, tolText, kMaxLimit],
  )

  const syncFromSolver = () => {
    setAText(toFieldText(solverInput.a))
    setBText(toFieldText(solverInput.b))
    setTolText(toFieldText(solverInput.tol))
    setKMaxLimit(resolveKMax(solverInput.kMax))
  }

  return (
    <div className="mx-auto flex w-full max-w-full min-w-0 flex-col gap-6 overflow-x-clip px-3 py-3 text-ink sm:max-w-5xl sm:px-5 sm:py-4 lg:p-6">
      <header className="w-full max-w-full min-w-0 border-b border-hairline pb-4">
        <p className="text-xs font-medium tracking-widest text-ink-muted uppercase">Reference</p>
        <h2 className="mt-1 break-words font-serif text-2xl font-semibold sm:text-3xl">
          Derivative-Based Bisection Method
        </h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-muted">
          Bisection locates a local minimum or maximum of a one-variable function{' '}
          <MathTex tex="f(x)" /> by finding a sign change in its first derivative{' '}
          <MathTex tex="f'(x)" /> and halving the bracket <MathTex tex="[a, b]" /> at every step.
        </p>
      </header>

      <div className="grid w-full min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        {/* Algorithm walkthrough */}
        <section
          aria-labelledby="ref-walkthrough"
          className="flex w-full max-w-full min-w-0 flex-col gap-4 rounded-lg border border-hairline bg-paper-active p-4 sm:p-5"
        >
          <h3 id="ref-walkthrough" className="font-serif text-xl font-semibold">
            Algorithm Walkthrough
          </h3>

          <div className="w-full max-w-full min-w-0 rounded-md border border-hairline bg-paper p-3.5 text-sm">
            <p className="font-medium text-ink">Required bracket condition</p>
            <ul className="mt-2 space-y-1.5 text-ink-muted">
              <li className="min-w-0">
                <strong className="text-ink">Minimize:</strong>{' '}
                <MathTex tex="f'(a) < 0 \text{ and } f'(b) > 0" /> — falling on the left, rising on
                the right.
              </li>
              <li className="min-w-0">
                <strong className="text-ink">Maximize:</strong>{' '}
                <MathTex tex="f'(a) > 0 \text{ and } f'(b) < 0" /> — rising on the left, falling on
                the right.
              </li>
            </ul>
          </div>

          <ol className="min-w-0 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed">
            <li className="min-w-0">
              <strong className="font-medium">Crease at the midpoint:</strong> compute{' '}
              <MathTex tex="c = (a + b) / 2" /> and evaluate <MathTex tex="f'(c)" />.
            </li>
            <li className="min-w-0">
              <strong className="font-medium">Check stationary points &amp; corners:</strong>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
                <li className="min-w-0">
                  If <MathTex tex="|f'(c)| \le 10^{-15}" />, the run always stops and classifies{' '}
                  <MathTex tex="c" /> as a local minimum, local maximum, or inflection using the
                  slopes just left and right of <MathTex tex="c" />.
                </li>
                <li className="min-w-0">
                  If <MathTex tex="f'(c)" /> is undefined at a corner, the run stops only if the
                  side slopes make <MathTex tex="c" /> a local minimum or maximum; otherwise
                  bisection continues using the right-hand slope.
                </li>
              </ul>
            </li>
            <li className="min-w-0">
              <strong className="font-medium">Fold away the impossible half:</strong> update{' '}
              <MathTex tex="a" /> or <MathTex tex="b" /> to <MathTex tex="c" /> according to the
              objective and the sign of <MathTex tex="f'(c)" />.
            </li>
            <li className="min-w-0">
              <strong className="font-medium">Stop when narrow enough:</strong> repeat until the
              interval width satisfies <MathTex tex="|b - a| \le \varepsilon" /> (or{' '}
              <MathTex tex="k = k_{\max}" />
              ), then report <MathTex tex="x^* = (a + b) / 2" /> with worst-case error{' '}
              <MathTex tex="\le (b - a) / 2" />.
            </li>
          </ol>

          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full border-collapse whitespace-nowrap text-left text-sm">
              <caption className="sr-only">Bisection bracket update rules</caption>
              <thead>
                <tr className="border-b border-hairline text-xs text-ink-muted uppercase">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Objective
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Slope at midpoint
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Update
                  </th>
                  <th scope="col" className="py-2 pl-3 font-medium">
                    Folded away
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                <tr>
                  <td className="py-2 pr-3 font-medium">Minimize</td>
                  <td className="px-3 py-2">
                    <MathTex tex="f'(c) < 0" />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-accent">a ← c</td>
                  <td className="py-2 pl-3 text-ink-muted">Left half [a, c]</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium">Minimize</td>
                  <td className="px-3 py-2">
                    <MathTex tex="f'(c) > 0" />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-accent">b ← c</td>
                  <td className="py-2 pl-3 text-ink-muted">Right half [c, b]</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium">Maximize</td>
                  <td className="px-3 py-2">
                    <MathTex tex="f'(c) > 0" />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-accent-2">a ← c</td>
                  <td className="py-2 pl-3 text-ink-muted">Left half [a, c]</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium">Maximize</td>
                  <td className="px-3 py-2">
                    <MathTex tex="f'(c) < 0" />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-accent-2">b ← c</td>
                  <td className="py-2 pl-3 text-ink-muted">Right half [c, b]</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-xs leading-relaxed text-ink-muted">
            Because each step halves the bracket, <MathTex tex="w_k = (b_0 - a_0) / 2^k" />. That
            gives guaranteed linear convergence (factor <MathTex tex="\tfrac{1}{2}" /> per step)
            independent of how steep or curved <MathTex tex="f" /> is.
          </p>
        </section>

        {/* Live theoretical bound calculator */}
        <section
          aria-labelledby="ref-bound-calc"
          className="flex w-full max-w-full min-w-0 flex-col gap-4 rounded-lg border border-hairline bg-paper-active p-4 sm:p-5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="ref-bound-calc" className="font-serif text-xl font-semibold">
                Bound Calculator
              </h3>
              <button
                type="button"
                onClick={syncFromSolver}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-hairline bg-paper px-2.5 py-1 text-xs font-medium text-ink hover:bg-frame focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2"
              >
                <RotateCcw size={13} aria-hidden />
                Use Solver inputs
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Bisections needed to reach <MathTex tex="|b - a| \le \varepsilon" />. A run can finish
              earlier if a midpoint hits a stationary point directly.
            </p>
          </div>

          <div className="w-full max-w-full min-w-0 rounded-md border border-hairline bg-paper px-3 py-2 text-center">
            <MathTex
              tex="N = \max\!\left(0,\; \left\lceil \log_2\!\left(\frac{b - a}{\varepsilon}\right) \right\rceil\right)"
              display
            />
          </div>

          <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
              Left bound a
              <input
                type="text"
                inputMode="decimal"
                value={aText}
                onChange={(e) => setAText(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
              Right bound b
              <input
                type="text"
                inputMode="decimal"
                value={bText}
                onChange={(e) => setBText(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">
              Tolerance ε
              <input
                type="text"
                inputMode="decimal"
                value={tolText}
                onChange={(e) => setTolText(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-muted">Quick ε:</span>
            {TOL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTolText(preset)}
                className={`tabular rounded border px-2 py-0.5 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-2 ${
                  tolText.trim() === preset
                    ? 'border-ink bg-ink text-paper'
                    : 'border-hairline bg-paper text-ink-muted hover:bg-frame hover:text-ink'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {!calc.ok ? (
            <p
              role="status"
              className="w-full max-w-full min-w-0 rounded-md border-l-2 border-accent bg-paper p-3 text-sm text-ink"
            >
              {calc.message}
            </p>
          ) : (
            <div className="flex w-full max-w-full min-w-0 flex-col gap-3 rounded-md border border-hairline bg-paper p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-hairline pb-3">
                <span className="text-sm text-ink-muted">Required bisections (N)</span>
                <span className="tabular font-mono text-3xl font-semibold text-accent">
                  {calc.hitCap ? `> ${MAX_BOUND}` : calc.bound}
                </span>
              </div>

              <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm">
                <dt className="min-w-0 text-ink-muted">Initial width (b − a)</dt>
                <dd className="tabular font-mono text-right">{formatNumber(calc.width)}</dd>

                <dt className="min-w-0 text-ink-muted">Ratio (b − a) / ε</dt>
                <dd className="tabular font-mono text-right">
                  {Number.isFinite(calc.ratio) ? formatNumber(calc.ratio) : '> 1e+308'}
                </dd>

                <dt className="min-w-0 text-ink-muted">Unrounded log₂ ratio</dt>
                <dd className="tabular font-mono text-right">{formatNumber(calc.rawLog2, 4)}</dd>

                {!calc.hitCap && (
                  <>
                    <dt className="min-w-0 text-ink-muted">
                      Final width w<sub>N</sub>
                    </dt>
                    <dd className="tabular font-mono text-right">
                      {formatNumber(calc.finalWidth)}
                    </dd>

                    <dt className="min-w-0 text-ink-muted">
                      Worst-case error w<sub>N</sub> / 2
                    </dt>
                    <dd className="tabular font-mono text-right">{formatNumber(calc.maxError)}</dd>
                  </>
                )}
              </dl>

              {calc.alreadyWithinTol && (
                <p
                  role="status"
                  className="tabular border-l-2 border-accent-2 pl-2.5 text-xs text-ink"
                >
                  The interval width is already at or below ε, so 0 bisections are needed.
                </p>
              )}

              {calc.hitCap ? (
                <p
                  role="status"
                  className="tabular border-l-2 border-accent pl-2.5 text-xs text-ink"
                >
                  Exceeds the {MAX_BOUND}-iteration bound cap
                  {kMaxLimit < MAX_BOUND && <> and the Solver&apos;s kMax = {kMaxLimit} limit</>}.
                  Increase ε or narrow [a, b].
                </p>
              ) : (
                calc.exceedsKMax && (
                  <p
                    role="status"
                    className="tabular border-l-2 border-accent pl-2.5 text-xs text-ink"
                  >
                    Exceeds the Solver&apos;s iteration limit (kMax = {kMaxLimit}), so a run would
                    stop before reaching ε.
                  </p>
                )
              )}

              {calc.tinyTol && !calc.alreadyWithinTol && (
                <p role="status" className="border-l-2 border-accent pl-2.5 text-xs text-ink">
                  ε is near double-precision limits; floating-point midpoints may stop separating
                  before reaching N.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Assumptions & pitfalls */}
      <section
        aria-labelledby="ref-caveats"
        className="flex w-full max-w-full min-w-0 flex-col gap-3"
      >
        <div className="min-w-0">
          <h3 id="ref-caveats" className="font-serif text-xl font-semibold">
            Assumptions &amp; Pitfalls
          </h3>
          <p className="text-sm text-ink-muted">
            When the bracket assumptions break, Crease may refuse to run, stop early, or find only
            one of several optima. Load an example into the Solver to see it in action.
          </p>
        </div>

        <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAVEATS.map((item) => (
            <article
              key={item.title}
              className="flex w-full max-w-full min-w-0 flex-col justify-between gap-3 rounded-lg border border-hairline bg-paper-active p-4"
            >
              <div className="min-w-0">
                <h4 className="font-serif text-base font-semibold text-ink">{item.title}</h4>
                <p className="mt-1 text-xs font-medium text-ink">{item.summary}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{item.detail}</p>
              </div>
              {item.presetId && (
                <button
                  type="button"
                  onClick={() => loadPreset(item.presetId!)}
                  className="inline-flex w-fit items-center gap-1 rounded-md border border-hairline bg-paper px-2.5 py-1 text-xs font-medium text-ink hover:bg-frame focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2"
                >
                  Try {item.presetLabel}
                  <ArrowUpRight size={13} aria-hidden />
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
