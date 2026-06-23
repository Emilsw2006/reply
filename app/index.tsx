import React from 'react';
import { Redirect } from 'expo-router';
import { useStore } from '../lib/store';

export default function Index() {
    const { session, pendingOnboardingReturn } = useStore();

    if (session) {
        if (pendingOnboardingReturn) {
            return <Redirect href="/tutorial" />;
        }
        return <Redirect href="/(tabs)" />;
    }

    return <Redirect href="/onboarding" />;
}
