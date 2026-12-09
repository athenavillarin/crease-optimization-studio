import { AlertCircle, HelpCircle, Play, Settings2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Objective } from '@/engine/types'
import { selectIsStale, useCreaseStore, type InputMode } from '@/store/useCreaseStore'

const INPUT_MODES: { value: InputMode; label: string }[] = [
  { value: 'polynomial', label: 'Polynomial' },
  { value: 'expression', label: 'Expression' },
]

const OBJECTIVES: { value: Objective; label: string }[] = [
  { value: 'minimize', label: 'Minimize' },
  { value: 'maximize', label: 'Maximize' },
]

const BASE_DEGREES = [1, 2, 3, 4, 5, 6]

/** Id of the toolbar form; submit it (not `solve`) so unparsed fields are reset first. */
export const SOLVER_FORM_ID = 'solver-form'

type DraftParse = { kind: 'number'; value: number } | { kind: 'intermediate' } | { kind: 'invalid' }

function parseNumericDraft(raw: string): DraftParse {
  const trimmed = raw.trim()
  if (
    trimmed === '' ||
    trimmed === '-' ||
    trimmed === '+' ||
    trimmed === '.' ||
    trimmed === '-.' ||
    trimmed === '+.' ||
    /^[+-]?(\d+\.?\d*|\.\d+)[eE][+-]?$/.test(trimmed)
  ) {
    return { kind: 'intermediate' }
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) return { kind: 'invalid' }
  const value = Number(trimmed)
  return Number.isFinite(value) ? { kind: 'number', value } : { kind: 'invalid' }
}

function formatDraftNumber(value: number): string {
  return Number.isFinite(value) ? String(value) : ''
}

function syncDraftIfExternal(currentDraft: string, storeValue: number): string {
  const parsed = parseNumericDraft(currentDraft)
  if (parsed.kind === 'number' && Object.is(parsed.value, storeValue)) {
    return currentDraft
  }
  return formatDraftNumber(storeValue)
}

function TermVariable({ power }: { power: number }) {
  if (power === 0) return null
  if (power === 1) {
    return <span className="font-serif italic text-sm text-ink-muted">x</span>
  }
  return (
    <span className="font-serif italic text-sm text-ink-muted">
      x<sup className="tabular not-italic text-[10px]">{power}</sup>
    </span>
  )
}

