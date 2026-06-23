/**
 * Saldo en USD emmagatzemat com a cèntims enters (`profiles.credits`).
 * Sense tokens: tot es mostra i es descompta en dòlars (USD).
 */

/**
 * Preus finals per acció (display) — TOTS derivats del nombre EXACTE de crèdits que cobra
 * l'edge function. D'aquesta manera el botó "Generar" mostra sempre el cost real.
 *   1 crèdit = 0,0195657 USD = 0,01683 EUR (amb 1 USD = 0,86 EUR)
 *   GPT Image 2: 4 crèdits (0,068 €) · Motion: 0,084 €/s · Kling base: 0,095 €/s
 *   Kling+so: 0,14 €/s · Marketing 480p/720p/1080p: 0,181/0,362/0,80 €/s
 *   1 USD = 0,87 EUR
 */
/** 1 crèdit = 0,0195657 USD. 1 USD = 1/1.18 EUR (idèntic a la web). */
const _C = 0.0195657;
const _E = 1 / 1.18;

export const USD_PRICE = {
    image: 4 * _C,                  // 4 crèdits
    motionPerSecond: 5 * _C,        // 5 crèdits/s
    klingPerSecond: 0.095 / _E,
    klingWithSoundPerSecond: 0.14 / _E,
    marketing480pPerSecond: 0.181 / _E,
    marketing720pPerSecond: 0.362 / _E,
    marketing1080pPerSecond: 0.80 / _E,
} as const;

export const EUR_PRICE = {
    image: 4 * _C * _E,             // = botó generar (mateixos crèdits)
    motionPerSecond: 5 * _C * _E,   // = botó generar
    klingPerSecond: 0.095,
    klingWithSoundPerSecond: 0.14,
    marketing480pPerSecond: 0.181,
    marketing720pPerSecond: 0.362,
    marketing1080pPerSecond: 0.80,
} as const;

/** Recàrrega mínima al moneder (IAP / saldo). */
export const MIN_TOP_UP_USD = 5;

/** Apple ~15% + IVA ~21% → factor net aproximat (subscripcions / packs legacy). */
export const NET_REVENUE_FACTOR = 0.64;

/** Paquets de saldo suggerits (USD). */
export const BALANCE_PACK_USD_TIERS = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100] as const;

export function snapUsdToTier(usd: number): number {
    const t = [...BALANCE_PACK_USD_TIERS];
    let best = t[0];
    let d = Math.abs(usd - best);
    for (const x of t) {
        const nd = Math.abs(usd - x);
        if (nd < d) {
            d = nd;
            best = x;
        }
    }
    return best;
}

/** Arrodoneix a cèntims (enter, mínim 1 quan cal cobrar). */
export function amountToCents(amount: number): number {
    return Math.max(1, Math.round(amount * 100));
}

/** 1 USD = 1/1.18 EUR (idèntic a la web: NEXT_PUBLIC_USD_PER_EUR = 1.18). */
const EUR_PER_USD = 1 / 1.18;

/**
 * MONEDERO UNIFICADO web ↔ app: `profiles.credits` és un comptador de crèdits.
 * Les funcions chargeCents* retornen CRÈDITS (no cèntims), idèntic a la web:
 *   - 1 crèdit = 0,0195657 USD interns
 *   - GPT Image 2: 4 crèdits · Motion: 5/s · Kling: 6/s (so: 8/s) · Multishot: 5
 *   - Seedance: cost USD ÷ valor del crèdit
 */
const CREDIT_INTERNAL_USD_VALUE = (0.07 * 1.21 * (1.05 * 1.1)) / 5; // 0.0195657
function creditsFromUsd(usd: number): number {
    return Math.ceil(usd / CREDIT_INTERNAL_USD_VALUE);
}

/** Cost imatge (GPT Image 2): 4 crèdits ≈ 0,065 €. */
export function chargeCentsImage(_mode: 'usd' | 'eur' = 'usd'): number {
    return 4;
}

/** Motion control: 5 crèdits/s (mateix valor que cobra l'edge function). */
export function chargeCentsMotion(seconds: number, _mode: 'usd' | 'eur' = 'usd'): number {
    const s = Math.max(1, Math.ceil(Number(seconds) || 1));
    return s * 5;
}

/** Kling 3.0: 0,095 €/s sense so, 0,14 €/s amb so (convertit a crèdits). */
export function chargeCentsKling(seconds: number, hasSound: boolean = false, _mode: 'usd' | 'eur' = 'usd'): number {
    const s = Math.max(1, Math.ceil(Number(seconds) || 1));
    const usdPerSec = hasSound ? (0.14 * 1.18) : (0.095 * 1.18);
    return creditsFromUsd(s * usdPerSec);
}

