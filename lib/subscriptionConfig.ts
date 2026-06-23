/**
 * Configuración de suscripciones - única fuente de verdad.
 * Los IDs deben coincidir EXACTAMENTE con App Store Connect y RevenueCat.
 */

import { BALANCE_PACK_USD_TIERS, MIN_TOP_UP_USD } from './monetization';

export const PRODUCT_IDS = {
    MONTHLY: 'Reply_Mensual',
    /** Anual amb intro offer de prova gratuïta (s'usa al paywall de free trial després de la X). */
    ANNUAL: 'reply_anual',
    /** Anual sense prova gratuïta — opció directa al paywall principal. */
    ANNUAL_NO_TRIAL: '20010101',
} as const;

/** Promotional offer identifiers from App Store Connect / RevenueCat. */
export const SUBSCRIPTION_OFFER_IDS = {
    /** Free trial de 3 dies aplicat sobre la subscripció anual (reply_anual).
     *  Nom referència a ASC: "PRUEBA GRATIS" — ID: 10010101 */
    ANNUAL_FREE_TRIAL: '10010101',
    /** Free trial de 3 dies aplicat sobre la subscripció mensual (Reply_Mensual).
     *  Nom referència a ASC: "FREE TRIAL" — ID: 10011101 */
    MONTHLY_FREE_TRIAL: '10011101',
} as const;

/** Céntimos USD de saldo por suscripción. Las suscripciones no regalan saldo inicial. */
export const CREDITS = {
    [PRODUCT_IDS.MONTHLY]: 0,
    [PRODUCT_IDS.ANNUAL]: 0,
    [PRODUCT_IDS.ANNUAL_NO_TRIAL]: 0,
} as const;

export const ENTITLEMENT_ID = 'Reply App Premium';

/**
 * Compras consumibles de saldo (App Store). Clave = product_id exacto en ASC / RevenueCat.
 * Valor = céntimos USD a sumar (p. ej. 500 = 5,00 $).
 *
 * Crea en App Store Connect consumibles con estos IDs (ej. `Reply_Balance_5`, `Reply_Balance_10`…)
 * y añádelos al proyecto en RevenueCat para que `Purchases.getProducts` los devuelva.
 */
function buildBalanceTopUpCentsByProductId(): Record<string, number> {
    const m: Record<string, number> = {};
    for (const usd of BALANCE_PACK_USD_TIERS) {
        if (usd < MIN_TOP_UP_USD) continue;
        m[`Reply_Balance_${usd}`] = usd * 100;
    }
    return m;
}

export const BALANCE_TOP_UP_CENTS_BY_PRODUCT_ID: Record<string, number> = buildBalanceTopUpCentsByProductId();
