import AsyncStorage from '@react-native-async-storage/async-storage';

export type TopUpEvent = { t: number; cents: number };

const MAX_EVENTS = 800;

function storageKey(userId: string) {
    return `reply_topup_events_v1_${userId}`;
}

export async function loadTopUpEvents(userId: string): Promise<TopUpEvent[]> {
    if (!userId) return [];
    try {
        const raw = await AsyncStorage.getItem(storageKey(userId));
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
            (e): e is TopUpEvent =>
                typeof e === 'object' &&
                e !== null &&
                typeof (e as TopUpEvent).t === 'number' &&
                typeof (e as TopUpEvent).cents === 'number' &&
                (e as TopUpEvent).cents > 0
        );
    } catch {
        return [];
    }
}

/** Després d’una compra de saldo completada a l’app (consumible). */
export async function appendTopUpEvent(userId: string, cents: number): Promise<void> {
    if (!userId || cents <= 0) return;
    const prev = await loadTopUpEvents(userId);
    const next = [...prev, { t: Date.now(), cents }].slice(-MAX_EVENTS);
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
}

function dayKeyLocal(ts: number): string {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function aggregateTopUpsByDayInMonth(
    year: number,
    monthIndex: number,
    events: TopUpEvent[]
): { totalCents: number; bars: { day: number; cents: number; pct: number }[] } {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    const keys: Record<string, number> = {};
    for (let d = 1; d <= lastDay; d++) {
        const k = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        keys[k] = 0;
    }
    for (const e of events) {
        const k = dayKeyLocal(e.t);
        if (keys[k] !== undefined) keys[k] += e.cents;
    }
    let totalCents = 0;
    const raw: { day: number; cents: number }[] = [];
    for (let d = 1; d <= lastDay; d++) {
        const k = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const c = keys[k] ?? 0;
        totalCents += c;
        raw.push({ day: d, cents: c });
    }
    const maxCents = Math.max(...raw.map((r) => r.cents), 1);
    const bars = raw.map((r) => ({
        ...r,
        pct: maxCents > 0 ? (r.cents / maxCents) * 100 : 0,
    }));
    return { totalCents, bars };
}

export function startOfMonth(d: Date): Date {
    const x = new Date(d);
    x.setDate(1);
    x.setHours(0, 0, 0, 0);
    return x;
}

export function addMonths(d: Date, delta: number): Date {
    const x = new Date(d);
    x.setMonth(x.getMonth() + delta);
    return startOfMonth(x);
}
