/**
 * Expression parsing and symbolic differentiation.
 *
 * - Parse with the math.js AST only. Never use eval() or the Function constructor.
 * - Only the variable x, the constants e and pi, and the functions in ALLOWED_FUNCTIONS are
 *   accepted. Every node is checked by type before anything is compiled.
 * - ln(x) is the natural logarithm and log(x) is base 10.
 */
import { all, create, type MathNode } from 'mathjs'
import type { ParsedFunction } from './types'

const math = create(all, { predictable: true })

const MAX_LENGTH = 500
/**
 * Above this size, math.js simplify grows too slow to run per keystroke, so non-polynomial
 * derivatives are left unsimplified. Values are unaffected.
 */
const MAX_SIMPLIFY_NODES = 60
const MAX_POLY_DEGREE = 100
const ALLOWED_SYMBOLS = new Set(['x', 'e', 'pi'])
const ALLOWED_FUNCTIONS = new Set(['sin', 'cos', 'tan', 'exp', 'ln', 'log', 'log10', 'sqrt', 'abs'])
const ALLOWED_OPERATORS = new Set([
  'add',
  'subtract',
  'multiply',
  'divide',
  'pow',
  'unaryMinus',
  'unaryPlus',
])
/** User-facing names mapped to math.js names. */
const RENAMES: Record<string, string> = { log: 'log10', ln: 'log' }
const FUNCTION_LIST = 'sin, cos, tan, exp, ln, log, sqrt, abs'
const TEX_OPTIONS = { implicit: 'hide', parenthesis: 'auto' } as const

/** Invalid user expression. `solve()` reports it as a `syntax` error. */
export class ExpressionError extends Error {
  readonly code = 'syntax'
}

/** Parses `expr`, differentiates it symbolically, and compiles both. */
export function parseExpression(expr: string): ParsedFunction {
  const node = normalize(parseAndValidate(expr))
  const f = compile(node)

  const coeffs = polynomialCoefficients(node)
  if (coeffs) {
    const fNode = math.parse(polynomialToExpr(coeffs))
    const dfNode = math.parse(polynomialToExpr(differentiateCoefficients(coeffs)))
    return withDerivative(f, compile(dfNode), toDisplayTex(fNode), toDisplayTex(dfNode))
  }

  let derivative: MathNode
  try {
    const simplify = countNodes(node) <= MAX_SIMPLIFY_NODES
    derivative = math.derivative(node, 'x', { simplify })
  } catch {
    throw new ExpressionError("Can't differentiate this expression.")
  }
  return withDerivative(f, compile(derivative), toDisplayTex(node), toDisplayTex(derivative))
}

/** f′ is reported as NaN wherever f itself is undefined. */
function withDerivative(
  f: (x: number) => number,
  rawDf: (x: number) => number,
  fTex: string,
  dfTex: string,
): ParsedFunction {
  return { f, df: (x) => (Number.isFinite(f(x)) ? rawDf(x) : NaN), fTex, dfTex }
}

/**
 * Serializes coefficients [a_n, ..., a_1, a_0] (descending powers) into an expression string.
 */
export function polynomialToExpr(coeffs: number[]): string {
  if (coeffs.some((c) => !Number.isFinite(c))) {
    throw new ExpressionError('Coefficients must be finite numbers.')
  }
  const degree = coeffs.length - 1
  const terms: string[] = []
  coeffs.forEach((coeff, i) => {
    if (coeff === 0) return
    const power = degree - i
    const magnitude = Math.abs(coeff)
    const variable = power === 0 ? '' : power === 1 ? 'x' : `x^${power}`
    const body =
      variable === '' ? String(magnitude) : magnitude === 1 ? variable : `${magnitude}*${variable}`
    const sign = coeff < 0 ? '-' : '+'
    terms.push(terms.length === 0 ? (sign === '-' ? `-${body}` : body) : `${sign} ${body}`)
  })
  return terms.length === 0 ? '0' : terms.join(' ')
}

/**
 * Coefficients [a_n, ..., a_1, a_0] of `expr` when it is a sum of terms c·x^k, otherwise null.
 * Never throws: an invalid expression also returns null.
 */
