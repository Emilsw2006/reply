import React, { useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Platform,
    Linking,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, ChevronRight, Wallet } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import Purchases from 'react-native-purchases';
import { useStore } from '../lib/store';
import { useSubscriptions } from '../lib/useSubscriptions';
import { formatAppBalanceFromUsdCents, useAppCurrencyDisplay } from '../lib/appCurrencyDisplay';

export default function SubscriptionPlansScreen() {
    const router = useRouter();
    const { user } = useStore();
    const currencyDisplay = useAppCurrencyDisplay();
    const { isPremium } = useSubscriptions();
    const isWebSubscribed = (user?.subscription_source ?? '').toLowerCase() === 'web';
    const subscribed = isPremium || isWebSubscribed;

    useEffect(() => {
        if (!subscribed) {
            router.replace('/pricing');
        }
    }, [subscribed, router]);

    const handleManageApple = async () => {
        if (Platform.OS !== 'ios') {
            Alert.alert('Gestionar suscripción', 'Abre Ajustes del sistema en un dispositivo iOS.');
            return;
        }
        try {
            await Purchases.showManageSubscriptions();
        } catch {
            try {
                await Linking.openURL('https://apps.apple.com/account/subscriptions');
            } catch {
                Alert.alert(
                    'Gestionar suscripción',
                    'En un iPhone: Ajustes → [tu nombre] → Suscripciones.'
                );
            }
        }
    };

    const handleManageWeb = async () => {
        try {
            await Linking.openURL('https://www.replyapp.es/pricing');
        } catch {
            Alert.alert('Error', 'No se pudo abrir la página.');
        }
    };

    const planTitle = isWebSubscribed && !isPremium
        ? 'Suscripción web'
        : isPremium
            ? 'Reply App Premium'
            : 'Activo';

    if (!subscribed) {
        return (
            <SafeAreaView style={styles.container}>
                <ActivityIndicator style={{ flex: 1 }} color="#D4FF00" size="large" />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Planes y monedero</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.walletCard}>
                    <View style={styles.walletRow}>
                        <Wallet size={28} color="#D4FF00" />
                        <View style={styles.walletTextCol}>
                            <Text style={styles.walletLabel}>Monedero</Text>
                            <Text style={styles.creditsBig}>
                                {formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}
                            </Text>
                            <Text style={styles.creditsUnit}>
                                saldo disponible{currencyDisplay === 'eur' ? ' (equivalencia orientativa)' : ' (USD)'}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>TU PLAN</Text>
                </View>
                <View style={styles.planInfoCard}>
                    <Text style={styles.planName}>{planTitle}</Text>
                    {isWebSubscribed && !isPremium ? (
                        <Text style={styles.planHint}>
                            Gestionas la suscripción en replyapp.es. Puedes combinar con Apple si lo prefieres desde Ajustes.
                        </Text>
                    ) : (
                        <Text style={styles.planHint}>
                            Renovación y cambios de plan desde Apple en &quot;Gestionar suscripción&quot;.
                        </Text>
                    )}
                </View>

                <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>ACCIONES</Text>
                </View>
                <View style={styles.listContainer}>
                    {isWebSubscribed && !isPremium ? (
                        <>
                            <TouchableOpacity style={styles.settingRow} onPress={handleManageWeb}>
                                <Text style={styles.rowLabel}>Gestionar en la web</Text>
                                <ChevronRight size={18} color="#444" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.settingRow, styles.settingRowLast]}
                                onPress={() => router.push('/pricing')}
                            >
                                <Text style={styles.rowLabel}>Suscribirse también en Apple</Text>
                                <ChevronRight size={18} color="#444" />
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <TouchableOpacity style={styles.settingRow} onPress={handleManageApple}>
                                <Text style={styles.rowLabel}>Gestionar suscripción (Apple)</Text>
                                <ChevronRight size={18} color="#444" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.settingRow, styles.settingRowLast]}
                                onPress={() => router.push('/pricing')}
                            >
                                <Text style={styles.rowLabel}>Ver planes y compras</Text>
                                <ChevronRight size={18} color="#444" />
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFF',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    walletCard: {
        backgroundColor: '#1E1E1E',
        borderRadius: 20,
        padding: 24,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#333',
    },
    walletRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
    },
    walletTextCol: {
        flex: 1,
    },
    walletLabel: {
        color: '#666',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1,
        marginBottom: 8,
    },
    creditsBig: {
        color: '#FFF',
        fontSize: 36,
        fontWeight: '800',
    },
    creditsUnit: {
        color: '#D4FF00',
        fontSize: 14,
        fontWeight: '700',
        marginTop: 4,
    },
    sectionTitleWrap: {
        paddingHorizontal: 12,
        marginBottom: 8,
    },
    sectionTitle: {
        color: '#666',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1,
    },
    planInfoCard: {
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        padding: 20,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#333',
    },
    planName: {
        color: '#FFF',
        fontSize: 20,
        fontWeight: '800',
        marginBottom: 8,
    },
    planHint: {
        color: '#888',
        fontSize: 14,
        lineHeight: 20,
    },
    listContainer: {
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#333',
    },
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#2A2A2A',
    },
    settingRowLast: {
        borderBottomWidth: 0,
    },
    rowLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFF',
        flex: 1,
        paddingRight: 12,
    },
});
