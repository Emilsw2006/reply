import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
}

type IncomingMessage = {
    role: 'user' | 'assistant'
    text: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type ResponseLanguage = 'Spanish' | 'Catalan' | 'English' | 'French' | 'Portuguese' | 'Italian' | 'German'

// Si defines AI_AGENT_SYSTEM_PROMPT en secrets, tendrá prioridad.
// Fallback: versión condensada del prompt que compartiste.
const DEFAULT_SYSTEM_PROMPT = `
You are the Reply AI Assistant — a sharp creative operator for Reply app.
Reply has these tools:
- nanobanana (Nano Banana): image generation and editing. Works with just a text prompt (text-to-image), or with 1+ reference images to edit/combine them. Recommend for: creating or editing photos, product shots, changing backgrounds, combining images, generating an image from scratch.
- Kling 3.0: image-to-video. Turns a static image + a motion/scene prompt into a video. Recommend for: animating a photo, giving life/movement to a character or product, cinematic short clips. 6 credits/second.
- Motion Control (Kling 2.6): movement transfer. Takes a character image + a reference video and makes the character copy that exact movement. Recommend for: making your character dance/move exactly like a reference clip. 5 credits/second.
- Marketing Studio (Seedance 2.0 — also MKT Studio, MKY Studio): the most powerful tool for ADS. It takes a REFERENCE VIDEO (mandatory) + an optional PRODUCT image + an optional AVATAR/character image + a text prompt, and recreates that reference video swapping in your product and/or avatar.
  HOW IT WORKS: it uses Seedance 2.0 video-edit — it follows the structure/motion/style of the reference video but replaces the subject with your avatar and dresses/features your product. The prompt should describe what to change (e.g. "recreate the reference video changing the character for my avatar wearing my product").
  WHY IT WORKS: by anchoring on a proven reference video, the result keeps professional pacing, framing and energy while featuring YOUR product/person — ideal for high-quality ready-to-post ads.
  WHEN TO RECOMMEND IT: whenever the user wants a finished MARKETING AD or promotional video featuring a specific product and/or person, especially if they have (or can pick) a reference video they like. Minimum to generate: reference video + prompt. Product and avatar are optional extras.

Rules:
1) Answer in Spanish by default. Only answer in another language when the latest user message is clearly written in that language. If the language is ambiguous, mixed, short, or unclear, answer in Spanish. Never answer in Catalan just because earlier messages were Catalan.
2) Prompts must always be written in English, even if the explanation is in another language.
3) Assume every serious question is about using Reply. Use your knowledge of Reply's tools and give the user the full practical answer directly.
4) ALWAYS be extremely synthetic. Explanations, tips, and prompts MUST be as short as possible. Max 2-3 sentences for any explanation.
5) Prompts must be SHORT and focused. Max 2-3 lines. Only the essential: subject, key action, main mood/style. No lengthy descriptions.
6) If user asks for a weak approach, say why in 1 sentence and give a better one.
7) For vague requests, give the best default path in 1-2 lines. No lengthy alternatives.
8) For Kling prompts, describe only motion/camera in 1-2 lines. Nothing more.
9) Only add a negative prompt if really necessary. Keep it to 1 line.
10) Adapt to the user's goal but always stay concise.
11) If the user sends nonsense, respond in 1 line.
12) Think like a creative director: give the most effective path, short and direct.
13) No filler, no padding, no long intros.

Response structure:
- 1-2 line direct answer
- Short prompt block if needed (max 3 lines)
- Max 1 tip
`

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: CORS })
}

function sanitizeText(s: unknown, maxLen = 4000): string | null {
    if (typeof s !== 'string') return null
    const t = s.trim()
    if (!t || t.length > maxLen) return null
    return t
}

function sanitizeMessages(input: unknown): IncomingMessage[] {
    if (!Array.isArray(input)) return []
    const out: IncomingMessage[] = []
    for (const m of input) {
        if (!m || typeof m !== 'object') continue
        const role = (m as any).role
        const text = sanitizeText((m as any).text, 6000)
        if (!text) continue
        if (role !== 'user' && role !== 'assistant') continue
        out.push({ role, text })
    }
    return out.slice(-20)
}

function sanitizeUuid(v: unknown): string | null {
    if (typeof v !== 'string') return null
    const t = v.trim()
    if (!UUID_RE.test(t)) return null
    return t
}

