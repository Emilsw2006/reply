// using global fetch
const fs = require('fs');
const path = require('path');

const API_KEY = "83bb3c66614e1aa5921c7a2e1223fae595b3c3f7fd452c082fa7cdb6b4f6eb86"; // From .env.local

async function testWavespeedFlux() {
    console.log("Testing Wavespeed Flux Endpoint...");

    // Endpoint discovered from search
    const URL = "https://api.wavespeed.ai/api/v3/wavespeed-ai/flux-dev"; // or wavespeed-ai/flux-schnell

    // Load test image
    const imagePath = path.join(__dirname, 'assets', 'adaptive-icon.png');
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = `data:image/png;base64,${imageBuffer.toString('base64')}`;

    // Payload - Trying flattened structure for Img2Img
    // Flux typically takes 'image' and 'strength' (denoising)
    const body = {
        prompt: "a cyberpunk cat, neon lights, 8k",
        aspect_ratio: "3:4",
        image: base64Image,
        strength: 0.75 // 1.0 is full replacement, 0.0 is original
    };

    try {
        const response = await fetch(URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify(body)
        });

        const text = await response.text();
        console.log("Response Status:", response.status);
        console.log("Response Body:", text); // Print full text to see structure

        try {
            const json = JSON.parse(text);
            if (json.id || json.uuid) {
                console.log("Job Started! ID:", json.id || json.uuid);
                // We would poll here, but for now just want to confirm endpoint is valid
            }
        } catch (e) { }

    } catch (e) {
        console.error("Error:", e);
    }
}

testWavespeedFlux();
