import katex from 'katex'
import { AlertCircle, AlertTriangle, ArrowLeftRight } from 'lucide-react'
import { useMemo } from 'react'
import type { Objective, SolverError, SolverWarning } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'

const ERROR_LABELS: Record<SolverError['code'], string> = {
  invalidOrder: 'Invalid bounds',
  nonPositiveTol: 'Invalid tolerance',
  syntax: 'Syntax error',
  domain: 'Domain error',
  noSignChange: 'No sign change',
  wrongObjective: 'Objective mismatch',
}

const WARNING_LABELS: Record<SolverWarning['code'], string> = {
  nonUnimodal: 'Non-unimodal',
  boundaryStationary: 'Boundary stationary',
  tinyTolerance: 'Tiny tolerance',
}

/** Typeset f(x) | f′(x) strip with inline status cues and wrong-objective quick switch. */
export function MathAnnotationBar() {
  const parsed = useCreaseStore((s) => s.parsed)
  const parseError = useCreaseStore((s) => s.parseError)
  const result = useCreaseStore((s) => s.result)
  const solvedInput = useCreaseStore((s) => s.solvedInput)
  const input = useCreaseStore((s) => s.input)
  const isStale = useCreaseStore(selectIsStale)
  const setInput = useCreaseStore((s) => s.setInput)
  const solve = useCreaseStore((s) => s.solve)

  const rendered = useMemo(() => {
    if (!parsed) return null
    return {
      fHtml: katex.renderToString(parsed.fTex, { throwOnError: false, displayMode: false }),
      dfHtml: katex.renderToString(parsed.dfTex, { throwOnError: false, displayMode: false }),
    }
  }, [parsed])

  const activeObjective = solvedInput?.objective ?? input.objective
  const flippedObjective: Objective = activeObjective === 'minimize' ? 'maximize' : 'minimize'
  const flipLabel = flippedObjective === 'maximize' ? 'Switch to Maximize' : 'Switch to Minimize'

  const handleFlipObjective = () => {
    setInput({ objective: flippedObjective })
    solve()
  }

  const freshSolverError =
    !parseError && result !== null && !result.ok && !isStale ? result.error : null
  const isWrongObjective = freshSolverError?.code === 'wrongObjective'
  const inlineError = freshSolverError && !isWrongObjective ? freshSolverError : null
  const warnings = !parseError && result !== null && result.ok && !isStale ? result.warnings : []

  return (
    <section aria-label="Function and derivative" className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-2.5 leading-normal">
        {rendered ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink">
            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 select-none font-serif italic text-ink-muted">f(x) =</span>
              <span
                className="min-w-0 max-w-full overflow-x-auto overflow-y-hidden py-1 leading-normal"
                dangerouslySetInnerHTML={{ __html: rendered.fHtml }}
              />
            </div>

            <span className="hidden h-4 w-px shrink-0 bg-hairline sm:block" aria-hidden="true" />

            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 select-none font-serif italic text-ink-muted">f′(x) =</span>
              <span
                className="min-w-0 max-w-full overflow-x-auto overflow-y-hidden py-1 leading-normal"
                dangerouslySetInnerHTML={{ __html: rendered.dfHtml }}
              />
            </div>
          </div>
        ) : (
          <p className="py-0.5 text-xs text-ink-muted">
            Enter a valid expression in x to preview f(x) and f′(x).
          </p>
        )}

        {(inlineError || warnings.length > 0) && (
          <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto">
            {inlineError && (
              <span
                role="alert"
                title={inlineError.message}
                aria-label={inlineError.message}
                className="inline-flex items-center gap-1.5 rounded border border-danger/30 bg-danger-surface px-2 py-0.5 text-xs font-medium text-danger"
              >
                <AlertCircle size={13} aria-hidden="true" className="shrink-0" />
                <span>{ERROR_LABELS[inlineError.code]}</span>
              </span>
            )}

            {warnings.map((warning, i) => (
              <span
                key={`${warning.code}-${i}`}
                role="status"
                title={warning.message}
                aria-label={warning.message}
                className="inline-flex items-center gap-1.5 rounded border border-warning/30 bg-warning-surface px-2 py-0.5 text-xs font-medium text-warning"
              >
                <AlertTriangle size={13} aria-hidden="true" className="shrink-0" />
                <span>{WARNING_LABELS[warning.code]}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {isWrongObjective && freshSolverError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-hairline bg-danger-surface/70 px-3.5 py-2 text-xs text-danger"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
            <span className="tabular">{freshSolverError.message}</span>
          </div>

          <button
            type="button"
            onClick={handleFlipObjective}
            className="inline-flex min-h-[36px] w-full shrink-0 items-center justify-center gap-1.5 rounded border border-danger/40 bg-paper-active px-2.5 py-1 text-xs font-medium text-danger transition-colors duration-150 hover:border-danger hover:bg-paper sm:min-h-0 sm:w-auto"
          >
            <ArrowLeftRight size={13} aria-hidden="true" />
            <span>{flipLabel}</span>
          </button>
        </div>
      )}
    </section>
  )
}
