// Test image EDITING specifically
const fs = require('fs');
const path = require('path');

const API_KEY = "AIzaSyDDt-Y4pUIuo5Udd1NdRvOScBKcIPqET-A";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${API_KEY}`;

async function testEditWithSimpleImage() {
    console.log("\n=== TEST: Image Editing with simple icon image ===");

    // Use a simple image from the project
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
                    text: "Edit this image: make it look like a watercolor painting"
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
        const candidate = data.candidates?.[0];
        console.log("Status:", res.status);
        console.log("Finish Reason:", candidate?.finishReason);
        console.log("Finish Message:", candidate?.finishMessage || "none");

        if (candidate?.content?.parts) {
            for (const part of candidate.content.parts) {
                if (part.text) console.log("Text:", part.text);
                if (part.inlineData) {
                    console.log("IMAGE RECEIVED! MIME:", part.inlineData.mimeType);
                    // Save for verification
                    const buffer = Buffer.from(part.inlineData.data, 'base64');
                    fs.writeFileSync('test_edit_output.png', buffer);
                    console.log("Saved to test_edit_output.png");
                }
            }
            console.log("✅ IMAGE EDITING WORKS!");
        } else {
            console.log("❌ IMAGE EDITING FAILED - no content parts");
            console.log("Full response:", JSON.stringify(data, null, 2));
        }
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function testEditWithSimpleImageNoModalities() {
    console.log("\n=== TEST: Image Editing WITHOUT responseModalities ===");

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
                    text: "Edit this image: make it look like a watercolor painting"
                }
            ]
        }]
        // NO generationConfig - let model decide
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

        if (candidate?.content?.parts) {
            for (const part of candidate.content.parts) {
                if (part.text) console.log("Text:", part.text);
                if (part.inlineData) {
                    console.log("IMAGE RECEIVED! MIME:", part.inlineData.mimeType);
                    console.log("✅ EDITING WITHOUT MODALITIES WORKS!");
                    return;
                }
            }
            console.log("Only text returned (no image)");
        } else {
            console.log("❌ FAILED - no content parts");
            console.log("Full response:", JSON.stringify(data, null, 2));
        }
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function main() {
    console.log("Gemini Image EDITING Diagnostic");
    console.log("================================");
    await testEditWithSimpleImage();
    await testEditWithSimpleImageNoModalities();
    console.log("\n================================");
    console.log("Done.");
}

main();
