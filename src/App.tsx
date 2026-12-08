import { useEffect, type ComponentType } from 'react'
import { togglePlayback } from '@/components/graph/TimelineDock'
import { SidebarNav } from '@/components/layout/SidebarNav'
import { SOLVER_FORM_ID } from '@/components/layout/SolverToolbar'
import { LabSheetModal } from '@/components/panels/LabSheetModal'
import { FieldGuideView } from '@/components/views/FieldGuideView'
import { PracticeView } from '@/components/views/PracticeView'
import { ReferenceView } from '@/components/views/ReferenceView'
import { SolverView } from '@/components/views/SolverView'
import type { View } from '@/engine/types'
import { useCreaseStore } from '@/store/useCreaseStore'

const VIEWS: Record<View, ComponentType> = {
  solver: SolverView,
  practice: PracticeView,
  fieldGuide: FieldGuideView,
  reference: ReferenceView,
}

const TEXT_INPUT_TYPES = new Set(['', 'text', 'number', 'search', 'email', 'url', 'tel'])

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

function isTextInput(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
}

function isRangeInput(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === 'range'
}

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.closest('button, a[href], summary, [role="button"], [role="link"]') !== null
}

export function App() {
  const view = useCreaseStore((s) => s.view)
  const ActiveView = VIEWS[view]

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
        return
      }

      const state = useCreaseStore.getState()
      if (state.view !== 'solver' || state.labSheetOpen) return

      const target = e.target
      if (target instanceof HTMLElement && target.closest('dialog')) return

      if (e.key === 'Enter') {
        if (e.repeat) return
        if (isInteractiveControl(target)) return
        if (isEditableTarget(target) && !isTextInput(target)) return
        e.preventDefault()
        const form = document.getElementById(SOLVER_FORM_ID)
        if (form instanceof HTMLFormElement) form.requestSubmit()
        else state.solve()
        return
      }

      if (e.key === ' ') {
        if (e.repeat || isInteractiveControl(target)) return
        if (isEditableTarget(target) && !isRangeInput(target)) return
        if (togglePlayback()) e.preventDefault()
        return
      }

      if (isEditableTarget(target)) return

      const lastIndex = state.result?.ok ? state.result.history.length - 1 : 0
      if (lastIndex <= 0) return

      const current = Math.max(0, Math.min(state.activeIteration, lastIndex))

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault()
          state.setPlaying(false)
          state.setActiveIteration(Math.max(0, current - 1))
          break
        case 'ArrowRight':
          e.preventDefault()
          state.setPlaying(false)
          state.setActiveIteration(Math.min(lastIndex, current + 1))
          break
        case 'Home':
          e.preventDefault()
          state.setPlaying(false)
          state.setActiveIteration(0)
          break
        case 'End':
          e.preventDefault()
          state.setPlaying(false)
          state.setActiveIteration(lastIndex)
          break
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex min-h-screen">
      <SidebarNav />
      <main className="flex-1 bg-paper">
        <ActiveView />
      </main>
      <LabSheetModal />
    </div>
  )
}
