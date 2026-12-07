import { GraphControls } from '@/components/graph/GraphControls'
import { GraphPaperCanvas } from '@/components/graph/GraphPaperCanvas'
import { PaperHingeFlap } from '@/components/graph/PaperHingeFlap'
import { TimelineDock } from '@/components/graph/TimelineDock'
import { MathAnnotationBar } from '@/components/layout/MathAnnotationBar'
import { SolverToolbar } from '@/components/layout/SolverToolbar'
import { IterationLedger } from '@/components/panels/IterationLedger'
import { MarginNotes } from '@/components/panels/MarginNotes'
import { ResultsSummary } from '@/components/panels/ResultsSummary'

/** Default workspace: inputs, graph with Margin Notes, timeline, ledger and results. */
export function SolverView() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <SolverToolbar />
      <MathAnnotationBar />
      <div className="grid grid-cols-[1fr_18rem] gap-4">
        <div className="relative">
          <GraphPaperCanvas />
          <PaperHingeFlap />
          <GraphControls />
        </div>
        <MarginNotes />
      </div>
      <TimelineDock />
      <div className="grid grid-cols-[1fr_20rem] gap-4">
        <IterationLedger />
        <ResultsSummary />
      </div>
    </div>
  )
}
