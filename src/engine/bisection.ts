import type { SolverInput, SolverResult } from './types'

/** Runs the derivative-based bisection method for optimization. */
export function solve(_input: SolverInput): SolverResult {
  throw new Error('TODO')
}

/** Theoretical iteration count N = ceil(log2((b − a) / tol)). */
export function theoreticalBound(a: number, b: number, tol: number): number {
  return Math.ceil(Math.log2((b - a) / tol))
}
