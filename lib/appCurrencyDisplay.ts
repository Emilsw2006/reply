/**
 * Preferencia de moneda en UI según onboarding (España / Resto de Europa → EUR).
 * Los céntimos en servidor siguen siendo USD; aquí solo cambia la presentación.
 */

import { useStore } from './store';
import type { AppCurrencyDisplay } from './currencyDisplayTypes';
import {
    USD_PRICE,
    EUR_PRICE,
    formatCurrencyAmount,
    formatUsdFromCents,
    formatLocalizedSubscriptionAmount,
    getPricingTableRows,
} from './monetization';

/**
 * MONEDERO UNIFICADO web ↔ app.
 * `profiles.credits` es un contador de créditos (NO céntimos). El mismo valor
 * que usa la web. Constantes idénticas a `usage-pricing-usd.ts` de la web:
 *   - markup 1.21, uplift 1.05 * 1.10
 *   - motionPerSecond base 0.07 USD → con markup = 0.0978285
 *   - 1 crédito = motionPerSecond / 5 = 0.0195657 USD internos
 *   - 1 € = 1.18 USD (NEXT_PUBLIC_USD_PER_EUR de la web)
 */
const WEB_USD_MARKUP = 1.21;
const WEB_PRICE_UPLIFT = 1.05 * 1.1;
const WEB_MOTION_PER_SEC = 0.07 * WEB_USD_MARKUP * WEB_PRICE_UPLIFT; // 0.0978285
export const CREDIT_INTERNAL_USD_VALUE = WEB_MOTION_PER_SEC / 5;      // 0.0195657
/** 1 USD = 1/1.18 € (idèntic a la web: NEXT_PUBLIC_USD_PER_EUR = 1.18). */
export const APP_EUR_PER_USD = 1 / 1.18;

/** Saldo a partir del contador de créditos `profiles.credits` (idéntico a la web). */
export function formatAppBalanceFromUsdCents(
    credits: number | null | undefined,
    mode: AppCurrencyDisplay
): string {
    const c = Math.max(0, Math.floor(Number(credits) || 0));
    const usd = c * CREDIT_INTERNAL_USD_VALUE;
    if (mode === 'usd') {
        try {
            return new Intl.NumberFormat('en-US', {
                style: 'currency', currency: 'USD',
                minimumFractionDigits: 2, maximumFractionDigits: 2,
            }).format(usd);
        } catch {
            return `$${usd.toFixed(2)}`;
        }
    }
    const eur = usd * APP_EUR_PER_USD;
    const decimals = eur > 0 && eur < 0.10 ? 3 : 2;
    try {
        return new Intl.NumberFormat('es-ES', {
            style: 'currency',
            currency: 'EUR',
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
        }).format(eur);
    } catch {
        return `${eur.toFixed(decimals).replace('.', ',')} €`;
    }
}

export function useAppCurrencyDisplay(): AppCurrencyDisplay {
    return useStore((s) => s.currencyDisplay ?? 'usd');
}

/** Importes por uso (tablas, /s) desde valor USD “de catálogo”. */
export function formatAppUsdUnitAmount(usd: number, mode: AppCurrencyDisplay): string {
    const fractionDigits = usd === USD_PRICE.image ? (mode === 'eur' ? 4 : 2) : undefined;

    // Si estem en USD, retornem el format USD estàndard
    if (mode === 'usd') return formatCurrencyAmount(usd, 'usd', fractionDigits);
    
    // Si estem en EUR, usem el canvi fix per a preus que venen com a USD unit
    const eur = usd * APP_EUR_PER_USD;
    return formatCurrencyAmount(eur, 'eur', fractionDigits);
}

/** Obtiene el precio unitario formateado directamente de la tabla correspondiente. */
export function formatAppUnitPrice(key: keyof typeof USD_PRICE, mode: AppCurrencyDisplay): string {
    const p = mode === 'eur' ? EUR_PRICE[key] : USD_PRICE[key];
    const fractionDigits = key === 'image' ? (mode === 'eur' ? 4 : 2) : undefined;
    return formatCurrencyAmount(p, mode, fractionDigits);
}

/**
 * Paywall: mismos números que SUBSCRIPTION_USD; solo cambia símbolo/moneda de formato.
 * EUR: importes como en tienda EU (1,99 €); USD: 1,99 $.
 */
export function formatAppPaywallSubscriptionAmount(usd: number, mode: AppCurrencyDisplay): string {
    if (mode === 'eur') {
        return formatLocalizedSubscriptionAmount(usd, 'es-ES', 'EUR');
    }
    return formatLocalizedSubscriptionAmount(usd, 'en-US', 'USD');
}

export function buildAppPricingTableRows(mode: AppCurrencyDisplay): { label: string; detail: string }[] {
    return getPricingTableRows(mode);
}
