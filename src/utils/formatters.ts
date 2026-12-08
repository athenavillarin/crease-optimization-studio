import type { IterationRecord, Objective } from '@/engine/types'

const PLACEHOLDER = '—'
const SMALL = 1e-4
const LARGE = 1e6
const STATIONARY = 1e-15

/** Formats a number with adaptive precision, switching to scientific notation when needed. */
export function formatNumber(value: number | null, digits = 6): string {
  if (value === null || !Number.isFinite(value)) return PLACEHOLDER
  if (value === 0) return '0'

  const magnitude = Math.abs(value)
  if (magnitude >= SMALL && magnitude < LARGE) {
    const rounded = Number(value.toFixed(digits))
    // A nonzero value that rounds away at this precision falls through to scientific notation.
    if (rounded !== 0) return trimZeros(value.toFixed(digits))
  }

  const [mantissa, exponent] = value.toExponential(digits).split('e')
  return `${trimZeros(mantissa)}e${exponent}`
}

function trimZeros(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}

/** Plain-English Margin Note for one iteration. */
export function marginNote(record: IterationRecord, objective: Objective): string {
  const { update, dfc } = record

  if (update === 'initial') {
    return `Start with the unfolded bracket [${formatNumber(record.a)}, ${formatNumber(record.b)}]. No midpoint has been tested yet.`
  }

  const minimizing = objective.startsWith('min')
  const target = minimizing ? 'minimum' : 'maximum'
  const c = formatNumber(record.c)

  if (update === 'converged') {
    if (dfc === null) {
      return `At c = ${c}, f′(c) is undefined: the curve has a corner here. The search stops with this corner as the ${target}.`
    }
    const slope = dfc === 0 ? 'f′(c) = 0' : `f′(c) = ${formatNumber(dfc)}, which counts as zero`
    return `At c = ${c}, ${slope}. This is a stationary point, so the search stops. A flat slope alone does not prove it is a ${target}.`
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

/** Conceptual hint shown after an incorrect Practice prediction. */
export function practiceHint(dfc: number, objective: Objective): string {
  const minimizing = objective.startsWith('min')
  const target = minimizing ? 'minimum' : 'maximum'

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
