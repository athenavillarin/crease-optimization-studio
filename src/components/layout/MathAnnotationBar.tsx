import katex from 'katex'
import { AlertCircle, AlertTriangle, ArrowLeftRight } from 'lucide-react'
import { useMemo } from 'react'
import type { Objective } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'

/** Typeset f(x) | f′(x) strip with compact validation and warning banners. */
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

  const showSolverError = !parseError && result !== null && !result.ok && !isStale
  const showWarnings = result !== null && result.ok && !isStale && result.warnings.length > 0

  return (
    <section aria-label="Function and derivative" className="flex flex-col gap-2">
      <div className="rounded-lg border border-hairline bg-paper px-3.5 py-2">
        {rendered ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink">
            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 select-none font-serif italic text-ink-muted">f(x) =</span>
              <span
                className="max-w-full overflow-x-auto py-0.5"
                dangerouslySetInnerHTML={{ __html: rendered.fHtml }}
              />
            </div>

            <span className="hidden h-4 w-px shrink-0 bg-hairline sm:block" aria-hidden="true" />

            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 select-none font-serif italic text-ink-muted">f′(x) =</span>
              <span
                className="max-w-full overflow-x-auto py-0.5"
                dangerouslySetInnerHTML={{ __html: rendered.dfHtml }}
              />
            </div>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">
            Enter a valid expression in x to preview f(x) and f′(x).
          </p>
        )}
      </div>

      {parseError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger-surface px-3 py-1.5 text-xs text-danger"
        >
          <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
          <span className="tabular">{parseError}</span>
        </div>
      )}

      {showSolverError && result && !result.ok && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger-surface px-3 py-2 text-xs text-danger"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
            <span className="tabular">{result.error.message}</span>
          </div>

          {result.error.code === 'wrongObjective' && (
            <button
              type="button"
              onClick={handleFlipObjective}
              className="inline-flex shrink-0 items-center gap-1.5 rounded border border-danger/40 bg-paper-active px-2.5 py-1 text-xs font-medium text-danger transition-colors duration-150 hover:border-danger hover:bg-paper"
            >
              <ArrowLeftRight size={13} aria-hidden="true" />
              <span>{flipLabel}</span>
            </button>
          )}
        </div>
      )}

      {showWarnings && result && result.ok && (
        <div className="flex flex-col gap-1.5">
          {result.warnings.map((warning, i) => (
            <div
              key={`${warning.code}-${i}`}
              role="status"
              className="tabular flex items-center gap-2 rounded-md border border-warning/30 bg-warning-surface px-3 py-1.5 text-xs text-warning"
            >
              <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
              <span>{warning.message}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
