import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import { acceptLegal, recordLegalAcceptanceInSupabase, hasAcceptedLegal } from '../lib/legal';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';

export default function LegalScreen() {
    const router = useRouter();
    const [accepted, setAccepted] = useState(false);

    // Auth context to mark complete
    const setHasAcceptedLegal = useStore(state => state.setHasAcceptedLegal);
    const session = useStore(state => state.session);

    const handleAccept = async () => {
        // Mark in local storage
        await acceptLegal();

        // Mark in Zustand Store
        setHasAcceptedLegal(true);

        // Async record in DB if logged in
        if (session?.user?.id) {
            recordLegalAcceptanceInSupabase(supabase, session.user.id).catch(err => {
                console.warn("Failed to sync legal acceptance to DB:", err);
            });
        }

        // _layout.tsx will automatically redirect the user once hasAcceptedLegal is true.
        // We do not need an explicit router.replace here because the reactive layout takes over.
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" />
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.content}>
                    <View style={styles.legalHeader}>
                        <Text style={styles.legalAppName}>INFLU AI</Text>
                        <Text style={styles.legalTitle}>Términos y Privacidad</Text>
                        <Text style={styles.legalSubtitle}>
                            Para continuar, lee los documentos legales y acepta los términos.
                        </Text>
                    </View>

                    <View>
                        <Text style={styles.legalLinksHint}>Toca para abrir y leer:</Text>
                        <View style={styles.legalLinksBox}>
                            <TouchableOpacity
                                style={styles.legalLinkRow}
                                onPress={() => router.push('/terms')}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.legalLinkIcon}>📄</Text>
                                <View style={styles.legalLinkTextBox}>
                                    <Text style={styles.legalLinkTitle}>Términos y Condiciones</Text>
                                    <Text style={styles.legalLinkUrl}>Ver documento completo</Text>
                                </View>
                                <ChevronRight size={20} color="#D4FF00" />
                            </TouchableOpacity>
                            <View style={styles.legalDivider} />
                            <TouchableOpacity
                                style={styles.legalLinkRow}
                                onPress={() => router.push('/privacy')}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.legalLinkIcon}>🔒</Text>
                                <View style={styles.legalLinkTextBox}>
                                    <Text style={styles.legalLinkTitle}>Política de Privacidad</Text>
                                    <Text style={styles.legalLinkUrl}>Ver documento completo</Text>
                                </View>
                                <ChevronRight size={20} color="#D4FF00" />
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.legalCheckRow}
                            onPress={() => setAccepted(a => !a)}
                            activeOpacity={0.8}
                        >
                            <View style={[styles.legalCheckbox, accepted && styles.legalCheckboxChecked]}>
                                {accepted && <Check size={14} color="#000" strokeWidth={3} />}
                            </View>
                            <Text style={styles.legalCheckLabel}>
                                He leído y acepto los Términos y Condiciones y la Política de Privacidad
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        style={[styles.legalCtaBtn, !accepted && styles.legalCtaBtnDisabled]}
                        onPress={handleAccept}
                        disabled={!accepted}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.legalCtaBtnText}>Aceptar y Continuar</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
    },
    safeArea: {
        flex: 1,
    },
    content: {
        flex: 1,
        padding: 24,
        justifyContent: 'center',
    },
    legalHeader: {
        marginBottom: 40,
    },
    legalAppName: {
        color: '#D4FF00',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 2,
        marginBottom: 12,
    },
    legalTitle: {
        color: '#FFF',
        fontSize: 32,
        fontWeight: '900',
        letterSpacing: -1,
        marginBottom: 12,
    },
    legalSubtitle: {
        color: '#888',
        fontSize: 16,
        lineHeight: 24,
    },
    legalLinksHint: {
        color: '#FFF',
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 12,
    },
    legalLinksBox: {
        backgroundColor: '#111',
        borderRadius: 16,
        padding: 4,
        borderWidth: 1,
        borderColor: '#222',
        marginBottom: 24,
    },
    legalLinkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    legalLinkIcon: {
        fontSize: 24,
        marginRight: 16,
    },
    legalLinkTextBox: {
        flex: 1,
    },
    legalLinkTitle: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 4,
    },
    legalLinkUrl: {
        color: '#666',
        fontSize: 13,
    },
    legalDivider: {
        height: 1,
        backgroundColor: '#222',
        marginHorizontal: 16,
    },
    legalCheckRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingRight: 20,
        marginBottom: 40,
    },
    legalCheckbox: {
        width: 28,
        height: 28,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: '#444',
        marginRight: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#111',
    },
    legalCheckboxChecked: {
        backgroundColor: '#D4FF00',
        borderColor: '#D4FF00',
    },
    legalCheckLabel: {
        color: '#BBB',
        fontSize: 14,
        lineHeight: 20,
        flex: 1,
    },
    legalCtaBtn: {
        backgroundColor: '#D4FF00',
        borderRadius: 14,
        paddingVertical: 18,
        alignItems: 'center',
        marginTop: 'auto',
    },
    legalCtaBtnDisabled: {
        backgroundColor: '#333',
    },
    legalCtaBtnText: {
        color: '#000',
        fontSize: 17,
        fontWeight: '800',
    },
});
