const { GoogleGenerativeAI } = require("@google/generative-ai");

// Use the API key directly (for testing script only) or read from process.env if setting it up
// Ideally, the user runs this where ENV is available.
// For this script, we'll try to read from the code we know or expect user to have set.
// But we cannot easily access process.env in a standalone node script unless we load dotenv.
// Let's rely on the user having the key in their environment or hardcode a placeholder for now to show structure.
// Actually, I'll use the one from lib/gemini.ts logic: "EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY"

// NOTE: You must run this with `node list_models.js` and ensure the API key is set in your environment variables.
// validation: user providedlogs show: LOG  Calling Gemini Model: models/gemini-2.0-flash-exp
// This means the code is running in Expo.
// I will make this a valid Node script that the user can run with their key.

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || process.env.EXPO_PUBLIC_GEMINI_API_KEY;

if (!API_KEY) {
    console.error("Error: API Key not found in environment variables.");
    console.error("Please set EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY or EXPO_PUBLIC_GEMINI_API_KEY.");
    process.exit(1);
}

const genAI = new GoogleGenerativeAI(API_KEY);

async function listModels() {
    try {
        console.log("Listing models...");
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`);
        const data = await response.json();

        if (data.models) {
            console.log("Available Models:");
            data.models.forEach(model => {
                console.log(`- ${model.name} (${model.version})`);
                console.log(`  Supported methods: ${model.supportedGenerationMethods}`);
            });
        } else {
            console.log("No models found or error:", data);
        }
    } catch (error) {
        console.error("Error listing models:", error);
    }
}

listModels();