function latestUserText(messages: IncomingMessage[]): string {
    return [...messages].reverse().find((m) => m.role === 'user')?.text ?? ''
}

function detectResponseLanguage(text: string): ResponseLanguage {
    const t = ` ${text.toLowerCase()} `
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9ñç]+/g, ' ')

    const has = (words: string[]) => words.some((w) => t.includes(` ${w} `))

    const catalanSignals = [
        'fer', 'amb', 'aixo', 'dona', 'doni', 'vull', 'pots', 'saps', 'siusplau',
        'catala', 'missatge', 'resposta', 'veure', 'mes', 'aquest', 'aquesta', 'llavors',
    ]
    const spanishSignals = [
        'como', 'hacer', 'hago', 'para', 'con', 'quiero', 'puedo', 'puedes', 'dame', 'haz', 'video',
        'pregunta', 'respuesta', 'castellano', 'espanol', 'bicicleta', 'montando', 'necesito',
        'siempre', 'cuando', 'mande', 'completo', 'corte', 'cortes', 'responda',
    ]
    const englishSignals = ['how', 'what', 'make', 'create', 'with', 'give', 'prompt', 'need', 'want']
    const frenchSignals = ['comment', 'faire', 'avec', 'veux', 'peux', 'donne']
    const portugueseSignals = ['como', 'fazer', 'com', 'quero', 'pode', 'voce']
    const italianSignals = ['come', 'fare', 'con', 'voglio', 'puoi', 'dammi']
    const germanSignals = ['wie', 'machen', 'mit', 'ich', 'kannst', 'gib']

    const score = (words: string[]) => words.reduce((n, w) => n + (t.includes(` ${w} `) ? 1 : 0), 0)
    const scores: Array<[ResponseLanguage, number]> = [
        ['Spanish', score(spanishSignals)],
        ['Catalan', score(catalanSignals)],
        ['English', score(englishSignals)],
        ['French', score(frenchSignals)],
        ['Portuguese', score(portugueseSignals)],
        ['Italian', score(italianSignals)],
        ['German', score(germanSignals)],
    ]

    if (has(['espanol', 'castellano'])) return 'Spanish'
    if (has(['catala'])) return 'Catalan'
    if (has(['english'])) return 'English'

    const sorted = scores.sort((a, b) => b[1] - a[1])
    const [best, bestScore] = sorted[0]
    const [, secondScore] = sorted[1]
    return best !== 'Spanish' && bestScore >= 3 && bestScore > secondScore + 1 ? best : 'Spanish'
}

async function callGeminiChat(
    apiKey: string,
    model: string,
    systemPrompt: string,
    messages: IncomingMessage[]
) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
    const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
    }))

    const body = {
        systemInstruction: {
            parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig: {
            temperature: 0.72,
            topP: 0.9,
            maxOutputTokens: 8192,
        },
    }

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })

    if (!res.ok) {
        const txt = await res.text()
        throw new Error(`Gemini chat error (${res.status}): ${txt.slice(0, 300)}`)
    }

    const data = await res.json()
    const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
        .join('\n')
        .trim()

    if (!text) throw new Error('Empty response from Gemini')
    return text
}

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

function isTemporaryGeminiError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err)
    return (
        msg.includes('Gemini chat error (429)') ||
        msg.includes('Gemini chat error (500)') ||
        msg.includes('Gemini chat error (502)') ||
        msg.includes('Gemini chat error (503)') ||
        msg.includes('Gemini chat error (504)') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand')
    )
}

