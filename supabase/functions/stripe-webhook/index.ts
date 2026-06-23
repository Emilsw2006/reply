/**
 * Stripe Webhook → Supabase
 *
 * Quan un usuari paga per la web (Stripe Checkout):
 * 1. Verifiquem la signatura del webhook amb STRIPE_WEBHOOK_SECRET.
 * 2. Identifiquem l'usuari per `client_reference_id` (UUID de Supabase) o per email.
 * 3. Cridem add_credits(user_uuid, amount_cents) per afegir el saldo.
 * 4. Si és una subscripció, marquem tier='premium' i subscription_source='web'.
 *
 * Events que escoltem:
 * - checkout.session.completed → recàrrega de saldo (one-shot)
 * - invoice.paid               → subscripció mensual/anual (recurring)
 * - customer.subscription.deleted → tornar a free
 *
 * Setup:
 * 1. A Stripe Dashboard → Webhooks, afegir endpoint:
 *    https://<project>.supabase.co/functions/v1/stripe-webhook
 *    Events: checkout.session.completed, invoice.paid, customer.subscription.deleted
 * 2. Copiar el signing secret (whsec_...) a Supabase Secrets com STRIPE_WEBHOOK_SECRET.
 * 3. Configurar STRIPE_SECRET_KEY (sk_live_... o sk_test_...) a Supabase Secrets.
 * 4. A la web, al crear el Checkout Session, passar:
 *    - client_reference_id: <userId de Supabase>
 *    - metadata.credits_cents: <quantitat a afegir, en cèntims, ex. 1000 per 10€>
 *    - metadata.plan: 'topup' | 'subscription'
 */