/** Marketing Studio (Seedance 2.0): cost USD per segon convertit a crèdits. */
export function chargeCentsMarketing(duration: number, resolution: '480p' | '720p' | '1080p' = '720p', _mode: 'usd' | 'eur' = 'usd'): number {
    const inputSecs = Math.max(3, Math.min(15, Number(duration) || 5));
    const usdPerSecByRes: Record<string, number> = {
        '480p': 0.181 * 1.18,
        '720p': 0.362 * 1.18,
        '1080p': 0.80 * 1.18,
    };
    const perSec = usdPerSecByRes[resolution] ?? usdPerSecByRes['720p'];
    return creditsFromUsd(inputSecs * perSec);
}

/** Cost d’una generació segons tipus. */
export function resolveGenerationCostCents(
    type: string, 
    inputData: Record<string, unknown>,
    mode: 'usd' | 'eur' = 'usd'
): number {
    switch (type) {
        case 'edit':
        case 'influencer_create':
            return chargeCentsImage(mode);
        case 'kling_v3': {
            const d = Number(inputData.duration ?? 5);
            const hasSound = Boolean(inputData.withSound);
            return chargeCentsKling(d, hasSound, mode);
        }
        case 'motion':
        case 'runpod_motion': {
            if (typeof inputData.cost === 'number' && inputData.cost > 0) {
                return Math.floor(inputData.cost);
            }
            const dur = Number(inputData.durationSeconds ?? inputData.duration ?? 1);
            return chargeCentsMotion(dur, mode);
        }
        case 'seedance_marketing': {
            if (typeof inputData.cost === 'number' && inputData.cost > 0) {
                return Math.floor(inputData.cost);
            }
            const dur = Number(inputData.durationSeconds ?? inputData.duration ?? 5);
            const res = (inputData.quality || inputData.resolution || '720p') as '480p' | '720p' | '1080p';
            return chargeCentsMarketing(dur, res, mode);
        }
        default:
            return 0;
    }
}

/**
 * Saldo en USD a partir de CRÉDITOS (`profiles.credits`) en el sistema unificado web↔app.
 * Usa el `CREDIT_INTERNAL_USD_VALUE` declarado arriba (1 crédito = 0,0195657 USD).
 */
export function formatUsdFromCents(credits: number | null | undefined): string {
    const c = Math.max(0, Math.floor(Number(credits) || 0));
    const usd = c * CREDIT_INTERNAL_USD_VALUE;
    return `$${usd.toFixed(2)}`;
}

/** Mostra un import amb decimals adequats (p. ex. tarifes /s). */
export function formatCurrencyAmount(amount: number, mode: 'usd' | 'eur' = 'usd', fractionDigits?: number): string {
    const u = Math.abs(amount);
    const decimals = fractionDigits ?? (u >= 1 ? 2 : 3);
    if (mode === 'eur') {
        return `${amount.toFixed(decimals).replace('.', ',')} €`;
    }
    return `$${amount.toFixed(decimals)}`;
}

/** Taula per pantalla Planes y saldo / ajuda. */
export function getPricingTableRows(mode: 'usd' | 'eur' = 'usd'): { label: string; detail: string }[] {
    const p = mode === 'eur' ? EUR_PRICE : USD_PRICE;
    const fmt = (val: number) => formatCurrencyAmount(val, mode, val < 0.10 ? 3 : 2);
    const fmtSmall = (val: number) => formatCurrencyAmount(val, mode, 3);

    return [
        { label: 'GPT Image 2 (generar / editar)', detail: `${fmtSmall(p.image)} por imagen` },
        { label: 'Motion control', detail: `${fmt(p.motionPerSecond)}/s de vídeo` },
        { label: 'Kling 3.0 (Base)', detail: `${fmt(p.klingPerSecond)}/s generados` },
        { label: 'Kling 3.0 (Con sonido)', detail: `${fmt(p.klingWithSoundPerSecond)}/s generados` },
        { label: 'Marketing Studio (480p)', detail: `${fmt(p.marketing480pPerSecond)}/s generados` },
        { label: 'Marketing Studio (720p)', detail: `${fmt(p.marketing720pPerSecond)}/s generados` },
        { label: 'Marketing Studio (1080p)', detail: `${fmt(p.marketing1080pPerSecond)}/s generados` },
    ];
}

/**
 * Preus de subscripció mostrats a la paywall (USD).
 * Han d’alinear-se amb App Store Connect (oferta introductòria mensual a 3,99 $ el primer període).
 */
export const SUBSCRIPTION_USD = {
    annual: 39.99,
    monthlyRegular: 5.99,
} as const;

/**
 * Fallback quan no hi ha `priceString` de la botiga (p. ex. mock DEV).
 * Els imports en USD es mostren amb la moneda del dispositiu (símbol correcte; valor orientatiu).
 */
