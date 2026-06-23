// ⚠️ La clau de Wavespeed NO s'exposa al client.
// Totes les crides a Wavespeed passen per Supabase Edge Functions (servidor).
// Si veus EXPO_PUBLIC_WAVESPEED_API_KEY al .env, elimina-la.

import * as FileSystem from 'expo-file-system/legacy';
import { uploadFile, useStore } from './store';
import { supabase } from './supabase';

// generateMultishot, pollWavespeedResult i editImageWithWavespeed eliminats:
// usaven EXPO_PUBLIC_WAVESPEED_API_KEY directament al client (risc de seguretat).
// Totes les generacions ara passen per Supabase Edge Functions.

/** Polling des del client — sense límit pràctic de temps. */
const pollFromClient = async (pollUrl: string, apiKey: string): Promise<string> => {
    const POLL_INTERVAL = 5000;
    const MAX_POLL = 720; // 60 min

    for (let i = 0; i < MAX_POLL; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL));

        let pollJson: any;
        try {
            const pollRes = await fetch(pollUrl, {
                headers: { Authorization: `Bearer ${apiKey}` },
            });
            pollJson = await pollRes.json();
        } catch {
            console.warn(`[Poll] Attempt ${i + 1} network error, retrying...`);
            continue;
        }

        const status = pollJson.data?.status || pollJson.status;
        if (i % 6 === 0) console.log(`[Poll] ${i + 1}: status=${status}`);

        if (status === 'completed' || status === 'succeeded') {
            const outputs = pollJson.data?.outputs || pollJson.outputs;
            if (outputs?.length > 0) {
                const out = outputs[0];
                const videoUrl = typeof out === 'string' ? out : (out?.url || out?.video || out?.video_url);
                if (videoUrl) return videoUrl;
            }
            continue;
        }

        if (status === 'failed') {
            const errMsg = pollJson.data?.error || pollJson.error || 'Generation failed';
            const errStr = typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
            if (errStr.includes('WORKER_RESOURCE_LIMIT')) {
                console.warn(`[Poll] WORKER_RESOURCE_LIMIT on ${i + 1}, continuing...`);
                continue;
            }
            throw new Error(errStr);
        }
    }

    throw new Error('Timeout waiting for generation (60 min)');
};

