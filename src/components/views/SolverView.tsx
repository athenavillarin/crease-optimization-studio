import { AlertTriangle, Compass, Play } from 'lucide-react'
import { GraphControls } from '@/components/graph/GraphControls'
import { GraphPaperCanvas } from '@/components/graph/GraphPaperCanvas'
import { PaperHingeFlap } from '@/components/graph/PaperHingeFlap'
import { TimelineDock } from '@/components/graph/TimelineDock'
import { MathAnnotationBar } from '@/components/layout/MathAnnotationBar'
import { SolverToolbar } from '@/components/layout/SolverToolbar'
import { IterationLedger } from '@/components/panels/IterationLedger'
import { MarginNotes } from '@/components/panels/MarginNotes'
import { ResultsSummary } from '@/components/panels/ResultsSummary'
import { PRESETS } from '@/engine/presets'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'

/** Default workspace: inputs, graph with Margin Notes, timeline, ledger and results. */
export function SolverView() {
  const result = useCreaseStore((s) => s.result)
  const isStale = useCreaseStore(selectIsStale)
  const solve = useCreaseStore((s) => s.solve)
  const loadPreset = useCreaseStore((s) => s.loadPreset)
  const setView = useCreaseStore((s) => s.setView)

  return (
    <div className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-3.5 px-3 py-3 sm:gap-4 sm:px-5 sm:py-4 lg:px-6 lg:py-5">
      {/* Unboxed editorial header */}
      <header className="px-0.5">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Bisection Solver
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
          Locate local minima or maxima on [a, b] by halving the interval using the sign of f′(x).
        </p>
      </header>

      {/* Unified workbench sheet: SolverToolbar + MathAnnotationBar */}
      <div className="min-w-0 rounded-lg border border-hairline bg-paper-active">
        <SolverToolbar />
        <div className="rounded-b-lg border-t border-hairline bg-paper">
          <MathAnnotationBar />
        </div>
      </div>

      {/* Primary Workspace Row: Graph (~65%) + Margin Notes */}
      <div className="grid grid-cols-1 items-start gap-4 min-[960px]:grid-cols-[minmax(0,1fr)_18.5rem] xl:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div className="flex min-w-0 flex-col">
          <div className="relative min-w-0">
            <GraphPaperCanvas />
            <PaperHingeFlap />
            <GraphControls />
          </div>
          <div className="mt-2 min-w-0 border-t border-hairline pt-2">
            <TimelineDock />
          </div>
        </div>

        <div className="min-w-0">
          <MarginNotes />
        </div>
      </div>

      {/* Lower Strip: Empty-state guide before first Solve, otherwise Ledger + Results */}
      {result === null ? (
        <section
          aria-label="Getting started"
          className="min-w-0 rounded-lg border border-hairline bg-paper-active p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 min-[960px]:flex-row min-[960px]:items-center min-[960px]:justify-between">
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-semibold text-ink">
                Ready to fold your first bracket
              </h3>
              <ol className="mt-2 flex flex-col gap-1 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-5">
                <li className="tabular">1. Enter a polynomial or expression in x.</li>
                <li className="tabular">2. Set the bracket [a, b] and tolerance ε.</li>
                <li className="tabular">3. Click Solve to step through each bisection fold.</li>
              </ol>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => loadPreset(PRESETS[0].id)}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-paper-active transition-colors duration-150 hover:bg-accent/90 sm:min-h-0 sm:w-auto"
              >
                <Play size={14} aria-hidden="true" />
                <span>Load Ideal Valley</span>
              </button>
              <button
                type="button"
                onClick={() => setView('fieldGuide')}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-md border border-hairline-strong bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-frame sm:min-h-0 sm:w-auto"
              >
                <Compass size={14} aria-hidden="true" />
                <span>Browse Field Guide</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="flex min-w-0 flex-col gap-2.5">
          {isStale && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/35 bg-warning-surface px-3 py-2 text-xs text-warning"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
                <span>Inputs changed — Press Solve to update results.</span>
              </div>
              <button
                type="button"
                onClick={solve}
                className="inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded border border-warning/40 bg-paper-active px-2.5 py-0.5 text-xs font-medium text-warning transition-colors duration-150 hover:border-warning hover:bg-paper sm:min-h-0 sm:w-auto"
              >
                Press Solve
              </button>
            </div>
          )}

          <div
            className={`grid grid-cols-1 items-start gap-4 transition-opacity duration-150 min-[960px]:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_20rem] ${
              isStale ? 'opacity-55' : ''
            }`}
          >
            <div className="min-w-0">
              <IterationLedger />
            </div>
            <div className="min-w-0">
              <ResultsSummary />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
