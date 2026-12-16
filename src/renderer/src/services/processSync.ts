import { supabase } from '../lib/supabase'
import { Process, DEFAULT_PROCESSES } from '../types/process'

const DEFAULT_MAP = new Map(DEFAULT_PROCESSES.map((p) => [p.id, p]))

/** Returns true if this process differs from its default (or is fully custom) */
export function isModified(process: Process): boolean {
  if (!process.isPreset) return true
  const def = DEFAULT_MAP.get(process.id)
  if (!def) return true
  return (
    process.prompt !== def.prompt ||
    process.name !== def.name ||
    process.icon !== def.icon ||
    process.addToHistory !== def.addToHistory ||
    (process.defaultServiceId ?? null) !== (def.defaultServiceId ?? null)
  )
}

interface RemoteProcess {
  id: string
  user_id: string
  name: string
  icon: string | null
  prompt: string
  default_service_id: string | null
  add_to_history: boolean
  is_preset: boolean
  updated_at: number
}

function toRemote(p: Process, userId: string): RemoteProcess {
  return {
    id: p.id,
    user_id: userId,
    name: p.name,
    icon: p.icon ?? null,
    prompt: p.prompt,
    default_service_id: p.defaultServiceId ?? null,
    add_to_history: p.addToHistory,
    is_preset: p.isPreset ?? false,
    updated_at: Date.now()
  }
}

function toLocal(r: RemoteProcess): Process {
  return {
    id: r.id,
    name: r.name,
    icon: r.icon ?? undefined,
    prompt: r.prompt,
    defaultServiceId: r.default_service_id ?? null,
    addToHistory: r.add_to_history,
    isPreset: r.is_preset
  }
}

export async function fetchRemoteProcesses(): Promise<Process[]> {
  const { data, error } = await supabase.from('processes').select('*')
  if (error) {
    console.error('[ProcessSync] Fetch error:', error)
    return []
  }
  return (data as RemoteProcess[]).map(toLocal)
}

export async function upsertProcesses(processes: Process[], userId: string): Promise<void> {
  const rows = processes.map((p) => toRemote(p, userId))
  const { error } = await supabase
    .from('processes')
    .upsert(rows, { onConflict: 'id,user_id' })
  if (error) console.error('[ProcessSync] Upsert error:', error)
}

export async function deleteProcesses(ids: string[]): Promise<void> {
  const { error } = await supabase.from('processes').delete().in('id', ids)
  if (error) console.error('[ProcessSync] Delete error:', error)
}
