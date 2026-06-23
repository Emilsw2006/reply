import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useReminderStore } from './reminderStore';

/** Aviso de precisión de la IA (mostrar en una sola línea, tipografía pequeña). */
export const AI_ACCURACY_DISCLAIMER_LINE =
    'La IA puede generar resultados inexactos o inesperados. Use con discreción.';

/** Aviso bajo el chat del agente IA (misma función que la línea legal de la home / GENERAR). */
export const AI_AGENT_CHAT_LEGAL_LINE =
    'Asistente con IA: respuestas orientativas, no asesoramiento profesional ni médico/legal. La IA puede equivocarse. Úsalo con discreción.';

const LEGAL_ACCEPTED_KEY = 'hasAcceptedLegal';
const LAST_REMINDER_KEY = 'lastLegalReminderDate';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/** Returns true if the user has already accepted the legal terms. */
export async function hasAcceptedLegal(): Promise<boolean> {
    const val = await AsyncStorage.getItem(LEGAL_ACCEPTED_KEY);
    return val === 'true';
}

/** Saves legal acceptance to AsyncStorage. */
export async function acceptLegal(): Promise<void> {
    await AsyncStorage.setItem(LEGAL_ACCEPTED_KEY, 'true');
}

/**
 * Registra en Supabase que el usuario aceptó Términos y Política de Privacidad.
 * Actualiza profiles.terms_accepted_at y profiles.privacy_accepted_at.
 * Llamar cuando el usuario está logueado (p.ej. sync tras signup).
 */
export async function recordLegalAcceptanceInSupabase(
    supabase: SupabaseClient,
    userId: string
): Promise<void> {
    const now = new Date().toISOString();
    const { error } = await supabase
        .from('profiles')
        .update({
            terms_accepted_at: now,
            privacy_accepted_at: now,
        })
        .eq('id', userId);

    if (error) {
        console.warn('[legal] Error registrando aceptación en Supabase:', error.message);
    }
}

/** Returns true if 24h have passed since the last daily reminder was shown. */
export async function shouldShowDailyReminder(): Promise<boolean> {
    const raw = await AsyncStorage.getItem(LAST_REMINDER_KEY);
    if (!raw) return true;
    const lastShown = parseInt(raw, 10);
    return Date.now() - lastShown >= TWENTY_FOUR_HOURS_MS;
}

/** Saves the current timestamp as the last time the daily reminder was shown. */
export async function markDailyReminderShown(): Promise<void> {
    await AsyncStorage.setItem(LAST_REMINDER_KEY, String(Date.now()));
}

/**
 * Shows the "Antes de crear" reminder every time before generation.
 * Returns a Promise that resolves to true if user accepts, false if cancelled.
 */
export function showDailyReminderIfNeeded(): Promise<boolean> {
    return new Promise((resolve) => {
        // Obviar el check de 24h por petición del usuario (siempre mostrar al generar)
        useReminderStore.getState().show().then((accepted) => resolve(accepted));
    });
}
