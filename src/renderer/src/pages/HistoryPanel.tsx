import type { CSSProperties, ReactElement } from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Copy, Check, Volume2 } from 'lucide-react'
import { useProcessStore } from '../store/useProcessStore'
import { useHistoryStore, HistoryEntry } from '../store/useHistoryStore'
import { useStoreSync } from '../hooks/useStoreSync'
import { LANGUAGE_OPTIONS, LanguageValue } from '../types/language'
import { useTts } from '../hooks/useTts'
import { CalendarStrip } from '../components/CalendarStrip'
import icon from '../assets/icon.png'


import { Process } from '../types/process'


interface MasonryLayoutProps {
  entries: HistoryEntry[]
  contextMenu: { visible: boolean; entryId: string | null }
  handleContextMenu: (e: React.MouseEvent, entryId: string) => void
  isTrashMode?: boolean
  processes: Process[]
  editingId: string | null
  onEditSave: (id: string, newInput: string, newOutput: string) => void
  onEditCancel: () => void
}

function CopyButton({ text }: { text: string }): ReactElement {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={handleCopy}
      className="p-1 hover:bg-[var(--hp-tool-bg-active)] rounded transition-colors text-[var(--hp-text-tertiary)] hover:text-[var(--hp-text-primary)]"
      title="Copy"
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </button>
  )
}

interface HistoryEntryItemProps {
  entry: HistoryEntry
  contextMenu: { visible: boolean; entryId: string | null }
  handleContextMenu: (e: React.MouseEvent, entryId: string) => void
  isTrashMode?: boolean
  processes: Process[]
  editingId: string | null
  onEditSave: (id: string, newInput: string, newOutput: string) => void
  onEditCancel: () => void
}

