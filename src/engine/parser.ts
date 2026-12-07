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

  let derivative: MathNode
  try {
    derivative = math.derivative(node, 'x')
  } catch {
    throw new ExpressionError("Can't differentiate this expression.")
  }

  const f = compile(node)
  const rawDf = compile(derivative)
  return {
    f,
    df: (x) => (Number.isFinite(f(x)) ? rawDf(x) : NaN),
    fTex: toDisplayTex(node),
    dfTex: toDisplayTex(derivative),
  }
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

function toDisplayTex(node: MathNode): string {
  let display = node
  if (isExpandedPolynomial(node)) {
    try {
      display = math.rationalize(node)
    } catch {
      display = node
    }
  }
  return mapDeep(display, implicitConstantProduct).toTex({
    ...TEX_OPTIONS,
    handler: constantTex,
  })
}

/** True for trees built only from +, −, ×, numbers, x and x^k with a small whole k. */
function isExpandedPolynomial(node: MathNode): boolean {
  if (math.isConstantNode(node)) return Number.isFinite(node.value)
  if (math.isSymbolNode(node)) return node.name === 'x'
  if (math.isParenthesisNode(node)) return isExpandedPolynomial(node.content)
  if (!math.isOperatorNode(node)) return false
  if (node.fn === 'pow') {
    const [base, exponent] = node.args
    const k = math.isConstantNode(exponent) ? exponent.value : NaN
    return math.isSymbolNode(base) && base.name === 'x' && Number.isInteger(k) && k >= 0 && k <= 10
  }
  const polynomialOps = ['add', 'subtract', 'multiply', 'unaryMinus', 'unaryPlus']
  return polynomialOps.includes(node.fn) && node.args.every(isExpandedPolynomial)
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
