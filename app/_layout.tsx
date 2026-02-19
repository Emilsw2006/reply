import '../global.css';
import { Redirect, Slot, useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';

export default function RootLayout() {
    const checkSession = useStore((state) => state.checkSession);
    const hasSeenOnboarding = useStore((state) => state.hasSeenOnboarding);
    const setHasSeenOnboarding = useStore((state) => state.setHasSeenOnboarding); // In case we need to reset for dev

    const segments = useSegments();
    const router = useRouter();

    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        checkSession().finally(() => {
            setIsReady(true);
        });
    }, []);

    useEffect(() => {
        if (!isReady) return;

        const inOnboardingGroup = segments[0] === 'onboarding';

        // Restore onboarding for new users
        if (!hasSeenOnboarding && !inOnboardingGroup) {
            router.replace('/onboarding');
        }
    }, [isReady, hasSeenOnboarding, segments]);

    if (!isReady) {
        return null; // Or a Splash Screen component
    }

    return (
        <SafeAreaProvider>
            <StatusBar style="light" />
            <View style={{ flex: 1, backgroundColor: '#121212' }}>
                <Slot />
            </View>
        </SafeAreaProvider>
    );
}
