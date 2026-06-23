import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Dimensions,
    TouchableOpacity,
    Image,
    SafeAreaView,
    Animated,
    Easing,
    StatusBar,
    ScrollView,
    Platform,
    Modal,
    useWindowDimensions,
    type NativeSyntheticEvent,
    type NativeScrollEvent,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Video, ResizeMode } from 'expo-av';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../lib/store';
import {
    PAYWALL_HERO_VIDEOS,
    useHeroVideoCarousel,
    PAYWALL_HERO_NAV_PAD,
    HERO_PAYWALL_DOTS_LEFT_NUDGE,
    getPaywallHeroLayout,
} from '../lib/heroLoginVideos';
import { setPaywallHeroResume } from '../lib/paywallHeroResume';
import GlowLoader from '../components/ui/GlowLoader';
import { Video as VideoIcon, Sparkles, Megaphone, Plus, RectangleHorizontal, Gem, Clock } from 'lucide-react-native';

const { width, height } = Dimensions.get('window');

/** Mateix padding horitzontal que la paywall / trial (pricing.tsx). */
const PAYWALL_PAD_MI = 24;

/** Pantalla negra «Ahora te toca a ti»: lectura ~1,3 s (més entrada/sortida). */
const MOTION_INTRO_TITLE_FADE_IN_MS = 120;
const MOTION_INTRO_TITLE_HOLD_MS = 1300;
const MOTION_INTRO_TITLE_FADE_OUT_MS = 120;
const MOTION_INTRO_SCREEN_FADE_IN_MS = 620;

/** Cierre «Ya has creado tu primer vídeo» → paywall: fundido suave antes de `replace`. */
const CLOSURE_TO_PRICING_FADE_OUT_MS = 580;

/** Márgenes mínimos y tarjetas grandes (misma geometría en personaje y movimiento). */
const SELECTION_GRID_H_PAD = 8;
const SELECTION_GRID_GAP = 8;
const SELECTION_CARD_WIDTH = (width - 2 * SELECTION_GRID_H_PAD - SELECTION_GRID_GAP) / 2;

// --- ASSETS ---
const ASSETS = {
    personas: [
        { id: 1, name: 'Chico negro', image: require('../assets/videos/Reply/persona1.jpg') },
        { id: 2, name: 'Chica', image: require('../assets/videos/Reply/persona2.png') },
        { id: 3, name: 'Chico blanco', image: require('../assets/videos/Reply/persona3.png') },
    ],
    motions: [
        { id: 1, video: require('../assets/videos/Reply/base_motion_1.mp4') },
        { id: 2, video: require('../assets/videos/Reply/base_motion_2.mp4') },
        { id: 3, video: require('../assets/videos/Reply/base_motion_3.mp4') },
    ],
    motionResults: {
        '1_1': require('../assets/videos/Reply/motion_1_1.mp4'),
        '1_2': require('../assets/videos/Reply/motion_1_2.mp4'),
        '1_3': require('../assets/videos/Reply/motion_1_3.mp4'),
        '2_1': require('../assets/videos/Reply/Motion1.2(1).mp4'),
        '2_2': require('../assets/videos/Reply/motion_2_2.mp4'),
        '2_3': require('../assets/videos/Reply/motion_2_3.mp4'),
        '3_1': require('../assets/videos/Reply/motion_3_1.mp4'),
        '3_2': require('../assets/videos/Reply/motion_3_2.mp4'),
        '3_3': require('../assets/videos/Reply/motion_3_3.mp4'),
    },
    // Clau Kling: Z_X = prompt_personatge (segons flux definit)
    klingResults: {
        '1_1': require('../assets/videos/Reply/kling_1_1.mp4'),
        '1_2': require('../assets/videos/Reply/kling_1_2.mp4'),
        '2_1': require('../assets/videos/Reply/kling_2_1.mp4'),
        '2_2': require('../assets/videos/Reply/kling_2_2.mp4'),
        '3_1': require('../assets/videos/Reply/kling_3_1.mp4'),
        '3_2': require('../assets/videos/Reply/kling_3_2.mp4'),
    }
};

const MOTION_DECISION_TREE: Record<number, Partial<Record<number, keyof typeof ASSETS.motionResults>>> = {
    1: { 1: '1_1', 2: '1_2', 3: '1_3' },
    2: { 1: '2_1', 2: '2_2', 3: '2_3' },
    3: { 1: '3_1', 2: '3_2', 3: '3_3' },
};

const KLING_DECISION_TREE: Record<number, Partial<Record<number, keyof typeof ASSETS.klingResults>>> = {
    1: { 1: '1_2', 2: '1_1' },
    2: { 1: '2_1', 2: '2_2' },
    3: { 1: '3_1', 2: '3_2' },
};

/** Opcions de demo per al picker de la pràctica de Marketing Studio. */
const MARKETING_PICKER_VIDEOS = [
    require('../assets/videos/video.mp4'),
];
const MARKETING_PICKER_PRODUCTS = [
    require('../assets/videos/producte.png'),
];
const MARKETING_PICKER_AVATAR = require('../assets/videos/avatar.heic');
/** Prompt prefilled que es mostra a l'usuari sense que hagi d'escriure res. */
const MARKETING_PROMPT_PREFILLED =
    'Recrea el vídeo de referencia cambiando el personaje por mi avatar y vestido con mi producto, la camiseta del Espanyol vintage.';

const KLING_PROMPTS: Record<number, { title: string, text: string }[]> = {
    1: [
        { title: 'Flexiones', text: 'El chico de la imagen, fiel a su aspecto original, pasa de estar de pie a posición de plancha y hace 2 flexiones seguidas con movimiento fluido. Se levanta con energía y marca el bíceps con actitud segura. Plano medio, estilo realista y continuo.' },
        { title: 'Culturista', text: 'El chico se coloca de pie mirando a cámara y posa como culturista, marcando músculos con seguridad y actitud orgullosa. Movimiento natural, iluminación realista y estilo cinematográfico.' }
    ],
    2: [
        { title: 'Levitación', text: 'La chica chasquea los dedos y empieza a flotar en el aire durante unos segundos, mirando alrededor sorprendida. Luego cae de pie suavemente al suelo. Movimiento fluido y realista.' },
        { title: 'Bebiendo', text: 'La chica se gira, coge una botella, la abre y bebe de forma natural. Movimientos creíbles, expresiones realistas y estilo como grabación real.' }
    ],
    3: [
        { title: 'Frustración', text: 'El chico mira al frente con tensión, se frustra, se lleva las manos a la cabeza y golpea la mesa con fuerza. Expresiones faciales claras y movimientos naturales y realistas.' },
        { title: 'Despedida', text: 'El chico mira a cámara y dice: ‘Bueno chicos, hasta aquí el vídeo, nos vemos en el próximo’. Habla claro, natural y como despedida de YouTube.' }
    ]
};

// --- COMPONENTS ---


