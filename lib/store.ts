import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { Session } from '@supabase/supabase-js';
import { chargeCentsImage } from './monetization';
import type { AppCurrencyDisplay } from './currencyDisplayTypes';
import { ensureRevenueCatConfigured } from './revenueCat';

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
    credits_spent?: number;
}

interface UserProfile {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
    credits?: number;
    tier?: 'free' | 'starter' | 'pro' | 'premium';
    subscription_period?: 'monthly' | 'yearly';
    /** Origen de la subscripció: 'apple' (App Store / RevenueCat), 'web' (Stripe a replyapp.es), null = no subscrit. */
    subscription_source?: 'apple' | 'web' | string | null;
}

interface State {
    session: Session | null;
    user: UserProfile | null;
    influencers: Influencer[];
    generations: Generation[];
    selectedInfluencerId: string | null;
    hasSeenOnboarding: boolean;
    hasAcceptedLegal: boolean;
    onboardingStepIndex: number;
    pendingOnboardingReturn: boolean;
    /** UI: España / Europa → euros (0,85); resto → USD. */
    currencyDisplay: AppCurrencyDisplay;
    setCurrencyDisplay: (mode: AppCurrencyDisplay) => void;

    setSession: (session: Session | null) => void;
    setUser: (user: UserProfile | null) => void;
    setHasSeenOnboarding: (seen: boolean) => void;
    setHasAcceptedLegal: (accepted: boolean) => void;
    setOnboardingStepIndex: (index: number) => void;
    setPendingOnboardingReturn: (val: boolean) => void;
    checkSession: (providedSession?: Session | null) => Promise<void>;
    saveProfileFromOnboarding: (quizData: { name?: string; sector?: string; business?: string; goal?: string; source?: string }) => Promise<void>;

    // Influencer Actions
    fetchInfluencers: () => Promise<void>;
    createInfluencer: (name: string, imageUri: string | null, prompt?: string) => Promise<void>;
    createGeneration: (type: 'motion' | 'multishot' | 'edit', influencerId: string | null, mediaUri: string, prompt?: string, originalVideoUri?: string, thumbnailUri?: string, costCents?: number) => Promise<void>;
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
    startRealtimeSync: (userId: string) => () => void;
}

// Helper to upload file to Supabase Storage
// Helper to upload file to Supabase Storage
import * as FileSystem from 'expo-file-system/legacy';

