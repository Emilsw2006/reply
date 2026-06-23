import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Linking, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, ChevronRight, Mail, Shield, Star, LogOut, Edit3, Check, Trash2, FileText, CreditCard, Wallet } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../lib/store';
import { useSubscriptions } from '../lib/useSubscriptions';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';

let StoreReview: any = null;
try {
    StoreReview = require('expo-store-review');
} catch (e) {
    console.log('StoreReview module not found');
}

const TERMS_URL = 'https://www.replyapp.es/terms';
const PRIVACY_URL = 'https://www.replyapp.es/privacy';
const CONTACT_URL = 'https://replyappweb.vercel.app/contact';

export default function SettingsScreen() {
    const router = useRouter();
    const { user, signOut, updateProfile } = useStore();
    const { isPremium } = useSubscriptions();
    const [name, setName] = useState('');
    const isWebSubscribed = (user?.subscription_source ?? '').toLowerCase() === 'web';
    const subscribed = isPremium || isWebSubscribed;
    const [isEditing, setIsEditing] = useState(false);

    useEffect(() => {
        if (user) {
            setName(user.full_name || '');
        }
    }, [user]);

    const handleUpdateName = async () => {
        if (user && name !== user.full_name) {
            try {
                await updateProfile({ full_name: name });
            } catch (e) {
                Alert.alert("Error", "No se pudo actualizar el nombre.");
            }
        }
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            "Eliminar cuenta",
            "Esta acción es irreversible. Se eliminarán todos tus datos y el saldo asociado.",
            [
                { text: "Cancelar", style: "cancel" },
                {
                    text: "Eliminar",
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const { data: { session } } = await supabase.auth.getSession();
                            if (!session) return;

                            const response = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-user`, {
                                method: 'POST',
                                headers: {
                                    'Authorization': `Bearer ${session.access_token}`
                                }
                            });

                            if (!response.ok) {
                                const err = await response.json();
                                throw new Error(err.error || 'Failed to delete account');
                            }

                            Alert.alert("Cuenta eliminada", "Tu cuenta y datos han sido eliminados correctamente.");
                            await signOut();
                            router.replace('/auth');
                        } catch (e: any) {
                            console.error("Delete Account Error:", e);
                            Alert.alert("Error", "No se pudo eliminar la cuenta. Por favor contacta soporte.");
                        }
                    }
                }
            ]
        );
    };

    const handleLogout = async () => {
        Alert.alert(
            "Cerrar sesión",
            "¿Seguro que quieres cerrar sesión?",
            [
                { text: "Cancelar", style: "cancel" },
                {
                    text: "Cerrar sesión",
                    style: 'destructive',
                    onPress: async () => {
                        await signOut();
                        router.replace('/auth');
                    }
                }
            ]
        );
    };

    const openLink = (url: string) => {
        Linking.openURL(url).catch(err => console.error("No se pudo abrir la página", err));
    };

    const handleSubscription = () => {
        if (subscribed) {
            router.push('/subscription-plans');
        } else {
            router.push('/pricing');
        }
    };

    const handleRateApp = async () => {
        if (StoreReview && await StoreReview.hasAction()) {
            StoreReview.requestReview();
        } else {
            // Fallback for devices/versions where native prompt isn't supported
            Alert.alert("Valorar app", "Esta función estará disponible cuando la app esté publicada en el App Store.");
        }
    };

    const SettingRow = ({ icon: Icon, label, onPress, color = "#FFF", isBottom = false }: any) => (
        <TouchableOpacity
            style={[styles.settingRow, isBottom && { borderBottomWidth: 0 }]}
            onPress={onPress}
        >
            <View style={styles.rowLeft}>
                <Icon size={20} color={color} />
                <Text style={[styles.rowLabel, { color }]}>{label}</Text>
            </View>
            <ChevronRight size={18} color="#444" />
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Tu cuenta</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                {/* Profile Section */}
                <View style={styles.profileSection}>
                    <View style={styles.nameContainer}>
                        {isEditing ? (
                            <View style={styles.editingWrapper}>
                                <TextInput
                                    style={styles.nameInput}
                                    value={name}
                                    onChangeText={setName}
                                    onSubmitEditing={() => { handleUpdateName(); setIsEditing(false); }}
                                    autoFocus
                                    placeholder="Tu nombre"
                                    placeholderTextColor="#666"
                                />
                                <TouchableOpacity onPress={() => { handleUpdateName(); setIsEditing(false); }} style={styles.saveIconButton}>
                                    <Check size={20} color="#D4FF00" />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity style={styles.nameDisplay} onPress={() => setIsEditing(true)}>
                                <Text style={styles.userName}>{name || "Usuario"}</Text>
                                <Edit3 size={16} color="#666" />
                            </TouchableOpacity>
                        )}
                        <Text style={styles.userEmail}>{user?.email}</Text>
                    </View>
                </View>

                {/* Suscripción → paywall si no hay plan; planes y monedero si ya estás suscrito */}
                <View style={styles.sectionTitleContainer}>
                    <Text style={styles.sectionTitle}>SUSCRIPCIÓN</Text>
                </View>
                <View style={styles.listContainer}>
                    <SettingRow
                        icon={CreditCard}
                        label="Suscripción"
                        onPress={handleSubscription}
                    />
                    <SettingRow
                        icon={Wallet}
                        label="Planes y saldo"
                        onPress={() => router.push('/plan-balance')}
                        isBottom
                    />
                </View>

                {/* Settings list */}
                <View style={[styles.sectionTitleContainer, { marginTop: 20 }]}>
                    <Text style={styles.sectionTitle}>SOPORTE Y LEGAL</Text>
                </View>
                <View style={styles.listContainer}>
                    <SettingRow icon={Mail} label="Contactar soporte" onPress={() => WebBrowser.openBrowserAsync(CONTACT_URL)} />
                    <SettingRow icon={Shield} label="Privacidad" onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
                    <SettingRow icon={FileText} label="Términos y condiciones" onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} />
                    <SettingRow icon={Star} label="Valorar app" onPress={handleRateApp} isBottom />
                </View>

                {/* Danger Zone */}
                <View style={[styles.listContainer, { marginTop: 20, borderColor: '#331111' }]}>
                    <SettingRow icon={LogOut} label="Cerrar sesión" onPress={handleLogout} color="#FF453A" />
                    <SettingRow
                        icon={Trash2}
                        label="Eliminar cuenta"
                        onPress={handleDeleteAccount}
                        color="#FF3B30"
                        isBottom
                    />
                </View>

                <View style={styles.footer}>
                    <Text style={styles.versionText}>Versión 1.0.3</Text>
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
    profileSection: {
        alignItems: 'center',
        marginVertical: 32,
    },
    nameContainer: {
        alignItems: 'center',
    },
    nameDisplay: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 4,
    },
    userName: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFF',
    },
    userEmail: {
        fontSize: 14,
        color: '#666',
        fontWeight: '500',
    },
    editingWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#1E1E1E',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 12,
    },
    nameInput: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFF',
        minWidth: 150,
    },
    saveIconButton: {
        padding: 4,
    },
    sectionTitleContainer: {
        paddingHorizontal: 12,
        marginBottom: 8,
    },
    sectionTitle: {
        color: '#666',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1,
    },
    listContainer: {
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#333',
        marginBottom: 5,
    },
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#2A2A2A',
    },
    rowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    rowLabel: {
        fontSize: 16,
        fontWeight: '600',
    },
    footer: {
        alignItems: 'center',
        gap: 12,
    },
    footerLink: {
        color: '#666',
        fontSize: 14,
        fontWeight: '500',
        textDecorationLine: 'underline',
    },
    versionText: {
        color: '#333',
        fontSize: 12,
        fontWeight: '500',
    }
});
