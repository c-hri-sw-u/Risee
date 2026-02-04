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
  deletedAt?: number
}

interface HistoryState {
  entries: HistoryEntry[]
  processThresholds: Record<string, number>
  addEntry: (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => string
  removeEntry: (id: string) => void
  restoreEntry: (id: string) => void
  deleteForever: (id: string) => void
  clearEntries: () => void
  cleanupTrash: () => void
  setProcessThreshold: (processId: string, threshold: number) => void
  updateEntry: (id: string, updates: Partial<Omit<HistoryEntry, 'id' | 'createdAt' | 'deletedAt'>>) => void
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
        return next.id
      },
      clearEntries: () => {
        set({ entries: [] })
      },
      removeEntry: (id) => {
        set((state) => ({
          entries: state.entries.map((entry) =>
            entry.id === id ? { ...entry, deletedAt: Date.now() } : entry
          )
        }))
      },
      restoreEntry: (id) => {
        set((state) => ({
          entries: state.entries.map((entry) =>
            entry.id === id ? { ...entry, deletedAt: undefined } : entry
          )
        }))
      },
      deleteForever: (id) => {
        set((state) => ({
          entries: state.entries.filter((entry) => entry.id !== id)
        }))
      },
      cleanupTrash: () => {
        const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000
        const now = Date.now()
        set((state) => ({
          entries: state.entries.filter((entry) => {
            if (!entry.deletedAt) return true
            return now - entry.deletedAt < THIRTY_DAYS_MS
          })
        }))
      },
      setProcessThreshold: (processId, threshold) => {
        set((state) => ({
          processThresholds: {
            ...state.processThresholds,
            [processId]: threshold
          }
        }))
      },
      updateEntry: (id, updates) => {
        set((state) => ({
          entries: state.entries.map((entry) =>
            entry.id === id ? { ...entry, ...updates } : entry
          )
        }))
      }
    }),
    {
      name: 'risee-history-storage',
      storage: createJSONStorage(() => createElectronStorage())
    }
  )
)
