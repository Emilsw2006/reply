export interface Influencer {
  id: string;
  name: string;
  description: string;
  seedImages: string[]; // URLs
  perspectives: Record<string, string>; // { "front": "url", "side": "url" }
  createdAt: string;
}

export interface Generation {
  id: string;
  influencerId: string;
  referenceVideoUrl: string;
  outputVideoUrl?: string;
  status: 'uploading' | 'processing' | 'completed' | 'failed';
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  avatarUrl?: string;
}
