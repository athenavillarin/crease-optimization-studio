/**
 * Iteration table export.
 *
 * The CSV follows RFC 4180 (CRLF line endings, quoted fields where needed) and holds only numbers
 * and fixed labels, never user text, so no cell can run as a spreadsheet formula. An empty cell
 * means the column does not apply (the midpoint at k = 0); `undefined` marks an f′(c) that does
 * not exist, as at a kink.
 */
import type { IterationRecord, SolverResult } from './types'

type SolverSuccess = Extract<SolverResult, { ok: true }>

const COLUMNS = ['k', 'a', 'b', 'c', 'f(c)', "f'(c)", 'width', 'error', 'update'] as const

/** One CSV row per iteration, with numbers at full precision so they read back exactly. */
export function historyToCsv(result: SolverSuccess): string {
  const rows = result.history.map((r: IterationRecord) => [
    ...[r.k, r.a, r.b, r.c, r.fc].map(cell),
    r.k > 0 && r.dfc === null ? 'undefined' : cell(r.dfc),
    ...[r.width, r.error, r.update].map(cell),
  ])
  return [COLUMNS.map(quote), ...rows].map((row) => row.join(',')).join('\r\n') + '\r\n'
}

function cell(value: number | string | null): string {
  if (value === null) return ''
  if (Object.is(value, -0)) return '-0'
  return quote(String(value))
}

function quote(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
