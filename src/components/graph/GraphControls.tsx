import { Check, ChevronDown, Layers as LayersIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
} from 'react'
import { useCreaseStore, type Layers, type ViewportMode } from '@/store/useCreaseStore'

const VIEWPORT_MODES: { mode: ViewportMode; label: string }[] = [
  { mode: 'full', label: 'Full' },
  { mode: 'loupe', label: 'Loupe' },
]

const LAYER_ITEMS: { key: keyof Layers; label: string; description: string }[] = [
  { key: 'labels', label: 'Point & bound labels', description: 'Show (c, f(c)), a, b and x*' },
  { key: 'tangent', label: 'Tangent line', description: 'Slope f′(c) at active midpoint' },
  { key: 'prevCreases', label: 'Previous creases', description: 'Earlier midpoint fold lines' },
  { key: 'shading', label: 'Folded shading', description: 'Vellum overlay & fold animation' },
  { key: 'derivativePlot', label: 'Derivative f′(x)', description: 'Synchronized slope subplot' },
]

/** Keeps mouse clicks from moving focus onto controls so Space still toggles playback. */
function preventMouseFocus(e: MouseEvent<HTMLButtonElement>) {
  e.preventDefault()
}

/** Full | Loupe toggle and Layers popover positioned in the canvas top clearance. */
export function GraphControls() {
  const viewportMode = useCreaseStore((s) => s.viewportMode)
  const setViewportMode = useCreaseStore((s) => s.setViewportMode)
  const layers = useCreaseStore((s) => s.layers)
  const toggleLayer = useCreaseStore((s) => s.toggleLayer)

  const [layersOpen, setLayersOpen] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const closeMenu = (restoreFocus: boolean) => {
    setLayersOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (layersOpen)
      menuRef.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]')?.focus()
  }, [layersOpen])

  /** Roving focus for the menu; handled keys are consumed so App shortcuts ignore them. */
  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]') ?? [],
    )
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    let next: number | null = null
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = current < 0 ? 0 : (current + 1) % items.length
        break
      case 'ArrowUp':
      case 'ArrowLeft':
        next = current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        closeMenu(true)
        return
      case 'Tab':
        closeMenu(false)
        return
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
    items[next].focus()
  }

  useEffect(() => {
    if (!layersOpen) return

    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setLayersOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setLayersOpen(false)
        if (popoverRef.current?.contains(document.activeElement)) triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [layersOpen])

  return (
    <section
      aria-label="Graph controls"
      className="pointer-events-none absolute inset-x-px top-px z-10 flex h-[52px] items-center justify-between gap-2 px-3 sm:pl-[60px] sm:pr-[24px]"
    >
      <div
        role="group"
        aria-label="Viewport mode"
        className="pointer-events-auto inline-flex overflow-hidden rounded-md border border-hairline bg-paper-active shadow-2xs"
      >
        {VIEWPORT_MODES.map(({ mode, label }) => {
          const active = viewportMode === mode
          return (
            <button
              key={mode}
              type="button"
              onMouseDown={preventMouseFocus}
              onClick={() => setViewportMode(mode)}
              aria-pressed={active}
              className={`px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-2 ${
                active ? 'bg-ink text-paper' : 'text-ink-muted hover:bg-frame hover:text-ink'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div ref={popoverRef} className="pointer-events-auto relative">
        <button
          ref={triggerRef}
          type="button"
          onMouseDown={preventMouseFocus}
          onClick={() => setLayersOpen((open) => !open)}
          aria-expanded={layersOpen}
          aria-controls={menuId}
          aria-haspopup="menu"
          className={`inline-flex items-center gap-1.5 rounded-md border border-hairline px-2.5 py-1 text-xs font-medium shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-2 ${
            layersOpen ? 'bg-ink text-paper' : 'bg-paper-active text-ink hover:bg-frame'
          }`}
        >
          <LayersIcon size={13} aria-hidden />
          Layers
          <ChevronDown
            size={13}
            aria-hidden
            className={`transition-transform duration-150 ${layersOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {layersOpen && (
          <div
            ref={menuRef}
            id={menuId}
            onKeyDown={handleMenuKeyDown}
            role="menu"
            aria-label="Graph layers"
            className="absolute right-0 mt-1.5 w-60 rounded-md border border-hairline bg-paper-active p-1.5 shadow-md"
          >
            {LAYER_ITEMS.map(({ key, label, description }) => {
              const checked = layers[key]
              return (
                <button
                  key={key}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  onMouseDown={preventMouseFocus}
                  onClick={() => toggleLayer(key)}
                  className="flex w-full items-start gap-2 rounded px-2 py-1.5 text-left hover:bg-frame focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-2"
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-ink bg-ink text-paper'
                        : 'border-hairline bg-paper text-transparent'
                    }`}
                    aria-hidden
                  >
                    <Check size={11} strokeWidth={3} />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-xs font-medium text-ink">{label}</span>
                    <span className="text-[11px] leading-tight text-ink-muted">{description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
