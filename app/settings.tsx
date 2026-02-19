import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Linking, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, ChevronRight, Mail, Shield, Star, LogOut, Edit3, Check, Trash2, FileText } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../lib/store';
export default function SettingsScreen() {
    const router = useRouter();
    const { user, signOut, updateProfile } = useStore();
    const [name, setName] = useState('');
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
            "Esta acción es irreversible. Se eliminarán todos tus datos y créditos.",
            [
                { text: "Cancelar", style: "cancel" },
                {
                    text: "Eliminar",
                    style: 'destructive',
                    onPress: async () => {
                        // TODO: Call API to delete user
                        Alert.alert("Cuenta eliminada", "Tu cuenta ha sido programada para eliminación.");
                        await signOut();
                        router.replace('/auth');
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

                {/* Plan Card */}
                <TouchableOpacity style={styles.planCard} onPress={() => router.push('/pricing')}>
                    <View>
                        <Text style={styles.planLabel}>PLAN ACTUAL</Text>
                        <Text style={styles.planName}>
                            {user?.tier === 'pro' ? 'Motion Pro' : user?.tier === 'starter' ? 'Motion Starter' : 'Plan Gratuito'}
                        </Text>
                        <Text style={styles.creditsText}>{user?.credits || 0} créditos disponibles</Text>
                    </View>
                    <View style={styles.planBadge}>
                        <Text style={styles.planBadgeText}>Gestionar</Text>
                    </View>
                </TouchableOpacity>

                {/* Settings list */}
                <View style={styles.sectionTitleContainer}>
                    <Text style={styles.sectionTitle}>SOPORTE Y LEGAL</Text>
                </View>
                <View style={styles.listContainer}>
                    <SettingRow icon={Mail} label="Contactar soporte" onPress={() => openLink('mailto:support@motioncontrol.app')} />
                    <SettingRow icon={Shield} label="Privacidad" onPress={() => router.push('/privacy')} />
                    <SettingRow icon={FileText} label="Términos y condiciones" onPress={() => router.push('/terms')} />
                    <SettingRow icon={Star} label="Valorar app" onPress={() => { }} isBottom />
                </View>

                {/* Danger Zone */}
                <View style={[styles.listContainer, { marginTop: 20, borderColor: '#331111' }]}>
                    <SettingRow icon={LogOut} label="Cerrar sesión" onPress={handleLogout} color="#FF453A" />
                    <SettingRow icon={Trash2} label="Eliminar cuenta" onPress={handleDeleteAccount} color="#FF3B30" isBottom />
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
    planCard: {
        backgroundColor: '#1E1E1E',
        borderRadius: 20,
        padding: 24,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 32,
        borderWidth: 1,
        borderColor: '#333',
    },
    planLabel: {
        color: '#666',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1,
        marginBottom: 4,
    },
    planName: {
        color: '#FFF',
        fontSize: 22,
        fontWeight: '800',
    },
    creditsText: {
        color: '#D4FF00',
        fontSize: 14,
        fontWeight: '700',
        marginTop: 4,
    },
    planBadge: {
        backgroundColor: '#D4FF00',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 12,
    },
    planBadgeText: {
        color: '#000',
        fontSize: 14,
        fontWeight: '700',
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
