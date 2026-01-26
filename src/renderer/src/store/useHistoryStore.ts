import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { v4 as uuidv4 } from 'uuid'
import { createElectronStorage } from '../utils/storage'

export interface HistoryEntry {
  id: string
  processId: string
  input: string
  output: string
  inputLanguage?: string
  outputLanguage?: string
  createdAt: number
}

interface HistoryState {
  entries: HistoryEntry[]
  processThresholds: Record<string, number>
  addEntry: (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => void
  removeEntry: (id: string) => void
  clearEntries: () => void
  setProcessThreshold: (processId: string, threshold: number) => void
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      entries: [],
      processThresholds: {},
      addEntry: (entry) => {
        const next: HistoryEntry = {
          ...entry,
          id: uuidv4(),
          createdAt: Date.now()
        }
        set((state) => ({
          entries: [next, ...state.entries]
        }))
      },
      clearEntries: () => {
        set({ entries: [] })
      },
      removeEntry: (id) => {
        set((state) => ({
          entries: state.entries.filter((entry) => entry.id !== id)
        }))
      },
      setProcessThreshold: (processId, threshold) => {
        set((state) => ({
          processThresholds: {
            ...state.processThresholds,
            [processId]: threshold
          }
        }))
      }
    }),
    {
      name: 'risee-history-storage',
      storage: createJSONStorage(() => createElectronStorage())
    }
  )
)
