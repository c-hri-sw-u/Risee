import { useEffect } from 'react'
import { useConfigStore } from '../store/useConfigStore'
import { useProcessStore } from '../store/useProcessStore'
import { useServiceStore } from '../store/useServiceStore'
import { useHistoryStore } from '../store/useHistoryStore'

export function useStoreSync() {
    useEffect(() => {
        // Only run in Electron environment
        if (!window.electronAPI) return

        const cleanup = window.electronAPI.store.onUpdate((key) => {
            console.log('Store updated:', key)
            if (key === 'risee-config-storage') {
                useConfigStore.persist.rehydrate()
            } else if (key === 'risee-process-storage') {
                useProcessStore.persist.rehydrate()
            } else if (key === 'risee-service-storage') {
                useServiceStore.persist.rehydrate()
            } else if (key === 'risee-history-storage') {
                useHistoryStore.persist.rehydrate()
            }
        })
        return cleanup
    }, [])
}
