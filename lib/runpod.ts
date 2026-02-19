import * as FileSystem from 'expo-file-system/legacy';

const RUNPOD_API_KEY = "rpa_ZUPOY76TQJY3QWW8B561YOJTYE94I82JBALHJQYLkyp6qd";
const ENDPOINT_ID = "gqwyuohscjudac";
const BASE_URL = `https://api.runpod.ai/v2/${ENDPOINT_ID}`;

// Load the workflow JSON (In a real app, strict typing for the workflow is complex, handling as any)
import workflowJson from '../assets/motion_workflow.json';

export interface RunPodResponse {
    id: string;
    status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
    output?: any;
    error?: any;
}

export const generateMotion = async (
    imageUri: string,
    videoUri: string | null, // Made optional
    prompt: string = "a girl dancing gracefully",
    seed: number = Math.floor(Math.random() * 1000000000)
): Promise<string> => {
    try {
        console.log("Preparing RunPod payload...");

        // Helper to convert URI to Base64 using fetch
        const uriToBase64 = async (uri: string): Promise<string> => {
            const response = await fetch(uri);
            const blob = await response.blob();
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const result = reader.result as string;
                    const base64 = result.split(',')[1];
                    resolve(base64);
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        };

        // 1. Convert Assets to Base64
        const imageBase64 = await uriToBase64(imageUri);
        let videoBase64 = "";

        if (videoUri) {
            videoBase64 = await uriToBase64(videoUri);
        }

        // 2. Prepare Payload
        const payload = {
            input: {
                workflow: workflowJson,
                image_base64: `data:image/jpeg;base64,${imageBase64}`,
                video_base64: videoUri ? `data:video/mp4;base64,${videoBase64}` : "", // Handle empty
                positive_prompt: prompt,
                negative_prompt: "色调艳丽，过曝，静态，细节模糊不清",
                seed: seed
            }
        };

        // 3. Send Request
        const response = await fetch(`${BASE_URL}/run`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${RUNPOD_API_KEY}`
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("RunPod Error:", data);
            throw new Error(data.error || "Failed to start generation");
        }

        console.log("RunPod Job Started:", data.id);
        return data.id;

    } catch (error) {
        console.error("generateMotion Error:", error);
        throw error;
    }
};

export const checkStatus = async (jobId: string): Promise<RunPodResponse> => {
    try {
        const response = await fetch(`${BASE_URL}/status/${jobId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${RUNPOD_API_KEY}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to check status");
        }

        return data;

    } catch (error) {
        console.error("checkStatus Error:", error);
        throw error;
    }
};
