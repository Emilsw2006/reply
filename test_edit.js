const { GoogleGenerativeAI } = require("@google/generative-ai");
const fs = require('fs');

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || "AIzaSyCdmMP9_vYZ6ak7RGJ-jSWIGCee0MT3Eow";
const genAI = new GoogleGenerativeAI(API_KEY);

async function testEdit() {
    console.log("Testing gemini-2.5-flash for image editing...");
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // Create a simple 1x1 pixel white image (base64)
    const base64Image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNiAAAABgDNjd8qAAAAAElFTkSuQmCC";

    const prompt = "Make this image blue";

    try {
        const result = await model.generateContent([
            { inlineData: { mimeType: "image/png", data: base64Image } },
            { text: prompt }
        ]);

        console.log("Response received.");
        const parts = result.response.candidates[0].content.parts;
        const imagePart = parts.find(p => p.inlineData);

        if (imagePart) {
            console.log("[SUCCESS] Image returned!");
        } else {
            console.log("[FAILED] Text returned:", result.response.text());
        }
    } catch (error) {
        console.error("[ERROR]", error.message);
    }
}

testEdit();
