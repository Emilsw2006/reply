import { create } from 'zustand';

interface ReminderState {
    visible: boolean;
    resolve: ((accepted: boolean) => void) | null;
    show: () => Promise<boolean>;
    hide: (accepted: boolean) => void;
}

export const useReminderStore = create<ReminderState>((set, get) => ({
    visible: false,
    resolve: null,
    show: () =>
        new Promise((resolve) => {
            set({ visible: true, resolve });
        }),
    hide: (accepted: boolean) => {
        const { resolve } = get();
        resolve?.(accepted);
        set({ visible: false, resolve: null });
    },
}));
