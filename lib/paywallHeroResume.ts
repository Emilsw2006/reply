/**
 * Continuidad tutorial (cierre) → paywall: mismo índice y posición del vídeo del hero.
 * No se limpia al leer; solo con `clearPaywallHeroResume` tras el primer onLoad en pricing
 * (evita perder el estado con doble montaje en Strict Mode).
 */
type PaywallHeroResume = { index: number; positionMillis: number };

let pendingResume: PaywallHeroResume | null = null;

export function setPaywallHeroResume(payload: PaywallHeroResume | null) {
    pendingResume = payload;
}

export function getPaywallHeroResume(): PaywallHeroResume | null {
    return pendingResume;
}

export function clearPaywallHeroResume() {
    pendingResume = null;
}
