const WAVESPEED_API_KEY = process.env.EXPO_PUBLIC_WAVESPEED_API_KEY || "";
const API_URL = "https://api.wavespeed.ai/api/v3/kwaivgi/kling-v1/ai-multi-shot";

import * as FileSystem from 'expo-file-system/legacy';
import { uploadFile } from './store';

export const generateMultishot = async (imageUri: string, userId: string = 'anonymous') => {
    if (!WAVESPEED_API_KEY) throw new Error("Missing Wavespeed API Key");

    try {
        let publicImageUri = imageUri;

        // 1. Upload to Supabase if local file
        if (imageUri.startsWith('file://') || imageUri.startsWith('/') || imageUri.startsWith('data:')) {
            console.log("Uploading local image to Supabase for Wavespeed...", imageUri);
            const fileName = `${userId}/${Date.now()}_source_wavespeed.jpg`;
            publicImageUri = await uploadFile(imageUri, fileName);
            console.log("Image uploaded to:", publicImageUri);
        }

        // 2. Submit Request
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${WAVESPEED_API_KEY}`
            },
            body: JSON.stringify({
                enable_base64_output: false,
                image: publicImageUri
            })
        });

        const submitText = await response.text();
        console.log("Wavespeed Submit Response:", submitText.substring(0, 300));

        let submitJson: any;
        try {
            submitJson = JSON.parse(submitText);
        } catch (e) {
            throw new Error(`Invalid JSON from Wavespeed submit: ${submitText.substring(0, 100)}`);
        }

        // API returns: { "code": 200, "data": { "id": "...", "urls": { "get": "..." }, "status": "created" } }
        const requestId = submitJson.data?.id || submitJson.id;
        const pollUrl = submitJson.data?.urls?.get; // This is the correct URL for polling

        if (!requestId) {
            console.error("Wavespeed Submit Error:", submitJson);
            throw new Error(submitJson.message || "Failed to start generation - no request ID");
        }

        console.log("Wavespeed Generation Started:", requestId);
        console.log("Poll URL:", pollUrl);

        // 3. Poll for Result using the URL from the response
        return await pollWavespeedResult(requestId, pollUrl);

    } catch (error) {
        console.error("Wavespeed Error:", error);
        throw error;
    }
};

const pollWavespeedResult = async (requestId: string, pollUrl?: string) => {
    const maxAttempts = 60; // 5 minutes total
    const interval = 5000; // 5 seconds
    // Use the URL from submit response, or fall back to /result
    const url = pollUrl || `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`;

    console.log("Polling URL:", url);

    for (let i = 0; i < maxAttempts; i++) {
        await new Promise(resolve => setTimeout(resolve, interval));

        try {
            const response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${WAVESPEED_API_KEY}` }
            });

            const rawText = await response.text();
            console.log(`Poll (${i}):`, rawText.substring(0, 200));

            let json: any;
            try {
                json = JSON.parse(rawText);
            } catch (e) {
                console.error("Poll JSON parse error:", rawText.substring(0, 100));
                continue; // retry
            }

            // Response: { "code": 200, "data": { "status": "completed", "outputs": [...] } }
            // OR flat: { "status": "completed", "outputs": [...] }
            const status = json.data?.status || json.status;
            console.log(`Poll status (${i}):`, status);

            if (status === 'completed' || status === 'succeeded') {
                const outputs = json.data?.outputs || json.outputs;
                if (outputs && outputs.length > 0) {
                    console.log(`Got ${outputs.length} outputs!`);
                    return outputs;
                }
                // Sometimes completed but outputs empty, wait a bit more
                console.log("Completed but outputs empty, retrying...");
                continue;
            }

            if (status === 'failed') {
                throw new Error(json.data?.error || json.error || "Generation failed");
            }

            // pending / processing / created — continue
        } catch (err) {
            console.error(`Poll attempt ${i} failed:`, err);
            if ((err as Error).message.includes("Generation failed")) throw err;
        }
    }
    throw new Error("Timeout waiting for Wavespeed generation");
};

