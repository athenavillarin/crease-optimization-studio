import katex from 'katex'
import { Download, FileText, Printer, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { parseExpression } from '@/engine/parser'
import type {
  IterationRecord,
  Objective,
  SolverInput,
  SolverResult,
  StationaryClass,
  StopReason,
} from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { downloadCsv } from '@/utils/download'
import { formatNumber, formatSlope } from '@/utils/formatters'

type Success = Extract<SolverResult, { ok: true }>

interface SheetFields {
  name: string
  section: string
  date: string
}

interface RenderedMath {
  f: string
  df: string
}

const COLUMNS = ['k', 'a', 'b', 'c', 'f(c)', 'f′(c)', 'width', 'error', 'update']

const STOP_REASONS: Record<StopReason, string> = {
  tolerance: 'The interval width reached the tolerance ε.',
  stationary: 'The search landed exactly on an optimum or stationary point.',
  maxIter: 'The search stopped before the width reached ε.',
  alreadyConverged: 'The starting interval was already within ε.',
}

const CLASSES: Record<StationaryClass, string> = {
  localMin: 'Local minimum',
  localMax: 'Local maximum',
  inflection: 'Inflection point, not an optimum',
}

const FIELD_LABELS: [keyof SheetFields, string][] = [
  ['name', 'Name'],
  ['section', 'Section'],
  ['date', 'Date'],
]

/**
 * On screen only the dialog shows. In print the app and the dialog are hidden and the
 * print copy, a normal-flow block, paginates across as many pages as the table needs.
 */
const PRINT_STYLES = `
.lab-sheet-print { display: none; }
@media print {
  @page { margin: 15mm; }
  html, body { background: #fff; }
  #root, dialog { display: none !important; }
  .lab-sheet-print { display: block; }
  .lab-sheet-print * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .lab-sheet-print thead { display: table-header-group; }
  .lab-sheet-print tr, .lab-sheet-print .keep-together { break-inside: avoid; }
}
`

/** Print-ready lab worksheet of the solved run, previewed in a modal dialog. */
export function LabSheetModal() {
  const open = useCreaseStore((s) => s.labSheetOpen)
  const setLabSheetOpen = useCreaseStore((s) => s.setLabSheetOpen)
  const result = useCreaseStore((s) => s.result)
  // The sheet describes the solved run, even if the inputs have changed since.
  const sheetInput = useCreaseStore((s) => s.solvedInput ?? s.input)
  const isStale = useCreaseStore(selectIsStale)
  // Results stored with `setResult` have no recorded input, so the problem may not match them.
  const inputUnknown = useCreaseStore((s) => s.solvedInput === null)

  const dialogRef = useRef<HTMLDialogElement>(null)
  const printButtonRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const [fields, setFields] = useState<SheetFields>(() => ({
    name: '',
    section: '',
    date: new Date().toLocaleDateString(),
  }))

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      printButtonRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const math = useMemo(() => renderMath(sheetInput.expr), [sheetInput.expr])
  const generatedAt = useMemo(() => (open ? new Date().toLocaleString() : ''), [open])
  const run = result?.ok ? result : null
  const sheetProps = run && { result: run, input: sheetInput, math, fields, generatedAt }

  return (
    <>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setLabSheetOpen(false)}
        className="m-auto h-[calc(100vh-2rem)] w-[min(100vw-2rem,62rem)] max-w-none overflow-auto rounded-md border border-hairline bg-frame p-0 text-ink shadow-xl backdrop:bg-ink/40"
      >
        {run && sheetProps && (
          <>
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-hairline bg-paper px-4 py-2">
              <h2 id={titleId} className="mr-auto font-serif text-lg font-semibold">
                Lab Sheet
              </h2>
              <button type="button" onClick={() => downloadCsv(run)} className={SECONDARY_BUTTON}>
                <Download size={16} aria-hidden />
                Download CSV
              </button>
              <button
                ref={printButtonRef}
                type="button"
                onClick={() => window.print()}
                className={PRIMARY_BUTTON}
              >
                <Printer size={16} aria-hidden />
                Print / Save PDF
              </button>
              <button
                type="button"
                aria-label="Close Lab Sheet"
                onClick={() => setLabSheetOpen(false)}
                className="rounded-md p-1.5 text-ink-muted hover:bg-paper-active hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-2"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            {(isStale || inputUnknown) && (
              <p role="status" className="mx-auto mt-4 max-w-[210mm] px-1 text-sm text-ink-muted">
                {inputUnknown
                  ? 'This run has no recorded inputs, so the Problem section shows the current inputs.'
                  : 'Inputs changed after this run. This sheet shows the solved run.'}
              </p>
            )}

            <Sheet
              {...sheetProps}
              onFieldChange={(key, value) => setFields((f) => ({ ...f, [key]: value }))}
              className="mx-auto my-4 max-w-[210mm] border border-hairline bg-paper-active px-10 py-8 shadow-sm"
            />
          </>
        )}
      </dialog>

      {open &&
        sheetProps &&
        createPortal(
          <>
            <style>{PRINT_STYLES}</style>
            <Sheet {...sheetProps} className="lab-sheet-print bg-white text-[11pt]" />
          </>,
          document.body,
        )}
    </>
  )
}

