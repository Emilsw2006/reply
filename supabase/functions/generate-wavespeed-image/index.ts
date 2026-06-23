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

function sanitizeString(s: unknown, maxLen: number = 2000): string | null {
    if (typeof s !== 'string') return null;
    const trimmed = s.trim();
    if (trimmed.length === 0 || trimmed.length > maxLen) return null;
    return trimmed;
}

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: CORS })
}

const POLL_INTERVAL_MS = 5000
const MAX_ATTEMPTS = 120

async function pollWavespeed(pollUrl: string, apiKey: string): Promise<any[]> {
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))
        const res = await fetch(pollUrl, { headers: { Authorization: `Bearer ${apiKey}` } })
        let j: any
        try { j = await res.json() } catch { continue }
        const status = j.data?.status || j.status
        if (status === 'completed' || status === 'succeeded') {
            const outputs = j.data?.outputs || j.outputs
            if (outputs?.length > 0) return outputs
            continue
        }
        if (status === 'failed') throw new Error(j.data?.error || j.error || 'Wavespeed image generation failed')
    }
    throw new Error('Timeout waiting for Wavespeed image generation')
}

const VALID_TYPES = ['flux_generate', 'flux_edit', 'gemini_multi', 'nano_banana_edit', 'nano_banana_text_to_image', 'gpt_image_2_edit', 'gpt_image_2_text_to_image']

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

        // 2. Validate input
        let body: any
        try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

        // Strict Type & Content Validation
        let { type, prompt, imageUrl, imageUrls } = body ?? {}

        type = sanitizeString(type, 50)
        if (!type || !VALID_TYPES.includes(type)) return json({ error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}` }, 400)

        const safePrompt = sanitizeString(prompt, 2000)
        if (!safePrompt) return json({ error: 'prompt is required, must be a string, and cannot exceed 2000 characters' }, 400)

        // Per-type validation & sanitization
        let safeImageUrl = null
        let safeImageUrls: string[] = []

        if (type === 'flux_edit') {
            safeImageUrl = sanitizeUrl(imageUrl)
            if (!safeImageUrl) return json({ error: 'flux_edit requires a valid imageUrl (http/https URL, max 2048 chars)' }, 400)
        }

        if (type === 'gemini_multi' || type === 'nano_banana_edit' || type === 'gpt_image_2_edit') {
            const rawImageUrls = Array.isArray(imageUrls) ? imageUrls : (imageUrl ? [imageUrl] : [])
            const minImages = (type === 'nano_banana_edit' || type === 'gpt_image_2_edit') ? 1 : 2
            const maxImages = (type === 'nano_banana_edit' || type === 'gpt_image_2_edit') ? 10 : 5
            if (rawImageUrls.length < minImages || rawImageUrls.length > maxImages) {
                return json({ error: `${type} requires imageUrls array with ${minImages}–${maxImages} items` }, 400)
            }
            for (const u of rawImageUrls) {
                const sUrl = sanitizeUrl(u)
                if (!sUrl) return json({ error: `Invalid URL in imageUrls: ${String(u).slice(0, 80)}` }, 400)
                safeImageUrls.push(sUrl)
            }
        }

        const creditMap: Record<string, number> = {
            flux_generate: 4, flux_edit: 4, gemini_multi: 4,
            nano_banana_edit: 4, nano_banana_text_to_image: 4,
            gpt_image_2_edit: 4, gpt_image_2_text_to_image: 4,
        }
        const creditCost = creditMap[type]

        // 3. Check credits
        const { data: profile } = await supabase
            .from('profiles')
            .select('credits')
            .eq('id', user.id)
            .single()

        if (!profile || profile.credits < creditCost) {
            return json({ error: `Insufficient credits. Need ${creditCost}, have ${profile?.credits ?? 0}.` }, 402)
        }

        const apiKey = Deno.env.get('WAVESPEED_API_KEY') ?? ''
        if (!apiKey) return json({ error: 'Server misconfiguration: missing WAVESPEED_API_KEY' }, 500)

        // 4. Build payload & endpoint
        let endpoint = ''
        let payload: any = {}

        if (type === 'flux_generate') {
            endpoint = 'https://api.wavespeed.ai/api/v3/wavespeed-ai/flux-schnell'
            payload = { prompt: safePrompt, aspect_ratio: '3:4', output_format: 'webp' }
        } else if (type === 'flux_edit') {
            endpoint = 'https://api.wavespeed.ai/api/v3/wavespeed-ai/flux-dev'
            payload = { prompt: safePrompt, image: safeImageUrl, aspect_ratio: '3:4', strength: 0.75, enable_base64_output: false }
        } else if (type === 'gemini_multi') {
            endpoint = 'https://api.wavespeed.ai/api/v3/google/gemini-2.5-flash-image/edit'
            payload = { enable_base64_output: false, enable_sync_mode: false, images: safeImageUrls, output_format: 'jpeg', prompt: safePrompt }
        } else if (type === 'nano_banana_edit' || type === 'gpt_image_2_edit') {
            endpoint = 'https://api.wavespeed.ai/api/v3/openai/gpt-image-2/edit'
            payload = { enable_base64_output: false, enable_sync_mode: false, images: safeImageUrls, aspect_ratio: '3:4', output_format: 'png', prompt: safePrompt }
        } else if (type === 'gpt_image_2_text_to_image' || type === 'nano_banana_text_to_image') {
            endpoint = 'https://api.wavespeed.ai/api/v3/openai/gpt-image-2/text-to-image'
            payload = { enable_base64_output: false, enable_sync_mode: false, aspect_ratio: '3:4', output_format: 'png', prompt: safePrompt }
        }

        // 5. Submit
        const submitRes = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify(payload),
        })

        let submitJson: any
        try { submitJson = await submitRes.json() } catch { return json({ error: 'Invalid JSON from Wavespeed' }, 502) }

        if (!submitRes.ok || (submitJson.code && submitJson.code !== 200)) {
            return json({ error: submitJson.message || submitJson.error || 'Wavespeed submit failed' }, 502)
        }

        const requestId = submitJson.data?.id || submitJson.id
        const pollUrl = submitJson.data?.urls?.get ?? `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`
        if (!requestId) return json({ error: 'No request ID from Wavespeed' }, 502)

        // 6. Deduct credits at submit (before polling)
        await supabase.rpc('add_credits', { user_uuid: user.id, amount: -creditCost, tx_platform: 'app' })

        // 7. Return pollUrl + apiKey so client polls (avoids WORKER_RESOURCE_LIMIT)
        return json({ requestId, pollUrl, wavespeedApiKey: apiKey, creditCost })

    } catch (err: any) {
        console.error('[generate-wavespeed-image] CRITICAL ERROR:', err)
        return json({ error: err?.message || 'Internal server error', details: err?.stack }, 500)
    }
})
