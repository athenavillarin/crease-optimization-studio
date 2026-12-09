import { create } from 'zustand'
import { solve as runBisection } from '@/engine/bisection'
import {
  ExpressionError,
  parseExpression,
  polynomialCoefficientsOf,
  polynomialToExpr,
} from '@/engine/parser'
import { PRESETS } from '@/engine/presets'
import type { ParsedFunction, SolverInput, SolverResult, View } from '@/engine/types'
import type { Viewport } from '@/utils/viewport'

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
  /** Manual pan/zoom view; null means fit automatically. */
  customViewport: Viewport | null
  layers: Layers
  practice: PracticeProgress
  /** Whether the Lab Sheet is open. A new result always closes it. */
  labSheetOpen: boolean

  setView: (view: View) => void
  setInput: (patch: Partial<SolverInput>) => void
  /**
   * Switching to polynomial mode reads coefficients from `input.expr` when it is a polynomial,
   * and otherwise rebuilds `input.expr` from the stored `coefficients`.
   */
  setInputMode: (mode: InputMode) => void
  /** Stores coefficients. In polynomial mode, also sets `input.expr` to their polynomial. */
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
  setCustomViewport: (viewport: Viewport | null) => void
  toggleLayer: (key: keyof Layers) => void
  recordPrediction: (correct: boolean) => void
  resetPractice: () => void
  /** Opens the Lab Sheet only when the current result is a successful run. */
  setLabSheetOpen: (open: boolean) => void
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

/** Why `coefficients` cannot form a polynomial, or null when they can. */
function coefficientError(coefficients: number[]): string | null {
  try {
    polynomialToExpr(coefficients)
    return null
  } catch (err) {
    return err instanceof ExpressionError ? err.message : 'Invalid coefficients.'
  }
}

/**
 * Input and parse state for polynomial mode. Invalid coefficients clear `input.expr`, so the
 * expression always describes what the builder shows.
 */
function coefficientState(
  coefficients: number[],
  input: SolverInput,
): Pick<CreaseState, 'input' | 'parsed' | 'parseError'> {
  const error = coefficientError(coefficients)
  if (error) return { input: { ...input, expr: '' }, parsed: null, parseError: error }
  const expr = polynomialToExpr(coefficients)
  return { input: { ...input, expr }, ...parseState(expr) }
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
  coefficients: polynomialCoefficientsOf(initialInput.expr) ?? [1, 0],
  ...parseState(initialInput.expr),
  result: import.meta.env.DEV ? runBisection(initialInput) : null,
  solvedInput: import.meta.env.DEV ? { ...initialInput } : null,
  activeIteration: 0,
  isPlaying: false,
  viewportMode: 'full',
  customViewport: null,
  layers: {
    labels: true,
    tangent: true,
    prevCreases: true,
    shading: true,
    derivativePlot: false,
  },
  practice: { correct: 0, total: 0 },
  labSheetOpen: false,

  setView: (view) => set({ view, customViewport: null }),
  setInput: (patch) =>
    set((s) => {
      const input = { ...s.input, ...patch }
      const reframe = (['expr', 'a', 'b'] as const).some((k) => !Object.is(input[k], s.input[k]))
      return {
        input,
        ...(patch.expr !== undefined ? parseState(patch.expr) : {}),
        ...(reframe ? { customViewport: null } : {}),
      }
    }),
  setInputMode: (inputMode) =>
    set((s) => {
      if (inputMode === 'expression') return { inputMode, ...parseState(s.input.expr) }
      const coefficients = polynomialCoefficientsOf(s.input.expr)
      if (coefficients) return { inputMode, coefficients }
      const next = coefficientState(s.coefficients, s.input)
      const reframe = next.input.expr !== s.input.expr
      return { inputMode, ...next, ...(reframe ? { customViewport: null } : {}) }
    }),
  setCoefficients: (coefficients) =>
    set((s) => {
      if (s.inputMode !== 'polynomial') return { coefficients }
      const next = coefficientState(coefficients, s.input)
      const reframe = next.input.expr !== s.input.expr
      return { coefficients, ...next, ...(reframe ? { customViewport: null } : {}) }
    }),
  solve: () => {
    const { input, inputMode, coefficients } = get()
    const error = inputMode === 'polynomial' ? coefficientError(coefficients) : null
    const result: SolverResult = error
      ? { ok: false, error: { code: 'syntax', message: error } }
      : runBisection(input)
    set({
      result,
      solvedInput: { ...input },
      activeIteration: 0,
      isPlaying: false,
      labSheetOpen: false,
      customViewport: null,
    })
  },
  loadPreset: (id) => {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) return
    const input = { ...preset.input }
    set({ input, inputMode: 'expression', view: 'solver', ...parseState(input.expr) })
    get().solve()
  },
  setResult: (result) =>
    set({
      result,
      solvedInput: null,
      activeIteration: 0,
      isPlaying: false,
      labSheetOpen: false,
      customViewport: null,
    }),
  setActiveIteration: (activeIteration) =>
    set((s) => ({
      activeIteration,
      ...(s.viewportMode === 'loupe' && activeIteration !== s.activeIteration
        ? { customViewport: null }
        : {}),
    })),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setViewportMode: (viewportMode) => set({ viewportMode, customViewport: null }),
  setCustomViewport: (customViewport) => set({ customViewport }),
  toggleLayer: (key) => set((s) => ({ layers: { ...s.layers, [key]: !s.layers[key] } })),
  recordPrediction: (correct) =>
    set((s) => ({
      practice: {
        correct: s.practice.correct + (correct ? 1 : 0),
        total: s.practice.total + 1,
      },
    })),
  resetPractice: () => set({ practice: { correct: 0, total: 0 } }),
  setLabSheetOpen: (open) => set({ labSheetOpen: open && get().result?.ok === true }),
}))
