export interface Influencer {
    id: string;
    name: string;
    bio: string;
    seedImages: string[]; // URLs
    stylePreset: 'realistic' | 'anime' | '3d';
    createdAt: string;
}

export interface Generation {
    id: string;
    influencerId: string;
    sourceMediaUrl: string; // The driving video/image
    referenceImageUrl?: string; // Optional override
    outputUrl?: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    createdAt: string;
}

export interface UserProfile {
    id: string;
    username: string;
    fullName: string;
    avatarUrl?: string;
    tier: 'free' | 'pro';
}
