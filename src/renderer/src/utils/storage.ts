import { StateStorage } from 'zustand/middleware'

export const createElectronStorage = (): StateStorage => ({
  getItem: async (name: string): Promise<string | null> => {
    console.log(`[Renderer] Storage request: ${name}`)
    const value = await window.electronAPI.store.get(name)
    console.log(`[Renderer] Storage received for ${name}:`, value ? 'Loaded' : 'Null')
    return value
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await window.electronAPI.store.set(name, value)
  },
  removeItem: async (name: string): Promise<void> => {
    await window.electronAPI.store.delete(name)
  }
})
