import { describe, expect, it } from 'vitest'
import { theoreticalBound } from './bisection'
import { MOCK_INPUT, MOCK_RESULT, MOCK_STATIONARY, MOCK_STATIONARY_INPUT } from './mockResult'

describe('theoreticalBound', () => {
  it('computes ceil(log2((b − a) / tol))', () => {
    expect(theoreticalBound(0, 5, 0.01)).toBe(9)
  })
})

describe('solve', () => {
  it.todo('minimizes x^2 − 4x on [0, 5] to x* ≈ 2')
  it.todo('maximizes in maximize mode')
  it.todo('rejects a bracket around the opposite extremum (wrongObjective)')
  it.todo('halts when f′(a) and f′(b) share a sign (noSignChange)')
  it.todo('reports convergence in 0 iterations when b − a ≤ ε')
  it.todo('stops and classifies an exact stationary hit')
  it.todo('returns a domain error for ln(x) on a negative interval')
  it.todo('warns when the function appears non-unimodal')
  it.todo('solve(MOCK_INPUT) matches MOCK_RESULT')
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
