import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    Keyboard,
    TextInput,
    Switch,
    FlatList,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    NativeSyntheticEvent,
    NativeScrollEvent,
    useWindowDimensions,
    TouchableWithoutFeedback,
    Pressable,
    Animated,
    Modal,
    PanResponder,
    LayoutChangeEvent,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../lib/store';
import { BookOpen, Video as VideoIcon, Plus, ChevronUp, ChevronDown, ChevronRight, Settings, MessageSquare, Trash2, Info, X, Volume2, ArrowUp, Image as ImageIcon, PenTool, Mic, AudioLines, Maximize2, Sparkles, RectangleHorizontal, Gem, Clock } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTabSwipe } from '../../lib/useTabSwipe';
import { AI_ACCURACY_DISCLAIMER_LINE, showDailyReminderIfNeeded } from '../../lib/legal';
import { newGenerationRunId } from '../../lib/generationRunId';
import HowItWorksModal from '../../components/HowItWorksModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarCardBottomPadding } from '../../lib/floatingTabBarInset';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
    USD_PRICE,
    chargeCentsKling,
    chargeCentsMotion,
    chargeCentsMarketing,
} from '../../lib/monetization';
import {
    formatAppBalanceFromUsdCents,
    formatAppUsdUnitAmount,
    formatAppUnitPrice,
    useAppCurrencyDisplay,
} from '../../lib/appCurrencyDisplay';
import { tabGreetingStyles, GREETING_TO_PRIMARY_TOP_OFFSET } from '../../lib/tabGreetingStrip';
import ManuKlingEasterEgg, {
    MANU_KLING_EASTER_PHRASE,
    shouldTriggerManuKlingEaster,
} from '../../components/ManuKlingEasterEgg';

import { scale, fScale, vScale, SCREEN_H, IS_SMALL_SCREEN } from '../../lib/responsive';

const KLING_HERO_VIDEO = require('../../assets/videos/Reply/kling_3_1.mp4');
const MOTION_HERO_VIDEO = require('../../assets/videos/Reply/motion_1_1.mp4');
const SEEDANCE_HERO_VIDEO = require('../../assets/videos/leonard.MOV');

/** Gap fix entre seccions (vídeo↔tarjetes, tarjetes↔GENERAR). Mateix `LAYOUT_SECTION_GAP` a influ.tsx */
const HOME_SECTION_GAP = 12;
const SCALE_THRESHOLD_H = 800;
/** Separación fija entre la fila de inputs y el dock GENERAR (evita que los recuadros “pisen” los controles). */
const INPUT_ROW_MARGIN_BOTTOM = 24;

const KLING_DURATION_MIN = 3;
const KLING_DURATION_MAX = 30;
const MOTION_VIDEO_MIN_SECONDS = 3;
const MOTION_VIDEO_MAX_SECONDS = 30;
const DURATION_ITEM_HEIGHT = 40;
const DURATION_OPTIONS = Array.from(
    { length: KLING_DURATION_MAX - KLING_DURATION_MIN + 1 },
    (_, i) => i + KLING_DURATION_MIN
);

