import type { IterationRecord, Objective } from '@/engine/types'

/** Formats a number with adaptive precision, switching to scientific notation when needed. */
export function formatNumber(_value: number | null, _digits?: number): string {
  throw new Error('TODO')
}

/** Plain-English Margin Note for one iteration. */
export function marginNote(_record: IterationRecord, _objective: Objective): string {
  throw new Error('TODO')
}

/** Conceptual hint shown after an incorrect Practice prediction. */
export function practiceHint(_dfc: number, _objective: Objective): string {
  throw new Error('TODO')
}
