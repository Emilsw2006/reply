import React, { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Animated,
    Easing,
    Dimensions,
    TextInput,
    TouchableOpacity,
    KeyboardAvoidingView,
    Platform,
    SafeAreaView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Asset } from 'expo-asset';
import { useStore } from '../lib/store';
import { preloadAuthHeroVideos } from '../lib/preloadAuthHeroVideos';
import { Ionicons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';

const { width, height } = Dimensions.get('window');

/** Alçada d'una targeta de vídeo + marge inferior (ha de coincidir amb s.showcaseItem) */
const SHOWCASE_ITEM_H = (width * 0.44) * 1.5 + 12;

/** 8 vídeos del showcase en ordre fix 1→8. */
const SHOWCASE_8 = [
    require('../assets/videos/showcase/showcase_1.mp4'),
    require('../assets/videos/showcase/showcase_2.mp4'),
    require('../assets/videos/showcase/showcase_3.mp4'),
    require('../assets/videos/showcase/showcase_4.mp4'),
    require('../assets/videos/showcase/showcase_5.mp4'),
    require('../assets/videos/showcase/showcase_6.mp4'),
    require('../assets/videos/showcase/showcase_7.mp4'),
    require('../assets/videos/showcase/showcase_8.mp4'),
];
// Ordre fix per files: (1,2) (3,4) (5,6) (7,8)
const LEFT_VIDEOS = [SHOWCASE_8[0], SHOWCASE_8[2], SHOWCASE_8[4], SHOWCASE_8[6]];
const RIGHT_VIDEOS = [SHOWCASE_8[1], SHOWCASE_8[3], SHOWCASE_8[5], SHOWCASE_8[7]];

const PHRASES = [

    { text: "Hola" } as any,
    { before: "Esto es ", bold: "Reply", after: "" },
    { before: "Crea vídeos en ", bold: "2 clicks", after: "" },
    { before: "Sin ", bold: "editar", after: "" },
    { before: "Sin saber de ", bold: "IA", after: "" },
    { before: "Solo ", bold: "ideas", after: "" }
];

const QUIZ_QUESTIONS = [
    {
        id: 'name',
        title: "¿Cómo te llamas?",
        subtitle: "",
        type: 'input',
    },
    {
        id: 'country',
        title: "¿Desde dónde usas Reply?",
        subtitle: "",
        type: 'choice',
        options: ["🇪🇸 España", "🇪🇺 Resto de Europa", "🌎 Latinoamérica", "🇺🇸 USA"],
    },
    {
        id: 'source',
        title: "¿Cómo nos has conocido?",
        subtitle: "Nos ayuda a saber dónde estamos.",
        type: 'choice',
        options: ["TikTok", "Instagram", "Me lo ha enseñado un amigo", "Otro"],
    },
    {
        id: 'want_ai',
        title: "¿Qué % de la gente conoce los videos de IA?",
        subtitle: "Piénsalo bien...",
        type: 'quiz',
        options: ["100%", "70%", "50%", "30%", "10%"],
        correct: "70%",
    },
    {
        id: 'do_ai',
        title: "¿Qué % de esa gente realmente sabe hacerlos?",
        subtitle: "La realidad te sorprenderá.",
        type: 'quiz',
        options: ["100%", "70%", "50%", "30%", "10%"],
        correct: "10%",
    }
];
const TOTAL_QUIZ_STEPS = QUIZ_QUESTIONS.length;

const PHASE_DURATION = 2300;
const FADE_DURATION = 800;

/**
 * Puente negro antes / después del showcase: fundidos largos y progresivos (curva tipo material)
 * para dar tiempo a que los assets y los reproductores estén listos antes de revelar.
 */
const EASING_PRE_SHOWCASE = Easing.bezier(0.4, 0, 0.2, 1);
/** Entrada al negro tras la última pregunta del quiz → showcase. */
const PRE_SHOWCASE_FADE_TO_BLACK_MS = 260;
/** Salida del negro hacia el showcase (cruce con el contenido). */
const PRE_SHOWCASE_FADE_FROM_BLACK_MS = 420;
/**
 * Límite duro para que el puente negro no se quede bloqueado si algún vídeo tarda.
 * Esperem al `onLoad` real dels 8 tiles del showcase abans de revelar; aquest cap
 * actua només com a xarxa de seguretat si algun no carrega (xarxa lenta, error).
 */
const PRE_SHOWCASE_MAX_BLACK_FULL_MS = 6000;

/** Al pulsar Continuar: fundido a negro antes de ir a auth + margen para precarga de vídeos del hero de auth. */
const SHOWCASE_EXIT_FADE_TO_BLACK_MS = 780;
const SHOWCASE_EXIT_HOLD_MS = 700;

/** Targeta de vídeo amb expo-av per màxima compatibilitat al Simulator iOS.
 *  Reporta «llest» només quan el primer frame ja està pintat (onReadyForDisplay),
 *  així evitem revelar la pantalla amb recuadros buits. */
function ShowcaseVideoTile({ source, onReady }: { source: number; onReady?: () => void }) {
    return (
        <View style={s.showcaseItem} collapsable={false}>
            <Video
                source={source}
                style={StyleSheet.absoluteFillObject}
                resizeMode={ResizeMode.COVER}
                isLooping
                shouldPlay
                isMuted={true}
                useNativeControls={false}
                onReadyForDisplay={onReady}
            />
        </View>
    );
}

const ScrollingColumn = ({
    videos,
    speed,
    initialOffset = 0,
    columnKey,
    onTileReady,
}: {
    videos: number[];
    speed: number;
    initialOffset?: number;
    columnKey: string;
    onTileReady?: (tileKey: string) => void;
}) => {
    const singleSetH = videos.length * SHOWCASE_ITEM_H;
    const scrollY = useRef(new Animated.Value(initialOffset)).current;
    const doubledVideos = useMemo(() => [...videos, ...videos], [videos]);

    useEffect(() => {
        scrollY.setValue(initialOffset);
        const loopAnim = Animated.loop(
            Animated.timing(scrollY, {
                toValue: initialOffset - singleSetH,
                duration: speed,
                easing: Easing.linear,
                useNativeDriver: true,
            }),
            { resetBeforeIteration: true }
        );
        loopAnim.start();

        return () => {
            loopAnim.stop();
            scrollY.stopAnimation();
        };
    }, [initialOffset, singleSetH, speed, scrollY]);

    return (
        <Animated.View style={{ width: '100%', transform: [{ translateY: scrollY }] }}>
            {doubledVideos.map((src, i) => {
                const tileKey = `${columnKey}-${i}`;
                return (
                    <ShowcaseVideoTile
                        key={`sc-${tileKey}-${src}`}
                        source={src}
                        onReady={() => onTileReady?.(tileKey)}
                    />
                );
            })}
        </Animated.View>
    );
};


export default function Onboarding() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const setPendingOnboardingReturn = useStore((s) => s.setPendingOnboardingReturn);
    const setHasSeenOnboarding = useStore((s) => s.setHasSeenOnboarding);

    // Cinematic State
    const [showPhrases, setShowPhrases] = useState(true);
    const [step, setStep] = useState(0);
    const phraseOpacity = useRef(new Animated.Value(0)).current;
    const phraseTranslateY = useRef(new Animated.Value(5)).current;

    // Quiz State
    const [quizStep, setQuizStep] = useState(0);
    const [showQuizInterlude, setShowQuizInterlude] = useState(false);
    const [showTransitionBlack, setShowTransitionBlack] = useState(false);
    const interludeOpacity = useRef(new Animated.Value(0)).current;
    const contentOpacity = useRef(new Animated.Value(0)).current;

    const [answers, setAnswers] = useState<any>({});
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [showFeedback, setShowFeedback] = useState(false);

    /** Després de la resposta correcta al quiz del 10%: 3 frases en negre (estil onboarding). */
    const [showPostTenPercent, setShowPostTenPercent] = useState(false);
    const [postTenText, setPostTenText] = useState('');
    const postTenOpacity = useRef(new Animated.Value(0)).current;
    const postTenSequenceRef = useRef<{ cancelled: boolean }>({ cancelled: false });

    // Showcase (després del quiz: sense seqüència intermèdia)
    const [showShowcase, setShowShowcase] = useState(false);
    const [isPreparingShowcase, setIsPreparingShowcase] = useState(false);
    const [isExitingShowcase, setIsExitingShowcase] = useState(false);
    const [showBlackBridge, setShowBlackBridge] = useState(false);
    /** Total de tiles renderitzats: 2 columnes × (videos × 2 per scroll infinit). */
    const SHOWCASE_TOTAL_TILES = (LEFT_VIDEOS.length + RIGHT_VIDEOS.length) * 2;
    /** Tile keys (col-index) que ja han disparat `onReadyForDisplay` — primer frame pintat. */
    const showcaseTilesLoadedRef = useRef<Set<string>>(new Set());
    const showcaseAllLoadedResolverRef = useRef<(() => void) | null>(null);
    const handleShowcaseTileReady = useCallback((tileKey: string) => {
        showcaseTilesLoadedRef.current.add(tileKey);
        if (showcaseTilesLoadedRef.current.size >= SHOWCASE_TOTAL_TILES) {
            showcaseAllLoadedResolverRef.current?.();
            showcaseAllLoadedResolverRef.current = null;
        }
    }, [SHOWCASE_TOTAL_TILES]);
    /** Promet quan TOTS els tiles han pintat el primer frame, o resol immediatament si ja ho havien fet. */
    const waitForShowcaseTilesLoaded = useCallback(() => {
        if (showcaseTilesLoadedRef.current.size >= SHOWCASE_TOTAL_TILES) return Promise.resolve();
        return new Promise<void>((resolve) => {
            showcaseAllLoadedResolverRef.current = resolve;
        });
    }, [SHOWCASE_TOTAL_TILES]);
    const blackCurtainOpacity = useRef(new Animated.Value(0)).current;
    const showcaseContentOpacity = useRef(new Animated.Value(0)).current;
    /** Velo con degradado encima del scroll (1 = tapa todo, 0 = revelado). */
    const showcaseVeilOpacity = useRef(new Animated.Value(1)).current;
    const currentQuizProgress = ((quizStep + 1) / TOTAL_QUIZ_STEPS) * 100;

    /** Showcase al 100 % salvo cuando entra desde el puente negro (el fundido lo lleva handleIntentSelect). */
    useEffect(() => {
        if (!showShowcase) return;
        if (showBlackBridge) return;
        showcaseContentOpacity.setValue(1);
        showcaseVeilOpacity.setValue(0);
    }, [showShowcase, showBlackBridge]);

    /** Precarga vídeos del hero de auth en cuanto se ve el showcase (antes de pulsar Continuar). */
    useEffect(() => {
        if (!showShowcase) return;
        preloadAuthHeroVideos().catch(() => {});
    }, [showShowcase]);

    // Precarregat agressiu: descarrega TOTS els vídeos i imatges del onboarding
    // immediatament al muntar el component perquè estiguin instantanis quan apareguin.
    useEffect(() => {
        const preloadAllAssets = async () => {
            try {
                // Precarrega els 8 vídeos del showcase en paral·lel
                const videoPromises = SHOWCASE_8.map(async (src) => {
                    const asset = Asset.fromModule(src);
                    if (!asset.downloaded) await asset.downloadAsync();
                });
                // Precarrega també els vídeos del hero d'auth (per la transició)
                await Promise.all([
                    ...videoPromises,
                    preloadAuthHeroVideos().catch(() => {}),
                ]);
            } catch (e) {
                console.warn('[Onboarding] Asset preload error:', e);
            }
        };
        preloadAllAssets();
    }, []);

    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

    const handleSkip = () => {
        useStore.getState().setHasSeenOnboarding(true);
        router.replace('/(tabs)');
    };

    const preloadShowcaseVideos = async () => {
        await Promise.all(
            SHOWCASE_8.map(async (videoSrc) => {
                const asset = Asset.fromModule(videoSrc);
                if (!asset.downloaded) {
                    await asset.downloadAsync();
                }
            })
        );
    };

    useEffect(() => {
        if (!showPhrases) return;

        const animateIn = () => {
            Animated.parallel([
                Animated.timing(phraseOpacity, {
                    toValue: 1,
                    duration: FADE_DURATION,
                    useNativeDriver: true,
                }),
                Animated.timing(phraseTranslateY, {
                    toValue: 0,
                    duration: FADE_DURATION,
                    useNativeDriver: true,
                }),
            ]).start();
        };

        const animateOut = () => {
            return new Promise((resolve) => {
                Animated.parallel([
                    Animated.timing(phraseOpacity, {
                        toValue: 0,
                        duration: FADE_DURATION,
                        useNativeDriver: true,
                    }),
                    Animated.timing(phraseTranslateY, {
                        toValue: -5,
                        duration: FADE_DURATION,
                        useNativeDriver: true,
                    }),
                ]).start(resolve);
            });
        };

        animateIn();

        const interval = setInterval(async () => {
            if (step < PHRASES.length - 1) {
                await animateOut();
                phraseTranslateY.setValue(5);
                setStep(s => s + 1);
                animateIn();
            } else {
                clearInterval(interval);
                await animateOut();
                setShowPhrases(false);
                Animated.timing(contentOpacity, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true,
                }).start();
            }
        }, PHASE_DURATION);

        return () => clearInterval(interval);
    }, [step, showPhrases]);

    const runPostTenPercentSequence = async () => {
        postTenSequenceRef.current = { cancelled: false };
        const LINES = [
            'Efectivamente, solo el 10%.',
            'así que ahora que estás aquí',
            'Aprovecha tu oportunidad.',
        ];
        const fadeInMs = 520;
        const holdMs = 1500;
        const fadeOutMs = 620;
        const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

        const fadeTo = (to: number, duration: number) =>
            new Promise<void>((resolve) => {
                Animated.timing(postTenOpacity, {
                    toValue: to,
                    duration,
                    easing: to === 1 ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
                    useNativeDriver: true,
                }).start(() => resolve());
            });

        for (let i = 0; i < LINES.length; i++) {
            if (postTenSequenceRef.current.cancelled) return;
            setPostTenText(LINES[i]);
            postTenOpacity.setValue(0);
            await wait(40);
            if (postTenSequenceRef.current.cancelled) return;
            await fadeTo(1, fadeInMs);
            if (postTenSequenceRef.current.cancelled) return;
            await wait(holdMs);
            if (postTenSequenceRef.current.cancelled) return;
            await fadeTo(0, fadeOutMs);
        }
        if (postTenSequenceRef.current.cancelled) return;
        setShowPostTenPercent(false);
        handleIntentSelect('Viral');
    };

    const handleNextQuiz = () => {
        const currentQ = QUIZ_QUESTIONS[quizStep];

        Animated.timing(contentOpacity, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
        }).start(() => {
            if (currentQ.id === 'source') {
                triggerQuizInterlude();
                return;
            }
            if (currentQ.id === 'want_ai') {
                triggerBlackTransition();
                return;
            }
            if (currentQ.id === 'do_ai') {
                setShowPostTenPercent(true);
                setPostTenText('');
                postTenOpacity.setValue(0);
                void runPostTenPercentSequence();
                return;
            }
            if (quizStep < QUIZ_QUESTIONS.length - 1) {
                updateQuizState(quizStep + 1);
            } else {
                handleIntentSelect('Viral');
            }
        });
    };

    const updateQuizState = (nextIdx: number) => {
        setQuizStep(nextIdx);
        setSelectedOption(null);
        setShowFeedback(false);
        Animated.timing(contentOpacity, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
        }).start();
    };

    const triggerBlackTransition = () => {
        setShowTransitionBlack(true);
        setTimeout(() => {
            setShowTransitionBlack(false);
            updateQuizState(quizStep + 1);
        }, 300);
    };

    const triggerQuizInterlude = () => {
        setShowQuizInterlude(true);
        Animated.sequence([
            Animated.timing(interludeOpacity, { toValue: 1, duration: 800, useNativeDriver: true }),
            Animated.delay(1200),
            Animated.timing(interludeOpacity, { toValue: 0, duration: 800, useNativeDriver: true }),
        ]).start(() => {
            setShowQuizInterlude(false);
            updateQuizState(quizStep + 1);
        });
    };

    const handleContinueShowcase = () => {
        if (isExitingShowcase || isPreparingShowcase) return;
        setIsExitingShowcase(true);
        setShowBlackBridge(true);
        blackCurtainOpacity.setValue(0);

        Animated.timing(blackCurtainOpacity, {
            toValue: 1,
            duration: SHOWCASE_EXIT_FADE_TO_BLACK_MS,
            easing: EASING_PRE_SHOWCASE,
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (!finished) return;
            void (async () => {
                try {
                    await preloadAuthHeroVideos();
                } catch (e) {
                    console.warn('[Onboarding] Precarga vídeos auth:', e);
                }
                await new Promise<void>((r) => setTimeout(r, SHOWCASE_EXIT_HOLD_MS));
                
                // Set flags before navigation to minimize race window
                useStore.getState().setHasSeenOnboarding(true);
                useStore.getState().setPendingOnboardingReturn(true);
                
                router.replace({
                    pathname: '/auth',
                    params: {
                        mode: 'signup',
                        onboarding: '1',
                        returnTo: '/tutorial',
                    },
                });
            })();
        });
    };

    const handleIntentSelect = (_intent: string) => {
        if (isPreparingShowcase) return;
        setIsPreparingShowcase(true);
        setShowBlackBridge(true);
        blackCurtainOpacity.setValue(0);

        const preloadPromise = preloadShowcaseVideos();

        const run = () => {
            Animated.timing(blackCurtainOpacity, {
                toValue: 1,
                duration: PRE_SHOWCASE_FADE_TO_BLACK_MS,
                easing: EASING_PRE_SHOWCASE,
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (!finished) return;
                void (async () => {
                    try {
                        showcaseContentOpacity.setValue(0);
                        showcaseVeilOpacity.setValue(0);
                        // Reset trackers per si l'usuari ha tornat enrere i s'està re-entrant.
                        showcaseTilesLoadedRef.current = new Set();
                        setShowShowcase(true);
                        // 1) Espera que els fitxers estiguin descarregats (cau de disc).
                        await preloadPromise;
                        // 2) Espera l'`onLoad` real dels 8 tiles, amb cap de seguretat.
                        await Promise.race([
                            waitForShowcaseTilesLoaded(),
                            wait(PRE_SHOWCASE_MAX_BLACK_FULL_MS),
                        ]);
                    } catch (e) {
                        console.warn('[Onboarding] Showcase preload warning:', e);
                    }
                    Animated.parallel([
                        Animated.timing(blackCurtainOpacity, {
                            toValue: 0,
                            duration: PRE_SHOWCASE_FADE_FROM_BLACK_MS,
                            easing: EASING_PRE_SHOWCASE,
                            useNativeDriver: true,
                        }),
                        Animated.timing(showcaseContentOpacity, {
                            toValue: 1,
                            duration: PRE_SHOWCASE_FADE_FROM_BLACK_MS,
                            easing: EASING_PRE_SHOWCASE,
                            useNativeDriver: true,
                        }),
                    ]).start(({ finished: done }) => {
                        if (!done) return;
                        setShowBlackBridge(false);
                        setIsPreparingShowcase(false);
                    });
                })();
            });
        };

        requestAnimationFrame(run);
    };

    const handleOptionPress = (option: string) => {
        const currentQ = QUIZ_QUESTIONS[quizStep];
        if (showFeedback || (currentQ.type === 'quiz' && selectedOption)) return;

        setSelectedOption(option);
        setAnswers({ ...answers, [currentQ.id]: option });

        if (currentQ.id === 'country') {
            const setCurrency = useStore.getState().setCurrencyDisplay;
            if (option === '🇪🇸 España' || option === '🇪🇺 Resto de Europa') {
                setCurrency('eur');
            } else {
                setCurrency('usd');
            }
        }

        if (currentQ.type === 'quiz') {
            setShowFeedback(true);
            setTimeout(() => {
                handleNextQuiz();
            }, 1500);
        } else {
            handleNextQuiz();
        }
    };

    if (showPhrases) {
        const currentPhrase = PHRASES[step];
        return (
            <View style={s.root}>
                <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000' }]} />


                <View style={s.container}>
                    <Animated.View style={{
                        opacity: phraseOpacity,
                        transform: [{ translateY: phraseTranslateY }],
                        width: width * 0.8,
                        alignItems: 'center'
                    }}>
                        <Text style={s.phraseText}>
                            {currentPhrase.text ? (
                                currentPhrase.text
                            ) : (
                                <>
                                    {currentPhrase.before}
                                    <Text style={s.boldText}>{currentPhrase.bold}</Text>
                                    {currentPhrase.after}
                                </>
                            )}
                        </Text>
                    </Animated.View>
                </View>
            </View>
        );
    }

    if (showShowcase) {
        const rightInitialOffset = SHOWCASE_ITEM_H * 0.35;
        return (
            <View style={s.root}>
                <Animated.View style={{ flex: 1, opacity: showcaseContentOpacity }}>
                {/* Columns: absoluteFill + overflow:hidden + no touch capture */}
                <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
                    <View style={[s.columnsContainer, { flex: 1 }]}>
                        <View style={{ flex: 1, marginRight: '4%', overflow: 'hidden' }}>
                            <ScrollingColumn
                                videos={LEFT_VIDEOS}
                                speed={24000}
                                initialOffset={0}
                                columnKey="L"
                                onTileReady={handleShowcaseTileReady}
                            />
                        </View>
                        <View style={{ flex: 1, overflow: 'hidden' }}>
                            <ScrollingColumn
                                videos={RIGHT_VIDEOS}
                                speed={24000}
                                initialOffset={rightInitialOffset}
                                columnKey="R"
                                onTileReady={handleShowcaseTileReady}
                            />
                        </View>
                    </View>
                </View>

                {/* Gradients */}
                <LinearGradient
                    colors={['rgba(0,0,0,1)', 'rgba(0,0,0,0)']}
                    style={[s.gradientOverlay, { top: 0, height: 200 }]}
                    pointerEvents="none"
                />
                {/* Gradient molt suau: no tapa les targetes; el botó va a sobre sense franja negra */}
                <LinearGradient
                    colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']}
                    style={[s.gradientOverlay, { bottom: 0, height: 100 }]}
                    pointerEvents="none"
                />

                <Animated.View
                    pointerEvents="none"
                    style={[s.showcaseRevealVeil, { opacity: showcaseVeilOpacity }]}
                >
                    <LinearGradient
                        colors={['rgba(0,0,0,0.88)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.12)']}
                        locations={[0, 0.32, 0.62, 1]}
                        style={StyleSheet.absoluteFillObject}
                    />
                </Animated.View>

                {/* Header */}
                <SafeAreaView style={s.headerOverlay} pointerEvents="none">
                    <Text style={s.showcaseTitle}>
                        Mira lo que la comunidad está creando con Reply!
                    </Text>
                </SafeAreaView>

                {/* Botó flotant sobre les targetes: sense fons negre */}
                <View
                    style={[
                        s.showcaseFooterDock,
                        { paddingBottom: Math.max(insets.bottom, 16) + 12 },
                    ]}
                    pointerEvents="box-none"
                    collapsable={false}
                >
                    <TouchableOpacity
                        activeOpacity={0.88}
                        style={[s.continuarBtnBrand, isExitingShowcase && { opacity: 0.55 }]}
                        onPress={handleContinueShowcase}
                        disabled={isExitingShowcase}
                        accessibilityRole="button"
                        accessibilityLabel="Continuar"
                    >
                        <Text style={s.continuarBtnBrandText}>Continuar</Text>
                    </TouchableOpacity>
                </View>
                </Animated.View>
                {showBlackBridge && (
                    <Animated.View
                        pointerEvents="auto"
                        style={[
                            StyleSheet.absoluteFillObject,
                            {
                                backgroundColor: '#000',
                                opacity: blackCurtainOpacity,
                                zIndex: 999999,
                            },
                        ]}
                    />
                )}
            </View>
        );
    }

    if (showQuizInterlude) {
        return (
            <View style={s.root}>
                <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000' }]} />
                <View style={s.container}>
                    <Animated.View style={{ opacity: interludeOpacity, alignItems: 'center' }}>
                        <Text style={s.interludeText}>Quiz</Text>
                    </Animated.View>
                </View>
            </View>
        );
    }

    if (showTransitionBlack) {
        return (
            <View style={[s.root, { backgroundColor: '#000' }]} />
        );
    }

    if (showPostTenPercent) {
        return (
            <View style={s.root}>
                <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000' }]} />
                <View style={s.container}>
                    <Animated.View style={{ opacity: postTenOpacity, width: width * 0.86, alignItems: 'center' }}>
                        <Text style={s.phraseText}>{postTenText}</Text>
                    </Animated.View>
                </View>
            </View>
        );
    }

    const currentQ = QUIZ_QUESTIONS[quizStep];
    const canContinueName = (answers.name && answers.name.length > 0);

    return (
        <SafeAreaView style={s.root}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <Animated.View style={{ flex: 1, opacity: contentOpacity }}>
                    <View style={s.header}>
                        <TouchableOpacity onPress={() => quizStep > 0 && setQuizStep(quizStep - 1)}>
                            <Ionicons name="arrow-back" size={24} color="white" />
                        </TouchableOpacity>
                        <View style={s.progressContainer}>
                            <View style={[s.progressBar, { width: `${currentQuizProgress}%` }]} />
                        </View>
                    </View>

                    <View style={s.quizContent}>
                        <Text style={s.stepNum}>{quizStep + 1}.</Text>
                        <Text style={s.quizTitle}>{currentQ.title}</Text>
                        {currentQ.subtitle ? <Text style={s.quizSubtitle}>{currentQ.subtitle}</Text> : null}

                        <View style={s.optionsContainer}>
                            {currentQ.type === 'input' ? (
                                <View style={{ marginTop: 60, position: 'relative' }}>
                                    <TextInput
                                        style={s.nameInputLine}
                                        placeholder="Tu nombre..."
                                        placeholderTextColor="rgba(255,255,255,0.2)"
                                        autoFocus
                                        maxLength={30}
                                        selectionColor="#FFFFFF"
                                        value={answers.name || ''}
                                        onChangeText={(val) => setAnswers({ ...answers, name: val })}
                                    />
                                    <TouchableOpacity
                                        style={s.arrowContinueBtn}
                                        disabled={!canContinueName}
                                        onPress={handleNextQuiz}
                                    >
                                        <Ionicons
                                            name="arrow-forward"
                                            size={30}
                                            color={canContinueName ? "#FFFFFF" : "rgba(255,255,255,0.2)"}
                                        />
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                currentQ.options?.map((opt) => {
                                    const isSelected = selectedOption === opt;
                                    const isCorrect = opt === currentQ.correct;
                                    const cardStyle = [s.optionCard];
                                    let circleColor = "rgba(255,255,255,0.1)";

                                    if (showFeedback) {
                                        if (isCorrect) {
                                            cardStyle.push(s.correctCard as any);
                                            circleColor = "#1DB954";
                                        } else if (isSelected && !isCorrect) {
                                            cardStyle.push(s.incorrectCard as any);
                                            circleColor = "#FF4444";
                                        }
                                    } else if (isSelected) {
                                        cardStyle.push(s.selectedCard as any);
                                        circleColor = "#FFFFFF";
                                    }

                                    return (
                                        <TouchableOpacity
                                            key={opt}
                                            style={cardStyle}
                                            activeOpacity={0.7}
                                            onPress={() => handleOptionPress(opt)}
                                        >
                                            <Text style={[s.optionText, isSelected && { fontWeight: '700' }]}>{opt}</Text>
                                            <View style={[s.circle, { borderColor: circleColor }]}>
                                                {(isSelected || (showFeedback && isCorrect)) && (
                                                    <View style={[s.circleInner, { backgroundColor: circleColor }]} />
                                                )}
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })
                            )}
                        </View>
                    </View>
                </Animated.View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#000',
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    phraseText: {
        color: 'rgba(255,255,255,0.9)',
        fontSize: 18,
        fontWeight: '300',
        letterSpacing: 1,
        textAlign: 'center',
    },
    boldText: {
        fontWeight: '800',
        color: '#FFFFFF',
    },
    skipWrapper: {
        position: 'absolute',
        top: 0,
        right: 0,
        left: 0,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
        zIndex: 100,
    },
    skipBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    skipText: {
        color: 'rgba(255,255,255,0.45)',
        fontSize: 14,
        fontWeight: '500',
        letterSpacing: 0.3,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 10,
        gap: 15,
    },
    progressContainer: {
        flex: 1,
        height: 4,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 2,
        overflow: 'hidden',
    },
    progressBar: {
        height: '100%',
        backgroundColor: '#FFF',
    },
    quizContent: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 40,
    },
    stepNum: {
        color: 'rgba(255,255,255,0.4)',
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 8,
    },
    quizTitle: {
        color: '#FFF',
        fontSize: 26,
        fontWeight: '700',
        lineHeight: 32,
        marginBottom: 12,
    },
    quizSubtitle: {
        color: 'rgba(255,255,255,0.5)',
        fontSize: 15,
        lineHeight: 22,
        marginBottom: 32,
    },
    optionsContainer: {
        gap: 12,
    },
    optionCard: {
        backgroundColor: '#111',
        borderRadius: 16,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: '#222',
    },
    selectedCard: {
        borderColor: '#FFFFFF',
    },
    correctCard: {
        borderColor: '#1DB954',
        backgroundColor: 'rgba(29, 185, 84, 0.05)',
    },
    incorrectCard: {
        borderColor: '#FF4444',
        backgroundColor: 'rgba(255, 68, 68, 0.05)',
    },
    optionText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    circle: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    circleInner: {
        width: 12,
        height: 12,
        borderRadius: 6,
    },
    nameInputLine: {
        borderBottomWidth: 1,
        borderBottomColor: '#FFFFFF',
        paddingTop: 14,
        paddingBottom: 10,
        color: '#FFF',
        fontSize: 24,
        lineHeight: 30,
        fontWeight: '300',
        paddingRight: 50,
    },
    arrowContinueBtn: {
        position: 'absolute',
        right: 0,
        bottom: 10,
        padding: 5,
    },
    interludeText: {
        color: '#FFFFFF',
        fontSize: 28,
        fontWeight: '900',
    },
    // Showcase Styles
    columnsContainer: {
        flexDirection: 'row',
        paddingHorizontal: '4%',
        flex: 1,
    },
    showcaseItem: {
        width: '100%',
        height: (width * 0.44) * 1.5,
        backgroundColor: '#111',
        borderRadius: 16,
        marginBottom: 12,
        overflow: 'hidden',
    },
    cardTitleWrap: {
        position: 'absolute',
        left: 10,
        right: 10,
        bottom: 10,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    cardTitleText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.6,
    },
    gradientOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 5,
    },
    showcaseRevealVeil: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 8,
    },
    headerOverlay: {
        position: 'absolute',
        top: 60,
        left: 20,
        right: 20,
        zIndex: 10,
        alignItems: 'center',
    },
    showcaseTitle: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '800',
        lineHeight: 30,
        textAlign: 'center',
        textShadowColor: 'rgba(0, 0, 0, 0.75)',
        textShadowOffset: { width: -1, height: 1 },
        textShadowRadius: 10,
    },
    showcaseFooterDock: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 99999,
        elevation: 999,
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
        paddingTop: 0,
        backgroundColor: 'transparent',
    },
    /** Botó showcase: lima, sobre les targetes que fan scroll */
    continuarBtnBrand: {
        backgroundColor: '#FFFFFF',
        borderRadius: 28,
        paddingVertical: 16,
        paddingHorizontal: 56,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: width * 0.78,
        maxWidth: 420,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 10,
        ...Platform.select({
            android: { elevation: 10 },
        }),
    },
    continuarBtnBrandText: {
        color: '#000000',
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: 0.5,
    },
});
