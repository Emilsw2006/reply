const https = require('https');

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || "AIzaSyCdmMP9_vYZ6ak7RGJ-jSWIGCee0MT3Eow";
const PROJECT_ID = "1069028278925";
const LOCATION = "us-central1";
const MODEL_ID = "imagen-3.0-generate-002";

// Vertex AI Endpoint
const hostname = `${LOCATION}-aiplatform.googleapis.com`;
const path = `/v1/projects/${PROJECT_ID}/locations/${LOCATION}/publishers/google/models/${MODEL_ID}:predict?key=${API_KEY}`;

const data = JSON.stringify({
    instances: [
        { prompt: "A futuristic city with flying cars, cinematic lighting" }
    ],
    parameters: {
        sampleCount: 1,
        aspectRatio: "16:9"
    }
});

const options = {
    hostname: hostname,
    path: path,
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

console.log(`Sending request to https://${hostname}${path}`);

const req = https.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    let responseBody = '';

    res.on('data', (chunk) => {
        responseBody += chunk;
    });

    res.on('end', () => {
        console.log('Response Body:');
        console.log(responseBody.slice(0, 500)); // Log first 500 chars
    });
});

req.on('error', (e) => {
    console.error(`problem with request: ${e.message}`);
});

req.write(data);
req.end();
