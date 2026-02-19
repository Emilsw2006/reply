import { Redirect } from 'expo-router';
import { useStore } from '../lib/store';

export default function Index() {
    const session = useStore((state) => state.session);
    const hasSeenOnboarding = useStore((state) => state.hasSeenOnboarding);

    // Simple authentication guard
    if (session) {
        return <Redirect href="/(tabs)" />;
    }

    if (hasSeenOnboarding) {
        return <Redirect href="/auth" />;
    }

    return <Redirect href="/onboarding" />;
}