import Stripe from 'https://esm.sh/stripe@14.21.0?target=denonext'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
    'Content-Type': 'application/json',
}

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: CORS })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function isUuid(s: unknown): s is string {
    return typeof s === 'string' && UUID_RE.test(s)
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!stripeKey || !webhookSecret || !supabaseUrl || !serviceKey) {
        console.error('[stripe-webhook] Missing env vars')
        return json({ error: 'Server misconfiguration' }, 500)
    }

    const stripe = new Stripe(stripeKey, { apiVersion: '2024-06-20' })
    const supabase = createClient(supabaseUrl, serviceKey)

    const signature = req.headers.get('stripe-signature')
    if (!signature) return json({ error: 'Missing stripe-signature header' }, 400)

    const rawBody = await req.text()

    let event: Stripe.Event
    try {
        event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret)
    } catch (err: any) {
        console.error('[stripe-webhook] Signature verification failed:', err?.message)
        return json({ error: `Webhook signature verification failed: ${err?.message}` }, 400)
    }

    console.log(`[stripe-webhook] Received: ${event.type}`)

    try {
        // Helper: localitzar userId a partir de la sessió o customer
        const resolveUserId = async (
            clientReferenceId: string | null | undefined,
            customerId: string | null | undefined,
            customerEmail: string | null | undefined,
        ): Promise<string | null> => {
            // 1. client_reference_id (preferit — la web ha de passar-lo)
            if (isUuid(clientReferenceId)) return clientReferenceId as string

            // 2. stripe_customer_id (si ja el tenim guardat)
            if (customerId) {
                const { data } = await supabase
                    .from('profiles')
                    .select('id')
                    .eq('stripe_customer_id', customerId)
                    .maybeSingle()
                if (data?.id) return data.id as string
            }

            // 3. email (fallback final)
            if (customerEmail) {
                const { data } = await supabase
                    .from('profiles')
                    .select('id')
                    .eq('email', customerEmail)
                    .maybeSingle()
                if (data?.id) return data.id as string
            }

            return null
        }

        // ── 1. Checkout completat (recàrrega de saldo o subscripció inicial) ──
        if (event.type === 'checkout.session.completed') {
            const session = event.data.object as Stripe.Checkout.Session
            const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id
            const customerEmail = session.customer_details?.email ?? session.customer_email ?? null
            const userId = await resolveUserId(session.client_reference_id, customerId, customerEmail)

            if (!userId) {
                console.warn('[stripe-webhook] checkout.session.completed: user not found', {
                    client_reference_id: session.client_reference_id,
                    customer: customerId,
                    email: customerEmail,
                })
                return json({ received: true, warning: 'user not found' })
            }

            // Guardar stripe_customer_id si no el tenim
            if (customerId) {
                await supabase
                    .from('profiles')
                    .update({ stripe_customer_id: customerId })
                    .eq('id', userId)
                    .is('stripe_customer_id', null)
            }

            const plan = (session.metadata?.plan || 'topup').toLowerCase()
            // 1a. Recàrrega de saldo (one-shot)
            // Quantitat de crèdits en cèntims (preferent metadata.credits_cents, fallback a amount_total)
            const metaCredits = Number(session.metadata?.credits_cents || 0)
            const amountTotal = typeof session.amount_total === 'number' ? session.amount_total : 0
            const creditsToAdd = metaCredits > 0 ? metaCredits : amountTotal

            if (plan === 'topup' && creditsToAdd > 0) {
                const { error: rpcErr } = await supabase.rpc('add_credits', {
                    user_uuid: userId,
                    amount: Math.round(creditsToAdd),
                })
                if (rpcErr) console.error('[stripe-webhook] add_credits error:', rpcErr)
                else console.log(`[stripe-webhook] +${creditsToAdd}¢ → user ${userId}`)
            }

            // 1b. Subscripció: marcar premium
            if (plan === 'subscription' || session.mode === 'subscription') {
                const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
                await supabase
                    .from('profiles')
                    .update({
                        tier: 'premium',
                        subscription_source: 'web',
                        stripe_subscription_id: subId ?? null,
                        stripe_subscription_status: 'active',
                    })
                    .eq('id', userId)
                console.log(`[stripe-webhook] user ${userId} marked premium (web)`)
            }
        }

        // ── 2. Factura pagada (renovacions de subscripció) ──
        else if (event.type === 'invoice.paid') {
            const invoice = event.data.object as Stripe.Invoice
            const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
            const customerEmail = invoice.customer_email ?? null
            const userId = await resolveUserId(null, customerId, customerEmail)

            if (!userId) {
                console.warn('[stripe-webhook] invoice.paid: user not found', { customer: customerId, email: customerEmail })
                return json({ received: true, warning: 'user not found' })
            }

            // Crèdits per renovació (metadata.credits_cents de la subscripció)
            const metaCredits = Number((invoice.subscription_details?.metadata as any)?.credits_cents || 0)
            if (metaCredits > 0) {
                const { error: rpcErr } = await supabase.rpc('add_credits', {
                    user_uuid: userId,
                    amount: Math.round(metaCredits),
                })
                if (rpcErr) console.error('[stripe-webhook] invoice.paid add_credits error:', rpcErr)
                else console.log(`[stripe-webhook] (renewal) +${metaCredits}¢ → user ${userId}`)
            }

            // Mantenir premium actiu
            await supabase
                .from('profiles')
                .update({ tier: 'premium', subscription_source: 'web', stripe_subscription_status: 'active' })
                .eq('id', userId)
        }

        // ── 3. Subscripció cancel·lada → tornar a free ──
        else if (event.type === 'customer.subscription.deleted') {
            const sub = event.data.object as Stripe.Subscription
            const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
            const userId = await resolveUserId(null, customerId, null)

            if (userId) {
                await supabase
                    .from('profiles')
                    .update({
                        tier: 'free',
                        subscription_source: null,
                        stripe_subscription_status: 'canceled',
                    })
                    .eq('id', userId)
                console.log(`[stripe-webhook] user ${userId} subscription canceled`)
            }
        }

        return json({ received: true, type: event.type })
    } catch (err: any) {
        console.error('[stripe-webhook] Handler error:', err?.message)
        return json({ error: err?.message || 'Internal server error' }, 500)
    }
})
