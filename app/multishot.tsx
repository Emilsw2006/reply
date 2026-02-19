import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, ScrollView, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useStore } from '../lib/store';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

export default function MultishotScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const { influencers, checkCredits, user } = useStore();

    const [mode, setMode] = useState<'influencer' | 'image'>(params.influencerId ? 'influencer' : 'influencer');
    const [selectedInfluencerId, setSelectedInfluencerId] = useState<string | null>(params.influencerId as string || null);
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const pickImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 1,
        });

        if (!result.canceled) {
            setUploadedImage(result.assets[0].uri);
        }
    };

    const handleCreate = async () => {
        // Validate based on mode
        let targetImage = null;
        if (mode === 'influencer') {
            const influencer = influencers.find(i => i.id === selectedInfluencerId);
            targetImage = influencer?.image;
        } else {
            targetImage = uploadedImage;
        }

        if (!targetImage) {
            Alert.alert("Selection Required", "Please select an influencer or upload an image.");
            return;
        }

        const cost = 4;
        if (!checkCredits(cost)) {
            Alert.alert("Créditos insuficientes", `Necesitas ${cost} créditos para Multishot. Tienes ${user?.credits || 0}.`, [
                { text: "Cancelar", style: "cancel" },
                { text: "Conseguir Créditos", onPress: () => router.push('/pricing') }
            ]);
            return;
        }

        // Navigate to Unified Generating Screen
        router.replace({
            pathname: '/generating',
            params: {
                type: 'multishot',
                data: JSON.stringify({
                    influencerId: selectedInfluencerId,
                    imageUri: targetImage
                })
            }
        });
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <Feather name="arrow-left" size={24} color="black" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Create Multishot</Text>
                </View>
                <TouchableOpacity
                    style={styles.howItWorksButton}
                    onPress={() => router.push({ pathname: '/tutorial/creation-guide', params: { tab: 'multishot' } })}
                >
                    <Feather name="book-open" size={16} color="#666" />
                    <Text style={styles.howItWorksText}>Cómo funciona</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content}>

                {/* Mode Switcher */}
                <View style={styles.tabContainer}>
                    <TouchableOpacity
                        style={[styles.tab, mode === 'influencer' && styles.activeTab]}
                        onPress={() => setMode('influencer')}
                    >
                        <Text style={[styles.tabText, mode === 'influencer' && styles.activeTabText]}>Use Influencer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, mode === 'image' && styles.activeTab]}
                        onPress={() => setMode('image')}
                    >
                        <Text style={[styles.tabText, mode === 'image' && styles.activeTabText]}>Upload Image</Text>
                    </TouchableOpacity>
                </View>

                {/* Option 1: Select Influencer */}
                {mode === 'influencer' && (
                    <View style={styles.sectionContainer}>
                        <Text style={styles.instruction}>Select a character to generate perspectives.</Text>
                        {influencers.length > 0 ? (
                            <View style={styles.influGrid}>
                                {influencers.map(item => (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[styles.influCard, selectedInfluencerId === item.id && styles.influCardActive]}
                                        onPress={() => setSelectedInfluencerId(item.id)}
                                    >
                                        <Image source={{ uri: item.image }} style={styles.influImage} />
                                        <Text style={styles.influName}>{item.name}</Text>
                                        {selectedInfluencerId === item.id && (
                                            <View style={styles.checkBadge}>
                                                <Feather name="check" size={14} color="white" />
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                ))}
                            </View>
                        ) : (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No influencers found.</Text>
                                <TouchableOpacity onPress={() => router.push('/create-first-influencer')}>
                                    <Text style={styles.linkText}>Create one</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                )}

                {/* Option 2: Upload Image */}
                {mode === 'image' && (
                    <View style={styles.sectionContainer}>
                        <Text style={styles.instruction}>Upload a photo to generate perspectives.</Text>
                        <TouchableOpacity style={styles.uploadCard} onPress={pickImage}>
                            {uploadedImage ? (
                                <Image source={{ uri: uploadedImage }} style={styles.uploadedPreview} />
                            ) : (
                                <View style={styles.center}>
                                    <View style={styles.iconCircle}>
                                        <Feather name="image" size={32} color="black" />
                                    </View>
                                    <Text style={styles.uploadText}>Select from Gallery</Text>
                                </View>
                            )}
                            {uploadedImage && (
                                <View style={styles.replaceOverlay}>
                                    <Text style={styles.replaceText}>Tap to replace</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

            </ScrollView>

            {/* Footer Action */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.createButton, (loading || !checkCredits(4)) && styles.disabled]}
                    onPress={handleCreate}
                    disabled={loading || !checkCredits(4)}
                >
                    <Text style={styles.buttonText}>
                        {loading ? 'Procesando...' : `Crear Multishot (4 créditos)`}
                    </Text>
                    {!loading && <Feather name="layers" size={20} color="white" />}
                </TouchableOpacity>
            </View>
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
        justifyContent: 'space-between',
    },
    headerLeft: {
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
    howItWorksButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F2F2F7',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
    },
    howItWorksText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#666',
    },
    content: {
        padding: 24,
    },
    tabContainer: {
        flexDirection: 'row',
        backgroundColor: '#F2F2F7',
        borderRadius: 16,
        padding: 4,
        marginBottom: 32,
    },
    tab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 12,
    },
    activeTab: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    tabText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#8E8E93',
    },
    activeTabText: {
        color: '#000000',
    },
    sectionContainer: {
        minHeight: 300,
    },
    instruction: {
        color: '#8E8E93',
        marginBottom: 24,
        fontSize: 16,
    },
    influGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
    },
    influCard: {
        width: '47%',
        aspectRatio: 0.8,
        backgroundColor: '#F2F2F7',
        borderRadius: 20,
        padding: 12,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    influCardActive: {
        borderColor: '#000000',
        backgroundColor: '#FFFFFF',
    },
    influImage: {
        width: 80,
        height: 80,
        borderRadius: 40,
        marginBottom: 12,
    },
    influName: {
        fontWeight: '600',
        fontSize: 16,
        textAlign: 'center',
    },
    checkBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: 'black',
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyContainer: {
        alignItems: 'center',
        marginTop: 40,
    },
    emptyText: {
        color: '#8E8E93',
        fontSize: 16,
        marginBottom: 8,
    },
    linkText: {
        color: '#007AFF',
        fontWeight: '700',
        fontSize: 16,
    },
    uploadCard: {
        height: 300,
        backgroundColor: '#F2F2F7',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#E5E5EA',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        position: 'relative',
    },
    center: {
        alignItems: 'center',
        gap: 16,
    },
    iconCircle: {
        width: 64,
        height: 64,
        backgroundColor: '#FFFFFF',
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    uploadText: {
        color: '#000000',
        fontWeight: '600',
        fontSize: 18,
    },
    uploadedPreview: {
        width: '100%',
        height: '100%',
    },
    replaceOverlay: {
        position: 'absolute',
        bottom: 24,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 16,
    },
    replaceText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 14,
    },
    footer: {
        padding: 24,
        borderTopWidth: 1,
        marginTop: 'auto',
        borderColor: '#F2F2F7',
    },
    createButton: {
        backgroundColor: '#000000',
        paddingVertical: 20,
        borderRadius: 24,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    disabled: {
        opacity: 0.5,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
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
    }
});
