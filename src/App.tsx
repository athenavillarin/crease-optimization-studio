import type { ComponentType } from 'react'
import { SidebarNav } from '@/components/layout/SidebarNav'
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

export function App() {
  const view = useCreaseStore((s) => s.view)
  const ActiveView = VIEWS[view]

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
