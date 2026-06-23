import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const VALID_EVENT_TYPES = [
    'TEST',
    'INITIAL_PURCHASE',
    'RENEWAL',
    'NON_RENEWING_PURCHASE',
    'PRODUCT_CHANGE',
    'EXPIRATION',
    'CANCELLATION',
]

/** product_id (minúsculas) → céntimos USD de saldo (compras consumibles). Amplía al crear IAP en App Store. */
const BALANCE_PACK_CENTS_BY_PRODUCT: Record<string, number> = {
    'reply_balance_5': 500,
    'reply_balance_10': 1000,
    'reply_balance_15': 1500,
    'reply_balance_20': 2000,
    'reply_balance_25': 2500,
    'reply_balance_30': 3000,
    'reply_balance_40': 4000,
    'reply_balance_50': 5000,
    'reply_balance_75': 7500,
    'reply_balance_100': 10000,
}

function sanitizeStr(s: unknown, maxLen: number): string {
    if (typeof s !== 'string') return ''
    return s.trim().slice(0, maxLen)
}

Deno.serve(async (req) => {
    try {
        let body: unknown
        try {
            body = await req.json()
        } catch {
            return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { "Content-Type": "application/json" } })
        }
        // RevenueCat envía el event en el body directamente (no anidado en body.event)
        let ev = (typeof body === 'object' && body !== null) ? (body as Record<string, unknown>) : {}
        const nested = ev.event
        if (nested && typeof nested === 'object' && nested !== null) {
            ev = nested as Record<string, unknown>
        }
        const eventType = sanitizeStr(ev.type, 64)
        if (!VALID_EVENT_TYPES.includes(eventType)) {
            return new Response(JSON.stringify({ error: 'Invalid event type' }), { status: 400, headers: { "Content-Type": "application/json" } })
        }
        // app_user_id puede ser UUID o $RCAnonymousID:xxx - priorizar UUID (nuestro user.id)
        let userId = sanitizeStr(ev.app_user_id, 256)
        if (!userId || userId.startsWith('$RCAnonymousID:')) {
            const aliases = ev.aliases as string[] | undefined
            const uuid = Array.isArray(aliases) ? aliases.find((a: string) => typeof a === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a)) : null
            userId = uuid || sanitizeStr(ev.original_app_user_id, 256) || userId
        }
        const productId = sanitizeStr(ev.product_id, 128)

        console.log("RevenueCat Event Received:", eventType, "app_user_id:", userId, "product_id:", productId, "aliases:", JSON.stringify(ev.aliases))

        if (eventType === 'TEST') {
            return new Response(JSON.stringify({ message: 'Test webhook OK' }), {
                status: 200,
                headers: { "Content-Type": "application/json" }
            })
        }

        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // INITIAL_PURCHASE / RENEWAL: suscripción — activa premium, no suma saldo.
        // NON_RENEWING_PURCHASE: compra única de saldo (consumible).
        // PRODUCT_CHANGE: NO credits - downgrade takes effect at next renewal.
        if (eventType === 'NON_RENEWING_PURCHASE') {
            const pid = (productId || '').toLowerCase()
            const creditsToAdd = BALANCE_PACK_CENTS_BY_PRODUCT[pid] ?? 0
            const isValidUuid = userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
            if (creditsToAdd > 0 && isValidUuid) {
                const { error } = await supabase.rpc('add_credits', {
                    user_uuid: userId,
                    amount: creditsToAdd,
                })
                if (error) console.error('Webhook balance pack error:', error)
                else console.log(`NON_RENEWING_PURCHASE: +${creditsToAdd} cents USD for ${userId}`)
            } else if (creditsToAdd === 0) {
                console.log('Webhook: NON_RENEWING_PURCHASE unknown product_id:', productId)
            }
        }

        if (eventType === 'INITIAL_PURCHASE' || eventType === 'RENEWAL') {
            const pid = (productId || '').toLowerCase()

            let creditsToAdd = 0
            if (pid.includes('reply_mensual') || pid.includes('monthly') || pid.includes('mensual') || pid.includes('rc_monthly') || pid.includes('_mes') || pid.includes('month')) {
                creditsToAdd = 0
            } else if (pid.includes('reply_semanal') || pid.includes('weekly') || pid.includes('semanal') || pid.includes('rc_weekly') || pid.includes('semana') || pid.includes('week')) {
                creditsToAdd = 0
            }
            if (creditsToAdd === 0) console.log("Webhook: Subscription processed with no signup balance:", productId)

            const isValidUuid = userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
            if (isValidUuid) {
                if (creditsToAdd > 0) {
                    const { error } = await supabase.rpc('add_credits', {
                        user_uuid: userId,
                        amount: creditsToAdd
                    })
                    if (error) {
                        console.error("Error adding credits:", error)
                        throw error
                    }
                    console.log(`Added ${creditsToAdd} credits to ${userId} (product: ${productId})`)
                }
                const { error: tierError } = await supabase
                    .from('profiles')
                    .update({ tier: 'premium', subscription_source: 'app' })
                    .eq('id', userId)
                if (tierError) console.error("Error updating tier:", tierError)
                console.log(`Subscription active for ${userId} with no signup balance (product: ${productId})`)
            } else {
                console.warn("Webhook: Cannot update subscription - no valid user UUID. app_user_id:", userId, "Call Purchases.logIn(userId) BEFORE purchase.")
            }
        }

        // PRODUCT_CHANGE: User scheduled plan change (e.g. mensual→semanal). NO credits here.
        // Downgrade takes effect at next renewal; RENEWAL will fire then with new product_id (150 for weekly).
        if (eventType === 'PRODUCT_CHANGE') {
            console.log("Webhook: PRODUCT_CHANGE - plan change scheduled, no credits (renewal will add when new plan takes effect)")
            // El usuario está en un flujo de compra desde Apple; mantenemos la fuente como 'app'
            const isValidUuid = userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
            if (isValidUuid) {
                await supabase.from('profiles').update({ subscription_source: 'app' }).eq('id', userId)
            }
        }

        if (eventType === 'EXPIRATION' || eventType === 'CANCELLATION') {
            const isValidUuid = userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
            if (isValidUuid) {
                const { error } = await supabase
                    .from('profiles')
                    .update({ tier: 'free', subscription_source: null })
                    .eq('id', userId)
                if (error) console.error("Error reverting tier:", error)
                console.log(`Subscription ended for ${userId}, tier set to free`)
            }
        }

        return new Response(JSON.stringify({ message: 'Webhook processed' }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        })
    } catch (err) {
        console.error("Webhook Error:", err.message)
        return new Response(JSON.stringify({ error: err.message }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        })
    }
})
