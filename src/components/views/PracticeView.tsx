import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Square,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { GraphPaperCanvas } from '@/components/graph/GraphPaperCanvas'
import { PRESETS } from '@/engine/presets'
import type { IterationRecord, SolverInput } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { digitsForTolerance, formatNumber, formatSlope, practiceHint } from '@/utils/formatters'

const PROBLEMS = PRESETS.filter((preset) => preset.tag === 'valid')

function matchesProblem(problemInput: SolverInput, input: SolverInput): boolean {
  return (
    problemInput.expr === input.expr &&
    problemInput.a === input.a &&
    problemInput.b === input.b &&
    problemInput.tol === input.tol &&
    problemInput.objective === input.objective &&
    problemInput.kMax === input.kMax
  )
}

function isPracticeProblem(input: SolverInput): boolean {
  return PROBLEMS.some(({ input: p }) => matchesProblem(p, input))
}

/** Hint for a wrong guess; a corner that ends the run needs a stop hint, not a slope comparison. */
function hintFor(next: IterationRecord, objective: SolverInput['objective']): string {
  if (next.update === 'converged' && (next.dfc === null || !Number.isFinite(next.dfc))) {
    const target = objective === 'minimize' ? 'minimum' : 'maximum'
    return `f′(c) is undefined because c is a corner, and the slopes on each side point to it, so c is the ${target}. Stop here instead of discarding a half.`
  }
  return practiceHint(next.dfc, objective)
}

const CHOICES: { update: IterationRecord['update']; label: string; icon: LucideIcon }[] = [
  { update: 'a<-c', label: 'Discard left [a, c]', icon: ArrowLeft },
  { update: 'b<-c', label: 'Discard right [c, b]', icon: ArrowRight },
  { update: 'converged', label: 'Neither: stop at c', icon: Square },
]

