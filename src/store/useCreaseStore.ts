import { create } from 'zustand'
import { MOCK_RESULT } from '@/engine/mockResult'
import { PRESETS } from '@/engine/presets'
import type { SolverInput, SolverResult, View } from '@/engine/types'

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
  result: SolverResult | null
  activeIteration: number
  isPlaying: boolean
  viewportMode: ViewportMode
  layers: Layers
  practice: PracticeProgress

  setView: (view: View) => void
  setInput: (patch: Partial<SolverInput>) => void
  setInputMode: (mode: InputMode) => void
  /** Stores a new result and rewinds playback to Iteration 0. */
  setResult: (result: SolverResult | null) => void
  setActiveIteration: (k: number) => void
  setPlaying: (playing: boolean) => void
  setViewportMode: (mode: ViewportMode) => void
  toggleLayer: (key: keyof Layers) => void
  recordPrediction: (correct: boolean) => void
  resetPractice: () => void
}

export const useCreaseStore = create<CreaseState>()((set) => ({
  view: 'solver',
  input: { ...PRESETS[0].input },
  inputMode: 'expression',
  result: import.meta.env.DEV ? MOCK_RESULT : null,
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
  setInput: (patch) => set((s) => ({ input: { ...s.input, ...patch } })),
  setInputMode: (inputMode) => set({ inputMode }),
  setResult: (result) => set({ result, activeIteration: 0, isPlaying: false }),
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
