/**
 * Derivative-based bisection for 1D optimization.
 *
 * Each iteration halves [a, b] at c = (a + b) / 2 and keeps the half whose slope sign still
 * brackets the optimum. `solve` never throws: every problem is returned as `{ ok: false }`.
 */
import { ExpressionError, parseExpression } from './parser'
import type {
  IterationRecord,
  SolverError,
  SolverInput,
  SolverResult,
  SolverWarning,
  StationaryClass,
} from './types'

type SolverSuccess = Extract<SolverResult, { ok: true }>
type Slope = (x: number) => number

/** |f′(c)| at or below this counts as an exact stationary point. */
const ZERO_SLOPE = 1e-15
const DEFAULT_K_MAX = 100
const MAX_BOUND = 2000

/**
 * Theoretical iteration count: the smallest k with (b − a) / 2^k ≤ tol.
 * Computed by exact halving, the same rule `solve` stops on, so the two always agree.
 * Mathematically equal to ceil(log2((b − a) / tol)), without its floating-point off-by-one.
 */
export function theoreticalBound(a: number, b: number, tol: number): number {
  let width = b - a
  let k = 0
  while (width > tol && k < MAX_BOUND) {
    width /= 2
    k++
  }
  return k
}

/** Runs the derivative-based bisection method for optimization. */
export function solve(input: SolverInput): SolverResult {
  try {
    return run(input)
  } catch (err) {
    if (err instanceof ExpressionError) return fail('syntax', err.message)
    return fail('domain', `Could not evaluate f(x) on [${fmt(input.a)}, ${fmt(input.b)}].`)
  }
}

function run({ expr, a: a0, b: b0, tol, objective, kMax }: SolverInput): SolverResult {
  const { f, df } = parseExpression(expr)

  if (!Number.isFinite(a0) || !Number.isFinite(b0) || a0 >= b0) {
    return fail('invalidOrder', 'Left bound a must be less than right bound b.')
  }
  if (!Number.isFinite(tol) || tol <= 0) {
    return fail('nonPositiveTol', 'Tolerance ε must be greater than 0.')
  }
  const limit = Number.isFinite(kMax) ? Math.max(1, Math.floor(kMax)) : DEFAULT_K_MAX

  for (const x of [a0, b0]) {
    if (!Number.isFinite(f(x)) || !Number.isFinite(df(x))) return undefinedAt(x)
  }

  const w0 = b0 - a0
  const bound = theoreticalBound(a0, b0, tol)
  const warnings: SolverWarning[] = []
  const initial: IterationRecord = {
    k: 0,
    a: a0,
    b: b0,
    c: null,
    fc: null,
    dfc: null,
    width: w0,
    error: w0 / 2,
    update: 'initial',
  }
  const result = (fields: Omit<SolverSuccess, 'ok' | 'theoreticalBound' | 'warnings'>) =>
    ({ ok: true, theoreticalBound: bound, warnings, ...fields }) as SolverSuccess

  // Endpoint slopes. A zero slope on the boundary is replaced by the one-sided slope inside.
  const dfa = df(a0)
  const dfb = df(b0)
  const h0 = w0 * 1e-6
  const signA = Math.abs(dfa) <= ZERO_SLOPE ? Math.sign(df(a0 + h0)) : Math.sign(dfa)
  const signB = Math.abs(dfb) <= ZERO_SLOPE ? Math.sign(df(b0 - h0)) : Math.sign(dfb)
  const want = objective === 'minimize' ? { a: -1, b: 1 } : { a: 1, b: -1 }

  for (const [x, slope, sign, side] of [
    [a0, dfa, signA, 'a'],
    [b0, dfb, signB, 'b'],
  ] as const) {
    if (Math.abs(slope) > ZERO_SLOPE) continue
    warnings.push({
      code: 'boundaryStationary',
      message: `f′(${side}) = 0: a stationary point lies on the boundary at x = ${fmt(x)}.`,
    })
    // The endpoint is the optimum when f moves away from it in the objective's direction.
    if (sign === -want[side]) {
      return result({
        history: [initial],
        xStar: x,
        fxStar: f(x),
        iterations: 0,
        finalWidth: w0,
        stopReason: 'stationary',
        stationaryClass: objective === 'minimize' ? 'localMin' : 'localMax',
      })
    }
  }

  if (signA !== want.a || signB !== want.b) {
    if (signA === -want.a && signB === -want.b) {
      const [found, other] =
        objective === 'minimize' ? ['maximum', 'Maximize'] : ['minimum', 'Minimize']
      return fail('wrongObjective', `These slopes bracket a ${found}. Switch to ${other}?`)
    }
    return fail(
      'noSignChange',
      'f′(a) and f′(b) have the same sign, so [a, b] has no guaranteed optimum.',
    )
  }

  if (w0 <= tol) {
    const xStar = (a0 + b0) / 2
    return result({
      history: [initial],
      xStar,
      fxStar: f(xStar),
      iterations: 0,
      finalWidth: w0,
      stopReason: 'alreadyConverged',
    })
  }

  const history: IterationRecord[] = [initial]
  let a = a0
  let b = b0
  let width = w0
  let k = 0
  while (width > tol && k < limit) {
    const c = (a + b) / 2
    if (c <= a || c >= b) {
      warnings.push({
        code: 'tinyTolerance',
        message: `Midpoints stopped separating at width ${fmt(width)}. Use a larger ε.`,
      })
      break
    }
    k++
    const fc = f(c)
    const dfc = df(c)
    if (!Number.isFinite(fc) || !Number.isFinite(dfc)) return undefinedAt(c)

    if (Math.abs(dfc) <= ZERO_SLOPE) {
      history.push({ k, a, b, c, fc, dfc, width, error: width / 2, update: 'converged' })
      return result({
        history,
        xStar: c,
        fxStar: fc,
        iterations: k,
        finalWidth: width,
        stopReason: 'stationary',
        stationaryClass: classifyStationary(df, c, b - a),
      })
    }

    const keepRight = objective === 'minimize' ? dfc < 0 : dfc > 0
    if (keepRight) a = c
    else b = c
    width /= 2
    history.push({
      k,
      a,
      b,
      c,
      fc,
      dfc,
      width,
      error: width / 2,
      update: keepRight ? 'a<-c' : 'b<-c',
    })
  }

  const xStar = (a + b) / 2
  return result({
    history,
    xStar,
    fxStar: f(xStar),
    iterations: k,
    finalWidth: width,
    stopReason: width <= tol ? 'tolerance' : 'maxIter',
  })
}

/** Classifies f′(c) = 0 by the slope signs just left and right of c. */
function classifyStationary(df: Slope, c: number, width: number): StationaryClass {
  const h = Math.min(width / 4, Math.max(Math.abs(c), 1) * 1e-6)
  const left = df(c - h)
  const right = df(c + h)
  if (left < 0 && right > 0) return 'localMin'
  if (left > 0 && right < 0) return 'localMax'
  return 'inflection'
}

function undefinedAt(x: number): SolverResult {
  return fail('domain', `f(x) is undefined at x ≈ ${fmt(x)}. Choose an interval inside the domain.`)
}

function fail(code: SolverError['code'], message: string): SolverResult {
  return { ok: false, error: { code, message } }
}

function fmt(x: number): string {
  return String(Number(x.toPrecision(6)))
}
