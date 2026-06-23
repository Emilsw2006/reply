const fs = require('fs');
const jwt = require('jsonwebtoken');
const https = require('https');

const KEY_PATH = '/Users/manu/Downloads/SubscriptionKey_CRK788H7KK.p8';
const KEY_ID = 'CRK788H7KK';
const ISSUER_ID = '7736abc1-f697-491e-acc8-9ade3cf9e316';
const BUNDLE_ID = 'com.manu.reply';

console.log('=== Apple StoreKit API Key Verification ===\n');

// 1. Read key
let privateKey;
try {
    privateKey = fs.readFileSync(KEY_PATH, 'utf8');
    console.log('[OK] Key file found:', KEY_PATH);
    console.log('[OK] Key starts with:', privateKey.substring(0, 40) + '...');
} catch (e) {
    console.error('[FAIL] Cannot read key file:', e.message);
    process.exit(1);
}

// 2. Generate JWT for App Store Server API
const now = Math.floor(Date.now() / 1000);
const payload = {
    iss: ISSUER_ID,
    iat: now,
    exp: now + 3600,
    aud: 'appstoreconnect-v1',
    bid: BUNDLE_ID,
};

let token;
try {
    token = jwt.sign(payload, privateKey, {
        algorithm: 'ES256',
        header: { alg: 'ES256', kid: KEY_ID, typ: 'JWT' },
    });
    console.log('[OK] JWT generated successfully');
    console.log('[OK] Token length:', token.length, 'chars\n');
} catch (e) {
    console.error('[FAIL] JWT generation failed:', e.message);
    console.error('  This usually means the .p8 key is corrupted or not an ES256 key.');
    process.exit(1);
}

// 3. Test against Apple App Store Server API (sandbox)
// We use a fake transaction ID - we expect 404 (not found) if auth works,
// or 401/403 if auth fails
const testUrl = 'https://api.storekit-sandbox.itunes.apple.com/inApps/v1/subscriptions/999999999999';

console.log('Testing connection to Apple StoreKit Sandbox API...');
console.log('URL:', testUrl, '\n');

const url = new URL(testUrl);
const options = {
    hostname: url.hostname,
    path: url.pathname,
    method: 'GET',
    headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
    },
};

const req = https.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
        console.log('=== RESULT ===');
        console.log('Status:', res.statusCode);
        console.log('Headers:', JSON.stringify(res.headers, null, 2));
        if (body) {
            try { console.log('Body:', JSON.stringify(JSON.parse(body), null, 2)); }
            catch { console.log('Body:', body.substring(0, 500)); }
        }

        console.log('\n=== INTERPRETATION ===');
        switch (res.statusCode) {
            case 200:
                console.log('[OK] Key is VALID and connected. Apple accepted the request.');
                break;
            case 404:
                console.log('[OK] Key is VALID! Apple authenticated the request but the transaction ID does not exist (expected).');
                console.log('  Your .p8 key, Key ID, and Issuer ID are all correct.');
                break;
            case 401:
                console.log('[FAIL] 401 Unauthorized - JWT is invalid.');
                console.log('  Possible causes:');
                console.log('  - Wrong Key ID');
                console.log('  - Wrong Issuer ID');
                console.log('  - .p8 file does not match this Key ID');
                console.log('  - Key was revoked in App Store Connect');
                break;
            case 403:
                console.log('[FAIL] 403 Forbidden - Authentication OK but access denied.');
                console.log('  Possible causes:');
                console.log('  - Paid Apps agreement not signed or being updated in App Store Connect');
                console.log('  - Key does not have In-App Purchase permission');
                console.log('  - Bundle ID mismatch');
                break;
            case 429:
                console.log('[WARN] 429 Too Many Requests - Key works but rate limited. Try again later.');
                break;
            default:
                console.log(`[???] Unexpected status ${res.statusCode}. Check the body above.`);
        }
    });
});

req.on('error', (e) => {
    console.error('[FAIL] Network error:', e.message);
    console.error('  Cannot reach Apple servers. Check your internet connection.');
});

req.setTimeout(15000, () => {
    console.error('[FAIL] Request timed out (15s).');
    console.error('  Apple servers might be slow or blocked.');
    req.destroy();
});

req.end();
