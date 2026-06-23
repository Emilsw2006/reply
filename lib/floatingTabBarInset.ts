import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Coincidir con app/(tabs)/_layout.tsx → tabBarStyle */
export const FLOATING_TAB_BAR_BOTTOM_OFFSET = 30;
export const FLOATING_TAB_BAR_HEIGHT = 95;

/**
 * Hueco bajo la tarjeta / botón GENERAR: el borde inferior del contenido queda justo encima
 * de la tab flotante (sin contar el texto legal, que va en la franja inferior).
 */
export function useTabBarCardBottomPadding(gapAboveTab = 12) {
    return FLOATING_TAB_BAR_BOTTOM_OFFSET + FLOATING_TAB_BAR_HEIGHT + gapAboveTab;
}

/**
 * Para scrolls que deben terminar por encima de tab + safe area + margen.
 */
export function useFloatingTabBarBottomInset(contentGap = 24) {
    const insets = useSafeAreaInsets();
    return (
        FLOATING_TAB_BAR_BOTTOM_OFFSET +
        FLOATING_TAB_BAR_HEIGHT +
        Math.max(insets.bottom, 12) +
        contentGap
    );
}
