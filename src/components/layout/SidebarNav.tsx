import {
  BookOpen,
  Compass,
  GraduationCap,
  Menu,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { PRESETS } from '@/engine/presets'
import type { Preset, SolverInput, View } from '@/engine/types'
import { useCreaseStore } from '@/store/useCreaseStore'

const NAV_ITEMS: { view: View; label: string; icon: LucideIcon }[] = [
  { view: 'solver', label: 'Solver', icon: SlidersHorizontal },
  { view: 'practice', label: 'Practice', icon: GraduationCap },
  { view: 'fieldGuide', label: 'Field Guide', icon: Compass },
  { view: 'reference', label: 'Reference', icon: BookOpen },
]

function normalizeExpr(expr: string): string {
  return expr.trim().replace(/\s+/g, '')
}

function matchActivePreset(input: SolverInput): Preset | null {
  const normalized = normalizeExpr(input.expr)
  return (
    PRESETS.find(
      (preset) =>
        normalizeExpr(preset.input.expr) === normalized &&
        preset.input.a === input.a &&
        preset.input.b === input.b &&
        preset.input.tol === input.tol &&
        preset.input.kMax === input.kMax &&
        preset.input.objective === input.objective,
    ) ?? null
  )
}

/** Folded 'C' sheet brand mark echoing folded 5mm graph paper and the bisection crease. */
function CreaseLogoMark({
  className = 'h-8 w-8 shrink-0',
  ariaLabel,
}: {
  className?: string
  ariaLabel?: string
}) {
  const topGridId = useId()
  const bottomGridId = useId()

  const topFlapPath = 'M8.5 13.2C11.2 6.8 18.2 5.6 33 6.2L27.5 13.2C20.5 12.8 14.5 12.8 8.5 13.2Z'
  const bottomFlapPath =
    'M8.5 26.8C14.5 27.2 20.5 27.2 25.8 26.5C25.8 29 25.4 31.4 24.5 33.8C13.5 34.2 10 31.5 8.5 26.8Z'

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={className}
    >
      <defs>
        <pattern
          id={topGridId}
          width="3.6"
          height="3.6"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-18)"
        >
          <path
            d="M3.6 0H0V3.6"
            stroke="var(--accent-2, #64748B)"
            strokeOpacity="0.26"
            strokeWidth="0.55"
          />
        </pattern>
        <pattern
          id={bottomGridId}
          width="3.6"
          height="3.6"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(16)"
        >
          <path
            d="M3.6 0H0V3.6"
            stroke="var(--accent-2, #64748B)"
            strokeOpacity="0.26"
            strokeWidth="0.55"
          />
        </pattern>
      </defs>

      {/* Interior terracotta curve */}
      <path
        d="M16.5 13C12.2 15.2 12.2 24.8 16.5 27L9.5 28.5C5.8 24.5 5.8 15.5 9.5 11.5Z"
        fill="var(--accent, #D95D39)"
        stroke="var(--ink, #1A2840)"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Top ivory graph-paper limb */}
      <path d={topFlapPath} fill="var(--paper, #FBF9F5)" />
      <path
        d={topFlapPath}
        fill={`url(#${topGridId})`}
        stroke="var(--ink, #1A2840)"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Upper corner curl folding down and inward */}
      <path
        d="M25 12.2C27.5 12.2 29.4 11.6 30.8 9.8L24.8 16.6L23.2 14.4Z"
        fill="var(--paper, #FBF9F5)"
        stroke="var(--ink, #1A2840)"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M24.2 13.8L28.6 11.4L24.8 15.8Z" fill="var(--vellum)" />

      {/* Bottom ivory graph-paper limb */}
      <path d={bottomFlapPath} fill="var(--paper, #FBF9F5)" />
      <path
        d={bottomFlapPath}
        fill={`url(#${bottomGridId})`}
        stroke="var(--ink, #1A2840)"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Lower corner curl revealing terracotta lining */}
      <path
        d="M25.8 26.5L31.5 29.8C29.5 32.8 27 33.8 24.5 33.8C25.4 31.4 25.8 29 25.8 26.5Z"
        fill="var(--accent, #D95D39)"
        stroke="var(--ink, #1A2840)"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Bisection halving axis */}
      <line
        x1="20"
        y1="1.5"
        x2="20"
        y2="38.5"
        stroke="var(--ink, #1A2840)"
        strokeWidth="0.9"
        strokeDasharray="2 1.5"
        strokeOpacity="0.55"
      />
    </svg>
  )
}

