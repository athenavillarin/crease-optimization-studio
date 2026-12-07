/** Whether the solver seeks a local minimum or a local maximum. */
export type Objective = 'minimize' | 'maximize'

/** Top-level views reachable from the navigation rail. */
export type View = 'solver' | 'practice' | 'fieldGuide' | 'reference'

/** Everything the solver needs to run. */
export interface SolverInput {
  /** Expression in x, e.g. `x^2 - 4*x` or `sin(x) + ln(x)`. */
  expr: string
  /** Left endpoint of the initial bracket. */
  a: number
  /** Right endpoint of the initial bracket. */
  b: number
  /** Stopping tolerance on the full interval width |b − a|. */
  tol: number
  objective: Objective
  /** Maximum iteration safeguard. */
  kMax: number
}

/**
 * One row of the iteration ledger.
 * k = 0 is the initial unfolded bracket, so `c`, `fc` and `dfc` are null there.
 */
export interface IterationRecord {
  k: number
  /** Left bound after this iteration's update. */
  a: number
  /** Right bound after this iteration's update. */
  b: number
  /** Midpoint (a + b) / 2 of the bracket entering this iteration. */
  c: number | null
  fc: number | null
  dfc: number | null
  /**
   * Width |b − a| after this iteration's update. Equals (b0 − a0) / 2^k unless the row is a
   * stationary hit, where the bounds do not move.
   */
  width: number
  /** Error bound |b − a| / 2 on the current midpoint estimate. */
  error: number | null
  /**
   * The bound that moved in this iteration. `converged` marks only a row where an exact
   * stationary point ended the run; tolerance stops keep their real update.
   */
  update: 'initial' | 'a<-c' | 'b<-c' | 'converged'
}

/** Classification of an exact stationary hit |f'(c)| ≤ 1e-15. */
export type StationaryClass = 'localMin' | 'localMax' | 'inflection'

/** Non-blocking advisory attached to a successful run. */
export interface SolverWarning {
  code: 'nonUnimodal' | 'boundaryStationary' | 'tinyTolerance'
  message: string
}

/** Blocking problem that prevents the solver from running. */
export interface SolverError {
  code: 'invalidOrder' | 'nonPositiveTol' | 'syntax' | 'domain' | 'noSignChange' | 'wrongObjective'
  message: string
}

/** Why the iteration loop ended. */
export type StopReason = 'tolerance' | 'stationary' | 'maxIter' | 'alreadyConverged'

/** Outcome of `solve`: a full history on success, or a single error. */
export type SolverResult =
  | {
      ok: true
      history: IterationRecord[]
      xStar: number
      fxStar: number
      /** Number of bisections performed (last k in history). */
      iterations: number
      /** N = ceil(log2((b0 − a0) / ε)). */
      theoreticalBound: number
      finalWidth: number
      stopReason: StopReason
      stationaryClass?: StationaryClass
      warnings: SolverWarning[]
    }
  | { ok: false; error: SolverError }

/** Compiled function, its symbolic derivative, and their LaTeX renderings. */
export interface ParsedFunction {
  f: (x: number) => number
  df: (x: number) => number
  fTex: string
  dfTex: string
}

/** A Field Guide lesson card. */
export interface Preset {
  id: string
  title: string
  tag: 'valid' | 'pitfall'
  input: SolverInput
  /** Short learning objective shown on the card. */
  objective: string
  /** Mathematical explanation of what the lesson demonstrates. */
  explanation: string
}
