import { useRef } from 'react';
import { PanResponder } from 'react-native';
import { useRouter } from 'expo-router';

// Tab order (left → right) — use simple root-relative paths
const TAB_ROUTES = [
    '/influ',
    '/',
    '/ai-agent',
    '/history',
] as const;

type TabRoute = (typeof TAB_ROUTES)[number];

const MIN_SWIPE_DISTANCE = 60;   // min horizontal px to trigger navigation
const MAX_VERTICAL_RATIO  = 1.2; // reject if too diagonal (|dy| > |dx| * ratio)

/**
 * Returns PanResponder handlers that navigate between tabs on horizontal swipe.
 * Spread the result onto the root View of each tab screen.
 *
 * The hero ScrollView on the Kling screen captures its own horizontal gestures,
 * so swiping on it switches Kling modes instead of navigating tabs.
 *
 * @param currentRoute - The route of the current tab (e.g. '/')
 * @param shouldIgnore - Optional callback to ignore gestures based on the event (e.g. if target is in a certain area)
 */
export function useTabSwipe(
    currentRoute: TabRoute,
    shouldIgnore?: (event: any) => boolean
) {
    const router = useRouter();

    // Keep a ref to the navigation function so the PanResponder closure
    // always sees the latest router + currentRoute without being re-created.
    const navigateRef = useRef<(dx: number) => void>(() => {});

    navigateRef.current = (dx: number) => {
        const idx = TAB_ROUTES.indexOf(currentRoute);
        if (dx < -MIN_SWIPE_DISTANCE && idx < TAB_ROUTES.length - 1) {
            // Swipe left → next tab
            router.replace(TAB_ROUTES[idx + 1] as any);
        } else if (dx > MIN_SWIPE_DISTANCE && idx > 0) {
            // Swipe right → previous tab
            router.replace(TAB_ROUTES[idx - 1] as any);
        }
    };

    const panResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (event, gs) => {
                // If the screen wants us to ignore this gesture (e.g. on a hero card)
                if (shouldIgnore && shouldIgnore(event)) {
                    return false;
                }

                const absDx = Math.abs(gs.dx);
                const absDy = Math.abs(gs.dy);
                return absDx > 10 && absDx > absDy * MAX_VERTICAL_RATIO;
            },
            // Don't steal gestures from children (ScrollViews, buttons, etc.)
            onMoveShouldSetPanResponderCapture: () => false,
            onPanResponderRelease: (_, gs) => {
                navigateRef.current(gs.dx);
            },
        })
    ).current;

    return panResponder.panHandlers;
}