function HistoryEntryItem({
  entry,
  contextMenu,
  handleContextMenu,
  isTrashMode,
  processes,
  editingId,
  onEditSave,
  onEditCancel
}: HistoryEntryItemProps): ReactElement {
  const { handlePlayTts } = useTts()
  const isContextMenuActive = contextMenu.visible && contextMenu.entryId === entry.id
  const isEditing = editingId === entry.id
  const [editForm, setEditForm] = useState({ input: '', output: '' })

  useEffect(() => {
    if (isEditing) {
      setEditForm({ input: entry.input, output: entry.output })
    }
  }, [isEditing, entry.input, entry.output])

  const onPlayTts = (e: React.MouseEvent, text: string, language: string | undefined) => {
    e.stopPropagation()
    handlePlayTts(text, (language ?? 'auto') as LanguageValue)
  }

  if (isEditing) {
    return (
      <div
        className="rounded-[30px] border border-[var(--hp-card-active-border)] bg-[var(--hp-card-active-bg)] p-2 relative flex flex-col gap-2"
      >
        <div className="rounded-[24px] border border-[var(--hp-box-border)] bg-[var(--hp-box-bg)] px-4 py-3 text-sm flex flex-col gap-1">
          <div className="text-[var(--hp-text-secondary)] text-xs font-medium">Input</div>
          <textarea
            value={editForm.input}
            onChange={(e) => setEditForm(prev => ({ ...prev, input: e.target.value }))}
            className="w-full bg-transparent outline-none resize-none min-h-[60px] text-[var(--hp-text-primary)]"
            autoFocus
          />
        </div>
        <div className="rounded-[24px] border border-[var(--hp-box-border)] bg-[var(--hp-box-bg)] px-4 py-3 text-sm flex flex-col gap-1">
          <div className="text-[var(--hp-text-secondary)] text-xs font-medium">Output</div>
          <textarea
            value={editForm.output}
            onChange={(e) => setEditForm(prev => ({ ...prev, output: e.target.value }))}
            className="w-full bg-transparent outline-none resize-none min-h-[60px] text-[var(--hp-text-output)]"
          />
        </div>
        <div className="flex justify-end gap-2 px-1">
          <button
            onClick={onEditCancel}
            className="px-3 py-1 text-xs rounded-full border border-[var(--hp-card-border)] hover:bg-[var(--hp-box-bg)] text-[var(--hp-text-secondary)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onEditSave(entry.id, editForm.input, editForm.output)}
            className="px-3 py-1 text-xs rounded-full bg-[var(--hp-tab-active-bg)] text-[var(--hp-tab-active-text)] hover:opacity-90 transition-opacity"
          >
            Save
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      onContextMenu={(e) => handleContextMenu(e, entry.id)}
      className={`rounded-[30px] border p-2 relative transition-colors ${isContextMenuActive
        ? 'border-[var(--hp-card-active-border)] bg-[var(--hp-card-active-bg)]'
        : 'border-[var(--hp-card-border)] hover:border-[var(--hp-card-border-hover)]'
        }`}
    >
      <div className="rounded-[24px] font-medium shadow-[0_0_6px_var(--hp-box-bg)] border border-[var(--hp-box-border)] bg-[var(--hp-box-bg)] px-4 py-3 text-sm text-[var(--hp-text-primary)] whitespace-pre-wrap flex flex-col gap-1 group/input break-words">
        <div className='text-[var(--hp-text-secondary)] text-xs flex items-center justify-between'>
          <div className="flex items-center font-normal">
            {isTrashMode && (
              <span className="mr-1 rounded bg-[var(--hp-tag-bg)] px-1.5 py-0.5 text-[10px] text-[var(--hp-tag-text)]">
                {processes.find((p) => p.id === entry.processId)?.name}
              </span>
            )}
            Input
            {entry.inputLanguage && (
              <span className="ml-1 text-[var(--hp-text-tertiary)]">
                ({LANGUAGE_OPTIONS.find((l) => l.value === entry.inputLanguage)?.label || entry.inputLanguage})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => onPlayTts(e, entry.input, entry.inputLanguage)}
              className="p-1 hover:bg-[var(--hp-tool-bg-active)] rounded transition-colors text-[var(--hp-text-tertiary)] hover:text-[var(--hp-text-primary)]"
              title="Read Aloud"
            >
              <Volume2 size={12} />
            </button>
            <CopyButton text={entry.input} />
          </div>
        </div>
        {entry.input}
      </div>
      <div className="mt-2 rounded-[24px] font-medium shadow-[0_0_6px_var(--hp-box-bg)] border border-[var(--hp-box-border)] bg-[var(--hp-box-bg)] px-4 py-3 text-sm text-[var(--hp-text-output)] whitespace-pre-wrap flex flex-col gap-1 group/output break-words">
        <div className='text-[var(--hp-text-secondary)] text-xs flex items-center justify-between'>
          <div className="flex items-center font-normal">
            {isTrashMode && (
              <span className="mr-1 rounded bg-[var(--hp-tag-bg)] px-1.5 py-0.5 text-[10px] text-[var(--hp-tag-text)]">
                {processes.find((p) => p.id === entry.processId)?.name}
              </span>
            )}
            Output
            {entry.outputLanguage && (
              <span className="ml-1 text-[var(--hp-text-tertiary)]">
                ({LANGUAGE_OPTIONS.find((l) => l.value === entry.outputLanguage)?.label || entry.outputLanguage})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => onPlayTts(e, entry.output, entry.outputLanguage)}
              className="p-1 hover:bg-[var(--hp-tool-bg-active)] rounded transition-colors text-[var(--hp-text-tertiary)] hover:text-[var(--hp-text-primary)]"
              title="Read Aloud"
            >
              <Volume2 size={12} />
            </button>
            <CopyButton text={entry.output} />
          </div>
        </div>
        {entry.output}
      </div>
      {isTrashMode && entry.deletedAt && (
        <div className="mt-1 px-4 text-[10px] text-gray-500/70 font-medium">
          Will be deleted forever in {Math.ceil((entry.deletedAt + 30 * 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000))} days
        </div>
      )}
    </div>
  )
}

function MasonryLayout({
  entries,
  contextMenu,
  handleContextMenu,
  isTrashMode,
  processes,
  editingId,
  onEditSave,
  onEditCancel
}: MasonryLayoutProps): ReactElement {
  const [numColumns, setNumColumns] = useState(3)

  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth
      if (width < 640) setNumColumns(1)
      else if (width < 1280) setNumColumns(2)
      else setNumColumns(3)
    }

    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const columns = useMemo(() => {
    const cols: HistoryEntry[][] = Array.from({ length: numColumns }, () => [])
    entries.forEach((entry, i) => {
      cols[i % numColumns].push(entry)
    })
    return cols
  }, [entries, numColumns])



  return (
    <div className="flex gap-3 max-w-7xl mx-auto items-start">
      {columns.map((colEntries, colIndex) => (
        <div key={colIndex} className="flex-1 space-y-3 min-w-0">
          {colEntries.map((entry) => (
            <HistoryEntryItem
              key={entry.id}
              entry={entry}
              contextMenu={contextMenu}
              handleContextMenu={handleContextMenu}
              isTrashMode={isTrashMode}
              processes={processes}
              editingId={editingId}
              onEditSave={onEditSave}
              onEditCancel={onEditCancel}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export default function HistoryPanel(): ReactElement {
  const { processes } = useProcessStore()
  const historyEntries = useHistoryStore((state) => state.entries)
  const removeEntry = useHistoryStore((state) => state.removeEntry)
  const updateEntry = useHistoryStore((state) => state.updateEntry)
  const restoreEntry = useHistoryStore((state) => state.restoreEntry)
  const deleteForever = useHistoryStore((state) => state.deleteForever)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    visible: boolean
    entryId: string | null
  }>({ x: 0, y: 0, visible: false, entryId: null })
  const contextMenuRef = useRef<HTMLDivElement>(null)
  const historyProcesses = useMemo(() => processes.filter((p) => p.addToHistory), [processes])
  const [activeProcessId, setActiveProcessId] = useState<string | null>(
    historyProcesses[0]?.id ?? null
  )
  const [activeDay, setActiveDay] = useState<Date>(new Date())

  const dragStyle = { WebkitAppRegion: 'drag' } as CSSProperties
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as CSSProperties

  useStoreSync()

  useEffect(() => {
    if (historyProcesses.length === 0) {
      if (activeProcessId !== 'trash') {
        setActiveProcessId(null)
      }
      return
    }
    if (activeProcessId === 'trash') return

    if (!activeProcessId || !historyProcesses.some((p) => p.id === activeProcessId)) {
      setActiveProcessId(historyProcesses[0].id)
    }
  }, [historyProcesses, activeProcessId])

  const activeEntries = useMemo(() => {
    if (!activeProcessId) return []

    // TRASH MODE
    if (activeProcessId === 'trash') {
      return historyEntries.filter((entry) => entry.deletedAt)
    }

    // NORMAL MODE
    const processEntries = historyEntries.filter(
      (entry) => entry.processId === activeProcessId && !entry.deletedAt
    )

    // Filter by activeDay
    const startOfDay = new Date(activeDay)
    startOfDay.setHours(0, 0, 0, 0)
    const endOfDay = new Date(startOfDay)
    endOfDay.setDate(endOfDay.getDate() + 1)

    const dayEntries = processEntries.filter((entry) => {
      const entryTime = entry.createdAt
      return entryTime >= startOfDay.getTime() && entryTime < endOfDay.getTime()
    })

    if (dayEntries.length > 0) {
      return dayEntries
    }

    return processEntries
  }, [historyEntries, activeProcessId, activeDay])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu({ ...contextMenu, visible: false })
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => {
      document.removeEventListener('click', handleClickOutside)
    }
  }, [contextMenu])

  useLayoutEffect(() => {
    if (contextMenu.visible && contextMenuRef.current) {
      const rect = contextMenuRef.current.getBoundingClientRect()
      const { innerWidth, innerHeight } = window
      let { x, y } = contextMenu

      if (x + rect.width > innerWidth) {
        x = innerWidth - rect.width - 8
      }
      if (y + rect.height > innerHeight) {
        y = innerHeight - rect.height - 8
      }

      if (x !== contextMenu.x || y !== contextMenu.y) {
        setContextMenu((prev) => ({ ...prev, x, y }))
      }
    }
  }, [contextMenu])

  const handleContextMenu = (e: React.MouseEvent, entryId: string) => {
    e.preventDefault()
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      visible: true,
      entryId
    })
  }

  const isTrashMode = activeProcessId === 'trash'

  const handleDelete = () => {
    if (contextMenu.entryId) {
      if (isTrashMode) {
        deleteForever(contextMenu.entryId)
      } else {
        removeEntry(contextMenu.entryId)
      }
      setContextMenu({ ...contextMenu, visible: false })
    }
  }

  const handleRestore = () => {
    if (contextMenu.entryId) {
      restoreEntry(contextMenu.entryId)
      setContextMenu({ ...contextMenu, visible: false })
    }
  }

  const handleEdit = () => {
    if (contextMenu.entryId) {
      setEditingId(contextMenu.entryId)
      setContextMenu({ ...contextMenu, visible: false })
    }
  }

  const handleEditSave = (id: string, newInput: string, newOutput: string) => {
    updateEntry(id, { input: newInput, output: newOutput })
    setEditingId(null)
  }

  const handleEditCancel = () => {
    setEditingId(null)
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[var(--hp-bg)] text-[var(--hp-text-primary)] flex flex-col rounded-[20px]">
      {/* Custom Titlebar */}
      <div
        className="h-10 shrink-0 flex items-center px-4 select-none relative"
        style={dragStyle}
      >
        {/* Placeholder for Traffic Lights (standard ~70px on macOS, adjustable) */}
        <div className="w-[70px] shrink-0" />

        {/* Title Content */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2" style={noDragStyle}>
          <img src={icon} alt="Risee" className="w-5 h-5 object-contain titlebar-icon" />
          <span className="text-sm font-medium text-[var(--hp-text-primary)] opacity-90">Risee</span>
        </div>

        <button
          onClick={() => window.electronAPI.openSettingsWindow()}
          className="ml-auto px-2 py-0.5 cursor-pointer rounded-md 
          bg-black/3 hover:bg-black/5 active:bg-black/10 transition-colors
          dark:bg-white/5 dark:hover:bg-white/10 dark:active:bg-white/20
          text-xs font-medium text-[var(--st-nav-item-text)] flex items-center gap-1.5"
          style={noDragStyle}
        >
          <span>Open Settings</span>
          <span className="text-sm">⚙️</span>
        </button>
      </div>

      <div className="flex-1 w-full flex flex-col gap-3 p-0 min-h-0">
        {/* Header content below titlebar */}
        <div className="flex flex-col gap-3 pt-1 shrink-0">
          {/* Process Tabs */}
          <div
            className="flex flex-wrap items-center justify-center gap-2 px-3 mx-auto w-full max-w-[600px]"
          >
            {historyProcesses.length === 0 && (
              <div className="text-xs text-[var(--hp-text-secondary)]">No actions enabled for history.</div>
            )}
            {historyProcesses.map((process) => {
              const isActive = process.id === activeProcessId
              return (
                <button
                  key={process.id}
                  type="button"
                  onClick={() => setActiveProcessId(process.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${isActive
                    ? 'bg-[var(--hp-tab-active-bg)] text-[var(--hp-tab-active-text)] shadow-[0_0_4px_var(--hp-tab-active-bg)]'
                    : 'bg-[var(--hp-tab-inactive-bg)] text-[var(--hp-tab-inactive-text)] shadow-[0_0_4px_var(--hp-tab-inactive-bg)] hover:bg-[var(--hp-tab-hover-bg)] hover:shadow-[0_0_4px_var(--hp-tab-hover-bg)]'
                    }`}
                  style={noDragStyle}
                >
                  <span className="mr-1">{process.icon || '✨'}</span>
                  {process.name}
                </button>
              )
            })}

            {/* Trash Tab */}
            <button
              type="button"
              onClick={() => setActiveProcessId('trash')}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${activeProcessId === 'trash'
                ? 'bg-[var(--hp-tab-active-bg)] text-[var(--hp-tab-active-text)] shadow-[0_0_4px_var(--hp-tab-active-bg)]'
                : 'bg-[var(--hp-tab-inactive-bg)] text-[var(--hp-tab-inactive-text)] shadow-[0_0_4px_var(--hp-tab-inactive-bg)] hover:bg-[var(--hp-tab-hover-bg)] hover:shadow-[0_0_4px_var(--hp-tab-hover-bg)]'
                }`}
              style={noDragStyle}
            >
              <span className="mr-1">🗑️</span>
              Trash
            </button>
          </div>

          {/* Calendar Strip */}
          <CalendarStrip
            activeDay={activeDay}
            onDateSelect={setActiveDay}
            entries={historyEntries.filter(e => e.processId === activeProcessId)}
          />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="mx-auto w-full">
            {activeEntries.length === 0 && (
              <div className="rounded-xl border border-[var(--hp-card-border)] bg-[var(--hp-box-bg)] p-4 text-sm text-[var(--hp-text-secondary)] max-w-[520px] mx-auto">
                No history yet.
              </div>
            )}
            <MasonryLayout
              entries={activeEntries}
              contextMenu={contextMenu}
              handleContextMenu={handleContextMenu}
              isTrashMode={isTrashMode}
              processes={processes}
              editingId={editingId}
              onEditSave={handleEditSave}
              onEditCancel={handleEditCancel}
            />
          </div>
        </div>
      </div>
      {contextMenu.visible && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 min-w-[120px] overflow-hidden rounded-lg border border-[var(--hp-menu-border)] bg-[var(--hp-menu-bg)] p-1 shadow-lg"
          style={{ top: contextMenu.y, left: contextMenu.x }}
        >
          {isTrashMode ? (
            <>
              <button
                onClick={handleRestore}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs text-[var(--hp-text-primary)] hover:bg-[var(--hp-tool-bg-active)]"
              >
                <span className="mr-2">♻️</span>
                Restore
              </button>
              <button
                onClick={handleDelete}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs text-red-400 hover:bg-[var(--hp-tool-bg-active)]"
              >
                <span className="mr-2">❌</span>
                Delete Forever
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleDelete}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs text-[var(--hp-text-primary)] hover:bg-[var(--hp-tool-bg-active)]"
              >
                <span className="mr-2">🗑️</span>
                Delete
              </button>
              <button
                onClick={handleEdit}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs text-[var(--hp-text-primary)] hover:bg-[var(--hp-tool-bg-active)]"
              >
                <span className="mr-2">✏️</span>
                Edit
              </button>
            </>
          )}
        </div>
      )}
    </div >
  )
}
