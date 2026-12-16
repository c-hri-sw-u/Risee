import { supabase } from '../lib/supabase'
import { HistoryEntry } from '../store/useHistoryStore'

interface RemoteEntry {
  id: string
  user_id: string
  process_id: string
  input: string
  output: string
  input_language: string | null
  output_language: string | null
  created_at: number
  deleted_at: number | null
  updated_at: number
}

function toRemote(entry: HistoryEntry, userId: string): RemoteEntry {
  return {
    id: entry.id,
    user_id: userId,
    process_id: entry.processId,
    input: entry.input,
    output: entry.output,
    input_language: entry.inputLanguage ?? null,
    output_language: entry.outputLanguage ?? null,
    created_at: entry.createdAt,
    deleted_at: entry.deletedAt ?? null,
    updated_at: Date.now()
  }
}

function toLocal(remote: RemoteEntry): HistoryEntry {
  return {
    id: remote.id,
    processId: remote.process_id,
    input: remote.input,
    output: remote.output,
    inputLanguage: remote.input_language ?? undefined,
    outputLanguage: remote.output_language ?? undefined,
    createdAt: remote.created_at,
    deletedAt: remote.deleted_at ?? undefined
  }
}

export async function fetchRemoteHistory(): Promise<HistoryEntry[]> {
  const { data, error } = await supabase
    .from('history_entries')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[HistorySync] Fetch error:', error)
    return []
  }

  return (data as RemoteEntry[]).map(toLocal)
}

export async function upsertEntries(entries: HistoryEntry[], userId: string): Promise<void> {
  const rows = entries.map((e) => toRemote(e, userId))
  const { error } = await supabase.from('history_entries').upsert(rows, { onConflict: 'id' })
  if (error) console.error('[HistorySync] Upsert error:', error)
}

export async function deleteEntries(ids: string[]): Promise<void> {
  const { error } = await supabase.from('history_entries').delete().in('id', ids)
  if (error) console.error('[HistorySync] Delete error:', error)
}