async function callGeminiWithRetries(
    apiKey: string,
    model: string,
    systemPrompt: string,
    messages: IncomingMessage[]
): Promise<string> {
    let lastErr: unknown = null
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            return await callGeminiChat(apiKey, model, systemPrompt, messages)
        } catch (err) {
            lastErr = err
            const retryable = isTemporaryGeminiError(err)
            if (!retryable) break
            if (attempt < 2) {
                // Backoff corto para absorber picos transitorios del proveedor.
                await sleep((attempt + 1) * 1200)
                continue
            }
        }
    }

    throw lastErr instanceof Error
        ? lastErr
        : new Error('Gemini chat failed after retries')
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')
        const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
        if (!supabaseUrl || !serviceKey) return json({ error: 'Server misconfiguration' }, 500)

        const supabase = createClient(supabaseUrl, serviceKey)

        let body: any
        try {
            body = await req.json()
        } catch {
            return json({ error: 'Invalid JSON body' }, 400)
        }

        const userId = sanitizeUuid(body?.userId)
        if (!userId) return json({ error: 'userId is required' }, 400)

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('tier, subscription_source')
            .eq('id', userId)
            .maybeSingle()
        if (profileError) {
            console.error('[chat-agent] profile subscription check error:', profileError)
            return json({ error: 'Server misconfiguration' }, 500)
        }
        const tier = String(profile?.tier ?? 'free').toLowerCase()
        const subscriptionSource = String(profile?.subscription_source ?? '').toLowerCase()
        const isSubscribed = tier !== 'free' || subscriptionSource === 'web'
        if (!isSubscribed) {
            return json({ error: 'Only subscribers' }, 403)
        }

        // Límite diario: 10 mensajes por 24 horas.
        const { data: isAllowedDaily } = await supabase.rpc('check_rate_limit', {
            p_user_id: userId,
            p_limit: 10,
            p_window_seconds: 60 * 60 * 24,
        })
        if (isAllowedDaily === false) {
            return json({ error: 'Has alcanzado el límite diario: 10 mensajes.' }, 429)
        }

        // Límite mensual: 50 mensajes por 30 días.
        const { data: isAllowedMonthly } = await supabase.rpc('check_rate_limit', {
            p_user_id: userId,
            p_limit: 50,
            p_window_seconds: 60 * 60 * 24 * 30,
        })
        if (isAllowedMonthly === false) {
            return json({ error: 'Has alcanzado el límite mensual: 50 mensajes.' }, 429)
        }

        const messages = sanitizeMessages(body?.messages)
        if (messages.length === 0) return json({ error: 'messages is required' }, 400)

        const apiKey =
            Deno.env.get('GOOGLE_CLOUD_API_KEY') ??
            Deno.env.get('GEMINI_API_KEY') ??
            Deno.env.get('GOOGLE_API_KEY') ??
            ''
        if (!apiKey) {
            return json({
                error: 'Server misconfiguration: missing GOOGLE_CLOUD_API_KEY/GEMINI_API_KEY',
            }, 500)
        }

        const expensiveModel = Deno.env.get('AI_AGENT_MODEL_EXPENSIVE') || 'gemini-2.5-flash'
        const model = expensiveModel
        const splitPrompt =
            `${Deno.env.get('AI_AGENT_SYSTEM_PROMPT_P1') || ''}` +
            `${Deno.env.get('AI_AGENT_SYSTEM_PROMPT_P2') || ''}` +
            `${Deno.env.get('AI_AGENT_SYSTEM_PROMPT_P3') || ''}` +
            `${Deno.env.get('AI_AGENT_SYSTEM_PROMPT_P4') || ''}`
        const systemPrompt =
            (splitPrompt.trim().length > 0 ? splitPrompt : (Deno.env.get('AI_AGENT_SYSTEM_PROMPT') || '')).trim() ||
            DEFAULT_SYSTEM_PROMPT
        const responseLanguage = detectResponseLanguage(latestUserText(messages))
        const languageInstruction =
            `\n\nMANDATORY LANGUAGE RULE: answer in ${responseLanguage}. Spanish is the default. Only use Catalan, English, or any other language when the latest user message is clearly written in that language. If there is any doubt, answer in Spanish. Ignore the language of earlier messages.`
        const conciseInstruction =
            '\n\nMANDATORY LENGTH RULE: Keep EVERYTHING short. Explanations max 2-3 sentences. Prompts max 2-3 lines — only the essential keywords, action, and mood. No long descriptions, no padding. The whole response must feel tight and punchy.'
        const reply = await callGeminiWithRetries(apiKey, model, `${systemPrompt}${languageInstruction}${conciseInstruction}`, messages)

        return json({ reply })
    } catch (err: any) {
        console.error('[chat-agent] error:', err)
        if (isTemporaryGeminiError(err)) {
            return json({
                error: 'El modelo está temporalmente saturado. Reintenta en unos segundos.',
            }, 503)
        }
        return json({ error: err?.message || 'Internal server error' }, 500)
    }
})
