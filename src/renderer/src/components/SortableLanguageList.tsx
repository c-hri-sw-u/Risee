import { ReactElement } from 'react'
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
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, X } from 'lucide-react'
import { LanguageValue, LANGUAGE_OPTIONS } from '../types/language'
import { clsx } from 'clsx'

interface SortableLanguageItemProps {
  id: string
  language: LanguageValue
  onRemove: (id: string) => void
}

function SortableItem({ id, language, onRemove }: SortableLanguageItemProps): ReactElement {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition
  }

  const label = LANGUAGE_OPTIONS.find((opt) => opt.value === language)?.label || language

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={clsx(
        'flex items-center gap-2 px-2 py-1.5 bg-[var(--st-input-bg)] border border-[var(--st-input-border)] rounded-md backdrop-blur-sm',
        'transition-colors transition-shadow',
        'hover:border-[var(--st-text-muted)] hover:shadow-md',
        'group',
        isDragging && 'shadow-lg z-10 opacity-80 ring-1 ring-[var(--st-sidebar-border)]'
      )}
    >
      <div
        {...attributes}
        {...listeners}
        className={clsx(
          'cursor-grab active:cursor-grabbing select-none',
          'p-0.5 rounded-md',
          'text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)]'
        )}
      >
        <GripVertical className="w-3 h-3" />
      </div>
      <span className="flex-1 font-medium text-xs text-[var(--st-text-primary)]">{label}</span>
      <button
        onClick={() => onRemove(id)}
        className={clsx(
          'p-1 rounded-md',
          'text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)]',
          'opacity-80 hover:opacity-100',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
        )}
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  )
}

interface SortableLanguageListProps {
  languages: LanguageValue[]
  onChange: (languages: LanguageValue[]) => void
}

export const SortableLanguageList = ({
  languages,
  onChange
}: SortableLanguageListProps): ReactElement => {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  )

  const handleDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event

    if (over && active.id !== over.id) {
      const oldIndex = languages.indexOf(active.id as LanguageValue)
      const newIndex = languages.indexOf(over.id as LanguageValue)
      onChange(arrayMove(languages, oldIndex, newIndex))
    }
  }

  const handleRemove = (id: string): void => {
    onChange(languages.filter((lang) => lang !== id))
  }

  if (languages.length === 0) {
    return (
      <div className="text-center py-4 text-xs text-[var(--st-text-muted)] border border-dashed border-[var(--st-input-border)] rounded-xl bg-[var(--st-input-bg)]">
        No target languages selected
      </div>
    )
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={languages} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {languages.map((lang) => (
            <SortableItem key={lang} id={lang} language={lang} onRemove={handleRemove} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
