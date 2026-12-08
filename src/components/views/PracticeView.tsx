import { useEffect, useState } from 'react'
import { GraphPaperCanvas } from '@/components/graph/GraphPaperCanvas'
import { PRESETS } from '@/engine/presets'
import type { IterationRecord, SolverInput } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { digitsForTolerance, formatNumber, formatSlope, practiceHint } from '@/utils/formatters'

const PROBLEMS = PRESETS.filter((preset) => preset.tag === 'valid')

function isPracticeProblem(input: SolverInput): boolean {
  return PROBLEMS.some(
    ({ input: p }) =>
      p.expr === input.expr &&
      p.a === input.a &&
      p.b === input.b &&
      p.tol === input.tol &&
      p.objective === input.objective &&
      p.kMax === input.kMax,
  )
}

/** Hint for a wrong guess; a corner that ends the run needs a stop hint, not a slope comparison. */
function hintFor(next: IterationRecord, objective: SolverInput['objective']): string {
  if (next.update === 'converged' && (next.dfc === null || !Number.isFinite(next.dfc))) {
    const target = objective === 'minimize' ? 'minimum' : 'maximum'
    return `f′(c) is undefined because c is a corner, and the slopes on each side point to it, so c is the ${target}. Stop here instead of discarding a half.`
  }
  return practiceHint(next.dfc, objective)
}

const CHOICES: { update: IterationRecord['update']; label: string }[] = [
  { update: 'a<-c', label: 'Discard left [a, c]' },
  { update: 'b<-c', label: 'Discard right [c, b]' },
  { update: 'converged', label: 'Neither: stop at c' },
]

const BUTTON =
  'border border-ink px-3 py-1 font-medium hover:bg-paper-active disabled:cursor-not-allowed disabled:opacity-50'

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
    <section aria-label="Predict the Fold" className="flex flex-col gap-3 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">Predict the Fold</h2>
        <p>
          Score{' '}
          <span className="tabular font-semibold">
            {practice.correct} / {practice.total}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PROBLEMS.map((problem) => (
          <button
            key={problem.id}
            type="button"
            className={BUTTON}
            onClick={() => {
              loadPreset(problem.id)
              setView('practice')
              setMissed(null)
            }}
          >
            {problem.title}
          </button>
        ))}
        <button type="button" className={BUTTON} onClick={reset}>
          Reset
        </button>
      </div>

      {!run && <p className="text-ink-muted">Pick a problem above to start.</p>}

      {run && row && solvedInput && (
        <>
          <p className="self-start border border-accent-2 px-2 py-0.5 font-semibold">
            {solvedInput.objective === 'minimize' ? 'Minimize' : 'Maximize'}
          </p>

          <GraphPaperCanvas />

          {next ? (
            <>
              <p className="tabular border-l-2 border-accent pl-2">
                Bracket [{formatNumber(row.a, digits)}, {formatNumber(row.b, digits)}], midpoint c ={' '}
                {formatNumber(next.c, digits)}, f′(c) = {formatSlope(next.k, next.dfc, digits)}
              </p>
              <div className="flex flex-wrap gap-2">
                {CHOICES.map((choice) => (
                  <button
                    key={choice.update}
                    type="button"
                    className={BUTTON}
                    disabled={missed === next}
                    onClick={() => guess(choice.update)}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
              {missed === next && (
                <div role="status" className="border-2 border-accent bg-paper-active p-3">
                  <p className="tabular">Not quite. {hintFor(next, solvedInput.objective)}</p>
                  <button
                    type="button"
                    className={`${BUTTON} mt-2`}
                    onClick={() => setActiveIteration(activeIteration + 1)}
                  >
                    Skip this fold
                  </button>
                </div>
              )}
            </>
          ) : (
            <p role="status" className="font-semibold">
              Problem complete. Pick another problem, or press Reset to start over.
            </p>
          )}
        </>
      )}
    </section>
  )
}
