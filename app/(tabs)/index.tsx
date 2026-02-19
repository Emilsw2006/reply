import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, Dimensions, Keyboard, TextInput } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../lib/store';
import { Activity, BookOpen, Video as VideoIcon, Plus, ChevronUp, ChevronDown, Settings, MessageSquare, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';

export default function HomeScreen() {
    const { influencers, generations, fetchGenerations, fetchInfluencers, user, checkSession } = useStore();
    const router = useRouter();
    const params = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const { width } = Dimensions.get('window');

    // State for inputs
    const [motionVideo, setMotionVideo] = useState<{ uri: string, duration: number } | null>(null);
    const [characterImage, setCharacterImage] = useState<string | null>(null);

    const [selectedRatio, setSelectedRatio] = useState<'9:16' | '1:1' | '3:4'>('9:16');
    const [isRatioMenuOpen, setIsRatioMenuOpen] = useState(false);
    const [promptCost, setPromptCost] = useState(15); // Default base cost
    const [activeHeroIndex, setActiveHeroIndex] = useState(0);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

    // Selection Flow State
    const [isVideoSourceVisible, setIsVideoSourceVisible] = useState(false);
    const [isCharacterSourceVisible, setIsCharacterSourceVisible] = useState(false);


    useEffect(() => {
        const showSubscription = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
        const hideSubscription = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardVisible(false));

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    useEffect(() => {
        checkSession();
    }, []);

    // Handle returned video from Library
    useEffect(() => {
        if (params.selectedMotionVideo && motionVideo?.uri !== params.selectedMotionVideo) {
            setMotionVideo({ uri: params.selectedMotionVideo as string, duration: 4 });
        }
        if (params.selectedInfluencerImage && characterImage !== params.selectedInfluencerImage) {
            setCharacterImage(params.selectedInfluencerImage as string);
        }
    }, [params.selectedMotionVideo, params.selectedInfluencerImage]);

    const pickMotionVideo = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['videos'],
            allowsEditing: false,
            quality: 1,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];
            const durationMs = asset.duration || 0;
            const durationSec = Math.ceil(durationMs / 1000);

            // Calculate cost: 4 credits per second
            const calculatedCost = Math.max(15, durationSec * 4); // Minimum 15 or duration based

            setMotionVideo({ uri: asset.uri, duration: durationSec });
            setPromptCost(calculatedCost);
        }
    };

    const pickCharacterImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 1,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            setCharacterImage(result.assets[0].uri);
        }
    };

    const toggleRatioMenu = () => setIsRatioMenuOpen(!isRatioMenuOpen);
    const selectRatio = (ratio: '9:16' | '1:1' | '3:4') => {
        setSelectedRatio(ratio);
        setIsRatioMenuOpen(false);
    };

    // Selection Handlers
    const handleVideoPress = () => {
        if (!motionVideo) {
            setIsVideoSourceVisible(!isVideoSourceVisible);
        }
    };

    const handleCharacterPress = () => {
        if (!characterImage) {
            setIsCharacterSourceVisible(!isCharacterSourceVisible);
        }
    };

    const handleLibrarySelect = () => {
        setIsVideoSourceVisible(false);
        router.push('/motion-library');
    };

    const handleInfluencerSelect = () => {
        setIsCharacterSourceVisible(false);
        router.push('/influencer-selector');
    };

    const handleGenerate = () => {
        if (!motionVideo || !characterImage) {
            // Alert or simple feedback
            // For now, let's just log and maybe show a text hint if no UI for alert
            console.warn("Please select both a video and an image");
            return;
        }

        router.push({
            pathname: '/generating',
            params: {
                type: 'runpod_motion',
                data: JSON.stringify({
                    videoUri: motionVideo.uri,
                    imageUri: characterImage,
                    prompt: "a girl dancing gracefully"
                })
            }
        });
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <ScrollView contentContainerStyle={{ paddingBottom: 180 }} showsVerticalScrollIndicator={false}>
                <View style={styles.header}>
                    <View style={styles.creditsBadge}>
                        <Text style={styles.creditsAmount}>{user?.credits ?? 0}</Text>
                        <Text style={styles.creditsLabel}>CREDITS</Text>
                    </View>
                    <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                        <Settings size={18} color="#FFF" />
                    </TouchableOpacity>
                </View>

                <View style={styles.greetingPadding}>
                    <View style={styles.greetingContainer}>
                        <Text style={styles.greetingText}>
                            <Text style={styles.greetingGray}>Hola {user?.full_name?.split(' ')[0] || 'Creator'},{'\n'}</Text>
                            <Text style={styles.greetingColor}>¿Qué quieres crear hoy?</Text>
                        </Text>
                    </View>
                </View>

                <View style={styles.mainContent}>
                    <View style={[styles.heroContainer, { marginHorizontal: -20 }]}>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            pagingEnabled
                            decelerationRate="fast"
                            snapToInterval={width}
                            disableIntervalMomentum={true}
                            onScroll={(e) => {
                                const x = e.nativeEvent.contentOffset.x;
                                const index = Math.round(x / width);
                                if (index !== activeHeroIndex) setActiveHeroIndex(index);
                            }}
                            scrollEventThrottle={16}
                        >
                            <View style={{ width: width, alignItems: 'center', justifyContent: 'center' }}>
                                <View style={[styles.heroCard, { width: width - 40 }]}>
                                    <View style={styles.heroBackground}>
                                        <Activity size={48} color="rgba(255,255,255,0.1)" />
                                    </View>
                                    <View style={styles.heroContent}>
                                        {!isKeyboardVisible && (
                                            <TouchableOpacity style={styles.howItWorksBadge} onPress={() => router.push('/tutorial/motion-guide')}>
                                                <BookOpen size={12} color="#FFF" />
                                                <Text style={styles.howItWorksText}>Cómo funciona</Text>
                                            </TouchableOpacity>
                                        )}
                                        <View style={styles.heroTextContainer}>
                                            <Text style={styles.heroTitle}>MOTION CONTROL</Text>
                                            <Text style={styles.heroSubtitle} numberOfLines={1}>Movimiento con referencias de video</Text>
                                        </View>
                                    </View>
                                </View>
                            </View>

                            <View style={{ width: width, alignItems: 'center', justifyContent: 'center' }}>
                                <TouchableOpacity
                                    style={[styles.heroCard, styles.libraryCard, { width: width - 40 }]}
                                    onPress={() => router.push('/motion-library')}
                                    activeOpacity={0.9}
                                >
                                    <View style={styles.heroBackground}>
                                        <View style={{ flexDirection: 'row', gap: 4, opacity: 0.2 }}>
                                            <View style={{ width: 40, height: 60, backgroundColor: '#FFF', borderRadius: 4 }} />
                                            <View style={{ width: 40, height: 60, backgroundColor: '#FFF', borderRadius: 4 }} />
                                            <View style={{ width: 40, height: 60, backgroundColor: '#FFF', borderRadius: 4 }} />
                                        </View>
                                    </View>
                                    <View style={styles.heroContent}>
                                        <View style={[styles.howItWorksBadge, { backgroundColor: '#D4FF00' }]}>
                                            <Text style={[styles.howItWorksText, { color: '#000' }]}>NEW</Text>
                                        </View>
                                        <View style={styles.heroTextContainer}>
                                            <Text style={styles.heroTitle}>MOTION LIBRARY</Text>
                                            <Text style={styles.heroSubtitle} numberOfLines={1}>Explora videos listos para usar</Text>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>

                        <View style={styles.paginationDots}>
                            <View style={[styles.dot, activeHeroIndex === 0 ? styles.activeDot : null]} />
                            <View style={[styles.dot, activeHeroIndex === 1 ? styles.activeDot : null]} />
                        </View>
                    </View>

                    <View style={styles.inputRow}>
                        <TouchableOpacity style={[styles.inputCard, motionVideo ? styles.inputCardActive : null]} onPress={handleVideoPress}>
                            {motionVideo ? (
                                <View style={styles.cardImageFill}>
                                    <Video
                                        source={{ uri: motionVideo.uri }}
                                        style={StyleSheet.absoluteFill}
                                        resizeMode={ResizeMode.COVER}
                                        isLooping
                                        shouldPlay
                                        isMuted
                                    />
                                    <View style={styles.videoBadgeOverlay}>
                                        <View style={styles.videoBadge}>
                                            <VideoIcon size={14} color="#000" />
                                            <Text style={styles.videoDurationText}>{motionVideo.duration}s</Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.cardDeleteBtn}
                                            onPress={(e) => { e.stopPropagation(); setMotionVideo(null); }}
                                        >
                                            <Trash2 size={14} color="#FFF" />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : (
                                <>
                                    <View style={styles.inputIconCircle}>
                                        <VideoIcon size={24} color="#666" />
                                    </View>
                                    <Text style={styles.inputLabel}>Añadir video</Text>
                                </>
                            )}
                            {isVideoSourceVisible && (
                                <View style={styles.sourceMenu}>
                                    <TouchableOpacity style={styles.sourceMenuItem} onPress={(e) => { e.stopPropagation(); setIsVideoSourceVisible(false); pickMotionVideo(); }}>
                                        <View style={styles.sourceMenuIconCircle}><Plus size={16} color="#FFF" /></View>
                                        <Text style={styles.sourceMenuText}>Galería</Text>
                                    </TouchableOpacity>
                                    <View style={styles.sourceMenuDivider} />
                                    <TouchableOpacity style={styles.sourceMenuItem} onPress={(e) => { e.stopPropagation(); handleLibrarySelect(); }}>
                                        <View style={styles.sourceMenuIconCircle}><BookOpen size={16} color="#FFF" /></View>
                                        <Text style={styles.sourceMenuText}>Librería</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity style={[styles.inputCard, characterImage ? styles.inputCardActive : null]} onPress={handleCharacterPress}>
                            {characterImage ? (
                                <View style={styles.cardImageFill}>
                                    <Image source={{ uri: characterImage }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                    <TouchableOpacity
                                        style={styles.cardDeleteBtnTop}
                                        onPress={(e) => { e.stopPropagation(); setCharacterImage(null); }}
                                    >
                                        <Trash2 size={14} color="#FFF" />
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <>
                                    <View style={styles.inputIconCircle}>
                                        <Plus size={24} color="#666" />
                                    </View>
                                    <Text style={styles.inputLabel}>Añadir personaje</Text>
                                </>
                            )}
                            {isCharacterSourceVisible && (
                                <View style={styles.sourceMenu}>
                                    <TouchableOpacity style={styles.sourceMenuItem} onPress={(e) => { e.stopPropagation(); setIsCharacterSourceVisible(false); pickCharacterImage(); }}>
                                        <View style={styles.sourceMenuIconCircle}><Plus size={16} color="#FFF" /></View>
                                        <Text style={styles.sourceMenuText}>Galería</Text>
                                    </TouchableOpacity>
                                    <View style={styles.sourceMenuDivider} />
                                    <TouchableOpacity style={styles.sourceMenuItem} onPress={(e) => { e.stopPropagation(); handleInfluencerSelect(); }}>
                                        <View style={[styles.sourceMenuIconCircle, { backgroundColor: '#D4FF00' }]}><Activity size={16} color="#000" /></View>
                                        <Text style={styles.sourceMenuText}>Influencer</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>

                    <View style={styles.bottomSection}>
                        <View style={styles.controlsRow}>
                            <View style={styles.ratioWrapper}>
                                {isRatioMenuOpen && (
                                    <View style={styles.ratioMenu}>
                                        <TouchableOpacity onPress={() => selectRatio('9:16')} style={styles.ratioMenuItem}><Text style={styles.ratioMenuText}>9:16</Text></TouchableOpacity>
                                        <TouchableOpacity onPress={() => selectRatio('3:4')} style={styles.ratioMenuItem}><Text style={styles.ratioMenuText}>3:4</Text></TouchableOpacity>
                                        <TouchableOpacity onPress={() => selectRatio('1:1')} style={styles.ratioMenuItem}><Text style={styles.ratioMenuText}>1:1</Text></TouchableOpacity>
                                    </View>
                                )}
                                <TouchableOpacity style={styles.ratioButton} onPress={toggleRatioMenu}>
                                    <Text style={styles.ratioButtonText}>{selectedRatio}</Text>
                                    {isRatioMenuOpen ? <ChevronUp size={16} color="#FFFFFF" /> : <ChevronDown size={16} color="#FFFFFF" />}
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity style={styles.generateButton} onPress={handleGenerate}>
                                <View style={{ alignItems: 'center' }}>
                                    <Text style={styles.generateButtonText}>GENERAR</Text>
                                    <Text style={styles.generateButtonCost}>{motionVideo ? `${promptCost} CREDITS` : '4/s CREDITS'}</Text>
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    header: {
        paddingHorizontal: 24,
        paddingTop: 12, // Increased breathing room
        paddingBottom: 12,
        marginTop: 0,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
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
    settingsButton: {
        padding: 4,
    },
    greetingPadding: {
        paddingHorizontal: 24,
        paddingTop: 24, // Push greeting further down
        marginBottom: 10,
    },
    greetingContainer: {
        alignItems: 'flex-start',
    },
    greetingText: {
        fontSize: 22,
        fontWeight: '600',
        lineHeight: 28,
        textAlign: 'left',
    },
    greetingGray: {
        color: '#666',
    },
    greetingColor: {
        color: '#E0E0E0',
    },
    mainContent: {
        paddingHorizontal: 20,
        gap: 24, // Explicit spacing
    },
    // ...
    // Horizontal Scroll Content
    heroScrollContent: {
        paddingHorizontal: 20,
        gap: 12,
        paddingBottom: 4, // Shadow space
    },
    libraryCard: {
        borderColor: '#D4FF00', // Highlight border
    },
    heroContainer: {
        position: 'relative',
        marginTop: 10,
        marginBottom: 4,
    },
    paginationDots: {
        position: 'absolute',
        bottom: 8,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.3)',
    },
    activeDot: {
        backgroundColor: '#D4FF00',
        width: 18, // Elongated active dot
    },
    // Hero Card
    heroCard: {
        height: 165, // Restored some height for better balance
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    heroBackground: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#252525', // Fallback if no image
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroContent: {
        flex: 1,
        justifyContent: 'space-between',
        padding: 16,
    },
    howItWorksBadge: {
        alignSelf: 'flex-end',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 6,
    },
    howItWorksText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '600',
    },
    heroTextContainer: {
        gap: 4,
    },
    heroTitle: {
        color: '#D4FF00', // Neon Yellow/Green
        fontSize: 24,
        fontWeight: '900',
        textTransform: 'uppercase',
    },
    heroSubtitle: {
        color: '#CCC',
        fontSize: 14,
        fontWeight: '500',
    },
    // Dual Input Cards
    inputRow: {
        height: 230, // Restored height for better spacing
        flexDirection: 'row',
        gap: 12,
    },
    inputCard: {
        flex: 1,
        backgroundColor: '#181818',
        borderRadius: 24,
        borderWidth: 1.5,
        borderColor: '#2A2A2A',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
        gap: 12,
        overflow: 'hidden',
    },
    inputCardActive: {
        borderStyle: 'solid',
        borderWidth: 0,
        borderColor: 'transparent',
        backgroundColor: '#1E1E1E',
        padding: 0,
    },
    inputIconCircle: {
        width: 60, // Larger icon circles
        height: 60,
        borderRadius: 30,
        backgroundColor: '#222',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
    },
    inputLabel: {
        color: '#666',
        fontSize: 15,
        fontWeight: '600',
        textAlign: 'center',
    },
    cardImageFill: {
        ...StyleSheet.absoluteFillObject,
        width: '100%',
        height: '100%',
    },
    mediaPreviewContainer: {
        alignItems: 'center',
        gap: 8,
    },
    videoBadgeOverlay: {
        position: 'absolute',
        bottom: 12,
        left: 12,
        right: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardDeleteBtn: {
        backgroundColor: 'rgba(0,0,0,0.5)',
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardDeleteBtnTop: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: 'rgba(0,0,0,0.5)',
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    videoBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 255, 0, 0.9)',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 4,
    },
    videoDurationText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: 13,
    },
    fileSelectedText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '500',
    },
    // Bottom Controls
    bottomSection: {
        gap: 12,
        // Removed marginTop as spacer handles it
    },
    costText: {
        textAlign: 'right', // Kept but unused or removed
        fontSize: 12,
        fontWeight: '600',
        color: '#666',
        display: 'none', // Hide old element if style reused
    },
    controlsRow: {
        flexDirection: 'row',
        gap: 12,
        height: 56,
        zIndex: 100,
    },
    ratioWrapper: {
        width: 80,
        height: '100%',
    },
    ratioButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        borderRadius: 18, // Rounded like nav bar "una mica menys"
        backgroundColor: '#1E1E1E',
    },
    ratioButtonText: {
        fontWeight: '600',
        fontSize: 14,
        color: '#FFFFFF',
    },
    ratioMenu: {
        position: 'absolute',
        bottom: '105%',
        left: 0,
        right: 0,
        backgroundColor: '#1E1E1E',
        borderWidth: 1,
        borderColor: '#333',
        borderRadius: 4,
        padding: 4,
        shadowColor: "#000",
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 5,
    },
    ratioMenuItem: {
        paddingVertical: 10,
        alignItems: 'center',
    },
    ratioMenuText: {
        fontWeight: '500',
        fontSize: 13,
        color: '#FFF',
    },
    generateButton: {
        flex: 1,
        backgroundColor: '#D4FF00', // Neon Yellow
        borderRadius: 18, // Rounded like nav bar "una mica menys"
        justifyContent: 'center',
        alignItems: 'center',
    },
    generateButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '800',
        letterSpacing: 2,
        marginBottom: -2, // Visual tweak
    },
    generateButtonCost: {
        color: '#444', // Darker for contrast on yellow
        fontSize: 10,
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    // Compact Source Menu
    sourceMenu: {
        position: 'absolute',
        bottom: 20, // Positioned near bottom of card
        left: 12,
        right: 12,
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        padding: 8,
        zIndex: 50,
        borderWidth: 1,
        borderColor: '#333',
        shadowColor: "#000",
        shadowOpacity: 0.4,
        shadowRadius: 12,
        elevation: 8,
    },
    sourceMenuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
    },
    sourceMenuIconCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sourceMenuText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    sourceMenuDivider: {
        height: 1,
        backgroundColor: '#333',
        marginHorizontal: 8,
    },
    addInfluencerText: {
        color: '#666',
        fontSize: 14,
        fontWeight: '600',
    },
});
