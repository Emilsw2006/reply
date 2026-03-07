import React, { useEffect, useState } from 'react';
import {
    View, ActivityIndicator, Text, TouchableOpacity,
    StyleSheet, ScrollView, Linking, Platform, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import Purchases, { PurchasesPackage } from 'react-native-purchases';
import { useSubscriptions } from '../lib/useSubscriptions';
import { useStore } from '../lib/store';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PLAN_META: Record<string, { name: string; credits: number; period: string; badge?: string }> = {
    monthly: { name: 'Mensual', credits: 600, period: '/mes', badge: 'Más popular' },
    weekly: { name: 'Semanal', credits: 150, period: '/semana' },
};

function classifyPackage(pkg: PurchasesPackage): 'monthly' | 'weekly' | 'unknown' {
    const id = (pkg.identifier + (pkg.product?.productIdentifier ?? '')).toLowerCase();
    if (id.includes('monthly') || id.includes('mensual') || id.includes('rc_monthly')) return 'monthly';
    if (id.includes('weekly') || id.includes('semanal') || id.includes('rc_weekly') || id.includes('semana') || id.includes('week')) return 'weekly';
    return 'unknown';
}

export default function PricingScreen({ isOnboarding = false, onComplete }: { isOnboarding?: boolean; onComplete?: () => void }) {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { isPremium, purchasePackage, restorePurchases } = useSubscriptions();
    const user = useStore((s) => s.user);
    const hasAcceptedLegal = useStore((s) => s.hasAcceptedLegal);
    const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
    const [packages, setPackages] = useState<PurchasesPackage[]>([]);
    const [errorMessage, setErrorMessage] = useState('');
    const [purchasing, setPurchasing] = useState<string | null>(null);
    const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
    const [selected, setSelected] = useState<string | null>(null);

    const loadOfferings = async () => {
        if (Constants.appOwnership === 'expo') {
            setStatus('unavailable');
            setErrorMessage('Prueba en un build nativo (no Expo Go).');
            return;
        }
        setStatus('loading');
        try {
            const offerings = await Purchases.getOfferings();
            let pkgs = offerings.current?.availablePackages ?? offerings.all?.['default']?.availablePackages ?? [];
            if (pkgs.length === 0 && offerings.all) {
                const fallback = offerings.all['default'] ?? Object.values(offerings.all).find((o) => o.availablePackages?.length);
                pkgs = fallback?.availablePackages ?? [];
            }
            if (pkgs.length > 0) {
                const sorted = [...pkgs].sort((a, b) => {
                    const order = { monthly: 0, weekly: 1, unknown: 2 };
                    return order[classifyPackage(a)] - order[classifyPackage(b)];
                });
                setPackages(sorted);
                setSelected(sorted[0]?.identifier ?? null);
                setStatus('ready');
                return;
            }
            setStatus('unavailable');
            setErrorMessage('No hay planes disponibles. Usa un build nativo (no Expo Go) y comprueba la conexión.');
        } catch (e: any) {
            setStatus('error');
            setErrorMessage(e?.message || 'Error al cargar planes.');
        }
    };

    useEffect(() => {
        loadOfferings();
    }, []);

    const handleDismiss = () => {
        if (isOnboarding && onComplete) {
            onComplete();
            return;
        }
        // If coming from the post-login funnel (legal not yet accepted), go to legal next
        if (!hasAcceptedLegal) {
            router.replace('/legal');
        } else {
            router.back();
        }
    };

    const handlePurchase = async () => {
        const pkg = packages.find(p => p.identifier === selected);
        if (!pkg || purchasing) return;
        if (!user?.id) {
            setRestoreMessage('Espera a que se cargue tu sesión e inténtalo de nuevo.');
            return;
        }
        setPurchasing(pkg.identifier);
        try {
            await Purchases.logIn(user.id);
            const ok = await purchasePackage(pkg);
            if (ok) handleDismiss();
        } finally {
            setPurchasing(null);
        }
    };

    const handleRestore = async () => {
        if (purchasing) return;
        setRestoreMessage(null);
        setPurchasing('restore');
        try {
            const ok = await restorePurchases();
            if (ok) handleDismiss();
            else setRestoreMessage('No se encontraron compras anteriores.');
        } finally {
            setPurchasing(null);
        }
    };

    const handleManageSubscription = async () => {
        try {
            const ok = await restorePurchases();
            if (!ok) {
                setRestoreMessage('No hay suscripción activa. Si compraste, usa "Restaurar compras" primero.');
                return;
            }
            await Purchases.showManageSubscriptions();
        } catch {
            try {
                await Linking.openURL('https://apps.apple.com/account/subscriptions');
            } catch {
                Alert.alert(
                    'Gestionar suscripción',
                    'En el simulador no se puede abrir. En un iPhone real: Ajustes → [tu nombre] → Suscripciones.'
                );
            }
        }
    };

    // --- LOADING ---
    if (status === 'loading') {
        return (
            <View style={styles.center}>
                <ActivityIndicator color="#D4FF00" size="large" />
            </View>
        );
    }

    // --- ERROR / UNAVAILABLE ---
    if (status === 'unavailable' || status === 'error') {
        const retry = async () => {
            setStatus('loading');
            try {
                const offerings = await Purchases.getOfferings();
                let pkgs = offerings.current?.availablePackages ?? offerings.all?.['default']?.availablePackages ?? [];
                if (pkgs.length === 0 && offerings.all) {
                    const fallback = (offerings.all['default'] ?? Object.values(offerings.all)[0])?.availablePackages ?? [];
                    pkgs = fallback.length ? fallback : (Object.values(offerings.all).find((o) => o.availablePackages?.length)?.availablePackages ?? []);
                }
                if (pkgs.length > 0) {
                    const sorted = [...pkgs].sort((a, b) => {
                        const order = { monthly: 0, weekly: 1, unknown: 2 };
                        return order[classifyPackage(a)] - order[classifyPackage(b)];
                    });
                    setPackages(sorted);
                    setSelected(sorted[0]?.identifier ?? null);
                    setStatus('ready');
                } else {
                    setStatus('unavailable');
                    setErrorMessage('No hay planes disponibles. Usa un build nativo (no Expo Go).');
                }
            } catch (e: any) {
                setStatus('error');
                setErrorMessage(e?.message || 'Error al cargar planes.');
            }
        };
        return (
            <View style={styles.center}>
                <Text style={styles.errorTitle}>Suscripciones no disponibles</Text>
                <Text style={styles.errorSub}>{errorMessage}</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={retry}>
                    <Text style={styles.primaryBtnText}>Reintentar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 12, backgroundColor: 'transparent', borderWidth: 1, borderColor: '#444' }]} onPress={handleDismiss}>
                    <Text style={[styles.primaryBtnText, { color: '#FFF' }]}>Cerrar</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // --- ALREADY SUBSCRIBED ---
    if (isPremium) {
        return (
            <View style={[styles.container, { paddingTop: insets.top }]}>
                <TouchableOpacity onPress={handleDismiss} style={styles.closeBtnTop}>
                    <Text style={styles.closeIcon}>✕</Text>
                </TouchableOpacity>

                <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                    <View style={styles.hero}>
                        <Text style={styles.heroEmoji}>✨</Text>
                        <Text style={styles.heroTitle}>Ya eres Premium</Text>
                        <Text style={styles.heroSub}>
                            Disfruta de todas las funciones sin límites.
                        </Text>
                    </View>

                    <View style={styles.activeCard}>
                        <Text style={styles.activeLabel}>TU PLAN</Text>
                        <Text style={styles.activePlan}>Reply App Premium</Text>
                        <Text style={styles.activeCredits}>{user?.credits ?? 0} créditos disponibles</Text>
                    </View>

                    <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={handleManageSubscription}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.primaryBtnText}>Gestionar suscripción</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.restoreBtn}
                        onPress={async () => {
                            setRestoreMessage(null);
                            const ok = await restorePurchases();
                            if (ok) handleDismiss();
                            else setRestoreMessage('No se encontraron compras. Si compraste, espera unos segundos e inténtalo de nuevo.');
                        }}
                    >
                        <Text style={styles.restoreText}>Restaurar compras</Text>
                    </TouchableOpacity>
                    {restoreMessage && <Text style={styles.restoreMsg}>{restoreMessage}</Text>}

                    <Text style={styles.manageSub}>
                        Se abrirá la configuración de suscripciones de Apple donde puedes cambiar o cancelar tu plan.
                    </Text>

                    <TouchableOpacity style={styles.secondaryBtn} onPress={handleDismiss}>
                        <Text style={styles.secondaryBtnText}>Volver</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>
        );
    }

    // --- PURCHASE FLOW ---
    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <TouchableOpacity onPress={handleDismiss} style={styles.closeBtnTop}>
                <Text style={styles.closeIcon}>✕</Text>
            </TouchableOpacity>

            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                <View style={styles.hero}>
                    <Text style={styles.heroEmoji}>⚡</Text>
                    <Text style={styles.heroTitle}>Desbloquea todo el poder</Text>
                    <Text style={styles.heroSub}>
                        Genera vídeos con IA, controla el movimiento y crea contenido profesional sin límites.
                    </Text>
                </View>

                <View style={styles.features}>
                    {[
                        'Generaciones ilimitadas de vídeo',
                        'Motion Control avanzado',
                        'Máxima calidad y resolución',
                        'Sin marcas de agua',
                    ].map((feat, i) => (
                        <View key={i} style={styles.featureRow}>
                            <Text style={styles.featureCheck}>✓</Text>
                            <Text style={styles.featureText}>{feat}</Text>
                        </View>
                    ))}
                </View>

                {/* Require account before payment */}
                {!user ? (
                    <View style={styles.createAccountCard}>
                        <Text style={styles.createAccountTitle}>Crea una cuenta para suscribirte</Text>
                        <Text style={styles.createAccountSub}>
                            Necesitamos saber quién eres para asignarte los créditos correctamente.
                        </Text>
                        <TouchableOpacity
                            style={styles.primaryBtn}
                            onPress={() => router.push({ pathname: '/auth', params: { returnTo: '/pricing' } })}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.primaryBtnText}>Crear cuenta o iniciar sesión</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <>
                        <View style={styles.plans}>
                            {packages.map((pkg) => {
                                const type = classifyPackage(pkg);
                                const meta = PLAN_META[type] || { name: 'Plan', credits: 0, period: '' };
                                const isSelected = selected === pkg.identifier;

                                return (
                                    <TouchableOpacity
                                        key={pkg.identifier}
                                        style={[styles.planCard, isSelected && styles.planCardSelected]}
                                        onPress={() => setSelected(pkg.identifier)}
                                        activeOpacity={0.8}
                                    >
                                        {meta.badge && (
                                            <View style={styles.badge}>
                                                <Text style={styles.badgeText}>{meta.badge}</Text>
                                            </View>
                                        )}
                                        <View style={styles.planRadio}>
                                            <View style={[styles.radioOuter, isSelected && styles.radioOuterActive]}>
                                                {isSelected && <View style={styles.radioInner} />}
                                            </View>
                                        </View>
                                        <View style={styles.planInfo}>
                                            <Text style={styles.planName}>{meta.name}</Text>
                                            <Text style={styles.planCredits}>{meta.credits} créditos{meta.period}</Text>
                                        </View>
                                        <Text style={styles.planPrice}>
                                            {pkg.product.priceString}<Text style={styles.planPeriod}>{meta.period}</Text>
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {!user?.id ? (
                            <View style={styles.createAccountCard}>
                                <Text style={styles.createAccountTitle}>Crear cuenta para suscribirte</Text>
                                <Text style={styles.createAccountSub}>
                                    Necesitamos saber quién paga para asignarte los créditos correctamente.
                                </Text>
                                <TouchableOpacity
                                    style={styles.primaryBtn}
                                    onPress={() => router.push({ pathname: '/auth', params: { returnTo: '/pricing' } })}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.primaryBtnText}>Crear cuenta o iniciar sesión</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={[styles.primaryBtn, !!purchasing && styles.primaryBtnDisabled]}
                                onPress={handlePurchase}
                                disabled={!!purchasing}
                                activeOpacity={0.85}
                            >
                                {purchasing && purchasing !== 'restore' ? (
                                    <ActivityIndicator color="#000" size="small" />
                                ) : (
                                    <Text style={styles.primaryBtnText}>Suscribirse</Text>
                                )}
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity
                            style={styles.restoreBtn}
                            onPress={handleRestore}
                            disabled={!!purchasing}
                        >
                            {purchasing === 'restore' ? (
                                <ActivityIndicator color="#888" size="small" />
                            ) : (
                                <Text style={styles.restoreText}>Restaurar compras</Text>
                            )}
                        </TouchableOpacity>
                        {restoreMessage && <Text style={styles.restoreMsg}>{restoreMessage}</Text>}

                        <Text style={styles.legal}>
                            El pago se carga a tu cuenta de Apple. La suscripción se renueva automáticamente a menos que la canceles al menos 24 horas antes del fin del periodo actual. Puedes gestionar tu suscripción en Ajustes de tu dispositivo.
                        </Text>
                    </>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    center: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', padding: 32 },

    closeBtnTop: {
        position: 'absolute', top: 56, right: 20, zIndex: 10,
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.1)',
        justifyContent: 'center', alignItems: 'center',
    },
    closeIcon: { color: '#FFF', fontSize: 16 },

    scroll: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 48 },

    hero: { alignItems: 'center', marginBottom: 28 },
    heroEmoji: { fontSize: 48, marginBottom: 12 },
    heroTitle: { color: '#FFF', fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
    heroSub: { color: '#999', fontSize: 15, textAlign: 'center', lineHeight: 22, paddingHorizontal: 8 },

    // Active subscription
    activeCard: {
        backgroundColor: '#141414',
        borderRadius: 20,
        padding: 24,
        borderWidth: 2,
        borderColor: '#D4FF00',
        alignItems: 'center',
        marginBottom: 24,
    },
    activeLabel: { color: '#888', fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 6 },
    activePlan: { color: '#FFF', fontSize: 22, fontWeight: '800', marginBottom: 6 },
    activeCredits: { color: '#D4FF00', fontSize: 16, fontWeight: '700' },

    manageSub: { color: '#666', fontSize: 12, textAlign: 'center', marginTop: 8, marginBottom: 16, lineHeight: 18 },

    secondaryBtn: {
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
    },
    secondaryBtnText: { color: '#999', fontSize: 16, fontWeight: '600' },

    // Features
    features: { marginBottom: 28 },
    featureRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    featureCheck: { color: '#D4FF00', fontSize: 18, fontWeight: '700', marginRight: 12, width: 22 },
    featureText: { color: '#DDD', fontSize: 15 },

    // Plans
    plans: { gap: 12, marginBottom: 24 },
    planCard: {
        backgroundColor: '#141414',
        borderRadius: 16,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#222',
    },
    planCardSelected: { borderColor: '#D4FF00', backgroundColor: '#1A1A0A' },

    badge: {
        position: 'absolute', top: -10, right: 16,
        backgroundColor: '#D4FF00', borderRadius: 8,
        paddingHorizontal: 10, paddingVertical: 3,
    },
    badgeText: { color: '#000', fontSize: 11, fontWeight: '800' },

    planRadio: { marginRight: 14 },
    radioOuter: {
        width: 22, height: 22, borderRadius: 11,
        borderWidth: 2, borderColor: '#444',
        justifyContent: 'center', alignItems: 'center',
    },
    radioOuterActive: { borderColor: '#D4FF00' },
    radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#D4FF00' },

    planInfo: { flex: 1 },
    planName: { color: '#FFF', fontSize: 17, fontWeight: '700' },
    planCredits: { color: '#999', fontSize: 13, marginTop: 2 },

    planPrice: { color: '#FFF', fontSize: 18, fontWeight: '700' },
    planPeriod: { color: '#888', fontSize: 13, fontWeight: '400' },

    primaryBtn: {
        backgroundColor: '#D4FF00',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginBottom: 12,
    },
    primaryBtnDisabled: { opacity: 0.6 },
    primaryBtnText: { color: '#000', fontSize: 17, fontWeight: '800' },

    restoreBtn: { alignItems: 'center', paddingVertical: 10 },
    restoreText: { color: '#888', fontSize: 14 },
    restoreMsg: { color: '#888', fontSize: 13, textAlign: 'center', marginTop: 4 },

    legal: { color: '#444', fontSize: 11, textAlign: 'center', marginTop: 20, lineHeight: 16 },

    createAccountCard: {
        backgroundColor: '#1A1A0A',
        borderRadius: 20,
        padding: 24,
        borderWidth: 2,
        borderColor: '#D4FF00',
        alignItems: 'center',
        marginBottom: 24,
    },
    createAccountTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
    createAccountSub: { color: '#999', fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 20 },

    errorTitle: { color: '#FFF', fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
    errorSub: { color: '#888', fontSize: 14, textAlign: 'center', marginBottom: 28, lineHeight: 20 },
});