/** Predict the Fold workbook: graph, objective badge, slope callout, discard choices and hints. */
export function PracticeView() {
  const result = useCreaseStore((s) => s.result)
  const solvedInput = useCreaseStore((s) => s.solvedInput)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  const isStale = useCreaseStore(selectIsStale)
  const practice = useCreaseStore((s) => s.practice)
  const loadPreset = useCreaseStore((s) => s.loadPreset)
  const setView = useCreaseStore((s) => s.setView)
  const setActiveIteration = useCreaseStore((s) => s.setActiveIteration)
  const setPlaying = useCreaseStore((s) => s.setPlaying)
  const recordPrediction = useCreaseStore((s) => s.recordPrediction)
  const resetPractice = useCreaseStore((s) => s.resetPractice)
  // The row whose fold was last guessed wrong; the hint clears once the fold changes.
  const [missed, setMissed] = useState<IterationRecord | null>(null)

  // Each visit starts the problem from the first fold, so the score starts over with it.
  useEffect(() => {
    setPlaying(false)
    setActiveIteration(0)
    resetPractice()
  }, [setPlaying, setActiveIteration, resetPractice])

  const run =
    result?.ok && solvedInput && !isStale && isPracticeProblem(solvedInput) ? result : null
  const row = run?.history[activeIteration]
  const next = run?.history[activeIteration + 1]
  const digits = solvedInput ? digitsForTolerance(solvedInput.tol) : 6

  const guess = (update: IterationRecord['update']) => {
    if (!next || missed === next) return
    const correct = update === next.update
    recordPrediction(correct)
    if (correct) setActiveIteration(activeIteration + 1)
    else setMissed(next)
  }

  const reset = () => {
    resetPractice()
    setActiveIteration(0)
    setMissed(null)
  }

  return (
    <section
      aria-label="Predict the Fold"
      className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-3 px-3 py-3 text-sm sm:px-5 sm:py-4 lg:px-6 lg:py-5"
    >
      {/* Editorial Header + Score Card */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Predict the Fold
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Inspect the midpoint tangent slope f′(c) and decide which half of the interval to
            eliminate at each step.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3 self-start rounded-lg border border-hairline bg-paper-active px-4 py-2 sm:self-auto">
          <span className="text-xs font-medium text-ink-muted">Score</span>
          <span className="tabular text-xl font-semibold text-ink sm:text-2xl">
            {practice.correct} / {practice.total}
          </span>
        </div>
      </header>

      {/* Unified Horizontal Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-paper-active px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Practice problem"
            className="inline-flex rounded-md border border-hairline bg-frame p-0.5"
          >
            {PROBLEMS.map((problem) => {
              const isActive = Boolean(
                run && solvedInput && matchesProblem(problem.input, solvedInput),
              )
              return (
                <button
                  key={problem.id}
                  type="button"
                  aria-pressed={isActive}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-paper-active text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                  onClick={() => {
                    loadPreset(problem.id)
                    setView('practice')
                    setMissed(null)
                  }}
                >
                  {problem.title}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-paper px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-hairline-strong hover:bg-frame"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {run && solvedInput && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-accent-2/30 bg-paper px-2.5 py-1 text-xs font-medium text-accent-2">
            {solvedInput.objective === 'minimize' ? (
              <TrendingDown size={13} aria-hidden="true" />
            ) : (
              <TrendingUp size={13} aria-hidden="true" />
            )}
            <span>{solvedInput.objective === 'minimize' ? 'Minimize' : 'Maximize'}</span>
          </span>
        )}
      </div>

      {!run && (
        <div className="rounded-lg border border-hairline bg-paper-active px-4 py-6 text-center text-sm text-ink-muted">
          Pick a problem above to start.
        </div>
      )}

      {run && row && solvedInput && (
        <>
          {/* Borderless graph wrapper matching SolverView */}
          <div className="min-w-0">
            <GraphPaperCanvas />
          </div>

          {/* Bottom Decision Deck */}
          <div className="rounded-lg border border-hairline border-l-4 border-l-accent bg-paper-active p-4">
            {next ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                  <h3 className="font-serif text-base font-semibold text-ink">
                    Which half should we discard?
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="tabular rounded-md border border-hairline bg-paper px-2.5 py-1 text-ink">
                      <span className="text-ink-muted">Bracket </span>[{formatNumber(row.a, digits)}
                      , {formatNumber(row.b, digits)}]
                    </span>
                    <span className="tabular rounded-md border border-hairline bg-paper px-2.5 py-1 text-ink">
                      <span className="text-ink-muted">Midpoint </span>c ={' '}
                      {formatNumber(next.c, digits)}
                    </span>
                    <span className="tabular rounded-md border border-accent/30 bg-danger-surface/60 px-2.5 py-1 font-medium text-ink">
                      <span className="text-ink-muted">Slope </span>f′(c) ={' '}
                      {formatSlope(next.k, next.dfc, digits)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {CHOICES.map((choice) => {
                    const Icon = choice.icon
                    return (
                      <button
                        key={choice.update}
                        type="button"
                        disabled={missed === next}
                        onClick={() => guess(choice.update)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-frame disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Icon size={15} aria-hidden="true" className="shrink-0 text-accent" />
                        <span className="tabular">{choice.label}</span>
                      </button>
                    )
                  })}
                </div>

                {missed === next && (
                  <div
                    role="status"
                    className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/35 bg-warning-surface px-3.5 py-2.5 text-xs text-warning"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <AlertCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                      <p className="tabular leading-relaxed text-ink">
                        Not quite. {hintFor(next, solvedInput.objective)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveIteration(activeIteration + 1)}
                      className="shrink-0 rounded-md border border-warning/40 bg-paper-active px-3 py-1.5 text-xs font-medium text-warning transition-colors duration-150 hover:border-warning hover:bg-paper"
                    >
                      Skip this fold
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div
                role="status"
                className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-ink"
              >
                <CheckCircle2 size={17} aria-hidden="true" className="shrink-0 text-valid" />
                <p>Problem complete. Pick another problem, or press Reset to start over.</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