export const editImageWithWavespeed = async (imageUri: string, prompt: string) => {
    if (!WAVESPEED_API_KEY) throw new Error("Missing Wavespeed API Key");

    try {
        console.log("Starting editImageWithWavespeed (Flux)...");

        // 1. Read file as Base64
        console.log("Reading file:", imageUri);
        // Use fetch + FileReader to avoid deprecated FileSystem.readAsStringAsync
        const fileResponse = await fetch(imageUri);
        const blob = await fileResponse.blob();
        const base64String = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result as string;
                // Remove data:image/jpeg;base64, prefix if present to get raw base64
                const base64 = result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });

        const FLUX_URL = "https://api.wavespeed.ai/api/v3/wavespeed-ai/flux-dev";

        // 2. Prepare Payload (Flattened for Wavespeed)
        const payload = {
            prompt: prompt,
            image: `data:image/jpeg;base64,${base64String}`,
            aspect_ratio: "3:4",
            strength: 0.75 // Good balance for editing
        };

        // 3. Send Request
        const response = await fetch(FLUX_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${WAVESPEED_API_KEY}`
            },
            body: JSON.stringify(payload)
        });

        const text = await response.text();
        let json;
        try {
            json = JSON.parse(text);
        } catch (e) {
            console.error("Wavespeed Flux Parse Error:", text);
            throw new Error(`Invalid JSON response from Flux: ${text.substring(0, 50)}...`);
        }

        if (!response.ok || (json.code && json.code !== 200)) {
            console.error("Wavespeed Flux Error:", json);
            throw new Error(json.message || json.error || "Failed to edit image with Flux");
        }

        console.log("Wavespeed Flux Success:", json);

        // 4. Extract Image URL
        // Structure varies, usually data.images[0].url or similar. 
        // Based on typical replicate/flux response in Wavespeed:
        const imageUrl = json.data?.images?.[0]?.url || json.output?.[0] || json.url;

        if (!imageUrl) {
            throw new Error("No image URL in Flux response");
        }

        console.log("Generated Image URL:", imageUrl);

        // 5. Upload to Supabase for persistence
        // We use uploadFile which handles downloading from URL if needed, 
        // OR we can just return the URL if we trust it persists. 
        // Better to own it.
        const fileName = `generated/${Date.now()}_flux_edit.jpg`;
        // uploadFile expects local URI or Base64 usually, but let's check store.ts
        // store.ts uploadFile handles fetch(uri) -> blob. So URL works!
        const publicUrl = await uploadFile(imageUrl, fileName);
        console.log("Saved to Supabase:", publicUrl);

        return publicUrl;

    } catch (error) {
        console.error("editImageWithWavespeed Error:", error);
        throw error;
    }
};

export const generateMotionWithWavespeed = async (imageUri: string, videoUri: string, prompt?: string) => {
    if (!WAVESPEED_API_KEY) throw new Error("Missing Wavespeed API Key");

    try {
        console.log("Starting generateMotionWithWavespeed (Kling 2.6)...");

        // 1. Validate Input URIs (Wavespeed requires remote URLs)
        if (!imageUri.startsWith('http')) {
            throw new Error("Image URI must be a remote URL for Wavespeed (Kling). Please upload it first.");
        }
        if (!videoUri.startsWith('http')) {
            throw new Error("Video URI must be a remote URL for Wavespeed (Kling). Please upload it first.");
        }

        const API_URL = "https://api.wavespeed.ai/api/v3/kwaivgi/kling-v2.6-std/motion-control";

        // 2. Prepare Payload
        // Using JSON payload as it's standard for Wavespeed/Replicate wrappers unless specific binary upload is documented.
        // The 'Input Form' in docs likely maps to these JSON keys.
        const payload = {
            image: imageUri,
            video: videoUri,
            character_orientation: 'front', // Default
            prompt: prompt || "",
            keep_original_sound: true // CRITICAL: Keep audio
        };

        console.log("Sending Wavespeed Request:", JSON.stringify(payload));

        // 3. Submit Request
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${WAVESPEED_API_KEY}`
            },
            body: JSON.stringify(payload)
        });

        const text = await response.text();
        let json;
        try {
            json = JSON.parse(text);
        } catch (e) {
            throw new Error(`Invalid JSON from Wavespeed/Kling: ${text.substring(0, 100)}...`);
        }

        if (!response.ok || (json.code && json.code !== 200)) {
            console.error("Wavespeed Kling Error:", json);
            const msg = json.message || json.error || JSON.stringify(json);
            throw new Error(`Kling API Failed: ${msg}`);
        }

        console.log("Kling Submit Success:", json);

        // 4. Handle Polling
        // API likely returns { data: { id: "...", urls: { get: "..." } } } check for Replicate pattern
        const requestId = json.data?.id || json.id;
        const pollUrl = json.data?.urls?.get;

        if (!requestId) {
            // Case where it might return result directly (unlikely for video)
            if (json.output) return json.output;
            throw new Error("Failed to start Kling generation (No ID returned)");
        }

        console.log("Polling for Kling result:", requestId);

        // Reuse existing poller
        const outputs = await pollWavespeedResult(requestId, pollUrl);

        // 5. Return Video URL
        if (outputs && outputs.length > 0) {
            // Output might be string URL or object { url: "..." }
            const out = outputs[0];
            const videoUrl = typeof out === 'string' ? out : (out.url || out.video || out.video_url);
            if (videoUrl) return videoUrl;
        }

        throw new Error("Kling generation completed but no video URL found in output.");

    } catch (error) {
        console.error("generateMotionWithWavespeed Error:", error);
        throw error;
    }
};
