/**
 * Safe clipboard helper. Mai llença error: si el mòdul natiu d'`expo-clipboard`
 * no està enllaçat (Expo Go, dev build sense pods, etc.) retorna `false`
 * silenciosament. La UI sempre pot mostrar el feedback de "copiat".
 */

let _module: { setStringAsync?: (s: string) => Promise<void> } | null | undefined = undefined;

function loadClipboardModule(): { setStringAsync?: (s: string) => Promise<void> } | null {
    if (_module !== undefined) return _module;
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const mod = require('expo-clipboard');
        _module = (mod && typeof mod.setStringAsync === 'function') ? mod : null;
    } catch {
        _module = null;
    }
    return _module;
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
    if (!text) return false;
    const mod = loadClipboardModule();
    if (!mod || !mod.setStringAsync) return false;
    try {
        await mod.setStringAsync(text);
        return true;
    } catch {
        return false;
    }
}
