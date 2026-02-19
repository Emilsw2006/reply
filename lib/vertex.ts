import * as FileSystem from 'expo-file-system/legacy';
import { uploadFile } from './store';

const PROJECT_ID = "1069028278925";
const LOCATION = "us-central1";
const MODEL_ID = "imagen-3.0-generate-002";

// TODO: Implement this function to return a valid OAuth 2.0 Access Token
// The token must have scope: https://www.googleapis.com/auth/cloud-platform
const getAccessToken = async (): Promise<string> => {
    console.warn("getAccessToken() is not implemented. Please return a valid OAuth token.");
    // Example: return (await GoogleSignin.getTokens()).accessToken;
    // or return await fetch('your-backend/auth/token').then(r => r.json()).token;
    throw new Error("OAuth 2.0 Access Token is required for Vertex AI. Please implement getAccessToken() in lib/vertex.ts");
};

export const editImageWithVertex = async (imageUri: string, prompt: string) => {
    console.log(`[Vertex AI] Starting edit with ${MODEL_ID}...`);

    try {
        // 1. Get Token
        const accessToken = await getAccessToken();

        // 2. Prepare Image (Base64)
        let localUri = imageUri;
        if (imageUri.startsWith('http')) {
            const filename = imageUri.split('/').pop()?.split('?')[0] || `temp_${Date.now()}.jpg`;
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;
            await FileSystem.downloadAsync(imageUri, fileUri);
            localUri = fileUri;
        }

        const base64 = await FileSystem.readAsStringAsync(localUri, {
            encoding: FileSystem.EncodingType.Base64,
        });

        // 3. Prepare Request
        // Endpoint for Imagen 3.0 on Vertex AI
        const url = `https://${LOCATION}-aiplatform.googleapis.com/v1/projects/${PROJECT_ID}/locations/${LOCATION}/publishers/google/models/${MODEL_ID}:predict`;

        // Payload structure for Imagen 3.0
        // Ref: https://cloud.google.com/vertex-ai/generative-ai/docs/image/img-gen-prompt-guide
        const requestBody = {
            instances: [
                {
                    prompt: prompt,
                    image: {
                        bytesBase64Encoded: base64
                    }
                }
            ],
            parameters: {
                sampleCount: 1,
                // aspectRatio: "1:1", // Optional, depends on source image
                // editMode: "inpainting-insert", // If this were explicit inpainting. Imagen 3 might infer.
            }
        };

        // 4. Call API
        console.log("Calling Vertex AI API...");
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json; charset=utf-8'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Vertex AI Error (${response.status}): ${errorText}`);
        }

        const data = await response.json();
        console.log("Vertex AI Response received.");

        // 5. Parse Response
        // Expected format: { predictions: [ { bytesBase64Encoded: "..." } ] }
        const prediction = data.predictions?.[0];
        if (!prediction) {
            throw new Error("No predictions returned from Vertex AI.");
        }

        const outputBase64 = prediction.bytesBase64Encoded || prediction.image?.bytesBase64Encoded;
        if (!outputBase64) {
            throw new Error("No image data in prediction.");
        }

        // 6. Upload/Return
        const dataUri = `data:image/png;base64,${outputBase64}`;
        console.log("Uploading to Supabase...");
        const fileName = `generated/${Date.now()}_vertex_edit.png`;
        const publicUrl = await uploadFile(dataUri, fileName);
        console.log("Saved:", publicUrl);

        return publicUrl;

    } catch (error) {
        console.error("Vertex AI Error:", error);
        throw error;
    }
};
