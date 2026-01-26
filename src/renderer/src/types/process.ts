export interface Process {
  id: string
  name: string
  icon?: string
  prompt: string
  defaultServiceId?: string | null // Optional: if null, use the global active service
  addToHistory: boolean
  isPreset?: boolean
}

export const DEFAULT_PROCESSES: Process[] = [
  {
    id: 'translate',
    name: 'Translate',
    icon: '🔤',
    prompt: 'Translate the following text into the user\'s language. Output only the translated text.',
    addToHistory: true,
    isPreset: true
  },
  {
    id: 'summarize',
    name: 'Summarize',
    icon: '🚀',
    prompt: 'Summarize the following text efficiently.',
    addToHistory: true,
    isPreset: true
  },
  {
    id: 'polish',
    name: 'Polish',
    icon: '💅',
    prompt: 'Polish the following text to make it more professional and fluent.',
    addToHistory: true,
    isPreset: true
  }
]
