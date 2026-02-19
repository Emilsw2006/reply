import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Keyboard,
    Dimensions,
    Alert
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Settings, Image as ImageIcon, Zap, Layers, Plus, ArrowRight, ArrowUp, BookOpen, Wand2, X } from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../../lib/store';

export default function InfluScreen() {
    const router = useRouter();
    const params = useLocalSearchParams(); // Get params
    const { user, influencers, checkCredits } = useStore();
    const insets = useSafeAreaInsets();

    // Tab Bar is Floating: Bottom 30 + Height 95 = 125px (from _layout.tsx)
    // We want the chat to sit exactly on top of it with some breathing room.
    // Inside SafeAreaView, bottom: 0 is at (ScreenHeight - insets.bottom).
    // So visual/physical bottom 125 means: bottom = 125 - insets.bottom.
    // Adding 20px padding -> 145.
    const TAB_BAR_HEIGHT_OCCUPIED = 145;

    const [chatInput, setChatInput] = useState('');
    const [selectedImages, setSelectedImages] = useState<string[]>([]);
    const [mode, setMode] = useState<'image' | 'influencer' | 'multishot'>('image');
    const [influencerName, setInfluencerName] = useState('');
    const [isKeyboardVisible, setKeyboardVisible] = useState(false);

    const paramsHandledRef = React.useRef<Set<string>>(new Set());

    React.useEffect(() => {
        const showSubscription = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
            setKeyboardVisible(true);
        });
        const hideSubscription = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
            setKeyboardVisible(false);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    // Effect to handle navigation from History
    React.useEffect(() => {
        // Construct a unique key for the current params combination to track if handled
        const paramsKey = `${params.mode}-${params.selectedInfluencerId}`;

        if (!paramsHandledRef.current.has(paramsKey)) {
            const targetMode = params.mode as 'multishot' | 'influencer' | undefined;

            if (targetMode === 'multishot') {
                setMode('multishot');

                if (params.selectedInfluencerId) {
                    const infId = params.selectedInfluencerId as string;
                    const foundInfluencer = influencers.find(i => i.id === infId);
                    if (foundInfluencer && foundInfluencer.image) {
                        setSelectedImages([foundInfluencer.image]);
                    }
                }
                paramsHandledRef.current.add(paramsKey);
            } else if (targetMode === 'influencer') {
                setMode('influencer');
                paramsHandledRef.current.add(paramsKey);
            }
        }
    }, [params.mode, params.selectedInfluencerId, influencers]);

    // Start Generation Handler
    const handleGenerate = async () => {
        // 1. Check Credits First
        const cost = mode === 'multishot' ? 4 : 1;
        if (!checkCredits(cost)) {
            Alert.alert(
                "Saldo insuficiente",
                `Necesitas ${cost} créditos para esta acción.`,
                [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Recargar", onPress: () => router.push('/settings') }
                ]
            );
            return;
        }

        // Validation
        if (selectedImages.length === 0) {
            Alert.alert("Falta imagen", "Por favor selecciona al menos una imagen.");
            return;
        }

        if (mode === 'image') {
            // Edit Image Mode
            if (!chatInput.trim()) {
                Alert.alert("Falta descripción", "Por favor describe cómo quieres editar la imagen.");
                return;
            }
            router.push({
                pathname: '/generating',
                params: {
                    type: 'edit',
                    data: JSON.stringify({
                        imageUri: selectedImages[0],
                        prompt: chatInput,
                        // influencerId omitted — not linked to an influencer
                    })
                }
            });

        } else if (mode === 'multishot') {
            // Multishot Mode
            router.push({
                pathname: '/generating',
                params: {
                    type: 'multishot',
                    data: JSON.stringify({
                        imageUri: selectedImages[0],
                        prompt: "multishot generation",
                        influencerId: (params.selectedInfluencerId as string) || null,
                    })
                }
            });

        } else if (mode === 'influencer') {
            // Chat text = AI prompt for how to generate the image
            if (!chatInput.trim()) {
                Alert.alert("Falta descripción", "Describe cómo quieres que se vea tu influencer.");
                return;
            }
            router.push({
                pathname: '/generating',
                params: {
                    type: 'influencer_create',
                    data: JSON.stringify({
                        imageUri: selectedImages[0],
                        prompt: chatInput.trim(),
                    })
                }
            });
        }
    };

    const pickImage = async () => {
        const isMultiShot = mode === 'multishot';

        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: 'images',
            allowsMultipleSelection: !isMultiShot,
            allowsEditing: false,
            quality: 1,
            selectionLimit: isMultiShot ? 1 : undefined,
        });

        if (!result.canceled) {
            const newUris = result.assets.map(asset => asset.uri);
            if (isMultiShot) {
                setSelectedImages([newUris[0]]); // Replace for single shot/multishot base
            } else {
                setSelectedImages(prev => [...prev, ...newUris]);
            }
        }
    };

    const removeImage = (indexToRemove: number) => {
        setSelectedImages(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const renderActionButton = (icon: any, text: string, cost: string, onPress: () => void, isActive: boolean) => (
        <TouchableOpacity
            style={[styles.actionButton, isActive && styles.actionButtonActive]}
            onPress={onPress}
        >
            <View style={[styles.iconContainer]}>
                {icon}
            </View>
            <View>
                <Text style={[styles.actionButtonText, isActive && styles.actionButtonTextActive]}>{text}</Text>
                {isActive && <Text style={styles.actionButtonCostText}>{cost}</Text>}
            </View>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>

            {/* Top App Header */}
            <View style={styles.headerContainer}>
                <View style={styles.creditsBadge}>
                    <Text style={styles.creditsAmount}>{user?.credits ?? 0}</Text>
                    <Text style={styles.creditsLabel}>CREDITS</Text>
                </View>
                <View style={styles.headerActions}>
                    <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                        <Settings size={18} color="#FFF" />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>

                {/* Greeting */}
                <View style={styles.greetingContainer}>
                    <View>
                        <Text style={styles.greetingText}>
                            <Text style={styles.greetingGray}>{user?.full_name?.split(' ')[0] || 'Leonard'},{'\n'}</Text>
                            <Text style={styles.greetingColor}>¿Por dónde empezamos?</Text>
                        </Text>
                    </View>
                </View>

                <View style={styles.actionsContainer}>
                    {renderActionButton(
                        <ImageIcon size={mode === 'image' ? 32 : 24} color={mode === 'image' ? "#000" : "#FFD700"} />,
                        "Editar imagen",
                        "1 crédito",
                        () => {
                            setMode('image');
                            // Clear images if coming from multishot to avoid unrelated images persisting
                            if (mode === 'multishot') setSelectedImages([]);
                        },
                        mode === 'image'
                    )}

                    {renderActionButton(
                        <Zap size={mode === 'influencer' ? 32 : 24} color={mode === 'influencer' ? "#000" : "#E0E0E0"} />,
                        "Crear influencer",
                        "1 crédito",
                        () => {
                            setMode('influencer');
                            if (mode === 'multishot') setSelectedImages([]);
                        },
                        mode === 'influencer'
                    )}

                    {renderActionButton(
                        <Layers size={mode === 'multishot' ? 32 : 24} color={mode === 'multishot' ? "#000" : "#4CAF50"} />,
                        "Multi shot",
                        "4 créditos",
                        () => setMode('multishot'),
                        mode === 'multishot'
                    )}

                </View>

            </ScrollView>

            {/* Chat Input Bar */}
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
                style={[
                    styles.chatContainerWrapper,
                    { bottom: isKeyboardVisible ? 0 : TAB_BAR_HEIGHT_OCCUPIED },
                    isKeyboardVisible && { paddingHorizontal: 0 }
                ]}
            >
                {/* How It Works Button (Above Chat Card) */}
                {!isKeyboardVisible && (
                    <TouchableOpacity style={styles.howItWorksButton} onPress={() => router.push({ pathname: '/tutorial/creation-guide', params: { tab: 'influencer' } })}>
                        <BookOpen size={16} color="#BBB" />
                        <Text style={styles.howItWorksText}>Cómo funciona</Text>
                    </TouchableOpacity>
                )}

                <View style={[styles.chatContainer, isKeyboardVisible && styles.chatContainerKeyboardOpen]}>



                    {/* Mode Specific Inputs */}
                    {mode === 'influencer' && (
                        <View style={{ marginBottom: 8 }}>
                            <TextInput
                                style={styles.nameInput}
                                placeholder="Nombre del influencer"
                                placeholderTextColor="#666"
                                value={influencerName}
                                onChangeText={setInfluencerName}
                            />
                        </View>
                    )}

                    {/* Top: Image Picker Area */}
                    <View style={styles.imagePickerRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            {/* Square Add Button */}
                            <TouchableOpacity style={styles.addSquareBtn} onPress={pickImage}>
                                <ImageIcon size={24} color="#666" />
                            </TouchableOpacity>

                            {/* Selected Images List */}
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageList}>
                                {selectedImages.map((uri, index) => (
                                    <View key={index} style={styles.thumbnailContainer}>
                                        <Image source={{ uri }} style={styles.miniThumbnail} />
                                        <TouchableOpacity
                                            style={styles.removeImageBtn}
                                            onPress={() => removeImage(index)}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        >
                                            <X size={12} color="#FFF" />
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </ScrollView>
                        </View>

                        {/* Generate Button for Multi Shot (Right Aligned - Round Style) */}
                        {mode === 'multishot' && (
                            <TouchableOpacity style={styles.generateBtnRound} onPress={handleGenerate}>
                                <ArrowUp size={24} color="#000" />
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* Chat Input (Hidden in Multi Shot) */}
                    {mode !== 'multishot' && (
                        <View style={styles.inputRow}>
                            <TextInput
                                style={styles.chatInput}
                                placeholder={mode === 'influencer' ? "Describe tu influencer" : "Describe tu imagen"}
                                placeholderTextColor="#666"
                                value={chatInput}
                                onChangeText={setChatInput}
                                multiline
                            />
                            <TouchableOpacity style={[styles.chatIconBtn, styles.sendBtn]} onPress={handleGenerate}>
                                <ArrowUp size={24} color="#000" />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </KeyboardAvoidingView>

        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212', // Matte Black
    },
    // Header
    headerContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 12, // More breathing room
        paddingBottom: 12,
    },
    creditsBadge: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 4,
    },
    creditsAmount: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
    },
    creditsLabel: {
        color: '#666',
        fontSize: 10,
        fontWeight: '600',
    },
    appName: {
        color: '#E0E0E0',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 2, // Spaced out uppercase
        textTransform: 'uppercase',
    },

    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 24, // Push content down
        alignItems: 'flex-start', // Left align
        paddingBottom: 220, // Ensure content clears the tall chat bar + nav bar
    },
    greetingContainer: {
        marginBottom: 32,
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%', // Ensure it takes full width for spacing
        alignItems: 'flex-start',
    },
    settingsButton: {
        padding: 4, // Hit slop
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    headerActionButton: {
        padding: 4,
    },
    headerActionText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    greetingText: {
        fontSize: 22, // Smaller
        fontWeight: '600',
        lineHeight: 28,
        textAlign: 'left', // Left align
    },
    greetingGray: {
        color: '#666',
    },
    greetingColor: {
        color: '#E0E0E0',
    },
    actionsContainer: {
        gap: 12,
        alignItems: 'flex-start', // Left align
        width: '100%',
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1E1E1E',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 24, // Pill shape
        gap: 10,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: 'transparent',
    },
    actionButtonActive: {
        backgroundColor: '#D4FF00', // Active Highlight
        borderColor: '#D4FF00',
        paddingVertical: 12, // Slightly larger but thin
        paddingHorizontal: 24,
    },
    iconContainer: {
        // sizing if needed
    },
    actionButtonText: {
        color: '#E0E0E0',
        fontSize: 15,
        fontWeight: '500',
    },
    actionButtonTextActive: {
        color: '#000', // Dark text on bright background
        fontWeight: '700',
        // Removed fontSize increase as requested
    },
    actionButtonCostText: {
        color: '#333',
        fontSize: 12,
        fontWeight: '500',
        marginTop: 2,
    },
    howItWorksButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12, // Reduced slightly to align with card edge visually
        gap: 8,
        marginTop: 0,
        marginBottom: 8, // Space between button and card
        alignSelf: 'flex-start', // Don't stretch
        backgroundColor: 'transparent',
    },
    howItWorksText: {
        color: '#BBB',
        fontSize: 14,
        fontWeight: '500',
    },
    // Chat Bar
    chatContainerWrapper: {
        paddingHorizontal: 16,
        paddingBottom: 0,
        paddingTop: 0,
        backgroundColor: 'transparent',
        position: 'absolute',
        // bottom: set dynamically via inline style
        left: 0,
        right: 0,
    },
    nameInput: {
        width: '100%',
        backgroundColor: '#2A2A2A',
        borderRadius: 12,
        padding: 12,
        color: '#FFF',
        fontSize: 16,
        marginBottom: 8, // Spacing from image picker
    },
    chatContainer: {
        flexDirection: 'column', // Vertical layout now
        alignItems: 'flex-start',
        backgroundColor: '#1E1E1E',
        borderRadius: 32, // Large rounded corners
        padding: 14, // Reduced padding (was 20)
        gap: 8, // Reduced gap (was 16)
        borderWidth: 1,
        borderColor: '#333',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 5,
    },
    // ... (rest)

    chatContainerKeyboardOpen: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderWidth: 0, // Optional: seamless look
        borderRadius: 0, // Actually specific look requested: "enganxi la tarjeta".
        // Screenshot shows rounded TOP corners, flat BOTTOM.
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
    },
    imagePickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        height: 50, // Reduced height (was 60)
        marginTop: 4, // Add a bit of space from top edge if not using cost badge flow
    },
    addSquareBtn: {
        width: 48, // Smaller square (was 60)
        height: 48,
        borderRadius: 14,
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
    },
    imageList: {
        gap: 8,
        paddingRight: 20,
    },
    miniThumbnail: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: '#333',
    },
    thumbnailContainer: {
        position: 'relative',
        width: 48,
        height: 48,
        marginRight: 8,
    },
    removeImageBtn: {
        position: 'absolute',
        top: -6,
        right: -6,
        backgroundColor: '#FF3B30',
        borderRadius: 10,
        width: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#1E1E1E', // Match chat background for "cutout" effect
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 12,
        width: '100%',
        flex: 1,
    },
    chatInput: {
        flex: 1,
        color: '#FFF',
        fontSize: 16, // Slightly smaller font (was 20)
        lineHeight: 22,
        minHeight: 36, // Smaller min height
        padding: 0,
        textAlignVertical: 'top', // Determine top alignment for multiline
    },
    chatIconBtn: {
        padding: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendBtn: {
        backgroundColor: '#D4FF00', // Yellow-green instead of White
        borderRadius: 24, // Round
        width: 40, // Smaller button (was 48)
        height: 40,
        padding: 0,
        marginBottom: 2, // Align with text bottom
        justifyContent: 'center',
        alignItems: 'center',
    },
    generateBtnRound: {
        backgroundColor: '#D4FF00', // Yellow-green instead of White
        borderRadius: 24, // Match sendBtn radius
        width: 40, // Match sendBtn size
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        // Removed glow/shadow
    },
    magicBtn: {
        backgroundColor: '#00FFFF', // Cyan for Magic
        borderRadius: 12,
        width: 50,
        height: 50, // Match input height
        justifyContent: 'center',
        alignItems: 'center',
    },
    costBadgeContainer: {
        alignSelf: 'center',
        marginBottom: 4,
        paddingHorizontal: 12,
        paddingVertical: 4,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 12,
    },
    costBadgeText: {
        color: '#888',
        fontSize: 11,
        fontWeight: '600',
    },
    costError: {
        color: '#FF453A',
    }
});
