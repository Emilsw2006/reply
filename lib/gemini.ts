import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { uploadFile } from './store';

/**
 * Calls the Supabase Edge Function to edit an image with Gemini.
 * 1. Uploads event the image to Supabase Storage (XHR blob approach - reliable in RN)
 * 2. Passes the URL to the Edge Function (avoids large payload through RN bridge)
 * 3. Saves the result to Supabase Storage
 */
export const editImageWithGemini = async (imageUri: string, prompt: string) => {
    console.log(`[Gemini Edit] Starting...`);

    try {
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw new Error("Session error: " + sessionErr.message);
        if (!session) throw new Error("No session found");

        let accessToken = session.access_token;
        const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
        if (expiresAt && Date.now() > expiresAt - 60000) {
            const { data: { session: refreshed } } = await supabase.auth.refreshSession();
            if (refreshed?.access_token) accessToken = refreshed.access_token;
        }

        // 1. Upload image to Storage via XHR blob (avoids RN bridge large payload limit)
        console.log("Uploading input image to Supabase Storage...");
        const inputPath = `inputs/${Date.now()}_original.png`;
        const publicUrl = await uploadFile(imageUri, inputPath);
        console.log(`Image uploaded: ${publicUrl}`);

        // 2. Call Edge Function with URL (small JSON body, no bridge limit issue)
        const functionUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-gemini`;
        console.log(`Calling Edge Function at: ${functionUrl}`);

        const response = await fetch(functionUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
                'apikey': process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
            },
            body: JSON.stringify({
                type: 'edit',
                prompt: prompt,
                imageUrls: [publicUrl],
            }),
        });

        if (!response.ok) {
            const errText = await response.text();
            // Use warn instead of error to avoid noisy red overlays in dev.
            console.warn(`Edge Function Error ${response.status}:`, errText);
            let parsed: { error?: string } = {};
            try { parsed = JSON.parse(errText); } catch { /* ignore */ }
            const msg = parsed.error || errText;
            if (response.status === 503 || msg.includes('Límite de uso') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
                throw new Error('Límite de uso de la API alcanzado. Espera unos minutos e inténtalo de nuevo.');
            }
            throw new Error(msg.substring(0, 200) || `Edge Function Error (${response.status})`);
        }

        const data = await response.json();

        if (!data?.imageBase64) {
            console.error("No image data in response:", data);
            throw new Error(data?.error || "No image data returned");
        }

        // 3. Save result to Supabase Storage
        const dataUri = `data:${data.mimeType || 'image/png'};base64,${data.imageBase64}`;
        console.log("Generation success. Saving result...");
        const outputPath = `generated/${Date.now()}_edit.png`;
        const finalUrl = await uploadFile(dataUri, outputPath);
        console.log("Saved:", finalUrl);
        return finalUrl;

    } catch (error) {
        console.warn("Gemini Edit Error:", error);
        throw error;
    }
};
