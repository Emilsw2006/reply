/**
 * Test script for WaveSpeed Kling V1 AI Multi-Shot API
 * Mirrors the exact same logic as lib/wavespeed.ts
 * 
 * Usage: node test_wavespeed.js
 */

const API_KEY = "83bb3c66614e1aa5921c7a2e1223fae595b3c3f7fd452c082fa7cdb6b4f6eb86";
const API_URL = "https://api.wavespeed.ai/api/v3/kwaivgi/kling-v1/ai-multi-shot";

// Use the same test image that was already uploaded
const TEST_IMAGE = "https://zejkwhqalqnlnqngcivb.supabase.co/storage/v1/object/public/media/b6d03dc3-d103-4a2b-888c-ff978b952df9/1771346512021_source_wavespeed.jpg";

async function testMultishot() {
    console.log("=== WaveSpeed Multi-Shot Test ===");

    // STEP 1: Submit
    console.log("\n1. SUBMIT...");
    const submitRes = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${API_KEY}`
        },
        body: JSON.stringify({ enable_base64_output: false, image: TEST_IMAGE })
    });

    const submitText = await submitRes.text();
    console.log("HTTP:", submitRes.status);
    console.log("Response:", submitText);

    const submitJson = JSON.parse(submitText);
    const requestId = submitJson.data?.id || submitJson.id;
    const pollUrl = submitJson.data?.urls?.get;

    if (!requestId) {
        console.log("FAIL: No request ID");
        return;
    }

    console.log("\nID:", requestId);
    console.log("Poll URL:", pollUrl);

    // STEP 2: Poll using the URL from submit response  
    const url = pollUrl || `https://api.wavespeed.ai/api/v3/predictions/${requestId}/result`;
    console.log("\n2. POLLING:", url);

    for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 5000));
        console.log(`\n--- Poll ${i + 1} ---`);

        const pollRes = await fetch(url, {
            headers: { 'Authorization': `Bearer ${API_KEY}` }
        });
        const pollText = await pollRes.text();
        console.log("HTTP:", pollRes.status);
        console.log("Body:", pollText.substring(0, 400));

        try {
            const json = JSON.parse(pollText);
            const status = json.data?.status || json.status;
            console.log("Status:", status);

            if (status === 'completed' || status === 'succeeded') {
                const outputs = json.data?.outputs || json.outputs;
                if (outputs && outputs.length > 0) {
                    console.log("\nSUCCESS! Got", outputs.length, "outputs:");
                    outputs.forEach((u, i) => console.log(`  [${i}]:`, u));
                    return;
                }
                console.log("Completed but no outputs yet, retrying...");
            } else if (status === 'failed') {
                console.log("FAILED:", json.data?.error || json.error);
                return;
            }
        } catch (e) {
            console.log("Parse error, retrying...");
        }
    }
    console.log("TIMEOUT");
}

testMultishot().catch(e => { console.error("Fatal:", e); process.exit(1); });
