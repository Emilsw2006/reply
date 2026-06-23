import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, ScrollView, Dimensions, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Image as ImageIcon, RefreshCw, X, ArrowRight, Zap, Sparkles } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../lib/store';
import { newGenerationRunId } from '../lib/generationRunId';
import { chargeCentsImage } from '../lib/monetization';
import { useAppCurrencyDisplay, formatAppUnitPrice } from '../lib/appCurrencyDisplay';

const { width } = Dimensions.get('window');

export default function ImageEditorScreen() {
    const router = useRouter();
    const { influencers } = useStore();
    const currencyDisplay = useAppCurrencyDisplay();

    // State
    const [step, setStep] = useState<1 | 2>(1);
    const [selectedInfluencerId, setSelectedInfluencerId] = useState<string | null>(null);
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [prompt, setPrompt] = useState('');
    const [loading, setLoading] = useState(false);


    const selectedInfluencer = influencers.find(i => i.id === selectedInfluencerId);
    const { createGeneration } = useStore();

    const pickImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 0.6,
        });

        if (!result.canceled) {
            setUploadedImage(result.assets[0].uri);
        }
    };

    const handleNext = () => {
        setStep(2);
    };

    const handleGenerate = async () => {
        if (!prompt) {
            Alert.alert("Prompt Required", "Please describe what you want to create.");
            return;
        }


        // Navigate to Unified Generating Screen
        console.log("Navigating to generating screen...");
        try {
            router.push({
                pathname: '/generating',
                params: {
                    type: 'edit',
                    runId: newGenerationRunId(),
                    data: JSON.stringify({
                        influencerId: selectedInfluencerId,
                        imageUri: uploadedImage || selectedInfluencer?.image || '',
                        referenceImageUri: (uploadedImage && selectedInfluencer) ? selectedInfluencer.image : null,
                        prompt: prompt,
                        cost: chargeCentsImage(currencyDisplay)
                    })
                }
            });
        } catch (e: any) {
            Alert.alert("Navigation Error", e.message);
        }
    };

    // handleSave is no longer needed as generating.tsx handles separate "Done" logic,
    // but we can keep the UI structure of just one button "Generate" in step 2.
    // So the previous handleSave is removed/merged.


    // resultImage view removed as it was dead code and handleSave was missing

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>

                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => step === 2 ? setStep(1) : router.back()} style={styles.backButton}>
                        <ArrowLeft size={24} color="black" />
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Edit Image</Text>
                        <Text style={styles.headerStep}>Step {step} of 2</Text>
                    </View>
                </View>

                {/* STEP 1: INPUTS */}
                {step === 1 && (
                    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>

                        {/* Hero Card */}
                        <View style={styles.heroCard}>
                            <Image
                                source={require('../assets/images/seedance_marketing_v2.png')}
                                style={StyleSheet.absoluteFill}
                                resizeMode="cover"
                            />
                            <View style={styles.heroCardOverlay} />
                            <View style={styles.heroCardContent}>
                                <View style={styles.heroCardBadge}>
                                    <Sparkles size={12} color="#CDFF00" />
                                    <Text style={styles.heroCardBadgeText}>GPT Image</Text>
                                </View>
                                <Text style={styles.heroCardTitle}>Crea imágenes{'\n'}con IA</Text>
                                <Text style={styles.heroCardSubtitle}>Genera imágenes de alta calidad con tu personaje.</Text>
                            </View>
                        </View>

                        {/* 1. Select Influencer */}
                        <Text style={styles.sectionTitle}>1. Select Character (Optional)</Text>
                        <View style={styles.influSection}>
                            {influencers.length > 0 ? (
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.influScroll}>
                                    {influencers.map(item => (
                                        <TouchableOpacity
                                            key={item.id}
                                            style={[styles.influCard, selectedInfluencerId === item.id && styles.influCardActive]}
                                            onPress={() => setSelectedInfluencerId(selectedInfluencerId === item.id ? null : item.id)}
                                        >
                                            <Image source={{ uri: item.image }} style={styles.influImage} />
                                            <Text style={styles.influName} numberOfLines={1}>{item.name}</Text>
                                            {selectedInfluencerId === item.id && (
                                                <View style={styles.checkBadge}>
                                                    <Check size={12} color="white" />
                                                </View>
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            ) : (
                                <Text style={styles.emptyText}>No influencers found.</Text>
                            )}
                        </View>

                        {/* 2. Upload Reference */}
                        <Text style={styles.sectionTitle}>2. Upload Reference (Optional)</Text>
                        <TouchableOpacity style={styles.uploadArea} onPress={pickImage}>
                            {uploadedImage ? (
                                <Image source={{ uri: uploadedImage }} style={styles.uploadedPreview} resizeMode="cover" />
                            ) : (
                                <View style={styles.uploadPlaceholder}>
                                    <ImageIcon size={32} color="#8E8E93" />
                                    <Text style={styles.uploadText}>Tap to add Image</Text>
                                </View>
                            )}

                            {uploadedImage && (
                                <View style={styles.replaceBadge}>
                                    <View style={styles.replaceBtn}>
                                        <RefreshCw size={14} color="white" />
                                    </View>
                                    <TouchableOpacity
                                        style={styles.removeBtn}
                                        onPress={(e) => { e.stopPropagation(); setUploadedImage(null); }}
                                    >
                                        <X size={14} color="white" />
                                    </TouchableOpacity>
                                </View>
                            )}
                        </TouchableOpacity>

                    </ScrollView>
                )}

                {/* STEP 2: PROMPT */}
                {step === 2 && (
                    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>

                        {/* Summary of Selection */}
                        <View style={styles.summaryContainer}>
                            <Text style={styles.summaryLabel}>Inputs Selected:</Text>
                            <View style={styles.summaryRow}>
                                {selectedInfluencer && (
                                    <View style={styles.summaryChip}>
                                        <Image source={{ uri: selectedInfluencer.image }} style={styles.summaryImg} />
                                        <Text style={styles.summaryText}>{selectedInfluencer.name}</Text>
                                    </View>
                                )}
                                {uploadedImage && (
                                    <View style={styles.summaryChip}>
                                        <Image source={{ uri: uploadedImage }} style={styles.summaryImg} />
                                        <Text style={styles.summaryText}>Reference Image</Text>
                                    </View>
                                )}
                            </View>
                        </View>

                        <Text style={styles.sectionTitle}>What do you want to create?</Text>
                        <TextInput
                            style={styles.promptInput}
                            placeholder="Describe the edit..."
                            placeholderTextColor="#8E8E93"
                            multiline
                            value={prompt}
                            onChangeText={setPrompt}
                        />

                    </ScrollView>
                )}

                {/* FOOTER */}
                <View style={styles.footer}>
                    {step === 1 ? (
                        <TouchableOpacity
                            style={styles.mainBtn}
                            onPress={handleNext}
                        >
                            <Text style={styles.btnText}>Next Step</Text>
                            <ArrowRight size={20} color="white" />
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity
                            style={[styles.mainBtn, (!prompt) && styles.disabled]}
                            onPress={handleGenerate}
                            disabled={!prompt || loading}
                        >
                            <Text style={styles.btnText}>
                                {loading ? 'Generating...' : `Generate (${formatAppUnitPrice('image', currencyDisplay)})`}
                            </Text>
                            <Zap size={20} color="white" />
                        </TouchableOpacity>
                    )}
                </View>

            </KeyboardAvoidingView>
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
    headerStep: {
        fontSize: 14,
        color: '#8E8E93',
    },
    content: {
        padding: 24,
        paddingBottom: 40,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
        color: '#000000',
    },
    // Influencer Styles
    influSection: {
        marginBottom: 32,
        height: 120,
    },
    influScroll: {
        overflow: 'visible',
    },
    influCard: {
        width: 100,
        marginRight: 12,
        alignItems: 'center',
    },
    influCardActive: {

    },
    influImage: {
        width: 80,
        height: 80,
        borderRadius: 40,
        marginBottom: 8,
        borderWidth: 3,
        borderColor: '#F2F2F7',
    },
    influName: {
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'center',
    },
    checkBadge: {
        position: 'absolute',
        top: 0,
        right: 10,
        backgroundColor: '#007AFF',
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'white',
    },
    // Upload Styles
    uploadArea: {
        height: 200,
        backgroundColor: '#F2F2F7',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E5E5EA',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        position: 'relative',
    },
    uploadPlaceholder: {
        alignItems: 'center',
        gap: 8,
    },
    uploadText: {
        color: '#8E8E93',
        fontWeight: '600',
    },
    uploadedPreview: {
        width: '100%',
        height: '100%',
    },
    replaceBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        flexDirection: 'row',
        gap: 8,
    },
    replaceBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    removeBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#FF3B30',
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Step 2 Styles
    summaryContainer: {
        backgroundColor: '#F2F2F7',
        borderRadius: 16,
        padding: 16,
        marginBottom: 32,
    },
    summaryLabel: {
        fontSize: 14,
        color: '#8E8E93',
        marginBottom: 12,
    },
    summaryRow: {
        flexDirection: 'row',
        gap: 12,
    },
    summaryChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        padding: 8,
        paddingRight: 16,
        borderRadius: 20,
        gap: 8,
    },
    summaryImg: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#E5E5EA',
    },
    summaryText: {
        fontWeight: '600',
        fontSize: 14,
    },
    promptInput: {
        backgroundColor: '#F2F2F7',
        borderRadius: 16,
        padding: 20,
        fontSize: 16,
        minHeight: 150,
        textAlignVertical: 'top',
    },

    // Footer
    footer: {
        padding: 24,
        borderTopWidth: 1,
        borderColor: '#F2F2F7',
    },
    mainBtn: {
        backgroundColor: '#000000',
        paddingVertical: 18,
        borderRadius: 20,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    disabled: {
        opacity: 0.5,
    },
    btnText: {
        color: 'white',
        fontSize: 18,
        fontWeight: '700',
    },
    emptyText: {
        color: '#8E8E93',
        paddingLeft: 4,
    },

    // Hero Card
    heroCard: {
        height: 180,
        backgroundColor: '#1C1C1E',
        borderRadius: 24,
        overflow: 'hidden',
        position: 'relative',
        marginBottom: 28,
    },
    heroCardOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.35)',
    },
    heroCardContent: {
        ...StyleSheet.absoluteFillObject,
        padding: 20,
        justifyContent: 'flex-end',
    },
    heroCardBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(0,0,0,0.55)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        gap: 5,
        marginBottom: 10,
    },
    heroCardBadgeText: {
        color: '#CDFF00',
        fontSize: 12,
        fontWeight: '700',
    },
    heroCardTitle: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '800',
        lineHeight: 28,
        marginBottom: 4,
    },
    heroCardSubtitle: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 13,
        fontWeight: '500',
    },
});

