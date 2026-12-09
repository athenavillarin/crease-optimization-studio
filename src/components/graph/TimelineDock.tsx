import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'

const SPEEDS = [
  { label: '0.5×', ms: 1600 },
  { label: '1×', ms: 900 },
  { label: '2×', ms: 450 },
] as const

const STEP_BUTTON =
  'inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-paper-active text-ink hover:bg-frame focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-paper-active'

const PLAY_BUTTON =
  'inline-flex h-8 w-8 items-center justify-center rounded-md bg-ink text-paper hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-ink'

/**
 * Toggles iteration playback using shared rules for both the dock button and Space shortcut.
 * Returns true when playback state changed.
 */
export function togglePlayback(): boolean {
  const state = useCreaseStore.getState()
  const lastIndex = state.result?.ok ? state.result.history.length - 1 : 0

  if (state.isPlaying) {
    state.setPlaying(false)
    return true
  }

  if (lastIndex <= 0 || selectIsStale(state) || state.labSheetOpen) {
    return false
  }

  if (state.activeIteration >= lastIndex) {
    state.setActiveIteration(0)
  }
  state.setPlaying(true)
  return true
}

/** Keeps mouse clicks from trapping focus on dock buttons (and clears focus from text inputs). */
function preventMouseFocus(e: MouseEvent<HTMLButtonElement>) {
  e.preventDefault()
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

/** Playback transport, iteration scrubber and Iteration k / N readout. */
export function TimelineDock() {
  const result = useCreaseStore((s) => s.result)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  const isPlaying = useCreaseStore((s) => s.isPlaying)
  const labSheetOpen = useCreaseStore((s) => s.labSheetOpen)
  const setActiveIteration = useCreaseStore((s) => s.setActiveIteration)
  const setPlaying = useCreaseStore((s) => s.setPlaying)
  const isStale = useCreaseStore(selectIsStale)

  const [speedIndex, setSpeedIndex] = useState(1)
  const speedMs = SPEEDS[speedIndex].ms

  const hasRun = result?.ok === true
  const lastIndex = hasRun ? result.history.length - 1 : 0
  const hasSteps = hasRun && lastIndex > 0
  const current = hasRun ? Math.max(0, Math.min(activeIteration, lastIndex)) : 0

  // Stop playback when leaving the Solver view.
  useEffect(() => () => useCreaseStore.getState().setPlaying(false), [])

  // Pause playback when inputs go stale or the Lab Sheet opens.
  useEffect(() => {
    if ((isStale || labSheetOpen) && isPlaying) setPlaying(false)
  }, [isStale, labSheetOpen, isPlaying, setPlaying])

  useEffect(() => {
    if (!isPlaying) return
    if (!hasSteps) {
      setPlaying(false)
      return
    }

    const id = window.setInterval(() => {
      const state = useCreaseStore.getState()
      const maxIdx = state.result?.ok ? state.result.history.length - 1 : 0
      if (maxIdx <= 0 || state.activeIteration >= maxIdx) {
        state.setPlaying(false)
        return
      }
      const next = state.activeIteration + 1
      state.setActiveIteration(next)
      if (next >= maxIdx) state.setPlaying(false)
    }, speedMs)

    return () => window.clearInterval(id)
  }, [isPlaying, hasSteps, speedMs, setPlaying])

  const jumpTo = (k: number) => {
    setPlaying(false)
    setActiveIteration(Math.max(0, Math.min(k, lastIndex)))
  }

  return (
    <section
      aria-label="Iteration playback"
      className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-hairline bg-paper px-4 py-2.5 sm:justify-start"
    >
      <div className="flex items-center gap-1" role="group" aria-label="Playback controls">
        <button
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => jumpTo(0)}
          disabled={!hasSteps || current <= 0}
          aria-label="First iteration"
          title="First iteration (Home)"
          className={STEP_BUTTON}
        >
          <SkipBack size={15} aria-hidden />
        </button>
        <button
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => jumpTo(current - 1)}
          disabled={!hasSteps || current <= 0}
          aria-label="Previous iteration"
          title="Previous iteration (Left arrow)"
          className={STEP_BUTTON}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <button
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => togglePlayback()}
          disabled={!hasSteps || isStale}
          aria-label={isPlaying ? 'Pause playback' : 'Play iterations'}
          aria-pressed={isPlaying}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          className={PLAY_BUTTON}
        >
          {isPlaying ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
        </button>
        <button
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => jumpTo(current + 1)}
          disabled={!hasSteps || current >= lastIndex}
          aria-label="Next iteration"
          title="Next iteration (Right arrow)"
          className={STEP_BUTTON}
        >
          <ChevronRight size={16} aria-hidden />
        </button>
        <button
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => jumpTo(lastIndex)}
          disabled={!hasSteps || current >= lastIndex}
          aria-label="Last iteration"
          title="Last iteration (End)"
          className={STEP_BUTTON}
        >
          <SkipForward size={15} aria-hidden />
        </button>
      </div>

      <div className="flex w-full basis-full items-center gap-3 sm:w-auto sm:min-w-36 sm:flex-1 sm:basis-auto">
        <input
          type="range"
          min={0}
          max={lastIndex}
          step={1}
          value={current}
          disabled={!hasSteps}
          onChange={(e) => jumpTo(Number(e.target.value))}
          aria-label="Iteration scrubber"
          aria-valuetext={hasRun ? `Iteration ${current} of ${lastIndex}` : 'No solved run'}
          className="h-1.5 w-full cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-40"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-center sm:flex-nowrap sm:justify-start sm:text-left">
        <div className="flex items-center gap-2 text-sm">
          {hasRun ? (
            <span className="tabular font-mono text-ink">
              Iteration {current} / {lastIndex}
            </span>
          ) : (
            <span className="text-ink-muted">No active run</span>
          )}
          {isStale && hasRun && (
            <span role="status" className="text-xs font-medium text-accent">
              Out of date
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Playback speed"
          className="inline-flex overflow-hidden rounded-md border border-hairline bg-paper-active"
        >
          {SPEEDS.map((speed, i) => {
            const selected = i === speedIndex
            return (
              <button
                key={speed.label}
                type="button"
                onMouseDown={preventMouseFocus}
                onClick={() => setSpeedIndex(i)}
                aria-pressed={selected}
                className={`tabular px-2 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-2 ${
                  selected ? 'bg-ink text-paper' : 'text-ink-muted hover:bg-frame hover:text-ink'
                }`}
              >
                {speed.label}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