export function polynomialCoefficientsOf(expr: string): number[] | null {
  try {
    return polynomialCoefficients(normalize(parseAndValidate(expr)))
  } catch {
    return null
  }
}

function parseAndValidate(expr: string): MathNode {
  const text = expr.trim()
  if (text === '') throw new ExpressionError('Enter a function of x.')
  if (text.length > MAX_LENGTH) throw new ExpressionError('Expression is too long.')
  if (text.includes('%')) throw new ExpressionError('% is not supported.')

  let node: MathNode
  try {
    node = math.parse(text)
  } catch (err) {
    throw new ExpressionError(err instanceof Error ? err.message : 'Invalid expression.')
  }

  node.traverse((child, path, parent) => {
    if (child.type === 'SymbolNode' && path === 'fn' && parent?.type === 'FunctionNode') return
    validateNode(child)
  })
  return node
}

function validateNode(node: MathNode): void {
  if (math.isConstantNode(node)) {
    if (typeof node.value !== 'number' || !Number.isFinite(node.value)) {
      throw new ExpressionError(`Unsupported value: ${node.toString()}.`)
    }
  } else if (math.isSymbolNode(node)) {
    if (!ALLOWED_SYMBOLS.has(node.name)) {
      throw new ExpressionError(`Only the variable x is allowed (found ${node.name}).`)
    }
  } else if (math.isOperatorNode(node)) {
    if (!ALLOWED_OPERATORS.has(node.fn)) {
      throw new ExpressionError(`Unsupported operator: ${node.op}.`)
    }
  } else if (math.isFunctionNode(node)) {
    const name = node.fn.name
    if (ALLOWED_SYMBOLS.has(name) && node.args.length === 1) return
    if (!math.isSymbolNode(node.fn) || !ALLOWED_FUNCTIONS.has(name)) {
      throw new ExpressionError(`Unsupported function: ${node.toString()}. Use ${FUNCTION_LIST}.`)
    }
    if (node.args.length !== 1) {
      throw new ExpressionError(
        name === 'log'
          ? 'log takes one argument (base 10). Use ln(x) for natural log.'
          : `${name} takes one argument.`,
      )
    }
  } else if (!math.isParenthesisNode(node)) {
    throw new ExpressionError(`Unsupported expression: ${node.toString()}.`)
  }
}

/** Maps every node bottom-up, so replaced nodes still have their children visited. */
function mapDeep(node: MathNode, fn: (node: MathNode) => MathNode): MathNode {
  return fn(node.map((child) => mapDeep(child, fn)))
}

/** Renames user functions to math.js names and reads `x(...)` as `x * (...)`. */
function normalize(node: MathNode): MathNode {
  return mapDeep(node, (n) => {
    if (!math.isFunctionNode(n)) return n
    const name = n.fn.name
    if (ALLOWED_SYMBOLS.has(name)) {
      const factor = new math.ParenthesisNode(n.args[0])
      return new math.OperatorNode('*', 'multiply', [new math.SymbolNode(name), factor], true)
    }
    return name in RENAMES ? new math.FunctionNode(RENAMES[name], n.args) : n
  })
}

function compile(node: MathNode): (x: number) => number {
  const code = node.compile()
  return (x) => {
    try {
      const value: unknown = code.evaluate({ x })
      return typeof value === 'number' ? value : NaN
    } catch {
      return NaN
    }
  }
}

function countNodes(node: MathNode): number {
  let count = 0
  node.traverse(() => count++)
  return count
}

/**
 * math.js joins implicit products with `~`, which TeX renders as a visible space. A plain space
 * renders as nothing in math mode but still ends a command such as `\pi`, so `\pi x` stays valid.
 */
function toDisplayTex(node: MathNode): string {
  const tex = mapDeep(node, implicitConstantProduct).toTex({ ...TEX_OPTIONS, handler: constantTex })
  return tex.replace(/~/g, ' ')
}

/**
 * Coefficients [a_n, ..., a_0] when `node` is a sum of monomials c·x^k, otherwise null.
 * Products of sums such as (x+1)(x-2) return null and take the general path.
 */
