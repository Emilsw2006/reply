import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EdgeFabProps = {
    onPress: () => void;
    /** Offset extra por encima del safe area inferior (p. ej. si hay otro FAB). */
    bottomOffset?: number;
    label: string;
    accessibilityLabel: string;
    edge: 'left' | 'right';
};

/**
 * FAB esquinado (mismo aspecto que Skip): fondo blanco semitransparente, texto negro.
 */
export function EdgeFab({ onPress, bottomOffset = 8, label, accessibilityLabel, edge }: EdgeFabProps) {
    const insets = useSafeAreaInsets();
    return (
        <TouchableOpacity
            style={[
                styles.fabBase,
                edge === 'left' ? styles.fabLeft : styles.fabRight,
                { bottom: Math.max(insets.bottom, 12) + bottomOffset },
            ]}
            onPress={onPress}
            activeOpacity={0.9}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            <Text style={styles.fabText}>{label}</Text>
        </TouchableOpacity>
    );
}

type SkipFabProps = {
    onPress: () => void;
    bottomOffset?: number;
};

/**
 * Botón flotante “Skip” para saltar solo el paso / pantalla actual (onboarding, paywall, tutorial…).
 */
export default function SkipFab({ onPress, bottomOffset = 8 }: SkipFabProps) {
    return (
        <EdgeFab
            onPress={onPress}
            bottomOffset={bottomOffset}
            edge="right"
            label="Skip"
            accessibilityLabel="Saltar este paso"
        />
    );
}

/** Misma UI que Skip, esquina inferior izquierda (volver atrás). */
export function BackFab({ onPress, bottomOffset = 8 }: SkipFabProps) {
    return (
        <EdgeFab
            onPress={onPress}
            bottomOffset={bottomOffset}
            edge="left"
            label="Atrás"
            accessibilityLabel="Volver atrás"
        />
    );
}

const styles = StyleSheet.create({
    fabBase: {
        position: 'absolute',
        backgroundColor: 'rgba(255,255,255,0.9)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        zIndex: 100000,
        ...Platform.select({
            android: { elevation: 20 },
        }),
    },
    fabRight: {
        right: 0,
        borderTopLeftRadius: 10,
    },
    fabLeft: {
        left: 0,
        borderTopRightRadius: 10,
    },
    fabText: {
        color: '#000',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.2,
    },
});
