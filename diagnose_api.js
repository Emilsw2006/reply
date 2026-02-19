const { GoogleGenerativeAI } = require("@google/generative-ai");

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || "AIzaSyCdmMP9_vYZ6ak7RGJ-jSWIGCee0MT3Eow";

const genAI = new GoogleGenerativeAI(API_KEY);

async function checkModel(modelName) {
    console.log(`\n--- Testing ${modelName} ---`);
    try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent("Hello, are you working?");
        console.log(`[SUCCESS] ${modelName} responded:`, result.response.text().slice(0, 50) + "...");
        return true;
    } catch (error) {
        console.error(`[FAILED] ${modelName}:`);
        console.error(`  Message: ${error.message}`);
        if (error.status) console.error(`  Status: ${error.status}`);
        return false;
    }
}

async function diagnose() {
    console.log(`Using API Key: ${API_KEY.slice(0, 10)}...`);

    // 1. Test Standard Model (verifies API is enabled)
    const standardWorks = await checkModel("gemini-1.5-flash"); // or gemini-2.0-flash

    if (!standardWorks) {
        console.log("\n>>> CONCLUSION: The Generative Language API is DISABLED for this project.");
        console.log(">>> Please enable it here: https://console.developers.google.com/apis/api/generativelanguage.googleapis.com/overview?project=1069028278925");
        return;
    }

    // 2. Test Imagen Model (verifies model availability)
    const imagenWorks = await checkModel("imagen-3.0-generate-002");

    if (!imagenWorks) {
        console.log("\n>>> CONCLUSION: standard Gemini models work, but Imagen 3.0 failed.");
        console.log(">>> This likely means Imagen 3.0 is NOT supported via this API endpoint.");
        console.log(">>> We may need to use Vertex AI (different endpoint) or check the model name.");
    } else {
        console.log("\n>>> CONCLUSION: Imagen 3.0 is working!");
    }
}

diagnose();
