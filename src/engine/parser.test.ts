import { describe, expect, it } from 'vitest'
import {
  ExpressionError,
  parseExpression,
  polynomialCoefficientsOf,
  polynomialToExpr,
} from './parser'
import { PRESETS } from './presets'

const near = (actual: number, expected: number) => expect(actual).toBeCloseTo(expected, 10)

describe('parseExpression values', () => {
  const cases: [string, number, number, number][] = [
    // expr, x, f(x), f'(x)
    ['x^2 - 4x', 3, -3, 2],
    ['-x^2 + 2x + 3', 0.5, 3.75, 1],
    ['sin(x)', 1, Math.sin(1), Math.cos(1)],
    ['cos(x)', 1, Math.cos(1), -Math.sin(1)],
    ['tan(x)', 0.5, Math.tan(0.5), 1 / Math.cos(0.5) ** 2],
    ['exp(x)', 2, Math.exp(2), Math.exp(2)],
    ['e^x', 2, Math.exp(2), Math.exp(2)],
    ['ln(x)', 2, Math.log(2), 0.5],
    ['log(x)', 100, 2, 1 / (100 * Math.LN10)],
    ['sqrt(x)', 4, 2, 0.25],
    ['abs(x)', -3, 3, -1],
    ['2x', 5, 10, 2],
    ['2sin(x)', 1, 2 * Math.sin(1), 2 * Math.cos(1)],
    ['3x^2', 2, 12, 12],
    ['x^-1', 2, 0.5, -0.25],
    ['ln(ln(x))', Math.E ** 2, Math.log(2), 1 / (2 * Math.E ** 2)],
    ['ln(log(x))', 1000, Math.log(3), 1 / (1000 * Math.LN10 * 3)],
    ['log(ln(x))', Math.E ** 10, 1, 1 / (Math.E ** 10 * 10 * Math.LN10)],
  ]

  it.each(cases)('%s at x = %d', (expr, x, fx, dfx) => {
    const { f, df } = parseExpression(expr)
    near(f(x), fx)
    near(df(x), dfx)
  })

  it('reads x(...), e(...) and pi(...) as multiplication', () => {
    const { f, df } = parseExpression('x(x+1)')
    expect(f(3)).toBe(12)
    expect(df(3)).toBe(7)
    near(parseExpression('pi(x+1)').f(1), 2 * Math.PI)
  })

  it('reads 1/2x as (1/2)x', () => {
    expect(parseExpression('1/2x').f(4)).toBe(2)
  })

  it('takes the real cube root of a negative number', () => {
    near(parseExpression('x^(1/3)').f(-8), -2)
  })

  it('parses the Ideal Valley lesson exactly', () => {
    const { f, df } = parseExpression(PRESETS[0].input.expr)
    for (const x of [-1, 0, 1.5, 2, 4.75]) {
      expect(f(x)).toBe(x * x - 4 * x)
      expect(df(x)).toBe(2 * x - 4)
    }
  })

  it('reads polynomial coefficients from an expression', () => {
    expect(polynomialCoefficientsOf('x^2 - 4x')).toEqual([1, -4, 0])
    expect(polynomialCoefficientsOf('-x^2 + 2*x + 3')).toEqual([-1, 2, 3])
    expect(polynomialCoefficientsOf('5')).toEqual([5])
    expect(polynomialCoefficientsOf('sin(x)')).toBeNull()
    expect(polynomialCoefficientsOf('x(x+1)')).toBeNull()
    expect(polynomialCoefficientsOf('y + 1')).toBeNull()
    expect(polynomialCoefficientsOf('')).toBeNull()
  })

  it('parses every Field Guide preset', () => {
    for (const preset of PRESETS) expect(() => parseExpression(preset.input.expr)).not.toThrow()
  })
})

describe('parseExpression domain', () => {
  it('returns NaN outside the domain instead of throwing', () => {
    expect(parseExpression('ln(x)').f(-1)).toBeNaN()
    expect(parseExpression('sqrt(x)').f(-1)).toBeNaN()
  })

  it('returns NaN for f′ wherever f is undefined', () => {
    expect(parseExpression('ln(x)').df(-8)).toBeNaN()
    expect(parseExpression('log(x)').df(-1)).toBeNaN()
    expect(parseExpression('1/x').df(0)).toBeNaN()
  })

  it('returns a non-finite value at a pole', () => {
    expect(Number.isFinite(parseExpression('1/x').f(0))).toBe(false)
  })
})

describe('parseExpression rejects', () => {
  const rejected = [
    'y + 1',
    'import({})',
    'evaluate("1")',
    'a = 2',
    'f(x) = x',
    'x.y',
    'x.sin(1)',
    '(sin)(x)',
    '[1,2]',
    '"abc"',
    'true',
    'Infinity',
    'x!',
    'x%',
    'x;1',
    '5 cm',
    'x > 1 ? x : 1',
    'foo(x)',
    'sin(x, 2)',
    'E^x',
    'PI*x',
    '',
    '   ',
    'x^',
    'x+'.repeat(250) + 'x',
  ]

  it.each(rejected)('%j', (expr) => {
    expect(() => parseExpression(expr)).toThrow(ExpressionError)
  })

  it('points log(x, b) users to ln', () => {
    expect(() => parseExpression('log(x, 2)')).toThrow(/ln\(x\)/)
  })

  it('names the unexpected variable', () => {
    expect(() => parseExpression('x + y')).toThrow('Only the variable x is allowed (found y).')
  })
})

