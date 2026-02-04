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
  error?: {
    message: string
    status?: number
    body?: any
  }
}



export async function callLLM(
  service: LLMService,
  messages: LLMMessage[],
  signal?: AbortSignal
): Promise<LLMResponse> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  const url = `${supabaseUrl}/functions/v1/chat`

  if (!supabaseUrl || !anonKey) {
    console.error('Missing Supabase URL or Anon Key')
    return {
      content: '',
      error: { message: 'Missing Supabase Configuration' }
    }
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${anonKey}`,
        'apikey': anonKey
      },
      body: JSON.stringify({
        messages,
        model: service.model,
        provider: service.provider
      }),
      signal
    })

    if (!res.ok) {
      const text = await res.text()
      try {
        const jsonError = JSON.parse(text)
        return {
          content: '',
          error: {
            message: jsonError.error?.message || jsonError.message || `Error ${res.status}: ${text}`
          }
        }
      } catch (e) {
        return {
          content: '',
          error: { message: `Error ${res.status}: ${text}` }
        }
      }
    }

    const data = await res.json()
    const content = data.choices?.[0]?.message?.content || data.content || ''

    return {
      content,
      usage: data.usage
    }

  } catch (err: any) {
    console.error('LLM Request Failed:', err)
    return {
      content: '',
      error: {
        message: err.message || 'Network Request Failed'
      }
    }
  }
}

