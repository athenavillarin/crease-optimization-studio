import type { SolverResult, StationaryClass, StopReason } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { digitsForTolerance, formatNumber, formatSlope, marginNote } from '@/utils/formatters'

type Success = Extract<SolverResult, { ok: true }>

const STOP_REASONS: Record<StopReason, string> = {
  tolerance: 'The interval width reached the tolerance ε.',
  stationary: 'The search landed exactly on an optimum or stationary point.',
  maxIter: 'The search stopped before the width reached ε.',
  alreadyConverged: 'The starting interval was already within ε.',
}

const CLASSES: Record<StationaryClass, string> = {
  localMin: 'Local minimum',
  localMax: 'Local maximum',
  inflection: 'Inflection point, not an optimum',
}

/** Ruled side notebook narrating the active iteration. */
export function MarginNotes() {
  const result = useCreaseStore((s) => s.result)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  // The notes describe the solved run, even if the objective has been changed since.
  const objective = useCreaseStore((s) => s.solvedInput?.objective ?? s.input.objective)
  const isStale = useCreaseStore(selectIsStale)
  // Only the solved run's ε counts, so the digits don't change while a new ε is typed.
  const digits = useCreaseStore((s) => (s.solvedInput ? digitsForTolerance(s.solvedInput.tol) : 6))

  const index = result?.ok ? Math.max(0, Math.min(activeIteration, result.history.length - 1)) : 0
  const record = result?.ok ? result.history[index] : null

  return (
    <section
      aria-label="Margin Notes"
      className="flex flex-col gap-3 border border-hairline bg-paper p-4 text-sm"
    >
      <h2 className="font-serif text-lg font-semibold">Margin Notes</h2>

      {isStale && (
        <p role="status" className="border-l-2 border-accent pl-2">
          Inputs have changed. Press Solve to update these notes.
        </p>
      )}

      {result === null && <p className="text-ink-muted">Press Solve to see each fold explained.</p>}

      {result && !result.ok && (
        <p role="alert" className="tabular border-l-2 border-accent pl-2">
          {result.error.message}
        </p>
      )}

      {result?.ok && record && (
        <>
          {result.warnings.map((warning, i) => (
            // A run can carry two warnings with the same code (one per endpoint).
            <p key={`${warning.code}-${i}`} className="tabular border-l-2 border-accent pl-2">
              {warning.message}
            </p>
          ))}

          <div className="border-t border-hairline pt-3">
            <h3 className="tabular font-semibold">Iteration {record.k}</h3>
            <p className="tabular mt-1 font-serif leading-relaxed">
              {marginNote(record, objective, result.stationaryClass)}
            </p>
          </div>

          <Values
            digits={digits}
            rows={[
              ['a', record.a],
              ['b', record.b],
              ['c', record.c],
              ['f′(c)', formatSlope(record.k, record.dfc, digits)],
              ['Width', record.width],
            ]}
          />

          {index === result.history.length - 1 && <ConvergedCard result={result} digits={digits} />}
        </>
      )}
    </section>
  )
}

/** Final estimate, why the run ended and, for a stationary hit, what kind of point it is. */
function ConvergedCard({ result, digits }: { result: Success; digits: number }) {
  const { stopReason, stationaryClass } = result
  const converged = stopReason !== 'maxIter' && stationaryClass !== 'inflection'

  return (
    <div className="border-2 border-accent-2 bg-paper-active p-3">
      <h3 className="font-serif text-base font-semibold">
        {converged ? 'Converged' : 'Search stopped'}
      </h3>
      <Values
        digits={digits}
        rows={[
          ['x*', result.xStar],
          ['f(x*)', result.fxStar],
        ]}
      />
      <p className="mt-2">{STOP_REASONS[stopReason]}</p>
      {stationaryClass && <p className="mt-1 font-semibold">{CLASSES[stationaryClass]}</p>}
    </div>
  )
}

/** Label and value pairs; a string value is shown as already formatted. */
function Values({ rows, digits }: { rows: [string, number | string | null][]; digits: number }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-muted">{label}</dt>
          <dd className="tabular text-right">
            {typeof value === 'string' ? value : formatNumber(value, digits)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
