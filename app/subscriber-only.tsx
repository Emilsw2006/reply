import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock, ChevronLeft } from 'lucide-react-native';

const BRAND = '#D4FF00';

/**
 * Pantalla de bloqueo: solo suscriptores.
 * Enllaços des de la paywall (p. ex. tancar el flux de prova gratuïta amb la X).
 */
export default function SubscriberOnlyScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();

    return (
        <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
            <TouchableOpacity
                style={[styles.backRow, { paddingLeft: Math.max(16, insets.left) }]}
                onPress={() => router.back()}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
                <ChevronLeft color="rgba(255,255,255,0.7)" size={22} />
                <Text style={styles.backText}>Volver</Text>
            </TouchableOpacity>

            <View style={styles.body}>
                <View style={styles.lockRing}>
                    <Lock color={BRAND} size={44} strokeWidth={2.2} />
                </View>

                <Text style={styles.title}>Solo suscriptores</Text>
                <Text style={styles.subtitle}>
                    Esta parte de Reply Pro es solo para suscriptores. Desbloquéala con una prueba gratuita o
                    suscribiéndote.
                </Text>

                <TouchableOpacity
                    style={styles.btnPrimary}
                    activeOpacity={0.88}
                    onPress={() =>
                        router.replace({ pathname: '/pricing', params: { openTrial: '1' } })
                    }
                >
                    <Text style={styles.btnPrimaryText}>Iniciar prueba gratis</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.btnSecondary}
                    activeOpacity={0.88}
                    onPress={() => router.replace('/pricing')}
                >
                    <Text style={styles.btnSecondaryText}>Suscribirse</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#000',
    },
    backRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 8,
        marginBottom: 8,
    },
    backText: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 16,
        fontWeight: '600',
    },
    body: {
        flex: 1,
        paddingHorizontal: 28,
        justifyContent: 'center',
        alignItems: 'center',
    },
    lockRing: {
        width: 104,
        height: 104,
        borderRadius: 52,
        borderWidth: 2,
        borderColor: 'rgba(212, 255, 0, 0.45)',
        backgroundColor: 'rgba(212, 255, 0, 0.08)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 28,
    },
    title: {
        color: '#FFF',
        fontSize: 26,
        fontWeight: '900',
        textAlign: 'center',
        letterSpacing: -0.5,
        marginBottom: 12,
    },
    subtitle: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 16,
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 36,
    },
    btnPrimary: {
        backgroundColor: BRAND,
        width: '100%',
        maxWidth: 360,
        paddingVertical: 17,
        borderRadius: 28,
        alignItems: 'center',
        marginBottom: 14,
    },
    btnPrimaryText: {
        color: '#000',
        fontSize: 17,
        fontWeight: '800',
    },
    btnSecondary: {
        width: '100%',
        maxWidth: 360,
        paddingVertical: 16,
        borderRadius: 28,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: 'rgba(212, 255, 0, 0.45)',
    },
    btnSecondaryText: {
        color: BRAND,
        fontSize: 17,
        fontWeight: '700',
    },
});