export const uploadFile = async (uri: string, path: string) => {
    try {
        let localUri = uri;
        let contentType = 'image/jpeg';

        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("No session");

        // 1. Handle base64 data URIs — write to temp file
        if (uri.startsWith('data:')) {
            const parts = uri.split(',');
            const mimeType = parts[0].split(';')[0].split(':')[1] || 'image/png';
            contentType = mimeType;
            const base64 = parts[1];
            const tempFileName = `temp_upload_${Date.now()}.${contentType.includes('png') ? 'png' : 'jpg'}`;
            localUri = `${FileSystem.cacheDirectory}${tempFileName}`;
            await FileSystem.writeAsStringAsync(localUri, base64, {
                encoding: FileSystem.EncodingType.Base64,
            });
        } else if (uri.startsWith('http://') || uri.startsWith('https://')) {
            // 2. Download remote URIs
            const filename = uri.split('/').pop()?.split('?')[0] || `temp_${Date.now()}.jpg`;
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;
            const dl = await FileSystem.downloadAsync(uri, fileUri);
            if (dl.status !== 200) throw new Error(`Download failed: ${dl.status}`);
            localUri = dl.uri;
        }

        // Infer content type from extension
        const ext = localUri.split('.').pop()?.toLowerCase().split('?')[0] || 'jpg';
        if (!uri.startsWith('data:')) {
            if (ext === 'mp4') contentType = 'video/mp4';
            else if (ext === 'mov') contentType = 'video/quicktime';
            else if (ext === 'png') contentType = 'image/png';
            else if (ext === 'webp') contentType = 'image/webp';
        }

        // 3. Comprovar mida (per donar error clar en lloc de timeout silenciós)
        let fileSize = 0;
        try {
            const info = await FileSystem.getInfoAsync(localUri);
            fileSize = (info as any).size || 0;
        } catch { /* no-fatal */ }
        const fileSizeMB = fileSize / (1024 * 1024);
        if (fileSize > 0 && fileSizeMB > 50) {
            throw new Error(`Archivo demasiado grande (${fileSizeMB.toFixed(1)}MB). Máximo 50MB.`);
        }

        // 4. Pujar amb FileSystem.uploadAsync (BINARY_CONTENT + FOREGROUND) directament
        // a l'endpoint REST de Supabase Storage. Streaming des de disc (no carrega el fitxer
        // sencer a memòria com l'ArrayBuffer), que és el mètode recomanat per Expo/RN i el més
        // fiable en dispositiu real. Afegim reintents per als talls de connexió del simulador.
        const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
        const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
        const uploadUrl = `${supabaseUrl}/storage/v1/object/media/${path}`;
        console.log(`Uploading ${fileSizeMB.toFixed(1)}MB to media/${path} (${contentType})`);

        let lastErr: any = null;
        for (let attempt = 1; attempt <= 4; attempt++) {
            try {
                const res = await FileSystem.uploadAsync(uploadUrl, localUri, {
                    httpMethod: 'POST',
                    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
                    sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
                    headers: {
                        'Authorization': `Bearer ${session.access_token}`,
                        'apikey': anonKey,
                        'Content-Type': contentType,
                        'x-upsert': 'true',
                        'cache-control': '3600',
                    },
                });
                if (res.status >= 200 && res.status < 300) {
                    lastErr = null;
                    break;
                }
                // 4xx que no sigui de xarxa → error real, no reintentar
                lastErr = new Error(`Upload HTTP ${res.status}: ${(res.body || '').slice(0, 160)}`);
                if (res.status >= 400 && res.status < 500) {
                    console.error('[uploadFile] HTTP error (no retry):', res.status, res.body?.slice(0, 200));
                    break;
                }
            } catch (e: any) {
                lastErr = e;
                console.warn(`[uploadFile] intent ${attempt}/4 fallit: ${String(e?.message || e).slice(0, 120)}`);
            }
            if (attempt < 4) await new Promise(r => setTimeout(r, attempt * 1200)); // 1.2s, 2.4s, 3.6s
        }

        if (lastErr) {
            console.error('Supabase Upload Error:', lastErr);
            throw lastErr;
        }

        const { data: { publicUrl } } = supabase.storage.from('media').getPublicUrl(path);
        console.log('Upload success:', publicUrl);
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
            // Pantalla legal eliminada del flujo: sempre acceptat.
            hasAcceptedLegal: true,
            influencers: [],
            generations: [],

            setSession: (session) => set({ session }),
            setUser: (user) => set({ user }),
            setHasSeenOnboarding: (seen) => set({ hasSeenOnboarding: seen }),
            setHasAcceptedLegal: (accepted) => set({ hasAcceptedLegal: accepted }),
            onboardingStepIndex: 0,
            setOnboardingStepIndex: (index) => set({ onboardingStepIndex: index }),
            pendingOnboardingReturn: false,
            setPendingOnboardingReturn: (val) => set({ pendingOnboardingReturn: val }),

            currencyDisplay: 'usd',
            setCurrencyDisplay: (mode) => set({ currencyDisplay: mode }),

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

                    if (!session) {
                        console.log("store: No session, clearing state...");
                        set({ session: null, user: null });
                        return;
                    }

                    set({ session });

                    if (session.user) {
                        const prev = get().user;
                        if (!prev || prev.id !== session.user.id) {
                            const authName =
                                session.user.user_metadata?.full_name ||
                                session.user.user_metadata?.name ||
                                session.user.email?.split('@')[0] ||
                                '';
                            set({
                                user: {
                                    id: session.user.id,
                                    email: session.user.email ?? '',
                                    full_name: authName,
                                    credits: 0,
                                    tier: 'free',
                                    subscription_source: null,
                                },
                            });
                        }
                    }

                    console.log("store: checkSession() fast path done — profile & RC in background");

                    if (!session.user) {
                        return;
                    }

                    const sessionUserId = session.user.id;

                    void (async () => {
                        if (get().session?.user?.id !== sessionUserId) return;

                        try {
                            console.log(`store: Querying profile for user ${sessionUserId}...`);
                            const { data: profile, error: profileError } = await supabase
                                .from('profiles')
                                .select('*')
                                .eq('id', sessionUserId)
                                .single();

                            console.log("store: Profile query returned. profile =", !!profile, "error =", profileError);

                            if (get().session?.user?.id !== sessionUserId) return;

                            if (profile) {
                                const { hasAcceptedLegal, recordLegalAcceptanceInSupabase, acceptLegal } = await import('./legal');
                                const localAccepted = await hasAcceptedLegal();

                                if (profile.terms_accepted_at) {
                                    set({ hasAcceptedLegal: true });
                                    if (!localAccepted) await acceptLegal();
                                } else if (localAccepted) {
                                    set({ hasAcceptedLegal: true });
                                    recordLegalAcceptanceInSupabase(supabase, sessionUserId).catch(() => {});
                                }

                                const authName =
                                    get().session?.user?.user_metadata?.full_name ||
                                    get().session?.user?.user_metadata?.name;
                                if (!profile.full_name && authName) {
                                    console.log("store: Syncing name from Auth metadata to profile...", authName);
                                    supabase.from('profiles').update({ full_name: authName }).eq('id', sessionUserId).then();
                                }

                                const userData = {
                                    id: profile.id,
                                    email: profile.email,
                                    full_name: profile.full_name || authName || '',
                                    credits: profile.credits ?? 0,
                                    tier: profile.tier || 'free',
                                    subscription_source: (profile as any).subscription_source ?? null,
                                };
                                console.log("store: Setting user state with credits:", userData.credits);
                                set({ user: userData });
                            } else {
                                const s = get().session?.user;
                                const authName =
                                    s?.user_metadata?.full_name || s?.user_metadata?.name || s?.email?.split('@')[0] || '';
                                console.log("store: Profile missing, using auth metadata until onboarding complete");
                                set({
                                    user: {
                                        id: sessionUserId,
                                        email: s?.email ?? '',
                                        full_name: authName,
                                        credits: 0,
                                        tier: 'free',
                                        subscription_source: null,
                                    },
                                });
                            }

                            if (get().session?.user?.id !== sessionUserId) return;

                            console.log("store: Syncing data (non-blocking)...");
                            get().fetchInfluencers();
                            get().fetchGenerations();

                            try {
                                const Constants = require('expo-constants').default;
                                const isExpoGo = Constants.appOwnership === 'expo';
                                if (!isExpoGo && ensureRevenueCatConfigured()) {
                                    const Purchases = require('react-native-purchases').default;
                                    void Purchases.logIn(sessionUserId)
                                        .then(() => {
                                            console.log("RevenueCat: User logged in successfully", sessionUserId);
                                        })
                                        .catch((e: unknown) => {
                                            console.warn("RevenueCat (store): logIn error", e);
                                        });
                                } else {
                                    console.log("RevenueCat: Skipping logIn in Expo Go.");
                                }
                            } catch (e) {
                                console.warn("RevenueCat (store): logIn error", e);
                            }
                        } catch (bgErr) {
                            console.warn("store: checkSession background error:", bgErr);
                        }
                    })();

                    console.log("store: checkSession() finished successfully");
                } catch (e: any) {
                    console.warn("store: Error in checkSession:", e);
                    const msg = String(e?.message || e?.msg || e?.error_description || '');
                    const isAuthError = msg.includes('Refresh Token') || msg.includes('refresh_token') ||
                        msg.includes('Invalid') || msg.includes('AuthApiError') || msg.includes('Not Found');
                    if (isAuthError) {
                        set({ session: null, user: null });
                        supabase.auth.signOut().catch(() => { });
                    }
                }
            },

            saveProfileFromOnboarding: async (quizData) => {
                const session = get().session;
                if (!session?.user) {
                    console.warn("store: saveProfileFromOnboarding - no session");
                    return;
                }
                const authName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || '';
                const fullName = quizData?.name?.trim() || authName || session.user.email?.split('@')[0] || '';
                const { error } = await supabase.from('profiles').upsert({
                    id: session.user.id,
                    email: session.user.email ?? '',
                    full_name: fullName,
                    sector: quizData?.sector ?? null,
                    business: quizData?.business ?? null,
                    goal: quizData?.goal ?? null,
                    source: quizData?.source ?? null,
                    credits: get().user?.credits ?? 0,
                    tier: get().user?.tier || 'free',
                }, { onConflict: 'id' });
                if (error) {
                    console.error("store: saveProfileFromOnboarding error:", error);
                    throw error;
                }
                console.log("store: Profile created from onboarding");
                const { recordLegalAcceptanceInSupabase, hasAcceptedLegal } = await import('./legal');
                if (await hasAcceptedLegal()) {
                    recordLegalAcceptanceInSupabase(supabase, session.user.id).catch(() => { });
                }
                await get().fetchUser();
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

            createGeneration: async (type, influencerId, mediaUri, prompt, originalVideoUri, thumbnailUri, costCents) => {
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

                // Handle thumbnail for videos (useful for gallery previews)
                let publicThumbnailUrl = thumbnailUri;
                if (type === 'motion' && thumbnailUri && !thumbnailUri.startsWith('http')) {
                    const thumbFileName = `${user.id}/${Date.now()}_thumb.jpg`;
                    publicThumbnailUrl = await uploadFile(thumbnailUri, thumbFileName);
                }

                const payload: any = {
                    user_id: user.id,
                    type,
                    status: 'completed',
                };

                if (influencerId) payload.influencer_id = influencerId;

                if (type === 'motion') {
                    payload.video_url = publicUrl;
                    payload.image_url = publicThumbnailUrl; // Store thumbnail as image_url for videos
                } else {
                    payload.image_url = publicUrl;
                }

                if (prompt) payload.prompt = prompt;
                if (typeof costCents === 'number' && costCents > 0) payload.credits_spent = Math.round(costCents);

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

                    if (typeof data === 'number') {
                        set({ user: { ...user, credits: data } });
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
                        // Silent failure for Supabase logging to avoid infinite loops or confusing logs
                        console.warn("[logError] Supabase log failed (likely RLS or FK):", error.message);

                        // Retry once without user_id if it was an FK error
                        if (error.code === '23503' && payload.user_id) {
                            const { error: retryError } = await supabase.from('error_logs').insert({ ...payload, user_id: null });
                            if (retryError) console.warn("[logError] Supabase anonymous retry failed:", retryError.message);
                        }
                    }
                } catch (e) {
                    // Fallback to console if logging fails
                    console.error("Critical: Failed to execute logError", e);
                }
            },

            /** Obre canals Realtime de Supabase per profiles i generations.
             *  Retorna una funció de cleanup per tancar-los. */
            startRealtimeSync: (userId: string) => {
                const profileChannel = supabase
                    .channel(`profile:${userId}`)
                    .on(
                        'postgres_changes' as any,
                        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
                        (payload: any) => {
                            const profile = payload.new;
                            if (!profile) return;
                            set((state) => ({
                                user: state.user ? {
                                    ...state.user,
                                    credits: profile.credits ?? state.user.credits,
                                    tier: profile.tier || state.user.tier,
                                    subscription_source: profile.subscription_source ?? state.user.subscription_source,
                                    full_name: profile.full_name || state.user.full_name,
                                } : state.user,
                            }));
                        }
                    )
                    .subscribe();

                const genChannel = supabase
                    .channel(`generations:${userId}`)
                    .on(
                        'postgres_changes' as any,
                        { event: '*', schema: 'public', table: 'generations', filter: `user_id=eq.${userId}` },
                        () => {
                            // Refrescar la llista de generacions quan hi ha canvis
                            get().fetchGenerations();
                        }
                    )
                    .subscribe();

                return () => {
                    supabase.removeChannel(profileChannel);
                    supabase.removeChannel(genChannel);
                };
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
                                subscription_source: (profile as any).subscription_source ?? null,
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
                // hasAcceptedLegal NO es persisteix: la pantalla legal s'ha eliminat del flux,
                // sempre s'usa el default `true` per evitar que usuaris antics quedin bloquejats.
                onboardingStepIndex: state.onboardingStepIndex,
                pendingOnboardingReturn: state.pendingOnboardingReturn,
                currencyDisplay: state.currencyDisplay,
            }),
            onRehydrateStorage: () => (state) => {
                // Salvavides: força hasAcceptedLegal=true encara que vingui false d'una instal·lació anterior.
                if (state && state.hasAcceptedLegal !== true) {
                    state.hasAcceptedLegal = true;
                }
            },
        }
    )
);