function ActiveLessonCard({ preset, onSelect }: { preset: Preset | null; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full rounded-md border border-hairline bg-paper px-3 py-2.5 text-left transition-colors duration-150 hover:border-hairline-strong hover:bg-paper-active"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">Active lesson</span>
        {preset && (
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
              preset.tag === 'valid'
                ? 'bg-valid-surface text-valid'
                : 'bg-danger-surface text-danger'
            }`}
          >
            {preset.tag === 'valid' ? 'Valid' : 'Pitfall'}
          </span>
        )}
      </div>
      <p className="mt-1 truncate font-serif text-sm font-semibold text-ink">
        {preset ? preset.title : 'Custom function'}
      </p>
      <p className="mt-0.5 text-xs text-ink-muted">Switch in Field Guide</p>
    </button>
  )
}

/** Persistent navigation rail: brand mark, view switcher and active lesson footer. */
export function SidebarNav() {
  const view = useCreaseStore((s) => s.view)
  const setView = useCreaseStore((s) => s.setView)
  const activeInput = useCreaseStore((s) => s.solvedInput ?? s.input)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  const activePreset = matchActivePreset(activeInput)

  useEffect(() => {
    if (!drawerOpen) return
    const menuButton = menuButtonRef.current
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false)
        return
      }
      if (event.key !== 'Tab' || !drawerRef.current) return
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !drawerRef.current.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !drawerRef.current.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    const desktop = window.matchMedia('(min-width: 960px)')
    const handleBreakpoint = () => {
      if (desktop.matches) setDrawerOpen(false)
    }
    handleBreakpoint()

    window.addEventListener('keydown', handleKeyDown)
    desktop.addEventListener('change', handleBreakpoint)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      desktop.removeEventListener('change', handleBreakpoint)
      if (!desktop.matches) menuButton?.focus()
    }
  }, [drawerOpen])

  const handleSelectView = (nextView: View) => {
    setView(nextView)
    setDrawerOpen(false)
  }

  const handleOpenFieldGuide = () => {
    setView('fieldGuide')
    setDrawerOpen(false)
  }

  const compactLessonLabel = activePreset
    ? `Active lesson: ${activePreset.title}. Switch in Field Guide`
    : 'Custom function. Switch in Field Guide'

  const compactDotClass = activePreset
    ? activePreset.tag === 'valid'
      ? 'bg-valid'
      : 'bg-danger'
    : 'bg-hairline-strong'

  return (
    <>
      <nav
        aria-label="Main"
        className="sticky top-0 flex h-screen w-12 shrink-0 flex-col border-r border-hairline bg-frame supports-[height:100dvh]:h-dvh sm:w-14 min-[960px]:w-56"
      >
        {/* Header */}
        <div className="flex flex-col items-center gap-1.5 border-b border-hairline px-1.5 py-2.5 sm:px-2 sm:py-3 min-[960px]:flex-row min-[960px]:justify-start min-[960px]:px-4 min-[960px]:py-4">
          <button
            type="button"
            onClick={() => handleSelectView('solver')}
            aria-label="Crease — go to Solver"
            title="Crease"
            className="flex h-10 w-10 items-center justify-center rounded-md transition-colors duration-150 hover:bg-paper-active min-[960px]:hidden"
          >
            <CreaseLogoMark className="h-6 w-6 shrink-0" ariaLabel="Crease logo" />
          </button>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            className="flex h-10 w-10 items-center justify-center rounded-md text-ink transition-colors duration-150 hover:bg-paper-active min-[960px]:hidden"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <div className="hidden min-[960px]:flex min-[960px]:items-center min-[960px]:gap-2.5">
            <CreaseLogoMark className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-serif text-xl font-semibold leading-tight tracking-tight text-ink">
                Crease
              </h1>
              <p className="font-sans text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
                Bisection Studio
              </p>
            </div>
          </div>
        </div>

        {/* View navigation */}
        <ul className="flex flex-1 flex-col gap-1 p-1.5 sm:p-2 min-[960px]:p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = view === item.view
            return (
              <li key={item.view}>
                <button
                  type="button"
                  onClick={() => handleSelectView(item.view)}
                  aria-current={isActive ? 'page' : undefined}
                  title={item.label}
                  className={`flex min-h-[40px] w-full items-center justify-center gap-2.5 rounded-md border px-2 py-2 text-sm transition-colors duration-150 min-[960px]:min-h-0 min-[960px]:justify-start min-[960px]:px-3 ${
                    isActive
                      ? 'border-hairline bg-paper-active font-medium text-ink shadow-[inset_2px_0_0_var(--accent)]'
                      : 'border-transparent text-ink-muted hover:bg-paper/60 hover:text-ink'
                  }`}
                >
                  <Icon size={17} aria-hidden="true" className="shrink-0" />
                  <span className="sr-only min-[960px]:not-sr-only">{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul>

        {/* Active Field Guide lesson footer */}
        <div className="border-t border-hairline p-1.5 pb-4 sm:p-2 sm:pb-5 min-[960px]:p-3 min-[960px]:pb-6">
          <div className="hidden min-[960px]:block">
            <ActiveLessonCard preset={activePreset} onSelect={handleOpenFieldGuide} />
          </div>

          <button
            type="button"
            onClick={handleOpenFieldGuide}
            title={compactLessonLabel}
            aria-label={compactLessonLabel}
            className="flex h-10 w-full items-center justify-center rounded-md border border-hairline bg-paper transition-colors duration-150 hover:border-hairline-strong hover:bg-paper-active min-[960px]:hidden"
          >
            <span className={`h-2.5 w-2.5 rounded-full ${compactDotClass}`} aria-hidden="true" />
          </button>
        </div>
      </nav>

      {/* Mobile / tablet slide-over drawer (<960px) */}
      {drawerOpen && (
        <div className="min-[960px]:hidden">
          <div
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-ink/25"
          />
          <div
            ref={drawerRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-[calc(100vw-2rem)] flex-col overflow-y-auto border-r border-hairline bg-frame"
          >
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-4">
              <div className="flex items-center gap-2.5">
                <CreaseLogoMark className="h-7 w-7 shrink-0" />
                <div>
                  <p className="font-serif text-xl font-semibold leading-tight tracking-tight text-ink">
                    Crease
                  </p>
                  <p className="font-sans text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
                    Bisection Studio
                  </p>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-paper-active hover:text-ink"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            <ul className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const isActive = view === item.view
                return (
                  <li key={item.view}>
                    <button
                      type="button"
                      onClick={() => handleSelectView(item.view)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition-colors duration-150 ${
                        isActive
                          ? 'border-hairline bg-paper-active font-medium text-ink shadow-[inset_2px_0_0_var(--accent)]'
                          : 'border-transparent text-ink-muted hover:bg-paper/60 hover:text-ink'
                      }`}
                    >
                      <Icon size={17} aria-hidden="true" className="shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="border-t border-hairline p-3 pb-6">
              <ActiveLessonCard preset={activePreset} onSelect={handleOpenFieldGuide} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
