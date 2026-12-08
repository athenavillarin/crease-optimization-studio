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
/** Iteration limit used when the input kMax is not a finite number. */
export const DEFAULT_K_MAX = 100
/** Largest value `theoreticalBound` returns. */
export const MAX_BOUND = 2000
/** Interior points checked for domain errors, poles and extra sign changes (FR-2.4). */
const SAMPLES = 200
/** Neighbouring samples this large (relative to the largest) with opposite signs are refined. */
const POLE_CANDIDATE = 0.1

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

/** The iteration limit `solve` enforces for a given kMax input. */
export function resolveKMax(kMax: number): number {
  return Number.isFinite(kMax) ? Math.max(1, Math.floor(kMax)) : DEFAULT_K_MAX
}

/** True when ε is near double precision relative to the bracket endpoints. */
export function isTinyTolerance(a: number, b: number, tol: number): boolean {
  return tol < 1e-14 || tol < 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b))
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
  const limit = resolveKMax(kMax)

  const xs = Array.from({ length: SAMPLES + 2 }, (_, i) =>
    i === SAMPLES + 1 ? b0 : a0 + ((b0 - a0) * i) / (SAMPLES + 1),
  )
  const fs = xs.map(f)
  const dfs = xs.map(df)
  // f′ may be NaN at a kink where f is defined; an infinite f′ is a vertical tangent or pole.
  const bad = xs.findIndex((_, i) => !Number.isFinite(fs[i]) || Math.abs(dfs[i]) === Infinity)
  if (bad !== -1) return undefinedAt(xs[bad])
  const pole = findPole(f, xs, fs) ?? findPole(df, xs, dfs, f)
  if (pole !== null) return poleNear(pole)

  const w0 = b0 - a0
  const bound = theoreticalBound(a0, b0, tol)
  const warnings: SolverWarning[] = []
  const changes = countSignChanges(dfs)
  if (changes > 1) {
    warnings.push({
      code: 'nonUnimodal',
      message: `f′(x) changes sign ${changes} times on [a, b]. The result may be one of several local optima.`,
    })
  }
  if (isTinyTolerance(a0, b0, tol)) {
    warnings.push({
      code: 'tinyTolerance',
      message: 'ε is near the limit of double precision; midpoints may stop separating.',
    })
  }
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

  // Endpoint slopes. A zero slope, or an undefined one at a kink, is replaced by the one-sided
  // slope just inside the interval.
  const dfa = df(a0)
  const dfb = df(b0)
  const h0 = w0 * 1e-6
  const flat = (slope: number) => !Number.isFinite(slope) || Math.abs(slope) <= ZERO_SLOPE
  const signA = Math.sign(flat(dfa) ? df(a0 + h0) : dfa)
  const signB = Math.sign(flat(dfb) ? df(b0 - h0) : dfb)
  const want = objective === 'minimize' ? { a: -1, b: 1 } : { a: 1, b: -1 }

  for (const [x, slope, sign, side] of [
    [a0, dfa, signA, 'a'],
    [b0, dfb, signB, 'b'],
  ] as const) {
    if (!flat(slope)) continue
    // The endpoint is the optimum when f moves away from it in the objective's direction.
    const isOptimum = sign === -want[side]
    if (Number.isFinite(slope) || isOptimum) {
      warnings.push({
        code: 'boundaryStationary',
        message: Number.isFinite(slope)
          ? `f′(${side}) = 0: a stationary point lies on the boundary at x = ${fmt(x)}.`
          : `f′(${side}) is undefined: a corner of f lies on the boundary at x = ${fmt(x)}.`,
      })
    }
    if (isOptimum) {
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
      const earlier = warnings.findIndex((w) => w.code === 'tinyTolerance')
      if (earlier !== -1) warnings.splice(earlier, 1)
      warnings.push({
        code: 'tinyTolerance',
        message: `Midpoints stopped separating at width ${fmt(width)}. Use a larger ε.`,
      })
      break
    }
    k++
    const fc = f(c)
    const dfc = df(c)
    if (!Number.isFinite(fc)) return undefinedAt(c)

    // f′(c) = 0, or undefined at a kink such as |x| at 0: classify by the slopes on each side.
    // A kink whose slope keeps its sign is not an optimum, so bisection continues past it.
    const kink = !Number.isFinite(dfc)
    let slope = dfc
    const stationaryClass =
      kink || Math.abs(dfc) <= ZERO_SLOPE ? classifyStationary(df, c, b - a) : null
    if (kink && stationaryClass === 'inflection') {
      slope = sideSlopes(df, c, b - a)[1]
      if (!Number.isFinite(slope)) return undefinedAt(c)
    } else if (stationaryClass) {
      history.push({
        k,
        a,
        b,
        c,
        fc,
        dfc: kink ? null : dfc,
        width,
        error: width / 2,
        update: 'converged',
      })
      return result({
        history,
        xStar: c,
        fxStar: fc,
        iterations: k,
        finalWidth: width,
        stopReason: 'stationary',
        stationaryClass,
      })
    }

    const keepRight = objective === 'minimize' ? slope < 0 : slope > 0
    if (keepRight) a = c
    else b = c
    width /= 2
    history.push({
      k,
      a,
      b,
      c,
      fc,
      dfc: kink ? null : dfc,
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

/** f′ just left and right of c. */
function sideSlopes(df: Slope, c: number, width: number): [number, number] {
  const h = Math.min(width / 4, Math.max(Math.abs(c), 1) * 1e-6)
  return [df(c - h), df(c + h)]
}

/** Classifies f′(c) = 0 by the slope signs just left and right of c. */
function classifyStationary(df: Slope, c: number, width: number): StationaryClass {
  const [left, right] = sideSlopes(df, c, width)
  if (left < 0 && right > 0) return 'localMin'
  if (left > 0 && right < 0) return 'localMax'
  return 'inflection'
}

/** Sign changes of f′ across the samples, ignoring values indistinguishable from 0. */
function countSignChanges(values: number[]): number {
  let changes = 0
  let previous = 0
  for (const v of values) {
    if (!Number.isFinite(v) || Math.abs(v) <= ZERO_SLOPE) continue
    const sign = Math.sign(v)
    if (previous !== 0 && sign !== previous) changes++
    previous = sign
  }
  return changes
}

/**
 * Finds a pole of g hidden between samples: neighbours with opposite signs and large values.
 * Each candidate is refined by bisecting its sign change. At a root |g| shrinks; at a pole it
 * grows. When g is f′, pass f: the pole is confirmed only if f grows too, so a cusp such as
 * √|x| (f′ unbounded, f finite) is not mistaken for one. Returns the pole's approximate x, or null.
 */
function findPole(g: Slope, xs: number[], values: number[], f?: Slope): number | null {
  const largest = Math.max(...values.filter(Number.isFinite).map(Math.abs))
  for (let i = 0; i < xs.length - 1; i++) {
    let lo = xs[i]
    let hi = xs[i + 1]
    let gLo = values[i]
    let gHi = values[i + 1]
    if (!Number.isFinite(gLo) || !Number.isFinite(gHi)) continue
    const start = Math.min(Math.abs(gLo), Math.abs(gHi))
    if (Math.sign(gLo) * Math.sign(gHi) >= 0 || start <= POLE_CANDIDATE * largest) continue

    for (let step = 0; step < 60 && (lo + hi) / 2 > lo && (lo + hi) / 2 < hi; step++) {
      const mid = (lo + hi) / 2
      const gMid = g(mid)
      if (Math.abs(gMid) === Infinity && (!f || !Number.isFinite(f(mid)))) return mid
      // Inconclusive (a kink, a cusp, or f′ beside a pole of f): judge by growth so far.
      if (!Number.isFinite(gMid)) break
      if (Math.sign(gMid) === Math.sign(gLo)) {
        lo = mid
        gLo = gMid
      } else {
        hi = mid
        gHi = gMid
      }
    }
    const grew = Math.min(Math.abs(gLo), Math.abs(gHi)) > start
    const fGrew =
      !f ||
      Math.min(Math.abs(f(lo)), Math.abs(f(hi))) >
        Math.max(Math.abs(f(xs[i])), Math.abs(f(xs[i + 1])))
    if (grew && fGrew) return (lo + hi) / 2
  }
  return null
}

function poleNear(x: number): SolverResult {
  return fail(
    'domain',
    `f(x) has a pole or jump near x ≈ ${fmt(x)}. Choose an interval that avoids it.`,
  )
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
