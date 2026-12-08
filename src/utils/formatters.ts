import type { IterationRecord, Objective, StationaryClass } from '@/engine/types'

const PLACEHOLDER = '—'
const SMALL = 1e-4
const LARGE = 1e6
const STATIONARY = 1e-15
const MAX_DIGITS = 20
/** A double holds about 15 to 17 significant digits; past 15, printed digits can be float noise. */
const MAX_SIGNIFICANT = 15

/**
 * Formats a number with adaptive precision, switching to scientific notation when needed.
 * `digits` is the number of decimal places, and never fewer than `digits` significant figures.
 */
export function formatNumber(value: number | null, digits = 6): string {
  if (value === null || !Number.isFinite(value)) return PLACEHOLDER
  if (value === 0) return '0'

  const places = Number.isFinite(digits) ? Math.min(Math.max(Math.round(digits), 0), MAX_DIGITS) : 6
  const significant = Math.min(Math.max(places, 1), MAX_SIGNIFICANT)
  const magnitude = Math.abs(value)
  if (magnitude >= SMALL && magnitude < LARGE) {
    const leading = Math.floor(Math.log10(magnitude)) + 1
    // Below 1, extra decimals keep the significant figures that follow the leading zeros,
    // but never more digits in total than a double can hold.
    const decimals = Math.min(
      Math.max(places, significant - leading),
      Math.max(MAX_SIGNIFICANT - leading, 0),
    )
    const fixed = value.toFixed(decimals)
    // A value that rounds up to LARGE is shown in the same notation as LARGE itself.
    if (Math.abs(Number(fixed)) < LARGE) return trimZeros(fixed)
  }

  const [mantissa, exponent] = value.toExponential(significant - 1).split('e')
  return `${trimZeros(mantissa)}e${exponent}`
}

/** f′(c) for display: a kink row (k > 0 with no slope) reads `undefined`, not a placeholder. */
export function formatSlope(k: number, dfc: number | null, digits = 6): string {
  return k > 0 && dfc === null ? 'undefined' : formatNumber(dfc, digits)
}

/**
 * Decimal places that keep neighbouring iterations apart: one more than ε has, and never
 * fewer than the default 6, so a run to ε = 1e-12 doesn't show every late bound as `2`.
 */
export function digitsForTolerance(tol: number): number {
  if (!Number.isFinite(tol) || tol <= 0) return 6
  return Math.min(Math.max(6, Math.ceil(-Math.log10(tol)) + 1), MAX_DIGITS)
}

function trimZeros(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}

/**
 * Plain-English Margin Note for one iteration. Pass the run's `stationaryClass` so a converged
 * row names what the solver actually found.
 */
export function marginNote(
  record: IterationRecord,
  objective: Objective,
  stationaryClass?: StationaryClass,
): string {
  const { update, dfc } = record

  if (update === 'initial') {
    return `Start with the unfolded bracket [${formatNumber(record.a)}, ${formatNumber(record.b)}]. No midpoint has been tested yet.`
  }

  const minimizing = objective.startsWith('min')
  const target = minimizing ? 'minimum' : 'maximum'
  const c = formatNumber(record.c)

  if (update === 'converged') {
    const verdict = stationaryVerdict(stationaryClass, target)
    if (dfc === null) {
      return `At c = ${c}, f′(c) is undefined: the curve has a corner here, so the search stops. ${verdict}`
    }
    const slope = dfc === 0 ? 'f′(c) = 0' : `f′(c) = ${formatNumber(dfc)}, which counts as zero`
    return `At c = ${c}, ${slope}. This is a stationary point, so the search stops. ${verdict}`
  }

  const foldsLeft = update === 'a<-c'
  const fold = foldsLeft
    ? 'fold away the left half [a, c] and move a to c'
    : 'fold away the right half [c, b] and move b to c'

  if (dfc === null) {
    return `At the midpoint c = ${c}, f′(c) is undefined (a kink), so the solver used its fallback check. While ${minimizing ? 'minimizing' : 'maximizing'}, we ${fold}.`
  }

  const sign = dfc < 0 ? 'negative' : 'positive'
  const trend = dfc < 0 ? 'falling' : 'rising'
  const side = foldsLeft ? 'right' : 'left'
  return `At the midpoint c = ${c}, f′(c) is ${sign}, so the function is ${trend}. We are ${minimizing ? 'minimizing' : 'maximizing'}, so the ${target} lies to the ${side}: ${fold}.`
}

/** What the slopes on either side of a stopping point say about it. */
function stationaryVerdict(stationaryClass: StationaryClass | undefined, target: string): string {
  if (stationaryClass === 'inflection') {
    return `The slope has the same sign on both sides, so this is an inflection point, not a ${target}.`
  }
  if (stationaryClass) {
    const found = stationaryClass === 'localMin' ? 'minimum' : 'maximum'
    const mismatch = found === target ? '' : ` That is not the ${target} you asked for.`
    return `The slopes on either side make it a local ${found}.${mismatch}`
  }
  return `A flat slope or a corner alone does not prove it is a ${target}.`
}

/** Conceptual hint shown after an incorrect Practice prediction. */
export function practiceHint(dfc: number | null, objective: Objective): string {
  const minimizing = objective.startsWith('min')
  const target = minimizing ? 'minimum' : 'maximum'

  if (dfc === null || !Number.isFinite(dfc)) {
    return `f′(c) is undefined, so the curve has a corner at c. Compare the slopes just left and right of c to decide which half holds the ${target}.`
  }

  if (Math.abs(dfc) <= STATIONARY) {
    return `f′(c) = 0 means the curve is flat at c. This is a stationary point, so neither half needs to be discarded.`
  }

  const rising = dfc > 0
  const targetIsRight = rising !== minimizing
  const slope = rising ? 'A positive slope' : 'A negative slope'
  const trend = rising ? 'rising' : 'falling'
  const side = targetIsRight ? 'right' : 'left'
  const discard = targetIsRight ? 'left' : 'right'
  return `${slope} means the function is still ${trend} at c. To find the ${target}, look to the ${side} and discard the ${discard} half.`
}
