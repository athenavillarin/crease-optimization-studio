/**
 * Expression parsing and symbolic differentiation.
 *
 * - Parse with the math.js AST only. Never use eval() or the Function constructor.
 * - Alias ln(x) to math.js log(x) (natural logarithm).
 * - Reject any symbol other than the variable x and known functions/constants.
 */
import type { ParsedFunction } from './types'

/** Parses `expr`, differentiates it symbolically, and compiles both. */
export function parseExpression(_expr: string): ParsedFunction {
  throw new Error('TODO')
}

/**
 * Serializes coefficients [a_n, ..., a_1, a_0] (descending powers) into an expression string.
 */
export function polynomialToExpr(_coeffs: number[]): string {
  throw new Error('TODO')
}
