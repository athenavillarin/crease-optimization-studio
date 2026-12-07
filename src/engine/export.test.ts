import { describe, expect, it } from 'vitest'
import { solve } from './bisection'
import { historyToCsv } from './export'
import { PRESETS } from './presets'
import type { IterationRecord, SolverInput, SolverResult } from './types'

const IDEAL_VALLEY: SolverInput = { ...PRESETS[0].input }

function success(input: SolverInput) {
  const result = solve(input)
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}`)
  return result
}

/** Splits CSV text without quoted fields into rows of cells. */
function rows(csv: string): string[][] {
  return csv
    .split('\r\n')
    .slice(0, -1)
    .map((line) => line.split(','))
}

describe('historyToCsv', () => {
  const result = success(IDEAL_VALLEY)
  const csv = historyToCsv(result)
  const [header, ...body] = rows(csv)

  it('writes an ASCII header', () => {
    expect(header).toEqual(['k', 'a', 'b', 'c', 'f(c)', "f'(c)", 'width', 'error', 'update'])
  })

  it('writes one row per iteration', () => {
    expect(body).toHaveLength(result.history.length)
  })

  it('ends every line with CRLF', () => {
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(csv.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('leaves the midpoint cells empty at k = 0', () => {
    expect(body[0]).toEqual(['0', '0', '5', '', '', '', '5', '2.5', 'initial'])
  })

  it('reads every number back exactly', () => {
    result.history.forEach((record, i) => {
      const values = [
        record.k,
        record.a,
        record.b,
        record.c,
        record.fc,
        record.dfc,
        record.width,
        record.error,
      ]
      values.forEach((value, j) => {
        if (value === null) expect(body[i][j]).toBe('')
        else expect(Number(body[i][j])).toBe(value)
      })
      expect(body[i][8]).toBe(record.update)
    })
  })

  it('exports a stationary run with its converged row', () => {
    const stationary = success({ ...IDEAL_VALLEY, b: 4 })
    const last = rows(historyToCsv(stationary)).at(-1)
    expect(last).toEqual(['1', '0', '4', '2', '-4', '0', '4', '2', 'converged'])
  })

  it('quotes a field that contains a comma or a quote', () => {
    const fake: Extract<SolverResult, { ok: true }> = {
      ...result,
      history: [{ ...result.history[0], update: 'a,"b"' as IterationRecord['update'] }],
    }
    expect(historyToCsv(fake).split('\r\n')[1]).toBe('0,0,5,,,,5,2.5,"a,""b"""')
  })
})
