import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const { text, languageCode, voiceName } = await req.json()
        const apiKey = Deno.env.get('GOOGLE_CLOUD_TTS_API_KEY')

        if (!apiKey) {
            throw new Error('Missing Google TTS API Key in Supabase Secrets')
        }

        const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`

        const voice = voiceName ? { languageCode, name: voiceName } : { languageCode }
        const body = JSON.stringify({
            input: { text },
            voice,
            audioConfig: {
                audioEncoding: 'MP3'
            }
        })

        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body
        })

        const data = await res.json()

        return new Response(JSON.stringify(data), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
