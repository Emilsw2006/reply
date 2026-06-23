import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getToken } from 'https://deno.land/x/google_jwt_sa@v0.2.5/mod.ts'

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

/** Download a remote URL and return { base64, mimeType } */
async function urlToBase64(url: string): Promise<{ base64: string; mimeType: string }> {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Failed to download image (${res.status}): ${url.slice(0, 80)}`)
    const buf = await res.arrayBuffer()

    // Chunk-based base64 conversion (avoids stack overflow AND string corruption)
    const bytes = new Uint8Array(buf)
    const CHUNK = 8192
    let binary = ''
    for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + CHUNK, bytes.length)))
    }
    const base64 = btoa(binary)

    const ct = res.headers.get('content-type') || 'image/jpeg'
    const mimeType = ct.split(';')[0].trim() === 'image/heic' ? 'image/jpeg' : ct.split(';')[0].trim()
    return { base64, mimeType }
}

function isQuotaExhausted(status: number, body: string): boolean {
    return status === 429 || body.includes('RESOURCE_EXHAUSTED') || body.includes('quota') || body.includes('exhausted')
}

/** Gemini API (generativelanguage.googleapis.com) - acepta API key. */
async function callGeminiGenerateContent(apiKey: string, model: string, requestBody: unknown): Promise<any> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
    })
    if (!res.ok) {
        const txt = await res.text()
        console.error(`Gemini API Error (${res.status}):`, txt)
        if (isQuotaExhausted(res.status, txt)) {
            const err = new Error(
                'Límite de uso de la API alcanzado. Revisa cuotas/billing en Google Cloud Console (Generative Language API) o espera unos minutos e inténtalo de nuevo.'
            )
            ;(err as any).code = 'RESOURCE_EXHAUSTED'
            throw err
        }
        // Help diagnose common GCP Console misconfigurations without pointing to AI Studio.
        if (res.status === 400 || res.status === 401 || res.status === 403) {
            throw new Error(
                `Gemini API error (${res.status}). Verifica en Google Cloud Console: ` +
                `1) API key correcta, 2) Generative Language API habilitada, 3) restricciones de la key, 4) billing/cuotas. ` +
                `Detalle: ${txt.slice(0, 220)}`
            )
        }
        throw new Error(`Gemini API error (${res.status}): ${txt.slice(0, 300)}`)
    }
    return res.json()
}

/** Vertex AI Gemini con OAuth (consume créditos GCP). Requiere GCP_SERVICE_ACCOUNT_JSON. */
async function callVertexGeminiGenerateContent(
    accessToken: string,
    projectId: string,
    location: string,
    model: string,
    requestBody: unknown
): Promise<any> {
    const url = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:generateContent`
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify(requestBody),
    })
    if (!res.ok) {
        const txt = await res.text()
        console.error(`Vertex AI Gemini Error (${res.status}):`, txt)
        if (isQuotaExhausted(res.status, txt)) {
            const err = new Error('Límite de uso de la API alcanzado. Espera unos minutos e inténtalo de nuevo.')
            ;(err as any).code = 'RESOURCE_EXHAUSTED'
            throw err
        }
        throw new Error(`Vertex AI Gemini error (${res.status}): ${txt.slice(0, 300)}`)
    }
    return res.json()
}

async function getVertexAccessToken(): Promise<string | null> {
    const saJson = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON')
    if (!saJson || saJson.trim().length < 50) return null
    try {
        const token = await getToken(saJson, {
            scope: ['https://www.googleapis.com/auth/cloud-platform'],
        })
        return token?.access_token ?? null
    } catch (e) {
        console.error('[generate-gemini] Failed to get Vertex token:', e)
        return null
    }
}

