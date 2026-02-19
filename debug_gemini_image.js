// Diagnostic script to test Gemini 2.5 Flash Image generation
// Tests three scenarios to isolate the cause of IMAGE_OTHER errors

const API_KEY = "AIzaSyDDt-Y4pUIuo5Udd1NdRvOScBKcIPqET-A";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${API_KEY}`;

async function testTextToImage() {
    console.log("\n=== TEST 1: Simple Text-to-Image (no people) ===");
    const body = {
        contents: [{
            parts: [{ text: "Generate an image of a beautiful sunset over the ocean with colorful clouds" }]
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
        const candidate = data.candidates?.[0];
        console.log("Status:", res.status);
        console.log("Finish Reason:", candidate?.finishReason);
        console.log("Finish Message:", candidate?.finishMessage || "none");
        const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
        console.log("Has Image:", hasImage);
        if (hasImage) console.log("✅ TEXT-TO-IMAGE WORKS!");
        else console.log("❌ TEXT-TO-IMAGE FAILED");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function testTextToImageWithPerson() {
    console.log("\n=== TEST 2: Text-to-Image WITH person ===");
    const body = {
        contents: [{
            parts: [{ text: "Generate an image of a person wearing a blue jacket walking in a park" }]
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
        const candidate = data.candidates?.[0];
        console.log("Status:", res.status);
        console.log("Finish Reason:", candidate?.finishReason);
        console.log("Finish Message:", candidate?.finishMessage || "none");
        const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
        console.log("Has Image:", hasImage);
        if (hasImage) console.log("✅ PERSON IMAGE WORKS!");
        else console.log("❌ PERSON IMAGE FAILED");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function testImageOnlyModality() {
    console.log("\n=== TEST 3: Image-Only Modality ===");
    const body = {
        contents: [{
            parts: [{ text: "Generate an image of a cute cartoon cat eating a banana" }]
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
        const candidate = data.candidates?.[0];
        console.log("Status:", res.status);
        console.log("Finish Reason:", candidate?.finishReason);
        console.log("Finish Message:", candidate?.finishMessage || "none");
        const hasImage = candidate?.content?.parts?.some(p => p.inlineData);
        console.log("Has Image:", hasImage);
        if (hasImage) console.log("✅ IMAGE-ONLY MODALITY WORKS!");
        else console.log("❌ IMAGE-ONLY MODALITY FAILED");
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function main() {
    console.log("Gemini 2.5 Flash Image Diagnostic");
    console.log("==================================");
    await testTextToImage();
    await testTextToImageWithPerson();
    await testImageOnlyModality();
    console.log("\n==================================");
    console.log("Diagnostic complete.");
}

main();
