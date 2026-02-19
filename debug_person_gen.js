// Test gemini-3-pro-image-preview for person photo editing
const fs = require('fs');
const path = require('path');

const API_KEY = "AIzaSyDDt-Y4pUIuo5Udd1NdRvOScBKcIPqET-A";

// Test with gemini-3-pro-image-preview
async function testGemini3ProImageEdit() {
    const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image-preview:generateContent?key=${API_KEY}`;

    console.log("=== TEST 1: gemini-3-pro-image-preview image editing ===");

    const imagePath = path.join(__dirname, 'assets', 'adaptive-icon.png');
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');

    const body = {
        contents: [{
            parts: [
                {
                    inlineData: {
                        mimeType: "image/png",
                        data: base64Image
                    }
                },
                {
                    text: "Edit this image: add a warm sunset background behind it"
                }
            ]
        }],
        generationConfig: {
            responseModalities: ["Text", "Image"]
        }
    };

    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        console.log("Status:", res.status);

        if (data.error) {
            console.log("Error:", data.error.message);
            return;
        }

        const candidate = data.candidates?.[0];
        console.log("Finish Reason:", candidate?.finishReason);
        const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
        console.log("Has Image:", hasImage);
        if (hasImage) {
            console.log("✅ gemini-3-pro-image-preview editing works!");
            // Save it
            const imgPart = candidate.content.parts.find(p => p.inlineData);
            const buffer = Buffer.from(imgPart.inlineData.data, 'base64');
            fs.writeFileSync('test_g3pro_output.png', buffer);
            console.log("Saved to test_g3pro_output.png");
        }
    } catch (e) {
        console.error("Error:", e.message);
    }
}

// Test text-to-image with a person on gemini-3-pro-image-preview 
async function testGemini3ProPerson() {
    const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image-preview:generateContent?key=${API_KEY}`;

    console.log("\n=== TEST 2: gemini-3-pro-image-preview text-to-image with person ===");

    const body = {
        contents: [{
            parts: [{
                text: "Generate a photorealistic portrait of a young man with dark brown skin and curly hair wearing a casual blue t-shirt, smiling, outdoor setting"
            }]
        }],
        generationConfig: {
            responseModalities: ["Image"]
        }
    };

    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        console.log("Status:", res.status);

        if (data.error) {
            console.log("Error:", data.error.message);
            return;
        }

        const candidate = data.candidates?.[0];
        console.log("Finish Reason:", candidate?.finishReason);
        const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
        console.log("Has Image:", hasImage);
        if (hasImage) console.log("✅ gemini-3-pro person generation works!");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

// Test the v1alpha endpoint (might support personGeneration)
async function testV1AlphaPersonGen() {
    const URL = `https://generativelanguage.googleapis.com/v1alpha/models/gemini-2.5-flash-image:generateContent?key=${API_KEY}`;

    console.log("\n=== TEST 3: v1alpha endpoint with personGeneration ===");

    const imagePath = path.join(__dirname, 'assets', 'adaptive-icon.png');
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');

    const body = {
        contents: [{
            parts: [
                { inlineData: { mimeType: "image/png", data: base64Image } },
                { text: "Edit this image: make it look like a painting" }
            ]
        }],
        generationConfig: {
            responseModalities: ["Text", "Image"],
            imageConfig: {
                personGeneration: "allow_adult"
            }
        }
    };

    try {
        const res = await fetch(URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        console.log("Status:", res.status);

        if (data.error) {
            console.log("Error:", data.error.message);
        } else {
            const candidate = data.candidates?.[0];
            console.log("Finish Reason:", candidate?.finishReason);
            const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
            console.log("Has Image:", hasImage);
            if (hasImage) console.log("✅ v1alpha with personGeneration works!");
        }
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function main() {
    console.log("Testing alternative models and endpoints");
    console.log("=========================================\n");
    await testGemini3ProImageEdit();
    await testGemini3ProPerson();
    await testV1AlphaPersonGen();
    console.log("\n=========================================");
    console.log("Done.");
}

main();
