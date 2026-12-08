import type { IterationRecord } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { digitsForTolerance, formatNumber, formatSlope } from '@/utils/formatters'

const COLUMNS = ['k', 'a', 'b', 'c', 'f(c)', 'f′(c)', 'width', 'error', 'update']

/** Scrollable iteration table from k = 0 with click-to-jump rows. */
export function IterationLedger() {
  const result = useCreaseStore((s) => s.result)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  const setActiveIteration = useCreaseStore((s) => s.setActiveIteration)
  const isStale = useCreaseStore(selectIsStale)
  // Only the solved run's ε counts, so the digits don't change while a new ε is typed.
  const digits = useCreaseStore((s) => (s.solvedInput ? digitsForTolerance(s.solvedInput.tol) : 6))

  return (
    <section
      aria-label="Iteration Ledger"
      className="min-w-0 border border-hairline bg-paper p-4 text-sm"
    >
      <h2 className="mb-2 font-serif text-lg font-semibold">Iteration Ledger</h2>

      {isStale && (
        <p role="status" className="mb-2 border-l-2 border-accent pl-2">
          Inputs have changed. Press Solve to update this table.
        </p>
      )}

      {result === null && <p className="text-ink-muted">Press Solve to fill the table.</p>}

      {result && !result.ok && (
        <p role="alert" className="tabular border-2 border-accent bg-paper-active p-3">
          {result.error.message}
        </p>
      )}

      {result?.ok && (
        <div className="max-h-80 overflow-auto">
          <table className="w-full whitespace-nowrap text-right">
            <thead className="sticky top-0 bg-paper">
              <tr className="border-b border-hairline">
                {COLUMNS.map((column) => (
                  <th key={column} scope="col" className="px-2 py-1 font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.history.map((record, i) => {
                // Clamped the same way as Margin Notes, so both panels show the same row.
                const isActive =
                  i === Math.max(0, Math.min(activeIteration, result.history.length - 1))
                return (
                  <tr
                    key={record.k}
                    onClick={() => setActiveIteration(record.k)}
                    aria-current={isActive ? 'step' : undefined}
                    className={`cursor-pointer border-b border-hairline ${isActive ? 'bg-vellum' : ''}`}
                  >
                    <td className="tabular px-2 py-1">
                      <button type="button" aria-label={`Show iteration ${record.k}`}>
                        {record.k}
                      </button>
                    </td>
                    {cells(record, digits).map((text, i) => (
                      <td key={COLUMNS[i + 1]} className="tabular px-2 py-1">
                        {text}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Display text for every column after k. */
function cells(
  { k, a, b, c, fc, dfc, width, error, update }: IterationRecord,
  digits: number,
): string[] {
  return [
    ...[a, b, c, fc].map((v) => formatNumber(v, digits)),
    formatSlope(k, dfc, digits),
    formatNumber(width),
    formatNumber(error),
    update,
  ]
}
