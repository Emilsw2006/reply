import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, ScrollView, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Plus, ChevronRight, CheckCircle, CloudUpload, UploadCloud } from 'lucide-react-native';
import { useStore } from '../lib/store';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

export default function CreateMotionScreen() {
    const router = useRouter();
    const { influencers, selectedInfluencerId, selectInfluencer, checkCredits, user } = useStore();
    const [step, setStep] = useState(1);
    const [refImage, setRefImage] = useState<string | null>(null);
    const [video, setVideo] = useState<string | null>(null);
    const [duration, setDuration] = useState<number>(0);
    const [cost, setCost] = useState<number>(0);
    const [loading, setLoading] = useState(false);
    const [notification, setNotification] = useState<string | null>(null);

    const showNotification = (message: string) => {
        setNotification(message);
        setTimeout(() => setNotification(null), 3000);
    };

    const activeInfluencer = influencers.find(i => i.id === selectedInfluencerId) || influencers[0];

    const pickVideo = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['videos'],
            allowsEditing: false, // This allows simple trimming/cropping by OS
            quality: 1,
        });

        if (!result.canceled) {
            const asset = result.assets[0];

            // Limit check: 30 seconds (30000 ms)
            // Some pickers/OS returns seconds, some ms. MS is standard in Expo.
            const durationMs = asset.duration || 0;
            const isTooLong = durationMs > 30000 || (durationMs > 30 && durationMs < 1000); // Catch seconds case just in case

            if (isTooLong) {
                showNotification("⚠️ El video debe durar máximo 30 segundos");
                return;
            }

            setVideo(asset.uri);
            if (asset.duration) {
                const seconds = Math.ceil(asset.duration / 1000);
                setDuration(seconds);
                setCost(calculateCost(seconds));
            } else {
                // Fallback if duration is missing (rare), assume 10s default cost
                setDuration(10);
                setCost(35);
            }
        }
    };

    const calculateCost = (seconds: number) => {
        if (seconds <= 3) return 11;
        if (seconds <= 6) return 21;
        if (seconds <= 10) return 35;
        if (seconds <= 15) return 53;
        return 105; // Up to 30s
    };

    const createGeneration = useStore((state) => state.createGeneration);

    // ... (existing code for step/image/video state)

    const handleCreate = async () => {
        if (!video || !activeInfluencer) return;

        if (!checkCredits(cost)) {
            Alert.alert("Créditos insuficientes", `Necesitas ${cost} créditos para este video. Tienes ${user?.credits || 0}.`, [
                { text: "Cancelar", style: "cancel" },
                { text: "Conseguir Créditos", onPress: () => router.push('/pricing') }
            ]);
            return;
        }

        // Navigate to Unified Generating Screen
        router.replace({
            pathname: '/generating',
            params: {
                type: 'motion',
                data: JSON.stringify({
                    influencerId: activeInfluencer.id,
                    videoUri: video,
                    cost: cost
                })
            }
        });
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => step > 1 ? setStep(step - 1) : router.back()} style={styles.backButton}>
                    <ArrowLeft size={24} color="black" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>
                    {step === 1 ? 'Select Influencer' : step === 2 ? 'Select Ref Image' : 'Upload Motion Video'}
                </Text>
            </View>

            <ScrollView contentContainerStyle={styles.content}>

                {/* Step 1: Influencer */}
                {step === 1 && (
                    <View>
                        <TouchableOpacity
                            style={styles.createNewRow}
                            onPress={() => router.push('/create-first-influencer')}
                        >
                            <View style={[styles.avatar, styles.createAvatar]}>
                                <Plus size={24} color="white" />
                            </View>
                            <Text style={styles.name}>Create New Influencer</Text>
                            <ChevronRight size={20} color="#C7C7CC" />
                        </TouchableOpacity>

                        {influencers.map(item => (
                            <TouchableOpacity
                                key={item.id}
                                style={[styles.influencerRow, selectedInfluencerId === item.id && styles.selectedRow]}
                                onPress={() => {
                                    selectInfluencer(item.id);
                                    setRefImage(item.image); // Auto-select main image as ref for now
                                    setStep(2);
                                }}
                            >
                                <Image source={{ uri: item.image }} style={styles.avatar} />
                                <Text style={styles.name}>{item.name}</Text>
                                <ChevronRight size={20} color="#C7C7CC" />
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                {/* Step 2: Ref Image (Mock selection of perspectives) */}
                {step === 2 && (
                    <View style={{ paddingBottom: 100 }}>
                        <View style={styles.refPreview}>
                            <Image source={{ uri: refImage || activeInfluencer?.image }} style={styles.bigRefImage} resizeMode="cover" />
                        </View>
                        <Text style={styles.instruction}>Usando imagen principal de {activeInfluencer?.name}</Text>

                        <TouchableOpacity style={styles.continueButton} onPress={() => setStep(3)}>
                            <Text style={styles.continueText}>Continuar</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Step 3: Video Upload */}
                {step === 3 && (
                    <View>
                        <TouchableOpacity style={styles.uploadCard} onPress={pickVideo}>
                            {video ? (
                                <View style={styles.center}>
                                    <CheckCircle size={48} color="#32D74B" />
                                    <Text style={styles.uploadText}>Video Selected</Text>
                                </View>
                            ) : (
                                <View style={styles.center}>
                                    <UploadCloud size={48} color="#000000" />
                                    <Text style={styles.uploadText}>Presiona para subir video</Text>
                                </View>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.continueButton,
                                (!video || loading || !checkCredits(cost)) && styles.disabled
                            ]}
                            onPress={handleCreate}
                            disabled={!video || loading || !checkCredits(cost)}
                        >
                            <Text style={styles.continueText}>
                                {loading ? 'Generando...' : `Crear Motion (${cost} créditos)`}
                            </Text>
                        </TouchableOpacity>
                        {(cost > (user?.credits || 0)) && (
                            <Text style={styles.warningText}>No tienes suficientes créditos</Text>
                        )}
                    </View>
                )}

            </ScrollView>

            {/* Steps Indicator */}
            <View style={styles.footer}>
                <View style={[styles.stepDot, step >= 1 && styles.activeDot]} />
                <View style={[styles.stepDot, step >= 2 && styles.activeDot]} />
                <View style={[styles.stepDot, step >= 3 && styles.activeDot]} />
            </View>

            {/* Custom Notification Toast */}
            {notification && (
                <View style={styles.notificationToast}>
                    <Text style={styles.notificationText}>{notification}</Text>
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    header: {
        padding: 24,
        flexDirection: 'row',
        alignItems: 'center',
    },
    backButton: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
    },
    content: {
        padding: 24,
    },
    influencerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: '#F2F2F7',
        borderRadius: 16,
        marginBottom: 12,
    },
    selectedRow: {
        borderWidth: 2,
        borderColor: '#000000',
        backgroundColor: '#FFFFFF',
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        marginRight: 16,
    },
    createNewRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E5E5EA',
        borderStyle: 'dashed',
    },
    createAvatar: {
        backgroundColor: '#000000',
        justifyContent: 'center',
        alignItems: 'center',
    },
    name: {
        flex: 1,
        fontSize: 18,
        fontWeight: '600',
    },
    refPreview: {
        height: 300,
        backgroundColor: '#F2F2F7',
        borderRadius: 24,
        overflow: 'hidden',
        marginBottom: 24,
    },
    bigRefImage: {
        width: '100%',
        height: '100%',
    },
    instruction: {
        textAlign: 'center',
        color: '#8E8E93',
        marginBottom: 32,
    },
    continueButton: {
        backgroundColor: '#000000',
        padding: 20,
        borderRadius: 16,
        alignItems: 'center',
    },
    disabled: {
        opacity: 0.5,
    },
    continueText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    uploadCard: {
        height: 250,
        backgroundColor: '#F2F2F7',
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#E5E5EA',
        borderStyle: 'dashed',
        marginBottom: 32,
    },
    center: {
        alignItems: 'center',
        gap: 12,
    },
    uploadText: {
        fontSize: 16,
        fontWeight: '600',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        paddingBottom: 40,
        gap: 8,
    },
    stepDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#E5E5EA',
    },
    activeDot: {
        backgroundColor: '#000000',
        width: 24,
    },
    warningText: {
        color: '#FF3B30',
        textAlign: 'center',
        marginTop: 8,
        fontWeight: '600'
    },
    creditInfoContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginBottom: 12,
    },
    creditBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.05)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 6,
    },
    creditText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
    },
    creditTextError: {
        color: '#FF3B30',
    },
    notificationToast: {
        position: 'absolute',
        top: 60, // Below header
        left: 20,
        right: 20,
        backgroundColor: '#FF3B30',
        padding: 16,
        borderRadius: 12,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
        zIndex: 100,
        alignItems: 'center',
    },
    notificationText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 16,
    }
});