export default function TutorialScreen() {
    const router = useRouter();
    const [phase, setPhase] = useState<
        | 'walkthrough'
        | 'motion_intro_title'
        | 'motion_intro'
        | 'motion_person'
        | 'motion_move'
        | 'motion_gen'
        | 'motion_result'
        | 'kling_intro'
        | 'kling_prompt'
        | 'kling_gen'
        | 'kling_result'
        | 'marketing_intro'
        | 'marketing_practice'
        | 'marketing_gen'
        | 'marketing_result'
        | 'closure'
    >('walkthrough');
    const [walkthroughStep, setWalkthroughStep] = useState(0);

    // Selection state
    const [selectedPerson, setSelectedPerson] = useState<number | null>(null); // X
    const [selectedMotion, setSelectedMotion] = useState<number | null>(null); // Y
    const [selectedPrompt, setSelectedPrompt] = useState<number | null>(null); // Z

    // Marketing Studio practice state
    const [mkVideoIdx, setMkVideoIdx] = useState<number | null>(null);
    const [mkProductIdx, setMkProductIdx] = useState<number | null>(null);
    const [mkAvatarSelected, setMkAvatarSelected] = useState<boolean>(false);
    const [mkPicker, setMkPicker] = useState<'video' | 'product' | 'avatar' | null>(null);
    const [mkPromptViewed, setMkPromptViewed] = useState<boolean>(false);

    const fadeAnim = useRef(new Animated.Value(1)).current;
    const klingGenerateBtnOpacity = useRef(new Animated.Value(0)).current;
    const miCtaOpacity = useRef(new Animated.Value(0.34)).current;
    const navigatingToPricingRef = useRef(false);

    /** Pràctica 2 (Kling) vista al lliscar horitzontalment → botó «Empieza la práctica» ple. */
    const [motionIntroKlingRead, setMotionIntroKlingRead] = useState(false);
    const [miIntroPage, setMiIntroPage] = useState(0);
    const [miIntroBodyH, setMiIntroBodyH] = useState(0);

    /** Mateixa UI que `generating.tsx`: GlowLoader amb progrés simulat durant la pràctica. */
    const [genProgress, setGenProgress] = useState(0);
    const [genSeconds, setGenSeconds] = useState(0);

    const insets = useSafeAreaInsets();
    const { width: screenW, height: windowH } = useWindowDimensions();
    const {
        heroVideoIndex,
        heroVideoProgress,
        heroVideoFade,
        heroVideoRef,
        jumpToHeroVideo,
        handleHeroVideoStatus,
        handleHeroVideoLoad,
    } = useHeroVideoCarousel(PAYWALL_HERO_VIDEOS);

    const navigateToPricingWithFade = useCallback(async () => {
        if (navigatingToPricingRef.current) return;
        navigatingToPricingRef.current = true;
        try {
            const status = await heroVideoRef.current?.getStatusAsync();
            const pos = status?.isLoaded ? (status.positionMillis ?? 0) : 0;
            setPaywallHeroResume({ index: heroVideoIndex, positionMillis: pos });
        } catch {
            setPaywallHeroResume({ index: heroVideoIndex, positionMillis: 0 });
        }
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: CLOSURE_TO_PRICING_FADE_OUT_MS,
            easing: Easing.bezier(0.33, 0, 0.2, 1),
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (!finished) return;
            useStore.getState().setPendingOnboardingReturn(false);
            router.replace({ pathname: '/pricing', params: { fromTutorial: '1' } });
        });
    }, [heroVideoIndex, router, fadeAnim]);

    const handleClosureGoToPricing = navigateToPricingWithFade;

    useEffect(() => {
        if (phase !== 'motion_gen' && phase !== 'kling_gen' && phase !== 'marketing_gen') {
            setGenProgress(0);
            setGenSeconds(0);
            return;
        }
        const durationMs = phase === 'motion_gen' ? 9000 : phase === 'kling_gen' ? 7000 : 5000;
        const t0 = Date.now();
        const tick = () => {
            const elapsed = Date.now() - t0;
            setGenSeconds(Math.floor(elapsed / 1000));
            setGenProgress(Math.min(100, Math.floor((elapsed / durationMs) * 100)));
        };
        tick();
        const id = setInterval(tick, 100);
        return () => clearInterval(id);
    }, [phase]);

    /** Fade-in rápido del botón “Generar vídeo” al elegir una escena (Describe la escena). */
    useEffect(() => {
        if (phase !== 'kling_prompt') return;
        if (!selectedPrompt) {
            klingGenerateBtnOpacity.setValue(0);
            return;
        }
        Animated.timing(klingGenerateBtnOpacity, {
            toValue: 1,
            duration: 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [phase, selectedPrompt]);

    useEffect(() => {
        if (phase !== 'motion_intro') return;
        setMotionIntroKlingRead(false);
        setMiIntroPage(0);
        miCtaOpacity.setValue(0.34);
    }, [phase, miCtaOpacity]);

    useEffect(() => {
        if (!motionIntroKlingRead) return;
        Animated.timing(miCtaOpacity, {
            toValue: 1,
            duration: 480,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [motionIntroKlingRead, miCtaOpacity]);

    const onMotionIntroScrollEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { contentOffset, layoutMeasurement } = e.nativeEvent;
        const w = layoutMeasurement.width;
        if (w < 1) return;
        const page = Math.round(contentOffset.x / w);
        setMiIntroPage(page);
        // Habilita el CTA quan l'usuari ha llegit la última pràctica (Marketing Studio, pàgina 2).
        if (page >= 2) setMotionIntroKlingRead(true);
    }, []);

    const transitionTo = (nextPhase: typeof phase) => {
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 320,
            easing: Easing.bezier(0.4, 0, 0.2, 1),
            useNativeDriver: true,
        }).start(() => {
            setPhase(nextPhase);
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 420,
                easing: Easing.bezier(0.33, 0, 0.2, 1),
                useNativeDriver: true,
            }).start();
        });
    };

    /** Després del títol animat: pantalla de passos amb fade-in suau (sense `transitionTo` doble). */
    const goToMotionIntroAfterTitle = useCallback(() => {
        setPhase('motion_intro');
        fadeAnim.setValue(0);
        requestAnimationFrame(() => {
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: MOTION_INTRO_SCREEN_FADE_IN_MS,
                easing: Easing.bezier(0.33, 0, 0.2, 1),
                useNativeDriver: true,
            }).start();
        });
    }, [fadeAnim]);

    const walkthroughSlides = [
        {
            step: '1.',
            body: 'Generar vídeos en 2 clicks.',
            image: require('../assets/images/tutorial_step_1.png'),
        },
        {
            step: '2.',
            body: 'Generar y editar imágenes en 2 clicks.',
            image: require('../assets/images/tutorial_step_2.png'),
        },
        {
            step: '3.',
            body: 'Obtén prompts e indicaciones\nprecisas con el agente IA',
            image: require('../assets/images/tutorial_step_3.png'),
        },
    ];

    const renderHeader = (title: string, step?: string) => (
        <View style={s.header}>
            {step && <Text style={s.stepText}>{step}</Text>}
            <Text style={s.phaseTitle}>{title}</Text>
        </View>
    );

    /** 3 ítems en 2 columnes / 2 files (la darrera cel·la pot quedar buida) */
    const renderTwoColumnMediaGrid = (
        items: React.ReactNode[],
    ) => (
        <View style={s.mediaGridFill}>
            <View style={s.mediaRow}>
                {items[0]}
                {items[1]}
            </View>
            <View style={s.mediaRow}>
                {items[2]}
                {items[3] ?? <View style={s.mediaCellSpacer} />}
            </View>
        </View>
    );

    // --- PHASE RENDERS ---

    const renderWalkthrough = () => (
        <View style={s.container}>
            <View style={s.walkthroughInner}>
                <Text style={s.wtTopTitle}>Esto es lo que podrás hacer en Reply</Text>

                <View style={s.wtPhoneStage}>
                    <View style={s.wtDeviceWrap}>
                        <View style={s.wtPhoneShell}>
                            <View style={s.wtPhoneNotch} />
                            <Image
                                source={walkthroughSlides[walkthroughStep].image}
                                style={s.wtPhoneScreen}
                                resizeMode="cover"
                            />
                        </View>
                    </View>
                    <View style={s.wtOverlayCopy} pointerEvents="none">
                        <Text style={s.wtOverlayStep}>{walkthroughSlides[walkthroughStep].step}</Text>
                        <Text style={s.wtOverlayBody}>{walkthroughSlides[walkthroughStep].body}</Text>
                    </View>
                </View>

                <View style={s.wtDotsRow}>
                    {walkthroughSlides.map((_, idx) => (
                        <View key={`wt-dot-${idx}`} style={[s.wtDot, idx === walkthroughStep && s.wtDotActive]} />
                    ))}
                </View>

                <TouchableOpacity
                    style={s.wtBtn}
                    onPress={() => {
                        if (walkthroughStep < walkthroughSlides.length - 1) {
                            setWalkthroughStep(walkthroughStep + 1);
                        } else {
                            transitionTo('motion_intro_title');
                        }
                    }}
                >
                    <Text style={s.wtBtnText}>Siguiente</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderMotionIntroTitle = () => (
        <MotionIntroTitleScreen
            topInset={insets.top}
            bottomInset={insets.bottom}
            onComplete={goToMotionIntroAfterTitle}
        />
    );

    const renderMotionIntro = () => {
        const pageMinH = miIntroBodyH > 0 ? miIntroBodyH : windowH * 0.58;
        const motionBlock = (
            <View style={s.miTimelineVl}>
                <View style={s.miStepRow}>
                    <View style={s.miStepLeft}>
                        <View style={[s.miDot, s.miDotActive]}>
                            <VideoIcon color="#0A0A0A" size={24} strokeWidth={2.4} />
                        </View>
                    </View>
                    <View style={s.miStepRight}>
                        <Text style={s.miStepEyebrow}>Práctica 1</Text>
                        <Text style={s.miStepLabel}>Motion control</Text>
                        <View style={s.miSubList}>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>1</Text>
                                <Text style={s.miSubItalic}>Elige una imagen</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>2</Text>
                                <Text style={s.miSubItalic}>Dale movimiento con un vídeo</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>3</Text>
                                <Text style={s.miSubItalic}>Obtén el resultado</Text>
                            </View>
                        </View>
                    </View>
                </View>
            </View>
        );
        const klingBlock = (
            <View style={s.miTimelineVl}>
                <View style={s.miStepRow}>
                    <View style={s.miStepLeft}>
                        <View style={[s.miDot, s.miDotMuted]}>
                            <Sparkles color="#FFF" size={22} strokeWidth={2.2} />
                        </View>
                    </View>
                    <View style={s.miStepRight}>
                        <Text style={s.miStepEyebrow}>Práctica 2</Text>
                        <Text style={s.miStepLabel}>Kling 3.0</Text>
                        <View style={s.miSubList}>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>1</Text>
                                <Text style={s.miSubItalic}>Con tu personaje, elige una escena</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>2</Text>
                                <Text style={s.miSubItalic}>Genera el vídeo</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>3</Text>
                                <Text style={s.miSubItalic}>Obtén el resultado</Text>
                            </View>
                        </View>
                    </View>
                </View>
            </View>
        );
        const marketingBlock = (
            <View style={s.miTimelineVl}>
                <View style={s.miStepRow}>
                    <View style={s.miStepLeft}>
                        <View style={[s.miDot, s.miDotMuted]}>
                            <Megaphone color="#FFF" size={22} strokeWidth={2.2} />
                        </View>
                    </View>
                    <View style={s.miStepRight}>
                        <Text style={s.miStepEyebrow}>Práctica 3</Text>
                        <Text style={s.miStepLabel}>Marketing Studio</Text>
                        <View style={s.miSubList}>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>1</Text>
                                <Text style={s.miSubItalic}>Añade un vídeo de referencia, tu producto y/o avatar</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>2</Text>
                                <Text style={s.miSubItalic}>Describe el anuncio y los cambios que quieres</Text>
                            </View>
                            <View style={s.miSubRow}>
                                <Text style={s.miSubIndex}>3</Text>
                                <Text style={s.miSubItalic}>Obtén un vídeo profesional de máxima calidad</Text>
                            </View>
                        </View>
                    </View>
                </View>
            </View>
        );
        const renderSingleIntro = (block: React.ReactNode, onStart: () => void) => (
            <View style={s.miMotionIntroRoot}>
                <View style={[s.miWrap, { paddingTop: insets.top + 4 }]}>
                    <View style={s.miIntroBody} onLayout={(e) => setMiIntroBodyH(e.nativeEvent.layout.height)}>
                        <View style={[s.miScrollPage, { width: screenW, minHeight: pageMinH }]}>
                            <View style={s.miScrollPageCenter}>
                                <View style={s.miPracticeSheet}>{block}</View>
                            </View>
                        </View>
                    </View>

                    <View style={[s.miFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                        <TouchableOpacity
                            style={s.miCtaBtn}
                            onPress={onStart}
                            activeOpacity={0.88}
                        >
                            <Text style={s.miCtaBtnText}>Empieza la práctica</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        );

        if (phase === 'motion_intro') {
            return renderSingleIntro(motionBlock, () => transitionTo('motion_person'));
        }
        if (phase === 'kling_intro') {
            return renderSingleIntro(klingBlock, () => transitionTo('kling_prompt'));
        }
        if (phase === 'marketing_intro') {
            return renderSingleIntro(marketingBlock, () => transitionTo('marketing_practice'));
        }
        return null;
    };

    const renderMotionPerson = () => {
        const persons = [
            { id: 1, label: 'Agus', image: ASSETS.personas[0].image },
            { id: 2, label: 'Lissy', image: ASSETS.personas[1].image },
            { id: 3, label: 'Leo', image: ASSETS.personas[2].image },
        ];

        const renderPersonCard = (p: { id: number; label: string; image: any }) => (
            <TouchableOpacity
                key={p.id}
                style={s.selectionCardWrap}
                onPress={() => {
                    setSelectedPerson(p.id);
                    setSelectedMotion(null);
                    setSelectedPrompt(null);
                    transitionTo('motion_move');
                }}
                activeOpacity={0.9}
            >
                <View style={[s.selectionCard, selectedPerson === p.id && s.selectedCard]}>
                    <Image source={p.image} style={s.mediaImageFill} resizeMode="cover" />
                </View>
                <Text style={s.selectionName}>{p.label}</Text>
            </TouchableOpacity>
        );

        return (
            <View style={[s.container, s.selectionScreenOuter]}>
                <SafeAreaView style={s.flex}>
                    {renderHeader('Elige un personaje')}
                    <ScrollView
                        contentContainerStyle={s.selectionScrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={s.selectionTopRow}>
                            {renderPersonCard(persons[0])}
                            {renderPersonCard(persons[1])}
                        </View>
                        <View style={s.selectionBottomRow}>
                            {renderPersonCard(persons[2])}
                        </View>
                    </ScrollView>
                </SafeAreaView>
            </View>
        );
    };

    const renderMotionMove = () => {
        /** Orden fijo: arriba izq = posing, arriba der = dancing, abajo = singing (base_motion_1..3). */
        const availableMotions = selectedPerson ? (MOTION_DECISION_TREE[selectedPerson] ?? {}) : {};
        const motions = [
            { id: 1, label: 'posing', video: ASSETS.motions[0].video, enabled: Boolean(availableMotions[1]) },
            { id: 2, label: 'dancing', video: ASSETS.motions[1].video, enabled: Boolean(availableMotions[2]) },
            { id: 3, label: 'singing', video: ASSETS.motions[2].video, enabled: Boolean(availableMotions[3]) },
        ];

        const renderMotionCard = (m: { id: number; label: string; video: any; enabled: boolean }) => (
            <TouchableOpacity
                key={m.id}
                style={s.selectionCardWrap}
                onPress={() => {
                    if (!m.enabled) return;
                    setSelectedMotion(m.id);
                    transitionTo('motion_gen');
                    setTimeout(() => transitionTo('motion_result'), 9200);
                }}
                disabled={!m.enabled}
                activeOpacity={0.9}
            >
                <View style={[s.selectionCard, selectedMotion === m.id && s.selectedCard, !m.enabled && s.disabledCard]}>
                    <MotionPane video={m.video} />
                </View>
                <Text style={s.selectionName}>{m.label}</Text>
            </TouchableOpacity>
        );

        return (
            <View style={[s.container, s.selectionScreenOuter]}>
                <SafeAreaView style={s.flex}>
                    {renderHeader('Elige un movimiento')}
                    <ScrollView
                        contentContainerStyle={s.selectionScrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={s.selectionTopRow}>
                            {renderMotionCard(motions[0])}
                            {renderMotionCard(motions[1])}
                        </View>
                        <View style={s.selectionBottomRow}>
                            {renderMotionCard(motions[2])}
                        </View>
                    </ScrollView>
                </SafeAreaView>
            </View>
        );
    };

    const renderMotionResult = () => {
        const personId = selectedPerson ?? 1;
        const selectedTree = MOTION_DECISION_TREE[personId] ?? MOTION_DECISION_TREE[1];
        const firstAvailableMotionId = Number(Object.keys(selectedTree)[0] ?? 1);
        const motionId = selectedMotion ?? firstAvailableMotionId;
        const videoKey = selectedTree[motionId] ?? selectedTree[firstAvailableMotionId] ?? '1_1';
        const videoUri = ASSETS.motionResults[videoKey];

        return (
            <View style={s.container}>
                <SafeAreaView style={s.flex}>
                    <View style={s.resultLowerStack}>
                        <ResultPlayer video={videoUri} />
                        <View style={s.explainer}>
                            <Text style={s.explainerTitle}>Resultado de Motion Control</Text>
                            <Text style={s.explainerText}>Tu imagen ahora tiene movimiento realista y fluido.</Text>
                        </View>
                    </View>
                    <TouchableOpacity style={s.resultContinueBtn} onPress={() => transitionTo('kling_intro')}>
                        <Text style={s.resultContinueBtnText}>Continuar</Text>
                    </TouchableOpacity>
                </SafeAreaView>
            </View>
        );
    };

    const renderKlingPrompt = () => {
        const personPrompts = KLING_PROMPTS[selectedPerson || 1];
        const selectedPersonAsset = ASSETS.personas.find((p) => p.id === (selectedPerson || 1));
        const klingPersonId = selectedPerson ?? 1;
        /**
         * Ancho y ratio de foto en «Describe la escena»:
         * - Leo (3) y Lissy (2): medida base.
         * - Agus (1): frases más largas → foto más baja y un poco menos alta para que las dos tarjetas quepan y el scroll no recorte.
         */
        const klingBaseThumbW = Math.min(Math.round(screenW * 0.58), 230);
        const isAgusKling = klingPersonId === 1;
        const klingThumbW = isAgusKling
            ? Math.max(118, Math.round(klingBaseThumbW * 0.84))
            : klingBaseThumbW;
        /** width/height; 4/5 = alto clásico; Agus: ligeramente menos alto que 4/5 para las frases largas. */
        const klingThumbAspect = isAgusKling ? 4 / 4.62 : 4 / 5;
        return (
            <View style={s.container}>
                <View style={[s.flex, { paddingTop: insets.top }]}>
                    <View style={s.klingPromptHeader}>
                        <Text style={s.phaseTitle}>Describe la escena</Text>
                    </View>
                    <ScrollView
                        style={s.klingPromptScroll}
                        contentContainerStyle={[
                            s.klingPromptScrollContent,
                            isAgusKling && s.klingPromptScrollContentAgus,
                        ]}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={s.workingImageWrap}>
                            {selectedPersonAsset ? (
                                <View
                                    style={[
                                        s.workingImageCard,
                                        {
                                            width: klingThumbW,
                                            maxWidth: klingThumbW,
                                            aspectRatio: klingThumbAspect,
                                        },
                                    ]}
                                >
                                    <Image source={selectedPersonAsset.image} style={s.workingImage} resizeMode="cover" />
                                </View>
                            ) : null}
                            <Text style={s.workingImageTitle}>TU PERSONAJE</Text>
                        </View>
                        <View style={isAgusKling ? s.klingBottomAreaAgus : s.klingBottomArea}>
                            <View style={s.promptList}>
                                {personPrompts.map((p, idx) => (
                                    <TouchableOpacity
                                        key={idx}
                                        style={[s.promptCard, selectedPrompt === (idx + 1) && s.selectedCard]}
                                        onPress={() => setSelectedPrompt(idx + 1)}
                                    >
                                        <Text style={s.promptTitle}>{p.title}</Text>
                                        <Text style={s.promptText}>{p.text}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </ScrollView>
                    <View style={[s.klingFooterArea, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                        <Animated.View
                            style={{ opacity: klingGenerateBtnOpacity, width: '100%' }}
                            pointerEvents={selectedPrompt ? 'auto' : 'none'}
                        >
                            <TouchableOpacity
                                style={[s.resultContinueBtn, !selectedPrompt && s.klingGenerateBtnDisabled]}
                                disabled={!selectedPrompt}
                                onPress={() => {
                                    transitionTo('kling_gen');
                                    setTimeout(() => transitionTo('kling_result'), 7200);
                                }}
                            >
                                <Text style={s.resultContinueBtnText}>Generar vídeo</Text>
                            </TouchableOpacity>
                        </Animated.View>
                    </View>
                </View>
            </View>
        );
    };

    const renderKlingResult = () => {
        const personId = selectedPerson ?? 1;
        const selectedTree = KLING_DECISION_TREE[personId] ?? KLING_DECISION_TREE[1];
        const promptId = selectedPrompt ?? 1;
        const videoKey = selectedTree[promptId] ?? selectedTree[1] ?? '1_1';
        const videoUri = ASSETS.klingResults[videoKey];

        return (
            <View style={s.container}>
                <SafeAreaView style={s.flex}>
                    <View style={s.resultLowerStack}>
                        <ResultPlayer video={videoUri} />
                        <View style={s.explainer}>
                            <Text style={s.explainerTitle}>Resultado de Kling 3.0</Text>
                            <Text style={s.explainerText}>Listo para publicar. Calidad profesional en minutos.</Text>
                        </View>
                    </View>
                    <TouchableOpacity style={s.resultContinueBtn} onPress={() => transitionTo('marketing_intro')}>
                        <Text style={s.resultContinueBtnText}>Continuar</Text>
                    </TouchableOpacity>
                </SafeAreaView>
            </View>
        );
    };

    const renderMarketingPractice = () => {
        const personAsset = ASSETS.personas.find((p) => p.id === (selectedPerson ?? 1));
        const selectedVideoSrc = mkVideoIdx !== null ? MARKETING_PICKER_VIDEOS[mkVideoIdx] : null;
        const selectedProductSrc = mkProductIdx !== null ? MARKETING_PICKER_PRODUCTS[mkProductIdx] : null;

        // Pas a pas: video → product → avatar → prompt → generar
        const hasVideo = selectedVideoSrc !== null;
        const hasProduct = selectedProductSrc !== null;
        const hasAvatar = mkAvatarSelected;
        const currentStep = !hasVideo
            ? 1
            : !hasProduct
                ? 2
                : !hasAvatar
                    ? 3
                    : !mkPromptViewed
                        ? 4
                        : 5;
        const stepText =
            currentStep === 1 ? '1. Añade el vídeo de referencia'
            : currentStep === 2 ? '2. Añade tu producto'
            : currentStep === 3 ? '3. Añade tu avatar'
            : currentStep === 4 ? '4. Describe tu vídeo o objetivo'
            : '5. Genera tu vídeo';

        return (
            <View style={s.container}>
                <SafeAreaView style={s.flex}>
                    <View style={s.mkPracticeWrap}>
                        {/* Header */}
                        <View style={s.mkPracticeHeader}>
                            <Text style={s.mkPracticeEyebrow}>PRÁCTICA 3</Text>
                            <Text style={s.mkPracticeTitle}>Marketing Studio</Text>
                        </View>

                        {/* Indicador del pas actual */}
                        <View style={s.mkStepIndicatorWrap}>
                            <View style={s.mkStepIndicator}>
                                <Text style={s.mkStepIndicatorText}>{stepText}</Text>
                            </View>
                            <Text style={s.mkStepInstructionText}>
                                {currentStep === 1 && 'Clica la tarjeta de vídeo'}
                                {currentStep === 2 && 'Clica la tarjeta PRODUCT'}
                                {currentStep === 3 && 'Clica la tarjeta AVATAR'}
                                {currentStep === 4 && 'Clica el prompt'}
                                {currentStep === 5 && 'Clica el botón de generar'}
                            </Text>
                        </View>

                        {/* Marketing Studio big card — centrada */}
                        <View style={{ flex: 1, justifyContent: 'center' }}>
                        <View style={s.mkBigCardSquare}>
                            {/* Top: + per adjuntar */}
                            <View style={s.mkTopRow}>
                                <View style={s.mkTopPlus}>
                                    <Plus size={16} color="#FFF" strokeWidth={2.3} />
                                </View>
                            </View>

                            {/* Prompt amb text predeterminat */}
                            <TouchableOpacity
                                style={[s.mkPromptArea, currentStep === 4 && s.mkStepHighlight]}
                                activeOpacity={currentStep === 4 ? 0.7 : 1}
                                onPress={() => { if (currentStep === 4) setMkPromptViewed(true); }}
                            >
                                <Text style={s.mkPromptText} numberOfLines={2}>
                                    {MARKETING_PROMPT_PREFILLED}
                                </Text>
                            </TouchableOpacity>

                            {/* Controls: format/quality/duration (només visual) */}
                            <View style={s.mkControlsRow}>
                                <View style={s.mkIconCircle}>
                                    <RectangleHorizontal size={16} color="#CCC" />
                                </View>
                                <View style={s.mkIconCircle}>
                                    <Gem size={16} color="#CCC" />
                                </View>
                                <View style={s.mkIconCircle}>
                                    <Clock size={16} color="#CCC" />
                                </View>
                            </View>

                            {/* 3 tarjetes quadrades: VIDEO / PRODUCT / AVATAR */}
                            <View style={s.mkMiniRow}>
                                {/* VIDEO */}
                                <TouchableOpacity
                                    style={[
                                        s.mkEqualSquare,
                                        selectedVideoSrc && s.mkEqualSquareActive,
                                        currentStep === 1 && s.mkStepHighlight,
                                    ]}
                                    activeOpacity={currentStep === 1 ? 0.85 : 1}
                                    onPress={() => { if (currentStep === 1) setMkPicker('video'); }}
                                >
                                    {selectedVideoSrc ? (
                                        <Video
                                            source={selectedVideoSrc}
                                            style={StyleSheet.absoluteFill}
                                            resizeMode={ResizeMode.COVER}
                                            isLooping
                                            shouldPlay
                                            isMuted
                                        />
                                    ) : (
                                        <>
                                            <View style={s.mkCornerPlus}>
                                                <VideoIcon size={14} color="#FFF" strokeWidth={2.3} />
                                            </View>
                                            <Text style={s.mkBottomLabel}>VIDEO</Text>
                                        </>
                                    )}
                                </TouchableOpacity>

                                {/* PRODUCT */}
                                <TouchableOpacity
                                    style={[
                                        s.mkEqualSquare,
                                        selectedProductSrc && s.mkEqualSquareActive,
                                        currentStep === 2 && s.mkStepHighlight,
                                    ]}
                                    activeOpacity={currentStep === 2 ? 0.85 : 1}
                                    onPress={() => { if (currentStep === 2) setMkPicker('product'); }}
                                >
                                    {selectedProductSrc ? (
                                        <Image source={selectedProductSrc} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                                    ) : (
                                        <>
                                            <View style={s.mkCornerPlus}>
                                                <Plus size={13} color="#FFF" strokeWidth={2.3} />
                                            </View>
                                            <Text style={s.mkBottomLabel}>PRODUCT</Text>
                                        </>
                                    )}
                                </TouchableOpacity>

                                {/* AVATAR */}
                                <TouchableOpacity
                                    style={[
                                        s.mkEqualSquare,
                                        mkAvatarSelected && s.mkEqualSquareActive,
                                        currentStep === 3 && s.mkStepHighlight,
                                    ]}
                                    activeOpacity={currentStep === 3 ? 0.85 : 1}
                                    onPress={() => { if (currentStep === 3) setMkPicker('avatar'); }}
                                >
                                    {mkAvatarSelected ? (
                                        <Image source={MARKETING_PICKER_AVATAR} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                                    ) : (
                                        <>
                                            <View style={s.mkCornerPlus}>
                                                <Plus size={13} color="#FFF" strokeWidth={2.3} />
                                            </View>
                                            <Text style={s.mkBottomLabel}>AVATAR</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[
                            s.resultContinueBtn,
                            currentStep !== 5 && { opacity: 0.35 },
                            currentStep === 5 && s.mkStepHighlight,
                        ]}
                        onPress={() => {
                            if (currentStep !== 5) return;
                            transitionTo('marketing_gen');
                            setTimeout(() => transitionTo('marketing_result'), 5200);
                        }}
                        activeOpacity={currentStep === 5 ? 0.88 : 1}
                    >
                        <Text style={s.resultContinueBtnText}>Generar</Text>
                    </TouchableOpacity>
                </SafeAreaView>

                {/* Picker modal (VIDEO / PRODUCT / AVATAR) */}
                <Modal
                    visible={mkPicker !== null}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setMkPicker(null)}
                >
                    <TouchableOpacity
                        style={s.mkPickerBackdrop}
                        activeOpacity={1}
                        onPress={() => setMkPicker(null)}
                    >
                        <TouchableOpacity
                            style={s.mkPickerSheet}
                            activeOpacity={1}
                            onPress={() => {}}
                        >
                            <Text style={s.mkPickerTitle}>
                                {mkPicker === 'video' && 'Elige un vídeo de referencia'}
                                {mkPicker === 'product' && 'Elige un producto'}
                                {mkPicker === 'avatar' && 'Elige tu personaje'}
                            </Text>
                            <View style={s.mkPickerOptions}>
                                {mkPicker === 'video' && MARKETING_PICKER_VIDEOS.map((src, idx) => (
                                    <TouchableOpacity
                                        key={`mk-vid-${idx}`}
                                        style={s.mkPickerOption}
                                        activeOpacity={0.85}
                                        onPress={() => { setMkVideoIdx(idx); setMkPicker(null); }}
                                    >
                                        <Video
                                            source={src}
                                            style={StyleSheet.absoluteFill}
                                            resizeMode={ResizeMode.CONTAIN}
                                            isLooping
                                            shouldPlay
                                            isMuted
                                        />
                                    </TouchableOpacity>
                                ))}
                                {mkPicker === 'product' && MARKETING_PICKER_PRODUCTS.map((src, idx) => (
                                    <TouchableOpacity
                                        key={`mk-prod-${idx}`}
                                        style={[s.mkPickerOption, s.mkPickerOptionProduct]}
                                        activeOpacity={0.85}
                                        onPress={() => { setMkProductIdx(idx); setMkPicker(null); }}
                                    >
                                        <Image source={src} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                                    </TouchableOpacity>
                                ))}
                                {mkPicker === 'avatar' && (
                                    <TouchableOpacity
                                        style={[s.mkPickerOption, s.mkPickerOptionAvatar]}
                                        activeOpacity={0.85}
                                        onPress={() => { setMkAvatarSelected(true); setMkPicker(null); }}
                                    >
                                        <Image source={MARKETING_PICKER_AVATAR} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                                        <View style={s.mkPickerOptionLabel}>
                                            <Text style={s.mkPickerOptionLabelText}>Añadir avatar</Text>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </TouchableOpacity>
                    </TouchableOpacity>
                </Modal>
            </View>
        );
    };

    const renderMarketingResult = () => {
        return (
            <View style={s.container}>
                <SafeAreaView style={s.flex}>
                    <View style={s.resultLowerStack}>
                        <ResultPlayer video={require('../assets/videos/videoresultat.mp4')} />
                        <View style={s.explainer}>
                            <Text style={s.explainerTitle}>Resultado de Marketing Studio</Text>
                            <Text style={s.explainerText}>Tu anuncio listo para publicar en cualquier red.</Text>
                        </View>
                    </View>
                    <TouchableOpacity style={s.resultContinueBtn} onPress={() => transitionTo('closure')}>
                        <Text style={s.resultContinueBtnText}>Continuar</Text>
                    </TouchableOpacity>
                </SafeAreaView>
            </View>
        );
    };

    const renderClosure = () => {
        const { videoBlockHeight: closureHeroH } = getPaywallHeroLayout(height, insets.top);
        const closureNavPadTop = Math.max(insets.top + 4, 10);
        return (
        <View style={s.closureContainer}>
            <View style={[s.closureHeroWrap, { height: closureHeroH }]}>
                <View style={{ height: closureHeroH, width: '100%', overflow: 'hidden' }}>
                    <View style={s.closureHeroCrop}>
                        <Animated.View
                            style={[
                                s.closureHeroVideoLayer,
                                StyleSheet.absoluteFillObject,
                                { opacity: heroVideoFade },
                            ]}
                        >
                            <Video
                                key={`paywall-hero-${heroVideoIndex}`}
                                ref={heroVideoRef}
                                source={PAYWALL_HERO_VIDEOS[heroVideoIndex]}
                                style={StyleSheet.absoluteFillObject}
                                resizeMode={ResizeMode.COVER}
                                shouldPlay
                                isLooping={false}
                                isMuted
                                progressUpdateIntervalMillis={250}
                                onLoad={handleHeroVideoLoad}
                                onPlaybackStatusUpdate={handleHeroVideoStatus}
                            />
                        </Animated.View>
                    </View>
                    <LinearGradient
                        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,1)']}
                        locations={[0, 0.58, 1]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                    <View style={[s.closureHeroNavOverlay, { paddingTop: closureNavPadTop }]}>
                        <View style={s.closureHeroNavBarSlot}>
                            <View pointerEvents="none" style={s.closureHeroRestoreCenterLayer}>
                                <Text style={s.closureHeroRestorePlaceholder}>Restaurar compras</Text>
                            </View>
                            <View style={s.closureHeroNavRow}>
                                <View
                                    style={[s.closureHeroDotsLeftCluster, { marginLeft: HERO_PAYWALL_DOTS_LEFT_NUDGE }]}
                                >
                                    <View style={s.closureHeroDotsCluster}>
                                        {PAYWALL_HERO_VIDEOS.map((_, idx) => (
                                            <TouchableOpacity
                                                key={`closure-hero-dot-${idx}`}
                                                style={s.closureHeroDotHit}
                                                onPress={() => jumpToHeroVideo(idx)}
                                                activeOpacity={0.85}
                                            >
                                                <View
                                                    style={[
                                                        s.closureHeroDotTrack,
                                                        idx === heroVideoIndex && s.closureHeroDotTrackActive,
                                                    ]}
                                                >
                                                    <View
                                                        style={[
                                                            s.closureHeroDotFill,
                                                            {
                                                                width: `${Math.round((heroVideoProgress[idx] || 0) * 100)}%`,
                                                            },
                                                        ]}
                                                    />
                                                </View>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                                <View style={{ width: 44 }} />
                            </View>
                        </View>
                    </View>
                </View>
            </View>

            <View style={s.closureContent}>
                <Text style={s.closureTitle}>Ya has creado tu primer vídeo</Text>
                <Text style={s.closureMedium}>Sin experiencia. Sin esfuerzo.</Text>
                <Text style={s.closureText}>Ahora puedes crear contenido brutal para tu proyecto.</Text>

                <TouchableOpacity style={s.closureCtaBtn} onPress={handleClosureGoToPricing}>
                    <Text style={s.closureCtaText}>Empezar ahora</Text>
                </TouchableOpacity>
            </View>
        </View>
        );
    };

    return (
        <View style={s.root}>
            <StatusBar barStyle="light-content" />
            <LinearGradient colors={['#000', '#0a0a0a', '#000']} style={StyleSheet.absoluteFillObject} />

            <Animated.View style={[s.flex, { opacity: fadeAnim }]}>
                {/*
                  key=phase fuerza desmontaje al cambiar de paso. Si no, VideoView (expo-video)
                  del resultado puede dejar una capa nativa visible encima del cierre / paywall hero.
                */}
                <View key={phase} style={s.flex} collapsable={false}>
                    {phase === 'walkthrough' && renderWalkthrough()}
                    {phase === 'motion_intro_title' && renderMotionIntroTitle()}
                    {phase === 'motion_intro' && renderMotionIntro()}
                    {phase === 'kling_intro' && renderMotionIntro()}
                    {phase === 'marketing_intro' && renderMotionIntro()}
                    {phase === 'motion_person' && renderMotionPerson()}
                    {phase === 'motion_move' && renderMotionMove()}
                    {(phase === 'motion_gen' || phase === 'kling_gen' || phase === 'marketing_gen') && (
                        <View style={s.generationGlowWrap}>
                            <GlowLoader
                                progress={genProgress}
                                seconds={genSeconds}
                                type="video"
                                loadingTip={
                                    phase === 'motion_gen'
                                        ? 'Aplicando movimiento (Motion Control)…'
                                        : phase === 'kling_gen'
                                            ? 'Generando vídeo con Kling 3.0…'
                                            : 'Creando anuncio con Marketing Studio…'
                                }
                            />
                        </View>
                    )}
                    {phase === 'motion_result' && renderMotionResult()}
                    {phase === 'kling_prompt' && renderKlingPrompt()}
                    {phase === 'kling_result' && renderKlingResult()}
                    {phase === 'marketing_practice' && renderMarketingPractice()}
                    {phase === 'marketing_result' && renderMarketingResult()}
                    {phase === 'closure' && renderClosure()}
                </View>
            </Animated.View>
        </View>
    );
}

// --- SUB-COMPONENTS ---

/** Vídeo en tarjeta (mismo recorte que la foto de personaje). El toque lo maneja el padre. */
const MotionPane = ({ video }: { video: any }) => {
    const player = useVideoPlayer(video, (p) => {
        p.loop = true;
        p.muted = true;
        p.play();
    });

    return (
        <VideoView
            player={player}
            style={s.mediaVideoFill}
            contentFit="cover"
            nativeControls={false}
        />
    );
};

const ResultPlayer = ({ video }: { video: any }) => {
    const player = useVideoPlayer(video, p => {
        p.loop = true;
        p.play();
    });

    return (
        <View style={s.resultVideoContainer}>
            <VideoView
                player={player}
                style={s.flex}
                contentFit="cover"
            />
        </View>
    );
};

function MotionIntroTitleScreen({
    topInset,
    bottomInset,
    onComplete,
}: {
    topInset: number;
    bottomInset: number;
    onComplete: () => void;
}) {
    const opacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const sequence = Animated.sequence([
            Animated.timing(opacity, {
                toValue: 1,
                duration: MOTION_INTRO_TITLE_FADE_IN_MS,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.delay(MOTION_INTRO_TITLE_HOLD_MS),
            Animated.timing(opacity, {
                toValue: 0,
                duration: MOTION_INTRO_TITLE_FADE_OUT_MS,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
        ]);
        sequence.start(({ finished }) => {
            if (finished) onComplete();
        });
        return () => sequence.stop();
    }, [opacity, onComplete]);

    return (
        <View style={[s.miTitleOnlyScreen, { paddingTop: topInset + 8, paddingBottom: bottomInset + 8 }]}>
            <Animated.View style={{ opacity }}>
                <Text style={s.miTitlePlain} numberOfLines={3}>
                    Ahora te toca a ti
                </Text>
            </Animated.View>
        </View>
    );
}

// --- STYLES ---

const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000' },
    container: { flex: 1, paddingHorizontal: 20 },
    flex: { flex: 1 },
    full: { width, height },
    header: { paddingTop: 12, marginBottom: 14 },
    stepText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
    phaseTitle: { color: '#FFF', fontSize: 28, fontWeight: '800' },

    // Walkthrough
    walkthroughInner: { flex: 1, paddingTop: 46, paddingBottom: 34 },
    wtTopTitle: { color: '#FFF', fontSize: 34 / 1.2, fontWeight: '900', lineHeight: 46 / 1.2, marginBottom: 18 },
    wtPhoneStage: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        marginTop: 14,
        marginBottom: 14,
    },
    wtDeviceWrap: {
        width: width * 0.84,
        height: height * 0.64,
        marginLeft: width * 0.12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    wtPhoneShell: {
        height: '94%',
        aspectRatio: 9 / 19.5,
        borderRadius: 46,
        backgroundColor: '#0B0B0D',
        borderWidth: 1.5,
        borderColor: '#6B6B72',
        paddingHorizontal: 6,
        paddingTop: 11,
        paddingBottom: 11,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.45,
        shadowRadius: 14,
        zIndex: 2,
    },
    wtPhoneNotch: {
        position: 'absolute',
        top: 8,
        left: '33%',
        width: '34%',
        height: 11,
        borderRadius: 8,
        backgroundColor: '#060607',
        zIndex: 4,
    },
    wtPhoneScreen: {
        width: '100%',
        height: '100%',
        borderRadius: 38,
        backgroundColor: '#000',
    },
    wtOverlayCopy: {
        position: 'absolute',
        left: 0,
        top: '24%',
        width: width * 0.36,
        zIndex: 30,
    },
    wtOverlayStep: {
        color: '#FFF',
        fontSize: 58,
        fontWeight: '900',
        marginBottom: 4,
    },
    wtOverlayBody: {
        color: '#FFF',
        fontSize: 22 / 1.2,
        lineHeight: 30 / 1.2,
        fontWeight: '900',
    },
    wtDotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        marginBottom: 20,
    },
    wtDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: 'rgba(255,255,255,0.35)',
    },
    wtDotActive: {
        backgroundColor: '#FFFFFF',
    },
    wtBtn: {
        backgroundColor: '#FFF',
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
    wtBtnText: { color: '#000', fontSize: 34 / 1.5, fontWeight: '500' },

    // Motion intro — pantalla negra només títol → després pasos sense títol
    miTitleOnlyScreen: {
        flex: 1,
        backgroundColor: '#000000',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    miMotionIntroRoot: {
        flex: 1,
        backgroundColor: '#000000',
    },
    miWrap: {
        flex: 1,
        backgroundColor: '#000000',
    },
    miMainTitle: {
        color: '#FFF',
        fontWeight: '900',
        textAlign: 'center',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
    /** Cos lleuger (sense negreta), mateixa escala que el cos del walkthrough però més petit. */
    miTitlePlain: {
        color: '#FFF',
        fontSize: 14,
        lineHeight: 20,
        fontWeight: '400',
        textAlign: 'center',
        letterSpacing: 0.1,
    },
    miIntroBody: {
        flex: 1,
        minHeight: 0,
    },
    miHorizontalScroll: {
        flex: 1,
    },
    miHorizontalScrollInner: {
        flexGrow: 1,
        alignItems: 'stretch',
    },
    miScrollPage: {
        paddingHorizontal: 28,
        flexDirection: 'column',
    },
    miScrollPageCenter: {
        flex: 1,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 56,
        paddingBottom: 12,
    },
    /** Segunda slide (Kling): sin hint inferior; un poco más abajo para centrar mejor en pantalla. */
    miScrollPageCenterKling: {
        paddingTop: 76,
        paddingBottom: 8,
    },
    miPracticeSheet: {
        width: '100%',
        maxWidth: 360,
        alignSelf: 'center',
    },
    miSwipeHint: {
        color: 'rgba(255,255,255,0.38)',
        fontSize: 14,
        fontWeight: '600',
        textAlign: 'center',
        marginTop: 8,
        marginBottom: 4,
        fontStyle: 'italic',
    },
    miPageDotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 10,
    },
    miPageDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    miPageDotActive: {
        backgroundColor: 'rgba(255,255,255,0.95)',
        transform: [{ scale: 1.15 }],
    },
    miTimelineVl: {
        paddingBottom: 12,
        width: '100%',
        alignSelf: 'center',
    },
    miStepRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    miStepLeft: {
        width: 58,
        alignItems: 'center',
    },
    miDot: {
        width: 52,
        height: 52,
        borderRadius: 26,
        justifyContent: 'center',
        alignItems: 'center',
    },
    miDotActive: {
        backgroundColor: '#FFFFFF',
    },
    miDotMuted: {
        backgroundColor: '#2C2C2E',
    },
    miStepRight: {
        flex: 1,
        paddingLeft: 12,
        paddingBottom: 32,
    },
    miStepEyebrow: {
        color: 'rgba(255,255,255,0.42)',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 2,
        textTransform: 'uppercase',
        marginBottom: 6,
        fontStyle: 'italic',
    },
    miStepLabel: {
        color: '#FFF',
        fontSize: 27,
        fontWeight: '800',
        marginBottom: 14,
        letterSpacing: -0.7,
    },
    miSubList: {
        marginTop: 4,
    },
    miSubRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 16,
    },
    miSubIndex: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '800',
        fontStyle: 'italic',
        width: 26,
        marginTop: -2,
    },
    miSubItalic: {
        flex: 1,
        color: 'rgba(255,255,255,0.78)',
        fontSize: 17,
        lineHeight: 24,
        fontWeight: '500',
        fontStyle: 'italic',
    },
    miFooter: {
        paddingTop: 22,
        paddingHorizontal: PAYWALL_PAD_MI,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: 'rgba(255,255,255,0.08)',
    },
    miCtaBtn: {
        backgroundColor: '#FFFFFF',
        width: '100%',
        paddingVertical: 22,
        borderRadius: 18,
        alignItems: 'center',
        marginBottom: 8,
    },
    miCtaBtnText: {
        color: '#000000',
        fontSize: 20,
        fontWeight: '900',
        letterSpacing: 0.25,
    },

    // Graella 2 columnes × 2 files (omple l’espai entre header i botó)
    mediaGridFill: { flex: 1, gap: 10, marginTop: 8, marginBottom: 8, minHeight: 0 },
    mediaRow: { flex: 1, flexDirection: 'row', gap: 10, minHeight: 0 },
    mediaCellHalf: {
        flex: 1,
        backgroundColor: '#111',
        borderRadius: 18,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: 'transparent',
        minWidth: 0,
        minHeight: 0,
    },
    mediaCellSpacer: { flex: 1, minWidth: 0, minHeight: 0 },
    mediaImageFill: { width: '100%', height: '100%' },
    mediaVideoFill: { flex: 1, width: '100%', height: '100%', backgroundColor: '#111' },
    selectionScreenOuter: {
        paddingHorizontal: SELECTION_GRID_H_PAD,
    },
    selectionScrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingTop: 4,
        paddingBottom: 20,
    },
    selectionTopRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: SELECTION_GRID_GAP,
        marginBottom: SELECTION_GRID_GAP,
    },
    selectionBottomRow: {
        alignItems: 'center',
    },
    selectionCardWrap: {
        width: SELECTION_CARD_WIDTH,
    },
    selectionCard: {
        width: '100%',
        aspectRatio: 3 / 4.3,
        backgroundColor: '#111',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    disabledCard: {
        opacity: 0.42,
    },
    selectionName: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '800',
        textAlign: 'center',
        marginTop: 8,
    },
    selectedCard: { borderColor: '#FFFFFF' },

    nextBtn: { backgroundColor: '#FFFFFF', paddingVertical: 18, borderRadius: 20, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 'auto', marginBottom: 24 },
    nextBtnText: { color: '#000', fontSize: 18, fontWeight: '700' },

    generationGlowWrap: {
        flex: 1,
        width: '100%',
        minHeight: 0,
        backgroundColor: '#000',
    },

    // Result
    resultLowerStack: {
        marginTop: 'auto',
    },
    resultVideoContainer: {
        width: '78%',
        aspectRatio: 9 / 16,
        maxHeight: height * 0.58,
        borderRadius: 30,
        overflow: 'hidden',
        backgroundColor: '#111',
        marginBottom: 22,
        alignSelf: 'center',
    },
    explainer: { paddingHorizontal: 10 },
    explainerTitle: { color: '#FFF', fontSize: 22, fontWeight: '800', marginBottom: 8 },
    explainerText: { color: 'rgba(255,255,255,0.5)', fontSize: 16, lineHeight: 24 },
    resultContinueBtn: {
        backgroundColor: '#FFFFFF',
        paddingVertical: 18,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 14,
        marginBottom: 0,
    },
    resultContinueBtnText: {
        color: '#000000',
        fontSize: 18,
        fontWeight: '700',
    },

    // ---- Marketing Studio practice (rèplica simplificada de la home) ----
    mkPracticeWrap: {
        flex: 1,
        paddingTop: 8,
        gap: 14,
    },
    mkPracticeHeader: {
        alignItems: 'flex-start',
        marginTop: 4,
        marginBottom: 4,
    },
    mkPracticeEyebrow: {
        color: 'rgba(255,255,255,0.4)',
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 1.4,
        fontStyle: 'italic',
        marginBottom: 4,
    },
    mkStepIndicatorWrap: {
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    mkStepIndicator: {
        marginTop: 14,
        marginBottom: 4,
        paddingVertical: 8,
        paddingHorizontal: 14,
        backgroundColor: 'rgba(212,255,0,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.45)',
        borderRadius: 12,
        alignSelf: 'flex-start',
    },
    mkStepIndicatorText: {
        color: '#D4FF00',
        fontSize: 14,
        fontWeight: '700',
    },
    mkStepInstructionText: {
        color: '#A0A0A5',
        fontSize: 13,
        fontWeight: '500',
        marginLeft: 4,
    },
    mkStepHighlight: {
        borderWidth: 2,
        borderColor: '#D4FF00',
    },
    mkPracticeTitle: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    mkCharacterCard: {
        width: '100%',
        aspectRatio: 16 / 9,
        maxHeight: height * 0.22,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#1C1C1E',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    mkCharacterOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    mkCharacterLabel: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1.2,
    },
    mkBigCard: {
        flex: 1,
        backgroundColor: '#1C1C1E',
        borderRadius: 22,
        padding: 14,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        gap: 4,
    },
    /** Versió quadrada de la big card per a la pantalla de Marketing Studio practice. */
    mkBigCardSquare: {
        width: '100%',
        backgroundColor: '#1C1C1E',
        borderRadius: 18,
        padding: 12,
        borderWidth: 1,
        borderColor: '#2A2A2A',
        gap: 6,
    },
    mkSpacer: {
        flex: 1,
    },
    mkEqualSquareActive: {
        borderColor: 'rgba(212,255,0,0.6)',
    },
    mkPickerBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    mkPickerSheet: {
        width: '100%',
        backgroundColor: '#161618',
        borderRadius: 28,
        padding: 22,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    mkPickerTitle: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 16,
        letterSpacing: -0.3,
    },
    mkPickerOptions: {
        flexDirection: 'row',
        gap: 12,
        justifyContent: 'center',
    },
    mkPickerOption: {
        flex: 1,
        aspectRatio: 9 / 16,
        maxHeight: 240,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#262628',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    mkPickerOptionAvatar: {
        flex: 0,
        width: '70%',
        aspectRatio: 1025 / 1535,
        maxHeight: 320,
        alignSelf: 'center',
    },
    mkPickerOptionProduct: {
        flex: 0,
        width: '70%',
        aspectRatio: 760 / 667,
        maxHeight: 320,
        alignSelf: 'center',
    },
    mkPickerOptionLabel: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    mkPickerOptionLabelText: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
    },
    mkTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    mkTopPlus: {
        width: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    mkPromptArea: {
        paddingTop: 2,
        paddingBottom: 2,
    },
    mkPromptText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '500',
    },
    mkPromptPlaceholder: {
        color: '#777',
        fontWeight: '400',
    },
    mkControlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    mkIconCircle: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    mkMiniRow: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'stretch',
        justifyContent: 'center',
    },
    mkEqualSquare: {
        flex: 1,
        aspectRatio: 3 / 4,
        backgroundColor: '#262628',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#333',
        overflow: 'hidden',
        position: 'relative',
    },
    mkCornerPlus: {
        position: 'absolute',
        top: 10,
        left: 10,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#2A2A2C',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    mkBottomLabel: {
        position: 'absolute',
        bottom: 10,
        left: 12,
        color: '#FFF',
        fontSize: 13,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    mkResultCardEmpty: {
        width: '78%',
        aspectRatio: 9 / 16,
        maxHeight: height * 0.58,
        borderRadius: 30,
        backgroundColor: '#111',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 22,
    },

    // Kling
    klingPromptScroll: {
        flex: 1,
        minHeight: 0,
    },
    klingPromptScrollContent: {
        flexGrow: 1,
        paddingBottom: 2,
    },
    /** Agus: sin flex en la zona de tarjetas para que midan su altura real y el scroll no recorte el texto. */
    klingPromptScrollContentAgus: {
        flexGrow: 0,
        paddingBottom: 16,
    },
    klingPromptHeader: {
        paddingTop: 4,
        marginBottom: 14,
    },
    klingBottomArea: {
        flex: 1,
        justifyContent: 'flex-end',
        marginTop: 0,
        paddingBottom: 0,
    },
    klingBottomAreaAgus: {
        marginTop: 0,
        paddingBottom: 4,
    },
    promptList: { gap: 14, marginTop: 0 },
    promptCard: {
        backgroundColor: '#111',
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderRadius: 20,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    promptTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginBottom: 10 },
    promptText: { color: 'rgba(255,255,255,0.68)', fontSize: 13, lineHeight: 20 },
    workingImageWrap: {
        marginTop: 0,
        marginBottom: 12,
        alignItems: 'center',
    },
    workingImageTitle: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '800',
        letterSpacing: 0.5,
        marginTop: 6,
        marginBottom: 6,
        textAlign: 'center',
    },
    /** Base per altres pantalles; a Kling es sobreescriu mida inline. */
    workingImageCard: {
        width: width * 0.62,
        maxWidth: 260,
        aspectRatio: 3 / 3.8,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        backgroundColor: '#0E0E10',
    },
    klingFooterArea: {
        paddingTop: 6,
        paddingBottom: 20,
    },
    klingGenerateBtnDisabled: {
        opacity: 0.38,
    },
    workingImage: {
        width: '100%',
        height: '100%',
    },

    // Closure
    closureContainer: {
        flex: 1,
        backgroundColor: '#000',
    },
    closureHeroWrap: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        overflow: 'hidden',
        zIndex: 2,
    },
    closureHeroCrop: {
        ...StyleSheet.absoluteFillObject,
        overflow: 'hidden',
        backgroundColor: '#000',
    },
    closureHeroVideoLayer: {
        position: 'absolute',
    },
    /** Misma geometría que `pricing` heroNav (dots + hueco de Restaurar) para que no salte al continuar. */
    closureHeroNavOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        zIndex: 10,
    },
    closureHeroNavBarSlot: {
        position: 'relative',
        width: '100%',
        minHeight: 44,
    },
    closureHeroRestoreCenterLayer: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 0,
    },
    closureHeroNavRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: PAYWALL_HERO_NAV_PAD,
        minHeight: 44,
        width: '100%',
        zIndex: 1,
    },
    closureHeroDotsLeftCluster: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    closureHeroDotsCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    closureHeroRestorePlaceholder: {
        opacity: 0,
        fontSize: 13,
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
    closureHeroDotHit: {
        paddingVertical: 6,
        paddingHorizontal: 2,
    },
    closureHeroDotTrack: {
        width: 16,
        height: 4,
        borderRadius: 999,
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    closureHeroDotTrackActive: {
        backgroundColor: 'rgba(255,255,255,0.34)',
    },
    closureHeroDotFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
    },
    closureContent: {
        flex: 1,
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 44,
        paddingHorizontal: 20,
        zIndex: 1,
    },
    closureTitle: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: '900',
        textAlign: 'center',
        marginTop: 12,
        marginBottom: 10,
    },
    closureMedium: {
        color: 'rgba(255,255,255,0.9)',
        fontSize: 38 / 1.5,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 10,
    },
    closureText: {
        color: 'rgba(255,255,255,0.74)',
        fontSize: 17,
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 28,
        paddingHorizontal: 8,
    },
    closureCtaBtn: {
        width: '100%',
        backgroundColor: '#FFFFFF',
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
    closureCtaText: {
        color: '#000000',
        fontSize: 20,
        fontWeight: '700',
    },
});
