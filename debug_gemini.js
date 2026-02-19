const { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } = require("@google/generative-ai");
const fs = require('fs');
const path = require('path');

const API_KEY = "AIzaSyDDt-Y4pUIuo5Udd1NdRvOScBKcIPqET-A";
const genAI = new GoogleGenerativeAI(API_KEY);

const safetySettings = [
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
];

async function testModel(modelName) {
    const logStream = fs.createWriteStream('debug_output.txt', { flags: 'a' });
    const log = (msg) => { console.log(msg); logStream.write(msg + '\n'); };

    log(`\n--- Testing Model: ${modelName} ---`);
    try {
        const model = genAI.getGenerativeModel({
            model: modelName,
            generationConfig: { imageConfig: { aspectRatio: "3:4" } },
            safetySettings
        });

        // Phase 1: Generate Person
        log(`[${modelName}] Phase 1: Generate Person`);
        const result = await model.generateContent("A realistic photo of a young professional person, portrait");
        const response = await result.response;
        log(`Finish Reason: ${response.candidates[0].finishReason}`);

        if (response.candidates[0].content?.parts[0]?.inlineData) {
            log("SUCCESS: Person Generated!");
            const personImageBase64 = response.candidates[0].content.parts[0].inlineData.data;
            fs.writeFileSync(`temp_${modelName}_person.png`, Buffer.from(personImageBase64, 'base64'));

            // Phase 2: Edit Person
            log(`[${modelName}] Phase 2: Edit Person (Make Cyberpunk)`);
            const imagePart = {
                inlineData: {
                    data: personImageBase64,
                    mimeType: "image/jpeg"
                }
            };
            const result2 = await model.generateContent(["Make this person look like a cyberpunk character with neon lights", imagePart]);
            const response2 = await result2.response;
            log(`Finish Reason: ${response2.candidates[0].finishReason}`);

            if (response2.candidates[0].content?.parts[0]?.inlineData) {
                log("SUCCESS: Person Edited!");
            } else {
                log("FAILURE: Edit Blocked.");
                try { log("Text Response: " + response2.text()); } catch (e) { log("No text response."); }
            }

        } else {
            log("FAILURE: No person generated.");
            try { log("Text Response: " + response.text()); } catch (e) { log("No text response."); }
        }
    } catch (e) {
        log(`Test Failed: ${e.message}`);
    }
}

async function run() {
    // fs.writeFileSync('debug_output.txt', ''); // Clear log
    await testModel("gemini-2.0-flash-exp");
}

run();