export const editImageWithWavespeedEdge = async (
    imageUri: string,
    prompt: string,
    model: 'flux' | 'nano_banana_edit' | 'nano_banana_text_to_image' | 'gpt_image_2_edit' | 'gpt_image_2_text_to_image' = 'flux'
) => {
    console.log(`[Wavespeed Edge] Starting ${model === 'flux' ? 'flux_edit' : model}...`);
    const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw new Error("Session error: " + sessionErr.message);
    if (!session) throw new Error("No session found");

    // Refresh access token if it's close to expiry (or if expires_at is missing)
    let accessToken = session.access_token;
    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
    if (!accessToken) throw new Error("No access token in session");
    if (expiresAt && Date.now() > expiresAt - 60_000) {
        console.log("[Wavespeed Edge] Access token near expiry, refreshing session...");
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (refreshErr) {
            console.warn("[Wavespeed Edge] Failed to refresh session:", refreshErr.message);
        } else if (refreshed.session?.access_token) {
            accessToken = refreshed.session.access_token;
            console.log("[Wavespeed Edge] Session refreshed successfully.");
        }
    }

    // Ensure we have a remote URL for the Edge Function (Wavespeed requires http/https)
    let remoteImageUrl = imageUri;
    if (imageUri && !imageUri.startsWith('http')) {
        console.log("[Wavespeed Edge] Uploading local image to Supabase Storage...", imageUri);
        const fileName = `wavespeed_inputs/${Date.now()}_flux_edit.jpg`;
        remoteImageUrl = await uploadFile(imageUri, fileName);
        console.log("[Wavespeed Edge] Uploaded to:", remoteImageUrl);
    }

    const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-wavespeed-image`;
    console.log("[Wavespeed Edge] Calling Edge Function at:", functionUrl);

    const doCall = async (token: string) => fetch(functionUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
        },
        body: JSON.stringify({
            type:
                model === 'gpt_image_2_text_to_image'
                    ? 'gpt_image_2_text_to_image'
                    : model === 'gpt_image_2_edit'
                      ? 'gpt_image_2_edit'
                      : model === 'nano_banana_text_to_image'
                        ? 'nano_banana_text_to_image'
                        : model === 'nano_banana_edit'
                          ? 'nano_banana_edit'
                          : (remoteImageUrl ? 'flux_edit' : 'flux_generate'),
            prompt,
            imageUrl: remoteImageUrl || null,
        }),
    });

    let response = await doCall(accessToken);

    const text = await response.text();

    if (!response.ok) {
        // If JWT is invalid/expired, try one refresh+retry before fallthrough
        if (response.status === 401 && text.includes("Invalid JWT")) {
            console.warn("[Wavespeed Edge] Invalid JWT from Edge, attempting refresh+retry...");
            const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
            if (!refreshErr && refreshed.session?.access_token) {
                accessToken = refreshed.session.access_token;
                response = await doCall(accessToken);
                const retryText = await response.text();
                if (!response.ok) {
                    console.warn("[Wavespeed Edge] Retry after refresh failed:", retryText.substring(0, 300));
                    throw new Error(retryText.substring(0, 200) || `Edge Function Error (${response.status})`);
                }
                // success after retry
                let retryData: any;
                try {
                    retryData = JSON.parse(retryText);
                } catch (e) {
                    console.warn("[Wavespeed Edge] Invalid JSON from Edge Function (retry):", retryText.substring(0, 200));
                    throw new Error("Invalid JSON from generate-wavespeed-image (retry)");
                }
                const retryImageUrl = retryData?.imageUrl;
                if (!retryImageUrl) {
                    throw new Error("No image URL returned from generate-wavespeed-image (retry)");
                }
                console.log("[Wavespeed Edge] Success after retry. Image URL:", retryImageUrl);
                return retryImageUrl;
            }
        }

        console.warn("[Wavespeed Edge] Edge Function error:", text.substring(0, 300));
        let parsed: { error?: string } = {};
        try { parsed = JSON.parse(text); } catch { /* ignore */ }
        const msg = parsed.error || text;
        throw new Error(msg.substring(0, 200) || `Edge Function Error (${response.status})`);
    }

    let data: any;
    try {
        data = JSON.parse(text);
    } catch (e) {
        console.warn("[Wavespeed Edge] Invalid JSON from Edge Function:", text.substring(0, 200));
        throw new Error("Invalid JSON from generate-wavespeed-image");
    }

    // Async mode: edge function returns pollUrl, client polls
    if (data?.pollUrl && data?.wavespeedApiKey) {
        console.log("[Wavespeed Edge] Async mode, polling from client...", data.requestId);
        const resultUrl = await pollFromClient(data.pollUrl, data.wavespeedApiKey);
        console.log("[Wavespeed Edge] Poll done. Result:", resultUrl);
        return resultUrl;
    }

    const imageUrl = data?.imageUrl;
    if (!imageUrl) {
        console.warn("[Wavespeed Edge] No imageUrl in response:", data);
        throw new Error("No image URL returned from generate-wavespeed-image");
    }

    console.log("[Wavespeed Edge] Success. Image URL:", imageUrl);
    return imageUrl;
};


export const editImageWithGeminiMulti = async (imageUris: string[], prompt: string) => {
    console.log(`[GPT Image 2 Edit] Starting with ${imageUris.length} images...`);

    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("No session found for generation");

        const publicImageUrls: string[] = [];
        for (let i = 0; i < imageUris.length; i++) {
            const uri = imageUris[i];
            if (uri.startsWith('http')) {
                publicImageUrls.push(uri);
            } else {
                console.log(`Uploading local image ${i + 1}/${imageUris.length} to Supabase...`);
                const fileName = `temp/gpt_image_2_edit_${Date.now()}_${i}.jpg`;
                publicImageUrls.push(await uploadFile(uri, fileName));
            }
        }

        const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-wavespeed-image`;

        const response = await fetch(functionUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
                'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
            },
            body: JSON.stringify({
                type: 'gpt_image_2_edit',
                prompt: prompt,
                imageUrls: publicImageUrls
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error("GPT Image 2 Edge Error:", errorText);
            throw new Error(`Edge Function error (${response.status}): ${errorText.substring(0, 100)}`);
        }

        const data = await response.json();

        // Async mode: edge function returns pollUrl, client polls
        let imageUrl: string;
        if (data?.pollUrl && data?.wavespeedApiKey) {
            console.log("[GPT Image 2 Edit] Async mode, polling from client...", data.requestId);
            imageUrl = await pollFromClient(data.pollUrl, data.wavespeedApiKey);
        } else {
            imageUrl = data?.imageUrl;
        }

        if (!imageUrl) {
            throw new Error("No image URL returned from GPT Image 2 Edit");
        }

        console.log("GPT Image 2 Edit Success:", imageUrl);

        const outputFileName = `generated/${Date.now()}_gpt_image_2_edit.png`;
        const finalUrl = await uploadFile(imageUrl, outputFileName);

        return finalUrl;

    } catch (error) {
        console.error("GPT Image 2 Edit Error:", error);
        throw error;
    }
};

