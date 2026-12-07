import type { View } from '@/engine/types'
import { useCreaseStore } from '@/store/useCreaseStore'

const NAV_ITEMS: { view: View; label: string }[] = [
  { view: 'solver', label: 'Solver' },
  { view: 'practice', label: 'Practice' },
  { view: 'fieldGuide', label: 'Field Guide' },
  { view: 'reference', label: 'Reference' },
]

/** Persistent navigation rail: brand mark, view switcher and active lesson footer. */
export function SidebarNav() {
  const view = useCreaseStore((s) => s.view)
  const setView = useCreaseStore((s) => s.setView)

  return (
    <nav
      aria-label="Main"
      className="flex w-52 shrink-0 flex-col gap-6 border-r border-hairline p-4"
    >
      <div>
        <h1 className="font-serif text-2xl text-ink">Crease</h1>
        <p className="text-sm text-ink-muted">Bisection Optimization Studio</p>
      </div>
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <li key={item.view}>
            <button
              type="button"
              onClick={() => setView(item.view)}
              aria-current={view === item.view ? 'page' : undefined}
              className={`w-full rounded-md px-3 py-2 text-left text-sm ${
                view === item.view ? 'bg-paper-active font-medium text-ink' : 'text-ink-muted'
              }`}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
