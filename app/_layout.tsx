import { useEffect, useState, useRef } from 'react';
import { Slot, useRouter, useSegments, useGlobalSearchParams } from 'expo-router';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, View, StyleSheet, Linking, LogBox, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import ReminderModal from '../components/ReminderModal';

// Ignore transient Supabase auto-refresh errors caused by AsyncStorage in iOS simulators
LogBox.ignoreLogs(['Auto refresh tick failed with error. This is likely a transient error.']);

// Prevent splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
    const segments = useSegments();
    const router = useRouter();
    const globalParams = useGlobalSearchParams();
    const { 
        session, 
        hasAcceptedLegal, 
        hasSeenOnboarding, 
        pendingOnboardingReturn, 
        isHydrated, 
        setSession, 
        setUser,
        checkSession: storeCheckSession 
    } = useStore();
    const [isReady, setIsReady] = useState(false);
    const { fetchUser, fetchGenerations, startRealtimeSync } = useStore();
    const realtimeCleanupRef = useRef<(() => void) | null>(null);

    // Realtime sync: obre canals Supabase quan hi ha sessió, tanca quan no n'hi ha
    useEffect(() => {
        const userId = session?.user?.id;
        if (userId) {
            // Tancar canals anteriors si n'hi ha
            realtimeCleanupRef.current?.();
            realtimeCleanupRef.current = startRealtimeSync(userId);
        } else {
            realtimeCleanupRef.current?.();
            realtimeCleanupRef.current = null;
        }
        return () => {
            realtimeCleanupRef.current?.();
        };
    }, [session?.user?.id]);

    // AppState: refrescar dades quan l'app torna al primer pla
    useEffect(() => {
        const sub = AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active' && session?.user?.id) {
                fetchUser();
                fetchGenerations();
            }
        });
        return () => sub.remove();
    }, [session?.user?.id]);

    // 1. Initial Auth and Deep Link Sync
    useEffect(() => {
        const checkSession = async (existingSession?: any) => {
            try {
                await storeCheckSession(existingSession);
                const currentSession = useStore.getState().session;
                const user = useStore.getState().user;
                console.log("RootLayout: checkSession completed. User:", user?.id || 'none');
            } catch (e) {
                console.error("RootLayout: checkSession failed", e);
            }
        };

        const handleDeepLink = (url: string) => {
            console.log("RootLayout: Received Deep Link ->", url);
            if (url.includes('access_token')) {
                // Supabase will handle the hash automatically if we trigger an auth state change check
                checkSession();
            }
        };

        const handleInitialUrl = async () => {
            const url = await Linking.getInitialURL();
            if (url) handleDeepLink(url);
        };

        const unsub = useStore.persist.onFinishHydration((state) => {
            console.log("RootLayout: Store Hydration Finished. PendingReturn:", state.pendingOnboardingReturn);
        });

        checkSession().finally(() => {
            setIsReady(true);
            handleInitialUrl();
        });

        // 1. Global Deep Link Listener (Critical for Expo Go OAuth)
        const linkSubscription = Linking.addEventListener('url', (event) => {
            handleDeepLink(event.url);
        });

        // Listen for OAuth session changes (e.g. after Google Sign-In redirect)
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (event === 'SIGNED_IN' && session) {
                    console.log("RootLayout: onAuthStateChange trigger SIGNED_IN. Updating store with session directly.");
                    storeCheckSession(session);
                } else if (event === 'SIGNED_OUT') {
                    console.log("RootLayout: onAuthStateChange trigger SIGNED_OUT");
                    useStore.getState().setSession(null);
                    useStore.getState().setUser(null);
                }
            }
        );

        return () => {
            unsub();
            subscription.unsubscribe();
            linkSubscription.remove();
        };
    }, []);

    // 2. Main Navigation Guard
    useEffect(() => {
        if (!isReady || !isHydrated) return;

        const segmentStr = segments.join('/');
        const inAuthGroup = segments[0] === 'auth' || (segments[0] === '(auth)');
        const inOnboardingGroup = segments[0] === 'onboarding';
        const inLegalGroup = segments[0] === 'legal';
        const inPricingGroup = segments[0] === 'pricing';
        const inTutorialGroup = segments[0] === 'tutorial';
        const inTabsGroup = segments[0] === '(tabs)';

        // Detect if we are currently in an auth screen that was triggered by onboarding
        // Using both segments and global params for maximum reliability
        const isCurrentlyInOnboardingAuth = inAuthGroup && (
            segments.includes('onboarding') || 
            segmentStr.includes('onboarding') || 
            globalParams.onboarding === '1' || 
            globalParams.returnTo === '/tutorial'
        );

        console.log(`RootLayout: Nav check. Session: ${!!session}, Legal: ${hasAcceptedLegal}, PendingReturn: ${pendingOnboardingReturn}, Segments: ${segmentStr}, OnboardingAuth: ${isCurrentlyInOnboardingAuth}`);

        if (session) {
            // --- LOGGED IN CASE ---
            
            // EMERGENCY RECOVERY: If we are in the auth screen and it has onboarding context, 
            // but the store flag is false, set it to true.
            if (isCurrentlyInOnboardingAuth && !pendingOnboardingReturn) {
                console.log("RootLayout: Logged in + Auth Onboarding Context -> Force setting pendingOnboardingReturn = true");
                useStore.getState().setPendingOnboardingReturn(true);
                return;
            }

            if (pendingOnboardingReturn) {
                if (!inTutorialGroup) {
                    console.log("RootLayout: Logged in + PendingReturn -> Forcing redirect to /tutorial");
                    router.replace('/tutorial');
                }
                return;
            } 
            
            // Usuari autoritzat: no hi ha pantalla legal; auth/onboarding/tutorial/legal redirigeixen a home.
            if (inAuthGroup || inLegalGroup || inOnboardingGroup || inTutorialGroup) {
                console.log("RootLayout: Logged in (Authorized) -> Redirecting to (tabs)");
                router.replace('/(tabs)');
                return;
            }
        } else {
            // --- NOT LOGGED IN CASE ---
            const inTransition = !segments.length;
            const isAtOnboarding = inOnboardingGroup;
            const isAtAuthWithFlag = pendingOnboardingReturn && inAuthGroup;
            
            // If we are NOT at onboarding, NOT at auth, and NOT in transition, force to auth/onboarding
            if (!inTransition && !isAtOnboarding && !inAuthGroup && !inLegalGroup) {
                if (hasSeenOnboarding) {
                    console.log("RootLayout: Not logged in (Seen Onboarding) -> Redirecting to /auth");
                    router.replace('/auth');
                } else {
                    console.log("RootLayout: Not logged in (Fresh) -> Redirecting to /onboarding");
                    router.replace('/onboarding');
                }
            }
        }
    }, [isReady, isHydrated, pendingOnboardingReturn, hasAcceptedLegal, segments, session, hasSeenOnboarding, globalParams]);

    useEffect(() => {
        if (isReady) {
            SplashScreen.hideAsync().catch(() => {});
        }
    }, [isReady]);

    if (!isReady) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator size="large" color="#D4FF00" />
            </View>
        );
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

const styles = StyleSheet.create({
    loading: {
        flex: 1,
        backgroundColor: '#121212',
        justifyContent: 'center',
        alignItems: 'center',
    },
});
