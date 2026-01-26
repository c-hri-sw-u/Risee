import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { Process, DEFAULT_PROCESSES } from '../types/process'
import { v4 as uuidv4 } from 'uuid'
import { createElectronStorage } from '../utils/storage'

interface ProcessState {
  processes: Process[]
  activeProcessId: string | null

  // Actions
  addProcess: (process: Omit<Process, 'id' | 'isPreset'>) => void
  updateProcess: (id: string, updates: Partial<Process>) => void
  removeProcess: (id: string) => void
  setActiveProcess: (id: string) => void
  reorderProcesses: (orderedIds: string[]) => void
  resetToDefaults: () => void
}

export const useProcessStore = create<ProcessState>()(
  persist(
    (set) => ({
      processes: DEFAULT_PROCESSES,
      activeProcessId: DEFAULT_PROCESSES[0].id,

      addProcess: (processData) => {
        const newProcess: Process = {
          ...processData,
          id: uuidv4(),
          isPreset: false
        }

        set((state) => ({
          processes: [...state.processes, newProcess],
          // If no active process, make this one active? Maybe not necessary if we have defaults.
          activeProcessId: state.activeProcessId || newProcess.id
        }))
      },

      updateProcess: (id, updates) => {
        set((state) => ({
          processes: state.processes.map((p) => (p.id === id ? { ...p, ...updates } : p))
        }))
      },

      removeProcess: (id) => {
        set((state) => {
          const newProcesses = state.processes.filter((p) => p.id !== id)
          // If we removed the active process, reset active ID
          const newActiveId =
            state.activeProcessId === id
              ? newProcesses.length > 0
                ? newProcesses[0].id
                : null
              : state.activeProcessId

          return {
            processes: newProcesses,
            activeProcessId: newActiveId
          }
        })
      },

      setActiveProcess: (id) => {
        set({ activeProcessId: id })
      },

      reorderProcesses: (orderedIds) => {
        set((state) => {
          const processMap = new Map(state.processes.map((p) => [p.id, p]))
          const reorderedProcesses = orderedIds
            .map((id) => processMap.get(id))
            .filter((p): p is Process => p !== undefined)
          return {
            processes: reorderedProcesses,
            activeProcessId: reorderedProcesses.length > 0 ? reorderedProcesses[0].id : null
          }
        })
      },

      resetToDefaults: () => {
        set({
          processes: DEFAULT_PROCESSES,
          activeProcessId: DEFAULT_PROCESSES[0].id
        })
      }
    }),
    {
      name: 'risee-process-storage',
      storage: createJSONStorage(() => createElectronStorage())
    }
  )
)
