import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
}

function isValidUrl(s: unknown): boolean {
    if (typeof s !== 'string') return false;
    const trimmed = s.trim();
    if (trimmed.length === 0 || trimmed.length > 2048) return false;
    try {
        const u = new URL(trimmed);
        return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
        return false;
    }
}

function sanitizeUrl(s: unknown): string | null {
    if (!isValidUrl(s)) return null;
    return (s as string).trim();
}

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: CORS })
}

const POLL_INTERVAL_MS = 5000
const MAX_ATTEMPTS = 120 // 10 minutes

async function pollWavespeed(pollUrl: string, apiKey: string): Promise<string[]> {
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))

        const res = await fetch(pollUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
        const text = await res.text()
        let j: any
        try { j = JSON.parse(text) } catch { continue }

        const status = j.data?.status || j.status
        if (status === 'completed' || status === 'succeeded') {
            const outputs = j.data?.outputs || j.outputs
            if (outputs?.length > 0) return outputs
            continue
        }
        if (status === 'failed') {
            throw new Error(j.data?.error || j.error || 'Wavespeed generation failed')
        }
    }
    throw new Error('Timeout waiting for Wavespeed generation')
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

    try {
        // 1. Auth
        const authHeader = req.headers.get('Authorization') || req.headers.get('authorization')
        if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

        const token = authHeader.replace(/^Bearer\s+/i, '')
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        const { data: { user }, error: authErr } = await supabase.auth.getUser(token)
        if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

        // Rate Limiting: Max 5 requests per 60 seconds
        const { data: isAllowed, error: rateErr } = await supabase.rpc('check_rate_limit', {
            p_user_id: user.id,
            p_limit: 5,
            p_window_seconds: 60
        })
        if (rateErr) console.error('Rate limit check error:', rateErr)
        if (isAllowed === false) return json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' }, 429)

        // 2. Parse & validate body
        let body: any
        try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

        const { imageUrl } = body ?? {}
        const safeImageUrl = sanitizeUrl(imageUrl)
        if (!safeImageUrl) return json({ error: 'Invalid or missing imageUrl (must be http/https URL, max 2048 chars)' }, 400)

        /** Créditos (monedero unificado web↔app): CREDITS_PER_MULTISHOT_GEN. */
        const CREDIT_COST = 5

        // 3. Check credits
        const { data: profile } = await supabase
            .from('profiles')
            .select('credits')
            .eq('id', user.id)
            .single()

        if (!profile || profile.credits < CREDIT_COST) {
            return json({ error: `Insufficient credits. Need ${CREDIT_COST}, have ${profile?.credits ?? 0}.` }, 402)
        }

        const apiKey = Deno.env.get('WAVESPEED_API_KEY') ?? ''
        if (!apiKey) return json({ error: 'Server misconfiguration: missing WAVESPEED_API_KEY' }, 500)

        // 4. Submit to Wavespeed
        const submitRes = await fetch('https://api.wavespeed.ai/api/v3/kwaivgi/kling-v1/ai-multi-shot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ enable_base64_output: false, image: safeImageUrl }),
        })

        const submitText = await submitRes.text()
        let submitJson: any
        try { submitJson = JSON.parse(submitText) } catch { return json({ error: `Invalid response from Wavespeed: ${submitText.slice(0, 100)}` }, 502) }

        if (!submitRes.ok || (submitJson.code && submitJson.code !== 200)) {
            return json({ error: submitJson.message || submitJson.error || 'Wavespeed submit failed' }, 502)
        }

        const requestId = submitJson.data?.id || submitJson.id
        const pollUrl = submitJson.data?.urls?.get ?? `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`

        if (!requestId) return json({ error: 'No request ID from Wavespeed' }, 502)

        // 5. Poll
        const outputs = await pollWavespeed(pollUrl, apiKey)

        // 6. Deduct credits after success
        await supabase.rpc('add_credits', { user_uuid: user.id, amount: -CREDIT_COST })

        return json({ outputs })

    } catch (err: any) {
        console.error('[generate-wavespeed-multishot] CRITICAL ERROR:', err)
        return json({ error: err?.message || 'Internal server error', details: err?.stack }, 500)
    }
})
