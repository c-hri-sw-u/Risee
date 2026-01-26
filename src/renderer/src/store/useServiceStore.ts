import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { LLMService, OPENROUTER_SERVICE } from '../types/service'
import { createElectronStorage } from '../utils/storage'

interface ServiceState {
  services: LLMService[]
  activeServiceId: string | null
  hasHydrated: boolean

  // Actions
  addService: (service: Omit<LLMService, 'id' | 'isActive'>) => void
  updateService: (id: string, updates: Partial<LLMService>) => void
  removeService: (id: string) => void
  setActiveService: (id: string) => void
  ensureValidActiveService: () => void
  enforceOpenRouter: () => void
  markHydrated: () => void
}

export const useServiceStore = create<ServiceState>()(
  persist(
    (set) => ({
      services: [OPENROUTER_SERVICE],
      activeServiceId: OPENROUTER_SERVICE.id,
      hasHydrated: false,

      addService: () => {
        set({ services: [OPENROUTER_SERVICE], activeServiceId: OPENROUTER_SERVICE.id })
      },

      updateService: () => {
        set({ services: [OPENROUTER_SERVICE], activeServiceId: OPENROUTER_SERVICE.id })
      },

      removeService: () => {
        set({ services: [OPENROUTER_SERVICE], activeServiceId: OPENROUTER_SERVICE.id })
      },

      setActiveService: () => {
        set({ activeServiceId: OPENROUTER_SERVICE.id })
      },

      ensureValidActiveService: () => {
        set({ services: [OPENROUTER_SERVICE], activeServiceId: OPENROUTER_SERVICE.id })
      },

      enforceOpenRouter: () => {
        set({ services: [OPENROUTER_SERVICE], activeServiceId: OPENROUTER_SERVICE.id })
      },

      markHydrated: () => {
        set({ hasHydrated: true })
      }
    }),
    {
      name: 'risee-service-storage',
      storage: createJSONStorage(() => createElectronStorage()),
      onRehydrateStorage: () => (state, error) => {
        if (error || !state) return
        state.enforceOpenRouter()
        state.markHydrated()
      }
    }
  )
)
