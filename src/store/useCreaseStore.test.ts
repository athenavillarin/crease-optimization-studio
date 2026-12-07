import { beforeEach, describe, expect, it } from 'vitest'
import { solve as runBisection } from '@/engine/bisection'
import { MOCK_STATIONARY, MOCK_STATIONARY_INPUT } from '@/engine/mockResult'
import { PRESETS } from '@/engine/presets'
import { selectIsStale, useCreaseStore } from './useCreaseStore'

const initial = useCreaseStore.getState()
const store = () => useCreaseStore.getState()

beforeEach(() => {
  useCreaseStore.setState(initial, true)
})

describe('solve', () => {
  it('stores the solver result for the current input and rewinds playback', () => {
    store().setActiveIteration(4)
    store().setPlaying(true)
    store().solve()
    expect(store().result).toEqual(runBisection(store().input))
    expect(store().activeIteration).toBe(0)
    expect(store().isPlaying).toBe(false)
    expect(selectIsStale(store())).toBe(false)
  })

  it('reports an invalid expression as a syntax error', () => {
    store().setInput({ expr: 'y + 1' })
    store().solve()
    const { result } = store()
    expect(result?.ok).toBe(false)
    if (result && !result.ok) expect(result.error.code).toBe('syntax')
  })

  it('does not flag a blank field as stale after solving with it', () => {
    store().setInput({ tol: NaN })
    store().solve()
    const { result } = store()
    if (result && !result.ok) expect(result.error.code).toBe('nonPositiveTol')
    else throw new Error('expected a failed run')
    expect(selectIsStale(store())).toBe(false)
  })
})

describe('selectIsStale', () => {
  it('is false before any solve', () => {
    expect(selectIsStale(store())).toBe(false)
  })

  it('tracks edits since the last solve', () => {
    store().solve()
    store().setInput({ b: 4 })
    expect(selectIsStale(store())).toBe(true)
    store().setInput({ b: initial.input.b })
    expect(selectIsStale(store())).toBe(false)
  })

  it('never flags a result stored with setResult', () => {
    store().solve()
    store().setResult(MOCK_STATIONARY)
    store().setInput(MOCK_STATIONARY_INPUT)
    expect(selectIsStale(store())).toBe(false)
  })
})

describe('parsing', () => {
  it('parses the initial expression', () => {
    expect(store().parsed?.f(2)).toBe(-4)
    expect(store().parseError).toBeNull()
  })

  it('re-parses when the expression changes', () => {
    store().setInput({ expr: 'x^3' })
    expect(store().parsed?.df(2)).toBe(12)
  })

  it('keeps an error message for an invalid expression', () => {
    store().setInput({ expr: 'y + 1' })
    expect(store().parsed).toBeNull()
    expect(store().parseError).toEqual(expect.any(String))
  })

  it('does not re-parse when other fields change', () => {
    const { parsed } = store()
    store().setInput({ a: -1 })
    expect(store().parsed).toBe(parsed)
  })
})

describe('polynomial builder', () => {
  it('converts coefficients into the expression', () => {
    store().setCoefficients([2, 0, -1])
    expect(store().input.expr).toBe('2*x^2 - 1')
    expect(store().parsed?.f(1)).toBe(1)
  })

  it('keeps the coefficients but reports non-finite ones', () => {
    store().setCoefficients([NaN, 1])
    expect(store().coefficients).toEqual([NaN, 1])
    expect(store().parsed).toBeNull()
    expect(store().parseError).toEqual(expect.any(String))
    store().solve()
    const { result } = store()
    if (result && !result.ok) expect(result.error.code).toBe('syntax')
    else throw new Error('expected a failed run')
  })

  it('rebuilds the expression from coefficients when switching to polynomial mode', () => {
    store().setInput({ expr: 'sin(x)' })
    store().setInputMode('polynomial')
    expect(store().input.expr).toBe('x^2 - 4*x')
    store().setInputMode('expression')
    expect(store().input.expr).toBe('x^2 - 4*x')
  })
})

describe('loadPreset', () => {
  it('loads a lesson into the Solver view and solves it', () => {
    store().setView('fieldGuide')
    store().setInputMode('polynomial')
    store().loadPreset('flat-inflection')
    const preset = PRESETS.find((p) => p.id === 'flat-inflection')
    expect(store().view).toBe('solver')
    expect(store().inputMode).toBe('expression')
    expect(store().input).toEqual(preset?.input)
    expect(store().input).not.toBe(preset?.input)
    const { result } = store()
    if (result?.ok) expect(result.stationaryClass).toBe('inflection')
    else throw new Error('expected a successful run')
    expect(selectIsStale(store())).toBe(false)
  })

  it('ignores an unknown id', () => {
    const before = store()
    store().loadPreset('nope')
    expect(store()).toBe(before)
  })
})