describe('parseExpression LaTeX', () => {
  it('writes constant products implicitly', () => {
    const { fTex, dfTex } = parseExpression('x^2 - 4*x')
    expect(fTex).not.toContain('\\cdot')
    expect(dfTex).not.toContain('\\cdot')
  })

  it('orders polynomials by descending power', () => {
    expect(parseExpression('3 + x^2').fTex.replace(/\s/g, '')).toMatch(/^\{x\}\^\{2\}\+3$/)
    expect(parseExpression('-x^2 + 2x + 3').dfTex.replace(/\s/g, '')).toBe('-2x+2')
  })

  it('orders a full degree-10 derivative by descending power', () => {
    const { dfTex } = parseExpression(
      'x^10 - 3x^9 + 2x^8 - x^7 + 5x^6 - 4x^5 + x^4 - 7x^3 + 2x^2 - x + 1',
    )
    const powers = [...dfTex.matchAll(/\{\s*x\}\^\{(\d+)\}/g)].map((m) => Number(m[1]))
    expect(powers).toEqual([9, 8, 7, 6, 5, 4, 3, 2])
  })

  it('combines like terms', () => {
    const { fTex, df } = parseExpression('x^2 + 3x + 2x^2 - x')
    expect(fTex.replace(/\s/g, '')).toBe('3{x}^{2}+2x')
    expect(df(1)).toBe(8)
  })

  it('rounds long constants', () => {
    expect(parseExpression('log(x)').dfTex).not.toMatch(/\d{8}/)
  })

  it('does not merge a constant with a negated term', () => {
    expect(parseExpression('2*(-x)').fTex.replace(/\s/g, '')).not.toContain('2-')
  })

  it('writes implicit products without a visible space', () => {
    for (const expr of ['x^2 - 4*x', '2*sin(x)', 'pi*x', '3*x^4 - 4*x^3']) {
      const { fTex, dfTex } = parseExpression(expr)
      expect(fTex).not.toContain('~')
      expect(dfTex).not.toContain('~')
    }
  })

  it('keeps a command such as \\pi separate from the next symbol', () => {
    expect(parseExpression('pi*x').fTex).toMatch(/\\pi\s+x/)
  })

  it('keeps parentheses in an implicit product', () => {
    expect(parseExpression('2(x + 1)').fTex.replace(/\s/g, '')).toContain('\\left(x+1\\right)')
  })

  it('avoids e-notation for very small constants', () => {
    const { fTex, dfTex } = parseExpression('1e-7*x^2')
    for (const tex of [fTex, dfTex]) {
      expect(tex).not.toMatch(/e[+-]/)
      expect(tex).not.toContain('\\cdot10')
    }
  })

  it('writes products with pi implicitly', () => {
    expect(parseExpression('pi*x').fTex).not.toContain('\\cdot')
  })

  it('keeps the nested fraction for the sqrt derivative', () => {
    expect(parseExpression('sqrt(x)').dfTex).toContain('\\frac')
  })
})

describe('parseExpression performance', () => {
  it('handles a power of a sum quickly', () => {
    const start = performance.now()
    parseExpression('(x+1)^8')
    expect(performance.now() - start).toBeLessThan(200)
  })

  it('handles a product of factors quickly', () => {
    const start = performance.now()
    parseExpression(Array.from({ length: 10 }, (_, i) => `(x-${i + 1})`).join('*'))
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('handles a long sum of monomials quickly', () => {
    const expr = Array.from({ length: 40 }, (_, i) => `${i + 1}x^${i % 11}`).join(' + ')
    const start = performance.now()
    parseExpression(expr)
    expect(performance.now() - start).toBeLessThan(500)
  })
})

describe('polynomialToExpr', () => {
  it.each([
    [[1, -4, 0], 'x^2 - 4*x'],
    [[-1, 2, 3], '-x^2 + 2*x + 3'],
    [[0, 0, 5], '5'],
    [[2.5, 0, -1], '2.5*x^2 - 1'],
    [[1, 0, 0, -1], 'x^3 - 1'],
    [[-3], '-3'],
    [[], '0'],
    [[0, 0], '0'],
  ])('%j -> %s', (coeffs, expected) => {
    expect(polynomialToExpr(coeffs)).toBe(expected)
  })

  it('round-trips through parseExpression', () => {
    const { f } = parseExpression(polynomialToExpr([2, -3, 0, 1]))
    expect(f(2)).toBe(2 * 8 - 3 * 4 + 1)
  })

  it('rejects non-finite coefficients', () => {
    expect(() => polynomialToExpr([1, NaN])).toThrow(ExpressionError)
  })
})