const DurationSlider = ({ value, onValueChange, disabled, onClose }: { value: number, onValueChange: (v: number) => void, disabled?: boolean, onClose: () => void }) => {
    const min = 3;
    const max = 15;
    const [width, setWidth] = useState(0);
    const stateRef = useRef({ value, width, disabled, onValueChange });

    // Update ref when props/state change
    useEffect(() => {
        stateRef.current = { value, width, disabled, onValueChange };
    }, [value, width, disabled, onValueChange]);

    const dragStartValue = useRef(value);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onStartShouldSetPanResponderCapture: () => true,
            onMoveShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponderCapture: () => true,
            onPanResponderGrant: () => {
                if (stateRef.current.disabled) return;
                dragStartValue.current = stateRef.current.value;
            },
            onPanResponderMove: (evt, gs) => {
                const { disabled, width, onValueChange } = stateRef.current;
                if (disabled || width === 0) return;
                const delta = (gs.dx / width) * (max - min);
                let newVal = Math.round(dragStartValue.current + delta);
                newVal = Math.max(min, Math.min(newVal, max));
                onValueChange(newVal);
            },
        })
    ).current;

    // Remove startVal.current useEffect
    const percentage = (value - min) / (max - min);

    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View 
                style={{ 
                    width: scale(150), // Made it even smaller to fit on the same line
                    height: scale(36), 
                    backgroundColor: 'rgba(255,255,255,0.06)', 
                    borderRadius: scale(18), 
                    overflow: 'hidden',
                    justifyContent: 'center',
                    opacity: disabled ? 0.5 : 1,
                    borderWidth: 1,
                    borderColor: 'rgba(212,255,0,0.3)',
                }}
                onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
                {...(disabled ? {} : panResponder.panHandlers)}
            >
                <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${percentage * 100}%`, backgroundColor: 'rgba(212,255,0,0.15)' }} pointerEvents="none" />
                <View style={{ position: 'absolute', top: 6, bottom: 6, left: `${percentage * 100}%`, width: 2, backgroundColor: '#D4FF00', marginLeft: -1, borderRadius: 1 }} pointerEvents="none" />
                
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: scale(14) }} pointerEvents="box-none">
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: scale(6) }} pointerEvents="box-none">
                        <TouchableOpacity onPress={onClose} hitSlop={{top:10,bottom:10,left:10,right:10}}>
                            <Clock size={16} color="#D4FF00" />
                        </TouchableOpacity>
                        <Text style={{ color: '#FFF', fontSize: fScale(13), fontWeight: '600' }} pointerEvents="none">Dur.</Text>
                    </View>
                    <Text style={{ color: '#FFF', fontSize: fScale(14), fontWeight: '700' }} pointerEvents="none">{value}s</Text>
                </View>
            </View>
        </View>
    );
};

export default function HomeScreen() {
    const { influencers, generations, fetchGenerations, fetchInfluencers, user, checkSession, checkCredits } = useStore();
    const router = useRouter();
    const params = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const { width, height: windowH } = useWindowDimensions();

    /** Tarjetas algo más bajas en pantallas pequeñas; tope para no achicar demasiado en tablets. */
    const inputRowHeight = Math.round(
        Math.min(scale(260), Math.max(scale(160), windowH * 0.28))
    );
    const heroCardHeight = scale(172);
    const sectionGap = scale(HOME_SECTION_GAP);
    const dockBottomPad = useTabBarCardBottomPadding(8);
    const currencyDisplay = useAppCurrencyDisplay();

    // State for inputs
    const [motionVideo, setMotionVideo] = useState<{ uri: string, duration: number } | null>(null);
    const [characterImage, setCharacterImage] = useState<string | null>(null);
    // Marketing Studio (Seedance 2.0)
    const [adVideoRef, setAdVideoRef] = useState<string | null>(null);
    const [adProduct, setAdProduct] = useState<{ name: string, uri: string } | null>(null);
    const [adAvatar, setAdAvatar] = useState<{ name: string, uri: string } | null>(null);
    const [adPromptText, setAdPromptText] = useState(''); // Prompt independent del de Kling
    const [adFormat, setAdFormat] = useState<'Libre' | '9:16' | '1:1' | '16:9'>('Libre');
    const [adQuality, setAdQuality] = useState<'480p' | '720p' | '1080p'>('720p');
    const [adDuration, setAdDuration] = useState<number>(5); // 3-15s
    const [adDurationEnabled, setAdDurationEnabled] = useState<boolean>(false);
    const [adPickerOpen, setAdPickerOpen] = useState<null | 'format' | 'quality' | 'duration'>(null);
    const [adAttachedImages, setAdAttachedImages] = useState<string[]>([]);
    /** Missatge petit de validació de Marketing Studio (faltes d'input). S'esborra sol. */
    const [adValidationMsg, setAdValidationMsg] = useState<string | null>(null);
    const adValidationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        return () => {
            if (adValidationTimerRef.current) clearTimeout(adValidationTimerRef.current);
        };
    }, []);

    const pickAdAttachedImages = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: true,
            allowsEditing: false,
            quality: 0.6,
        });
        if (!result.canceled && result.assets) {
            const uris = result.assets.map(a => a.uri);
            setAdAttachedImages(prev => [...prev, ...uris]);
        }
    };
    const removeAdAttachedImage = (idx: number) => {
        setAdAttachedImages(prev => prev.filter((_, i) => i !== idx));
    };

    // Modals PRODUCT i AVATAR
    type SavedItem = { id: string; name: string; images: string[] };
    const [productModalOpen, setProductModalOpen] = useState(false);
    const [avatarModalOpen, setAvatarModalOpen] = useState(false);
    const [savedProducts, setSavedProducts] = useState<SavedItem[]>([]);
    const [savedAvatars, setSavedAvatars] = useState<SavedItem[]>([]);
    const [draftItemName, setDraftItemName] = useState('');
    const [draftItemImages, setDraftItemImages] = useState<string[]>([]);

    const openProductModal = () => {
        setDraftItemName('');
        setDraftItemImages([]);
        setProductModalOpen(true);
    };
    const openAvatarModal = () => {
        setDraftItemName('');
        setDraftItemImages([]);
        setAvatarModalOpen(true);
    };

    const pickDraftImages = async () => {
        const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: true,
            allowsEditing: false,
            quality: 0.6,
        });
        if (!r.canceled && r.assets) {
            setDraftItemImages(prev => [...prev, ...r.assets.map(a => a.uri)]);
        }
    };
    const removeDraftImage = (idx: number) => {
        setDraftItemImages(prev => prev.filter((_, i) => i !== idx));
    };

    const saveProduct = () => {
        if (draftItemImages.length === 0) {
            Alert.alert('Falta una foto', 'Añade al menos una imagen del producto.');
            return;
        }
        const item: SavedItem = {
            id: Date.now().toString(),
            name: draftItemName.trim() || `Producto ${savedProducts.length + 1}`,
            images: draftItemImages,
        };
        setSavedProducts(prev => [...prev, item]);
        setAdProduct({ name: item.name, uri: item.images[0] });
        setProductModalOpen(false);
    };
    const saveAvatar = () => {
        if (draftItemImages.length === 0) {
            Alert.alert('Falta una foto', 'Añade al menos una imagen para el avatar.');
            return;
        }
        const item: SavedItem = {
            id: Date.now().toString(),
            name: draftItemName.trim() || `Avatar ${savedAvatars.length + 1}`,
            images: draftItemImages,
        };
        setSavedAvatars(prev => [...prev, item]);
        setAdAvatar({ name: item.name, uri: item.images[0] });
        setAvatarModalOpen(false);
    };
    const selectSavedProduct = (item: SavedItem) => {
        setAdProduct({ name: item.name, uri: item.images[0] });
        setProductModalOpen(false);
    };
    const selectSavedAvatar = (item: SavedItem) => {
        setAdAvatar({ name: item.name, uri: item.images[0] });
        setAvatarModalOpen(false);
    };

    const AD_FORMAT_OPTIONS: Array<'Libre' | '9:16' | '1:1' | '16:9'> = ['Libre', '9:16', '1:1', '16:9'];
    const AD_QUALITY_OPTIONS: Array<'480p' | '720p' | '1080p'> = ['480p', '720p', '1080p'];
    const AD_DURATION_OPTIONS = Array.from({ length: 13 }, (_, i) => i + 3); // 3..15
    const [klingImages, setKlingImages] = useState<string[]>([]);
    const [selectedKlingImageIdx, setSelectedKlingImageIdx] = useState(0);
    const [klingImageToDeleteIdx, setKlingImageToDeleteIdx] = useState<number | null>(null);

    const [selectedDuration, setSelectedDuration] = useState<number>(5);
    const [hasSound, setHasSound] = useState(false);
    const [isDurationMenuOpen, setIsDurationMenuOpen] = useState(false);
    const [promptText, setPromptText] = useState('');
    const [tempPromptText, setTempPromptText] = useState('');
    const [promptCost, setPromptCost] = useState(() => chargeCentsKling(5, false));
    const [activeHeroIndex, setActiveHeroIndex] = useState(0);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
    const [isPromptFocused, setIsPromptFocused] = useState(false);
    const composerInputRef = useRef<TextInput>(null);
    const [motionHowItWorks, setMotionHowItWorks] = useState(false);
    const [klingHowItWorks, setKlingHowItWorks] = useState(false);
    const [adHowItWorks, setAdHowItWorks] = useState(false);
    const [manuKlingEggVisible, setManuKlingEggVisible] = useState(false);
    const manuKlingEggLockRef = useRef(false);
    const promptTextRef = useRef('');
    const onboardingAnimDoneRef = useRef(false);
    const lastInteractionTimeRef = useRef(Date.now());
    const lastAppliedMotionVideoParamRef = useRef<string | null>(null);
    const lastAppliedInfluencerImageParamRef = useRef<string | null>(null);
    useEffect(() => {
        setKlingImageToDeleteIdx(null);
    }, [activeHeroIndex]);

    useEffect(() => {
        const urls = influencers
            .map(i => i.image)
            .filter((u): u is string => !!u && u.startsWith('http'));
        urls.forEach(url => Image.prefetch(url).catch(() => {}));
    }, [influencers]);

    useEffect(() => {
        if (params.mode === 'video') {
            setActiveHeroIndex(1);
        } else if (params.mode === 'motion') {
            setActiveHeroIndex(0);
        }
    }, [params.mode]);

    const isSubscribed = (() => {
        const tier = (user?.tier || 'free').toLowerCase();
        const source = (user?.subscription_source || '').toLowerCase();
        return tier !== 'free' || source === 'web';
    })();

    const heroScrollRef = useRef<ScrollView>(null);
    const durationListRef = useRef<FlatList<number>>(null);
    const selectedDurationRef = useRef(selectedDuration);
    selectedDurationRef.current = selectedDuration;
    const motionHeroPlayer = useVideoPlayer(MOTION_HERO_VIDEO, (player) => {
        player.loop = true;
        player.muted = true;
    });
    const klingHeroPlayer = useVideoPlayer(KLING_HERO_VIDEO, (player) => {
        player.loop = true;
        player.muted = true;
    });
    const seedanceHeroPlayer = useVideoPlayer(SEEDANCE_HERO_VIDEO, (player) => {
        player.loop = true;
        player.muted = true;
    });

    const onManuKlingEggComplete = useCallback(() => {
        manuKlingEggLockRef.current = false;
        setManuKlingEggVisible(false);
    }, []);

    const inputRowFade = useRef(new Animated.Value(1)).current;
    const activeHeroIndexRef = useRef<0 | 1 | 2>(0);
    const isAnimatingFadeRef = useRef(false);

    const animateInputRow = useCallback(() => {
        if (isAnimatingFadeRef.current) return;
        isAnimatingFadeRef.current = true;
        Animated.sequence([
            Animated.timing(inputRowFade, { toValue: 0, duration: 90, useNativeDriver: true }),
            Animated.timing(inputRowFade, { toValue: 1, duration: 180, useNativeDriver: true }),
        ]).start(() => {
            isAnimatingFadeRef.current = false;
        });
    }, [inputRowFade]);

    const setHeroIndex = useCallback((next: 0 | 1 | 2) => {
        if (next === activeHeroIndexRef.current) return;
        activeHeroIndexRef.current = next;
        setActiveHeroIndex(next);
        animateInputRow();
    }, [animateInputRow]);

    /** Mentre l'usuari clica un segment, ignorem onScroll intermedis perquè la UI no salti per pàgines del mig. */
    const heroScrollTargetRef = useRef<0 | 1 | 2 | null>(null);

    const goToHeroPage = (index: 0 | 1 | 2) => {
        if (index === activeHeroIndexRef.current) return;
        heroScrollTargetRef.current = index;
        setHeroIndex(index);
        heroScrollRef.current?.scrollTo({ x: index * width, animated: true });
    };

    const onHeroScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const page = Math.round(e.nativeEvent.contentOffset.x / width);
        const clamped = (page >= 2 ? 2 : page >= 1 ? 1 : 0) as 0 | 1 | 2;
        const target = heroScrollTargetRef.current;
        if (target !== null) {
            // Esperem a arribar al target abans d'acceptar canvis o alliberar el lock.
            if (clamped === target) heroScrollTargetRef.current = null;
            return;
        }
        setHeroIndex(clamped);
    };

    // Simple initialization and Keyboard listeners
    useEffect(() => {
        onboardingAnimDoneRef.current = true;
        const kbShow = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            () => setIsKeyboardVisible(true)
        );
        const kbHide = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
            () => setIsKeyboardVisible(false)
        );
        return () => {
            kbShow.remove();
            kbHide.remove();
        };
    }, []);



    useEffect(() => {
        if (activeHeroIndex === 0) {
            motionHeroPlayer.play();
            klingHeroPlayer.pause();
            seedanceHeroPlayer.pause();
        } else if (activeHeroIndex === 1) {
            klingHeroPlayer.play();
            motionHeroPlayer.pause();
            seedanceHeroPlayer.pause();
        } else {
            seedanceHeroPlayer.play();
            motionHeroPlayer.pause();
            klingHeroPlayer.pause();
        }
    }, [activeHeroIndex, motionHeroPlayer, klingHeroPlayer, seedanceHeroPlayer]);

    useEffect(() => {
        const selectedMotionVideo = typeof params.selectedMotionVideo === 'string'
            ? params.selectedMotionVideo
            : null;
        const selectedInfluencerImage = typeof params.selectedInfluencerImage === 'string'
            ? params.selectedInfluencerImage
            : null;

        if (
            selectedMotionVideo &&
            lastAppliedMotionVideoParamRef.current !== selectedMotionVideo
        ) {
            lastAppliedMotionVideoParamRef.current = selectedMotionVideo;
            setMotionVideo({ uri: selectedMotionVideo, duration: 4 });
        }

        if (
            selectedInfluencerImage &&
            lastAppliedInfluencerImageParamRef.current !== selectedInfluencerImage
        ) {
            lastAppliedInfluencerImageParamRef.current = selectedInfluencerImage;

            if (activeHeroIndex === 1) {
                setKlingImages([selectedInfluencerImage]);
                setSelectedKlingImageIdx(0);
            } else {
                setCharacterImage(selectedInfluencerImage);
            }
        }
    }, [params.selectedMotionVideo, params.selectedInfluencerImage]);

    useEffect(() => {
        if (activeHeroIndex === 1) {
            setPromptCost(chargeCentsKling(selectedDuration, hasSound, currencyDisplay === 'eur' ? 'eur' : 'usd'));
        } else if (activeHeroIndex === 0 && motionVideo) {
            setPromptCost(chargeCentsMotion(motionVideo.duration, currencyDisplay === 'eur' ? 'eur' : 'usd'));
        } else if (activeHeroIndex === 2) {
            const effectiveDuration = adVideoRef ? adDuration : 5;
            setPromptCost(chargeCentsMarketing(effectiveDuration, adQuality as any, currencyDisplay === 'eur' ? 'eur' : 'usd'));
        } else {
            setPromptCost(chargeCentsMotion(1, currencyDisplay === 'eur' ? 'eur' : 'usd'));
        }
    }, [activeHeroIndex, motionVideo, selectedDuration, hasSound, currencyDisplay, adDuration, adDurationEnabled, adQuality, adVideoRef]);

    const pickMotionVideo = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['videos'],
            allowsEditing: false,
            quality: 0.6,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];
            const durationMs = asset.duration || 0;
            const durationSec = Math.ceil(durationMs / 1000);

            if (durationSec < MOTION_VIDEO_MIN_SECONDS || durationSec > MOTION_VIDEO_MAX_SECONDS) {
                Alert.alert(
                    "Duración no válida",
                    `El video debe durar entre ${MOTION_VIDEO_MIN_SECONDS} y ${MOTION_VIDEO_MAX_SECONDS} segundos.`
                );
                return;
            }

            const calculatedCost = chargeCentsMotion(durationSec);

            setMotionVideo({ uri: asset.uri, duration: durationSec });
            setPromptCost(calculatedCost);
        }
    };

    const pickCharacterImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            allowsMultipleSelection: false,
            quality: 0.6,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            if (activeHeroIndex === 1) {
                setKlingImages([result.assets[0].uri]);
                setSelectedKlingImageIdx(0);
            } else {
                setCharacterImage(result.assets[0].uri);
            }
        }
    };

    // Marketing Studio pickers (Seedance 2.0)
    const pickAdVideoRef = async () => {
        const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Videos,
            allowsEditing: false,
            quality: 0.6,
        });
        if (!r.canceled && r.assets?.[0]?.uri) {
            const durMs = r.assets[0].duration || 0;
            const sec = Math.ceil(durMs / 1000);
            if (durMs > 0 && sec < 3) {
                Alert.alert('Vídeo demasiado corto', 'El vídeo debe tener al menos 3 segundos.');
                return;
            }
            if (durMs > 0 && sec > 15) {
                Alert.alert('Vídeo demasiado largo', 'El vídeo no puede superar los 15 segundos.');
                return;
            }
            setAdVideoRef(r.assets[0].uri);
            if (durMs > 0) {
                setAdDuration(sec);
            }
        }
    };
    const pickAdProduct = async () => {
        const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 0.6,
        });
        if (!r.canceled && r.assets?.[0]?.uri) {
            const asset = r.assets[0];
            setAdProduct({ name: asset.fileName || 'Producto', uri: asset.uri });
        }
    };
    const pickAdAvatar = async () => {
        const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 0.6,
        });
        if (!r.canceled && r.assets?.[0]?.uri) {
            const asset = r.assets[0];
            setAdAvatar({ name: asset.fileName || 'Avatar', uri: asset.uri });
        }
    };



    const selectDuration = (dur: number) => {
        const clamped = Math.min(KLING_DURATION_MAX, Math.max(KLING_DURATION_MIN, dur));
        setSelectedDuration(clamped as any);
        setPromptCost(chargeCentsKling(clamped, hasSound, currencyDisplay === 'eur' ? 'eur' : 'usd'));
    };

    useLayoutEffect(() => {
        if (!isDurationMenuOpen || activeHeroIndex !== 1) return;
        const idx = Math.min(
            DURATION_OPTIONS.length - 1,
            Math.max(0, selectedDurationRef.current - KLING_DURATION_MIN)
        );
        const t = requestAnimationFrame(() => {
            durationListRef.current?.scrollToIndex({
                index: idx,
                animated: false,
                viewPosition: 0,
            });
        });
        return () => cancelAnimationFrame(t);
    }, [isDurationMenuOpen, activeHeroIndex]);

    const onKlingDurationScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const y = e.nativeEvent.contentOffset.y;
        const idx = Math.min(
            DURATION_OPTIONS.length - 1,
            Math.max(0, Math.round(y / DURATION_ITEM_HEIGHT))
        );
        const sec = DURATION_OPTIONS[idx];
        if (sec !== selectedDurationRef.current) selectDuration(sec);
    };

    const onDurationItemPress = (dur: number, index: number) => {
        selectDuration(dur);
        setIsDurationMenuOpen(false);
    };

    const handleVideoPress = () => {
        if (!motionVideo) {
            pickMotionVideo();
        }
    };

    const handleCharacterPress = () => {
        if (activeHeroIndex === 1) {
            if (klingImages.length === 0) {
                pickCharacterImage();
            }
        } else if (!characterImage) {
            pickCharacterImage();
        }
    };

    const handleGenerate = async () => {
        // Validation first:
        if (activeHeroIndex === 0) {
            if (!motionVideo || !characterImage) {
                Alert.alert("Falta selección", "Por favor selecciona un video y una imagen");
                return;
            }
        } else if (activeHeroIndex === 2) {
            // Validació mínima: cal Video + Prompt obligatoris.
            const missing: string[] = [];
            const hasVideo = !!adVideoRef;
            const hasText = adPromptText.trim().length > 0;
            if (!hasVideo) missing.push('vídeo');
            if (!hasText) missing.push('texto');
            if (missing.length > 0) {
                setAdValidationMsg(`Faltan: ${missing.join(', ')}`);
                if (adValidationTimerRef.current) clearTimeout(adValidationTimerRef.current);
                adValidationTimerRef.current = setTimeout(() => setAdValidationMsg(null), 3500);
                return;
            }
            setAdValidationMsg(null);
        } else {
            if (promptText.trim() === '' && klingImages.length === 0) {
                Alert.alert("Falta contenido", "Por favor añade un prompt o imágenes");
                return;
            }
        }

        // Check Credits
        if (isSubscribed && !checkCredits(promptCost)) {
            Alert.alert(
                "Saldo insuficiente",
                `Necesitas ${formatAppBalanceFromUsdCents(promptCost, currencyDisplay)} de saldo para esta acción.`,
                [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Añadir saldo", onPress: () => router.push('/plan-balance') }
                ]
            );
            return;
        }

        // Show Modal before generation
        const accepted = await showDailyReminderIfNeeded();
        if (!accepted) return;

        // Proceed
        if (activeHeroIndex === 0) {
            router.push({
                pathname: '/generating',
                params: {
                    type: 'runpod_motion',
                    runId: newGenerationRunId(),
                    data: JSON.stringify({
                        videoUri: motionVideo!.uri,
                        imageUri: characterImage,
                        prompt: "a girl dancing gracefully",
                        cost: promptCost,
                        durationSeconds: motionVideo!.duration,
                    })
                }
            });
        } else if (activeHeroIndex === 2) {
            // Construir array d'imatges amb etiquetes pel prompt
            const allImages: string[] = [];
            const imageLabels: string[] = [];
            let imgIdx = 1;

            // Imatges adjuntes genèriques
            for (const uri of adAttachedImages) {
                allImages.push(uri);
                imageLabels.push(`Image ${imgIdx}: reference photo`);
                imgIdx++;
            }
            // Producte
            if (adProduct) {
                allImages.push(adProduct.uri);
                imageLabels.push(`Image ${imgIdx}: PRODUCT photo (this is the product to feature/showcase in the ad)`);
                imgIdx++;
            }
            // Avatar / personatge
            if (adAvatar) {
                allImages.push(adAvatar.uri);
                imageLabels.push(`Image ${imgIdx}: AVATAR/CHARACTER (this is the person/character that should appear in the video)`);
                imgIdx++;
            }

            // Prompt final amb etiquetes d'imatges
            let finalPrompt = adPromptText;
            if (imageLabels.length > 0) {
                finalPrompt += `\n\nAttached images:\n${imageLabels.join('\n')}`;
            }

            router.push({
                pathname: '/generating',
                params: {
                    type: 'seedance_marketing',
                    runId: newGenerationRunId(),
                    data: JSON.stringify({
                        prompt: finalPrompt,
                        imageUris: allImages,
                        videoUri: adVideoRef,
                        format: adFormat === 'Libre' ? undefined : adFormat,
                        quality: adQuality,
                        duration: adVideoRef ? adDuration : undefined,
                        cost: promptCost
                    })
                }
            });
        } else {
            // Kling 3.0 prompt modification based on sound
            let finalPrompt = promptText;
            if (hasSound) {
                finalPrompt += ". The video should have sound.";
            } else {
                finalPrompt += ". This video must be without sound at all costs.";
            }

            router.push({
                pathname: '/generating',
                params: {
                    type: 'kling_v3',
                    runId: newGenerationRunId(),
                    data: JSON.stringify({
                        prompt: finalPrompt,
                        imageUris: klingImages,
                        ratio: '9:16',
                        duration: selectedDuration,
                        withSound: hasSound,
                        cost: promptCost
                    })
                }
            });
        }
    };

    return (
        <>
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <KeyboardAvoidingView
                style={styles.flexFill}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
            <View style={styles.header}>
                <View style={styles.creditsBadge}>
                    <Text style={styles.creditsAmount}>{formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}</Text>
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
                                Hola {user?.full_name?.split(' ')[0] || 'Creator'},{'\n'}
                            </Text>
                            <Text style={tabGreetingStyles.white}>¿Qué vídeo quieres crear hoy?</Text>
                        </Text>
                    </View>
                </View>

                <View style={[styles.homeMainColumn, { gap: sectionGap }]}>
                    {isPromptFocused && (
                        <Pressable
                            style={[StyleSheet.absoluteFill, { zIndex: 999 }]}
                            onPress={() => {
                                setIsPromptFocused(false);
                                Keyboard.dismiss();
                            }}
                        />
                    )}
                <View style={[styles.mainContent, { gap: sectionGap }]}>
                    <View style={styles.heroContainer}>
                        <ScrollView
                            ref={heroScrollRef}
                            horizontal
                            pagingEnabled
                            snapToInterval={width}
                            snapToAlignment="start"
                            disableIntervalMomentum={true}
                            showsHorizontalScrollIndicator={false}
                            onScroll={onHeroScroll}
                            scrollEventThrottle={16}
                            style={[styles.heroPager, { width }]}
                        >
                            {/* Page 0: Motion Control */}
                            <View style={[styles.heroPage, { width }]}>
                                <View style={[styles.heroCard, { width: width - 40, height: (width - 40) * (887 / 1774), backgroundColor: '#000' }]}>
                                    <Video
                                        source={require('../../assets/videos/home_motion_control.MOV')}
                                        style={{ width: '100%', height: '100%' }}
                                        resizeMode={ResizeMode.COVER}
                                        shouldPlay
                                        isLooping
                                        isMuted
                                    />
                                    <View style={styles.heroTitleTop}>
                                        <Text style={styles.heroTitle}>KLING 2.6</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.howItWorksBadge, styles.heroBadgeTop]}
                                        onPress={() => setMotionHowItWorks(true)}
                                        activeOpacity={0.7}
                                    >
                                        <BookOpen size={12} color="#FFF" />
                                        <Text style={styles.howItWorksBadgeText}>Cómo funciona</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Page 1: Kling 3.0 */}
                            <View style={[styles.heroPage, { width }]}>
                                <View style={[styles.heroCard, { width: width - 40, height: (width - 40) * (887 / 1774), backgroundColor: '#000' }]}>
                                    <Video
                                        source={require('../../assets/videos/home_kling_3.MOV')}
                                        style={{ width: '100%', height: '100%' }}
                                        resizeMode={ResizeMode.COVER}
                                        shouldPlay
                                        isLooping
                                        isMuted
                                    />
                                    <View style={styles.heroTitleTop}>
                                        <Text style={styles.heroTitle}>KLING 3.0</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.howItWorksBadge, styles.heroBadgeTop]}
                                        onPress={() => setKlingHowItWorks(true)}
                                        activeOpacity={0.7}
                                    >
                                        <BookOpen size={12} color="#FFF" />
                                        <Text style={styles.howItWorksBadgeText}>Cómo funciona</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Page 2: Marketing Studio */}
                            <View style={[styles.heroPage, { width }]}>
                                <View style={[styles.heroCard, { width: width - 40, height: (width - 40) * (887 / 1774), backgroundColor: '#000' }]}>
                                    <Video
                                        source={require('../../assets/videos/leonard.MOV')}
                                        style={{ width: '100%', height: '100%', transform: [{ translateX: -14 }] }}
                                        resizeMode={ResizeMode.COVER}
                                        shouldPlay
                                        isLooping
                                        isMuted
                                    />
                                    <View style={styles.heroTitleTop}>
                                        <Text style={styles.heroTitle}>SEEDANCE 2.0</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.howItWorksBadge, styles.heroBadgeTop]}
                                        onPress={() => setAdHowItWorks(true)}
                                        activeOpacity={0.7}
                                    >
                                        <BookOpen size={12} color="#FFF" />
                                        <Text style={styles.howItWorksBadgeText}>Cómo funciona</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </ScrollView>

                        {/* Segmented pill nav (style: glassy bar with 3 tabs) */}
                        <View style={styles.heroSegmentBar} pointerEvents="box-none">
                            <View style={[styles.heroSegmentInner, { width: width - 64 }]}>
                                <TouchableOpacity
                                    style={[styles.heroSegmentBtn, activeHeroIndex === 0 && styles.heroSegmentBtnActive]}
                                    onPress={() => goToHeroPage(0)}
                                    activeOpacity={0.85}
                                    accessibilityRole="button"
                                    accessibilityLabel="Motion Control"
                                >
                                    <Text style={[styles.heroSegmentText, activeHeroIndex === 0 && styles.heroSegmentTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Motion Control</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.heroSegmentBtn, activeHeroIndex === 1 && styles.heroSegmentBtnActive]}
                                    onPress={() => goToHeroPage(1)}
                                    activeOpacity={0.85}
                                    accessibilityRole="button"
                                    accessibilityLabel="Generación Video"
                                >
                                    <Text style={[styles.heroSegmentText, activeHeroIndex === 1 && styles.heroSegmentTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Generación Video</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.heroSegmentBtn, activeHeroIndex === 2 && styles.heroSegmentBtnActive]}
                                    onPress={() => goToHeroPage(2)}
                                    activeOpacity={0.85}
                                    accessibilityRole="button"
                                    accessibilityLabel="Marketing Studio"
                                >
                                    <Text style={[styles.heroSegmentText, activeHeroIndex === 2 && styles.heroSegmentTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Marketing Studio</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    {!isPromptFocused && (
                        <Animated.View style={[styles.inputRow, { height: inputRowHeight, marginBottom: scale(INPUT_ROW_MARGIN_BOTTOM), opacity: inputRowFade }]}>
                            {activeHeroIndex === 2 ? null : activeHeroIndex === 0 ? (
                                <>
                                    <TouchableOpacity
                                        style={[
                                            styles.inputCard,
                                            motionVideo ? styles.inputCardActive : null,
                                        ]}
                                        onPress={handleVideoPress}
                                        activeOpacity={0.7}
                                    >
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
                                                <View style={styles.adStudioCornerPlus} pointerEvents="none"><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusGlow}
                                                    pointerEvents="none"
                                                />
                                                    <VideoIcon size={16} color="#FFF" strokeWidth={2.3} />
                                                </View>
                                                <Text style={styles.adStudioBottomLabel} pointerEvents="none">VIDEO</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.inputCard,
                                            characterImage ? styles.inputCardActive : null,
                                        ]}
                                        onPress={handleCharacterPress}
                                    >
                                        {characterImage ? (
                                            <View style={styles.cardImageFill}>
                                                <Image source={{ uri: characterImage }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                                <TouchableOpacity
                                                    style={[{ position: 'absolute', top: 12, right: 12 }, styles.actionBtnTop]}
                                                    onPress={(e) => { e.stopPropagation(); setCharacterImage(null); }}
                                                >
                                                    <Trash2 size={14} color="#FFF" />
                                                </TouchableOpacity>
                                            </View>
                                        ) : (
                                            <>
                                                <View style={styles.adStudioCornerPlus}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusGlow}
                                                    pointerEvents="none"
                                                />
                                                    <Plus size={16} color="#FFF" strokeWidth={2.3} />
                                                </View>
                                                <Text style={styles.adStudioBottomLabel}>IMAGEN</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                </>
                            ) : (
                                <>
                                    <TouchableOpacity
                                        style={[
                                            styles.inputCard,
                                            promptText ? styles.inputCardActive : null,
                                        ]}
                                        onPress={() => {
                                            setTempPromptText(promptText);
                                            setIsPromptFocused(true);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        {promptText ? (
                                            <View style={styles.promptCardContent}>
                                                <View style={styles.promptCardTextBox}>
                                                    <Text style={styles.cardPromptText} numberOfLines={5}>{promptText}</Text>
                                                </View>
                                            </View>
                                        ) : (
                                            <>
                                                <View style={styles.adStudioCornerPlus}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusGlow}
                                                    pointerEvents="none"
                                                />
                                                    <PenTool size={16} color="#FFF" strokeWidth={2.3} />
                                                </View>
                                                <Text style={styles.adStudioBottomLabel}>ESCENA</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.inputCard,
                                            klingImages[0] ? styles.inputCardActive : null,
                                        ]}
                                        onPress={handleCharacterPress}
                                    >
                                        {klingImages[0] ? (
                                            <View style={styles.cardImageFill}>
                                                <Image source={{ uri: klingImages[0] }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                                <TouchableOpacity
                                                    style={[{ position: 'absolute', top: 12, right: 12 }, styles.actionBtnTop]}
                                                    onPress={(e) => {
                                                        e.stopPropagation();
                                                        setKlingImages([]);
                                                        setSelectedKlingImageIdx(0);
                                                    }}
                                                >
                                                    <Trash2 size={14} color="#FFF" />
                                                </TouchableOpacity>
                                            </View>
                                        ) : (
                                            <>
                                                <View style={styles.adStudioCornerPlus}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusGlow}
                                                    pointerEvents="none"
                                                />
                                                    <Plus size={16} color="#FFF" strokeWidth={2.3} />
                                                </View>
                                                <Text style={styles.adStudioBottomLabel}>IMAGEN</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                </>
                            )}

                            {/* MARKETING STUDIO: prompt a dalt, controls al mig, 3 tarjetes quadrades a baix */}
                            {activeHeroIndex === 2 && (
                                <View style={styles.adStudioBigCard}>
                                    {/* Top: + per adjuntar imatges + galeria horizontal */}
                                    <View style={styles.adStudioTopRow}>
                                        <TouchableOpacity
                                            style={styles.adStudioTopPlus}
                                            activeOpacity={0.7}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            onPress={pickAdAttachedImages}
                                        >
                                            <Plus size={16} color="#FFF" strokeWidth={2.3} />
                                        </TouchableOpacity>

                                        {adAttachedImages.length > 0 && (
                                            <ScrollView
                                                horizontal
                                                showsHorizontalScrollIndicator={false}
                                                contentContainerStyle={styles.adStudioAttachedRow}
                                            >
                                                {adAttachedImages.map((uri, idx) => (
                                                    <View key={`${uri}-${idx}`} style={styles.adStudioAttachedItem}>
                                                        <Image source={{ uri }} style={styles.adStudioAttachedImg} />
                                                        <TouchableOpacity
                                                            style={styles.adStudioAttachedRemove}
                                                            onPress={() => removeAdAttachedImage(idx)}
                                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                                        >
                                                            <X size={10} color="#FFF" />
                                                        </TouchableOpacity>
                                                    </View>
                                                ))}
                                            </ScrollView>
                                        )}
                                    </View>

                                    {/* Camp escriure prompt */}
                                    <TouchableOpacity
                                        style={styles.adStudioPromptArea}
                                        activeOpacity={0.85}
                                        onPress={() => {
                                            setTempPromptText(adPromptText);
                                            setIsPromptFocused(true);
                                        }}
                                    >
                                        <Text style={[styles.adStudioPromptText, !adPromptText && styles.adStudioPromptPlaceholder]} numberOfLines={2}>
                                            {adPromptText || 'Describe lo que ocurre en el anuncio…'}
                                        </Text>
                                    </TouchableOpacity>

                                    {/* Controls: aspect ratio / quality / duration */}
                                    <View style={styles.adStudioControlsRow}>
                                        {adPickerOpen === 'format' ? (
                                            <View style={[styles.adStudioIconCircle, styles.adStudioIconCircleActive, { width: 'auto', height: 36, paddingHorizontal: 12, flexDirection: 'row', gap: 8, borderRadius: 18 }]}>
                                                <TouchableOpacity onPress={() => setAdPickerOpen(null)} hitSlop={{top:10,bottom:10,left:10,right:10}}>
                                                    <RectangleHorizontal size={16} color="#D4FF00" />
                                                </TouchableOpacity>
                                                {AD_FORMAT_OPTIONS.map(opt => (
                                                    <TouchableOpacity key={opt} onPress={() => { setAdFormat(opt); setAdPickerOpen(null); }} style={{ paddingHorizontal: 8, paddingVertical: 4, backgroundColor: adFormat === opt ? '#D4FF00' : 'rgba(255,255,255,0.1)', borderRadius: 10 }}>
                                                        <Text style={{ color: adFormat === opt ? '#000' : '#FFF', fontSize: 12, fontWeight: '700' }}>{opt}</Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        ) : (
                                            <TouchableOpacity
                                                style={styles.adStudioIconCircle}
                                                activeOpacity={0.75}
                                                onPress={() => setAdPickerOpen('format')}
                                            >
                                                <RectangleHorizontal size={16} color="#CCC" />
                                            </TouchableOpacity>
                                        )}

                                        {adPickerOpen === 'quality' ? (
                                            <View style={[styles.adStudioIconCircle, styles.adStudioIconCircleActive, { width: 'auto', height: 36, paddingHorizontal: 12, flexDirection: 'row', gap: 8, borderRadius: 18 }]}>
                                                <TouchableOpacity onPress={() => setAdPickerOpen(null)} hitSlop={{top:10,bottom:10,left:10,right:10}}>
                                                    <Gem size={16} color="#D4FF00" />
                                                </TouchableOpacity>
                                                {AD_QUALITY_OPTIONS.map(opt => (
                                                    <TouchableOpacity key={opt} onPress={() => { setAdQuality(opt); setAdPickerOpen(null); }} style={{ paddingHorizontal: 8, paddingVertical: 4, backgroundColor: adQuality === opt ? '#D4FF00' : 'rgba(255,255,255,0.1)', borderRadius: 10 }}>
                                                        <Text style={{ color: adQuality === opt ? '#000' : '#FFF', fontSize: 12, fontWeight: '700' }}>{opt}</Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        ) : (
                                            <TouchableOpacity
                                                style={styles.adStudioIconCircle}
                                                activeOpacity={0.75}
                                                onPress={() => setAdPickerOpen('quality')}
                                            >
                                                <Gem size={16} color="#CCC" />
                                            </TouchableOpacity>
                                        )}

                                        {/* Duració: automàtica del vídeo de referència, sense icona */}
                                    </View>

                                    {/* Bottom: 3 tarjetes quadrades — + a la cantonada superior, label gran abaix */}
                                    <View style={styles.adStudioMiniRow}>
                                        <TouchableOpacity
                                            style={[styles.adStudioEqualSquare, adVideoRef && styles.adStudioMiniCardActive]}
                                            activeOpacity={0.8}
                                            onPress={pickAdVideoRef}
                                        >
                                            {adVideoRef ? (
                                                <View style={styles.cardImageFill}>
                                                    <Video source={{ uri: adVideoRef }} style={StyleSheet.absoluteFill} resizeMode={ResizeMode.COVER} isLooping shouldPlay isMuted />
                                                    <TouchableOpacity style={[{ position: 'absolute', top: 6, right: 6 }, styles.actionBtnTop]} onPress={(e) => { e.stopPropagation(); setAdVideoRef(null); setAdDuration(5); }}>
                                                        <Trash2 size={12} color="#FFF" />
                                                    </TouchableOpacity>
                                                </View>
                                            ) : (
                                                <>
                                                    <View style={styles.adStudioCornerPlusSmall}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusSmallGlow}
                                                    pointerEvents="none"
                                                />
                                                        <VideoIcon size={14} color="#FFF" strokeWidth={2.3} />
                                                    </View>
                                                    <Text style={styles.adStudioBottomLabel}>VIDEO</Text>
                                                </>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.adStudioEqualSquare, adProduct && styles.adStudioMiniCardActive]}
                                            activeOpacity={0.8}
                                            onPress={openProductModal}
                                        >
                                            {adProduct ? (
                                                <View style={styles.cardImageFill}>
                                                    <Image source={{ uri: adProduct.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                                    <TouchableOpacity style={[{ position: 'absolute', top: 6, right: 6 }, styles.actionBtnTop]} onPress={(e) => { e.stopPropagation(); setAdProduct(null); }}>
                                                        <Trash2 size={12} color="#FFF" />
                                                    </TouchableOpacity>
                                                </View>
                                            ) : (
                                                <>
                                                    <View style={styles.adStudioCornerPlusSmall}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusSmallGlow}
                                                    pointerEvents="none"
                                                />
                                                        <Plus size={13} color="#FFF" strokeWidth={2.3} />
                                                    </View>
                                                    <Text style={styles.adStudioBottomLabel}>PRODUCT</Text>
                                                </>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.adStudioEqualSquare, adAvatar && styles.adStudioMiniCardActive]}
                                            activeOpacity={0.8}
                                            onPress={openAvatarModal}
                                        >
                                            {adAvatar ? (
                                                <View style={styles.cardImageFill}>
                                                    <Image source={{ uri: adAvatar.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                                    <TouchableOpacity style={[{ position: 'absolute', top: 6, right: 6 }, styles.actionBtnTop]} onPress={(e) => { e.stopPropagation(); setAdAvatar(null); }}>
                                                        <Trash2 size={12} color="#FFF" />
                                                    </TouchableOpacity>
                                                </View>
                                            ) : (
                                                <>
                                                    <View style={styles.adStudioCornerPlusSmall}><LinearGradient
                                                    colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
                                                    style={styles.adStudioCornerPlusSmallGlow}
                                                    pointerEvents="none"
                                                />
                                                        <Plus size={13} color="#FFF" strokeWidth={2.3} />
                                                    </View>
                                                    <Text style={styles.adStudioBottomLabel}>AVATAR</Text>
                                                </>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}
                        </Animated.View>
                    )}
                </View>
                </View>
                </View>

            <View

                style={[
                    styles.homeBottomDockFixed,
                    {
                        paddingBottom: isKeyboardVisible ? 0 : dockBottomPad,
                        paddingHorizontal: isPromptFocused ? 0 : 20,
                        paddingTop: isPromptFocused ? 0 : 14,
                    },
                ]}
            >
                <View style={styles.bottomSection}>
                    {isPromptFocused ? (
                        <View style={styles.promptComposerKling3}>
                            {activeHeroIndex === 0 && (
                                <View style={{ justifyContent: 'center' }}>
                                    <TouchableOpacity
                                        style={styles.promptComposerImageBtn}
                                        onPress={handleCharacterPress}
                                    >
                                        <ImageIcon size={20} color="#888" />
                                    </TouchableOpacity>
                                </View>
                            )}
                            <TextInput
                                multiline
                                style={styles.promptComposerInput}
                                value={tempPromptText}
                                onChangeText={setTempPromptText}
                                placeholder={activeHeroIndex === 0 ? "Describe tu imagen..." : "Describe la escena..."}
                                placeholderTextColor="#A0A0A0"
                                autoFocus
                            />

                            <View style={{ justifyContent: 'center' }}>
                                <TouchableOpacity
                                    style={styles.promptComposerSendBtn}
                                    onPress={() => {
                                        if (activeHeroIndex === 2) {
                                            setAdPromptText(tempPromptText);
                                        } else {
                                            setPromptText(tempPromptText);
                                            promptTextRef.current = tempPromptText;
                                        }
                                        setIsPromptFocused(false);
                                        Keyboard.dismiss();
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <ArrowUp size={20} color="#000" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style={styles.controlsRow}>
                            {activeHeroIndex === 1 ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                    <TouchableOpacity
                                        style={[
                                            styles.soundToggle,
                                            hasSound && { borderColor: '#D4FF00' }
                                        ]}
                                        onPress={() => setHasSound(!hasSound)}
                                        activeOpacity={0.7}
                                    >
                                        <View style={{ position: 'relative' }}>
                                            <Volume2
                                                size={20}
                                                color={hasSound ? "#D4FF00" : "#888"}
                                                style={{ opacity: hasSound ? 1 : 0.85 }}
                                            />
                                            {!hasSound && (
                                                <View style={styles.soundSlash} />
                                            )}
                                        </View>
                                    </TouchableOpacity>

                                    <View style={styles.klingDurationDockWrap}>
                                        {isDurationMenuOpen && (
                                            <View style={styles.klingDurationPopover}>
                                                <FlatList
                                                    ref={durationListRef}
                                                    data={DURATION_OPTIONS}
                                                    keyExtractor={(s) => String(s)}
                                                    showsVerticalScrollIndicator={false}
                                                    style={styles.klingDurationList}
                                                    snapToInterval={DURATION_ITEM_HEIGHT}
                                                    decelerationRate="fast"
                                                    getItemLayout={(_, index) => ({
                                                        length: DURATION_ITEM_HEIGHT,
                                                        offset: DURATION_ITEM_HEIGHT * index,
                                                        index,
                                                    })}
                                                    initialNumToRender={28}
                                                    onMomentumScrollEnd={onKlingDurationScrollEnd}
                                                    onScrollToIndexFailed={(info) => {
                                                        setTimeout(() => {
                                                            durationListRef.current?.scrollToIndex({
                                                                index: info.index,
                                                                animated: false,
                                                                viewPosition: 0,
                                                            });
                                                        }, 100);
                                                    }}
                                                    renderItem={({ item, index }) => (
                                                        <TouchableOpacity
                                                            onPress={() => onDurationItemPress(item, index)}
                                                            activeOpacity={0.65}
                                                            style={[
                                                                styles.klingDurationItem,
                                                                { height: DURATION_ITEM_HEIGHT },
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.durationMenuItemText,
                                                                    selectedDuration === item && styles.durationMenuItemTextActive,
                                                                ]}
                                                            >
                                                                {item}s
                                                            </Text>
                                                        </TouchableOpacity>
                                                    )}
                                                />
                                            </View>
                                        )}
                                        <TouchableOpacity
                                            style={styles.klingDurationDockBtn}
                                            onPress={() => setIsDurationMenuOpen((o) => !o)}
                                            activeOpacity={0.85}
                                            accessibilityLabel="Duración del video Kling"
                                        >
                                            <Text style={styles.klingDurationDockValue}>{selectedDuration}s</Text>
                                            {isDurationMenuOpen ? (
                                                <ChevronUp size={14} color="#D4FF00" />
                                            ) : (
                                                <ChevronDown size={14} color="#888" />
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}

                            {activeHeroIndex === 2 && adValidationMsg && (
                                <Text style={styles.adValidationTinyText} numberOfLines={1}>
                                    {adValidationMsg}
                                </Text>
                            )}
                            <TouchableOpacity
                                style={[styles.generateButton, { height: scale(66) }]}
                                onPress={handleGenerate}
                                activeOpacity={0.8}
                            >
                                <View style={{ alignItems: 'center' }}>
                                    <Text style={[styles.generateButtonText, { fontSize: fScale(15) }]}>GENERAR</Text>
                                    <Text style={[styles.generateButtonCost, { fontSize: fScale(9) }]}>
                                        {activeHeroIndex === 1
                                            ? formatAppBalanceFromUsdCents(promptCost, currencyDisplay)
                                            : activeHeroIndex === 2
                                                ? (adVideoRef || adDurationEnabled
                                                    ? formatAppBalanceFromUsdCents(promptCost, currencyDisplay)
                                                    : `${formatAppUnitPrice(adQuality === '480p' ? 'marketing480pPerSecond' : adQuality === '1080p' ? 'marketing1080pPerSecond' : 'marketing720pPerSecond', currencyDisplay)}/s`)
                                                : motionVideo
                                                  ? formatAppBalanceFromUsdCents(promptCost, currencyDisplay)
                                                  : `${formatAppUnitPrice('motionPerSecond', currencyDisplay)}/s`}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {!isKeyboardVisible && (
                    <Text
                        style={[styles.accuracyLegal, { fontSize: fScale(8) }]}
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
    </View>

            {/* Motion Control How It Works Modal */}
            <HowItWorksModal
                visible={motionHowItWorks}
                onClose={() => setMotionHowItWorks(false)}
                title="Motion Control"
                steps={[
                    { text: 'Sube un video de referencia con el movimiento deseado.' },
                    { text: 'Añade la imagen base a partir de la cual se creará el video.' },
                    { text: 'Escoge si quieres generar el vídeo con audio o sin audio.' },
                    {
                        text: 'En caso de duda, el Agente IA te mostrará el paso a paso para alcanzar cualquier resultado.',
                    },
                ]}
                price={`${formatAppUnitPrice('motionPerSecond', currencyDisplay)}/s de vídeo`}
            />

            {/* Kling 3.0 How It Works Modal */}
            <HowItWorksModal
                visible={klingHowItWorks}
                onClose={() => setKlingHowItWorks(false)}
                title="Kling 3.0"
                steps={[
                    { text: 'Escribe un prompt describiendo el video que quieres.' },
                    { text: 'Añade imágenes de referencia opcionales para guiar la generación.' },
                    { text: 'Elige la duración y genera tu video en alta calidad.' },
                    {
                        text: 'En caso de duda, el Agente IA te mostrará el paso a paso para lograr cualquier resultado.',
                    },
                ]}
                price={`${formatAppUnitPrice('klingPerSecond', currencyDisplay)}/s`}
            />

            {/* Seedance 2.0 How It Works Modal */}
            <HowItWorksModal
                visible={adHowItWorks}
                onClose={() => setAdHowItWorks(false)}
                title="Seedance 2.0"
                steps={[
                    { text: 'Selecciona o añade imágenes de tu producto y avatar.' },
                    { text: 'Sube un video de referencia o describe tu escena.' },
                    { text: 'Ajusta el formato, la calidad y la duración deseada.' },
                    { text: 'Genera anuncios impactantes listos para usar.' },
                ]}
                price="Varía según la configuración"
            />

            <ManuKlingEasterEgg visible={manuKlingEggVisible} onComplete={onManuKlingEggComplete} />

            {/* PRODUCT modal */}
            <Modal visible={productModalOpen} transparent animationType="slide" onRequestClose={() => setProductModalOpen(false)}>
                <View style={modalStyles.backdrop}>
                    <View style={modalStyles.sheet}>
                        <View style={modalStyles.header}>
                            <Text style={modalStyles.title}>Añadir producto</Text>
                            <TouchableOpacity onPress={() => setProductModalOpen(false)} style={modalStyles.closeBtn}>
                                <X size={20} color="#FFF" />
                            </TouchableOpacity>
                        </View>
                        <Text style={modalStyles.subtitle}>Sube una o varias fotos de tu producto para usarlas en tus anuncios.</Text>

                        {/* Imatges seleccionades */}
                        {draftItemImages.length > 0 && (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: scale(10) }}>
                                <View style={{ flexDirection: 'row', gap: scale(8), paddingHorizontal: scale(2) }}>
                                    {draftItemImages.map((uri, idx) => (
                                        <View key={`p-${idx}`} style={modalStyles.draftThumb}>
                                            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
                                            <TouchableOpacity style={modalStyles.draftRemove} onPress={() => removeDraftImage(idx)}>
                                                <X size={12} color="#FFF" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>
                        )}

                        <TouchableOpacity style={modalStyles.uploadZone} onPress={pickDraftImages} activeOpacity={0.85}>
                            <Plus size={22} color="#FFF" />
                            <Text style={modalStyles.uploadText}>{draftItemImages.length === 0 ? 'Subir fotos' : 'Añadir más fotos'}</Text>
                        </TouchableOpacity>

                        <TextInput
                            style={modalStyles.nameInput}
                            value={draftItemName}
                            onChangeText={setDraftItemName}
                            placeholder="Nombre del producto"
                            placeholderTextColor="#666"
                        />

                        <TouchableOpacity style={[modalStyles.cta, draftItemImages.length === 0 && modalStyles.ctaDisabled]} onPress={saveProduct} activeOpacity={0.85}>
                            <Text style={modalStyles.ctaText}>Crear producto</Text>
                        </TouchableOpacity>

                        {savedProducts.length > 0 && (
                            <>
                                <Text style={modalStyles.savedTitle}>Mis productos</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                    <View style={{ flexDirection: 'row', gap: scale(10), paddingHorizontal: scale(2) }}>
                                        {savedProducts.map(item => (
                                            <TouchableOpacity key={item.id} style={modalStyles.savedItem} onPress={() => selectSavedProduct(item)} activeOpacity={0.8}>
                                                <Image source={{ uri: item.images[0] }} style={modalStyles.savedImg} />
                                                <Text style={modalStyles.savedName} numberOfLines={1}>{item.name}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </ScrollView>
                            </>
                        )}
                    </View>
                </View>
            </Modal>

            {/* AVATAR modal */}
            <Modal visible={avatarModalOpen} transparent animationType="slide" onRequestClose={() => setAvatarModalOpen(false)}>
                <View style={modalStyles.backdrop}>
                    <View style={modalStyles.sheet}>
                        <View style={modalStyles.header}>
                            <Text style={modalStyles.title}>Nuevo avatar</Text>
                            <TouchableOpacity onPress={() => setAvatarModalOpen(false)} style={modalStyles.closeBtn}>
                                <X size={20} color="#FFF" />
                            </TouchableOpacity>
                        </View>
                        <Text style={modalStyles.subtitle}>Sube una o varias fotos del avatar y dale un nombre.</Text>

                        {draftItemImages.length > 0 && (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: scale(10) }}>
                                <View style={{ flexDirection: 'row', gap: scale(8), paddingHorizontal: scale(2) }}>
                                    {draftItemImages.map((uri, idx) => (
                                        <View key={`a-${idx}`} style={modalStyles.draftThumb}>
                                            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
                                            <TouchableOpacity style={modalStyles.draftRemove} onPress={() => removeDraftImage(idx)}>
                                                <X size={12} color="#FFF" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>
                        )}

                        <TouchableOpacity style={modalStyles.uploadZone} onPress={pickDraftImages} activeOpacity={0.85}>
                            <Plus size={22} color="#FFF" />
                            <Text style={modalStyles.uploadText}>{draftItemImages.length === 0 ? 'Subir fotos' : 'Añadir más fotos'}</Text>
                        </TouchableOpacity>

                        <TextInput
                            style={modalStyles.nameInput}
                            value={draftItemName}
                            onChangeText={setDraftItemName}
                            placeholder="@ Nombre del avatar"
                            placeholderTextColor="#666"
                        />

                        <TouchableOpacity style={[modalStyles.cta, draftItemImages.length === 0 && modalStyles.ctaDisabled]} onPress={saveAvatar} activeOpacity={0.85}>
                            <Text style={modalStyles.ctaText}>Crear avatar</Text>
                        </TouchableOpacity>

                        {savedAvatars.length > 0 && (
                            <>
                                <Text style={modalStyles.savedTitle}>Mis avatares</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                    <View style={{ flexDirection: 'row', gap: scale(10), paddingHorizontal: scale(2) }}>
                                        {savedAvatars.map(item => (
                                            <TouchableOpacity key={item.id} style={modalStyles.savedItem} onPress={() => selectSavedAvatar(item)} activeOpacity={0.8}>
                                                <Image source={{ uri: item.images[0] }} style={modalStyles.savedImg} />
                                                <Text style={modalStyles.savedName} numberOfLines={1}>{item.name}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </ScrollView>
                            </>
                        )}
                    </View>
                </View>
            </Modal>

        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    flexFill: {
        flex: 1,
    },
    homeBody: {
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
    },
    homeMainColumn: {
        flex: 1,
        minHeight: 0,
    },
    mainContent: {
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
        paddingHorizontal: 20,
        marginTop: 0,
        paddingTop: 0,
        paddingBottom: 10,
        gap: HOME_SECTION_GAP,
    },
    /** Es reparteix per igual: espai hero↔tarjetes i tarjetes↔GENERAR (mateix `flex:1` que el de dalt). */
    homeBalanceSpacer: {
        flex: 0.1,
        minHeight: 8,
    },
    klingPromptInput: {
        flex: 1,
        color: '#FFF',
        fontSize: 16,
        lineHeight: 22,
        textAlignVertical: 'top',
        minHeight: 72,
        paddingTop: 0,
        /** Evita contexto RTL / teclado árabe por dirección implícita. */
        writingDirection: 'ltr',
        textAlign: 'left',
    },
    homeBottomDockFixed: {
        paddingHorizontal: scale(20),
        paddingTop: scale(14),
        backgroundColor: 'transparent',
        overflow: 'visible',
        zIndex: 50,
    },
    chatPillBtn: {
        position: 'absolute',
        bottom: 142, // tab bar bottom(30) + height(95) + gap(17)
        alignSelf: 'center' as any,
        left: 0,
        right: 0,
        marginHorizontal: 'auto' as any,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: 'rgba(30,30,30,0.92)',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#333',
        paddingHorizontal: 16,
        paddingVertical: 8,
        width: 100,
        zIndex: 99,
    },
    chatPillText: {
        color: '#888',
        fontSize: fScale(12),
        fontWeight: '600',
    },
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
    settingsButton: {
        padding: 4,
    },
    greetingContainer: {
        alignSelf: 'stretch',
        alignItems: 'flex-start',
        flexShrink: 0,
    },
    // ...
    // Horizontal Scroll Content
    heroScrollContent: {
        paddingHorizontal: scale(20),
        gap: scale(12),
        paddingBottom: scale(4), // Shadow space
    },
    libraryCard: {
        borderColor: '#D4FF00', // Highlight border
    },
    heroContainer: {
        position: 'relative',
        marginTop: scale(GREETING_TO_PRIMARY_TOP_OFFSET),
        marginBottom: 0,
        flexShrink: 0,
        marginHorizontal: -scale(20),
    },
    heroPager: {
        alignSelf: 'center',
    },
    heroPage: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    paginationDots: {
        position: 'absolute',
        bottom: scale(8),
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: scale(6),
    },
    dot: {
        width: scale(6),
        height: scale(6),
        borderRadius: scale(3),
        backgroundColor: 'rgba(255,255,255,0.3)',
    },
    activeDot: {
        backgroundColor: '#D4FF00',
        width: scale(18),
    },
    // Hero segmented pill nav (inside card, just at bottom edge)
    heroSegmentBar: {
        position: 'absolute',
        bottom: scale(4),
        left: scale(8),
        right: scale(8),
        alignItems: 'center',
        zIndex: 10,
    },
    heroSegmentInner: {
        flexDirection: 'row',
        backgroundColor: 'rgba(20,20,22,0.78)',
        borderRadius: scale(28),
        paddingVertical: scale(4),
        paddingHorizontal: scale(4),
        gap: scale(2),
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
        alignSelf: 'center',
    },
    heroCardEmpty: {
        backgroundColor: '#1C1C1E',
    },

    // Marketing Studio big card (Seedance 2.0)
    adStudioBigCard: {
        flex: 1,
        backgroundColor: '#1C1C1E',
        borderRadius: scale(22),
        padding: scale(14),
        borderWidth: 1,
        borderColor: '#2A2A2A',
        justifyContent: 'space-between',
    },
    adStudioTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(5),
        marginBottom: scale(2),
    },
    adStudioTopPlus: {
        width: scale(26),
        height: scale(26),
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioAttachedRow: {
        flexDirection: 'row',
        gap: scale(4),
        paddingHorizontal: scale(1),
        alignItems: 'center',
    },
    adStudioAttachedItem: {
        position: 'relative',
        width: scale(26),
        height: scale(26),
        borderRadius: scale(7),
        overflow: 'hidden',
        backgroundColor: '#262628',
    },
    adStudioAttachedImg: {
        width: '100%',
        height: '100%',
    },
    adStudioAttachedRemove: {
        position: 'absolute',
        top: scale(1),
        right: scale(1),
        width: scale(12),
        height: scale(12),
        borderRadius: scale(6),
        backgroundColor: 'rgba(0,0,0,0.75)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioPromptArea: {
        flex: 1,
        justifyContent: 'flex-start',
        paddingTop: scale(2),
        paddingBottom: scale(8),
    },
    adStudioControlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(8),
        marginBottom: scale(10),
        flexWrap: 'wrap',
    },
    adStudioIconCircle: {
        width: scale(34),
        height: scale(34),
        borderRadius: scale(17),
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioIconCircleActive: {
        backgroundColor: 'rgba(212,255,0,0.18)',
        borderColor: 'rgba(212,255,0,0.45)',
    },
    adStudioExpandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderRadius: scale(12),
        paddingHorizontal: scale(12),
        paddingVertical: scale(8),
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        gap: scale(10),
        flexGrow: 1,
        minHeight: scale(34),
    },
    adStudioExpandLabel: {
        color: '#FFF',
        fontSize: fScale(12.5),
        fontWeight: '600',
    },
    adStudioExpandRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(4),
    },
    adStudioExpandValue: {
        color: '#FFF',
        fontSize: fScale(12.5),
        fontWeight: '700',
    },
    // Picker row (format / quality)
    adStudioPickerRow: {
        flexDirection: 'row',
        gap: scale(6),
        marginTop: scale(6),
        marginBottom: scale(10),
    },
    adStudioPickerPill: {
        flex: 1,
        paddingVertical: scale(8),
        borderRadius: scale(12),
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioPickerPillActive: {
        backgroundColor: '#D4FF00',
        borderColor: '#D4FF00',
    },
    adStudioPickerPillText: {
        color: '#FFF',
        fontSize: fScale(12),
        fontWeight: '700',
    },
    adStudioPickerPillTextActive: {
        color: '#000',
    },
    // Duration slider bar
    adStudioDurationBar: {
        marginTop: scale(6),
        marginBottom: scale(10),
        gap: scale(6),
    },
    adStudioDurationValue: {
        color: '#D4FF00',
        fontSize: fScale(13),
        fontWeight: '800',
    },
    adStudioDurationTicks: {
        gap: scale(4),
        paddingVertical: scale(2),
    },
    adStudioDurationTick: {
        minWidth: scale(28),
        paddingVertical: scale(6),
        paddingHorizontal: scale(8),
        borderRadius: scale(10),
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        alignItems: 'center',
    },
    adStudioDurationTickActive: {
        backgroundColor: '#D4FF00',
        borderColor: '#D4FF00',
    },
    adStudioDurationTickText: {
        color: '#CCC',
        fontSize: fScale(11),
        fontWeight: '700',
    },
    adStudioDurationTickTextActive: {
        color: '#000',
    },
    adStudioControlChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(6),
        paddingHorizontal: scale(10),
        paddingVertical: scale(6),
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    adStudioControlText: {
        color: '#CCC',
        fontSize: fScale(11),
        fontWeight: '600',
    },
    adStudioEqualSquare: {
        flex: 1,
        aspectRatio: 1,
        backgroundColor: '#262628',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
        position: 'relative',
    },
    adStudioCornerPlus: {
        position: 'absolute',
        top: scale(12),
        left: scale(12),
        width: scale(44),
        height: scale(44),
        borderRadius: scale(22),
        backgroundColor: '#2A2A2C',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 6,
        elevation: 4,
    },
    adStudioCornerPlusGlow: {
        position: 'absolute',
        top: -scale(6),
        left: -scale(2),
        right: -scale(2),
        height: scale(28),
        borderRadius: scale(22),
    },
    // Marketing Studio: més petits que els de Motion/Kling
    adStudioCornerPlusSmall: {
        position: 'absolute',
        top: scale(10),
        left: scale(10),
        width: scale(32),
        height: scale(32),
        borderRadius: scale(16),
        backgroundColor: '#2A2A2C',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 5,
        elevation: 3,
    },
    adStudioCornerPlusSmallGlow: {
        position: 'absolute',
        top: -scale(4),
        left: -scale(2),
        right: -scale(2),
        height: scale(20),
        borderRadius: scale(16),
    },
    adStudioBottomLabel: {
        position: 'absolute',
        bottom: scale(10),
        left: scale(12),
        color: '#FFF',
        fontSize: fScale(13),
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    adStudioControlWrap: {
        position: 'relative',
    },
    adStudioControlIconBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(4),
        paddingHorizontal: scale(10),
        paddingVertical: scale(7),
        backgroundColor: 'rgba(255,255,255,0.08)',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    adStudioControlIconBtnActive: {
        backgroundColor: 'rgba(212,255,0,0.18)',
        borderColor: 'rgba(212,255,0,0.5)',
    },
    adStudioControlValue: {
        color: '#FFF',
        fontSize: fScale(10),
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    adStudioPicker: {
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: scale(6),
        minWidth: scale(78),
        backgroundColor: '#1A1A1A',
        borderRadius: scale(12),
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
        paddingVertical: scale(4),
        zIndex: 100,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
        elevation: 8,
    },
    adStudioPickerTall: {
        maxHeight: scale(150),
    },
    adStudioPickerItem: {
        paddingHorizontal: scale(14),
        paddingVertical: scale(8),
    },
    adStudioPickerText: {
        color: '#999',
        fontSize: fScale(12),
        fontWeight: '600',
    },
    adStudioPickerTextActive: {
        color: '#D4FF00',
        fontWeight: '800',
    },
    adStudioPromptRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(10),
        paddingVertical: scale(4),
    },
    adStudioPlusBtn: {
        width: scale(38),
        height: scale(38),
        borderRadius: scale(10),
        backgroundColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    adStudioPromptText: {
        flex: 1,
        color: '#FFF',
        fontSize: fScale(14),
        fontWeight: '500',
    },
    adStudioPromptPlaceholder: {
        color: '#777',
        fontWeight: '400',
    },
    adStudioSettingsBtn: {
        width: scale(38),
        height: scale(38),
        borderRadius: scale(10),
        backgroundColor: 'rgba(255,255,255,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioMiniRow: {
        flexDirection: 'row',
        gap: scale(8),
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioMiniCardWide: {
        flex: 2,
        backgroundColor: '#262628',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
    },
    adStudioMiniCardSquare: {
        flex: 1,
        backgroundColor: '#262628',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
    },
    adStudioMiniCardActive: {
        borderColor: '#D4FF00',
    },
    adStudioMiniContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(10),
        padding: scale(10),
    },
    adStudioMiniSquareContent: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: scale(8),
        gap: scale(6),
    },
    adStudioMiniIcon: {
        width: scale(34),
        height: scale(34),
        borderRadius: scale(17),
        backgroundColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    adStudioMiniIconSmall: {
        width: scale(28),
        height: scale(28),
        borderRadius: scale(14),
        backgroundColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    adStudioMiniTitle: {
        color: '#FFF',
        fontSize: fScale(12.5),
        fontWeight: '700',
    },
    adStudioMiniSubtitle: {
        color: '#888',
        fontSize: fScale(10.5),
        marginTop: 2,
    },
    adStudioMiniLabel: {
        color: '#FFF',
        fontSize: fScale(10),
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    // Nous estils — Marketing Studio cards quadrades
    adStudioVideoSquare: {
        flex: 1,
        aspectRatio: 1.1, // una mica més ample que alt, gairebé quadrada
        backgroundColor: '#262628',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adStudioVideoContent: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: scale(6),
    },
    adStudioSmallSquare: {
        flex: 1,
        aspectRatio: 1, // totalment quadrada
        backgroundColor: '#262628',
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    adStudioSquareContent: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: scale(6),
    },
    adStudioTopIconsRow: {
        position: 'absolute',
        top: scale(6),
        left: scale(6),
        right: scale(6),
        flexDirection: 'row',
        justifyContent: 'space-between',
        zIndex: 2,
    },
    adStudioCornerIcon: {
        width: scale(20),
        height: scale(20),
        borderRadius: scale(10),
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
    },
    heroSegmentBtn: {
        flex: 1,
        paddingVertical: scale(8),
        paddingHorizontal: scale(6),
        borderRadius: scale(22),
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroSegmentBtnActive: {
        backgroundColor: '#D4FF00',
    },
    heroSegmentText: {
        color: '#FFF',
        fontSize: fScale(12),
        fontWeight: '600',
    },
    heroSegmentTextActive: {
        color: '#000',
        fontWeight: '700',
    },
    // Hero Card
    heroCard: {
        height: scale(172),
        backgroundColor: '#1C1C1E',
        borderRadius: scale(24),
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#2C2C2E',
    },
    heroBackground: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#252525',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    heroContent: {
        flex: 1,
        padding: scale(16),
    },
    heroBadgeTop: {
        position: 'absolute',
        top: scale(12),
        right: scale(12),
        zIndex: 5,
    },
    heroTitleTop: {
        position: 'absolute',
        top: scale(14),
        left: scale(18),
        zIndex: 5,
    },
    howItWorksBadge: {
        alignSelf: 'flex-end',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.55)',
        paddingHorizontal: scale(10),
        paddingVertical: scale(6),
        borderRadius: scale(12),
        gap: scale(6),
    },
    howItWorksBadgeKling: {
        backgroundColor: '#D4FF00',
    },
    howItWorksBadgeText: {
        color: '#FFF',
        fontSize: fScale(12),
        fontWeight: '600',
    },
    howItWorksBadgeTextDark: {
        color: '#000',
    },
    heroTextContainer: {
        gap: scale(4),
    },
    heroTitle: {
        color: '#D4FF00', // Neon Yellow/Green
        fontSize: fScale(24),
        fontWeight: '900',
        textTransform: 'uppercase',
    },
    // Dual Input Cards — durada Kling compacta al costat de GENERAR (veure `controlsRow`)
    klingDurationDockWrap: {
        position: 'relative',
        width: scale(80),
        alignSelf: 'stretch',
        justifyContent: 'center',
        alignItems: 'stretch',
        zIndex: 200,
    },
    klingDurationPopover: {
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: scale(8),
        width: scale(100),
        height: scale(200), // Fixed height to allow scrolling
        backgroundColor: '#1C1C1E', // Darker to match input cards
        borderRadius: scale(14),
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
        zIndex: 999, // Ensure it's on top
        ...Platform.select({
            android: { elevation: 12 },
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: -4 },
                shadowOpacity: 0.35,
                shadowRadius: 10,
            },
            default: {},
        }),
    },
    klingDurationDockBtn: {
        flex: 1,
        borderRadius: scale(18),
        backgroundColor: '#1E1E1E',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: scale(8),
        gap: scale(4),
    },
    klingDurationDockValue: {
        color: '#D4FF00',
        fontSize: fScale(15),
        fontWeight: '800',
    },
    klingDurationList: {
        flex: 1,
    },
    klingDurationItem: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    klingDurationItemText: {
        color: '#666',
        fontSize: fScale(15),
        fontWeight: '600',
    },
    durationMenuItemText: {
        color: '#FFF',
        fontSize: fScale(15),
        fontWeight: '600',
    },
    durationMenuItemTextActive: {
        color: '#D4FF00',
        fontWeight: '800',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: scale(12),
        marginTop: 0,
        flexShrink: 0,
    },
    klingThumbsBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 0,
        gap: 8,
        flexShrink: 0,
    },
    klingThumbsRow: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        alignContent: 'center',
        overflow: 'hidden',
        paddingRight: 4,
    },
    klingThumb: {
        width: 42,
        height: 42,
        borderRadius: 10,
        marginRight: 8,
        borderWidth: 2,
        borderColor: 'transparent',
        overflow: 'hidden',
    },
    klingThumbSelected: {
        borderColor: '#D4FF00',
    },
    klingThumbsActions: {
        flexDirection: 'row',
        gap: 6,
    },
    thumbDeleteOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
    },
    unifiedKlingCard: {
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        padding: 16,
        width: '100%',
        borderWidth: 1,
        borderColor: '#333',
    },
    unifiedKlingTop: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        gap: 12,
    },
    unifiedKlingImageBtn: {
        width: 44,
        height: 44,
        backgroundColor: '#2C2C2E',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    imageIconPlaceholder: {
        opacity: 0.6,
    },
    unifiedKlingThumbs: {
        flex: 1,
    },
    unifiedKlingThumbContainer: {
        width: 44,
        height: 44,
        marginRight: 8,
        borderRadius: 10,
        overflow: 'hidden',
    },
    unifiedKlingThumb: {
        width: '100%',
        height: '100%',
    },
    unifiedKlingThumbDelete: {
        position: 'absolute',
        top: -2,
        right: -2,
        backgroundColor: '#FF3B30',
        width: 16,
        height: 16,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    unifiedKlingInputArea: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    unifiedKlingTextInput: {
        color: '#FFF',
        fontSize: 16,
        minHeight: 40,
        maxHeight: 100,
        textAlignVertical: 'top',
    },
    unifiedKlingSendBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#D4FF00',
        justifyContent: 'center',
        alignItems: 'center',
    },
    unifiedKlingDisclaimer: {
        color: '#666',
        fontSize: fScale(10),
        marginTop: scale(12),
        textAlign: 'center',
    },
    inputGrid: {
        flexDirection: 'row',
        gap: scale(10),
        marginBottom: scale(8),
    },
    inputCard: {
        flex: 1,
        backgroundColor: '#1B1B1D',
        borderRadius: scale(24),
        borderWidth: 2,
        borderColor: '#3A3A3C',
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
        padding: scale(12),
    },
    inputCardActive: {
        borderColor: '#D4FF00',
        backgroundColor: '#252520',
        padding: 0,
    },
    inputIconCircle: {
        width: scale(40),
        height: scale(40),
        borderRadius: scale(20),
        backgroundColor: '#202022',
        borderWidth: 1.5,
        borderColor: '#333335',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: scale(6),
    },
    inputIconContainer: {
        width: scale(44),
        height: scale(44),
        borderRadius: scale(22),
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: scale(2),
    },
    inputIconContainerActive: {
        backgroundColor: '#D4FF00',
    },
    promptCardContent: {
        flex: 1,
        alignSelf: 'stretch',
        width: '100%',
    },
    promptCardTextBox: {
        flex: 1,
        alignSelf: 'stretch',
        width: '100%',
        paddingVertical: scale(12),
        paddingLeft: scale(6),
        paddingRight: scale(12),
        alignItems: 'flex-start',
    },
    inputLabel: {
        color: '#FFF',
        fontSize: fScale(15),
        fontWeight: '500',
        textAlign: 'center',
    },
    inputLabelActive: {
        color: '#FFF',
    },
    inputDescription: {
        color: '#555',
        fontSize: fScale(11),
        fontWeight: '500',
        textAlign: 'center',
        paddingHorizontal: scale(4),
    },
    inputDescriptionActive: {
        color: '#888',
    },
    cardImageFill: {
        ...StyleSheet.absoluteFillObject,
        width: '100%',
        height: '100%',
    },
    mediaPreviewContainer: {
        alignItems: 'center',
        gap: scale(8),
    },
    videoBadgeOverlay: {
        position: 'absolute',
        bottom: scale(12),
        left: scale(12),
        right: scale(12),
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardDeleteBtn: {
        backgroundColor: 'rgba(0,0,0,0.5)',
        width: scale(28),
        height: scale(28),
        borderRadius: scale(14),
        justifyContent: 'center',
        alignItems: 'center',
    },
    actionBtnTop: {
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: scale(32),
        height: scale(32),
        borderRadius: scale(16),
        justifyContent: 'center',
        alignItems: 'center',
    },
    videoBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 255, 0, 0.9)',
        paddingHorizontal: scale(10),
        paddingVertical: scale(6),
        borderRadius: scale(12),
        gap: scale(4),
    },
    videoDurationText: {
        color: '#000',
        fontWeight: 'bold',
        fontSize: fScale(13),
    },
    fileSelectedText: {
        color: '#FFF',
        fontSize: fScale(12),
        fontWeight: '500',
    },
    // Bottom Controls
    bottomSection: {
        gap: scale(6),
        marginTop: 0,
        overflow: 'visible',
    },
    costText: {
        textAlign: 'right', // Kept but unused or removed
        fontSize: fScale(12),
        fontWeight: '600',
        color: '#666',
        display: 'none', // Hide old element if style reused
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: scale(10),
        height: scale(66),
        marginBottom: scale(8),
        zIndex: 100,
    },
    generateButton: {
        flex: 1,
        backgroundColor: '#D4FF00',
        borderRadius: scale(18),
        justifyContent: 'center',
        alignItems: 'center',
        shadowOpacity: 0,
        elevation: 0,
    },
    generateButtonDisabled: {
        backgroundColor: '#1E1E1E',
        shadowOpacity: 0,
        elevation: 0,
        borderColor: '#2A2A2A',
        borderWidth: 1,
    },
    generateButtonText: {
        color: '#050505',
        fontWeight: '900',
        letterSpacing: 2.5,
        marginBottom: 1,
    },
    generateButtonCost: {
        color: '#3F403F',
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    adValidationTinyText: {
        color: '#FF6B6B',
        fontSize: 9,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 4,
        opacity: 0.9,
    },
    addInfluencerText: {
        color: '#666',
        fontSize: 14,
        fontWeight: '600',
    },
    accuracyLegal: {
        color: '#777',
        fontSize: fScale(8),
        lineHeight: 10,
        textAlign: 'center',
        width: '100%',
        marginTop: 6,
        marginBottom: 0,
        paddingHorizontal: 10,
    },
    soundToggle: {
        width: 54,
        alignSelf: 'stretch',
        backgroundColor: '#1E1E1E',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    soundSlash: {
        position: 'absolute',
        top: '50%',
        left: -2,
        right: -2,
        height: 1.5,
        backgroundColor: '#888',
        transform: [{ rotate: '-45deg' }],
        opacity: 0.85,
    },
    promptComposer: {
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#555',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 20,
        marginBottom: 0,
        width: '100%',
    },
    promptComposerKling3: {
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#555',
        marginBottom: scale(8),
        width: '100%',
        paddingHorizontal: 22,
        paddingTop: 8,
        paddingBottom: 8,
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    promptComposerBottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        width: '100%',
    },
    rapidoPill: {
        backgroundColor: '#333',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    rapidoPillText: {
        color: '#A0A0A0',
        fontSize: 13,
        fontWeight: '600',
    },
    iconBtn: {
        padding: 4,
    },
    promptComposerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        width: '100%',
    },
    promptComposerInput: {
        flex: 1,
        color: '#FFF',
        fontSize: 16,
        lineHeight: 22,
        minHeight: 44,
        maxHeight: 120,
        paddingHorizontal: 0,
        paddingTop: Platform.OS === 'ios' ? 8 : 4,
        paddingBottom: 0,
        textAlign: 'left',
        textAlignVertical: 'center',
    },
    promptComposerActions: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    promptComposerSendBtn: {
        backgroundColor: '#D4FF00',
        borderRadius: 22,
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
    },
    promptComposerImageBtn: {
        width: 44,
        height: 44,
        backgroundColor: '#2C2C2E',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardPromptText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '500',
        textAlign: 'left',
        alignSelf: 'stretch',
        width: '100%',
    },
    okButton: {
        backgroundColor: '#D4FF00',
        borderRadius: 20,
        paddingHorizontal: 16,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    okButtonText: {
        color: '#000',
        fontSize: 14,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    klingHowItWorks: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
        marginLeft: 4,
    },
    klingHowItWorksText: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '500',
        opacity: 0.8,
    },
});


const modalStyles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.6)",
        justifyContent: "flex-end",
    },
    sheet: {
        backgroundColor: "#1A1A1C",
        borderTopLeftRadius: scale(22),
        borderTopRightRadius: scale(22),
        paddingHorizontal: scale(18),
        paddingTop: scale(16),
        paddingBottom: scale(32),
        borderTopWidth: 1,
        borderColor: "#2A2A2A",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: scale(4),
    },
    title: {
        color: "#FFF",
        fontSize: fScale(18),
        fontWeight: "800",
        letterSpacing: -0.3,
    },
    closeBtn: {
        width: scale(32),
        height: scale(32),
        borderRadius: scale(16),
        backgroundColor: "rgba(255,255,255,0.08)",
        alignItems: "center",
        justifyContent: "center",
    },
    subtitle: {
        color: "#999",
        fontSize: fScale(12),
        marginTop: scale(2),
        marginBottom: scale(10),
        lineHeight: scale(18),
    },
    draftThumb: {
        width: scale(72),
        height: scale(72),
        borderRadius: scale(12),
        overflow: "hidden",
        backgroundColor: "#262628",
        position: "relative",
    },
    draftRemove: {
        position: "absolute",
        top: scale(4),
        right: scale(4),
        width: scale(20),
        height: scale(20),
        borderRadius: scale(10),
        backgroundColor: "rgba(0,0,0,0.75)",
        alignItems: "center",
        justifyContent: "center",
    },
    uploadZone: {
        borderWidth: 1.5,
        borderColor: "#2A2A2A",
        borderStyle: "dashed",
        borderRadius: scale(14),
        paddingVertical: scale(16),
        alignItems: "center",
        justifyContent: "center",
        gap: scale(6),
        marginBottom: scale(10),
    },
    uploadText: {
        color: "#CCC",
        fontSize: fScale(13),
        fontWeight: "600",
    },
    nameInput: {
        backgroundColor: "#222",
        borderRadius: scale(12),
        paddingHorizontal: scale(14),
        paddingVertical: scale(12),
        color: "#FFF",
        fontSize: fScale(14),
        borderWidth: 1,
        borderColor: "#2A2A2A",
        marginBottom: scale(14),
    },
    cta: {
        backgroundColor: "#D4FF00",
        borderRadius: scale(14),
        paddingVertical: scale(14),
        alignItems: "center",
    },
    ctaDisabled: {
        backgroundColor: "#2A2A2A",
    },
    ctaText: {
        color: "#000",
        fontSize: fScale(15),
        fontWeight: "800",
    },
    savedTitle: {
        color: "#CCC",
        fontSize: fScale(12),
        fontWeight: "700",
        letterSpacing: 0.5,
        marginTop: scale(18),
        marginBottom: scale(10),
        textTransform: "uppercase",
    },
    savedItem: {
        alignItems: "center",
        gap: scale(6),
    },
    savedImg: {
        width: scale(74),
        height: scale(74),
        borderRadius: scale(12),
        backgroundColor: "#262628",
    },
    savedName: {
        color: "#FFF",
        fontSize: fScale(11),
        fontWeight: "600",
        maxWidth: scale(74),
    },
});

