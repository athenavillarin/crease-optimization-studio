/**
 * Iteration table export.
 *
 * The CSV follows RFC 4180 (CRLF line endings, quoted fields where needed) and holds only numbers
 * and fixed labels, never user text, so no cell can run as a spreadsheet formula.
 */
import type { IterationRecord, SolverResult } from './types'

type SolverSuccess = Extract<SolverResult, { ok: true }>

const COLUMNS = ['k', 'a', 'b', 'c', 'f(c)', "f'(c)", 'width', 'error', 'update'] as const

/** One CSV row per iteration, with numbers at full precision so they read back exactly. */
export function historyToCsv(result: SolverSuccess): string {
  const rows = result.history.map((r: IterationRecord) =>
    [r.k, r.a, r.b, r.c, r.fc, r.dfc, r.width, r.error, r.update].map(cell),
  )
  return [COLUMNS.map(quote), ...rows].map((row) => row.join(',')).join('\r\n') + '\r\n'
}

function cell(value: number | string | null): string {
  if (value === null) return ''
  return quote(String(value))
}

function quote(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
