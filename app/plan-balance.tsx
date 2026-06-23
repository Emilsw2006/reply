import React, { useCallback, useMemo, useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Dimensions,
    Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useStore } from '../lib/store';
import {
    estimateGenerationSpendCents,
    formatApproxEurFromUsdCents,
    formatApproxGbpFromUsdCents,
    formatApproxMxnFromUsdCents,
    formatUsdFromCents,
} from '../lib/monetization';
import {
    buildAppPricingTableRows,
    formatAppBalanceFromUsdCents,
    useAppCurrencyDisplay,
} from '../lib/appCurrencyDisplay';
import { useSubscriptions } from '../lib/useSubscriptions';
import { supabase } from '../lib/supabase';
import type { Generation } from '../lib/store';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_H = 112;

/** Web para recargar saldo (suscriptores: Apple no permite consumibles IAP como en la web). */
const RECHARGE_WEB_URL = 'https://www.replyapp.es';

export default function PlanBalanceScreen() {
    const router = useRouter();
    const currencyDisplay = useAppCurrencyDisplay();
    const user = useStore((s) => s.user);
    const fetchUser = useStore((s) => s.fetchUser);
    const fetchGenerations = useStore((s) => s.fetchGenerations);

    const { isPremium } = useSubscriptions();
    const isWebSubscribed = (user?.subscription_source ?? '').toLowerCase() === 'web';
    const isSubscribed = isPremium || isWebSubscribed;

    // Historial real de moviments de crèdit (despeses i ingressos)
    type Tx = { id: string; amount: number; kind: string; created_at: string };
    const [transactions, setTransactions] = useState<Tx[]>([]);

    const fetchTransactions = useCallback(async () => {
        if (!user?.id) return;
        const { data, error } = await supabase
            .from('credit_transactions')
            .select('id, amount, kind, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(50);
        if (!error && data) setTransactions(data as Tx[]);
    }, [user?.id]);

    const spendHistory = useMemo(() => {
        return transactions.map((t) => {
            const isDeposit = t.amount > 0;
            const cents = Math.abs(t.amount);
            const d = new Date(t.created_at);
            const dateStr = d.toLocaleDateString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
            return {
                id: t.id,
                label: isDeposit ? 'Ingreso de saldo' : 'Gasto en generación',
                cents,
                dateStr,
                isDeposit,
            };
        });
    }, [transactions]);

    useFocusEffect(
        useCallback(() => {
            fetchUser();
            fetchGenerations();
            fetchTransactions();
        }, [fetchUser, fetchGenerations, fetchTransactions])
    );

    const goPaywall = useCallback(() => router.push('/pricing'), [router]);

    const openRechargeWeb = useCallback(() => {
        Linking.openURL(RECHARGE_WEB_URL).catch(() => {});
    }, []);
    const credits = user?.credits ?? 0;
    const pricingTableRows = useMemo(
        () => buildAppPricingTableRows(currencyDisplay),
        [currencyDisplay]
    );

    return (
        <LinearGradient colors={['#050508', '#0c0c10', '#08080b']} style={styles.gradient}>
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.topBar}>
                    <TouchableOpacity
                        onPress={() => router.back()}
                        style={styles.back}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        accessibilityRole="button"
                        accessibilityLabel="Volver"
                    >
                        <X size={26} color="#FFF" />
                    </TouchableOpacity>
                    <View style={styles.topBarSpacer} />
                </View>

                <ScrollView
                    contentContainerStyle={styles.scroll}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Saldo */}
                    <View style={styles.balanceCard}>
                        <Text style={styles.balanceEyebrow}>Saldo</Text>
                        <Text style={styles.balanceUsd}>
                            {formatAppBalanceFromUsdCents(credits, currencyDisplay)}
                        </Text>
                        <View style={styles.fxRow}>
                            {currencyDisplay === 'eur' ? (
                                <Text style={styles.fxChip}>≈ {formatUsdFromCents(credits)} USD</Text>
                            ) : (
                                <>
                                    <Text style={styles.fxChip}>≈ {formatApproxEurFromUsdCents(credits)}</Text>
                                    <Text style={styles.fxDot}>·</Text>
                                    <Text style={styles.fxChip}>{formatApproxGbpFromUsdCents(credits)}</Text>
                                    <Text style={styles.fxDot}>·</Text>
                                    <Text style={styles.fxChip}>{formatApproxMxnFromUsdCents(credits)}</Text>
                                </>
                            )}
                        </View>
                    </View>

                    {/* Taula preus */}
                    <Text style={styles.blockTitle}>Costes por uso</Text>
                    <View style={styles.priceTable}>
                        {pricingTableRows.map((row, idx) => (
                            <View
                                key={row.label}
                                style={[styles.priceRow, idx === pricingTableRows.length - 1 && styles.priceRowLast]}
                            >
                                <Text style={styles.priceLabel} numberOfLines={2}>
                                    {row.label}
                                </Text>
                                <View style={styles.pricePill}>
                                    <Text style={styles.pricePillText}>{row.detail}</Text>
                                </View>
                            </View>
                        ))}
                    </View>
                    <Text style={styles.providerNote}>
                        Servicios de IA proporcionados a través de WaveSpeed (wavespeed.ai) y sus proveedores/modelos:
                        GPT Image 2, Kling Motion Control Standard 2.6, Kling 3.0 Standard Image to Video,
                        Seedance 2.0 para Marketing Studio y Gemini 2.5 Flash para el chat de IA.
                    </Text>


                    {/* Historial de moviments (despeses i ingressos) */}
                    {spendHistory.length > 0 && (
                        <>
                            <Text style={styles.blockTitle}>Historial de movimientos</Text>
                            <Text style={styles.historyNote}>Este es solo tu historial de gasto de la app.</Text>
                            <View style={styles.historyCard}>
                                {spendHistory.map((h, i) => (
                                    <View
                                        key={h.id}
                                        style={[styles.historyRow, i < spendHistory.length - 1 && styles.historyRowBorder]}
                                    >
                                        <View style={styles.historyLeft}>
                                            <Text style={styles.historyLabel}>{h.label}</Text>
                                            <Text style={styles.historyDate}>{h.dateStr}</Text>
                                        </View>
                                        <Text style={[styles.historyCost, h.isDeposit ? styles.historyCostDeposit : styles.historyCostSpend]}>
                                            {h.isDeposit ? '+' : '-'}{formatAppBalanceFromUsdCents(h.cents, currencyDisplay)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        </>
                    )}

                    {/* Recàrrega */}
                    <View style={styles.rechargeHeader}>
                        <Text style={styles.blockTitle}>Añadir saldo</Text>
                        {!isSubscribed && (
                            <View style={styles.lockBadge}>
                                <Text style={styles.lockBadgeText}>Premium</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.rechargeWrap}>
                        {!isSubscribed ? (
                            <TouchableOpacity activeOpacity={0.88} onPress={goPaywall}>
                                <LinearGradient
                                    colors={['rgba(212,255,0,0.12)', 'rgba(255,255,255,0.04)']}
                                    style={styles.lockedCard}
                                >
                                    <Text style={styles.lockedTitle}>Suscríbete para recargar</Text>
                                    <Text style={styles.lockedSub}>Toca · ver planes</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.webRechargeBlock}>
                                <TouchableOpacity
                                    style={styles.webRechargeBtn}
                                    onPress={openRechargeWeb}
                                    activeOpacity={0.88}
                                    accessibilityRole="link"
                                    accessibilityLabel="Entra a la web para recargar"
                                >
                                    <Text style={styles.webRechargeBtnText}>ENTRA A LA WEB PARA RECARGAR</Text>
                                </TouchableOpacity>
                                <Text style={styles.webRechargeUrl} selectable>
                                    {RECHARGE_WEB_URL}
                                </Text>
                            </View>
                        )}
                    </View>
                </ScrollView>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    gradient: {
        flex: 1,
    },
    safe: {
        flex: 1,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 8,
    },
    back: {
        padding: 8,
    },
    topBarSpacer: {
        flex: 1,
    },
    scroll: {
        paddingHorizontal: 20,
        paddingBottom: 48,
    },
    balanceCard: {
        borderRadius: 22,
        padding: 22,
        marginBottom: 22,
        backgroundColor: 'rgba(212,255,0,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.22)',
    },
    balanceEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: 'rgba(255,255,255,0.5)',
        textTransform: 'uppercase',
    },
    balanceUsd: {
        marginTop: 8,
        fontSize: 36,
        fontWeight: '900',
        color: '#D4FF00',
        letterSpacing: -1,
    },
    fxRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        marginTop: 12,
        gap: 6,
    },
    fxChip: {
        fontSize: 12,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.55)',
    },
    fxDot: {
        color: 'rgba(255,255,255,0.25)',
        fontSize: 12,
    },
    blockTitle: {
        fontSize: 13,
        fontWeight: '800',
        letterSpacing: 0.8,
        color: 'rgba(255,255,255,0.9)',
        textTransform: 'uppercase',
        marginBottom: 12,
    },
    priceTable: {
        borderRadius: 16,
        overflow: 'hidden',
        marginBottom: 8,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: 'rgba(255,255,255,0.06)',
    },
    priceRowLast: {
        borderBottomWidth: 0,
    },
    priceLabel: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.88)',
    },
    pricePill: {
        backgroundColor: 'rgba(212,255,0,0.12)',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        maxWidth: SCREEN_W * 0.42,
    },
    pricePillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#D4FF00',
        textAlign: 'right',
    },
    providerNote: {
        marginBottom: 22,
        paddingHorizontal: 2,
        color: 'rgba(255,255,255,0.42)',
        fontSize: 10,
        fontStyle: 'italic',
        lineHeight: 14,
    },
    chartCard: {
        borderRadius: 18,
        padding: 16,
        marginBottom: 24,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
    },
    historyCard: {
        borderRadius: 18,
        paddingHorizontal: 16,
        marginBottom: 24,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
    },
    historyNote: {
        color: 'rgba(255,255,255,0.42)',
        fontSize: 11,
        fontStyle: 'italic',
        marginBottom: 8,
        paddingHorizontal: 2,
    },
    historyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
    },
    historyRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.06)',
    },
    historyLeft: {
        flex: 1,
        marginRight: 12,
    },
    historyLabel: {
        color: '#FFF',
        fontSize: 15,
        fontWeight: '700',
    },
    historyPrompt: {
        color: 'rgba(255,255,255,0.5)',
        fontSize: 12,
        marginTop: 2,
    },
    historyDate: {
        color: 'rgba(255,255,255,0.35)',
        fontSize: 11,
        marginTop: 2,
    },
    historyCost: {
        fontSize: 15,
        fontWeight: '800',
    },
    historyCostSpend: {
        color: '#FF6B6B',
    },
    historyCostDeposit: {
        color: '#D4FF00',
    },
    chartHeader: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    chartTotal: {
        fontSize: 20,
        fontWeight: '800',
        color: '#FFF',
    },
    chartHint: {
        fontSize: 11,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.35)',
    },
    chartArea: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 4,
    },
    chartCol: {
        flex: 1,
        alignItems: 'center',
    },
    chartBarTrack: {
        width: '100%',
        maxWidth: 28,
        height: CHART_H - 22,
        justifyContent: 'flex-end',
        alignItems: 'center',
        borderRadius: 6,
        backgroundColor: 'rgba(255,255,255,0.04)',
        overflow: 'hidden',
    },
    chartBarFill: {
        width: '100%',
        minHeight: 4,
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
    },
    chartLab: {
        marginTop: 6,
        fontSize: 9,
        fontWeight: '700',
        color: 'rgba(255,255,255,0.4)',
        textTransform: 'capitalize',
    },
    rechargeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    lockBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    lockBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: 'rgba(255,255,255,0.5)',
        letterSpacing: 0.5,
    },
    rechargeWrap: {
        marginBottom: 8,
    },
    lockedCard: {
        borderRadius: 18,
        padding: 22,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.2)',
    },
    lockedTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#FFF',
    },
    lockedSub: {
        marginTop: 6,
        fontSize: 13,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.45)',
    },
    webRechargeBlock: {
        overflow: 'hidden',
    },
    webRechargeBtn: {
        borderRadius: 16,
        paddingVertical: 16,
        paddingHorizontal: 12,
        alignItems: 'center',
        backgroundColor: '#D4FF00',
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.35)',
    },
    webRechargeBtnText: {
        fontSize: 13,
        fontWeight: '900',
        color: '#0A0A0A',
        letterSpacing: 0.3,
        textAlign: 'center',
    },
    webRechargeUrl: {
        marginTop: 12,
        fontSize: 11,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.35)',
        textAlign: 'center',
        lineHeight: 16,
    },
});
