import { LLMService } from '../types/service'

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LLMResponse {
  content: string
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

export async function callLLM(
  service: LLMService,
  messages: LLMMessage[]
): Promise<LLMResponse> {
  // Use IPC to call Main Process which avoids CORS issues
  return window.electronAPI.callLLM(service, messages)
}
