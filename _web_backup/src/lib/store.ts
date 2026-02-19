import { create } from 'zustand';
import { Influencer, Generation } from '@/lib/types';

interface AppState {
    activeInfluencer: Influencer | null;
    influencers: Influencer[];
    generations: Generation[];
    setActiveInfluencer: (influencer: Influencer | null) => void;
    addInfluencer: (influencer: Influencer) => void;
    addGeneration: (generation: Generation) => void;
    updateGenerationStatus: (id: string, status: Generation['status'], outputUrl?: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
    activeInfluencer: null,
    influencers: [],
    generations: [],
    setActiveInfluencer: (influencer) => set({ activeInfluencer: influencer }),
    addInfluencer: (influencer) =>
        set((state) => ({ influencers: [...state.influencers, influencer] })),
    addGeneration: (generation) =>
        set((state) => ({ generations: [generation, ...state.generations] })),
    updateGenerationStatus: (id, status, outputUrl) =>
        set((state) => ({
            generations: state.generations.map((g) =>
                g.id === id ? { ...g, status, outputVideoUrl: outputUrl || g.outputVideoUrl } : g
            ),
        })),
}));
