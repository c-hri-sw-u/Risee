export type LLMProvider = 'openai' | 'claude' | 'gemini' | 'deepseek' | 'custom' | 'openrouter'

export interface LLMService {
  id: string
  name: string
  provider: LLMProvider
  apiKey: string
  baseUrl?: string // For custom endpoints or proxies
  model: string
  isActive: boolean
}

export const OPENROUTER_SERVICE: LLMService = {
  id: 'openrouter-default',
  name: 'OpenRouter',
  provider: 'openrouter',
  apiKey: '',
  baseUrl: 'https://openrouter.ai/api/v1',
  model: '@preset/risee-process',
  isActive: true
}

export const DEFAULT_SERVICES: Partial<Record<LLMProvider, LLMService>> = {
  openai: {
    id: 'openai-default',
    name: 'OpenAI',
    provider: 'openai',
    apiKey: '',
    model: 'gpt-4o',
    isActive: false
  },
  claude: {
    id: 'claude-default',
    name: 'Anthropic Claude',
    provider: 'claude',
    apiKey: '',
    model: 'claude-3-5-sonnet-20240620',
    isActive: false
  },
  gemini: {
    id: 'gemini-default',
    name: 'Google Gemini',
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-1.5-pro',
    isActive: false
  },
  deepseek: {
    id: 'deepseek-default',
    name: 'DeepSeek',
    provider: 'deepseek',
    apiKey: '',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    isActive: false
  },
  openrouter: OPENROUTER_SERVICE
}
