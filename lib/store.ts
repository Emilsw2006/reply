import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { Session } from '@supabase/supabase-js';

export interface Influencer {
    id: string;
    name: string;
    image: string; // Main display image
    references: string[]; // User uploaded/edited images
    multishots: string[]; // Generated perspectives
    perspectives?: string[]; // Deprecated, mapped to multishots
}

export interface Generation {
    id: string;
    type: 'motion' | 'multishot' | 'edit';
    image_url?: string;
    video_url?: string;
    status: 'pending' | 'completed' | 'failed';
    created_at: string;
    influencer_id: string;
    prompt?: string;
    original_video_url?: string;
}

interface UserProfile {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
    credits?: number;
    tier?: 'free' | 'starter' | 'pro';
    subscription_period?: 'monthly' | 'yearly';
}

interface State {
    session: Session | null;
    user: UserProfile | null;
    influencers: Influencer[];
    generations: Generation[];
    selectedInfluencerId: string | null;
    hasSeenOnboarding: boolean;

    setSession: (session: Session | null) => void;
    setUser: (user: UserProfile | null) => void;
    setHasSeenOnboarding: (seen: boolean) => void;
    checkSession: () => Promise<void>;

    // Influencer Actions
    fetchInfluencers: () => Promise<void>;
    createInfluencer: (name: string, imageUri: string) => Promise<void>;
    createGeneration: (type: 'motion' | 'multishot' | 'edit', influencerId: string | null, mediaUri: string, prompt?: string) => Promise<void>;
    fetchGenerations: () => Promise<void>; // For History

    selectInfluencer: (id: string) => void;
    deleteInfluencer: (id: string) => Promise<void>;
    deleteGeneration: (id: string) => Promise<void>;
    updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
    signOut: () => Promise<void>;

    // Credit System
    checkCredits: (cost: number) => boolean;
    deductCredits: (amount: number) => Promise<boolean>;

    // Error Logging
    logError: (message: string, context: string, details?: any) => Promise<void>;
}

// Helper to upload file to Supabase Storage
// Helper to upload file to Supabase Storage
import * as FileSystem from 'expo-file-system/legacy';
// import { decode } from 'base64-arraybuffer'; // Removed unused import to fix lint

export const uploadFile = async (uri: string, path: string) => {
    try {
        let arrayBuffer: ArrayBuffer | null = null;

        if (uri.startsWith('data:')) {
            // 1. Handle Data URI directly
            const base64 = uri.split(',')[1];
            arrayBuffer = base64ToArrayBuffer(base64);
        } else {
            // 2. Handle File URI (file://) or Remote URI (http/https) -> Fetch
            // React Native fetch supports file:// URIs directly
            const response = await fetch(uri);
            arrayBuffer = await response.arrayBuffer();
        }

        if (!arrayBuffer) throw new Error("Failed to create ArrayBuffer from URI");

        // Infer content type
        const extension = uri.split('.').pop()?.toLowerCase() || 'jpg';
        const contentType = extension === 'mp4' ? 'video/mp4' : 'image/jpeg';

        const { data, error } = await supabase.storage.from('media').upload(path, arrayBuffer, {
            contentType: contentType,
            upsert: false
        });

        if (error) {
            console.error('Supabase Upload Error:', error);
            throw error;
        }

        const { data: { publicUrl } } = supabase.storage.from('media').getPublicUrl(path);
        return publicUrl;
    } catch (err) {
        console.error('File Upload Failed:', err);
        throw err;
    }
};

// Polyfill-like helper for Base64 -> ArrayBuffer
// Using global atob which is available in Expo/RN
function base64ToArrayBuffer(base64: string) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

// Helper to ensure profile exists (Self-healing for DB resets)
const ensureProfile = async (user: UserProfile) => {
    const { data } = await supabase.from('profiles').select('id').eq('id', user.id).single();
    if (!data) {
        console.log("Profile missing, recreating...", user.id);
        const { error } = await supabase.from('profiles').insert({
            id: user.id,
            email: user.email,
            full_name: user.full_name || '',
            avatar_url: ''
        });
        if (error) {
            console.error("Failed to ensure profile:", error);
            throw new Error("Could not create user profile. Please logout and login again.");
        }
    }
};

