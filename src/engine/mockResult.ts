/**
 * Hard-coded solver outputs for building UI before `solve()` and `parseExpression()` exist.
 * Values are exact bisection results for f(x) = x² − 4x (Ideal Valley lesson).
 *
 * - MOCK_RESULT: normal run on [0, 5], ε = 0.01, converges by tolerance in 9 iterations
 * - MOCK_STATIONARY: run on [0, 4] (MOCK_STATIONARY_INPUT) that hits f'(2) = 0 at iteration 1
 * - MOCK_WARNING: MOCK_RESULT with a non-unimodal warning
 * - MOCK_ERROR: failed run with a domain error
 */
import { PRESETS } from './presets'
import type { IterationRecord, ParsedFunction, SolverInput, SolverResult } from './types'

type SolverSuccess = Extract<SolverResult, { ok: true }>

export const MOCK_INPUT: SolverInput = { ...PRESETS[0].input }

export const MOCK_STATIONARY_INPUT: SolverInput = { ...MOCK_INPUT, b: 4 }

export const MOCK_PARSED: ParsedFunction = {
  f: (x) => x * x - 4 * x,
  df: (x) => 2 * x - 4,
  fTex: 'x^{2} - 4x',
  dfTex: '2x - 4',
}

const MOCK_HISTORY: IterationRecord[] = [
  { k: 0, a: 0, b: 5, c: null, fc: null, dfc: null, width: 5, error: 2.5, update: 'initial' },
  { k: 1, a: 0, b: 2.5, c: 2.5, fc: -3.75, dfc: 1, width: 2.5, error: 1.25, update: 'b<-c' },
  {
    k: 2,
    a: 1.25,
    b: 2.5,
    c: 1.25,
    fc: -3.4375,
    dfc: -1.5,
    width: 1.25,
    error: 0.625,
    update: 'a<-c',
  },
  {
    k: 3,
    a: 1.875,
    b: 2.5,
    c: 1.875,
    fc: -3.984375,
    dfc: -0.25,
    width: 0.625,
    error: 0.3125,
    update: 'a<-c',
  },
  {
    k: 4,
    a: 1.875,
    b: 2.1875,
    c: 2.1875,
    fc: -3.96484375,
    dfc: 0.375,
    width: 0.3125,
    error: 0.15625,
    update: 'b<-c',
  },
  {
    k: 5,
    a: 1.875,
    b: 2.03125,
    c: 2.03125,
    fc: -3.9990234375,
    dfc: 0.0625,
    width: 0.15625,
    error: 0.078125,
    update: 'b<-c',
  },
  {
    k: 6,
    a: 1.953125,
    b: 2.03125,
    c: 1.953125,
    fc: -3.997802734375,
    dfc: -0.09375,
    width: 0.078125,
    error: 0.0390625,
    update: 'a<-c',
  },
  {
    k: 7,
    a: 1.9921875,
    b: 2.03125,
    c: 1.9921875,
    fc: -3.99993896484375,
    dfc: -0.015625,
    width: 0.0390625,
    error: 0.01953125,
    update: 'a<-c',
  },
  {
    k: 8,
    a: 1.9921875,
    b: 2.01171875,
    c: 2.01171875,
    fc: -3.9998626708984375,
    dfc: 0.0234375,
    width: 0.01953125,
    error: 0.009765625,
    update: 'b<-c',
  },
  {
    k: 9,
    a: 1.9921875,
    b: 2.001953125,
    c: 2.001953125,
    fc: -3.9999961853027344,
    dfc: 0.00390625,
    width: 0.009765625,
    error: 0.0048828125,
    update: 'b<-c',
  },
]

export const MOCK_RESULT: SolverSuccess = {
  ok: true,
  history: MOCK_HISTORY,
  xStar: 1.9970703125,
  fxStar: -3.9999914169311523,
  iterations: 9,
  theoreticalBound: 9,
  finalWidth: 0.009765625,
  stopReason: 'tolerance',
  warnings: [],
}

export const MOCK_STATIONARY: SolverSuccess = {
  ok: true,
  history: [
    { k: 0, a: 0, b: 4, c: null, fc: null, dfc: null, width: 4, error: 2, update: 'initial' },
    { k: 1, a: 0, b: 4, c: 2, fc: -4, dfc: 0, width: 4, error: 2, update: 'converged' },
  ],
  xStar: 2,
  fxStar: -4,
  iterations: 1,
  theoreticalBound: 9,
  finalWidth: 4,
  stopReason: 'stationary',
  stationaryClass: 'localMin',
  warnings: [],
}

export const MOCK_WARNING: SolverSuccess = {
  ...MOCK_RESULT,
  history: MOCK_HISTORY.map((row) => ({ ...row })),
  warnings: [
    {
      code: 'nonUnimodal',
      message:
        "f'(x) changes sign more than once on [a, b], so the result may be one of several local optima.",
    },
  ],
}

export const MOCK_ERROR: SolverResult = {
  ok: false,
  error: { code: 'domain', message: 'ln(x) is undefined for x ≤ 0 on [−2, 1].' },
}
