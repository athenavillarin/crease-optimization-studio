import {
  BookOpen,
  Compass,
  GraduationCap,
  Menu,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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

/** Minimal geometric folded-paper mark for the Crease brand header. */
function CreaseMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M4 5.5L12 3.5L20 5.5V18.5L12 20.5L4 18.5V5.5Z"
        stroke="var(--ink)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M12 3.5V20.5" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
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
        className="sticky top-0 flex h-screen w-14 shrink-0 flex-col border-r border-hairline bg-frame min-[960px]:w-56"
      >
        {/* Header */}
        <div className="flex h-14 items-center justify-center border-b border-hairline px-2 min-[960px]:h-auto min-[960px]:justify-start min-[960px]:px-4 min-[960px]:py-4">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            className="flex h-9 w-9 items-center justify-center rounded-md text-ink transition-colors duration-150 hover:bg-paper-active min-[960px]:hidden"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <div className="hidden min-[960px]:flex min-[960px]:items-center min-[960px]:gap-2.5">
            <CreaseMark />
            <div className="min-w-0">
              <h1 className="font-serif text-xl font-semibold leading-tight tracking-tight text-ink">
                Crease
              </h1>
              <p className="text-xs text-ink-muted">Bisection Studio</p>
            </div>
          </div>
        </div>

        {/* View navigation */}
        <ul className="flex flex-1 flex-col gap-1 p-2 min-[960px]:p-3">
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
                  className={`flex w-full items-center justify-center gap-2.5 rounded-md border px-2 py-2 text-sm transition-colors duration-150 min-[960px]:justify-start min-[960px]:px-3 ${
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
        <div className="border-t border-hairline p-2 pb-5 min-[960px]:p-3 min-[960px]:pb-6">
          <div className="hidden min-[960px]:block">
            <ActiveLessonCard preset={activePreset} onSelect={handleOpenFieldGuide} />
          </div>

          <button
            type="button"
            onClick={handleOpenFieldGuide}
            title={compactLessonLabel}
            aria-label={compactLessonLabel}
            className="flex h-9 w-full items-center justify-center rounded-md border border-hairline bg-paper transition-colors duration-150 hover:border-hairline-strong hover:bg-paper-active min-[960px]:hidden"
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
            className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-hairline bg-frame"
          >
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-4">
              <div className="flex items-center gap-2.5">
                <CreaseMark />
                <div>
                  <p className="font-serif text-xl font-semibold leading-tight tracking-tight text-ink">
                    Crease
                  </p>
                  <p className="text-xs text-ink-muted">Bisection Studio</p>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-paper-active hover:text-ink"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            <ul className="flex flex-1 flex-col gap-1 p-3">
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