export function formatLocalizedSubscriptionAmount(
    amountUsd: number,
    localeTag: string,
    currencyCode: string
): string {
    try {
        return new Intl.NumberFormat(localeTag, {
            style: 'currency',
            currency: currencyCode,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(amountUsd);
    } catch {
        return `${amountUsd.toFixed(2)} ${currencyCode}`;
    }
}

/** Països zona euro (regió ISO 3166-1 alpha-2). */
const EUROZONE_REGIONS = new Set([
    'AT', 'BE', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
]);

/** Regió → moneda per fallback paywall sense `expo-localization` (evita mòdul natiu). */
const REGION_TO_CURRENCY: Record<string, string> = {
    US: 'USD',
    MX: 'MXN',
    CA: 'CAD',
    GB: 'GBP',
    CH: 'CHF',
    JP: 'JPY',
    BR: 'BRL',
    AR: 'ARS',
    CL: 'CLP',
    CO: 'COP',
    PE: 'PEN',
    AU: 'AUD',
    NZ: 'NZD',
    IN: 'INR',
    KR: 'KRW',
    PL: 'PLN',
    SE: 'SEK',
    NO: 'NOK',
    DK: 'DKK',
    CZ: 'CZK',
    HU: 'HUF',
    RO: 'RON',
    TR: 'TRY',
    AE: 'AED',
    SA: 'SAR',
    IL: 'ILS',
    ZA: 'ZAR',
};

function regionFromLocaleTag(localeTag: string): string {
    const normalized = localeTag.replace(/_/g, '-');
    const parts = normalized.split('-').filter(Boolean);
    if (parts.length < 2) {
        const lang = (parts[0] || '').toLowerCase();
        if (lang === 'es') return 'ES';
        return 'US';
    }
    const last = parts[parts.length - 1].toUpperCase();
    if (last === '419') return 'MX';
    if (/^[A-Z]{2}$/.test(last)) return last;
    return 'US';
}

/**
 * Locale i moneda del dispositiu sense dependències natives (Hermes `Intl`).
 * Els preus reals segueixen venint de `priceString` de la botiga quan hi ha paquets.
 */
export function getDeviceLocaleMeta(): { localeTag: string; currencyCode: string } {
    let localeTag = 'es-ES';
    try {
        localeTag = Intl.DateTimeFormat().resolvedOptions().locale || localeTag;
    } catch {
        // ignore
    }

    let region = regionFromLocaleTag(localeTag);
    try {
        const Loc = (Intl as unknown as { Locale?: new (tag: string) => { region?: string } }).Locale;
        if (Loc) {
            const loc = new Loc(localeTag);
            const r = (loc.region || '').toUpperCase();
            if (r.length === 2) region = r;
        }
    } catch {
        // ja tenim regionFromLocaleTag
    }

    let currencyCode = REGION_TO_CURRENCY[region];
    if (!currencyCode && EUROZONE_REGIONS.has(region)) currencyCode = 'EUR';
    if (!currencyCode) currencyCode = 'USD';

    return { localeTag, currencyCode };
}

/** Tipus de canvi orientatius (només UI informativa, no preus reals de borsa). */
export const DISPLAY_FX = {
    EUR_PER_USD: 0.85,
    GBP_PER_USD: 0.79,
    MXN_PER_USD: 20.4,
} as const;

/** Saldo en EUR aproximado a partir de CRÉDITOS (sistema unificado web↔app). */
export function formatApproxEurFromUsdCents(credits: number | null | undefined): string {
    const c = Math.max(0, Math.floor(Number(credits) || 0));
    const usd = c * CREDIT_INTERNAL_USD_VALUE;
    const v = usd * DISPLAY_FX.EUR_PER_USD;
    return `${v.toFixed(2).replace('.', ',')} €`;
}

export function formatApproxGbpFromUsdCents(credits: number | null | undefined): string {
    const c = Math.max(0, Math.floor(Number(credits) || 0));
    const usd = c * CREDIT_INTERNAL_USD_VALUE;
    const v = usd * DISPLAY_FX.GBP_PER_USD;
    return `£${v.toFixed(2)}`;
}

export function formatApproxMxnFromUsdCents(credits: number | null | undefined): string {
    const c = Math.max(0, Math.floor(Number(credits) || 0));
    const usd = c * CREDIT_INTERNAL_USD_VALUE;
    const v = usd * DISPLAY_FX.MXN_PER_USD;
    return `${v.toFixed(0)} MXN`;
}

/**
 * Estimació de cost per una fila de `generations` (no hi ha cèntims guardats per fila).
 * Motion usa una durada orientativa de 8s.
 */
export function estimateGenerationSpendCents(type: string, mode: 'usd' | 'eur' = 'usd'): number {
    switch (type) {
        case 'edit':
            return chargeCentsImage(mode);
        case 'motion':
        default:
            return chargeCentsMotion(8, mode);
    }
}
