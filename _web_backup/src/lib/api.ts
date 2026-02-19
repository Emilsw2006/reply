import { Influencer, Generation } from './types';

// Mock function to simulate API delay
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const api = {
    createInfluencer: async (data: Omit<Influencer, 'id' | 'createdAt' | 'perspectives'>): Promise<Influencer> => {
        console.log('API: createInfluencer', data);
        await delay(1000);
        return {
            id: crypto.randomUUID(),
            ...data,
            perspectives: { front: 'https://placehold.co/400x600?text=Front', side: 'https://placehold.co/400x600?text=Side' },
            createdAt: new Date().toISOString(),
        };
    },

    getInfluencers: async (): Promise<Influencer[]> => {
        console.log('API: getInfluencers');
        await delay(500);
        return [];
    },

    createGeneration: async (influencerId: string, videoFile: File): Promise<Generation> => {
        console.log('API: createGeneration', { influencerId, videoFile });
        await delay(1500); // Simulate upload
        return {
            id: crypto.randomUUID(),
            influencerId,
            referenceVideoUrl: URL.createObjectURL(videoFile),
            status: 'processing',
            createdAt: new Date().toISOString(),
        };
    },

    getGenerations: async (influencerId: string): Promise<Generation[]> => {
        console.log('API: getGenerations', influencerId);
        await delay(500);
        return [];
    },

    checkGenerationStatus: async (generationId: string): Promise<Generation['status']> => {
        console.log('API: checkGenerationStatus', generationId);
        await delay(500);
        return 'completed'; // Mocking auto-completion
    }
};
