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
    hasAcceptedLegal: boolean;

    setSession: (session: Session | null) => void;
    setUser: (user: UserProfile | null) => void;
    setHasSeenOnboarding: (seen: boolean) => void;
    setHasAcceptedLegal: (accepted: boolean) => void;
    checkSession: (providedSession?: Session | null) => Promise<void>;

    // Influencer Actions
    fetchInfluencers: () => Promise<void>;
    createInfluencer: (name: string, imageUri: string | null, prompt?: string) => Promise<void>;
    createGeneration: (type: 'motion' | 'multishot' | 'edit', influencerId: string | null, mediaUri: string, prompt?: string, originalVideoUri?: string) => Promise<void>;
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
    fetchUser: () => Promise<void>;
}

// Helper to upload file to Supabase Storage
// Helper to upload file to Supabase Storage
import * as FileSystem from 'expo-file-system/legacy';
// import { decode } from 'base64-arraybuffer'; // Removed unused import to fix lint

export const uploadFile = async (uri: string, path: string) => {
    try {
        let localUri = uri;

        // 1. Handle base64 data URIs directly (returned by Gemini)
        if (uri.startsWith('data:')) {
            const mimeType = uri.split(';')[0].split(':')[1] || 'image/png';
            const base64 = uri.split(',')[1];

            // Manual decode to array buffer, much safer for RN than fetch() on large data URIs
            const binaryString = atob(base64);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }

            console.log(`Uploading base64 ArrayBuffer to Supabase (type: ${mimeType})...`);
            const { data, error } = await supabase.storage.from('media').upload(path, bytes.buffer, {
                contentType: mimeType,
                upsert: true
            });
            if (error) {
                console.error('Supabase Upload Error (base64):', error);
                throw error;
            }

            const { data: { publicUrl } } = supabase.storage.from('media').getPublicUrl(path);
            return publicUrl;
        }

        // 2. If remote URI (Wavespeed/HTTP), download it first for native handling
        if (uri.startsWith('http://') || uri.startsWith('https://')) {
            const filename = uri.split('/').pop()?.split('?')[0] || `temp_${Date.now()}.mp4`;
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;
            console.log(`Downloading remote file before upload to ${fileUri}...`);
            const downloadResult = await FileSystem.downloadAsync(uri, fileUri);
            if (downloadResult.status !== 200) {
                throw new Error(`Failed to download remote file: ${downloadResult.status}`);
            }
            localUri = downloadResult.uri;
        }

        // Infer content type for file paths
        let extension = localUri.split('.').pop()?.toLowerCase() || 'jpg';
        // Handle query params in uri just in case
        extension = extension.split('?')[0];

        let contentType = 'image/jpeg';
        if (extension === 'mp4') contentType = 'video/mp4';
        else if (extension === 'mov') contentType = 'video/quicktime'; // Use correct MIME type for QuickTime containers
        else if (extension === 'png') contentType = 'image/png';
        else if (extension === 'webp') contentType = 'image/webp';

        // 3. Read file as base64 and convert to ArrayBuffer
        // React Native's fetch().blob() often uploads 0 bytes to Supabase for large files on iOS
        console.log(`Reading local file to Base64: ${localUri}`);
        const base64Str = await FileSystem.readAsStringAsync(localUri, {
            encoding: FileSystem.EncodingType.Base64,
        });

        // Manual decode to array buffer
        const binaryString = atob(base64Str);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        console.log(`Uploading ArrayBuffer to Supabase (size: ${bytes.length}, type: ${contentType})...`);
        const { data, error } = await supabase.storage.from('media').upload(path, bytes.buffer, {
            contentType: contentType,
            upsert: true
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
            hasAcceptedLegal: false,
            influencers: [],
            generations: [],

            setSession: (session) => set({ session }),
            setUser: (user) => set({ user }),
            setHasSeenOnboarding: (seen) => set({ hasSeenOnboarding: seen }),
            setHasAcceptedLegal: (accepted) => set({ hasAcceptedLegal: accepted }),

            checkSession: async (providedSession) => {
                console.log("store: checkSession() started", providedSession ? "(with provided session)" : "(fetching from SDK)");
                try {
                    let session = providedSession;

                    if (session === undefined) {
                        console.log("store: Calling supabase.auth.getSession()...");
                        const { data: { session: fetchedSession }, error: sessionError } = await supabase.auth.getSession();
                        console.log("store: getSession() returned. session =", !!fetchedSession, "error =", sessionError);
                        if (sessionError) throw sessionError;
                        session = fetchedSession;
                    }

                    if (session) {
                        set({ session });
                        if (session.user) {
                            console.log(`store: Querying profile for user ${session.user.id} (${session.user.email})...`);
                            const { data: profile, error: profileError } = await supabase
                                .from('profiles')
                                .select('*')
                                .eq('id', session.user.id)
                                .single();

                            console.log("store: Profile query returned. profile =", !!profile, "error =", profileError);

                            console.log("store: Profile query returned. Full Data:", JSON.stringify(profile, null, 2));

                            if (profile) {
                                // Sync legal acceptance: if user accepted in onboarding (AsyncStorage) but profile has no timestamp
                                const { hasAcceptedLegal, recordLegalAcceptanceInSupabase, acceptLegal } = await import('./legal');
                                const localAccepted = await hasAcceptedLegal();

                                if (profile.terms_accepted_at) {
                                    set({ hasAcceptedLegal: true });
                                    if (!localAccepted) await acceptLegal();
                                } else if (localAccepted) {
                                    set({ hasAcceptedLegal: true });
                                    recordLegalAcceptanceInSupabase(supabase, session.user.id).catch(() => { });
                                }

                                // Self-healing: If profile has no name, but Auth Metadata does (Google/Apple), sync it back
                                const authName = session.user.user_metadata?.full_name || session.user.user_metadata?.name;
                                if (!profile.full_name && authName) {
                                    console.log("store: Syncing name from Auth metadata to profile...", authName);
                                    supabase.from('profiles').update({ full_name: authName }).eq('id', session.user.id).then();
                                }

                                const userData = {
                                    id: profile.id,
                                    email: profile.email,
                                    full_name: profile.full_name || authName || '',
                                    credits: profile.credits ?? 0,
                                    tier: profile.tier || 'free',
                                };
                                console.log("store: Setting user state with credits:", userData.credits);
                                set({ user: userData });
                            } else {
                                // Profile missing (OAuth users, trigger failed, or DB reset): create it now (self-healing)
                                const authName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || '';
                                const email = session.user.email ?? '';
                                console.log("store: Profile missing, creating...", session.user.id);
                                const { error: insertError } = await supabase.from('profiles').upsert({
                                    id: session.user.id,
                                    email,
                                    full_name: authName || email.split('@')[0] || '',
                                }, { onConflict: 'id' });
                                if (insertError) {
                                    console.warn("store: Failed to create profile:", insertError.message);
                                } else {
                                    console.log("store: Profile created successfully");
                                }
                                // Sync legal acceptance for new users who accepted in onboarding
                                const { hasAcceptedLegal, recordLegalAcceptanceInSupabase } = await import('./legal');
                                if (await hasAcceptedLegal()) {
                                    recordLegalAcceptanceInSupabase(supabase, session.user.id).catch(() => { });
                                }
                                set({
                                    user: { id: session.user.id, email: session.user.email!, full_name: authName, credits: 10, tier: 'free' }
                                });
                            }

                            // Load Data (non-blocking)
                            console.log("store: Syncing data (non-blocking)...");
                            get().fetchInfluencers();
                            get().fetchGenerations();

                            // Sync with RevenueCat
                            if (session.user.id) {
                                try {
                                    // Don't run this in Expo Go as it doesn't support real RevenueCat keys
                                    const Constants = require('expo-constants').default;
                                    const isExpoGo = Constants.appOwnership === 'expo';

                                    if (!isExpoGo) {
                                        const Purchases = require('react-native-purchases').default;
                                        await Purchases.logIn(session.user.id);
                                        console.log("RevenueCat: User logged in successfully", session.user.id);
                                    } else {
                                        console.log("RevenueCat: Skipping logIn in Expo Go.");
                                    }
                                } catch (e) {
                                    console.warn("RevenueCat (store): logIn error", e);
                                }
                            }
                        }
                    } else {
                        console.log("store: No session, clearing state...");
                        set({ session: null, user: null });
                    }
                    console.log("store: checkSession() finished successfully");
                } catch (e: any) {
                    console.warn("store: Error in checkSession:", e);
                    // Invalid/expired refresh token: clear session and sign out to remove stale tokens
                    const msg = String(e?.message || e?.msg || e?.error_description || '');
                    const isAuthError = msg.includes('Refresh Token') || msg.includes('refresh_token') ||
                        msg.includes('Invalid') || msg.includes('AuthApiError') || msg.includes('Not Found');
                    if (isAuthError) {
                        set({ session: null, user: null });
                        supabase.auth.signOut().catch(() => { });
                    }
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

            createInfluencer: async (name, imageUri, prompt) => {
                const user = get().user;
                if (!user) throw new Error("User not authenticated");

                await ensureProfile(user); // Ensure integrity

                let finalImageUri = imageUri;

                if (!finalImageUri) throw new Error("No image provided.");

                const fileName = `${user.id}/${Date.now()}_avatar.jpg`;
                const publicUrl = await uploadFile(finalImageUri, fileName);

                const { error } = await supabase.from('influencers').insert({
                    user_id: user.id,
                    name,
                    image_url: publicUrl
                });

                if (error) throw error;
                await get().fetchInfluencers(); // Refresh list
            },

            createGeneration: async (type, influencerId, mediaUri, prompt, originalVideoUri) => {
                const user = get().user;
                if (!user) throw new Error("User not authenticated");

                await ensureProfile(user); // Ensure integrity

                // Only upload if it's a local file; skip if already a remote URL
                let publicUrl = mediaUri;
                if (!mediaUri.startsWith('http')) {
                    const ext = type === 'motion' ? 'mp4' : 'jpg';
                    const fileName = `${user.id}/${Date.now()}_${type}.${ext}`;
                    publicUrl = await uploadFile(mediaUri, fileName);
                }

                const payload: any = {
                    user_id: user.id,
                    type,
                    status: 'completed',
                };

                if (influencerId) payload.influencer_id = influencerId;

                if (type === 'motion') {
                    payload.video_url = publicUrl;
                } else {
                    payload.image_url = publicUrl;
                }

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
                const safeStringify = (obj: any): string => {
                    try {
                        if (obj == null) return 'null';
                        if (typeof obj === 'string') return obj;
                        if (obj instanceof Error) return JSON.stringify({ message: obj.message, stack: obj.stack });
                        return JSON.stringify(obj, (_, v) => (typeof v === 'function' ? '[Function]' : v), 2);
                    } catch {
                        try { return String(obj); } catch { return '[Unserializable]'; }
                    }
                };
                try {
                    // Use console.warn to avoid triggering React Native's red error overlay
                    console.warn(`[${context}] Error:`, message);
                    if (details) console.warn('Error Details:', safeStringify(details));

                    const payload = {
                        user_id: user?.id || null,
                        error_message: message,
                        context: context,
                        details: details ? safeStringify(details) : null,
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

            fetchUser: async () => {
                const session = get().session;
                if (!session?.user) return;

                const { data: profile, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', session.user.id)
                    .maybeSingle(); // won't error if 0 rows

                if (profile) {
                    set((state) => {
                        const baseUser = state.user ?? {
                            id: profile.id,
                            email: profile.email ?? session!.user!.email ?? '',
                            full_name: profile.full_name ?? '',
                        };
                        return {
                            user: {
                                ...baseUser,
                                credits: profile.credits ?? 0,
                                tier: profile.tier || 'free',
                                full_name: profile.full_name || baseUser.full_name || '',
                            },
                        };
                    });
                } else if (error) {
                    console.error("store: fetchUser() error:", error);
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
                hasAcceptedLegal: state.hasAcceptedLegal,
            }),
        }
    )
);
