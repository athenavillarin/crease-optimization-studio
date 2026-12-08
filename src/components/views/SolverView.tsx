import { Compass, Play } from 'lucide-react'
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
import { useCreaseStore } from '@/store/useCreaseStore'

/** Default workspace: inputs, graph with Margin Notes, timeline, ledger and results. */
export function SolverView() {
  const result = useCreaseStore((s) => s.result)
  const loadPreset = useCreaseStore((s) => s.loadPreset)
  const setView = useCreaseStore((s) => s.setView)

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 min-[960px]:p-5">
      <SolverToolbar />
      <MathAnnotationBar />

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
          className="rounded-lg border border-hairline bg-paper-active p-5"
        >
          <div className="flex flex-col gap-4 min-[960px]:flex-row min-[960px]:items-center min-[960px]:justify-between">
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Ready to fold your first bracket
              </h2>
              <ol className="mt-2 flex flex-col gap-1 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-5">
                <li className="tabular">1. Enter a polynomial or expression in x.</li>
                <li className="tabular">2. Set the bracket [a, b] and tolerance ε.</li>
                <li className="tabular">3. Click Solve to step through each bisection fold.</li>
              </ol>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadPreset(PRESETS[0].id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-paper-active transition-colors duration-150 hover:bg-accent/90"
              >
                <Play size={14} aria-hidden="true" />
                <span>Load Ideal Valley</span>
              </button>
              <button
                type="button"
                onClick={() => setView('fieldGuide')}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline-strong bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-frame"
              >
                <Compass size={14} aria-hidden="true" />
                <span>Browse Field Guide</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 min-[960px]:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            <IterationLedger />
          </div>
          <div className="min-w-0">
            <ResultsSummary />
          </div>
        </div>
      )}
    </div>
  )
}
