import { useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useHistoryStore, HistoryEntry } from '../store/useHistoryStore'
import { fetchRemoteHistory, upsertEntries, deleteEntries } from '../services/historySync'

export function useHistorySync() {
  const { user } = useAuth()
  const syncReady = useRef(false)

  useEffect(() => {
    if (!user) {
      syncReady.current = false
      return
    }

    const initialSync = async () => {
      const remoteEntries = await fetchRemoteHistory()
      const localEntries = useHistoryStore.getState().entries

      const localMap = new Map(localEntries.map((e) => [e.id, e]))
      const remoteMap = new Map(remoteEntries.map((e) => [e.id, e]))

      // Remote entries missing locally → add to local store
      const toAddLocally: HistoryEntry[] = []
      for (const [id, entry] of remoteMap) {
        if (!localMap.has(id)) toAddLocally.push(entry)
      }
      if (toAddLocally.length > 0) {
        useHistoryStore.setState((state) => ({
          entries: [...state.entries, ...toAddLocally]
        }))
      }

      // Local entries missing remotely → push to Supabase
      const toAddRemotely: HistoryEntry[] = []
      for (const [id, entry] of localMap) {
        if (!remoteMap.has(id)) toAddRemotely.push(entry)
      }
      if (toAddRemotely.length > 0) {
        await upsertEntries(toAddRemotely, user.id)
      }

      syncReady.current = true
    }

    initialSync()

    // Watch for local store mutations and mirror them to Supabase
    let prevEntries = useHistoryStore.getState().entries

    const unsubscribe = useHistoryStore.subscribe(async (state) => {
      if (!syncReady.current) return

      const currEntries = state.entries
      if (currEntries === prevEntries) return

      const prevMap = new Map(prevEntries.map((e) => [e.id, e]))
      const currMap = new Map(currEntries.map((e) => [e.id, e]))

      const toUpsert: HistoryEntry[] = []
      for (const [id, entry] of currMap) {
        if (prevMap.get(id) !== entry) toUpsert.push(entry)
      }

      const toDelete: string[] = []
      for (const [id] of prevMap) {
        if (!currMap.has(id)) toDelete.push(id)
      }

      prevEntries = currEntries

      if (toUpsert.length > 0) await upsertEntries(toUpsert, user.id)
      if (toDelete.length > 0) await deleteEntries(toDelete)
    })

    return () => {
      unsubscribe()
      syncReady.current = false
    }
  }, [user])
}
