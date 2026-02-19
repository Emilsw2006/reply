export const API_CONFIG = {
    // Replace with actual API URL or use environment variable
    baseUrl: process.env.EXPO_PUBLIC_API_URL || 'https://api.influ-ai.com/v1',
    timeout: 10000,
    endpoints: {
        auth: {
            login: '/auth/login',
            register: '/auth/register',
            user: '/auth/me',
        },
        influencers: {
            list: '/influencers',
            create: '/influencers',
            detail: (id: string) => `/influencers/${id}`,
        },
        generations: {
            list: '/generations',
            create: '/generations',
            status: (id: string) => `/generations/${id}/status`,
        }
    }
};
