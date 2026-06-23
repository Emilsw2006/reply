import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useStore } from '../lib/store';
import AuthUI from '../components/AuthUI';
import { StatusBar } from 'expo-status-bar';
import { View, Animated, Easing } from 'react-native';

/** Fundido desde el negro del onboarding: largo y con curva suave (no “corte” brusco). */
const AUTH_SCREEN_FADE_IN_MS = 1180;
const AUTH_FADE_EASING = Easing.bezier(0.22, 1, 0.36, 1);
/** Si el hero no dispara onLoad (raro), no bloquear la pantalla para siempre. */
const AUTH_HERO_READY_FALLBACK_MS = 4500;

export default function AuthScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ mode?: string; onboarding?: string; returnTo?: string }>();
    const { checkSession } = useStore();
    const initialMode = params.mode === 'signup' ? 'signup' : 'login';
    const shouldContinueOnboarding = params.onboarding === '1' || params.returnTo === '/tutorial';

    const screenOpacity = useRef(new Animated.Value(0)).current;
    const heroGateDone = useRef(false);
    const [heroReady, setHeroReady] = useState(false);

    const markHeroReady = useCallback(() => {
        if (heroGateDone.current) return;
        heroGateDone.current = true;
        setHeroReady(true);
    }, []);

    useEffect(() => {
        const t = setTimeout(() => markHeroReady(), AUTH_HERO_READY_FALLBACK_MS);
        return () => clearTimeout(t);
    }, [markHeroReady]);

    useEffect(() => {
        if (!shouldContinueOnboarding) return;
        useStore.getState().setPendingOnboardingReturn(true);
    }, [shouldContinueOnboarding]);

    useEffect(() => {
        if (!heroReady) return;
        Animated.timing(screenOpacity, {
            toValue: 1,
            duration: AUTH_SCREEN_FADE_IN_MS,
            easing: AUTH_FADE_EASING,
            useNativeDriver: true,
        }).start();
    }, [heroReady, screenOpacity]);

    const handleAuthSuccess = async (session?: any) => {
        // Evaluate pendingReturn BEFORE checkSession, which might trigger _layout.tsx and clear it
        const { pendingOnboardingReturn, setPendingOnboardingReturn } = useStore.getState();
        const continueOnboardingAfterAuth = pendingOnboardingReturn || shouldContinueOnboarding;

        // En Expo Go usem una sessió mock (signInWithGoogle/Apple no funcionen sense mòduls natius).
        // Passem-la a `checkSession` perquè no la sobreescrigui consultant Supabase.
        const isExpoGoFake = session?.access_token === 'expo-go-fake-token';
        await checkSession(isExpoGoFake ? session : undefined);

        if (continueOnboardingAfterAuth) {
            router.replace('/tutorial');
        } else if (params.returnTo) {
            router.replace(params.returnTo as any);
        } else {
            // Usuari recurrent: navegar directament a home (sense pantalla legal).
            router.replace('/(tabs)');
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#000' }}>
            <StatusBar style="light" />

            <Animated.View
                style={{ flex: 1, opacity: screenOpacity }}
                pointerEvents={heroReady ? 'auto' : 'none'}
            >
                <AuthUI
                    onAuthSuccess={handleAuthSuccess}
                    initialMode={initialMode}
                    onHeroReady={markHeroReady}
                />
            </Animated.View>
        </View>
    );
}