function polynomialCoefficients(node: MathNode): number[] | null {
  const byPower = new Map<number, number>()
  const collect = (n: MathNode, sign: number): boolean => {
    if (math.isParenthesisNode(n)) return collect(n.content, sign)
    if (math.isOperatorNode(n) && (n.fn === 'add' || n.fn === 'subtract')) {
      return collect(n.args[0], sign) && collect(n.args[1], n.fn === 'add' ? sign : -sign)
    }
    if (math.isOperatorNode(n) && n.fn === 'unaryMinus') return collect(n.args[0], -sign)
    if (math.isOperatorNode(n) && n.fn === 'unaryPlus') return collect(n.args[0], sign)
    const term = monomial(n)
    if (!term) return false
    const [coeff, power] = term
    byPower.set(power, (byPower.get(power) ?? 0) + sign * coeff)
    return true
  }
  if (!collect(node, 1)) return null

  const degree = Math.max(0, ...byPower.keys())
  return Array.from({ length: degree + 1 }, (_, i) => byPower.get(degree - i) ?? 0)
}

/** [coefficient, power] for c, x, x^k, c·x^k and their negations; null otherwise. */
function monomial(node: MathNode): [number, number] | null {
  if (math.isConstantNode(node)) return [node.value, 0]
  if (math.isSymbolNode(node)) return node.name === 'x' ? [1, 1] : null
  if (math.isParenthesisNode(node)) return monomial(node.content)
  if (!math.isOperatorNode(node)) return null
  if (node.fn === 'unaryMinus' || node.fn === 'unaryPlus') {
    const term = monomial(node.args[0])
    return term && node.fn === 'unaryMinus' ? [-term[0], term[1]] : term
  }
  if (node.fn === 'multiply') {
    const [left, right] = node.args
    if (!math.isConstantNode(left)) return null
    const term = monomial(right)
    return term ? [left.value * term[0], term[1]] : null
  }
  if (node.fn === 'pow') {
    const [base, exponent] = node.args
    const k = math.isConstantNode(exponent) ? exponent.value : NaN
    const isX = math.isSymbolNode(base) && base.name === 'x'
    return isX && Number.isInteger(k) && k >= 0 && k <= MAX_POLY_DEGREE ? [1, k] : null
  }
  return null
}

/** Derivative of descending coefficients [a_n, ..., a_0]. */
function differentiateCoefficients(coeffs: number[]): number[] {
  const degree = coeffs.length - 1
  return coeffs.slice(0, -1).map((c, i) => c * (degree - i))
}

function isNumber(node: MathNode): boolean {
  if (math.isConstantNode(node)) return true
  if (math.isSymbolNode(node)) return node.name === 'e' || node.name === 'pi'
  return math.isOperatorNode(node) && node.fn === 'unaryMinus' && isNumber(node.args[0])
}

function startsWithNumber(node: MathNode): boolean {
  if (isNumber(node)) return true
  if (math.isOperatorNode(node) && node.args.length === 2) return startsWithNumber(node.args[0])
  return false
}

/** Marks `number × term` as implicit so it renders as `2x` instead of `2·x`. */
function implicitConstantProduct(node: MathNode): MathNode {
  if (!math.isOperatorNode(node) || node.fn !== 'multiply' || node.args.length !== 2) return node
  const [left, right] = node.args
  const isUnaryMinus = math.isOperatorNode(right) && right.fn === 'unaryMinus'
  if (!isNumber(left) || startsWithNumber(right) || isUnaryMinus) return node
  return new math.OperatorNode('*', 'multiply', [left, right], true)
}

/** Renders numbers rounded to 6 significant digits, without `e` notation. */
function constantTex(node: MathNode): string | undefined {
  if (!math.isConstantNode(node) || typeof node.value !== 'number') return undefined
  const rounded = Number(node.value.toPrecision(6))
  const abs = Math.abs(rounded)
  if (abs !== 0 && (abs < 1e-4 || abs >= 1e6)) {
    const [mantissa, exponent] = rounded.toExponential().split('e')
    return `${mantissa}\\times10^{${Number(exponent)}}`
  }
  return String(rounded)
}