/** Dual-mode function builder, objective toggle, bracket/tolerance inputs and Solve action. */
export function SolverToolbar() {
  const input = useCreaseStore((s) => s.input)
  const inputMode = useCreaseStore((s) => s.inputMode)
  const coefficients = useCreaseStore((s) => s.coefficients)
  const parseError = useCreaseStore((s) => s.parseError)
  const result = useCreaseStore((s) => s.result)
  const isStale = useCreaseStore(selectIsStale)
  const setInput = useCreaseStore((s) => s.setInput)
  const setInputMode = useCreaseStore((s) => s.setInputMode)
  const setCoefficients = useCreaseStore((s) => s.setCoefficients)
  const solve = useCreaseStore((s) => s.solve)

  const exprId = useId()
  const parseErrorId = useId()
  const helpPopoverId = useId()
  const degreeId = useId()
  const aId = useId()
  const bId = useId()
  const tolId = useId()
  const kMaxId = useId()
  const kMaxPopoverId = useId()

  const [aDraft, setADraft] = useState(() => formatDraftNumber(input.a))
  const [bDraft, setBDraft] = useState(() => formatDraftNumber(input.b))
  const [tolDraft, setTolDraft] = useState(() => formatDraftNumber(input.tol))
  const [kMaxDraft, setKMaxDraft] = useState(() => formatDraftNumber(input.kMax))
  const [coeffDrafts, setCoeffDrafts] = useState<string[]>(() =>
    coefficients.map(formatDraftNumber),
  )
  const [kMaxOpen, setKMaxOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const kMaxRef = useRef<HTMLDivElement>(null)
  const helpRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setADraft((prev) => syncDraftIfExternal(prev, input.a))
  }, [input.a])

  useEffect(() => {
    setBDraft((prev) => syncDraftIfExternal(prev, input.b))
  }, [input.b])

  useEffect(() => {
    setTolDraft((prev) => syncDraftIfExternal(prev, input.tol))
  }, [input.tol])

  useEffect(() => {
    setKMaxDraft((prev) => syncDraftIfExternal(prev, input.kMax))
  }, [input.kMax])

  useEffect(() => {
    setCoeffDrafts((prev) =>
      coefficients.map((value, i) =>
        i < prev.length ? syncDraftIfExternal(prev[i], value) : formatDraftNumber(value),
      ),
    )
  }, [coefficients])

  useEffect(() => {
    if (!kMaxOpen) setKMaxDraft(formatDraftNumber(input.kMax))
  }, [kMaxOpen, input.kMax])

  useEffect(() => {
    if (!kMaxOpen && !helpOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (kMaxOpen && kMaxRef.current && !kMaxRef.current.contains(target)) {
        setKMaxOpen(false)
      }
      if (helpOpen && helpRef.current && !helpRef.current.contains(target)) {
        setHelpOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setKMaxOpen(false)
        setHelpOpen(false)
      }
    }
    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [kMaxOpen, helpOpen])

  const currentDegree = Math.max(0, coefficients.length - 1)
  const degreeOptions = BASE_DEGREES.includes(currentDegree)
    ? BASE_DEGREES
    : [...BASE_DEGREES, currentDegree].sort((x, y) => x - y)

  const handleDegreeChange = (nextDegree: number) => {
    const nextLength = nextDegree + 1
    if (nextLength === coefficients.length) return
    if (nextLength > coefficients.length) {
      const diff = nextLength - coefficients.length
      setCoefficients([1, ...Array<number>(diff - 1).fill(0), ...coefficients])
      return
    }
    setCoefficients(coefficients.slice(coefficients.length - nextLength))
  }

  const handleCoeffChange = (index: number, raw: string) => {
    setCoeffDrafts((prev) => prev.map((item, i) => (i === index ? raw : item)))
    const parsed = parseNumericDraft(raw)
    if (parsed.kind === 'number') {
      const next = coefficients.map((c, i) => (i === index ? parsed.value : c))
      setCoefficients(next)
    }
  }

  const handleCoeffBlur = (index: number) => {
    const raw = coeffDrafts[index] ?? ''
    if (raw.trim() === '') {
      const next = coefficients.map((c, i) => (i === index ? 0 : c))
      setCoefficients(next)
      setCoeffDrafts((prev) => prev.map((item, i) => (i === index ? '0' : item)))
      return
    }
    const parsed = parseNumericDraft(raw)
    if (parsed.kind !== 'number') {
      setCoeffDrafts((prev) =>
        prev.map((item, i) => (i === index ? formatDraftNumber(coefficients[index] ?? 0) : item)),
      )
    }
  }

  const handleBoundChange = (key: 'a' | 'b' | 'tol', raw: string) => {
    if (key === 'a') setADraft(raw)
    if (key === 'b') setBDraft(raw)
    if (key === 'tol') setTolDraft(raw)
    const parsed = parseNumericDraft(raw)
    if (parsed.kind === 'number') {
      setInput({ [key]: parsed.value })
    }
  }

  const handleBoundBlur = (key: 'a' | 'b' | 'tol') => {
    const draft = key === 'a' ? aDraft : key === 'b' ? bDraft : tolDraft
    const parsed = parseNumericDraft(draft)
    if (parsed.kind !== 'number') {
      const restored = formatDraftNumber(input[key])
      if (key === 'a') setADraft(restored)
      if (key === 'b') setBDraft(restored)
      if (key === 'tol') setTolDraft(restored)
    }
  }

  const handleKMaxChange = (raw: string) => {
    setKMaxDraft(raw)
    const parsed = parseNumericDraft(raw)
    if (parsed.kind === 'number' && parsed.value >= 1) {
      setInput({ kMax: Math.floor(parsed.value) })
    }
  }

  const handleKMaxBlur = () => {
    const parsed = parseNumericDraft(kMaxDraft)
    if (parsed.kind !== 'number' || parsed.value < 1) {
      setKMaxDraft(formatDraftNumber(input.kMax))
      return
    }
    const normalized = Math.floor(parsed.value)
    setKMaxDraft(String(normalized))
    if (normalized !== input.kMax) {
      setInput({ kMax: normalized })
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const committed = (draft: string, value: number) =>
      parseNumericDraft(draft).kind === 'number' ? draft : formatDraftNumber(value)
    setADraft(committed(aDraft, input.a))
    setBDraft(committed(bDraft, input.b))
    setTolDraft(committed(tolDraft, input.tol))
    setCoeffDrafts((prev) => prev.map((draft, i) => committed(draft, coefficients[i] ?? 0)))
    solve()
  }

  const needsSolve = isStale || result === null
  const solveLabel = result === null ? 'Solve' : isStale ? 'Re-solve' : 'Solve'

  return (
    <section aria-label="Solver inputs" className="rounded-t-lg bg-paper-active px-3.5 py-3">
      <form id={SOLVER_FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-3">
        {/* Row 1: Function input mode & expression / polynomial builder */}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
          <div
            role="group"
            aria-label="Function input mode"
            className="grid w-full grid-cols-2 rounded-md border border-hairline bg-frame p-0.5 sm:inline-flex sm:w-auto sm:shrink-0"
          >
            {INPUT_MODES.map((mode) => {
              const active = inputMode === mode.value
              return (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setInputMode(mode.value)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    active ? 'bg-paper-active text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {mode.label}
                </button>
              )
            })}
          </div>

          {inputMode === 'expression' ? (
            <div className="w-full min-w-0 sm:min-w-[14rem] sm:flex-1">
              <div
                className={`flex items-center gap-2 rounded-md border bg-paper px-2.5 py-1.5 transition-colors duration-150 ${
                  parseError
                    ? 'border-danger'
                    : 'border-hairline focus-within:border-hairline-strong'
                }`}
              >
                <label
                  htmlFor={exprId}
                  className="shrink-0 select-none font-serif italic text-sm text-ink-muted"
                >
                  f(x) =
                </label>
                <input
                  id={exprId}
                  type="text"
                  value={input.expr}
                  onChange={(e) => setInput({ expr: e.target.value })}
                  placeholder="x^2 - 4*x"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={Boolean(parseError)}
                  aria-describedby={parseError ? parseErrorId : undefined}
                  className="tabular min-w-0 flex-1 bg-transparent font-mono text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none"
                />
                <div ref={helpRef} className="relative shrink-0">
                  <button
                    type="button"
                    aria-label="Supported expression syntax"
                    aria-expanded={helpOpen}
                    aria-controls={helpPopoverId}
                    onClick={() => setHelpOpen((prev) => !prev)}
                    className="flex h-5 w-5 items-center justify-center rounded text-ink-muted transition-colors duration-150 hover:bg-frame hover:text-ink"
                  >
                    <HelpCircle size={14} aria-hidden="true" />
                  </button>

                  {helpOpen && (
                    <div
                      id={helpPopoverId}
                      className="absolute right-0 top-full z-30 mt-2 w-64 rounded-md border border-hairline bg-paper-active p-3 text-xs text-ink shadow-sm"
                    >
                      <p className="font-medium text-ink">Supported syntax</p>
                      <p className="mt-1 text-ink-muted">
                        Variable <code className="font-mono text-ink">x</code>, constants{' '}
                        <code className="font-mono text-ink">pi</code>,{' '}
                        <code className="font-mono text-ink">e</code>, and operators{' '}
                        <code className="font-mono text-ink">+ - * / ^</code>.
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] text-ink-muted">
                        sin, cos, tan, exp, ln, log, sqrt, abs
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {parseError && (
                <p
                  id={parseErrorId}
                  role="alert"
                  className="tabular mt-1.5 flex items-center gap-1.5 text-xs text-danger"
                >
                  <AlertCircle size={13} aria-hidden="true" className="shrink-0" />
                  <span>{parseError}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="w-full min-w-0 sm:flex-1">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex w-full items-center gap-1.5 sm:w-auto">
                  <label htmlFor={degreeId} className="text-xs text-ink-muted">
                    Degree
                  </label>
                  <select
                    id={degreeId}
                    value={currentDegree}
                    onChange={(e) => handleDegreeChange(Number(e.target.value))}
                    className="tabular flex-1 rounded-md border border-hairline bg-paper px-2 py-1.5 text-xs font-medium text-ink sm:flex-none"
                  >
                    {degreeOptions.map((deg) => (
                      <option key={deg} value={deg}>
                        {deg}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  role="group"
                  aria-label="Polynomial coefficients"
                  className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto"
                >
                  <span className="select-none font-serif italic text-sm text-ink-muted">
                    f(x) =
                  </span>
                  {coefficients.map((_, index) => {
                    const power = coefficients.length - 1 - index
                    const termLabel =
                      power === 0
                        ? 'Constant term'
                        : power === 1
                          ? 'Coefficient for x'
                          : `Coefficient for x^${power}`
                    return (
                      <div
                        key={`${coefficients.length}-${index}`}
                        className="flex min-w-0 flex-1 items-center gap-1 sm:flex-none"
                      >
                        {index > 0 && (
                          <span className="select-none text-xs text-ink-muted" aria-hidden="true">
                            +
                          </span>
                        )}
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={termLabel}
                          aria-invalid={Boolean(parseError)}
                          aria-describedby={parseError ? parseErrorId : undefined}
                          value={coeffDrafts[index] ?? '0'}
                          onChange={(e) => handleCoeffChange(index, e.target.value)}
                          onBlur={() => handleCoeffBlur(index)}
                          className="tabular min-w-[3.25rem] flex-1 rounded-md border border-hairline bg-paper px-2 py-1 text-right font-mono text-sm text-ink focus:border-hairline-strong focus:outline-none sm:w-14 sm:flex-none"
                        />
                        <TermVariable power={power} />
                      </div>
                    )
                  })}
                </div>
              </div>

              {parseError && (
                <p
                  id={parseErrorId}
                  role="alert"
                  className="tabular mt-1.5 flex items-center gap-1.5 text-xs text-danger"
                >
                  <AlertCircle size={13} aria-hidden="true" className="shrink-0" />
                  <span>{parseError}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Row 2: Objective, bracket bounds, tolerance, kMax, and Solve */}
        <div className="flex flex-col gap-2.5 border-t border-hairline pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Optimization objective"
              className="grid w-full grid-cols-2 rounded-md border border-hairline bg-frame p-0.5 sm:inline-flex sm:w-auto"
            >
              {OBJECTIVES.map((item) => {
                const active = input.objective === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInput({ objective: item.value })}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-paper-active text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <div className="flex w-full min-w-0 items-center gap-1.5 rounded-md border border-hairline bg-paper px-2 py-1 focus-within:border-hairline-strong sm:w-auto">
                  <label
                    htmlFor={aId}
                    className="select-none font-serif italic text-xs text-ink-muted"
                  >
                    a
                  </label>
                  <input
                    id={aId}
                    type="text"
                    inputMode="decimal"
                    value={aDraft}
                    onChange={(e) => handleBoundChange('a', e.target.value)}
                    onBlur={() => handleBoundBlur('a')}
                    className="tabular min-w-0 flex-1 bg-transparent font-mono text-sm text-ink focus:outline-none sm:w-16 sm:flex-none"
                  />
                </div>

                <div className="flex w-full min-w-0 items-center gap-1.5 rounded-md border border-hairline bg-paper px-2 py-1 focus-within:border-hairline-strong sm:w-auto">
                  <label
                    htmlFor={bId}
                    className="select-none font-serif italic text-xs text-ink-muted"
                  >
                    b
                  </label>
                  <input
                    id={bId}
                    type="text"
                    inputMode="decimal"
                    value={bDraft}
                    onChange={(e) => handleBoundChange('b', e.target.value)}
                    onBlur={() => handleBoundBlur('b')}
                    className="tabular min-w-0 flex-1 bg-transparent font-mono text-sm text-ink focus:outline-none sm:w-16 sm:flex-none"
                  />
                </div>
              </div>

              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <div className="flex w-full min-w-0 items-center gap-1.5 rounded-md border border-hairline bg-paper px-2 py-1 focus-within:border-hairline-strong sm:w-auto">
                  <label
                    htmlFor={tolId}
                    className="select-none font-serif italic text-xs text-ink-muted"
                  >
                    ε
                  </label>
                  <input
                    id={tolId}
                    type="text"
                    inputMode="decimal"
                    value={tolDraft}
                    onChange={(e) => handleBoundChange('tol', e.target.value)}
                    onBlur={() => handleBoundBlur('tol')}
                    className="tabular min-w-0 flex-1 bg-transparent font-mono text-sm text-ink focus:outline-none sm:w-20 sm:flex-none"
                  />
                </div>

                <div ref={kMaxRef} className="relative w-full sm:w-auto">
                  <button
                    type="button"
                    aria-expanded={kMaxOpen}
                    aria-haspopup="dialog"
                    aria-controls={kMaxPopoverId}
                    onClick={() => setKMaxOpen((prev) => !prev)}
                    title="Maximum iterations safeguard"
                    className="tabular inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-hairline bg-paper px-2 py-1.5 text-xs text-ink-muted transition-colors duration-150 hover:border-hairline-strong hover:text-ink sm:w-auto sm:justify-start"
                  >
                    <Settings2 size={13} aria-hidden="true" />
                    <span>
                      k<sub className="text-[10px]">max</sub> {input.kMax}
                    </span>
                  </button>

                  {kMaxOpen && (
                    <div
                      id={kMaxPopoverId}
                      role="dialog"
                      aria-label="Iteration limit"
                      className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-md border border-hairline bg-paper-active p-2.5 shadow-sm sm:left-0 sm:right-auto"
                    >
                      <label htmlFor={kMaxId} className="block text-xs font-medium text-ink">
                        Max iterations (k<sub className="text-[10px]">max</sub>)
                      </label>
                      <input
                        id={kMaxId}
                        type="text"
                        inputMode="numeric"
                        value={kMaxDraft}
                        onChange={(e) => handleKMaxChange(e.target.value)}
                        onBlur={handleKMaxBlur}
                        className="tabular mt-1.5 w-full rounded-md border border-hairline bg-paper px-2 py-1 font-mono text-sm text-ink focus:border-hairline-strong focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className={`inline-flex w-full items-center justify-center gap-2 rounded-md border px-4 py-1.5 text-sm font-medium text-paper-active transition-colors duration-150 sm:w-auto ${
              needsSolve
                ? 'border-accent bg-accent hover:bg-accent/90'
                : 'border-ink bg-ink hover:bg-ink/90'
            }`}
          >
            {needsSolve ? (
              <span className="h-1.5 w-1.5 rounded-full bg-paper-active" aria-hidden="true" />
            ) : (
              <Play size={13} aria-hidden="true" />
            )}
            <span>{solveLabel}</span>
          </button>
        </div>
      </form>
    </section>
  )
}