export const generateMotionWithWavespeed = async (
    imageUri: string,
    videoUri: string,
    prompt?: string,
    characterOrientation?: 'image' | 'video',
    options?: { durationSeconds?: number; cost?: number }
) => {
    try {
        console.log("Starting generateMotionWithWavespeed (Kling 2.6)...");

        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw new Error("Session error: " + sessionErr.message);
        if (!session?.access_token) throw new Error("No session found for Motion Control");

        // 1. Upload local files to Supabase (Wavespeed requires remote URLs)
        let publicImageUri = imageUri;
        let publicVideoUri = videoUri;
        const userId = useStore.getState().user?.id || 'anonymous';

        if (!imageUri.startsWith('http')) {
            console.log("Uploading local image to Supabase for Motion Control...");
            const imgPath = `${userId}/${Date.now()}_motion_image.jpg`;
            publicImageUri = await uploadFile(imageUri, imgPath);
            console.log("Image uploaded:", publicImageUri);
        }
        if (!videoUri.startsWith('http')) {
            console.log("Uploading local video to Supabase for Motion Control...");
            const ext = videoUri.toLowerCase().includes('.mov') ? 'mov' : 'mp4';
            const vidPath = `${userId}/${Date.now()}_motion_video.${ext}`;
            publicVideoUri = await uploadFile(videoUri, vidPath);
            console.log("Video uploaded:", publicVideoUri);
        }

        // 2. Call the Supabase Edge Function (async mode — returns pollUrl immediately)
        const body = {
            type: 'motion',
            imageUrl: publicImageUri,
            videoUrl: publicVideoUri,
            characterOrientation: characterOrientation || 'video',
            prompt: prompt || "",
            durationSeconds: options?.durationSeconds,
            cost: options?.cost,
            isAsync: true,
        };

        const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-wavespeed-motion`;
        console.log("Calling generate-wavespeed-motion Edge Function (async)");
        const response = await fetch(functionUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
                'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
            },
            body: JSON.stringify(body)
        });

        const text = await response.text();
        let json: any = {};
        try {
            json = JSON.parse(text);
        } catch (e) {
            throw new Error(`Invalid JSON from Motion Control: ${text.substring(0, 120)}`);
        }

        if (!response.ok) {
            console.warn("Motion Control Edge Error:", json);
            throw new Error(json.error || `Motion Control failed (${response.status})`);
        }

        // Si retorna videoUrl directament (mode sync legacy), usar-lo
        if (json.videoUrl) return json.videoUrl;

        // Mode async: polling des del client
        const { pollUrl, wavespeedApiKey, requestId } = json;
        if (!pollUrl) throw new Error("No pollUrl returned from Motion Control edge function");

        console.log(`[Motion] Submitted. requestId=${requestId}. Polling from client...`);
        return await pollFromClient(pollUrl, wavespeedApiKey);

    } catch (error) {
        console.error("generateMotionWithWavespeed Error:", error);
        throw error;
    }
};

export const generateKlingV3 = async (
    imageUri: string,
    prompt: string,
    duration: number = 5,
    aspectRatio: string = '9:16',
    withSound: boolean = false
) => {
    console.log('[Kling V3] Starting via Edge Function...');

    const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw new Error('Session error: ' + sessionErr.message);
    if (!session?.access_token) throw new Error('No session found for Kling V3');

    // Refrescar token si cal
    let accessToken = session.access_token;
    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
    if (expiresAt && Date.now() > expiresAt - 60_000) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed.session?.access_token) accessToken = refreshed.session.access_token;
    }

    // Pujar imatge si és local (Edge Function necessita URL pública)
    let publicImageUri = imageUri || '';
    if (publicImageUri && !publicImageUri.startsWith('http')) {
        const userId = useStore.getState().user?.id || 'anonymous';
        const imgPath = `${userId}/${Date.now()}_kling_v3.jpg`;
        console.log('[Kling V3] Uploading local image...');
        publicImageUri = await uploadFile(publicImageUri, imgPath);
    }

    const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-wavespeed-motion`;

    const response = await fetch(functionUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
            'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
        },
        body: JSON.stringify({
            type: 'kling_v3',
            imageUrl: publicImageUri || null,
            prompt: prompt || '',
            aspect_ratio: aspectRatio,
            duration,
            with_audio: withSound,
            isAsync: true,
        }),
    });

    let json: any;
    try { json = await response.json(); } catch {
        throw new Error('Invalid JSON from Kling V3 edge function');
    }

    if (!response.ok) {
        console.error('[Kling V3] Edge error:', json);
        throw new Error(json?.error || `Kling V3 failed (${response.status})`);
    }

    // Si retorna videoUrl directament (mode sync legacy), usar-lo
    if (json.videoUrl) {
        console.log('[Kling V3] ✓ Done (sync):', json.videoUrl);
        return json.videoUrl;
    }

    // Mode async: polling des del client
    const { pollUrl, wavespeedApiKey, requestId } = json;
    if (!pollUrl) throw new Error('No pollUrl returned from Kling V3 edge function');

    console.log(`[Kling V3] Submitted. requestId=${requestId}. Polling from client...`);
    const videoUrl = await pollFromClient(pollUrl, wavespeedApiKey);
    console.log('[Kling V3] ✓ Done:', videoUrl);
    return videoUrl;
};