/** Opens the Lab Sheet. Disabled until there is a successful run to export. */
export function OpenLabSheetButton() {
  const canOpen = useCreaseStore((s) => s.result?.ok === true)
  const setLabSheetOpen = useCreaseStore((s) => s.setLabSheetOpen)
  return (
    <button
      type="button"
      disabled={!canOpen}
      onClick={() => setLabSheetOpen(true)}
      className={`${SECONDARY_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <FileText size={16} aria-hidden />
      Open Lab Sheet
    </button>
  )
}

const BUTTON_BASE =
  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2'
const SECONDARY_BUTTON = `${BUTTON_BASE} border border-hairline bg-paper-active text-ink hover:bg-paper`
const PRIMARY_BUTTON = `${BUTTON_BASE} bg-ink text-paper hover:bg-ink/90`

interface SheetProps {
  result: Success
  input: SolverInput
  math: RenderedMath | null
  fields: SheetFields
  generatedAt: string
  className: string
  /** Given on screen, where the fields are typed. Omitted in the print copy. */
  onFieldChange?: (key: keyof SheetFields, value: string) => void
}

/** The worksheet itself, shared by the on-screen preview and the print copy. */
function Sheet({ result, input, math, fields, generatedAt, className, onFieldChange }: SheetProps) {
  const { history } = result
  const a0 = history[0].a
  const b0 = history[0].b
  const last = history.length - 1
  const digits = digitsFor(input.tol)

  return (
    <article className={`text-ink ${className}`}>
      <header className="keep-together border-b-2 border-ink pb-4">
        <p className="text-xs tracking-widest text-ink-muted uppercase">Crease</p>
        <h3 className="font-serif text-2xl font-semibold">Bisection Method Lab Sheet</h3>
        <div className="mt-4 grid grid-cols-[2fr_1fr_1fr] gap-4">
          {FIELD_LABELS.map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1 text-xs text-ink-muted">
              {label}
              {onFieldChange ? (
                <input
                  type="text"
                  value={fields[key]}
                  onChange={(e) => onFieldChange(key, e.target.value)}
                  className="tabular border-b border-ink bg-transparent pb-0.5 text-sm text-ink focus:border-accent-2 focus:outline-none"
                />
              ) : (
                <span className="tabular min-h-6 border-b border-ink pb-0.5 text-sm text-ink">
                  {fields[key]}
                </span>
              )}
            </label>
          ))}
        </div>
      </header>

      <SheetSection title="Problem">
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2">
          <Row label="f(x)">
            {math ? (
              <span dangerouslySetInnerHTML={{ __html: math.f }} />
            ) : (
              <code className="font-mono">{input.expr}</code>
            )}
          </Row>
          <Row label="f′(x)">
            {math ? <span dangerouslySetInnerHTML={{ __html: math.df }} /> : '—'}
          </Row>
          <Row label="Objective">{objectiveLabel(input.objective)}</Row>
          <Row label="Initial interval">
            <span className="tabular">
              [{formatNumber(a0)}, {formatNumber(b0)}]
            </span>
          </Row>
          <Row label="Tolerance ε">
            <span className="tabular">{formatNumber(input.tol)}</span>
          </Row>
          <Row label="Max iterations">
            <span className="tabular">{input.kMax}</span>
          </Row>
        </dl>
      </SheetSection>

      <SheetSection title="Method">
        <ol className="list-decimal space-y-1 pl-5">
          {methodSteps(input.objective).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="tabular mt-3">
          Bisections needed: N = ⌈log₂((b₀ − a₀) / ε)⌉ = ⌈log₂(({formatNumber(b0)} − {signed(a0)}) /{' '}
          {formatNumber(input.tol)})⌉ = <strong>{result.theoreticalBound}</strong>
        </p>
      </SheetSection>

      <section className="mt-6">
        <h4 className="mb-2 font-serif text-lg font-semibold">Iteration table</h4>
        <table className="w-full border-collapse text-right font-mono text-xs whitespace-nowrap">
          <caption className="sr-only">
            Bisection iterations from k = 0 to k = {history[last].k}
          </caption>
          <thead>
            <tr className="border-b-2 border-ink">
              {COLUMNS.map((column) => (
                <th key={column} scope="col" className="px-2 py-1 font-sans font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.map((record, i) => (
              <tr
                key={record.k}
                className={`border-b border-hairline even:bg-paper ${i === last ? 'border-l-4 border-l-accent-2 font-semibold' : ''}`}
              >
                {cells(record, digits).map((text, j) => (
                  <td key={COLUMNS[j]} className="tabular px-2 py-1">
                    {text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SheetSection title="Results">
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2">
          <Row label="x*">
            <span className="tabular">{formatNumber(result.xStar, digits)}</span>
          </Row>
          <Row label="f(x*)">
            <span className="tabular">{formatNumber(result.fxStar, digits)}</span>
          </Row>
          <Row label="Iterations">
            <span className="tabular">
              {result.iterations} (bound N = {result.theoreticalBound})
            </span>
          </Row>
          <Row label="Final width">
            <span className="tabular">{formatNumber(result.finalWidth)}</span>
          </Row>
          <Row label="Stopped because">{STOP_REASONS[result.stopReason]}</Row>
          {result.stationaryClass && (
            <Row label="Point found">{CLASSES[result.stationaryClass]}</Row>
          )}
        </dl>
        {result.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 border-l-2 border-accent pl-3">
            {result.warnings.map((warning, i) => (
              // A run can carry two warnings with the same code (one per endpoint).
              <li key={`${warning.code}-${i}`} className="tabular">
                {warning.message}
              </li>
            ))}
          </ul>
        )}
      </SheetSection>

      <footer className="tabular mt-8 border-t border-hairline pt-2 text-xs text-ink-muted">
        Generated with Crease · {generatedAt}
      </footer>
    </article>
  )
}

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="keep-together mt-6">
      <h4 className="mb-2 font-serif text-lg font-semibold">{title}</h4>
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

/** f and f′ as KaTeX HTML, or null when the expression can't be parsed. */
function renderMath(expr: string): RenderedMath | null {
  try {
    const { fTex, dfTex } = parseExpression(expr)
    const render = (tex: string) => katex.renderToString(tex, { throwOnError: false })
    return { f: render(fTex), df: render(dfTex) }
  } catch {
    return null
  }
}

function objectiveLabel(objective: Objective): string {
  return objective === 'minimize' ? 'Find a local minimum' : 'Find a local maximum'
}

/** The bisection rule, worded for the objective. */
function methodSteps(objective: Objective): string[] {
  const minimizing = objective === 'minimize'
  const target = minimizing ? 'minimum' : 'maximum'
  return [
    'Take the midpoint c = (a + b) / 2 and evaluate f′(c).',
    minimizing
      ? `If f′(c) < 0, f is falling, so the ${target} lies to the right: set a = c. If f′(c) > 0, set b = c.`
      : `If f′(c) > 0, f is rising, so the ${target} lies to the right: set a = c. If f′(c) < 0, set b = c.`,
    'Repeat until the width |b − a| is at most ε.',
    'If f′(c) is zero (|f′(c)| ≤ 10⁻¹⁵) or undefined at a corner, compare the slopes just left and right of c: stop if c is a local minimum or maximum, otherwise keep bisecting.',
  ]
}

/** A number for use after a minus sign, in parentheses when negative. */
function signed(value: number): string {
  const text = formatNumber(value)
  return value < 0 ? `(${text})` : text
}

/**
 * Decimal places that keep neighbouring iterations apart: one more than ε has, and never
 * fewer than the default 6, so a run to ε = 1e-12 doesn't show every late bound as `2`.
 */
function digitsFor(tol: number): number {
  return Math.max(6, Math.ceil(-Math.log10(tol)) + 1)
}

/** Display text for every ledger column. */
function cells(
  { k, a, b, c, fc, dfc, width, error, update }: IterationRecord,
  digits: number,
): string[] {
  return [
    String(k),
    ...[a, b, c, fc].map((v) => formatNumber(v, digits)),
    k > 0 && dfc === null ? formatSlope(k, dfc) : formatNumber(dfc, digits),
    formatNumber(width),
    formatNumber(error),
    update,
  ]
}
