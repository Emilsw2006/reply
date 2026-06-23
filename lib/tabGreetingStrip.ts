import { Platform, StyleSheet } from 'react-native';
import { scale, fScale } from './responsive';

/** Franja ampla (legacy). */
export const TAB_GREETING_STRIP_HEIGHT = 152;

/** Padding al voltant del text del saludo. */
const STRIP_V_PAD = 4;

/** Mateixa distància frase → contingut de sota a home, crear imagen i historial. */
export const TAB_GREETING_BELOW_GAP = 12;

/**
 * A Crear imagen (`influHeroSlot`) el bloc de botons va centrat en aquesta alçada mínima.
 * Distància des del final del saludo fins al primer botó ≈ padding del strip + (slot − alçada botons) / 2.
 */
export const INFLU_FIRST_ACTION_SLOT_H = 156;

/** Alçada aproximada del bloc de dos botons (apil·lats + gap); calibració visual. */
const INFLU_ACTIONS_BLOCK_APPROX_H = 118;

/** Mateix offset que a Crear fins al primer botó: aplicar `marginTop` a la tarjeta hero de la home. */
export const GREETING_TO_PRIMARY_TOP_OFFSET = Math.round(
    (INFLU_FIRST_ACTION_SLOT_H - INFLU_ACTIONS_BLOCK_APPROX_H) / 2
);

export const tabGreetingStyles = StyleSheet.create({
    strip: {
        height: scale(TAB_GREETING_STRIP_HEIGHT),
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: scale(24),
    },
    /** Alçada segons el text + buit uniforme abans del bloc de sota. */
    stripCompact: {
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: scale(24),
        paddingTop: scale(STRIP_V_PAD),
        paddingBottom: scale(STRIP_V_PAD + TAB_GREETING_BELOW_GAP),
    },
    /** Mateix que `stripCompact` sense padding horitzontal (p. ex. FlatList amb `paddingHorizontal` al contenidor). */
    stripCompactInList: {
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: 0,
        paddingTop: scale(STRIP_V_PAD),
        paddingBottom: scale(STRIP_V_PAD + TAB_GREETING_BELOW_GAP),
    },
    stripInList: {
        height: scale(TAB_GREETING_STRIP_HEIGHT),
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'flex-start',
    },
    stripInListCompact: {
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingTop: scale(STRIP_V_PAD),
        paddingBottom: scale(STRIP_V_PAD + TAB_GREETING_BELOW_GAP),
    },
    text: {
        fontSize: fScale(22),
        fontWeight: '600',
        lineHeight: Platform.OS === 'android' ? fScale(30) : fScale(28),
        textAlign: 'left',
        ...Platform.select({
            android: { includeFontPadding: false },
            default: {},
        }),
    },
    gray: { color: '#666' },
    white: { color: '#FFFFFF' },
});