async function callVertexPredict(apiKey: string, projectId: string, location: string, model: string, requestBody: unknown): Promise<any> {
    const url = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:predict`
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(requestBody),
    })
    if (!res.ok) {
        const txt = await res.text()
        throw new Error(`Vertex AI Imagen error (${res.status}): ${txt.slice(0, 300)}`)
    }
    return res.json()
}

/** Intenta Gemini API; si 429, fallback a Vertex AI (requiere GCP_SERVICE_ACCOUNT_JSON). */
async function callGeminiOrVertex(
    apiKey: string,
    projectId: string,
    location: string,
    model: string,
    requestBody: unknown
): Promise<any> {
    try {
        return await callGeminiGenerateContent(apiKey, model, requestBody)
    } catch (e: any) {
        if (e?.code !== 'RESOURCE_EXHAUSTED') throw e
        const accessToken = await getVertexAccessToken()
        if (!accessToken) throw e
        console.log('[generate-gemini] Gemini quota exhausted, falling back to Vertex AI')
        return await callVertexGeminiGenerateContent(accessToken, projectId, location, model, requestBody)
    }
}

/**
 * Types handled:
 *   generate          → Gemini Nano Banana Pro (text → image)
 *   edit              → Gemini Nano Banana Pro (image + text → image), imageUrl OR imageUrls[]
 *   vertex_generate   → Vertex Imagen 4 Fast (text → image)
 *   vertex_edit       → Vertex Imagen 3 capability (image + text → image)
 *
 * Returns { imageBase64: string, mimeType: string }
 * The client is responsible for uploading the base64 to Supabase Storage.
 */
const VALID_TYPES = ['generate', 'edit', 'vertex_generate', 'vertex_edit']

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

    try {
        // 1. Auth
        const authHeader = req.headers.get('Authorization') || req.headers.get('authorization')
        if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

        const token = authHeader.replace(/^Bearer\s+/i, '')
        const supabaseUrl = Deno.env.get('SUPABASE_URL')
        const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
        if (!supabaseUrl || !serviceKey) {
            console.error('[generate-gemini] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
            return json({ error: 'Server misconfiguration' }, 500)
        }

        const supabase = createClient(supabaseUrl, serviceKey)

        const { data: { user }, error: authErr } = await supabase.auth.getUser(token)
        if (authErr) console.error('[generate-gemini] Auth error:', authErr.message)
        if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

        // Rate Limiting: Max 5 requests per 60 seconds
        const { data: isAllowed, error: rateErr } = await supabase.rpc('check_rate_limit', {
            p_user_id: user.id,
            p_limit: 5,
            p_window_seconds: 60
        })
        if (rateErr) console.error('Rate limit check error:', rateErr)
        if (isAllowed === false) return json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' }, 429)

        // 2. Validate input deeply
        let body: any
        try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

        let { type, prompt, imageUrl, imageUrls } = body ?? {}

        type = sanitizeString(type, 50)
        if (!type || !VALID_TYPES.includes(type)) return json({ error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}` }, 400)

        const safePrompt = sanitizeString(prompt, 5000) // Gemini can take large prompts, but bound to 5k
        if (!safePrompt) return json({ error: 'prompt is required, must be a string, and cannot exceed 5000 characters' }, 400)

        let safeUrls: string[] = []
        if (type === 'edit') {
            if (Array.isArray(imageUrls) && imageUrls.length > 0) {
                if (imageUrls.length > 5) return json({ error: 'imageUrls array too large (max 5)' }, 400)
                for (const u of imageUrls) {
                    const sUrl = sanitizeUrl(u)
                    if (!sUrl) return json({ error: `Invalid URL inside imageUrls: ${String(u).slice(0, 80)}` }, 400)
                    safeUrls.push(sUrl)
                }
            } else if (typeof imageUrl === 'string') {
                const sUrl = sanitizeUrl(imageUrl)
                if (!sUrl) return json({ error: 'Invalid imageUrl (http/https URL max 2048 chars)' }, 400)
                safeUrls.push(sUrl)
            }
            if (safeUrls.length === 0) return json({ error: 'edit requires imageUrl or imageUrls' }, 400)
        }

        let safeVertexImageBase64: string | null = null
        let safeVertexImageMime = 'image/jpeg'
        if (type === 'vertex_edit') {
            const inlineB64 = typeof body?.imageBase64 === 'string' ? body.imageBase64 : null
            const inlineMime = typeof body?.imageMimeType === 'string' ? body.imageMimeType : null
            if (inlineB64 && inlineB64.length > 0) {
                // Inline base64 — validate size (max ~8MB decoded)
                if (inlineB64.length > 11000000) return json({ error: 'Image too large (max 8MB)' }, 400)
                safeVertexImageBase64 = inlineB64
                safeVertexImageMime = (inlineMime || 'image/jpeg').replace(/[^a-z/]/gi, '').slice(0, 50)
            } else {
                // Fallback: URL
                const safeVertexImageUrl = sanitizeUrl(imageUrl)
                if (!safeVertexImageUrl) return json({ error: 'vertex_edit requires imageBase64 or a valid imageUrl' }, 400)
                const { base64, mimeType: mt } = await urlToBase64(safeVertexImageUrl)
                safeVertexImageBase64 = base64
                safeVertexImageMime = mt
            }
        }

        /** Créditos por imagen: 2 (sistema unificado web↔app). 2 × 0,0195657 USD × 0,86 = 0,0337 €. */
        const CREDIT_COST = 2

        // 3. Check credits
        const { data: profile } = await supabase
            .from('profiles')
            .select('credits')
            .eq('id', user.id)
            .single()

        if (!profile || profile.credits < CREDIT_COST) {
            return json({ error: `Insufficient credits. Need ${CREDIT_COST}, have ${profile?.credits ?? 0}.` }, 402)
        }

        const apiKey = Deno.env.get('GOOGLE_CLOUD_API_KEY') ?? ''
        if (!apiKey) return json({ error: 'Server misconfiguration: missing GOOGLE_CLOUD_API_KEY' }, 500)
        const projectId = Deno.env.get('GCP_PROJECT_ID') ?? '1069028278925'
        const location = Deno.env.get('GCP_LOCATION') ?? 'us-central1'
        // generate/edit usan Gemini API (API key). vertex_generate usa Vertex (Imagen).

        let imageBase64: string | null = null
        let mimeType = 'image/jpeg'

        switch (type) {
            case 'generate': {
                const model = 'gemini-2.5-flash-image'
                const requestBody = {
                    contents: [{ parts: [{ text: safePrompt }] }],
                    generationConfig: { responseModalities: ['IMAGE'], temperature: 0.7 },
                }
                const data = await callGeminiOrVertex(apiKey, projectId, location, model, requestBody)
                const candidate = data.candidates?.[0]
                if (candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'RECITATION') {
                    return json({ error: `Generation blocked: ${candidate.finishReason}` }, 400)
                }
                const imagePart = candidate?.content?.parts?.find((p: any) => p.inlineData)
                if (!imagePart?.inlineData) return json({ error: 'No image in Gemini generate response' }, 502)
                imageBase64 = imagePart.inlineData.data
                mimeType = imagePart.inlineData.mimeType || 'image/png'
                break
            }

            case 'edit': {
                const urls: string[] = safeUrls
                const imageParts: any[] = []
                for (const u of urls) {
                    const { base64, mimeType: mt } = await urlToBase64(u)
                    imageParts.push({ inlineData: { mimeType: mt, data: base64 } })
                }

                const requestParts: any[] = [{ text: safePrompt }]
                if (imageParts.length > 1) {
                    requestParts.push({ text: '\n\nI have provided multiple reference images. Please refer to them by their labels below:' })
                }
                for (let i = 0; i < imageParts.length; i++) {
                    if (imageParts.length > 1) requestParts.push({ text: `\nReference Image [${i + 1}]:` })
                    requestParts.push(imageParts[i])
                }

                const model = 'gemini-2.5-flash-image'
                const requestBody = {
                    contents: [{ role: 'user', parts: requestParts }],
                    generationConfig: { responseModalities: ['IMAGE', 'TEXT'], temperature: 0.4 },
                    safetySettings: [
                        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'BLOCK_NONE' },
                    ],
                }

                let data: any
                for (let attempt = 0; attempt < 3; attempt++) {
                    try {
                        data = await callGeminiOrVertex(apiKey, projectId, location, model, requestBody)
                        break
                    } catch (e: any) {
                        if (e?.code === 'RESOURCE_EXHAUSTED') throw e
                        const overloaded = e.message?.includes('503') || e.message?.includes('UNAVAILABLE') || e.message?.includes('Overloaded')
                        if (overloaded && attempt < 2) {
                            await new Promise(r => setTimeout(r, (attempt + 1) * 2000))
                            continue
                        }
                        throw e
                    }
                }

                const candidate = data?.candidates?.[0]
                if (candidate?.finishReason === 'IMAGE_OTHER' || candidate?.finishReason === 'SAFETY') {
                    return json({ error: `Generation blocked: ${candidate.finishReason} — ${candidate.finishMessage || ''}` }, 400)
                }
                const parts = candidate?.content?.parts || []
                const imgPart = parts.find((p: any) => p.inlineData)
                if (!imgPart?.inlineData) {
                    const textPart = parts.find((p: any) => p.text)
                    if (textPart) return json({ error: 'Gemini returned text instead of image: ' + textPart.text.slice(0, 200) }, 502)
                    return json({ error: 'No image in Gemini edit response' }, 502)
                }
                imageBase64 = imgPart.inlineData.data
                mimeType = imgPart.inlineData.mimeType || 'image/jpeg'
                break
            }

            case 'vertex_generate': {
                const imgModel = 'imagen-3.0-generate-001'
                const requestBody = {
                    instances: [{ prompt: safePrompt }],
                    parameters: { sampleCount: 1, aspectRatio: '1:1', personGeneration: 'allow_adult', outputOptions: { mimeType: 'image/jpeg' } },
                }
                const data = await callVertexPredict(apiKey, projectId, location, imgModel, requestBody)
                const prediction = data.predictions?.[0]
                const outputBase64 = prediction?.bytesBase64Encoded || prediction?.image?.bytesBase64Encoded
                if (!outputBase64) return json({ error: 'No image data from Vertex AI' }, 502)
                imageBase64 = outputBase64
                mimeType = 'image/jpeg'
                break
            }

            case 'vertex_edit': {
                const vEditModel = 'gemini-2.5-flash-image'
                const requestBody = {
                    contents: [{
                        role: 'user',
                        parts: [
                            { text: safePrompt },
                            { inlineData: { mimeType: safeVertexImageMime, data: safeVertexImageBase64! } },
                        ],
                    }],
                    generationConfig: { responseModalities: ['IMAGE', 'TEXT'], temperature: 0.4 },
                    safetySettings: [
                        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
                    ],
                }

                let data: any
                for (let attempt = 0; attempt < 3; attempt++) {
                    try {
                        data = await callGeminiOrVertex(apiKey, projectId, location, vEditModel, requestBody)
                        break
                    } catch (e: any) {
                        if (e?.code === 'RESOURCE_EXHAUSTED') throw e
                        const overloaded = e.message?.includes('503') || e.message?.includes('UNAVAILABLE') || e.message?.includes('Overloaded')
                        if (overloaded && attempt < 2) {
                            await new Promise(r => setTimeout(r, (attempt + 1) * 2000))
                            continue
                        }
                        throw e
                    }
                }
                const candidate = data?.candidates?.[0]
                if (candidate?.finishReason === 'IMAGE_OTHER' || candidate?.finishReason === 'SAFETY') {
                    return json({ error: `Generation blocked: ${candidate.finishReason} — ${candidate.finishMessage || ''}` }, 400)
                }
                const parts = candidate?.content?.parts || []
                const imgPart = parts.find((p: any) => p.inlineData)
                if (!imgPart?.inlineData) {
                    const textPart = parts.find((p: any) => p.text)
                    const msg = textPart?.text || JSON.stringify(data).slice(0, 300)
                    return json({ error: `No image in response. Model says: ${msg}` }, 502)
                }
                imageBase64 = imgPart.inlineData.data
                mimeType = imgPart.inlineData.mimeType || 'image/png'
                break
            }
        }

        if (!imageBase64) return json({ error: 'No image generated' }, 500)

        // 4. Deduct credits
        await supabase.rpc('add_credits', { user_uuid: user.id, amount: -CREDIT_COST })

        return json({ imageBase64, mimeType })

    } catch (err: any) {
        console.error('[generate-gemini] CRITICAL ERROR:', err)
        if (err?.code === 'RESOURCE_EXHAUSTED') {
            return json({ error: err.message }, 503)
        }
        return json({ error: err?.message || 'Internal server error', details: err?.stack }, 500)
    }
})