export const useStore = create<State>()(
    persist(
        (set, get) => ({
            session: null,
            user: null,
            selectedInfluencerId: null,
            hasSeenOnboarding: false,
            influencers: [],
            generations: [],

            setSession: (session) => set({ session }),
            setUser: (user) => set({ user }),
            setHasSeenOnboarding: (seen) => set({ hasSeenOnboarding: seen }),

            checkSession: async () => {
                const { data: { session } } = await supabase.auth.getSession();
                if (session) {
                    set({ session });
                    if (session.user) {
                        const { data: profile } = await supabase
                            .from('profiles')
                            .select('*')
                            .eq('id', session.user.id)
                            .single();

                        set({
                            user: profile ? { ...profile } : {
                                id: session.user.id,
                                email: session.user.email!,
                                full_name: session.user.user_metadata?.full_name,
                                credits: 10, // Default for new users if not in DB yet (though ensureProfile should handle this)
                                tier: 'free'
                            }
                        });

                        // Load Data
                        get().fetchInfluencers();
                        get().fetchGenerations();
                    }
                } else {
                    // Session invalid or expired/missing
                    get().signOut();
                }
            },

            fetchInfluencers: async () => {
                const { data, error } = await supabase
                    .from('influencers')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (!error && data) {
                    const mapped = data.map((item: any) => ({
                        id: item.id,
                        name: item.name,
                        image: item.image_url,
                        references: [], // could fetch from influencer_references table
                        multishots: [],
                    }));
                    set({ influencers: mapped });
                }
            },

            createInfluencer: async (name, imageUri) => {
                const user = get().user;
                if (!user) throw new Error("User not authenticated");

                await ensureProfile(user); // Ensure integrity

                const fileName = `${user.id}/${Date.now()}_avatar.jpg`;
                const publicUrl = await uploadFile(imageUri, fileName);

                const { error } = await supabase.from('influencers').insert({
                    user_id: user.id,
                    name,
                    image_url: publicUrl
                });

                if (error) throw error;
                await get().fetchInfluencers(); // Refresh list
            },

            createGeneration: async (type, influencerId, mediaUri, prompt) => {
                const user = get().user;
                if (!user) throw new Error("User not authenticated");

                await ensureProfile(user); // Ensure integrity

                const ext = type === 'motion' ? 'mp4' : 'jpg';
                const fileName = `${user.id}/${Date.now()}_${type}.${ext}`;
                const publicUrl = await uploadFile(mediaUri, fileName);

                const payload: any = {
                    user_id: user.id,
                    type,
                    status: 'completed',
                };

                // Only set influencer_id if it's a valid UUID
                if (influencerId) {
                    payload.influencer_id = influencerId;
                }

                if (type === 'motion') {
                    payload.video_url = publicUrl;
                    payload.original_video_url = publicUrl;
                }
                else payload.image_url = publicUrl;

                if (prompt) payload.prompt = prompt;

                const { error } = await supabase.from('generations').insert(payload);
                if (error) throw error;

                await get().fetchGenerations();
            },

            fetchGenerations: async () => {
                const { data, error } = await supabase
                    .from('generations')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (!error && data) {
                    set({ generations: data as Generation[] });
                }
            },

            selectInfluencer: (id) => set({ selectedInfluencerId: id }),

            deleteInfluencer: async (id) => {
                const state = get();
                const influencer = state.influencers.find(i => i.id === id);
                const relatedGenerations = state.generations.filter(g => g.influencer_id === id);

                const pathsToRemove: string[] = [];

                // 1. Collect Influencer Image
                if (influencer?.image) {
                    const path = influencer.image.split('/media/').pop();
                    if (path) pathsToRemove.push(path);
                }

                // 2. Collect Generation Files
                relatedGenerations.forEach(g => {
                    if (g.image_url) {
                        const path = g.image_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }
                    if (g.video_url) {
                        const path = g.video_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }
                    if (g.original_video_url && g.original_video_url !== g.video_url) {
                        const path = g.original_video_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }
                });

                // 3. Delete All Files from Storage
                if (pathsToRemove.length > 0) {
                    try {
                        // Supabase remove limit is usually around 100, assuming we're safe or loop if needed
                        // But for a single influencer it's likely fine.
                        await supabase.storage.from('media').remove(pathsToRemove);
                    } catch (e) {
                        console.error("Error cleaning up influencer files:", e);
                    }
                }

                // 4. Delete Generation Records (Explicitly)
                if (relatedGenerations.length > 0) {
                    const { error: genError } = await supabase
                        .from('generations')
                        .delete()
                        .eq('influencer_id', id);

                    if (genError) console.error("Failed to delete related generations", genError);
                }

                // 5. Delete Influencer Record
                const { error } = await supabase.from('influencers').delete().eq('id', id);
                if (error) {
                    console.error("Failed to delete influencer", error);
                    return; // Stop if main delete fails? Or continue to clear state?
                    // If DB delete fails, state should probably reflect DB.
                }

                // 6. Optimistic update
                set((state) => ({
                    influencers: state.influencers.filter((i) => i.id !== id),
                    generations: state.generations.filter((g) => g.influencer_id !== id),
                }));
            },

            deleteGeneration: async (id) => {
                // 1. Delete Files from Storage
                const generation = get().generations.find(g => g.id === id);
                if (generation) {
                    const pathsToRemove: string[] = [];

                    if (generation.image_url) {
                        const path = generation.image_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }
                    if (generation.video_url) {
                        const path = generation.video_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }
                    // original_video_url might be same as video_url, check to avoid duplicate delete attempt
                    if (generation.original_video_url && generation.original_video_url !== generation.video_url) {
                        const path = generation.original_video_url.split('/media/').pop();
                        if (path) pathsToRemove.push(path);
                    }

                    if (pathsToRemove.length > 0) {
                        try {
                            await supabase.storage.from('media').remove(pathsToRemove);
                        } catch (e) {
                            console.error("Error cleaning up generation files:", e);
                        }
                    }
                }

                // 2. Delete DB Record
                const { error } = await supabase.from('generations').delete().eq('id', id);
                if (error) {
                    console.error("Failed to delete generation", error);
                    return;
                }

                // 3. Local Update
                set((state) => ({
                    generations: state.generations.filter((g) => g.id !== id),
                }));
            },

            updateProfile: async (updates) => {
                const user = get().user;
                if (!user) return;

                // Use upsert to handle cases where profile might be missing (e.g. after DB reset)
                const { error } = await supabase
                    .from('profiles')
                    .upsert({
                        id: user.id,
                        ...updates,
                        email: user.email // Required if inserting
                    });

                if (error) {
                    console.error("Failed to update/upsert profile", error);
                    throw error;
                }

                set((state) => ({
                    user: state.user ? { ...state.user, ...updates } : null
                }));
            },

            signOut: async () => {
                await supabase.auth.signOut();
                set({ session: null, user: null, influencers: [], generations: [], selectedInfluencerId: null });
            },

            checkCredits: (cost) => {
                const user = get().user;
                if (!user) return false;
                return (user.credits || 0) >= cost;
            },

            deductCredits: async (amount) => {
                const user = get().user;
                if (!user) return false;

                // Optimistic update
                const previousCredits = user.credits || 0;
                set({ user: { ...user, credits: Math.max(0, previousCredits - amount) } });

                try {
                    const { data, error } = await supabase.rpc('deduct_credits', {
                        user_uuid: user.id,
                        amount: amount
                    });

                    if (error) throw error;

                    // If RPC returns false (insufficient funds on server), rollback
                    if (data === false) {
                        set({ user: { ...user, credits: previousCredits } });
                        return false;
                    }
                    return true;

                } catch (err) {
                    console.error("Failed to deduct credits:", err);
                    // Rollback on network error
                    set({ user: { ...user, credits: previousCredits } });
                    return false;
                }
            },

            logError: async (message, context, details) => {
                const user = get().user;
                try {
                    // Always log to console for development visibility
                    console.error(`[${context}] Error:`, message);
                    if (details) console.error('Error Details:', JSON.stringify(details, null, 2));

                    const payload = {
                        user_id: user?.id || null,
                        error_message: message,
                        context: context,
                        details: details ? JSON.stringify(details) : null,
                    };

                    const { error } = await supabase.from('error_logs').insert(payload);

                    if (error) {
                        console.warn("Initial log failed, retrying without user_id:", error.message);
                        // Retry without user_id in case of Foreign Key violation (orphaned auth user)
                        const fallbackPayload = { ...payload, user_id: null };
                        const { error: retryError } = await supabase.from('error_logs').insert(fallbackPayload);
                        if (retryError) console.error("Failed to log error to Supabase (retry):", retryError);
                    }
                } catch (e) {
                    // Fallback to console if logging fails
                    console.error("Critical: Failed to execute logError", e);
                }
            },
        }),
        {
            name: 'influ-storage',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (state) => ({
                user: state.user,
                selectedInfluencerId: state.selectedInfluencerId,
                hasSeenOnboarding: state.hasSeenOnboarding,
            }),
        }
    )
);
