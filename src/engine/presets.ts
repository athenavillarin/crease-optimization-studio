import type { Preset } from './types'

/** Field Guide lessons. Inputs are placeholders until the lessons are finalized. */
export const PRESETS: Preset[] = [
  {
    id: 'ideal-valley',
    title: 'Ideal Valley',
    tag: 'valid',
    input: { expr: 'x^2 - 4*x', a: 0, b: 5, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Watch a convex valley converge cleanly to its minimizer.',
    explanation: "f'(x) = 2x − 4 changes sign once on [0, 5], at x = 2.",
  },
  {
    id: 'the-peak',
    title: 'The Peak',
    tag: 'valid',
    input: { expr: '-x^2 + 2*x + 3', a: -2, b: 4, tol: 0.01, objective: 'maximize', kMax: 100 },
    objective: 'See the update rules reverse in Maximize mode.',
    explanation: "f'(x) = −2x + 2 falls from positive to negative through x = 1.",
  },
  {
    id: 'double-valley',
    title: 'Double Valley',
    tag: 'pitfall',
    input: { expr: 'x^4 - 4*x^2', a: -3, b: 2.5, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Recognize a non-unimodal bracket.',
    explanation: 'Two valleys lie inside the bracket, so bisection finds only one of them.',
  },
  {
    id: 'flat-inflection',
    title: 'Flat Inflection',
    tag: 'pitfall',
    input: { expr: 'x^3', a: -1, b: 1, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Tell a stationary point apart from an extremum.',
    explanation: "f'(0) = 0, but f' does not change sign, so x = 0 is not a minimum.",
  },
  {
    id: 'boundary-optimum',
    title: 'Boundary Optimum',
    tag: 'pitfall',
    input: { expr: 'exp(x)', a: 0, b: 2, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Spot a monotonic function whose optimum sits on the boundary.',
    explanation: "f'(x) = eˣ > 0 everywhere, so there is no interior sign change to bracket.",
  },
]
