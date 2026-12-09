import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SolverResult } from '@/engine/types'
import { selectIsStale, useCreaseStore } from '@/store/useCreaseStore'
import { createScales, fitViewport, type PlotSize } from '@/utils/viewport'

/** Matches GraphPaperCanvas's inner plot layout (460px / 580px minus 2px border). */
const FALLBACK_SIZE: PlotSize = { width: 638, height: 458 }
const PLOT_TOP = 74
const MARGIN_LEFT = 60
const MARGIN_RIGHT = 24
const MARGIN_BOTTOM = 36
const DERIVATIVE_GAP = 22
const FOLD_DURATION_S = 0.34

interface PlotBox {
  left: number
  top: number
  width: number
  height: number
}

interface FoldLayout {
  main: PlotBox
  deriv: PlotBox | null
}

/** A fold in data coordinates; converted to pixels at render so layout changes keep it running. */
interface FoldState {
  id: number
  side: 'left' | 'right'
  xStart: number
  xEnd: number
  /** Active bracket after the step, matching GraphPaperCanvas's Loupe viewport. */
  nextA: number
  nextB: number
}

interface FoldPx {
  id: number
  side: 'left' | 'right'
  leftPx: number
  widthPx: number
}

function computeFoldLayout(size: PlotSize, showDerivative: boolean): FoldLayout {
  const left = MARGIN_LEFT
  const right = Math.max(left + 40, size.width - MARGIN_RIGHT)
  const width = right - left
  const usableBottom = Math.max(PLOT_TOP + 80, size.height - MARGIN_BOTTOM)
  const totalPlotHeight = usableBottom - PLOT_TOP

  if (!showDerivative) {
    return {
      main: { left, top: PLOT_TOP, width, height: totalPlotHeight },
      deriv: null,
    }
  }

  const available = Math.max(120, totalPlotHeight - DERIVATIVE_GAP)
  const mainHeight = Math.round(available * 0.68)
  const derivHeight = available - mainHeight
  const derivTop = PLOT_TOP + mainHeight + DERIVATIVE_GAP
  return {
    main: { left, top: PLOT_TOP, width, height: mainHeight },
    deriv: { left, top: derivTop, width, height: derivHeight },
  }
}

function PlotFlap({
  box,
  fold,
  onComplete,
}: {
  box: PlotBox
  fold: FoldPx | null
  onComplete?: () => void
}) {
  return (
    <div
      className="absolute overflow-hidden"
      style={{
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        perspective: '1200px',
      }}
    >
      {fold && (
        <motion.div
          key={fold.id}
          initial={{ rotateY: 0, opacity: 0.84 }}
          animate={{
            rotateY: fold.side === 'left' ? 172 : -172,
            opacity: [0.84, 0.76, 0],
          }}
          transition={{
            duration: FOLD_DURATION_S,
            ease: [0.22, 1, 0.36, 1],
            opacity: { times: [0, 0.72, 1], duration: FOLD_DURATION_S },
          }}
          onAnimationComplete={onComplete}
          className={`absolute top-0 h-full bg-paper-active shadow-md ${
            fold.side === 'left' ? 'border-r-2 border-accent/70' : 'border-l-2 border-accent/70'
          }`}
          style={{
            left: fold.leftPx,
            width: fold.widthPx,
            transformOrigin: fold.side === 'left' ? 'right center' : 'left center',
            backfaceVisibility: 'visible',
          }}
        />
      )}
    </div>
  )
}

/** CSS 3D paper-hinge overlay that folds the discarded half across x = c. */
export function PaperHingeFlap() {
  const containerRef = useRef<HTMLDivElement>(null)
  const prevRef = useRef<{ result: SolverResult | null; k: number }>({ result: null, k: 0 })
  const seqRef = useRef(0)

  const result = useCreaseStore((s) => s.result)
  const activeIteration = useCreaseStore((s) => s.activeIteration)
  const viewportMode = useCreaseStore((s) => s.viewportMode)
  const customViewport = useCreaseStore((s) => s.customViewport)
  const shading = useCreaseStore((s) => s.layers.shading)
  const showDerivative = useCreaseStore((s) => s.layers.derivativePlot)
  const isStale = useCreaseStore(selectIsStale)
  const prefersReducedMotion = useReducedMotion()

  const [size, setSize] = useState<PlotSize>(FALLBACK_SIZE)
  const [fold, setFold] = useState<FoldState | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
      }
    }

    update(el.clientWidth, el.clientHeight)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      update(Math.round(entry.contentRect.width), Math.round(entry.contentRect.height))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(() => computeFoldLayout(size, showDerivative), [size, showDerivative])

  const validRun = result !== null && result.ok && !isStale ? result : null
  const idx = validRun ? Math.min(Math.max(activeIteration, 0), validRun.history.length - 1) : 0
  const animate = shading && !prefersReducedMotion
  const animateRef = useRef(animate)
  animateRef.current = animate

  useEffect(() => {
    if (!animate) setFold(null)
  }, [animate])

  useLayoutEffect(() => {
    const prev = prevRef.current
    const isSingleForwardStep = validRun !== null && prev.result === validRun && idx === prev.k + 1
    prevRef.current = { result: validRun, k: idx }

    if (!isSingleForwardStep || !animateRef.current) {
      setFold(null)
      return
    }

    const rec = validRun.history[idx]
    const prevRec = validRun.history[idx - 1]
    if (!rec || !prevRec || rec.c === null || (rec.update !== 'a<-c' && rec.update !== 'b<-c')) {
      setFold(null)
      return
    }

    const side: 'left' | 'right' = rec.update === 'a<-c' ? 'left' : 'right'
    seqRef.current += 1
    setFold({
      id: seqRef.current,
      side,
      xStart: side === 'left' ? prevRec.a : rec.c,
      xEnd: side === 'left' ? rec.c : prevRec.b,
      nextA: rec.a,
      nextB: rec.b,
    })
  }, [validRun, idx])

  const foldPx = useMemo<FoldPx | null>(() => {
    if (!fold || !validRun) return null
    const viewport =
      customViewport ??
      (viewportMode === 'loupe'
        ? fitViewport(null, fold.nextA, fold.nextB, { xPadFraction: 0.45 })
        : fitViewport(null, validRun.history[0].a, validRun.history[0].b, { xPadFraction: 0.22 }))
    const scales = createScales(viewport, { width: layout.main.width, height: 1 })
    const leftPx = scales.x(fold.xStart)
    const widthPx = scales.x(fold.xEnd) - leftPx
    if (!Number.isFinite(leftPx) || !Number.isFinite(widthPx) || widthPx < 1) return null
    return { id: fold.id, side: fold.side, leftPx, widthPx }
  }, [fold, validRun, viewportMode, customViewport, layout.main.width])

  const clearFold = fold ? () => setFold((curr) => (curr?.id === fold.id ? null : curr)) : undefined

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-px top-px overflow-hidden transition-[height] duration-200 ${
        showDerivative ? 'h-[578px]' : 'h-[458px]'
      }`}
    >
      <PlotFlap box={layout.main} fold={foldPx} onComplete={clearFold} />
      {layout.deriv && <PlotFlap box={layout.deriv} fold={foldPx} />}
    </div>
  )
}
