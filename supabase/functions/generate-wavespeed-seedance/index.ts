import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
}

function isValidUrl(s: unknown): boolean {
    if (typeof s !== 'string') return false
    const t = s.trim()
    if (t.length === 0 || t.length > 2048) return false
    try {
        const u = new URL(t)
        return u.protocol === 'http:' || u.protocol === 'https:'
    } catch { return false }
}

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: CORS })
}

// ── Cost en CRÉDITOS (monedero unificado web ↔ app) ──────────────────────────
// 1 crédito = 0,0195657 USD internos (igual que la web). Convertim el cost USD
// de Seedance a crèdits perquè el saldo es comparteixi amb la web.
function seedanceCostCents(duration: number, resolution: string): number {
    const inputSecs = Math.max(3, Math.min(15, Number(duration) || 5))
    const usdPerSecByRes: Record<string, number> = {
        '480p': 0.181 * 1.18,
        '720p': 0.362 * 1.18,
        '1080p': 0.80 * 1.18,
    }
    const perSec = usdPerSecByRes[resolution] ?? usdPerSecByRes['720p']
    return Math.ceil((inputSecs * perSec) / 0.0195657)
}

// ── Polling ───────────────────────────────────────────────────────────────────
// Polling eliminat — ara el client fa el polling per evitar timeout de Supabase Edge Functions

