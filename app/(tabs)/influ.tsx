import React, { useState } from 'react';
import { useTabSwipe } from '../../lib/useTabSwipe';
import { scale, fScale } from '../../lib/responsive';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    Keyboard,
    Alert,
    useWindowDimensions,
    TouchableWithoutFeedback,
    Animated,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Settings, Image as ImageIcon, ArrowUp, BookOpen, X, Info, Plus, Video as VideoIcon, Zap } from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../../lib/store';
import { AI_ACCURACY_DISCLAIMER_LINE, showDailyReminderIfNeeded } from '../../lib/legal';
import HowItWorksModal from '../../components/HowItWorksModal';
import { useTabBarCardBottomPadding } from '../../lib/floatingTabBarInset';
import { tabGreetingStyles, INFLU_FIRST_ACTION_SLOT_H } from '../../lib/tabGreetingStrip';
import { chargeCentsImage } from '../../lib/monetization';
import { formatAppBalanceFromUsdCents, formatAppUnitPrice, useAppCurrencyDisplay } from '../../lib/appCurrencyDisplay';
import { newGenerationRunId } from '../../lib/generationRunId';

/** Mateix valor que `HOME_SECTION_GAP` a `index.tsx` (saludo↔bloc i bloc↔dock) */
const LAYOUT_SECTION_GAP = 12;
/** Alçada fila tarjetes afegir a la home (`inputRow.height`) */
const HOME_INPUT_ROW_HEIGHT = 216;

