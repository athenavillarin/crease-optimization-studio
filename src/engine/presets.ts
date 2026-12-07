import type { Preset } from './types'

/** Field Guide lessons. Valid lessons come first, then pitfalls, one per solver outcome. */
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
    input: { expr: '-x^2 + 2*x + 3', a: -2, b: 5, tol: 0.01, objective: 'maximize', kMax: 100 },
    objective: 'See the update rules reverse in Maximize mode.',
    explanation:
      "f'(x) = −2x + 2 falls from positive to negative through x = 1, so a positive slope " +
      'moves a to c and a negative slope moves b to c.',
  },
  {
    id: 'double-valley',
    title: 'Double Valley',
    tag: 'pitfall',
    input: { expr: 'x^4 - 4*x^2', a: -3, b: 2.5, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Recognize a non-unimodal bracket.',
    explanation:
      "f'(x) = 4x³ − 8x changes sign three times on [−3, 2.5]. Bisection converges to " +
      'x ≈ −1.414 and never sees the equally deep valley at x ≈ 1.414.',
  },
  {
    id: 'flat-inflection',
    title: 'Flat Inflection',
    tag: 'pitfall',
    input: { expr: '3*x^4 - 4*x^3', a: -2, b: 2, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Tell a stationary point apart from an extremum.',
    explanation:
      "f'(x) = 12x²(x − 1). The first midpoint is c = 0, where f'(0) = 0 but f' is negative on " +
      'both sides, so x = 0 is an inflection. The true minimum is at x = 1.',
  },
  {
    id: 'boundary-optimum',
    title: 'Boundary Optimum',
    tag: 'pitfall',
    input: { expr: 'exp(x)', a: 0, b: 2, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Spot a monotonic function whose optimum sits on the boundary.',
    explanation:
      "f'(x) = eˣ > 0 everywhere, so f'(a) and f'(b) share a sign and there is nothing to " +
      'bisect. The minimum on [0, 2] is the endpoint x = 0.',
  },
  {
    id: 'wrong-direction',
    title: 'Wrong Direction',
    tag: 'pitfall',
    input: { expr: '-x^2 + 2*x + 3', a: -2, b: 5, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Match the objective to the shape of the slope change.',
    explanation:
      "f'(a) > 0 and f'(b) < 0 bracket a maximum, not a minimum. Switch to Maximize to find " +
      'the peak at x = 1.',
  },
  {
    id: 'off-the-map',
    title: 'Off the Map',
    tag: 'pitfall',
    input: { expr: 'ln(x)', a: -1, b: 2, tol: 0.01, objective: 'minimize', kMax: 100 },
    objective: 'Keep the bracket inside the domain of f.',
    explanation: 'ln(x) is undefined for x ≤ 0, so f cannot be evaluated across [−1, 2].',
  },
]
