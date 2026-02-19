import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { X, Check, Shield, FileText } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../lib/store';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');

const PLANS = [
    {
        id: 'starter',
        name: 'Starter',
        price: '19,00€',
        period: '/ mes',
        credits: '400 créditos',
        features: ['400 créditos mensuales', 'Soporte prioritario', 'Sin marcas de agua'],
        gradient: ['#2A2A2A', '#1A1A1A'] as const
    },
    {
        id: 'pro',
        name: 'Pro',
        price: '59,00€',
        period: '/ mes',
        credits: '1500 créditos',
        badge: 'MEJOR VALOR',
        features: ['1500 créditos mensuales', 'Acceso anticipado', 'Soporte VIP 24/7', 'Soporte prioritario', 'Sin marcas de agua'],
        gradient: ['#D4FF00', '#AACC00'] as const,
        isPro: true
    }
];

export default function PricingScreen({ isOnboarding = false, onComplete }: { isOnboarding?: boolean; onComplete?: () => void }) {
    const router = useRouter();
    const { user, updateProfile } = useStore();
    const [selectedPlan, setSelectedPlan] = useState(user?.tier === 'pro' ? 'pro' : 'pro'); // Default to Pro for upsell

    const handleSubscribe = async () => {
        if (selectedPlan === user?.tier) {
            Alert.alert("Plan Actual", "Ya tienes este plan activo.");
            return;
        }

        // Direct subscription without confirmation alert
        try {
            const creditsToAdd = selectedPlan === 'pro' ? 1500 : 400;
            const newCredits = (user?.credits || 0) + creditsToAdd;

            await updateProfile({
                tier: selectedPlan as 'starter' | 'pro',
                credits: newCredits
            });

            Alert.alert("Éxito", `Suscripción activada. Se han añadido ${creditsToAdd} créditos a tu cuenta.`);

            if (isOnboarding && onComplete) {
                onComplete();
            } else {
                router.back();
            }
        } catch (error) {
            Alert.alert("Error", "No se pudo actualizar la suscripción");
        }
    };



    const handleClose = () => {
        if (isOnboarding && onComplete) {
            onComplete();
        } else {
            router.back();
        }
    };

    return (
        <View style={styles.container}>
            <SafeAreaView style={styles.safeArea}>
                <ScrollView contentContainerStyle={styles.scrollContent}>

                    {/* Header - Modified for Onboarding */}
                    <View style={styles.header}>
                        <View style={{ flex: 1 }} />

                        {/* Always show close button, but change behavior in onboarding to skip */}
                        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                            <X size={24} color="#FFF" />
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.title}>Desbloquea todo el potencial</Text>
                    <Text style={styles.subtitle}>Elige el plan que mejor se adapte a ti.</Text>

                    {/* Plans */}
                    <View style={styles.plansContainer}>
                        {PLANS.map((plan) => {
                            const isSelected = selectedPlan === plan.id;
                            const isPro = plan.isPro;

                            return (
                                <TouchableOpacity
                                    key={plan.id}
                                    onPress={() => setSelectedPlan(plan.id)}
                                    activeOpacity={0.9}
                                    style={[
                                        styles.planCardWrapper,
                                        isSelected && { transform: [{ scale: 1.02 }] }
                                    ]}
                                >
                                    <LinearGradient
                                        colors={isSelected ? (isPro ? ['#D4FF00', '#88AA00'] : ['#444', '#222']) : ['#1E1E1E', '#121212']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={[styles.planCard, isSelected && styles.selectedBorder]}
                                    >
                                        {plan.badge && (
                                            <View style={styles.badge}>
                                                <Text style={styles.badgeText}>{plan.badge}</Text>
                                            </View>
                                        )}

                                        <View style={styles.planHeader}>
                                            <View>
                                                <Text style={[styles.planName, isSelected && isPro && { color: '#000' }]}>{plan.name}</Text>
                                                <Text style={[styles.planCredits, isSelected && isPro && { color: '#000', opacity: 0.7 }]}>{plan.credits}</Text>
                                            </View>
                                            <View style={styles.priceContainer}>
                                                <Text style={[styles.planPrice, isSelected && isPro && { color: '#000' }]}>{plan.price}</Text>
                                                <Text style={[styles.planPeriod, isSelected && isPro && { color: '#000', opacity: 0.6 }]}>{plan.period}</Text>
                                            </View>
                                        </View>

                                        {/* Simplified Features for Card */}
                                        <View style={styles.miniFeatures}>
                                            {plan.features.slice(0, 2).map((feat, i) => (
                                                <Text key={i} style={[styles.miniFeatText, isSelected && isPro && { color: '#000', opacity: 0.8 }]}>• {feat}</Text>
                                            ))}
                                        </View>
                                    </LinearGradient>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Detailed Features */}
                    <View style={styles.featuresList}>
                        <Text style={styles.featuresTitle}>Incluido en todos los planes:</Text>
                        {['Generación rápida', 'Sin anuncios', 'Actualizaciones semanales', 'Soporte prioritario'].map((f, i) => (
                            <View key={i} style={styles.featureRow}>
                                <Check size={16} color="#D4FF00" />
                                <Text style={styles.featureText}>{f}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Legal Links */}
                    <View style={styles.legalLinks}>
                        <TouchableOpacity onPress={() => router.push('/privacy')} style={styles.legalBtn}>
                            <Text style={styles.legalText}>Privacidad</Text>
                        </TouchableOpacity>
                        <Text style={styles.legalDivider}>•</Text>
                        <TouchableOpacity onPress={() => router.push('/terms')} style={styles.legalBtn}>
                            <Text style={styles.legalText}>Términos</Text>
                        </TouchableOpacity>
                    </View>

                </ScrollView>

                {/* Sticky Footer */}
                <View style={styles.footer}>
                    <TouchableOpacity style={styles.ctaButton} onPress={handleSubscribe}>
                        <LinearGradient
                            colors={['#D4FF00', '#AACC00']}
                            style={styles.gradientBtn}
                        >
                            <Text style={styles.ctaText}>
                                {isOnboarding ? 'Comenzar ahora' : (selectedPlan === user?.tier ? 'Plan Actual' : `Suscribirse a ${selectedPlan.toUpperCase()}`)}
                            </Text>
                        </LinearGradient>
                    </TouchableOpacity>
                    <Text style={styles.disclaimer}>Cancelable en cualquier momento desde los ajustes de Apple.</Text>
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
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 140,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        marginBottom: 20,
    },
    restoreBtn: {
        padding: 8,
    },
    restoreText: {
        color: '#888',
        fontSize: 14,
        fontWeight: '600',
    },
    closeButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.1)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 32,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 8,
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 16,
        color: '#888',
        marginBottom: 32,
    },
    plansContainer: {
        gap: 16,
        marginBottom: 32,
    },
    planCardWrapper: {
        borderRadius: 24,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    planCard: {
        borderRadius: 24,
        padding: 24,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    selectedBorder: {
        borderColor: 'transparent',
    },
    badge: {
        position: 'absolute',
        top: 0,
        right: 0,
        backgroundColor: '#FF2D55',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderTopRightRadius: 24,
        borderBottomLeftRadius: 16,
    },
    badgeText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '800',
    },
    planHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16,
    },
    planName: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 4,
    },
    planCredits: {
        fontSize: 14,
        color: '#D4FF00',
        fontWeight: '700',
    },
    priceContainer: {
        alignItems: 'flex-end',
    },
    planPrice: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFF',
    },
    planPeriod: {
        fontSize: 12,
        color: '#888',
    },
    miniFeatures: {
        gap: 4,
    },
    miniFeatText: {
        color: '#CCC',
        fontSize: 13,
    },
    featuresList: {
        backgroundColor: '#111',
        borderRadius: 20,
        padding: 20,
        gap: 12,
        marginBottom: 30,
    },
    featuresTitle: {
        color: '#666',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    featureRow: {
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
    },
    featureText: {
        color: '#EEE',
        fontSize: 15,
        fontWeight: '500',
    },
    legalLinks: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
        marginBottom: 20,
    },
    legalBtn: {
        padding: 8,
    },
    legalText: {
        color: '#666',
        fontSize: 12,
    },
    legalDivider: {
        color: '#444',
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 20,
        backgroundColor: 'rgba(0,0,0,0.9)',
        borderTopWidth: 1,
        borderTopColor: '#222',
        alignItems: 'center',
    },
    ctaButton: {
        width: '100%',
        height: 56,
        borderRadius: 28,
        overflow: 'hidden',
        marginBottom: 12,
    },
    gradientBtn: {
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    ctaText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    disclaimer: {
        color: '#444',
        fontSize: 11,
        textAlign: 'center',
    }
});
