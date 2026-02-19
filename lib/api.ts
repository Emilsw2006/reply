import { Influencer, Generation } from './types';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const api = {
    createInfluencer: async (data: Omit<Influencer, 'id' | 'createdAt'>): Promise<Influencer> => {
        console.log('[API] createInfluencer', data);
        await delay(800);
        return {
            id: Math.random().toString(36).substr(2, 9),
            ...data,
            createdAt: new Date().toISOString(),
        };
    },

    createGeneration: async (influencerId: string, sourceMediaUri: string): Promise<Generation> => {
        console.log('[API] createGeneration', { influencerId, sourceMediaUri });
        await delay(1200);
        return {
            id: Math.random().toString(36).substr(2, 9),
            influencerId,
            sourceMediaUrl: sourceMediaUri,
            status: 'processing',
            createdAt: new Date().toISOString(),
        };
    },

    // Simulate status polling or socket update
    checkGenerationStatus: async (generationId: string): Promise<{ status: Generation['status'], url?: string }> => {
        await delay(500);
        return {
            status: 'completed',
            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
        };
    }
};
