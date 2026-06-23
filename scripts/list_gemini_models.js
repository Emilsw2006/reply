const fs = require('fs');
const path = require('path');

const envLocal = fs.readFileSync('.env.local', 'utf8');
const apiKeyMatch = envLocal.match(/EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY=(.*)/) || envLocal.match(/EXPO_PUBLIC_GEMINI_API_KEY=(.*)/);
const apiKey = apiKeyMatch ? apiKeyMatch[1].trim() : '';

if (!apiKey) {
    console.error('API Key not found in .env.local');
    process.exit(1);
}

async function listModels() {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        console.log('Available Models:');
        if (data.models) {
            console.log(data.models.map(m => m.name).join('\n'));
        } else {
            console.error('No models found or error:', data);
        }
    } catch (e) {
        console.error('Fetch failed:', e);
    }
}

listModels();