export const generateSeedanceMarketing = async (
    imageUris: string[],
    videoUri: string | null | undefined,
    prompt: string,
    format: string | undefined,
    quality: string,
    duration?: number
) => {
    console.log('[Seedance] Starting via Edge Function...');

    const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw new Error('Session error: ' + sessionErr.message);
    if (!session?.access_token) throw new Error('No session found for Seedance Marketing');

    // Refrescar token si cal
    let accessToken = session.access_token;
    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
    if (expiresAt && Date.now() > expiresAt - 60_000) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed.session?.access_token) accessToken = refreshed.session.access_token;
    }

    const userId = useStore.getState().user?.id || 'anonymous';

    // Pujar imatges locals a Supabase → URLs públiques per a l'Edge Function
    console.log(`[Seedance] Uploading ${imageUris.length} images...`);
    const publicImageUris = await Promise.all(
        (imageUris || []).map(async (uri, idx) => {
            if (uri.startsWith('http')) return uri;
            const imgPath = `${userId}/${Date.now()}_seedance_img_${idx}.jpg`;
            return await uploadFile(uri, imgPath);
        })
    );

    // Pujar vídeo de referència si és local
    let publicVideoUri: string | null = null;
    if (videoUri) {
        if (videoUri.startsWith('http')) {
            publicVideoUri = videoUri;
        } else {
            const ext = videoUri.toLowerCase().includes('.mov') ? 'mov' : 'mp4';
            const vidPath = `${userId}/${Date.now()}_seedance_video.${ext}`;
            console.log('[Seedance] Uploading reference video...');
            publicVideoUri = await uploadFile(videoUri, vidPath);
        }
    }

    const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-wavespeed-seedance`;

    const requestBody = {
        prompt: prompt || '',
        imageUrls: publicImageUris,
        videoUrl: publicVideoUri,
        format,
        quality,
        duration,
    };
    console.log('[Seedance] 📦 REQUEST BODY:', JSON.stringify(requestBody, null, 2));

    // 1. Submit a l'edge function (retorna ràpid amb pollUrl)
    const response = await fetch(functionUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
            'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
        },
        body: JSON.stringify(requestBody),
    });

    let json: any;
    try { json = await response.json(); } catch {
        throw new Error('Invalid JSON from Seedance edge function');
    }

    if (!response.ok) {
        console.error('[Seedance] Edge error:', json);
        throw new Error(json?.error || `Seedance failed (${response.status})`);
    }

    const { pollUrl, wavespeedApiKey, requestId } = json;
    if (!pollUrl || !wavespeedApiKey) {
        throw new Error('No pollUrl or apiKey returned from edge function');
    }

    console.log(`[Seedance] ✓ Submitted. requestId=${requestId}. Polling from client...`);
    const videoUrl = await pollFromClient(pollUrl, wavespeedApiKey);
    console.log('[Seedance] ✓ Done:', videoUrl);
    return videoUrl;
};
