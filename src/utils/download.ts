import { historyToCsv } from '@/engine/export'
import type { SolverResult } from '@/engine/types'

const CSV_FILE_NAME = 'crease-iterations.csv'
/** Some browsers fetch the blob after `click()` returns, so the URL must outlive the click. */
const REVOKE_DELAY_MS = 10_000

/** Downloads the iteration table of a successful run as a CSV file. */
export function downloadCsv(result: Extract<SolverResult, { ok: true }>): void {
  const blob = new Blob([historyToCsv(result)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = CSV_FILE_NAME
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}