// ── Handler ───────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

    try {
        // 1. Auth — JWT de Supabase obligatori
        const authHeader = req.headers.get('Authorization') || req.headers.get('authorization')
        if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

        const token = authHeader.replace(/^Bearer\s+/i, '')
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        const { data: { user }, error: authErr } = await supabase.auth.getUser(token)
        if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

        // 2. Rate limit — màx 3 generacions Seedance per minut per usuari
        const { data: allowed } = await supabase.rpc('check_rate_limit', {
            p_user_id: user.id,
            p_limit: 3,
            p_window_seconds: 60,
        })
        if (allowed === false) {
            return json({ error: 'Rate limit exceeded. Max 3 Seedance requests per minute.' }, 429)
        }

        // 3. Parse & validar body
        let body: any
        try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

        const { prompt, imageUrls, videoUrl, format, quality, duration } = body ?? {}

        // Prompt obligatori
        if (typeof prompt !== 'string' || prompt.trim().length === 0) {
            return json({ error: 'prompt is required' }, 400)
        }
        const safePrompt = prompt.trim().slice(0, 1000)

        // imageUrls: màxim 10, totes han de ser URLs vàlides (pot ser 0 si hi ha vídeo)
        const rawUrls = Array.isArray(imageUrls) ? imageUrls : []
        if (rawUrls.length > 10) return json({ error: 'Maximum 10 images allowed' }, 400)
        const safeImageUrls: string[] = []
        for (const u of rawUrls) {
            if (!isValidUrl(u)) return json({ error: `Invalid URL in imageUrls: ${String(u).slice(0, 80)}` }, 400)
            safeImageUrls.push((u as string).trim())
        }

        // videoUrl OBLIGATORI (video-edit el necessita)
        let safeVideoUrl: string | null = null
        if (videoUrl) {
            if (!isValidUrl(videoUrl)) return json({ error: 'Invalid videoUrl' }, 400)
            safeVideoUrl = (videoUrl as string).trim()
        }
        if (!safeVideoUrl) {
            return json({ error: 'A reference video is required for Marketing Studio' }, 400)
        }

        // format: whitelist
        const VALID_FORMATS = ['9:16', '1:1', '16:9']
        const safeFormat = VALID_FORMATS.includes(format) ? (format as string) : null

        // quality: whitelist
        const VALID_QUALITIES = ['480p', '720p', '1080p']
        const safeQuality = VALID_QUALITIES.includes(quality) ? (quality as string) : '720p'

        // duration: 3–15 segons
        const safeDuration = typeof duration === 'number' && duration >= 3 && duration <= 15
            ? Math.round(duration) : 5

        // 4. Calcular cost servidor (no confiar en el client)
        const creditCost = seedanceCostCents(safeDuration, safeQuality)

        // 5. Verificar crèdits
        const { data: profile } = await supabase
            .from('profiles')
            .select('credits')
            .eq('id', user.id)
            .single()

        if (!profile || profile.credits < creditCost) {
            return json({
                error: `Insufficient credits. Need ${creditCost.toFixed(2)} cents, have ${profile?.credits ?? 0}.`
            }, 402)
        }

        const apiKey = Deno.env.get('WAVESPEED_API_KEY') ?? ''
        if (!apiKey) return json({ error: 'Server misconfiguration: missing WAVESPEED_API_KEY' }, 500)

        // 6. Construir payload per Seedance 2.0
        const payload: Record<string, unknown> = {
            prompt: safePrompt,
            duration: safeDuration,
        }

        // Sempre afegir imatges si n'hi ha (producte, avatar, adjuntes)
        if (safeImageUrls.length > 0) {
            payload.images = safeImageUrls
            payload.image = safeImageUrls[0]
            payload.image_url = safeImageUrls[0]
            payload.image_urls = safeImageUrls
            payload.ref_images = safeImageUrls
            payload.reference_images = safeImageUrls
        }

        // Triar endpoint segons si hi ha imatges de referència o no
        // video-edit: només vídeo + prompt (sense imatges)
        // image-to-video: imatges de referència + vídeo + prompt
        const hasRefImages = safeImageUrls.length > 0
        const API_URL = hasRefImages
            ? 'https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/image-to-video'
            : 'https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/video-edit'

        if (safeVideoUrl) {
            payload.video = safeVideoUrl
            payload.video_url = safeVideoUrl
        }

        if (safeFormat) payload.aspect_ratio = safeFormat
        payload.resolution = safeQuality

        console.log(`[seedance] endpoint=${hasRefImages ? 'image-to-video' : 'video-edit'} images=${safeImageUrls.length}`)

        console.log(`[seedance] user=${user.id} quality=${safeQuality} dur=${safeDuration}s cost=${creditCost}¢`)
        console.log(`[seedance] images=${safeImageUrls.length} hasVideo=${!!safeVideoUrl} url=${API_URL}`)
        console.log(`[seedance] imageUrls=${JSON.stringify(safeImageUrls)}`)
        console.log(`[seedance] videoUrl=${safeVideoUrl}`)
        console.log(`[seedance] FULL PAYLOAD=${JSON.stringify(payload)}`)

        // 7. Submit a Wavespeed (amb 3 reintents de xarxa) — NO polling aquí
        let submitRes: Response | null = null
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const ctrl = new AbortController()
                const tid = setTimeout(() => ctrl.abort(), 30_000)
                submitRes = await fetch(API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
                    body: JSON.stringify(payload),
                    signal: ctrl.signal,
                })
                clearTimeout(tid)
                break
            } catch (e: any) {
                console.warn(`[seedance] Submit attempt ${attempt + 1} failed: ${e.message}`)
                if (attempt < 2) await new Promise(r => setTimeout(r, 3_000))
                else throw new Error(`Could not reach Wavespeed after 3 attempts: ${e.message}`)
            }
        }

        if (!submitRes) return json({ error: 'Failed to reach Wavespeed Seedance' }, 502)

        let submitJson: any
        try { submitJson = await submitRes.json() } catch {
            return json({ error: 'Invalid JSON response from Wavespeed Seedance' }, 502)
        }

        if (!submitRes.ok || (submitJson.code && submitJson.code !== 200)) {
            console.error('[seedance] Submit error:', JSON.stringify(submitJson).slice(0, 300))
            return json({ error: submitJson.message || submitJson.error || 'Seedance submit failed' }, 502)
        }

        const requestId = submitJson.data?.id || submitJson.id
        const pollUrl = submitJson.data?.urls?.get ??
            `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`
        if (!requestId) return json({ error: 'No request ID from Seedance' }, 502)

        console.log(`[seedance] ✓ Submitted. requestId=${requestId} pollUrl=${pollUrl}`)

        // 8. Descomptar crèdits al submit (no esperar resultat)
        await supabase.rpc('add_credits', { user_uuid: user.id, amount: -creditCost, tx_platform: 'app' })

        // 9. Retornar pollUrl i apiKey al client perquè faci polling
        return json({ requestId, pollUrl, wavespeedApiKey: apiKey, creditCost })

    } catch (err: any) {
        console.error('[seedance] CRITICAL:', err?.message)
        return json({ error: err?.message || 'Internal server error' }, 500)
    }
})
