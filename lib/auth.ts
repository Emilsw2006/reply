import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import * as AppleAuthentication from 'expo-apple-authentication';
import { ensureRevenueCatConfigured } from './revenueCat';

// Ensure any previous auth session is dismissed
WebBrowser.maybeCompleteAuthSession();

/**
 * Sign in with Google using Supabase OAuth (browser-based flow).
 * 
 * Flow:
 * 1. Request OAuth URL from Supabase
 * 2. Open in-app browser with Google login
 * 3. Google redirects to Supabase callback
 * 4. Supabase redirects to our app via deep link (influ-ai://auth/callback)
 * 5. Extract tokens from URL and set session
 */
// Redirect URI dynamic based on environment (Expo Go vs Native)
const getRedirectUri = () => {
    const Constants = require('expo-constants').default;
    // In Expo Go, we use Linking.createURL. In Native, we use our custom scheme.
    const isExpoGo = Constants.appOwnership === 'expo';
    return isExpoGo
        ? Linking.createURL('auth/callback')
        : 'influ-ai://auth/callback';
};

const NATIVE_REDIRECT_URI = getRedirectUri();

export async function signInWithGoogle() {
    const redirectTo = NATIVE_REDIRECT_URI;
    console.log("OAuth Redirect URI:", redirectTo);

    // 2. Get the OAuth URL from Supabase
    const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo,
            skipBrowserRedirect: true,
        },
    });

    if (error) throw error;
    if (!data?.url) throw new Error('No OAuth URL returned from Supabase');

    console.log("Opening Auth Session with URL:", data.url);

    // 3. Open Auth Session and let Expo handle the intercept natively
    console.log("signInWithGoogle: Calling WebBrowser.openAuthSessionAsync...");
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    console.log("signInWithGoogle: WebBrowser Result Type:", result.type);
    if (result.type === 'success') {
        const url = result.url;
        console.log("signInWithGoogle: WebBrowser success. Redirect URL:", url);
        const fragment = url.split('#')[1] || url.split('?')[1];
        console.log("signInWithGoogle: Extracted fragment:", fragment ? "found" : "not found");

        if (fragment) {
            const params = new URLSearchParams(fragment);
            const accessToken = params.get('access_token');
            const refreshToken = params.get('refresh_token');

            if (accessToken && refreshToken) {
                console.log("signInWithGoogle: Setting session...");
                const { data: { session }, error: sessionError } = await supabase.auth.setSession({
                    access_token: accessToken,
                    refresh_token: refreshToken,
                });

                if (sessionError) throw sessionError;

                console.log("signInWithGoogle: Session set successfully!");

                // Sync with RevenueCat
                if (session?.user) {
                    try {
                        if (ensureRevenueCatConfigured()) {
                            const Purchases = require('react-native-purchases').default;
                            await Purchases.logIn(session.user.id);
                            console.log("RevenueCat: User logged in successfully", session.user.id);
                        }
                    } catch (e) {
                        // Non-fatal: log silently, don't block auth flow
                        if (__DEV__) console.warn("RevenueCat (auth-google): logIn error", e);
                    }
                }

                return session;
            }
        }
        return null;
    } else {
        console.log(`signInWithGoogle: Result type: ${result.type}. Returning null.`);
        return null;
    }
}

/**
 * Sign in anonymously (solo para pruebas/desarrollo).
 * Requiere tener "Anonymous sign-ins" habilitado en Supabase Dashboard → Auth → Providers.
 */
export async function signInAnonymously() {
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    if (data.session?.user) {
        try {
            if (ensureRevenueCatConfigured()) {
                const Purchases = require('react-native-purchases').default;
                await Purchases.logIn(data.session.user.id);
            }
        } catch (e) {
            if (__DEV__) console.warn('RevenueCat (auth-anonymous): logIn error', e);
        }
    }
    return data.session;
}

/**
 * Sign in with Apple natively on iOS.
 * 
     * Flow:
     * 1. Request Apple Auth Native Modal
     * 2. Get Identity Token
     * 3. Pass token to Supabase
     */
export async function signInWithApple() {
    try {
        console.log("signInWithApple: Checking availability...");
        const isAvailable = await AppleAuthentication.isAvailableAsync();
        if (!isAvailable) {
            console.error("signInWithApple: Apple Authentication is not available on this device.");
            throw new Error('Apple Sign-In no está disponible en este dispositivo. Si estás en el simulador, asegúrate de estar logueado en iCloud.');
        }

        console.log("signInWithApple: Requesting credentials...");
        const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
                AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
        });

        // Sign in via Supabase Auth.
        if (credential.identityToken) {
            const { data, error } = await supabase.auth.signInWithIdToken({
                provider: 'apple',
                token: credential.identityToken,
            });

            if (error) {
                throw error;
            }

            // Sync with RevenueCat
            if (data.session?.user) {
                try {
                    if (ensureRevenueCatConfigured()) {
                        const Purchases = require('react-native-purchases').default;
                        await Purchases.logIn(data.session.user.id);
                        console.log("RevenueCat Apple: User logged in successfully", data.session.user.id);
                    }
                } catch (e) {
                    if (__DEV__) console.warn("RevenueCat Apple: logIn error", e);
                }
            }

            return data.session;
        } else {
            throw new Error('No identityToken received from Apple.');
        }
    } catch (e: any) {
        if (e.code === 'ERR_REQUEST_CANCELED') {
            // handle that the user canceled the sign-in flow
            return null;
        } else {
            throw e;
        }
    }
}
