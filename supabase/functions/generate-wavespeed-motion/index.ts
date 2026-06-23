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

/**
 * MONEDERO UNIFICADO web ↔ app: `profiles.credits` = créditos.
 * 1 crédito = 0,0195657 USD. Preus EUR: Motion 0,084/s · Kling 0,095/s (so: 0,14/s).
 * 1 USD = 0,87 EUR.
 */
const CREDIT_USD = 0.0195657

function motionCostCents(durationSeconds: number): number {
    const s = Math.max(1, Math.ceil(Number(durationSeconds) || 1))
    return Math.max(1, s * 5)
}

function klingV3CostCents(durationSeconds: number, withSound: boolean = false): number {
    const s = Math.max(1, Math.ceil(Number(durationSeconds) || 1))
    const usdPerSec = withSound ? (0.14 * 1.18) : (0.095 * 1.18)
    return Math.max(1, Math.ceil((s * usdPerSec) / CREDIT_USD))
}

const POLL_INTERVAL_MS = 5000
const MAX_ATTEMPTS = 120 // 10 minutes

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
        if (status === 'failed') {
            const msg = j.data?.error || j.error || 'Generation failed'
            throw new Error(msg)
        }
    }
    throw new Error('Timeout waiting for Kling motion generation')
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

    try {
        // 1. Auth
        const authHeader = req.headers.get('Authorization')
        if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        const { data: { user }, error: authErr } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))
        if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

        // Rate Limiting: Max 5 requests per 60 seconds
        const { data: isAllowed, error: rateErr } = await supabase.rpc('check_rate_limit', {
            p_user_id: user.id,
            p_limit: 5,
            p_window_seconds: 60
        })
        if (rateErr) console.error('Rate limit check error:', rateErr)
        if (isAllowed === false) return json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' }, 429)

        // 2. Parse & validate
        let body: any
        try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

        const {
            type = 'motion',
            imageUrl,
            videoUrl,
            prompt,
            characterOrientation,
            character_orientation,
            videoFormat = '9:16',
            cost: costFromClient,
            durationSeconds: durationFromBody,
            duration: klingDurationBody,
            isAsync = false
        } = body ?? {}
        console.log(`[generate-wavespeed-motion] Request for ${type} (isAsync: ${isAsync})`)
        console.log(`[generate-wavespeed-motion] Prompt: ${prompt?.slice(0, 100)}...`)
        const co = character_orientation || characterOrientation || 'image'

        // motion: imageUrl + videoUrl obligatoris. kling_v3: imageUrl opcional (text-to-video)
        if (type === 'motion') {
            if (!isValidUrl(imageUrl)) return json({ error: 'Invalid or missing imageUrl for motion' }, 400)
            if (!isValidUrl(videoUrl)) return json({ error: 'Invalid or missing videoUrl for motion' }, 400)
        } else if (type === 'kling_video' || type === 'kling_v3') {
            // imageUrl és opcional: si no hi és, és text-to-video
            if (imageUrl && !isValidUrl(imageUrl)) return json({ error: 'Invalid imageUrl for kling_v3' }, 400)
        }

        const safePrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 1000) : ''
        const safeOrientation = co === 'video' ? 'video' : 'image'

        let creditCost = 9
        if (type === 'motion') {
            if (typeof costFromClient === 'number' && costFromClient > 0) {
                creditCost = Math.round(costFromClient)
            } else {
                const ds = Number(durationFromBody)
                if (Number.isFinite(ds) && ds > 0) {
                    creditCost = motionCostCents(ds)
                } else {
                    creditCost = motionCostCents(1)
                }
            }
        } else if (type === 'kling_video' || type === 'kling_v3') {
            if (typeof costFromClient === 'number' && costFromClient > 0) {
                creditCost = Math.round(costFromClient)
            } else {
                const d = Number(klingDurationBody ?? body?.duration ?? 5)
                const withSound = body?.with_audio === true
                creditCost = klingV3CostCents(Number.isFinite(d) ? d : 5, withSound)
            }
        }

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

        // 4. Submit
        let apiUrl = ''
        let payload: any = {}

        if (type === 'motion') {
            apiUrl = 'https://api.wavespeed.ai/api/v3/kwaivgi/kling-v2.6-std/motion-control'
            payload = {
                image: imageUrl,
                video: videoUrl,
                character_orientation: safeOrientation,
                prompt: safePrompt,
                keep_original_sound: true,
                duration: Math.max(3, Math.min(30, Math.round(Number(durationFromBody) || 5))),
            }
        } else if (type === 'kling_video' || type === 'kling_v3') {
            // Kling 3.0 Standard Image-to-Video (imageUrl opcional per text-to-video)
            apiUrl = 'https://api.wavespeed.ai/api/v3/kwaivgi/kling-v3.0-std/image-to-video'
            payload = {
                prompt: safePrompt,
                aspect_ratio: body.aspect_ratio || '9:16',
                cfg_scale: Math.min(1, Number(body.cfg_scale ?? 0.5)),
                duration: body.duration ?? 5,
                with_audio: body.with_audio === true,
                sound: body.with_audio === true,
                element_list: body.element_list ?? [],
                multi_prompt: body.multi_prompt ?? [],
            }
            // Afegir imatge només si existeix (sense imatge = text-to-video)
            if (isValidUrl(imageUrl)) payload.image = imageUrl
        } else {
            return json({ error: 'Invalid generation type' }, 400)
        }

        let submitRes: Response | null = null
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const ctrl = new AbortController()
                const tid = setTimeout(() => ctrl.abort(), 30000)
                submitRes = await fetch(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
                    body: JSON.stringify(payload),
                    signal: ctrl.signal,
                })
                clearTimeout(tid)
                break
            } catch (e: any) {
                if (attempt < 2) await new Promise(r => setTimeout(r, 3000))
                else throw new Error(`Could not reach Wavespeed after 3 attempts: ${e.message}`)
            }
        }

        if (!submitRes) return json({ error: 'Failed to reach Wavespeed' }, 502)

        let submitJson: any
        try { submitJson = await submitRes.json() } catch { return json({ error: 'Invalid response from Wavespeed' }, 502) }

        if (!submitRes.ok || (submitJson.code && submitJson.code !== 200)) {
            return json({ error: submitJson.message || submitJson.error || 'Kling submit failed' }, 502)
        }

        const requestId = submitJson.data?.id || submitJson.id
        const pollUrl = submitJson.data?.urls?.get ?? `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`
        if (!requestId) return json({ error: 'No request ID from Kling' }, 502)

        // Return immediately if async mode requested (client does polling)
        if (isAsync) {
            console.log(`[generate-wavespeed-motion] Async mode: returning requestId ${requestId}`)
            // Descomptar crèdits al submit
            await supabase.rpc('add_credits', { user_uuid: user.id, amount: -creditCost, tx_platform: 'app' })
            return json({ requestId, pollUrl, wavespeedApiKey: apiKey, creditCost, status: 'pending' })
        }

        // 5. Poll
        const outputs = await pollWavespeed(pollUrl, apiKey)

        const out = outputs[0]
        const videoResult = typeof out === 'string' ? out : (out?.url || out?.video || out?.video_url)
        if (!videoResult) return json({ error: 'No video URL in Kling outputs' }, 502)

        // 6. Deduct credits
        await supabase.rpc('add_credits', { user_uuid: user.id, amount: -creditCost, tx_platform: 'app' })

        return json({ videoUrl: videoResult })

    } catch (err: any) {
        console.error('[generate-wavespeed-motion]', err?.message)
        return json({ error: err?.message || 'Internal server error' }, 500)
    }
})
