import * as FileSystem from 'expo-file-system/legacy';
import { uploadFile } from './store';

// API Key
const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || process.env.EXPO_PUBLIC_GEMINI_API_KEY || "";

// Models
const PRIMARY_MODEL = "gemini-2.0-flash-exp";
// const FALLBACK_MODEL = "gemini-2.0-flash";

async function callGeminiAPI(requestBody: any, model: string = PRIMARY_MODEL): Promise<any> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
    });
    if (!res.ok) {
        const errorText = await res.text();
        // Include status in error message for easier parsing
        throw new Error(`Gemini API error (${res.status}): ${errorText}`);
    }
    return res.json();
}

export const editImageWithGemini = async (imageUri: string, prompt: string) => {
    console.log(`[${new Date().toISOString()}] Starting editImageWithGemini... Image: ${imageUri?.slice(0, 50)}...`);

    try {
        let localUri = imageUri;

        // 1. Handle Remote URLs
        if (imageUri.startsWith('http') || imageUri.startsWith('https')) {
            console.log("Downloading remote image...");
            const filename = imageUri.split('/').pop()?.split('?')[0] || `temp_${Date.now()}.jpg`;
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;
            const downloadResult = await FileSystem.downloadAsync(imageUri, fileUri);
            if (downloadResult.status !== 200) {
                throw new Error(`Failed to download image: ${downloadResult.status}`);
            }
            localUri = downloadResult.uri;
        }

        // 2. Read File as Base64
        console.log("Reading file:", localUri);
        const fileResponse = await fetch(localUri);
        const blob = await fileResponse.blob();

        let mimeType = blob.type;
        if (!mimeType || mimeType === 'application/octet-stream') {
            if (localUri.endsWith('.png')) mimeType = "image/png";
            else if (localUri.endsWith('.webp')) mimeType = "image/webp";
            else mimeType = "image/jpeg";
        }
        console.log("Detected MIME type:", mimeType);

        const base64String = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result as string;
                resolve(result.split(',')[1]);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });

        // 3. Prepare Request
        // Gemini 2.0 Flash and 3 Pro accept similar payloads for image input
        const requestBody = {
            contents: [{
                parts: [
                    {
                        inlineData: {
                            mimeType: mimeType,
                            data: base64String
                        }
                    },
                    {
                        text: `Edit this image: ${prompt}`
                    }
                ]
            }],
            generationConfig: {
                responseModalities: ["Image", "Text"]
            },
            safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_CIVIC_INTEGRITY", threshold: "BLOCK_NONE" }
            ]
        };

        // 4. Call API with Fallback Logic
        let data;
        try {
            console.log(`Calling Gemini (${PRIMARY_MODEL})...`);
            data = await callGeminiAPI(requestBody, PRIMARY_MODEL);
        } catch (err: any) {
            const isOverloaded = err.message.includes('503') || err.message.includes('UNAVAILABLE') || err.message.includes('Overloaded');

            if (isOverloaded) {
                console.warn(`Primary model ${PRIMARY_MODEL} overloaded (503). Retrying in 2s...`);
                await new Promise(res => setTimeout(res, 2000));

                try {
                    console.log(`Retrying Gemini (${PRIMARY_MODEL})...`);
                    data = await callGeminiAPI(requestBody, PRIMARY_MODEL);
                } catch (retryErr: any) {
                    console.warn(`Retry failed. One last attempt in 3s...`);
                    await new Promise(res => setTimeout(res, 3000));
                    // Last attempt
                    data = await callGeminiAPI(requestBody, PRIMARY_MODEL);
                }
            } else {
                throw err;
            }
        }

        const candidate = data.candidates?.[0];

        console.log("Finish Reason:", candidate?.finishReason);
        console.log("Parts count:", candidate?.content?.parts?.length || 0);

        // Log full response if no candidate
        if (!candidate || !candidate.content) {
            console.error("Full Gemini response:", JSON.stringify(data).substring(0, 500));
        }

        if (candidate?.finishReason === 'IMAGE_OTHER' || candidate?.finishReason === 'SAFETY') {
            const msg = candidate.finishMessage || `Blocked: ${candidate.finishReason}`;
            console.error("Generation blocked:", msg);
            throw new Error(msg);
        }

        // 5. Extract image from response
        const parts = candidate?.content?.parts || [];
        const imagePart = parts.find((p: any) => p.inlineData);

        if (imagePart?.inlineData) {
            console.log("Image received from Gemini!");
            const outputMime = imagePart.inlineData.mimeType || 'image/png';
            const dataUri = `data:${outputMime};base64,${imagePart.inlineData.data}`;

            console.log("Uploading to Supabase...");
            const fileName = `generated/${Date.now()}_gemini_edit.png`;
            const publicUrl = await uploadFile(dataUri, fileName);
            console.log("Saved:", publicUrl);
            return publicUrl;
        }

        // Text-only response
        const textPart = parts.find((p: any) => p.text);
        if (textPart) {
            console.log("Gemini returned text:", textPart.text);
            throw new Error("Gemini returned text instead of image: " + textPart.text);
        }

        throw new Error("No image in Gemini response");

    } catch (error) {
        console.error("Gemini Error:", error);
        throw error;
    }
};
