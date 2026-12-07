import { describe, expect, it } from 'vitest'
import { solve, theoreticalBound } from './bisection'
import { MOCK_INPUT, MOCK_RESULT, MOCK_STATIONARY, MOCK_STATIONARY_INPUT } from './mockResult'
import { PRESETS } from './presets'
import type { Objective, SolverInput, SolverResult } from './types'

const input = (
  expr: string,
  a: number,
  b: number,
  objective: Objective = 'minimize',
  tol = 0.01,
  kMax = 100,
): SolverInput => ({ expr, a, b, tol, objective, kMax })

function ok(result: SolverResult) {
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}: ${result.error.message}`)
  return result
}

function errorCode(result: SolverResult) {
  return result.ok ? 'ok' : result.error.code
}

/** Checks the halving invariants every successful run must satisfy. */
function expectConsistent(run: SolverInput) {
  const result = ok(solve(run))
  const { history } = result
  const w0 = run.b - run.a
  history.forEach((row, k) => {
    if (row.update !== 'converged') expect(row.width).toBe(w0 / 2 ** k)
    if (k > 0) expect(row.c).toBe((history[k - 1].a + history[k - 1].b) / 2)
  })
  if (result.stopReason === 'tolerance') expect(result.iterations).toBe(result.theoreticalBound)
  return result
}

describe('theoreticalBound', () => {
  it('computes ceil(log2((b − a) / tol))', () => {
    expect(theoreticalBound(0, 5, 0.01)).toBe(9)
    expect(theoreticalBound(0, 1, 0.125)).toBe(3)
  })

  it('is 0 when the interval is already within tolerance', () => {
    expect(theoreticalBound(1.999, 2.004, 0.01)).toBe(0)
  })

  it('agrees with the solver where log2 rounding would be off by one', () => {
    const run = input('(x + 3.3)^2', -3.721, -2.921, 'minimize', 0.05)
    const result = ok(solve(run))
    expect(result.iterations).toBe(5)
    expect(result.theoreticalBound).toBe(5)
  })
})

describe('solve matches the mocks', () => {
  it('solve(MOCK_INPUT) matches MOCK_RESULT', () => {
    expect(solve(MOCK_INPUT)).toEqual(MOCK_RESULT)
  })

  it('solve(MOCK_STATIONARY_INPUT) matches MOCK_STATIONARY', () => {
    expect(solve(MOCK_STATIONARY_INPUT)).toEqual(MOCK_STATIONARY)
  })
})

describe('solve accuracy', () => {
  it.each([
    ['x^2 - 4x', 0, 5, 'minimize', 2],
    ['-x^2 + 2x + 3', -2, 5, 'maximize', 1],
    ['sin(x)', 0, 3, 'maximize', Math.PI / 2],
    ['cos(x)', 2, 4, 'minimize', Math.PI],
    ['x - ln(x)', 0.1, 5, 'minimize', 1],
    ['e^x - 2x', 0, 2, 'minimize', Math.LN2],
    ['abs(x - 2.3)', 0, 4, 'minimize', 2.3],
    ['(x-1)^2 + 0.5*abs(x)', -3, 3, 'minimize', 0.75],
    ['abs(x) + (x-1)^2', 0, 3, 'minimize', 0.5],
    ['sqrt(abs(x-2))', 0, 5, 'minimize', 2],
    ['-100*e^(-100*(x-2)^2)', 0, 3, 'minimize', 2],
  ] as const)('%s on [%d, %d] (%s) → x* ≈ %d', (expr, a, b, objective, expected) => {
    const result = expectConsistent(input(expr, a, b, objective))
    expect(Math.abs(result.xStar - expected)).toBeLessThanOrEqual(0.01 / 2)
  })

  it('keeps the left half when maximizing with f′(c) < 0', () => {
    const { history } = ok(solve(input('-x^2 + 2x + 3', -2, 5, 'maximize')))
    expect(history[1].update).toBe('b<-c')
  })

  it('meets the bound for random brackets around a known minimum', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 50; i++) {
      const a = 2 - 0.01 - random() * 5
      const b = 2 + 0.01 + random() * 5
      const tol = 10 ** -(1 + Math.floor(random() * 6))
      const result = expectConsistent(input('x^2 - 4x', a, b, 'minimize', tol))
      expect(Math.abs(result.xStar - 2)).toBeLessThanOrEqual(tol / 2)
    }
  })
})

describe('solve stopping', () => {
  it('reports convergence in 0 iterations when b − a ≤ ε', () => {
    const result = ok(solve(input('x^2 - 4x', 1.999, 2.004)))
    expect(result.stopReason).toBe('alreadyConverged')
    expect(result.iterations).toBe(0)
    expect(result.history).toHaveLength(1)
    expect(result.xStar).toBeCloseTo(2.0015, 12)
    expect(result.theoreticalBound).toBe(0)
  })

  it('stops at kMax', () => {
    const result = ok(solve(input('x^2 - 4x', 0, 5, 'minimize', 0.01, 3)))
    expect(result.iterations).toBe(3)
    expect(result.stopReason).toBe('maxIter')
  })

  it('stops and classifies an exact stationary hit', () => {
    const result = ok(solve(input('-x^2 + 4x', 0, 4, 'maximize')))
    expect(result.stopReason).toBe('stationary')
    expect(result.stationaryClass).toBe('localMax')
    expect(result.xStar).toBe(2)
  })

  it('classifies a flat inflection point', () => {
    const result = ok(solve(input('x^4/4 - x^3/3', -2, 2)))
    expect(result.stopReason).toBe('stationary')
    expect(result.stationaryClass).toBe('inflection')
    expect(result.xStar).toBe(0)
  })

  it('stops at a kink where f′ is undefined', () => {
    const result = ok(solve(input('abs(x - 2)', 0, 4)))
    expect(result.stationaryClass).toBe('localMin')
    expect(result.xStar).toBe(2)
    expect(result.history[1].dfc).toBeNull()
  })

  it('terminates when midpoints stop separating', () => {
    const result = ok(solve(input('e^(x - 1000000) - 1.5x', 1e6, 1e6 + 1, 'minimize', 1e-12)))
    expect(result.stopReason).toBe('maxIter')
    expect(result.warnings.map((w) => w.code)).toContain('tinyTolerance')
    expect(result.history).toHaveLength(result.iterations + 1)
  })
})

describe('solve errors', () => {
  it.each([
    ['wrongObjective', input('x^2 - 4x', 0, 5, 'maximize')],
    ['wrongObjective', input('-x^2 + 2x + 3', -2, 5, 'minimize')],
    ['noSignChange', input('exp(x)', 0, 2)],
    ['noSignChange', input('x^3', -1, 1)],
    ['noSignChange', input('-x^2', 0, 1)],
    ['domain', input('ln(x)', -2, 1)],
    ['domain', input('sqrt(x)', -1, 1)],
    ['domain', input('1/x', -1, 1)],
    ['domain', input('1/x^2', -1, 1.5, 'maximize')],
    ['domain', input('tan(x)', 1, 2)],
    ['invalidOrder', input('x^2', 1, 1)],
    ['invalidOrder', input('x^2', 2, 1)],
    ['invalidOrder', input('x^2', NaN, 1)],
    ['nonPositiveTol', input('x^2', -1, 1, 'minimize', 0)],
    ['nonPositiveTol', input('x^2', -1, 1, 'minimize', -1)],
    ['syntax', input('x^', -1, 1)],
    ['syntax', input('y^2', -1, 1)],
  ] as const)('%s for %j', (code, run) => {
    expect(errorCode(solve(run))).toBe(code)
  })

  it('offers the opposite objective in the message', () => {
    const result = solve(input('x^2 - 4x', 0, 5, 'maximize'))
    expect(result.ok ? '' : result.error.message).toMatch(/Switch to Minimize/)
  })

  it('never throws', () => {
    expect(() => solve(input('x', Infinity, -Infinity, 'minimize', NaN, NaN))).not.toThrow()
  })
})

describe('solve warnings', () => {
  it('warns when the function appears non-unimodal', () => {
    const result = ok(solve(input('x^4 - 4x^2', -3, 2.5)))
    expect(result.warnings.map((w) => w.code)).toContain('nonUnimodal')
  })

  it('does not warn for a unimodal function', () => {
    expect(ok(solve(MOCK_INPUT)).warnings).toEqual([])
  })

  it('reports an endpoint optimum when the boundary slope is zero', () => {
    const result = ok(solve(input('x^2', 0, 1)))
    expect(result.warnings.map((w) => w.code)).toContain('boundaryStationary')
    expect(result.xStar).toBe(0)
    expect(result.stationaryClass).toBe('localMin')
    expect(result.iterations).toBe(0)
  })

  it('reports an endpoint optimum at a corner on the boundary', () => {
    const result = ok(solve(input('abs(x - 2)', 2, 4)))
    expect(result.xStar).toBe(2)
    expect(result.warnings.map((w) => w.code)).toContain('boundaryStationary')
  })

  it('does not warn about a corner on the boundary that is not the optimum', () => {
    const result = ok(solve(input('abs(x) + (x-1)^2', 0, 3)))
    expect(result.warnings).toEqual([])
  })

  it('warns about a tolerance near machine precision', () => {
    const result = ok(solve(input('x^2 - 4x', 0, 5, 'minimize', 1e-15)))
    expect(result.warnings.map((w) => w.code)).toContain('tinyTolerance')
  })
})

describe('solve performance', () => {
  it('runs 100 iterations with sampling in under 50 ms', () => {
    const run = input('1e20*x^2 + x', -1, 1, 'minimize', 1e-300, 100)
    expect(ok(solve(run)).iterations).toBe(100)
    // Best of 5, so a busy machine doesn't fail the suite.
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now()
      solve(run)
      return performance.now() - start
    })
    expect(Math.min(...times)).toBeLessThan(50)
  })
})

describe('MOCK_RESULT', () => {
  const { history } = MOCK_RESULT
  const { a, b, tol } = MOCK_INPUT

  it('halves the width every iteration', () => {
    history.forEach((row, k) => expect(row.width).toBe((b - a) / 2 ** k))
  })

  it('places each midpoint at the center of the previous bracket', () => {
    for (let k = 1; k < history.length; k++) {
      const prev = history[k - 1]
      expect(history[k].c).toBe((prev.a + prev.b) / 2)
    }
  })

  it('stops once the width is within tolerance', () => {
    expect(MOCK_RESULT.finalWidth).toBeLessThanOrEqual(tol)
    expect(history[history.length - 2].width).toBeGreaterThan(tol)
  })

  it('matches the theoretical bound', () => {
    expect(MOCK_RESULT.iterations).toBe(theoreticalBound(a, b, tol))
  })
})

describe('MOCK_STATIONARY', () => {
  it('starts from MOCK_STATIONARY_INPUT', () => {
    const [first] = MOCK_STATIONARY.history
    expect([first.a, first.b]).toEqual([MOCK_STATIONARY_INPUT.a, MOCK_STATIONARY_INPUT.b])
  })
})

describe('Field Guide presets', () => {
  const run = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) throw new Error(`missing preset ${id}`)
    return solve(preset.input)
  }

  it('have unique ids', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length)
  })

  it('Ideal Valley converges cleanly to x = 2', () => {
    const result = ok(run('ideal-valley'))
    expect(result.stopReason).toBe('tolerance')
    expect(result.xStar).toBeCloseTo(2, 2)
    expect(result.warnings).toEqual([])
  })

  it('The Peak converges cleanly to x = 1', () => {
    const result = ok(run('the-peak'))
    expect(result.stopReason).toBe('tolerance')
    expect(result.xStar).toBeCloseTo(1, 2)
    expect(result.warnings).toEqual([])
  })

  it('Double Valley warns and finds only the left valley', () => {
    const result = ok(run('double-valley'))
    expect(result.stopReason).toBe('tolerance')
    expect(result.warnings.map((w) => w.code)).toContain('nonUnimodal')
    expect(Math.abs(result.xStar + Math.SQRT2)).toBeLessThanOrEqual(0.01)
  })

  it('Flat Inflection stops on the inflection at x = 0', () => {
    const result = ok(run('flat-inflection'))
    expect(result.stopReason).toBe('stationary')
    expect(result.stationaryClass).toBe('inflection')
    expect(result.xStar).toBe(0)
    expect(result.iterations).toBe(1)
  })

  it('Boundary Optimum has no sign change to bisect', () => {
    expect(errorCode(run('boundary-optimum'))).toBe('noSignChange')
  })

  it('Wrong Direction asks to switch objective', () => {
    expect(errorCode(run('wrong-direction'))).toBe('wrongObjective')
  })

  it('Off the Map reports a domain error', () => {
    expect(errorCode(run('off-the-map'))).toBe('domain')
  })
})
