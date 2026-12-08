import { describe, expect, it } from 'vitest'
import type { IterationRecord, Objective } from '@/engine/types'
import {
  digitsForTolerance,
  formatNumber,
  formatSlope,
  marginNote,
  practiceHint,
} from './formatters'

const record = (fields: Partial<IterationRecord>) =>
  ({
    k: 1,
    a: 2,
    b: 4,
    c: 2,
    fc: 1,
    dfc: -1,
    width: 2,
    error: 1,
    update: 'a<-c',
    ...fields,
  }) as IterationRecord

const minimize: Objective = 'minimize'
const maximize: Objective = 'maximize'

describe('formatNumber', () => {
  it('uses a placeholder for missing or non-finite values', () => {
    for (const value of [null, NaN, Infinity, -Infinity]) expect(formatNumber(value)).toBe('—')
  })

  it('never renders negative zero', () => {
    expect(formatNumber(-0)).toBe('0')
  })

  it('formats normal values and trims trailing zeros', () => {
    expect(formatNumber(2)).toBe('2')
    expect(formatNumber(-1.5)).toBe('-1.5')
    expect(formatNumber(1 / 3, 4)).toBe('0.3333')
    expect(formatNumber(100, 0)).toBe('100')
    expect(formatNumber(0.0001)).toBe('0.0001')
  })

  it('uses scientific notation for extreme values', () => {
    expect(formatNumber(1e-6)).toBe('1e-6')
    expect(formatNumber(-2.5e-8)).toBe('-2.5e-8')
    expect(formatNumber(1e6)).toBe('1e+6')
  })

  it('keeps the same significant figures on both sides of the 1e-4 switch', () => {
    expect(formatNumber(0.000123456789)).toBe('0.000123457')
    expect(formatNumber(0.0000123456789)).toBe('1.23457e-5')
    expect(formatNumber(1.220703125e-4)).toBe('0.00012207')
    expect(formatNumber(-0.001, 2)).toBe('-0.001')
  })

  it('formats a value that rounds up to 1e6 like 1e6', () => {
    expect(formatNumber(999999.9999999)).toBe('1e+6')
  })

  it('clamps out-of-range digits instead of throwing', () => {
    expect(formatNumber(1 / 3, -5)).toBe('0.3')
    expect(formatNumber(1 / 3, 500)).toBe('0.333333333333333')
  })
})

describe('marginNote', () => {
  it('describes the initial bracket', () => {
    const note = marginNote(
      record({
        k: 0,
        a: 0,
        c: null,
        fc: null,
        dfc: null,
        width: 4,
        error: null,
        update: 'initial',
      }),
      minimize,
    )
    expect(note).toContain('[0, 4]')
  })

  it('names the discarded half', () => {
    expect(marginNote(record({}), minimize)).toContain('left half [a, c]')
    expect(marginNote(record({ dfc: 1, update: 'b<-c' }), minimize)).toContain('right half [c, b]')
    expect(marginNote(record({ dfc: 1 }), maximize)).toContain('maximum lies to the right')
  })

  it('handles kinks and stationary hits', () => {
    expect(marginNote(record({ dfc: null }), minimize)).toContain('kink')
    expect(marginNote(record({ dfc: null, update: 'converged' }), minimize)).toContain('corner')
    expect(marginNote(record({ dfc: 0, update: 'converged' }), maximize)).toContain('f′(c) = 0')
  })

  it('names what a converged row actually found', () => {
    const corner = record({ dfc: null, update: 'converged' })
    expect(marginNote(corner, minimize, 'localMin')).toContain('local minimum')
    const peak = marginNote(corner, minimize, 'localMax')
    expect(peak).toContain('local maximum')
    expect(peak).toContain('not the minimum you asked for')
    expect(peak).not.toContain('as the minimum')
    const flat = record({ dfc: 0, update: 'converged' })
    expect(marginNote(flat, maximize, 'inflection')).toContain('inflection point, not a maximum')
    expect(marginNote(flat, maximize)).toContain('does not prove')
  })
})

describe('practiceHint', () => {
  it.each([
    [-1, minimize, 'discard the left half'],
    [1, minimize, 'discard the right half'],
    [-1, maximize, 'discard the right half'],
    [1, maximize, 'discard the left half'],
  ])('f′(c) = %s, %s', (dfc, objective, expected) => {
    expect(practiceHint(dfc, objective)).toContain(expected)
  })

  it('discards nothing at a stationary point', () => {
    expect(practiceHint(0, minimize)).toContain('neither half')
    expect(practiceHint(-1e-16, maximize)).toContain('neither half')
  })

  it('treats an undefined slope as a corner, not a negative slope', () => {
    for (const dfc of [null, NaN, Infinity]) {
      const hint = practiceHint(dfc, minimize)
      expect(hint).toContain('corner')
      expect(hint).not.toContain('negative')
    }
  })
})

describe('formatSlope', () => {
  it('marks a kink row as undefined but keeps the k = 0 placeholder', () => {
    expect(formatSlope(3, null)).toBe('undefined')
    expect(formatSlope(0, null)).toBe('—')
    expect(formatSlope(2, -0.5)).toBe('-0.5')
  })
})

describe('digitsForTolerance', () => {
  it('keeps the default for ordinary tolerances', () => {
    expect(digitsForTolerance(0.01)).toBe(6)
    expect(digitsForTolerance(1e-5)).toBe(6)
  })

  it('adds digits for tiny tolerances so late bounds stay distinct', () => {
    expect(digitsForTolerance(1e-12)).toBe(13)
    expect(formatNumber(1.9999999999709, digitsForTolerance(1e-12))).not.toBe('2')
  })

  it('never prints digits past what a double can hold', () => {
    expect(formatNumber(12345.6789, digitsForTolerance(1e-12))).toBe('12345.6789')
    expect(formatNumber(1.9999999999709, 20)).toBe('1.9999999999709')
    expect(formatNumber(1.234567890123456e-8, 20)).toBe('1.23456789012346e-8')
  })

  it('falls back to the default for invalid tolerances', () => {
    for (const tol of [0, -1, NaN, Infinity]) expect(digitsForTolerance(tol)).toBe(6)
  })
})
