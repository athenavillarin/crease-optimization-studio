import { describe, expect, it } from 'vitest'
import { theoreticalBound } from './bisection'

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
})
