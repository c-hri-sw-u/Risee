import { useState, type ReactElement } from 'react'
import { Plus, Trash2, Edit2, Server } from 'lucide-react'
import { useServiceStore } from '../../store/useServiceStore'
import { LLMProvider, LLMService, DEFAULT_SERVICES } from '../../types/service'
import { clsx } from 'clsx'

export const ServiceSettings = (): ReactElement => {
  const { services, activeServiceId, addService, updateService, removeService, setActiveService } =
    useServiceStore()
  const [isEditing, setIsEditing] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)

  // Form state
  const [formData, setFormData] = useState<Partial<LLMService>>({})

  const handleToggleActive = (serviceId: string): void => {
    if (activeServiceId !== serviceId) setActiveService(serviceId)
  }

  const handleAddNew = (): void => {
    setFormData({
      name: 'New Service',
      provider: 'openai',
      model: '',
      apiKey: '',
      baseUrl: ''
    })
    setIsAdding(true)
    setIsEditing(null)
  }

  const handleEdit = (service: LLMService): void => {
    setFormData({
      ...service,
      model: service.model || '',
      baseUrl: service.baseUrl || ''
    })
    setIsEditing(service.id)
    setIsAdding(false)
  }

  const handleSave = (): void => {
    if (isAdding) {
      if (formData.name && formData.provider && formData.apiKey) {
        addService(formData as Omit<LLMService, 'id' | 'isActive'>)
        setIsAdding(false)
      }
    } else if (isEditing) {
      updateService(isEditing, formData)
      setIsEditing(null)
    }
  }

  const handleCancel = (): void => {
    setIsAdding(false)
    setIsEditing(null)
    setFormData({})
  }

  const providers: { value: LLMProvider; label: string }[] = [
    { value: 'openai', label: 'OpenAI' },
    { value: 'claude', label: 'Anthropic Claude' },
    { value: 'gemini', label: 'Google Gemini' },
    { value: 'deepseek', label: 'DeepSeek' },
    { value: 'custom', label: 'Custom (OpenAI Compatible)' }
  ]

  return (
    <div className="space-y-3 max-w-2xl">
      <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2 flex justify-between items-center">
        <h2 className="text-lg font-bold text-[var(--st-text-primary)]">Service Settings</h2>
        <button
          onClick={handleAddNew}
          disabled={isAdding || isEditing !== null}
          className="flex items-center gap-2 px-2 py-1 rounded-lg text-xs border border-[var(--st-input-border)] bg-[var(--st-input-bg)] hover:bg-[var(--st-card-hover-bg)] shadow-sm text-[var(--st-text-primary)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Plus size={14} />
          Add Service
        </button>
      </div>

      {/* Add/Edit Form */}
      {(isAdding || isEditing) && (
        <div className="p-3 bg-[var(--st-input-bg)] rounded-xl border border-[var(--st-input-border)] shadow-sm space-y-2">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--st-text-primary)]">
                {isAdding ? 'Add Service' : 'Edit Service'}
              </div>
              <div className="text-xs text-[var(--st-text-secondary)] mt-0.5">
                Configure provider, model, and credentials.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
                Provider
              </label>
              <select
                value={(formData.provider ?? 'openai') as LLMProvider}
                onChange={(e) => {
                  const provider = e.target.value as LLMProvider
                  const defaults = DEFAULT_SERVICES[provider]
                  setFormData({
                    ...formData,
                    provider,
                    baseUrl: defaults?.baseUrl || '',
                    model: defaults?.model || ''
                  })
                }}
                className="w-full h-8 px-2 text-xs rounded-xl border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none shadow-sm text-[var(--st-input-text)]"
              >
                {providers.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
                Name
              </label>
              <input
                type="text"
                value={formData.name || ''}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-8 px-2 text-xs rounded-xl border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none shadow-sm text-[var(--st-input-text)]"
                placeholder="My Service"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
              API Key
            </label>
            <input
              type="password"
              value={formData.apiKey || ''}
              onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
              className="w-full h-8 px-2 text-xs rounded-xl border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none shadow-sm text-[var(--st-input-text)]"
              placeholder="sk-..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
                Model Name
              </label>
              <input
                type="text"
                value={formData.model || ''}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                className="w-full h-8 px-2 text-xs rounded-xl border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none shadow-sm text-[var(--st-input-text)]"
                placeholder="gpt-4o"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--st-text-secondary)]">
                Base URL (Optional)
              </label>
              <input
                type="text"
                value={formData.baseUrl || ''}
                onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
                className="w-full h-8 px-2 text-xs rounded-xl border border-[var(--st-input-border)] bg-[var(--st-window-bg)] focus:outline-none shadow-sm text-[var(--st-input-text)]"
                placeholder="https://api.example.com/v1"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={handleCancel}
              className="px-2 py-1 rounded-xl text-xs text-[var(--st-text-secondary)] hover:bg-[var(--st-nav-item-bg-hover)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-2 py-1 rounded-xl text-xs border border-[var(--st-input-border)] bg-[var(--st-input-bg)] hover:bg-[var(--st-btn-secondary-hover)] text-[var(--st-text-primary)] shadow-sm transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Service List */}
      <div className="space-y-2">
        {services.length === 0 && !isAdding && (
          <div className="text-center py-8 text-xs text-[var(--st-text-muted)] bg-[var(--st-input-bg)] rounded-xl border border-dashed border-[var(--st-input-border)]">
            No services configured. Click Add Service to start.
          </div>
        )}

        {services.map((service) => (
          <div
            key={service.id}
            className={clsx(
              'p-2 rounded-xl border shadow-sm transition-colors transition-shadow',
              activeServiceId === service.id
                ? 'border-[var(--st-btn-primary-bg)] bg-[var(--st-card-bg)]'
                : 'border-[var(--st-card-border)] bg-[var(--st-input-bg)] hover:border-[var(--st-text-muted)] hover:shadow-md'
            )}
          >
            <div className="flex items-start gap-4">
              <div className="flex gap-3 flex-1 min-w-0">
                <div
                  className={clsx(
                    'p-1.5 rounded-xl h-fit border border-[var(--st-input-border)] bg-[var(--st-window-bg)]'
                  )}
                >
                  <Server size={14} className="text-[var(--st-text-muted)]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium flex items-center gap-2 text-[var(--st-text-primary)]">
                    {service.name}
                    {activeServiceId === service.id && (
                      <span className="text-[10px] px-1.5 py-0.5 bg-[var(--st-btn-primary-bg)] text-[var(--st-btn-primary-text)] rounded-full font-medium">
                        Active
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[var(--st-text-secondary)] truncate">
                    {service.provider} • {service.model || '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleActive(service.id)}
                  className={clsx(
                    'w-9 h-5 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer',
                    activeServiceId === service.id
                      ? 'bg-[var(--st-toggle-bg-on)]'
                      : 'bg-[var(--st-toggle-bg-off)]'
                  )}
                  title={activeServiceId === service.id ? 'Active' : 'Set as Active'}
                >
                  <div
                    className={clsx(
                      'w-3 h-3 rounded-full shadow-sm transform transition-transform duration-200 ease-in-out',
                      activeServiceId === service.id
                        ? 'translate-x-4 bg-[var(--st-toggle-handle)]'
                        : 'translate-x-0 bg-[var(--st-toggle-handle)]'
                    )}
                  />
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleEdit(service)}
                    className="p-1 text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)] rounded-lg transition-colors"
                    title="Edit"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm('Are you sure you want to delete this service?')) {
                        removeService(service.id)
                      }
                    }}
                    className="p-1 text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] hover:bg-[var(--st-nav-item-bg-hover)] rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
