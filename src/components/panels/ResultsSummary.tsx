import { Download } from 'lucide-react'
import type { StationaryClass, StopReason } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { downloadCsv } from '@/utils/download'
import { digitsForTolerance, formatNumber } from '@/utils/formatters'
import { OpenLabSheetButton } from './LabSheetModal'

const STOP_REASONS: Record<StopReason, string> = {
  tolerance: 'Tolerance reached',
  stationary: 'Stationary point',
  maxIter: 'Stopped before reaching ε',
  alreadyConverged: 'Already within ε',
}

const CLASSES: Record<StationaryClass, string> = {
  localMin: 'local minimum',
  localMax: 'local maximum',
  inflection: 'inflection, not an optimum',
}

const BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-hairline bg-paper-active px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2 disabled:cursor-not-allowed disabled:opacity-50'

/** Final estimate, iteration counts, warnings and export actions. */
export function ResultsSummary() {
  const result = useCreaseStore((s) => s.result)
  const isStale = useCreaseStore(selectIsStale)
  const digits = useCreaseStore((s) => (s.solvedInput ? digitsForTolerance(s.solvedInput.tol) : 6))

  return (
    <section
      aria-label="Results Summary"
      className="flex flex-col gap-3 border border-hairline bg-paper p-4 text-sm"
    >
      <h2 className="font-serif text-lg font-semibold">Results Summary</h2>

      {isStale && (
        <p role="status" className="border-l-2 border-accent pl-2">
          Inputs have changed. Press Solve to update these results.
        </p>
      )}

      {result && !result.ok && (
        <p role="alert" className="border-2 border-accent bg-paper-active p-3">
          {result.error.message}
        </p>
      )}

      {result?.ok && (
        <>
          <p className="self-start border border-accent-2 px-2 py-0.5 font-medium">
            {STOP_REASONS[result.stopReason]}
            {result.stationaryClass && `: ${CLASSES[result.stationaryClass]}`}
          </p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {[
              ['x*', formatNumber(result.xStar, digits)],
              ['f(x*)', formatNumber(result.fxStar, digits)],
              ['Iterations performed', String(result.iterations)],
              ['Theoretical bound N', String(result.theoreticalBound)],
              ['Final width', formatNumber(result.finalWidth)],
            ].map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="tabular text-right">{value}</dd>
              </div>
            ))}
          </dl>

          {result.warnings.map((warning, i) => (
            <p key={`${warning.code}-${i}`} className="border-l-2 border-accent pl-2">
              {warning.message}
            </p>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={BUTTON}
              disabled={isStale}
              onClick={() => downloadCsv(result)}
            >
              <Download size={16} aria-hidden />
              Download CSV
            </button>
            <OpenLabSheetButton />
          </div>
        </>
      )}
    </section>
  )
}
