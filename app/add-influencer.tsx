import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, TextInput, ScrollView, Alert, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Camera } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../lib/store';
import { chargeCentsImage } from '../lib/monetization';
import { formatAppBalanceFromUsdCents, formatAppUnitPrice, useAppCurrencyDisplay } from '../lib/appCurrencyDisplay';

const { width } = Dimensions.get('window');

export default function AddInfluencerScreen() {
    const router = useRouter();
    const { createInfluencer, checkCredits, user } = useStore();
    const currencyDisplay = useAppCurrencyDisplay();

    // Using safer names to avoid any potential collision with internal properties or global Image component
    const [influencerName, setInfluencerName] = useState('');
    const [selectedPhotoUri, setSelectedPhotoUri] = useState<string | null>(null);
    const [creationPrompt, setCreationPrompt] = useState('');
    const [isProcessLoading, setIsProcessLoading] = useState(false);

    const handlePhotoSelection = async () => {
        try {
            let result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                aspect: [3, 4],
                quality: 0.6,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                setSelectedPhotoUri(result.assets[0].uri);
            }
        } catch (err) {
            console.error("Gallery error:", err);
            Alert.alert("Error", "No se pudo abrir la galería.");
        }
    };

    const handleFormSubmission = async () => {
        if (!influencerName.trim()) {
            Alert.alert("Error", "Por favor ponle un nombre a tu influencer.");
            return;
        }
        if (!selectedPhotoUri) {
            Alert.alert("Error", "Por favor selecciona una foto para tu influencer.");
            return;
        }

        const costPerInfluencer = chargeCentsImage();
        const imageCostLabel = formatAppUnitPrice('image', currencyDisplay);
        const hasEnoughCredits = typeof checkCredits === 'function' ? checkCredits(costPerInfluencer) : (user?.credits || 0) >= costPerInfluencer;

        if (!hasEnoughCredits) {
            Alert.alert("Saldo insuficiente", `Necesitas ${imageCostLabel}. Tu saldo: ${formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}.`, [
                { text: "Cancelar", style: "cancel" },
                { text: "Añadir saldo", onPress: () => router.push('/plan-balance') }
            ]);
            return;
        }

        setIsProcessLoading(true);
        try {
            await createInfluencer(influencerName.trim(), selectedPhotoUri, creationPrompt.trim());
            router.back();
        } catch (error) {
            console.error("Error saving influencer:", error);
            Alert.alert("Error", "No se pudo guardar. Inténtalo de nuevo.");
        } finally {
            setIsProcessLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Añadir Influencer</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={[styles.scrollArea, { paddingBottom: 100 }]}>
                <View style={styles.formGroup}>
                    <Text style={styles.fieldLabel}>Nombre de tu influencer</Text>
                    <TextInput
                        style={styles.textInputField}
                        placeholder="Ej: Sofia, Leonard..."
                        placeholderTextColor="#444"
                        value={influencerName}
                        onChangeText={setInfluencerName}
                    />
                </View>

                <TouchableOpacity style={styles.photoPickerBox} onPress={handlePhotoSelection}>
                    {selectedPhotoUri ? (
                        <Image source={{ uri: selectedPhotoUri }} style={styles.imagePreviewFull} />
                    ) : (
                        <View style={styles.emptyPlaceholder}>
                            <Camera size={32} color="#666" />
                            <Text style={styles.emptyPlaceholderText}>Añadir foto</Text>
                        </View>
                    )}
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.submitActionBtn, (!influencerName || !selectedPhotoUri || isProcessLoading) && styles.submitBtnDisabled]}
                    onPress={handleFormSubmission}
                    disabled={!influencerName || !selectedPhotoUri || isProcessLoading}
                >
                    {isProcessLoading ? (
                        <ActivityIndicator color="#000" />
                    ) : (
                        <Text style={styles.submitBtnLabel}>
                            Guardar Influencer ({formatAppUnitPrice('image', currencyDisplay)})
                        </Text>
                    )}
                </TouchableOpacity>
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
    headerTitle: {
        color: '#FFF',
        fontSize: 20,
        fontWeight: '700',
    },
    closeBtn: {
        padding: 4,
    },
    scrollArea: {
        padding: 24,
        alignItems: 'center',
    },
    photoPickerBox: {
        width: width * 0.65,
        aspectRatio: 3 / 4,
        borderRadius: 20,
        backgroundColor: '#1E1E1E',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 40,
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
    },
    imagePreviewFull: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    emptyPlaceholder: {
        alignItems: 'center',
        gap: 8,
    },
    emptyPlaceholderText: {
        color: '#666',
        fontSize: 14,
        fontWeight: '600',
    },
    formGroup: {
        width: '100%',
        marginBottom: 32,
    },
    fieldLabel: {
        color: '#666',
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 10,
        letterSpacing: 0.5,
    },
    textInputField: {
        backgroundColor: '#1E1E1E',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        color: '#FFF',
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    submitActionBtn: {
        backgroundColor: '#D4FF00',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 12,
        width: '100%',
    },
    submitBtnDisabled: {
        opacity: 0.5,
    },
    submitBtnLabel: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
    },
});
