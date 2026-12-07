import { create } from 'zustand'
import { solve as runBisection } from '@/engine/bisection'
import { ExpressionError, parseExpression, polynomialToExpr } from '@/engine/parser'
import { PRESETS } from '@/engine/presets'
import type { ParsedFunction, SolverInput, SolverResult, View } from '@/engine/types'

export type InputMode = 'polynomial' | 'expression'
export type ViewportMode = 'full' | 'loupe'

export interface Layers {
  labels: boolean
  tangent: boolean
  prevCreases: boolean
  shading: boolean
  derivativePlot: boolean
}

export interface PracticeProgress {
  correct: number
  total: number
}

export interface CreaseState {
  view: View
  input: SolverInput
  inputMode: InputMode
  /** Polynomial builder coefficients [a_n, ..., a_1, a_0] in descending powers. */
  coefficients: number[]
  /** f, f′ and their LaTeX for `input.expr`; null while the expression is invalid. */
  parsed: ParsedFunction | null
  /** Why the current expression or coefficients cannot be parsed. */
  parseError: string | null
  result: SolverResult | null
  /** The input `result` was solved from; null for results stored with `setResult`. */
  solvedInput: SolverInput | null
  activeIteration: number
  isPlaying: boolean
  viewportMode: ViewportMode
  layers: Layers
  practice: PracticeProgress

  setView: (view: View) => void
  setInput: (patch: Partial<SolverInput>) => void
  /** Switching to polynomial mode rebuilds `input.expr` from `coefficients`. */
  setInputMode: (mode: InputMode) => void
  /** Stores coefficients and, when they are all finite, the polynomial they describe. */
  setCoefficients: (coefficients: number[]) => void
  /** Runs the solver on the current input and rewinds playback to Iteration 0. */
  solve: () => void
  /** Loads a Field Guide lesson into the Solver view and solves it. */
  loadPreset: (id: string) => void
  /** Stores a new result and rewinds playback to Iteration 0. */
  setResult: (result: SolverResult | null) => void
  setActiveIteration: (k: number) => void
  setPlaying: (playing: boolean) => void
  setViewportMode: (mode: ViewportMode) => void
  toggleLayer: (key: keyof Layers) => void
  recordPrediction: (correct: boolean) => void
  resetPractice: () => void
}

/** Parses `expr` for live display. Never throws, since it runs on every keystroke. */
function parseState(expr: string): Pick<CreaseState, 'parsed' | 'parseError'> {
  try {
    return { parsed: parseExpression(expr), parseError: null }
  } catch (err) {
    const message = err instanceof ExpressionError ? err.message : "Can't read this expression."
    return { parsed: null, parseError: message }
  }
}

/** Input and parse state for a set of polynomial coefficients. */
function coefficientState(
  coefficients: number[],
  input: SolverInput,
): Pick<CreaseState, 'input' | 'parsed' | 'parseError'> {
  try {
    const expr = polynomialToExpr(coefficients)
    return { input: { ...input, expr }, ...parseState(expr) }
  } catch (err) {
    const message = err instanceof ExpressionError ? err.message : 'Invalid coefficients.'
    return { input, parsed: null, parseError: message }
  }
}

/** True when the input has changed since the last `solve()`. */
export function selectIsStale(s: CreaseState): boolean {
  const solved = s.solvedInput
  if (!solved) return false
  const keys = Object.keys(solved) as (keyof SolverInput)[]
  return keys.some((key) => !Object.is(solved[key], s.input[key]))
}

const initialInput: SolverInput = { ...PRESETS[0].input }

export const useCreaseStore = create<CreaseState>()((set, get) => ({
  view: 'solver',
  input: initialInput,
  inputMode: 'expression',
  coefficients: [1, -4, 0],
  ...parseState(initialInput.expr),
  result: import.meta.env.DEV ? runBisection(initialInput) : null,
  solvedInput: import.meta.env.DEV ? { ...initialInput } : null,
  activeIteration: 0,
  isPlaying: false,
  viewportMode: 'full',
  layers: {
    labels: true,
    tangent: true,
    prevCreases: true,
    shading: true,
    derivativePlot: false,
  },
  practice: { correct: 0, total: 0 },

  setView: (view) => set({ view }),
  setInput: (patch) =>
    set((s) => ({
      input: { ...s.input, ...patch },
      ...(patch.expr !== undefined ? parseState(patch.expr) : {}),
    })),
  setInputMode: (inputMode) =>
    set((s) =>
      inputMode === 'polynomial'
        ? { inputMode, ...coefficientState(s.coefficients, s.input) }
        : { inputMode },
    ),
  setCoefficients: (coefficients) =>
    set((s) => ({ coefficients, ...coefficientState(coefficients, s.input) })),
  solve: () => {
    const { input, parseError } = get()
    const result: SolverResult = parseError
      ? { ok: false, error: { code: 'syntax', message: parseError } }
      : runBisection(input)
    set({ result, solvedInput: { ...input }, activeIteration: 0, isPlaying: false })
  },
  loadPreset: (id) => {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) return
    const input = { ...preset.input }
    set({ input, inputMode: 'expression', view: 'solver', ...parseState(input.expr) })
    get().solve()
  },
  setResult: (result) => set({ result, solvedInput: null, activeIteration: 0, isPlaying: false }),
  setActiveIteration: (activeIteration) => set({ activeIteration }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setViewportMode: (viewportMode) => set({ viewportMode }),
  toggleLayer: (key) => set((s) => ({ layers: { ...s.layers, [key]: !s.layers[key] } })),
  recordPrediction: (correct) =>
    set((s) => ({
      practice: {
        correct: s.practice.correct + (correct ? 1 : 0),
        total: s.practice.total + 1,
      },
    })),
  resetPractice: () => set({ practice: { correct: 0, total: 0 } }),
}))
