import { useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useProcessStore } from '../store/useProcessStore'
import { Process } from '../types/process'
import {
  fetchRemoteProcesses,
  upsertProcesses,
  deleteProcesses,
  isModified
} from '../services/processSync'

export function useProcessSync() {
  const { user } = useAuth()
  const syncReady = useRef(false)

  useEffect(() => {
    if (!user) {
      syncReady.current = false
      return
    }

    const initialSync = async () => {
      const remoteProcesses = await fetchRemoteProcesses()
      const localProcesses = useProcessStore.getState().processes

      const localMap = new Map(localProcesses.map((p) => [p.id, p]))
      const remoteMap = new Map(remoteProcesses.map((p) => [p.id, p]))

      // Merge remote into local: remote wins for modified presets and custom processes
      const merged = localProcesses.map((local) => {
        const remote = remoteMap.get(local.id)
        return remote ?? local
      })

      // Remote-only processes (custom processes from another device)
      for (const [id, remote] of remoteMap) {
        if (!localMap.has(id)) {
          merged.push(remote)
        }
      }

      useProcessStore.setState({ processes: merged })

      // Push local modified processes that aren't on remote yet
      const toAddRemotely: Process[] = []
      for (const local of localProcesses) {
        if (isModified(local) && !remoteMap.has(local.id)) {
          toAddRemotely.push(local)
        }
      }
      if (toAddRemotely.length > 0) {
        await upsertProcesses(toAddRemotely, user.id)
      }

      syncReady.current = true
    }

    initialSync()

    let prevProcesses = useProcessStore.getState().processes

    const unsubscribe = useProcessStore.subscribe(async (state) => {
      if (!syncReady.current) return

      const currProcesses = state.processes
      if (currProcesses === prevProcesses) return

      const prevMap = new Map(prevProcesses.map((p) => [p.id, p]))
      const currMap = new Map(currProcesses.map((p) => [p.id, p]))

      // Upsert changed or new processes (only if modified from default)
      const toUpsert: Process[] = []
      for (const [id, process] of currMap) {
        if (prevMap.get(id) !== process && isModified(process)) {
          toUpsert.push(process)
        }
      }

      // Delete removed custom processes
      const toDelete: string[] = []
      for (const [id, prev] of prevMap) {
        if (!currMap.has(id) && !prev.isPreset) {
          toDelete.push(id)
        }
      }

      prevProcesses = currProcesses

      if (toUpsert.length > 0) await upsertProcesses(toUpsert, user.id)
      if (toDelete.length > 0) await deleteProcesses(toDelete)
    })

    return () => {
      unsubscribe()
      syncReady.current = false
    }
  }, [user])
}