export default function InfluScreen() {
    const router = useRouter();
    const params = useLocalSearchParams(); // Get params
    const { user, influencers, checkCredits } = useStore();
    const currencyDisplay = useAppCurrencyDisplay();
    const insets = useSafeAreaInsets();
    const { height: windowH } = useWindowDimensions();
    const sf = scale(1); // Use base scale
    const dockBottomPad = useTabBarCardBottomPadding(scale(10));

    const [chatInput, setChatInput] = useState('');
    const [selectedImages, setSelectedImages] = useState<string[]>([]);
    const [influencerName, setInfluencerName] = useState('');
    const [isKeyboardVisible, setKeyboardVisible] = useState(false);
    const [howItWorksVisible, setHowItWorksVisible] = useState(false);

    const paramsHandledRef = React.useRef<Set<string>>(new Set());
    const isSubscribed = (() => {
        const tier = (user?.tier || 'free').toLowerCase();
        const source = (user?.subscription_source || '').toLowerCase();
        return tier !== 'free' || source === 'web';
    })();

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
            if (params.mode === 'multishot' || params.mode === 'influencer') {
                if (params.selectedInfluencerId) {
                    const infId = params.selectedInfluencerId as string;
                    const foundInfluencer = influencers.find(i => i.id === infId);
                    if (foundInfluencer && foundInfluencer.image) {
                        setSelectedImages([foundInfluencer.image]);
                    }
                }
                paramsHandledRef.current.add(paramsKey);
            }
        }
    }, [params.mode, params.selectedInfluencerId, influencers]);

    // Start Generation Handler
    const handleGenerate = async () => {
        // 1. Check Credits First
        const cost = chargeCentsImage();
        // Solo pedimos saldo a usuarios con plan activo.
        // Los no suscritos pasan al flujo fake+blur de /generating.
        if (isSubscribed && !checkCredits(cost)) {
            Alert.alert(
                "Saldo insuficiente",
                `Necesitas ${formatAppUnitPrice('image', currencyDisplay)} de saldo para esta acción.`,
                [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Añadir saldo", onPress: () => router.push('/plan-balance') }
                ]
            );
            return;
        }

        // Validation
        if (!chatInput.trim()) {
            Alert.alert("Falta descripción", "Por favor describe cómo quieres editar el contenido.");
            return;
        }
        // Trigger Modal before generation
        const accepted = await showDailyReminderIfNeeded();
        if (!accepted) return;

        // Edit Image Mode
        router.push({
            pathname: '/generating',
            params: {
                type: 'edit',
                runId: newGenerationRunId(),
                data: JSON.stringify({
                    images: selectedImages, // Pass all selected images
                    prompt: chatInput.trim(),
                })
            }
        });
    };

    const pickImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: 'images',
            allowsMultipleSelection: true,
            allowsEditing: false,
            quality: 0.6,
        });

        if (!result.canceled) {
            const newUris = result.assets.map(asset => asset.uri);
            setSelectedImages(prev => [...prev, ...newUris]);
        }
    };

    const removeImage = (indexToRemove: number) => {
        setSelectedImages(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const firstName = user?.full_name?.split(' ')[0] || 'Creator';

    const renderActionButton = (
        icon: React.ReactNode,
        title: string,
        subtitle: string | null,
        bgColor: string,
        textColor: string,
        onPress: () => void
    ) => (
        <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: bgColor, borderColor: bgColor }]}
            onPress={onPress}
            activeOpacity={0.82}
        >
            <View style={styles.iconContainer}>{icon}</View>
            <View>
                <Text style={[styles.actionButtonText, { color: textColor }]}>{title}</Text>
                {subtitle && <Text style={[styles.actionButtonCostText, { color: textColor + 'AA' }]}>{subtitle}</Text>}
            </View>
        </TouchableOpacity>
    );

    const tabSwipeHandlers = useTabSwipe('/influ');

    return (
        <View style={[styles.container, { paddingTop: insets.top }]} {...tabSwipeHandlers}>
            <KeyboardAvoidingView
                style={styles.flex1}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <View style={styles.flex1}>
                        <View style={styles.header}>
                            <View style={styles.creditsBadge}>
                                <Text style={styles.creditsAmount}>
                                    {formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}
                                </Text>
                                <Text style={styles.creditsLabel}>Saldo</Text>
                            </View>
                            <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                                <Settings size={18} color="#FFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.homeBody}>
                            <View style={tabGreetingStyles.stripCompact} pointerEvents="box-none">
                                <View style={styles.greetingContainer}>
                                    <Text style={tabGreetingStyles.text}>
                                        <Text style={tabGreetingStyles.gray}>
                                            Hola {firstName},{'\n'}
                                        </Text>
                                        <Text style={tabGreetingStyles.white}>
                                            Genera o edita tu imagen
                                        </Text>
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.influMainColumn} pointerEvents="box-none">
                                <View style={styles.upperMain}>
                                    <View style={styles.influTailAsHome}>
                                        <View style={styles.actionsContainer}>
                                            {renderActionButton(
                                                <ImageIcon size={20} color="#000" />,
                                                'Crear imagen',
                                                formatAppUnitPrice('image', currencyDisplay),
                                                '#D4FF00',
                                                '#000',
                                                () => handleGenerate()
                                            )}
                                            </View>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.homeBodyTailSpacer} />
                        </View>
                    </View>
                </TouchableWithoutFeedback>

                <View
                    style={[
                        styles.bottomDock,
                        {
                            paddingBottom: isKeyboardVisible ? 0 : dockBottomPad,
                            paddingHorizontal: isKeyboardVisible ? 0 : 20,
                        },
                    ]}
                >
                    {!isKeyboardVisible && (
                        <TouchableOpacity
                            style={styles.howItWorksAboveCard}
                            onPress={() => setHowItWorksVisible(true)}
                            activeOpacity={0.75}
                        >
                            <BookOpen size={16} color="#BBB" />
                            <Text style={styles.howItWorksAboveCardText}>Cómo funciona</Text>
                        </TouchableOpacity>
                    )}

                    <View
                        style={[
                            styles.chatContainer,
                            styles.chatContainerImageMode,
                            isKeyboardVisible && styles.chatContainerKeyboardOpen,
                        ]}
                    >
                        <View style={styles.composerImageModeRows}>
                            <View style={styles.composerImageRow}>
                                <TouchableOpacity style={styles.addSquareBtnSmall} onPress={pickImage}>
                                    <ImageIcon size={18} color="#888" />
                                </TouchableOpacity>
                                <View style={styles.thumbRowNoScroll}>
                                    {selectedImages.length > 0 &&
                                        selectedImages.map((uri, index) => (
                                            <View key={index} style={styles.thumbnailContainerSmall}>
                                                <Image source={{ uri }} style={styles.miniThumbnailSmall} />
                                                <TouchableOpacity
                                                    style={styles.removeImageBtnSmall}
                                                    onPress={() => removeImage(index)}
                                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                >
                                                    <X size={10} color="#FFF" />
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                </View>
                            </View>
                            <View style={styles.composerTextRow}>
                                <TextInput
                                    style={styles.chatInputSecondRow}
                                    placeholder="Describe lo que te interesa"
                                    placeholderTextColor="#666"
                                    value={chatInput}
                                    onChangeText={setChatInput}
                                    returnKeyType="done"
                                    onSubmitEditing={handleGenerate}
                                />
                                <TouchableOpacity style={styles.sendBtnSmall} onPress={handleGenerate}>
                                    <ArrowUp size={20} color="#000" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    {!isKeyboardVisible && (
                        <Text
                            style={styles.accuracyLegal}
                            numberOfLines={1}
                            ellipsizeMode="clip"
                            adjustsFontSizeToFit
                            minimumFontScale={0.45}
                            maxFontSizeMultiplier={1}
                        >
                            {AI_ACCURACY_DISCLAIMER_LINE}
                        </Text>
                    )}
                </View>
            </KeyboardAvoidingView>

            {/* How It Works Modal */}
            <HowItWorksModal
                visible={howItWorksVisible}
                onClose={() => setHowItWorksVisible(false)}
                title="Crear Imagen"
                steps={[
                    { text: 'Sube una o varias imágenes de referencia.' },
                    { text: 'Describe el resultado que buscas con texto.' },
                    { text: 'La IA editará y transformará las imágenes con tu prompt.' },
                ]}
                price={`${formatAppUnitPrice('image', currencyDisplay)} / imagen`}
            />

        </View>
    );
}

const styles = StyleSheet.create({
    homeBody: {
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
    },
    homeBodyTailSpacer: {
        flex: 1,
        minHeight: 0,
    },
    influMainColumn: {
        flexShrink: 0,
        paddingTop: 0,
        paddingBottom: LAYOUT_SECTION_GAP + 18,
    },
    upperMain: {
        paddingTop: 0,
        paddingBottom: 0,
    },
    /** Replica l’ordre vertical de la home (hero + gap + inputRow) per alinear botons amb la tarjeta de vídeo */
    influTailAsHome: {
        width: '100%',
        paddingHorizontal: 20,
        gap: LAYOUT_SECTION_GAP,
        alignSelf: 'stretch',
    },
    presetMosaicGroup: {
        height: scale(240),
        flexDirection: 'row',
        gap: 10,
        alignItems: 'flex-start',
    },
    presetTallCard: {
        width: scale(126),
        height: scale(240),
    },
    presetTallImageFrame: {
        height: scale(204),
    },
    presetStack: {
        width: scale(112),
        height: scale(240),
        gap: 8,
    },
    presetStackCard: {
        width: '100%',
        height: scale(116),
    },
    presetStackImageFrame: {
        height: scale(88),
    },
    gptImage2Card: {
        width: scale(324),
        height: scale(230),
        borderRadius: 18,
        backgroundColor: '#050505',
        overflow: 'hidden',
        flexDirection: 'row',
    },
    gptImage2Copy: {
        width: '44%',
        paddingHorizontal: 16,
        paddingTop: 18,
        alignItems: 'center',
    },
    gptImage2Kicker: {
        color: 'rgba(255,255,255,0.36)',
        fontSize: fScale(10),
        fontWeight: '900',
        letterSpacing: 2.4,
        marginBottom: 14,
    },
    gptImage2Rule: {
        width: 50,
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.18)',
        marginBottom: 16,
    },
    gptImage2Title: {
        color: '#FFFFFF',
        fontSize: fScale(20),
        lineHeight: fScale(24),
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 8,
    },
    gptImage2Subtitle: {
        color: 'rgba(255,255,255,0.42)',
        fontSize: fScale(12),
        lineHeight: fScale(16),
        textAlign: 'center',
        fontWeight: '500',
        marginBottom: 18,
    },
    gptImage2Button: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    gptImage2ButtonText: {
        color: '#151515',
        fontSize: fScale(13),
        fontWeight: '800',
    },
    gptImage2Mosaic: {
        flex: 1,
        flexDirection: 'row',
        gap: 6,
        paddingVertical: 8,
        paddingRight: 8,
    },
    gptImage2TallImage: {
        flex: 1,
        height: '100%',
        borderRadius: 10,
        backgroundColor: '#1C1C1C',
    },
    gptImage2Stack: {
        flex: 0.9,
        gap: 6,
    },
    gptImage2SmallImage: {
        flex: 1,
        width: '100%',
        borderRadius: 10,
        backgroundColor: '#1C1C1C',
    },
    presetCardWrap: {
        width: scale(126),
        height: scale(230),
    },
    presetImageFrame: {
        width: '100%',
        height: scale(176),
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#2D2D2D',
        backgroundColor: '#1B1B1B',
        overflow: 'hidden',
    },
    presetImageFrameActive: {
        borderColor: '#D4FF00',
        borderWidth: 2,
    },
    presetImage: {
        width: '100%',
        height: '100%',
    },
    presetActiveBadge: {
        position: 'absolute',
        left: 8,
        right: 8,
        bottom: 8,
        borderRadius: 999,
        paddingVertical: 5,
        alignItems: 'center',
        backgroundColor: 'rgba(212,255,0,0.92)',
    },
    presetActiveBadgeText: {
        color: '#111111',
        fontSize: fScale(10),
        fontWeight: '900',
    },
    presetTitle: {
        color: '#FFFFFF',
        fontSize: fScale(12),
        lineHeight: fScale(15),
        fontWeight: '700',
        marginTop: 8,
        paddingHorizontal: 2,
    },
    influInputPlaceholder: {
        height: HOME_INPUT_ROW_HEIGHT,
    },
    howItWorksAboveCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
        alignSelf: 'flex-start',
    },
    howItWorksAboveCardText: {
        color: '#BBB',
        fontSize: 13,
        fontWeight: '500',
    },
    homeBottomDockFixed: {
        paddingHorizontal: scale(20),
        paddingTop: scale(14),
        backgroundColor: 'transparent',
    },
    bottomDock: {
        backgroundColor: 'transparent',
    },
    accuracyLegal: {
        color: '#777',
        fontSize: 8,
        marginTop: 6,
        textAlign: 'center',
        width: '100%',
        lineHeight: 10,
        paddingHorizontal: 4,
    },
    flex1: {
        flex: 1,
    },
    container: {
        flex: 1,
        backgroundColor: '#121212', // Matte Black
    },
    // Header
    header: {
        paddingHorizontal: scale(24),
        paddingVertical: scale(10),
        marginTop: 0,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
    },
    creditsBadge: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: scale(4),
    },
    creditsAmount: {
        color: '#FFF',
        fontSize: fScale(14),
        fontWeight: '700',
    },
    creditsLabel: {
        color: '#888',
        fontSize: fScale(10),
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    appName: {
        color: '#E0E0E0',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 2, // Spaced out uppercase
        textTransform: 'uppercase',
    },

    greetingContainer: {
        alignSelf: 'stretch',
        alignItems: 'flex-start',
        flexShrink: 0,
    },
    greetingContainerWithClose: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    templatesCloseButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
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
    actionsContainer: {
        gap: 14,
        alignItems: 'flex-start',
        width: '100%',
        paddingHorizontal: 0,
        paddingTop: 14,
        paddingBottom: 0,
    },
    sendArea: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendAreaCost: {
        color: '#D4FF00',
        fontSize: 10,
        fontWeight: '800',
        marginBottom: 2,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 100,
        gap: 9,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: 'transparent',
        minHeight: 44,
    },
    actionButtonActive: {
        backgroundColor: '#D4FF00',
        borderColor: '#D4FF00',
    },
    iconContainer: {
        // sizing if needed
    },
    actionButtonText: {
        color: '#E0E0E0',
        fontSize: fScale(15),
        fontWeight: '700',
    },
    actionButtonTextActive: {
        color: '#000',
        fontWeight: '700',
    },
    actionButtonCostText: {
        color: '#333',
        fontSize: fScale(11),
        fontWeight: '600',
        marginTop: 1,
    },
    // Chat Bar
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
        alignSelf: 'stretch',
        backgroundColor: '#1E1E1E',
        borderRadius: 22,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#333',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
        elevation: 4,
    },
    chatContainerImageMode: {
        paddingVertical: 8,
    },
    composerImageModeRows: {
        gap: 6,
    },
    composerImageRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    composerTextRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    thumbRowNoScroll: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        alignContent: 'center',
        paddingVertical: 2,
        gap: 4,
        overflow: 'hidden',
    },
    chatInputSecondRow: {
        flex: 1,
        minWidth: 0,
        height: 40,
        paddingVertical: 0,
        paddingHorizontal: 10,
        fontSize: 15,
        lineHeight: 20,
        color: '#FFF',
        textAlignVertical: 'center',
    },
    multishotOneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 40,
    },
    multishotLeftTap: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    /** Mateixa mida i ritme de línia que el placeholder «Describe lo que te interesa» (chatInputSecondRow) */
    multishotHintOneLine: {
        flex: 1,
        minWidth: 0,
        fontSize: 15,
        lineHeight: 20,
        color: '#666',
    },
    composerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 44,
    },
    addSquareBtnSmall: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
    },
    thumbScroll: {
        maxWidth: 128,
        flexGrow: 0,
    },
    thumbnailContainerSmall: {
        position: 'relative',
        width: 36,
        height: 36,
        marginRight: 6,
    },
    thumbnailMultishotNoMargin: {
        marginRight: 0,
    },
    miniThumbnailSmall: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#333',
    },
    removeImageBtnSmall: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#FF3B30',
        borderRadius: 8,
        width: 18,
        height: 18,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1E1E1E',
    },
    chatInputSingle: {
        flex: 1,
        minWidth: 72,
        height: 40,
        paddingVertical: 0,
        paddingHorizontal: 8,
        fontSize: 15,
        lineHeight: 20,
        color: '#FFF',
        textAlignVertical: 'center',
    },
    sendBtnSmall: {
        backgroundColor: '#D4FF00',
        borderRadius: 18,
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
    },
    // ... (rest)

    chatContainerKeyboardOpen: {
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#555',
        width: '100%',
        minHeight: 60,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginBottom: scale(8),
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
    },
    chatInput: {
        flex: 1,
        color: '#FFF',
        fontSize: 16,
        lineHeight: 22,
        minHeight: 72,
        maxHeight: 120,
        padding: 0,
        textAlignVertical: 'top',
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
    },

    // Hero Card
    heroCard: {
        aspectRatio: 2172 / 724,
        backgroundColor: '#000',
        borderRadius: scale(24),
        overflow: 'hidden',
        position: 'relative',
        marginHorizontal: scale(20),
        marginTop: scale(8),
        borderWidth: 1,
        borderColor: '#2C2C2E',
    },
});
