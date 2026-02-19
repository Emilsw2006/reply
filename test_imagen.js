const { GoogleGenerativeAI } = require("@google/generative-ai");

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || "AIzaSyDDt-Y4pUIuo5Udd1NdRvOScBKcIPqET-A";

const genAI = new GoogleGenerativeAI(API_KEY);

async function testImagen() {
    try {
        console.log("Testing imagen-3.0-generate-002 on generativelanguage.googleapis.com...");
        // Note: GoogleGenerativeAI SDK might not support Imagen directly yet, or it might treat it as a generative model.
        // Let's try to get the model.
        const model = genAI.getGenerativeModel({ model: "imagen-3.0-generate-002" });

        // Imagen 3 requires specific input format, usually prompt string.
        // SDK might wrap it.
        const result = await model.generateContent("A cute robot holding a flower");
        console.log("Result:", result.response.text());
    } catch (error) {
        console.error("Error/404:", error.message);
        if (error.status) console.error("Status:", error.status);
    }
}

testImagen();
