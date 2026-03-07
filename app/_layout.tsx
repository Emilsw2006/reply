import '../global.css';
import { Redirect, Slot, useRouter, useSegments } from 'expo-router';
import { View, Platform, LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import ReminderModal from '../components/ReminderModal';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';

// Suppress expected dev-only errors from SDK internals that cause red overlays
LogBox.ignoreLogs([
    '[RevenueCat]',
    'RevenueCat',
    'Error fetching offerings',
    'AuthRetryableFetchError',
    'Network request failed',
    'store: Error in checkSession',
    'Invalid Refresh Token',
    'AuthApiError',
    'Generation Failed',
    'Error Details',
]);


export default function RootLayout() {
    const checkSession = useStore((state) => state.checkSession);
    const hasSeenOnboarding = useStore((state) => state.hasSeenOnboarding);
    const setHasSeenOnboarding = useStore((state) => state.setHasSeenOnboarding); // In case we need to reset for dev
    const session = useStore((state) => state.session);
    const hasAcceptedLegal = useStore((state) => state.hasAcceptedLegal);

    const segments = useSegments();
    const router = useRouter();

    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        // Initialize RevenueCat (iOS only).
        // Use env key if available, otherwise fall back to the known public API key
        // for the "Reply App (App Store)" app in RevenueCat.
        if (Platform.OS === 'ios') {
            const envKey = process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
            const fallbackKey = 'appl_JFUqdyMIfRqvQfPUWmXUBehpzjX';
            const rcKey = envKey || fallbackKey;

            const isExpoGo = Constants.appOwnership === 'expo';

            if (rcKey) {
                if (isExpoGo) {
                    console.log("RevenueCat: Expo Go detected. Skipping real key configuration.");
                } else {
                    try {
                        Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.ERROR);
                        Purchases.configure({ apiKey: rcKey });
                        console.log(`RevenueCat: Initialized with API Key (${envKey ? 'env' : 'fallback'})`);
                    } catch (e) {
                        console.warn("RevenueCat: Error configuring Purchases (this is normal in Expo Go):", e);
                    }
                }
            } else {
                console.warn("RevenueCat: No RevenueCat API key available (env or fallback).");
            }
        }

        const handleInitialUrl = async () => {
            const url = await Linking.getInitialURL();
            if (url) {
                console.log("RootLayout: Initial URL detected ->", url.substring(0, 100));
                handleDeepLink(url);
            }
        };

        const handleDeepLink = async (url: string) => {
            if (url.includes('access_token')) {
                console.log("RootLayout: OAuth redirect detected. Manually setting session...");
                if (Platform.OS === 'ios') {
                    WebBrowser.dismissBrowser();
                }

                const fragment = url.split('#')[1] || url.split('?')[1];
                if (fragment) {
                    const params = new URLSearchParams(fragment);
                    const accessToken = params.get('access_token');
                    const refreshToken = params.get('refresh_token');

                    if (accessToken && refreshToken) {
                        try {
                            // We call setSession but we don't necessarily need to await it if we trust the listener
                            console.log("RootLayout: Calling setSession...");
                            const { error } = await supabase.auth.setSession({
                                access_token: accessToken,
                                refresh_token: refreshToken,
                            });
                            if (error) console.error("RootLayout: setSession error", error);
                            else console.log("RootLayout: setSession finished successfully!");
                        } catch (e: any) {
                            console.error("RootLayout: setSession failed", e);
                        }
                    }
                }
            }
        };

        checkSession().finally(() => {
            setIsReady(true);
            handleInitialUrl();
        });

        // 1. Global Deep Link Listener (Critical for Expo Go OAuth)
        const linkSubscription = Linking.addEventListener('url', async (event) => {
            console.log("RootLayout: Caught URL Event ->", event.url.substring(0, 100));
            handleDeepLink(event.url);
        });

        // Listen for OAuth session changes (e.g. after Google Sign-In redirect)
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (event === 'SIGNED_IN' && session) {
                    console.log("RootLayout: onAuthStateChange trigger SIGNED_IN. Updating store with session directly.");
                    // Passing the session directly to checkSession avoids calling getSession() 
                    // and hitting the potential deadlock in the Supabase SDK.
                    checkSession(session);
                } else if (event === 'SIGNED_OUT') {
                    console.log("RootLayout: onAuthStateChange trigger SIGNED_OUT");
                    useStore.getState().setSession(null);
                    useStore.getState().setUser(null);
                }
            }
        );

        return () => {
            subscription.unsubscribe();
            linkSubscription.remove();
        };
    }, []);

    useEffect(() => {
        if (!isReady) return;

        const inAuthGroup = segments[0] === 'auth' || (segments[0] === '(auth)');
        const inOnboardingGroup = segments[0] === 'onboarding';
        const inTabsGroup = segments[0] === '(tabs)';
        const inLegalGroup = segments[0] === 'legal';
        const inPricingGroup = segments[0] === 'pricing';

        console.log(`RootLayout: Nav check. Session: ${!!session}, Onboarding: ${hasSeenOnboarding}, Legal: ${hasAcceptedLegal}, Segments: ${segments.join('/')}`);

        if (session) {
            // Logged in:
            if (!hasAcceptedLegal) {
                // Need to go through pricing and then legal before entering the app
                // Allow pricing and legal screens, redirect elsewhere to pricing
                if (!inPricingGroup && !inLegalGroup) {
                    console.log("RootLayout: Logged in, must complete pricing -> Redirecting to pricing");
                    router.replace('/pricing');
                }
            } else {
                // Legal accepted — allow normal navigation
                if (inAuthGroup || inLegalGroup || inPricingGroup) {
                    console.log("RootLayout: Legal accepted, leaving auth/legal/pricing -> Redirecting to tabs/onboarding");
                    router.replace(hasSeenOnboarding ? '/(tabs)' : '/onboarding');
                } else if (!hasSeenOnboarding && !inTabsGroup && !inOnboardingGroup) {
                    console.log("RootLayout: Logged in, legal accepted, but no onboarding -> Redirecting to onboarding");
                    router.replace('/onboarding');
                }
            }
        } else {
            // Not logged in: show onboarding first, then push to auth
            const inTransition = !segments.length;
            if (!inTransition && !inAuthGroup && !inOnboardingGroup) {
                // Redirect to onboarding if they haven't seen it, otherwise to auth
                console.log(`RootLayout: Not logged in, not on auth/onboarding -> ${hasSeenOnboarding ? '/auth' : '/onboarding'}`);
                router.replace(hasSeenOnboarding ? '/auth' : '/onboarding');
            }
        }
    }, [isReady, hasSeenOnboarding, hasAcceptedLegal, segments, session]);

    if (!isReady) {
        return null; // Or a Splash Screen component
    }

    return (
        <SafeAreaProvider>
            <StatusBar style="light" />
            <View style={{ flex: 1, backgroundColor: '#121212' }}>
                <Slot />
                <ReminderModal />
            </View>
        </SafeAreaProvider>
    );
}
