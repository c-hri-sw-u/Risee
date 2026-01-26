import { useRef, useState, type ReactElement, type MouseEvent } from 'react'
import { Plus, Trash2, Edit2, ToolCase, GripVertical } from 'lucide-react'
import { useProcessStore } from '../../store/useProcessStore'
import { Process } from '../../types/process'
import { clsx } from 'clsx'
import { IconPicker } from '../../components/IconPicker'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface SortableProcessItemProps {
  process: Process
  onEdit: (process: Process) => void
  onDelete: (processId: string) => void
  onToggleSaveToHistory: (processId: string, nextValue: boolean) => void
  onOpenIconPicker: (processId: string, event: MouseEvent<HTMLButtonElement>) => void
  defaultIcon: string
}

const SortableProcessItem = ({
  process,
  onEdit,
  onDelete,
  onToggleSaveToHistory,
  onOpenIconPicker,
  defaultIcon
}: SortableProcessItemProps): ReactElement => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: process.id
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: isDragging ? 2 : 1,
    position: 'relative' as const
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={clsx(
        'group flex items-start gap-2 px-2 py-2 rounded-md border text-left',
        'transition-all duration-200',
        'bg-[var(--st-input-bg)] border-[var(--st-input-border)] backdrop-blur-sm',
        'hover:border-[var(--st-text-muted)] hover:shadow-md',
        isDragging && 'shadow-lg ring-1 ring-[var(--st-sidebar-border)] opacity-80'
      )}
    >
      {/* Drag Handle */}
      <div
        className={clsx(
          'mt-1.5 p-0.5 rounded-md cursor-grab active:cursor-grabbing select-none shrink-0',
          'text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)]'
        )}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </div>

      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          {/* Icon */}
          <button
            type="button"
            onClick={(event) => onOpenIconPicker(process.id, event)}
            className="shrink-0 w-6 h-6 rounded-md flex items-center justify-center hover:bg-[var(--st-nav-item-bg-hover)] transition-colors"
            title="Pick an icon"
          >
            <span className="text-sm">{process.icon || defaultIcon}</span>
          </button>

          {/* Name & Badges */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-medium text-sm text-[var(--st-text-primary)] truncate">
              {process.name}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {process.isPreset && (
                <span className="text-[10px] px-1.5 py-0.5 bg-[var(--st-badge-bg)] text-[var(--st-text-secondary)] rounded-full font-medium border border-[var(--st-input-border)]">
                  Preset
                </span>
              )}
              <button
                type="button"
                onClick={() => onToggleSaveToHistory(process.id, !(process.addToHistory ?? true))}
                className={clsx(
                  'text-[10px] px-1.5 py-0.5 rounded-full font-medium transition-colors border',
                  process.addToHistory
                    ? 'bg-[var(--st-btn-primary-bg)] text-[var(--st-btn-primary-text)] border-[var(--st-btn-primary-bg)]'
                    : 'bg-[var(--st-badge-bg)] text-[var(--st-text-muted)] border-[var(--st-input-border)] hover:bg-[var(--st-btn-secondary-hover)]'
                )}
                title="Toggle Save to History"
              >
                History
              </button>
            </div>
          </div>
        </div>

        {/* Prompt Preview */}
        {process.prompt && (
          <div className="text-[10px] text-[var(--st-text-secondary)] line-clamp-1 break-all pl-8 opacity-75">
            {process.prompt}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity self-center">
        <button
          onClick={() => onEdit(process)}
          className="p-1.5 text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)] rounded-md transition-colors"
          title="Edit"
        >
          <Edit2 size={13} />
        </button>
        <button
          onClick={() => onDelete(process.id)}
          disabled={process.isPreset}
          className={clsx(
            'p-1.5 rounded-md transition-colors',
            process.isPreset
              ? 'text-[var(--st-text-muted)] cursor-not-allowed opacity-50'
              : 'text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)]'
          )}
          title={process.isPreset ? 'Cannot delete preset process' : 'Delete'}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  )
}

export const ProcessSettings = (): ReactElement => {
  const { processes, addProcess, updateProcess, removeProcess, reorderProcesses } =
    useProcessStore()

  const defaultIcon = '✨'

  const [isEditing, setIsEditing] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const iconPickerAnchorRef = useRef<HTMLButtonElement | null>(null)
  const [iconPickerTarget, setIconPickerTarget] = useState<
    | {
      type: 'process'
      id: string
    }
    | {
      type: 'form'
    }
    | null
  >(null)

  // Form state
  const [formData, setFormData] = useState<Partial<Process>>({})

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  )

  const handleDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event

    if (over && active.id !== over.id) {
      const oldIndex = processes.findIndex((p) => p.id === active.id)
      const newIndex = processes.findIndex((p) => p.id === over.id)
      const newOrder = arrayMove(processes, oldIndex, newIndex)
      reorderProcesses(newOrder.map((p) => p.id))
    }
  }

  const handleToggleSaveToHistory = (processId: string, nextValue: boolean): void => {
    updateProcess(processId, { addToHistory: nextValue })
  }

  const handleAddNew = (): void => {
    setFormData({
      name: 'New Process',
      icon: defaultIcon,
      prompt: '',
      addToHistory: true,
      defaultServiceId: null
    })
    setIsAdding(true)
    setIsEditing(null)
  }

  const handleEdit = (process: Process): void => {
    setFormData({ ...process, defaultServiceId: null })
    setIsEditing(process.id)
    setIsAdding(false)
  }

  const handleSave = (): void => {
    if (isAdding) {
      if (formData.name && formData.prompt) {
        addProcess(formData as Omit<Process, 'id' | 'isPreset'>)
        setIsAdding(false)
      }
    } else if (isEditing) {
      updateProcess(isEditing, formData)
      setIsEditing(null)
    }
  }

  const handleCancel = (): void => {
    setIsAdding(false)
    setIsEditing(null)
    setFormData({})
  }

  const handleDelete = (processId: string): void => {
    if (confirm('Are you sure you want to delete this action?')) {
      removeProcess(processId)
    }
  }

  const openIconPickerForProcess = (
    processId: string,
    event: MouseEvent<HTMLButtonElement>
  ): void => {
    iconPickerAnchorRef.current = event.currentTarget
    setIconPickerTarget({ type: 'process', id: processId })
  }

  const openIconPickerForForm = (event: MouseEvent<HTMLButtonElement>): void => {
    iconPickerAnchorRef.current = event.currentTarget
    setIconPickerTarget({ type: 'form' })
  }

  const handleSelectIcon = (icon: string): void => {
    if (!iconPickerTarget) return
    const nextIcon = icon || defaultIcon
    if (iconPickerTarget.type === 'process') {
      updateProcess(iconPickerTarget.id, { icon: nextIcon })
    } else {
      setFormData({ ...formData, icon: nextIcon })
    }
  }

  const handleClosePicker = (): void => {
    setIconPickerTarget(null)
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2 flex justify-between items-center">
        <h2 className="text-2xl font-bold text-[var(--st-text-primary)]">Action Settings</h2>
        <button
          onClick={handleAddNew}
          disabled={isAdding || isEditing !== null}
          className="flex items-center gap-2 px-2 py-1 rounded-lg text-xs border border-[var(--st-input-border)] bg-[var(--st-input-bg)] hover:bg-[var(--st-card-hover-bg)] shadow-sm text-[var(--st-text-primary)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Plus size={14} />
          Add New Action
        </button>
      </div>

      {/* Add/Edit Form */}
      {(isAdding || isEditing) && (
        <div className="p-4 bg-[var(--st-input-bg)] rounded-md border border-[var(--st-input-border)] space-y-2">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--st-text-primary)]">
                {isAdding ? 'Add Action' : 'Edit Action'}
              </div>
              <div className="text-xs text-[var(--st-text-secondary)] mt-0.5">
                Customize prompt and defaults for this action.
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
              Name
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openIconPickerForForm}
                className="w-6 h-6 rounded-md flex items-center justify-center text-sm hover:bg-[var(--st-nav-item-bg-hover)] transition-colors"
                title="Pick an icon"
              >
                <span className="text-sm">{formData.icon || defaultIcon}</span>
              </button>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-7 px-2 text-xs rounded-md border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none text-[var(--st-input-text)]"
                placeholder="Action Name"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
              Prompt
            </label>
            <textarea
              value={formData.prompt}
              onChange={(e) => setFormData({ ...formData, prompt: e.target.value })}
              className="w-full p-2 text-xs rounded-md border border-[var(--st-input-border)] bg-[var(--st-window-bg)] min-h-[60px] focus:outline-none resize-none text-[var(--st-input-text)]"
              placeholder="Enter the system prompt here..."
            />
          </div>

          <div className="flex items-end">
            <div className="w-full rounded-md border border-[var(--st-input-border)] bg-[var(--st-window-bg)] p-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--st-text-primary)]">
                  Save to History
                </div>
                <div className="text-[10px] text-[var(--st-text-secondary)]">
                  Keep results in history for later.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    addToHistory: !(prev.addToHistory ?? true)
                  }))
                }
                className={clsx(
                  'w-8 h-4 rounded-full p-0.5 transition-colors duration-200 ease-in-out cursor-pointer shrink-0',
                  (formData.addToHistory ?? true)
                    ? 'bg-[var(--st-toggle-bg-on)]'
                    : 'bg-[var(--st-toggle-bg-off)]'
                )}
                title="Toggle Save to History"
              >
                <div
                  className={clsx(
                    'w-3 h-3 rounded-full shadow-sm transform transition-transform duration-200 ease-in-out',
                    (formData.addToHistory ?? true)
                      ? 'translate-x-4 bg-[var(--st-toggle-handle)]'
                      : 'translate-x-0 bg-[var(--st-toggle-handle)]'
                  )}
                />
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={handleCancel}
              className="px-2 py-1 rounded-md text-xs text-[var(--st-text-secondary)] hover:bg-[var(--st-nav-item-bg-hover)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-2 py-1 rounded-md text-xs border border-[var(--st-input-border)] bg-[var(--st-input-bg)] hover:bg-[var(--st-btn-secondary-hover)] text-[var(--st-text-primary)] transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      )}

      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Your Actions</h3>
          <p className="text-xs text-[var(--st-text-secondary)]">
            Actions are custom prompts designed to quickly process text for specific tasks. (e.g. summarize, rephrase, translate, etc.).
          </p>
        </div>
        {processes.length === 0 && !isAdding && (
          <div className="text-center py-8 text-xs text-[var(--st-text-muted)] bg-[var(--st-input-bg)] rounded-xl border border-dashed border-[var(--st-input-border)]">
            No actions configured. Click Add Action to start.
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={processes.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            {processes.map((process) => (
              <SortableProcessItem
                key={process.id}
                process={process}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onToggleSaveToHistory={handleToggleSaveToHistory}
                onOpenIconPicker={openIconPickerForProcess}
                defaultIcon={defaultIcon}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>
      <IconPicker
        isOpen={iconPickerTarget !== null}
        onClose={handleClosePicker}
        onSelectIcon={handleSelectIcon}
        anchorRef={iconPickerAnchorRef}
        defaultIconComponent={<ToolCase size={12} className="text-gray-400" />}
      />
    </div>
  )
}
