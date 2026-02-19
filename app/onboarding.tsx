import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, Dimensions, ScrollView,
    Image, Animated, PanResponder, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, ChevronRight, Globe, AlertTriangle, User, Sparkles } from 'lucide-react-native';
import { Video, ResizeMode } from 'expo-av';
import { useStore } from '../lib/store';
import { LinearGradient } from 'expo-linear-gradient';
import PricingScreen from './pricing';
import Svg, { Path } from 'react-native-svg';

const { width, height } = Dimensions.get('window');

const STEPS = [
    { id: 'intro', type: 'video_hero' },
    { id: 'realism', type: 'comparison' },
    { id: 'experience', type: 'question_binary' },
    { id: 'usage', type: 'selection_single' },
    { id: 'name', type: 'name_input' },
    { id: 'intent', type: 'selection_multi' },
    // Explanation Steps (Before Choice)
    { id: 'explain_influencer', type: 'explain_influencer' },
    { id: 'explain_freedom', type: 'explain_freedom' },
    // Choice
    { id: 'choose_path', type: 'choose_path' },
    // 2 New Strategy Screens (Wow/Standout & FOMO/Pain)
    { id: 'wow_standout', type: 'wow_standout' },
    { id: 'fomo_pain', type: 'fomo_pain' },
    // App Review Step (Before functionalities)
    { id: 'app_review', type: 'app_review' },
    // Functionality & Close
    { id: 'app_demo_home', type: 'app_demo_home' },
    { id: 'app_demo_create', type: 'app_demo_create' },
    { id: 'wow_close', type: 'wow_close' },
    // End with Paywall
    { id: 'paywall', type: 'paywall' },
];

const INTENT_OPTIONS = [
    { id: 'brand', label: 'Contenido de marca' },
    { id: 'memes', label: 'Memes' },
    { id: 'personal', label: 'Contenido personal' },
    { id: 'movies', label: 'Peliculas' },
    { id: 'other', label: 'Otros' },
];

const USAGE_OPTIONS = [
    { id: 'chatgpt', label: 'Dudas a ChatGPT' },
    { id: 'work', label: 'Emails y trabajos' },
    { id: 'auto', label: 'Automatizaciones' },
    { id: 'none', label: 'Para nada' },
];

// ─── SCREEN 1: MEDIA TOP + ANSWER BUTTONS ────────────────────────────────────
const QuestionBinary = ({ onNext }: { onNext: (val: string) => void }) => {
    return (
        <View style={styles.heroScreen}>
            {/* Step Indicator 0/4 */}
            <View style={{ position: 'absolute', top: 16, left: 24, zIndex: 10 }}>
                <Text style={styles.qStepNum}>0/{TOTAL_Q_STEPS}</Text>
            </View>

            {/* TOP: Cinematic photo that fades to black */}
            <View style={styles.q1MediaContainer}>
                <Image
                    source={{ uri: 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=800&auto=format&fit=crop' }}
                    style={styles.q1MediaImage}
                    resizeMode="cover"
                />
                <LinearGradient
                    colors={['transparent', 'rgba(0,0,0,0.55)', '#000']}
                    style={styles.q1Gradient}
                />
            </View>

            {/* BOTTOM: Title + social proof + buttons */}
            <View style={styles.heroBottom}>
                <Text style={[styles.heroMainTitle, { textAlign: 'left' }]} numberOfLines={2} adjustsFontSizeToFit>Has hecho contenido{`\n`}con IA alguna vez?</Text>

                {/* Rating / Tech Badge */}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                    <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                    <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
                </View>

                {/* CTA Buttons - Swapped Order */}
                <TouchableOpacity style={styles.heroCta} onPress={() => onNext('no')} activeOpacity={0.85}>
                    <Text style={styles.heroCtaText}>No, es mi primera vez</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => onNext('yes')} activeOpacity={0.7}>
                    <Text style={styles.heroSecondaryLink}>Si, ya lo he probado</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
};

// ─── PHONE MOCKUP COMPONENT ───────────────────────────────────────────────────
const PhoneMockup = ({ children }: { children?: React.ReactNode }) => (
    <View style={styles.phoneFrame}>
        {/* Screen content takes full space */}
        <View style={styles.phoneScreen}>
            {children}
        </View>
        {/* Dynamic island */}
        <View style={styles.dynamicIsland} />
        {/* Home indicator */}
        <View style={styles.homeIndicator} />
    </View>
);

// ─── SCREEN 2: PHONE MOCKUP HERO (reference layout) ──────────────────────────
const VideoHero = ({ onNext, onLogin }: { onNext: () => void, onLogin: () => void }) => {
    const translateX = useRef(new Animated.Value(0)).current;

    const panResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 10,
            onPanResponderMove: (_, gs) => {
                if (gs.dx < 0) translateX.setValue(gs.dx);
            },
            onPanResponderRelease: (_, gs) => {
                if (gs.dx < -80) {
                    Animated.timing(translateX, {
                        toValue: -width,
                        duration: 250,
                        useNativeDriver: true,
                    }).start(() => onNext());
                } else {
                    Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
                }
            },
        })
    ).current;

    return (
        <Animated.View
            style={[styles.heroScreen, { transform: [{ translateX }] }]}
            {...panResponder.panHandlers}
        >
            {/* TOP: iPhone frame with video playing inside, floating on black */}
            <View style={styles.mockupContainer}>
                <PhoneMockup>
                    <Video
                        source={require('../assets/videos/onboarding_hero.mp4')}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode={ResizeMode.COVER}
                        shouldPlay
                        isLooping
                        isMuted
                    />
                </PhoneMockup>

            </View>

            {/* BOTTOM: Title + social proof + CTA */}
            <View style={styles.heroBottom}>
                <Text style={[styles.heroMainTitle, { textAlign: 'left' }]} numberOfLines={2} adjustsFontSizeToFit>Genera videos de{`\n`}Motion Control en 3 clicks.</Text>

                {/* Rating / Tech Badge */}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                    <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                    <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
                </View>

                {/* CTA */}
                <TouchableOpacity style={styles.heroCta} onPress={() => onNext()} activeOpacity={0.85}>
                    <Text style={styles.heroCtaText}>Empezar ahora</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onLogin} activeOpacity={0.7}>
                    <Text style={styles.heroSecondaryLink}>Ya tengo una cuenta</Text>
                </TouchableOpacity>
            </View>
        </Animated.View>
    );
};

// ─── SCREEN 3: BEFORE/AFTER CARD + HOLD BUTTON ────────────────────────────────
const RealismComparison = ({ onNext }: { onNext: () => void }) => {
    // Before/after divider - AUTOMATIC ANIMATION
    const dividerAnim = useRef(new Animated.Value(0)).current;

    // Hold button state
    const holdAnim = useRef(new Animated.Value(0)).current;
    const [isHolding, setIsHolding] = useState(false);

    // Animate Divider Loop
    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(dividerAnim, { toValue: 1, duration: 2000, useNativeDriver: false }), // Left to Right
                Animated.timing(dividerAnim, { toValue: 0, duration: 2000, useNativeDriver: false })  // Right to Left
            ])
        ).start();
    }, []);

    // Hold Button Logic
    const handlePressIn = () => {
        setIsHolding(true);
        Animated.timing(holdAnim, {
            toValue: 1,
            duration: 2000, // 2 seconds hold
            useNativeDriver: false,
        }).start(({ finished }) => {
            if (finished) {
                onNext();
            }
        });
    };

    const handlePressOut = () => {
        setIsHolding(false);
        Animated.timing(holdAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: false,
        }).start();
    };

    const CARD_H = height * 0.45; // Reduced height
    const CARD_W = width - 48;

    // Interpolate animated value to percentage width (0.2 to 0.8 range to avoid edges)
    const dividerWidth = dividerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [CARD_W * 0.2, CARD_W * 0.8]
    });

    return (
        <View style={styles.heroScreen}>
            {/* ── Before/After Card (In mockup container space) ── */}
            <View style={styles.mockupContainer}>
                <View style={[styles.baCard, { height: CARD_H, width: CARD_W }]}>
                    {/* AFTER (right side — full width underneath) */}
                    <Video
                        source={{ uri: 'https://cdn.pixabay.com/video/2023/10/22/186115-877653483_tiny.mp4' }}
                        style={StyleSheet.absoluteFillObject}
                        resizeMode={ResizeMode.COVER}
                        shouldPlay isLooping isMuted
                    />

                    {/* BEFORE (left side — clipped by divider) */}
                    <Animated.View style={[StyleSheet.absoluteFillObject, { width: dividerWidth, overflow: 'hidden' }]}>
                        <Video
                            source={{ uri: 'https://cdn.pixabay.com/video/2024/02/09/199958-911693740_tiny.mp4' }}
                            style={{ width: CARD_W, height: CARD_H }}
                            resizeMode={ResizeMode.COVER}
                            shouldPlay isLooping isMuted
                        />
                    </Animated.View>

                    {/* Divider line (Automatic) */}
                    <Animated.View style={[styles.baDivider, { left: dividerWidth }]} />
                </View>
            </View>

            {/* ── Text section (In heroBottom space) ── */}
            <View style={styles.heroBottom}>
                {/* Title exact match to VideoHero */}
                <Text style={[styles.heroMainTitle, { textAlign: 'left' }]} numberOfLines={2} adjustsFontSizeToFit>Consigue resultados hiperrealistas en 3 clicks.</Text>

                {/* Rating / Tech Badge - EXACTLY AS VIDEOHERO */}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                    <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                    <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
                </View>

                {/* ── Hold to Continue Button ── */}
                <View style={{ alignItems: 'center', width: '100%', marginBottom: 10 }}>
                    <TouchableOpacity
                        activeOpacity={1}
                        onPressIn={handlePressIn}
                        onPressOut={handlePressOut}
                        style={styles.holdBtnCircle}
                    >
                        {/* Ring BG */}
                        <View style={[styles.holdBtnRing, { borderColor: 'transparent', borderWidth: 0 }]} />

                        {/* Filling Circle */}
                        <Animated.View style={[
                            styles.holdBtnFill,
                            {
                                transform: [{ scale: holdAnim }],
                                opacity: holdAnim.interpolate({ inputRange: [0, 0.1], outputRange: [0, 1] })
                            }
                        ]} />

                        {/* Text/Icon */}
                        <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700', zIndex: 10 }}>PULSA</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

// ─── MECHANIC 4: TAP TO FILL CIRCLE ──────────────────────────────────────────
const MarketStats = ({ onNext }: { onNext: () => void }) => {
    const [taps, setTaps] = useState(0);
    const TOTAL = 8;
    const scale = useRef(new Animated.Value(1)).current;

    const handleTap = () => {
        const next = taps + 1;
        setTaps(next);
        Animated.sequence([
            Animated.spring(scale, { toValue: 1.15, useNativeDriver: true }),
            Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
        ]).start();
        if (next >= TOTAL) {
            setTimeout(() => onNext(), 300);
        }
    };

    const pct = Math.min(taps / TOTAL, 1);

    return (
        <View style={styles.centerContainer}>
            <Text style={styles.mechLabel}>TOCA PARA LLENAR EL CIRCULO</Text>
            <View style={styles.statCard}>
                <Text style={styles.statNumber}>83%</Text>
                <Text style={styles.statText}>de los creadores ya usan IA</Text>
            </View>
            <TouchableOpacity onPress={handleTap} activeOpacity={0.8}>
                <Animated.View style={[styles.circleContainer, { transform: [{ scale }] }]}>
                    <View style={[styles.circleBg, { borderColor: pct > 0 ? '#D4FF00' : '#333' }]}>
                        <Text style={styles.circleCount}>{taps}/{TOTAL}</Text>
                        <Text style={styles.circleSub}>taps</Text>
                    </View>
                </Animated.View>
            </TouchableOpacity>
            <Text style={styles.hintText}>
                {taps === 0 ? 'Toca el circulo' : taps < TOTAL ? `${TOTAL - taps} taps mas...` : 'Perfecto!'}
            </Text>
        </View>
    );
};

// ─── SHARED: QUESTION SCREEN LAYOUT ───────────────────────────────────────────

const TOTAL_Q_STEPS = 4; // Updated from 3 to 4

const QuestionScreen = ({
    stepNum, title, subtitle, children, onContinue, canContinue, onBack,
}: {
    stepNum: number; title: string; subtitle?: string;
    children: React.ReactNode; onContinue: () => void; canContinue: boolean;
    onBack?: () => void;
}) => {
    const fillAnim = useRef(new Animated.Value((stepNum - 1) / TOTAL_Q_STEPS)).current;

    React.useEffect(() => {
        // No animation needed without fill
    }, [stepNum]);



    const progressPct = (stepNum / TOTAL_Q_STEPS) * 100;

    return (
        <View style={styles.qScreenContainer}>




            {/* Question header */}
            <View style={styles.qScreenHeader}>
                <Text style={styles.qStepNum}>{stepNum}/{TOTAL_Q_STEPS}</Text>
                <Text style={styles.qTitle}>{title}</Text>
                {subtitle ? <Text style={styles.qSubtitle}>{subtitle}</Text> : null}
            </View>

            {/* Options */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                {children}
            </ScrollView>

            {/* Fixed Continue button */}
            <TouchableOpacity
                style={[styles.qContinueBtn, !canContinue && styles.qContinueBtnDisabled]}
                onPress={onContinue}
                disabled={!canContinue}
                activeOpacity={0.85}
            >
                <Text style={styles.qContinueBtnText}>Continuar</Text>
            </TouchableOpacity>
        </View>
    );
};

const RadioRow = ({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) => (
    <TouchableOpacity style={[styles.qOptionRow, selected && styles.qOptionRowSelected]} onPress={onPress} activeOpacity={0.7}>
        <Text style={[styles.qOptionLabel, selected && styles.qOptionLabelSelected]}>{label}</Text>
        <View style={[styles.qRadio, selected && styles.qRadioSelected]}>
            {selected && <View style={styles.qRadioDot} />}
        </View>
    </TouchableOpacity>
);

// ─── MECHANIC 5: MULTI-SELECT ──────────────────────────────────────────────────
const UserIntent = ({ onNext }: { onNext: (val: string[]) => void }) => {
    const [selected, setSelected] = useState<string[]>([]);
    const toggle = (id: string) => {
        setSelected(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };
    return (
        <QuestionScreen
            stepNum={3}
            title="¿Qué crearás con IA?"
            subtitle="Selecciona todas las que apliquen."
            onContinue={() => onNext(selected)}
            canContinue={selected.length > 0}
        >
            {INTENT_OPTIONS.map(opt => (
                <RadioRow key={opt.id} label={opt.label} selected={selected.includes(opt.id)} onPress={() => toggle(opt.id)} />
            ))}
        </QuestionScreen>
    );
};

// ─── MECHANIC 6: SINGLE-SELECT ────────────────────────────────────────────────
const CurrentUsage = ({ onNext }: { onNext: (val: string) => void }) => {
    const [selected, setSelected] = useState<string | null>(null);
    return (
        <QuestionScreen
            stepNum={1}
            title="¿Usas ya IA en tu día a día?"
            subtitle="Elige la opción que mejor te describe."
            onContinue={() => selected && onNext(selected)}
            canContinue={!!selected}
        >
            {USAGE_OPTIONS.map(opt => (
                <RadioRow key={opt.id} label={opt.label} selected={selected === opt.id} onPress={() => setSelected(opt.id)} />
            ))}
        </QuestionScreen>
    );
};

// ─── NAME INPUT SCREEN ────────────────────────────────────────────────────────
const NameInput = ({ onNext }: { onNext: (val: string) => void }) => {
    const [name, setName] = useState('');
    const trimmed = name.trim();
    // const fillPct = Math.min(trimmed.length / 10, 1) * 100; // Removed red fill
    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.qScreenContainer}>

                {/* Header */}
                <View style={styles.qScreenHeader}>
                    <Text style={styles.qStepNum}>2/{TOTAL_Q_STEPS}</Text>
                    <Text style={styles.qTitle}>{`¿Cómo te llamas?`}</Text>
                    <Text style={styles.qSubtitle}>Así personalizaremos tu experiencia.</Text>
                </View>

                {/* Text input */}
                <TextInput
                    style={styles.qNameInput}
                    placeholder="Tu nombre"
                    placeholderTextColor="#555"
                    value={name}
                    onChangeText={setName}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={() => trimmed && onNext(trimmed)}
                />

                <View style={{ flex: 1 }} />

                {/* Continue button */}
                <TouchableOpacity
                    style={[styles.qContinueBtn, !trimmed && styles.qContinueBtnDisabled]}
                    onPress={() => trimmed && onNext(trimmed)}
                    disabled={!trimmed}
                    activeOpacity={0.85}
                >
                    <Text style={styles.qContinueBtnText}>Continuar</Text>
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    );
};

// (Legacy components removed: VideoReplication, CustomInfluencer, SocialProof, HistoricalContext, ComparisonErrors)



// ─── SLIDE TO CONTINUE COMPONENT ──────────────────────────────────────────────
const SlideToContinue = ({ onComplete }: { onComplete: () => void }) => {
    const sliderWidth = width - 48; // aprox width
    const thumbSize = 52;
    // We'll manage pan state directly with useRef to avoid re-renders on move
    const pan = useRef(new Animated.Value(0)).current;
    const [complete, setComplete] = useState(false);

    // Layout constants
    const MAX_DRAG = sliderWidth - thumbSize - 8; // 8 = padding inside container

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderGrant: () => {
                // Initialize offset if needed, or simply work with raw dx
            },
            onPanResponderMove: (_, gesture) => {
                if (complete) return;
                // Clamp manual move
                const val = Math.max(0, Math.min(gesture.dx, MAX_DRAG));
                pan.setValue(val);
            },
            onPanResponderRelease: (_, gesture) => {
                if (complete) return;
                if (gesture.dx > MAX_DRAG * 0.75) { // Threshold 75%
                    setComplete(true);
                    Animated.timing(pan, {
                        toValue: MAX_DRAG,
                        useNativeDriver: false,
                        duration: 200,
                    }).start(() => {
                        onComplete();
                    });
                } else {
                    Animated.spring(pan, {
                        toValue: 0,
                        useNativeDriver: false,
                        bounciness: 10,
                    }).start();
                }
            },
        })
    ).current;

    return (
        <View style={{
            width: sliderWidth, height: 60, borderRadius: 30, backgroundColor: '#222', justifyContent: 'center', padding: 4, overflow: 'hidden'
        }}>
            <View style={{ position: 'absolute', width: '100%', alignItems: 'center' }}>
                <Text style={{ color: '#666', fontSize: 14, fontWeight: '600', letterSpacing: 1 }}>
                    DESLIZA
                </Text>
            </View>
            {/* Fill Bar */}
            <Animated.View
                style={{
                    position: 'absolute',
                    left: 0,
                    top: 4,
                    height: 52,
                    borderRadius: 26,
                    backgroundColor: '#D4FF00', // Solid matching yellow
                    width: Animated.add(pan, 52), // Overlap knob
                }}
            />
            <Animated.View
                {...panResponder.panHandlers}
                style={{
                    width: 52, height: 52, borderRadius: 26,
                    backgroundColor: '#D4FF00', justifyContent: 'center', alignItems: 'center',
                    transform: [{ translateX: pan }]
                }}
            >
                <ChevronRight color="#000" size={28} />
            </Animated.View>
        </View>
    );
};

const DoubleTapButton = ({ onNext }: { onNext: () => void }) => {
    const lastTap = useRef<number>(0);
    const [taps, setTaps] = useState(0);

    const handlePress = () => {
        const now = Date.now();
        const DOUBLE_PRESS_DELAY = 400; // ms
        if (now - lastTap.current < DOUBLE_PRESS_DELAY) {
            onNext();
            setTaps(0);
        } else {
            lastTap.current = now;
            setTaps(1);
            // reset taps visual after delay
            setTimeout(() => {
                if (Date.now() - lastTap.current >= DOUBLE_PRESS_DELAY) {
                    setTaps(0);
                }
            }, DOUBLE_PRESS_DELAY);
        }
    };

    return (
        <TouchableOpacity
            style={[styles.simplicityBtn, { backgroundColor: taps === 1 ? '#D4FF00' : '#FFF' }]}
            onPress={handlePress}
            activeOpacity={0.8}
        >
            <Text style={styles.simplicityBtnText}>
                {taps === 1 ? '¡Dale otra vez!' : 'Doble toque para continuar'}
            </Text>
        </TouchableOpacity>
    );
};

// ─── SIMPLICITY SCREEN COMPONENT (Dark, Text-Heavy, Elegant) ───────────────────
const SimplicityScreen = ({
    headline, subheadline, reinforcement, visual, onNext, canContinue = true, stepLabel, title, interactionType = 'slide'
}: {
    headline: string; subheadline: string; reinforcement?: string;
    visual?: React.ReactNode; onNext: () => void; canContinue?: boolean; stepLabel?: string; title?: string;
    interactionType?: 'slide' | 'double_tap';
}) => {
    return (
        <View style={styles.simplicityContainer}>
            <View style={{ position: 'absolute', top: 16, left: 24, zIndex: 10, flexDirection: 'row', gap: 8 }}>
                {stepLabel && <Text style={styles.qStepNum}>{stepLabel}</Text>}
            </View>

            {/* Visual Section (Top/Middle) */}
            <View style={styles.simplicityVisual}>
                {visual}
            </View>

            {/* Text Content (Bottom) */}
            <View style={styles.simplicityContent}>
                <Text style={styles.simplicityHead}>{headline}</Text>
                {subheadline ? <Text style={styles.simplicitySub}>{subheadline}</Text> : null}
                {reinforcement && (
                    <Text style={styles.simplicityReinforce}>{reinforcement}</Text>
                )}

                {interactionType === 'slide' ? (
                    <SlideToContinue onComplete={onNext} />
                ) : (
                    <DoubleTapButton onNext={onNext} />
                )}
            </View>
        </View>
    );
};

// ─── 6a. EXPLAIN INFLUENCER ──────────────────────────────────────────────────
const ExplainInfluencer = ({ onNext }: { onNext: () => void }) => (
    <SimplicityScreen
        stepLabel={`4/${TOTAL_Q_STEPS}`}
        title="Motion Control"
        headline="Crea tu propio Influencer AI."
        subheadline=""
        reinforcement="La nueva era de la influencia."
        onNext={onNext}
        visual={
            <View style={styles.simplicityVisualBox}>
                <Image
                    source={{ uri: 'https://images.unsplash.com/photo-1616766098956-c81f12114571?q=80&w=600' }}
                    style={styles.simplicityImage}
                />
                <LinearGradient colors={['transparent', '#000']} style={StyleSheet.absoluteFill} />
            </View>
        }
    />
);

// ─── 6b. EXPLAIN FREEDOM ──────────────────────────────────────────────────────
const ExplainFreedom = ({ onNext }: { onNext: () => void }) => (
    <SimplicityScreen
        stepLabel={`4/${TOTAL_Q_STEPS}`}
        title="Motion Control"
        headline="Libertad Creativa Total."
        subheadline=""
        reinforcement="Tu imaginación es el único límite."
        onNext={onNext}
        visual={
            <View style={styles.simplicityVisualBox}>
                <Image
                    source={{ uri: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=800' }}
                    style={styles.simplicityImage}
                />
                <LinearGradient colors={['transparent', '#000']} style={StyleSheet.absoluteFill} />
            </View>
        }
    />
);

// ─── 6c. CHOOSE PATH ────────────────────────────────────────────────────────
// ─── 6c. CHOOSE PATH (Refactored to match Simplicity style) ───────────────────
const ChoosePath = ({ onNext }: { onNext: (path: string) => void }) => {
    const [selected, setSelected] = useState<string | null>(null);

    return (
        <View style={[styles.simplicityContainer, { paddingBottom: 15 }]}>
            {/* Header Area */}
            <View style={{ position: 'absolute', top: 16, left: 24, zIndex: 10, flexDirection: 'row', gap: 8 }}>
                <Text style={styles.qStepNum}>4/{TOTAL_Q_STEPS}</Text>
            </View>

            {/* Visual Section (Moved even higher UP) */}
            <View style={[styles.simplicityVisual, { flex: 0.45, marginTop: -250, marginBottom: 50 }]}>
                <View style={styles.simplicityVisualBox}>
                    <Video
                        source={{ uri: 'https://cdn.pixabay.com/video/2023/04/28/160759-822167664_tiny.mp4' }} // Abstract/Tech video
                        style={styles.simplicityImage}
                        resizeMode={ResizeMode.COVER}
                        shouldPlay isLooping isMuted
                    />
                    {/* Partial gradient at bottom */}
                    <LinearGradient
                        colors={['transparent', 'transparent', 'rgba(0,0,0,0.8)']}
                        style={StyleSheet.absoluteFill}
                    />
                </View>
            </View>

            {/* Content Section (Lowered, title closer to buttons) */}
            <View style={[styles.simplicityContent, { gap: 10 }]}>
                <Text style={styles.simplicityHead}>¿Cuál es tu objetivo?</Text>

                <View style={{ gap: 10 }}>
                    <TouchableOpacity
                        style={[styles.pathCard, selected === 'influencer' && styles.pathCardSelected]}
                        onPress={() => setSelected('influencer')}
                        activeOpacity={0.8}
                    >
                        <View style={styles.pathIconBox}>
                            <User color={selected === 'influencer' ? '#000' : '#FFF'} size={24} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.pathTitle, selected === 'influencer' && styles.pathTitleSelected]}>Influencer de IA</Text>
                            <Text style={styles.pathDesc}>Quiero ser una estrella virtual.</Text>
                        </View>
                        {selected === 'influencer' && <View style={styles.checkCircle}><Check size={14} color="#000" /></View>}
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.pathCard, selected === 'freedom' && styles.pathCardSelected]}
                        onPress={() => setSelected('freedom')}
                        activeOpacity={0.8}
                    >
                        <View style={styles.pathIconBox}>
                            <Sparkles color={selected === 'freedom' ? '#000' : '#FFF'} size={24} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.pathTitle, selected === 'freedom' && styles.pathTitleSelected]}>Libertad Creativa</Text>
                            <Text style={styles.pathDesc}>Quiero crear arte sin límites.</Text>
                        </View>
                        {selected === 'freedom' && <View style={styles.checkCircle}><Check size={14} color="#000" /></View>}
                    </TouchableOpacity>
                </View>

                {/* Button logic */}
                <TouchableOpacity
                    style={[styles.simplicityBtn, !selected && { opacity: 0.5 }]}
                    onPress={() => selected && onNext(selected)}
                    disabled={!selected}
                    activeOpacity={0.8}
                >
                    <Text style={styles.simplicityBtnText}>Continuar</Text>
                </TouchableOpacity>
            </View>
        </View >
    );
};

// ─── 7. WOW STANDOUT (Appeal to "Not being average") ──────────────────────────
const WowStandout = ({ onNext }: { onNext: () => void }) => (
    <SimplicityScreen
        headline={`Destaca entre\nla multitud.`}
        subheadline={`El contenido promedio es invisible.\nCrea videos imposibles de ignorar.`}
        interactionType="double_tap"
        onNext={onNext}
        visual={
            <View style={styles.simplicityVisualBox}>
                <Video
                    source={{ uri: 'https://cdn.pixabay.com/video/2023/09/24/181956-867808709_tiny.mp4' }}
                    style={styles.simplicityImage}
                    resizeMode={ResizeMode.COVER}
                    shouldPlay isLooping isMuted
                />
                <LinearGradient colors={['transparent', '#000']} style={StyleSheet.absoluteFill} />
            </View>
        }
    />
);

// ─── 8. FOMO PAIN (Appeal to Pain/Loss) ───────────────────────────────────────
const FomoPain = ({ onNext }: { onNext: () => void }) => (
    <SimplicityScreen
        headline={`No te quedes\natrás.`}
        subheadline={`La IA está redefiniendo el juego.\nO la dominas, o compites en desventaja.`}
        interactionType="double_tap"
        onNext={onNext}
        visual={
            <View style={styles.simplicityVisualBox}>
                <Video
                    source={{ uri: 'https://cdn.pixabay.com/video/2023/11/19/189704-886227076_tiny.mp4' }}
                    style={styles.simplicityImage}
                    resizeMode={ResizeMode.COVER}
                    shouldPlay isLooping isMuted
                />
                <LinearGradient colors={['transparent', '#000']} style={StyleSheet.absoluteFill} />
            </View>
        }
    />
);


// ─── 11. DIFFERENTIATION ───────────────────────────────────────────────────────
const Differentiation = ({ onNext }: { onNext: () => void }) => (
    <SimplicityScreen
        headline="Si parece falso, no funciona."
        subheadline={`Movimiento natural. Control preciso.\nSin errores absurdos.`}
        reinforcement=""
        onNext={onNext}
        visual={
            <View style={styles.diffContainer}>
                {/* Bad Example */}
                <View style={styles.diffBad}>
                    <Text style={styles.diffLabelRed}>OTROS</Text>
                    <Image
                        source={{ uri: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=400&blur=10' }} // Intentionally blurry/weird
                        style={styles.diffImg}
                    />
                    <View style={styles.diffX}><Text style={{ color: '#FFF' }}>✕</Text></View>
                </View>
                {/* Good Example */}
                <View style={styles.diffGood}>
                    <Text style={styles.diffLabelGreen}>MOTION CONTROL</Text>
                    <Image
                        source={{ uri: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=400' }}
                        style={styles.diffImg}
                    />
                    <View style={styles.diffCheck}><Check color="#000" size={16} /></View>
                </View>
            </View>
        }
    />
);

// ─── SCREEN: APP DEMO HOME ─────────────────────────────────────────────────────
const AppDemoHome = ({ onNext }: { onNext: () => void }) => (
    <View style={styles.simplicityContainer}>
        {/* Visual Section: Phone Mockup (Expands to push content down) */}
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
            <PhoneMockup>
                <Video
                    source={{ uri: 'https://cdn.pixabay.com/video/2023/10/22/186115-877653483_tiny.mp4' }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode={ResizeMode.COVER}
                    shouldPlay
                    isLooping
                    isMuted
                />
            </PhoneMockup>
        </View>

        {/* Text Content (Anchored at bottom) */}
        <View style={styles.simplicityContent}>
            <Text style={styles.simplicityHead}>{`Control total\nde movimiento`}</Text>

            {/* Rating / Tech Badge for consistency */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
            </View>

            <TouchableOpacity style={styles.simplicityBtn} onPress={onNext} activeOpacity={0.8}>
                <Text style={styles.simplicityBtnText}>Continuar</Text>
            </TouchableOpacity>
        </View>
    </View>
);

// ─── SCREEN: APP DEMO CREATE ───────────────────────────────────────────────────
const AppDemoCreate = ({ onNext }: { onNext: () => void }) => (
    <View style={styles.simplicityContainer}>
        {/* Visual Section: Phone Mockup (Expands to push content down) */}
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
            <PhoneMockup>
                <Video
                    source={{ uri: 'https://cdn.pixabay.com/video/2023/09/24/181956-867808709_tiny.mp4' }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode={ResizeMode.COVER}
                    shouldPlay
                    isLooping
                    isMuted
                />
            </PhoneMockup>
        </View>

        {/* Text Content (Anchored at bottom) */}
        <View style={styles.simplicityContent}>
            <Text style={styles.simplicityHead}>{`Crea imágenes\ndesde cero`}</Text>

            {/* Rating / Tech Badge for consistency */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
            </View>

            <TouchableOpacity style={styles.simplicityBtn} onPress={onNext} activeOpacity={0.8}>
                <Text style={styles.simplicityBtnText}>Continuar</Text>
            </TouchableOpacity>
        </View>
    </View>
);

// ─── SCREEN: WOW CLOSE (big video + text, like screen 1 but bigger video) ──────
const WowClose = ({ onNext, onLogin }: { onNext: () => void, onLogin: () => void }) => (
    <View style={styles.heroScreen}>
        {/* BIG video area — 70% of screen */}
        <View style={styles.wowMediaContainer}>
            <Video
                source={{ uri: 'https://cdn.pixabay.com/video/2023/10/22/186115-877653483_tiny.mp4' }}
                style={{ width: '100%', height: '100%' }}
                resizeMode={ResizeMode.COVER}
                shouldPlay isLooping isMuted
            />
            <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.4)', '#000']}
                style={styles.q1Gradient}
            />
        </View>
        {/* Bottom text + CTA */}
        <View style={styles.heroBottom}>
            <Text style={styles.heroMainTitle}>Empieza a crear{`\n`}hoy mismo.</Text>

            {/* Rating / Tech Badge (Updated to match request) */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: '#888', fontSize: 13, fontWeight: '500', marginRight: 8 }}>Kling AI Technology</Text>
                <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700', marginRight: 4 }}>4.9/5</Text>
                <Text style={{ color: '#D4FF00', fontSize: 13, letterSpacing: 2 }}>★★★★★</Text>
            </View>

            <TouchableOpacity style={styles.heroCta} onPress={onNext} activeOpacity={0.85}>
                <Text style={styles.heroCtaText}>Ver planes</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onLogin} activeOpacity={0.7}>
                <Text style={styles.heroSecondaryLink}>Ya tengo una cuenta</Text>
            </TouchableOpacity>
        </View>
    </View>
);

// ─── NEW STEP: APP REVIEW ─────────────────────────────────────────────────────
const AppReview = ({ onNext }: { onNext: () => void }) => {
    const [rating, setRating] = useState(0);

    return (
        <View style={styles.simplicityContainer}>
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 24 }}>
                <View style={{ alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.simplicityHead, { textAlign: 'center' }]}>Ayúdanos a crecer 🚀</Text>
                    <Text style={[styles.simplicitySub, { textAlign: 'center', maxWidth: 320 }]}>
                        Somos un proyecto joven y tu valoración en la App Store es vital para nosotros.{'\n'}
                        ¡Gracias por formar parte de esta historia!
                    </Text>
                </View>

                {/* Stars */}
                <View style={{ flexDirection: 'row', gap: 12 }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity key={star} onPress={() => setRating(star)} activeOpacity={0.7}>
                            <Text style={{ fontSize: 42, color: star <= rating ? '#D4FF00' : '#333' }}>★</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            <TouchableOpacity
                style={[styles.simplicityBtn, !rating && { opacity: 0.5 }]}
                onPress={() => rating > 0 && onNext()}
                disabled={!rating}
                activeOpacity={0.8}
            >
                <Text style={styles.simplicityBtnText}>Continuar</Text>
            </TouchableOpacity>
        </View>
    );
};

// ─── MAIN SCREEN ──────────────────────────────────────────────────────────────
export default function OnboardingScreen() {
    const router = useRouter();
    const setHasSeenOnboarding = useStore(state => state.setHasSeenOnboarding);
    const [stepIndex, setStepIndex] = useState(0);
    const [userData, setUserData] = useState<any>({});

    const currentStep = STEPS[stepIndex];

    const nextStep = useCallback((data?: any) => {
        if (data !== undefined) {
            setUserData((prev: any) => ({ ...prev, [currentStep.id]: data }));
        }
        if (stepIndex < STEPS.length - 1) {
            setStepIndex(s => s + 1);
        } else {
            completeOnboarding();
        }
    }, [stepIndex, currentStep]);

    const completeOnboarding = () => {
        setHasSeenOnboarding(true);
        router.replace('/auth');
    };

    const renderContent = () => {
        switch (currentStep.type) {
            case 'question_binary': return <QuestionBinary onNext={(val) => nextStep(val)} />;
            case 'video_hero': return <VideoHero onNext={() => nextStep()} onLogin={completeOnboarding} />;
            case 'comparison': return <RealismComparison onNext={() => nextStep()} />;
            case 'impact_stat': return <MarketStats onNext={() => nextStep()} />;
            case 'selection_multi': return <UserIntent onNext={(val) => nextStep(val)} />;
            case 'selection_single': return <CurrentUsage onNext={(val) => nextStep(val)} />;
            case 'name_input': return <NameInput onNext={(val) => nextStep(val)} />;

            // New Selection Flow
            case 'explain_influencer': return <ExplainInfluencer onNext={() => nextStep()} />;
            case 'explain_freedom': return <ExplainFreedom onNext={() => nextStep()} />;
            case 'choose_path': return <ChoosePath onNext={(val) => nextStep(val)} />;

            // 5 New Simplicity Screens
            case 'wow_standout': return <WowStandout onNext={() => nextStep()} />;
            case 'fomo_pain': return <FomoPain onNext={() => nextStep()} />;
            // App Review
            case 'app_review': return <AppReview onNext={() => nextStep()} />;
            // Functionality & Close
            case 'app_demo_home': return <AppDemoHome onNext={() => nextStep()} />;
            case 'app_demo_create': return <AppDemoCreate onNext={() => nextStep()} />;
            case 'wow_close': return <WowClose onNext={() => nextStep()} onLogin={completeOnboarding} />;
            case 'paywall': return <PricingScreen isOnboarding={true} onComplete={completeOnboarding} />;
            default: return null;
        }
    };

    const progressPct = (stepIndex / (STEPS.length - 1)) * 100;

    return (
        <View style={styles.container}>
            <StatusBar style="light" />
            {currentStep.type !== 'paywall' && (
                <View style={styles.globalProgressBarContainer}>
                    <View style={[styles.globalProgressBarFill, { width: `${progressPct}%` }]} />
                </View>
            )}
            {currentStep.type === 'paywall' ? (
                renderContent()
            ) : (
                <SafeAreaView style={styles.safeArea}>
                    {renderContent()}
                </SafeAreaView>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    safeArea: { flex: 1 },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    contentContainer: { flex: 1, padding: 24, paddingTop: 40 },
    fullScreenContainer: { flex: 1, position: 'relative' },
    bgContainer: { flex: 1, position: 'relative' },
    fullTouchable: { flex: 1 },
    bgVideo: { width: '100%', height: '100%', position: 'absolute' },
    gradientOverlay: { ...StyleSheet.absoluteFillObject },

    // Screen 1 specific
    q1MediaContainer: {
        height: height * 0.52,
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
    },
    q1MediaImage: {
        width: '100%',
        height: '100%',
    },
    q1Gradient: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: '60%',
    },
    q1BottomSheet: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 8,
        paddingBottom: 24,
        backgroundColor: '#000',
    },
    q1Title: {
        fontSize: 28,
        fontWeight: '900',
        color: '#FFF',
        letterSpacing: -0.5,
    },
    q1Subtitle: {
        fontSize: 15,
        color: '#888',
        marginTop: 4,
    },

    // Progress bar
    progressBarContainer: {
        height: 3,
        backgroundColor: '#1A1A1A',
        width: '100%',
        position: 'absolute',
        bottom: 0,
        zIndex: 10,
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#D4FF00',
    },

    // Mechanic label
    mechLabel: {
        color: '#555',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        textTransform: 'uppercase',
        marginBottom: 8,
        textAlign: 'center',
    },

    // Hint text
    hintText: {
        color: '#555',
        fontSize: 13,
        marginTop: 16,
        textAlign: 'center',
    },

    // Buttons
    primaryBtn: {
        backgroundColor: '#FFF',
        width: '100%',
        paddingVertical: 18,
        borderRadius: 30,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 16,
    },
    primaryBtnText: { color: '#000', fontSize: 18, fontWeight: '700' },

    // Binary buttons
    binaryBtnContainer: { flexDirection: 'row', gap: 16, marginTop: 20, width: '100%' },
    binaryBtn: {
        flex: 1,
        backgroundColor: '#1E1E1E',
        paddingVertical: 22,
        borderRadius: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
    },
    binaryBtnSelected: { borderColor: '#D4FF00', backgroundColor: 'rgba(212,255,0,0.08)' },
    binaryBtnText: { color: '#FFF', fontSize: 20, fontWeight: '700' },
    binaryBtnTextSelected: { color: '#D4FF00' },

    // Typography
    bigQuestion: { color: '#FFF', fontSize: 22, fontWeight: '800', textAlign: 'left', lineHeight: 30, marginTop: 8 },
    heroTitle: { color: '#FFF', fontSize: 34, fontWeight: '900', textAlign: 'left', lineHeight: 40, marginBottom: 16 },
    headerTitle: { color: '#FFF', fontSize: 26, fontWeight: '800', marginBottom: 20, textAlign: 'center' },
    questionTitle: { color: '#FFF', fontSize: 26, fontWeight: '800', marginBottom: 20 },

    // Swipe indicators
    swipeIndicator: { marginTop: 30, alignItems: 'center' },
    swipeUpIndicator: { marginTop: 20, alignItems: 'center' },
    swipeArrow: { color: '#D4FF00', fontSize: 22, fontWeight: '900', letterSpacing: 4 },

    // Bottom content (for video screens)
    bottomContent: { position: 'absolute', bottom: 40, width: '100%', paddingHorizontal: 24 },

    // Hold button
    holdBtn: {
        backgroundColor: '#1E1E1E',
        paddingVertical: 20,
        paddingHorizontal: 40,
        borderRadius: 30,
        borderWidth: 1,
        borderColor: '#333',
        marginTop: 20,
    },
    holdBtnActive: { borderColor: '#D4FF00' },
    holdBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },

    // Hold progress bar
    holdBarContainer: {
        width: '80%',
        height: 4,
        backgroundColor: '#1A1A1A',
        borderRadius: 2,
        marginTop: 24,
        overflow: 'hidden',
    },
    holdBarFill: { height: '100%', backgroundColor: '#D4FF00', borderRadius: 2 },
    holdBarLabel: { color: '#555', fontSize: 12, marginTop: 8, textAlign: 'center' },

    // Comparison
    comparisonContainer: {
        width: '100%',
        height: height * 0.38,
        borderRadius: 24,
        overflow: 'hidden',
        marginBottom: 24,
    },
    comparisonImage: { width: '100%', height: '100%' },

    // Circle tap mechanic
    circleContainer: { width: 140, height: 140, justifyContent: 'center', alignItems: 'center' },
    circleBg: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#1A1A1A',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: '#333',
    },
    circleCount: { color: '#FFF', fontSize: 28, fontWeight: '900' },
    circleSub: { color: '#888', fontSize: 12 },

    // Stats
    statCard: { marginBottom: 30, alignItems: 'center' },
    statNumber: { fontSize: 72, fontWeight: '900', color: '#D4FF00' },
    statText: { color: '#FFF', fontSize: 16, textAlign: 'center', maxWidth: 200 },

    // Options
    optionCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#111',
        padding: 20,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#222',
    },
    optionCardSelected: { backgroundColor: 'rgba(212, 255, 0, 0.1)', borderColor: '#D4FF00' },
    optionLabel: { color: '#FFF', fontSize: 16, fontWeight: '600' },
    optionLabelSelected: { color: '#D4FF00' },

    // Demo
    demoContainer: { gap: 12, marginVertical: 20 },
    demoBox: { width: '100%', height: 130, backgroundColor: '#222', borderRadius: 12, overflow: 'hidden' },
    demoLabel: { color: '#EEE', fontSize: 12, fontWeight: '600', marginBottom: 4 },
    demoVideo: { width: '100%', height: '100%' },
    subtext: { color: '#888', textAlign: 'center', marginTop: 12 },

    // Triple tap
    tripleTapBtn: {
        width: 160,
        height: 160,
        borderRadius: 80,
        backgroundColor: '#1A1A1A',
        borderWidth: 2,
        borderColor: '#D4FF00',
        justifyContent: 'center',
        alignItems: 'center',
        alignSelf: 'center',
    },
    tripleTapCount: { color: '#D4FF00', fontSize: 36, fontWeight: '900' },
    tripleTapLabel: { color: '#888', fontSize: 12, marginTop: 4 },

    // Process
    processContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 30 },
    processStep: { alignItems: 'center', gap: 8 },
    iconBox: {
        width: 60, height: 60, borderRadius: 16, backgroundColor: '#222',
        justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#333', overflow: 'hidden',
    },
    processImg: { width: '100%', height: '100%' },
    processText: { color: '#AAA', fontSize: 12, fontWeight: '600' },
    plus: { color: '#FFF', fontSize: 24, fontWeight: '300' },

    // Social proof
    impactNumber: { color: '#FFF', fontSize: 42, fontWeight: '900' },
    impactLabel: { color: '#888', fontSize: 16, marginBottom: 20 },
    flagsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
    flagText: { color: '#666', fontSize: 14, fontWeight: '700', letterSpacing: 1 },

    // History
    historyTitle: { color: '#FFF', fontSize: 28, fontWeight: '900', textAlign: 'center', marginBottom: 20 },
    historySub: { color: '#AAA', fontSize: 16, textAlign: 'center', lineHeight: 24 },
    divider: { width: 60, height: 1, backgroundColor: '#222', marginVertical: 24, alignSelf: 'center' },
    pulseText: { color: '#D4FF00', fontSize: 18, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', textAlign: 'center', marginTop: 20 },

    // Errors
    glitchContainer: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 24 },
    badExample: {
        flex: 1, height: 160, backgroundColor: 'rgba(255, 59, 48, 0.1)', borderRadius: 16,
        borderWidth: 1, borderColor: 'rgba(255, 59, 48, 0.3)', justifyContent: 'center', alignItems: 'center', gap: 8,
    },
    goodExample: {
        flex: 1, height: 160, backgroundColor: 'rgba(212, 255, 0, 0.1)', borderRadius: 16,
        borderWidth: 1, borderColor: 'rgba(212, 255, 0, 0.3)', justifyContent: 'center', alignItems: 'center', gap: 8,
    },
    badText: { color: '#FF3B30', fontWeight: '600' },
    goodText: { color: '#D4FF00', fontWeight: '600' },
    vsBadge: {
        backgroundColor: '#FFF', width: 30, height: 30, borderRadius: 15,
        justifyContent: 'center', alignItems: 'center', position: 'absolute', left: '50%', marginLeft: -15, zIndex: 10,
    },
    vsText: { fontWeight: '900', fontSize: 10 },
    impactTextSmall: { color: '#FFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },

    // Emotional
    emotionalTitle: { color: '#FFF', fontSize: 34, fontWeight: '900', marginBottom: 24 },
    bulletList: { gap: 14 },
    bulletItem: { color: '#DDD', fontSize: 18, fontWeight: '500' },

    // ── Hero layout (screens 1 & 2) ──────────────────────────────────────────
    heroScreen: {
        flex: 1,
        backgroundColor: '#000',
    },
    mockupContainer: {
        height: height * 0.62,
        width: '100%',
        backgroundColor: '#000',
        alignItems: 'center',
        justifyContent: 'center',
    },
    mockupImage: {
        width: '75%',
        height: '95%',
    },
    heroBottom: {
        flex: 1,
        paddingHorizontal: 24,
        paddingBottom: 24,
        justifyContent: 'flex-end',
        gap: 20, // More breathing room
    },
    heroMainTitle: {
        color: '#FFF',
        fontSize: 30,
        fontWeight: '900',
        lineHeight: 36,
        letterSpacing: -0.5,
    },
    socialProofRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    laurel: {
        color: '#FFF',
        fontSize: 28,
        lineHeight: 32,
    },
    socialProofText: {
        flexDirection: 'column',
    },
    socialProofNumber: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '800',
    },
    socialProofStars: {
        color: '#AAA',
        fontSize: 11,
    },
    heroCta: {
        backgroundColor: '#FFF',
        width: '100%',
        paddingVertical: 20,
        borderRadius: 50,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroCtaText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '800',
    },
    heroSecondaryLink: {
        color: '#888',
        fontSize: 14,
        textAlign: 'center',
        marginTop: 4,
    },

    // ── Phone mockup frame ────────────────────────────────────────────────────
    phoneFrame: {
        width: width * 0.58,
        height: height * 0.52,
        backgroundColor: '#111',
        borderRadius: 44,
        borderWidth: 2.5,
        borderColor: '#3A3A3A',
        alignItems: 'center',
        overflow: 'hidden',
        // removed paddings for full bleed
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.8,
        shadowRadius: 20,
        elevation: 20,
    },
    dynamicIsland: {
        position: 'absolute',
        top: 14,
        alignSelf: 'center',
        width: 90,
        height: 26,
        backgroundColor: '#000',
        borderRadius: 20,
        zIndex: 10,
    },
    phoneScreen: {
        flex: 1,
        width: '100%',
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    homeIndicator: {
        position: 'absolute',
        bottom: 10,
        alignSelf: 'center',
        width: 100,
        height: 4,
        backgroundColor: 'rgba(255,255,255,0.5)',
        borderRadius: 2,
        zIndex: 10,
    },

    // ── Screen 3: Before/After + Drag Slider ─────────────────────────────────
    screen3Container: {
        flex: 1,
        backgroundColor: '#000',
        paddingTop: 52,
        paddingHorizontal: 24,
        paddingBottom: 32,
        justifyContent: 'space-between',
    },
    baCard: {
        borderRadius: 20,
        overflow: 'hidden',
        backgroundColor: '#111',
        alignSelf: 'center',
    },
    baLabel: {
        position: 'absolute',
        top: 12,
        backgroundColor: 'rgba(0,0,0,0.55)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    baLabelText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.5,
    },
    baDivider: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        width: 2,
        backgroundColor: '#FFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    baDividerHandle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#FFF',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.4,
        shadowRadius: 6,
        elevation: 6,
    },
    screen3Text: {
        paddingTop: 28,
        paddingBottom: 8,
        gap: 8,
    },
    screen3Title: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    screen3Sub: {
        color: '#888',
        fontSize: 15,
        lineHeight: 22,
    },
    holdBtnCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#111',
        overflow: 'hidden',
    },
    holdBtnRing: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        borderRadius: 50,
        borderWidth: 4,
        borderColor: '#333',
    },
    holdBtnFill: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        borderRadius: 50,
        backgroundColor: '#D4FF00',
    },

    // ── App Demo screens (phone mockup + text) ────────────────────────────────
    appDemoContainer: {
        flex: 1,
        backgroundColor: '#000',
        paddingHorizontal: 24,
        paddingTop: 32,
        paddingBottom: 32,
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    appDemoMockupWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    appDemoText: {
        width: '100%',
        gap: 10,
        paddingVertical: 20,
    },
    appDemoTitle: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        lineHeight: 34,
        letterSpacing: -0.4,
    },
    appDemoSub: {
        color: '#888',
        fontSize: 15,
        lineHeight: 22,
    },

    // ── WOW close screen (bigger video area) ──────────────────────────────────
    wowMediaContainer: {
        height: height * 0.70,
        width: '100%',
        overflow: 'hidden',
    },

    // ── Question screens (shared layout) ─────────────────────────────────────
    qScreenContainer: {
        flex: 1,
        backgroundColor: '#000',
        paddingHorizontal: 24,
        paddingTop: 16,
        paddingBottom: 24,
        overflow: 'hidden',
    },
    // Phone Mockup (Reduced Size) - Removed duplicate
    // Animated red fill from bottom
    // Animated red fill from bottom
    qFillBg: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#C0392B',
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        zIndex: 0,
    },
    qBackBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#1A1A1A',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
        zIndex: 1,
    },
    qBackArrow: {
        color: '#FFF',
        fontSize: 20,
        fontWeight: '700',
    },
    qScreenHeader: {
        marginBottom: 28,
        zIndex: 1,
    },
    qStepNum: {
        color: '#888',
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 6,
    },
    qTitle: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        lineHeight: 34,
        letterSpacing: -0.3,
    },
    qSubtitle: {
        color: '#888',
        fontSize: 14,
        marginTop: 6,
        lineHeight: 20,
    },
    qOptionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#141414',
        borderRadius: 14,
        paddingVertical: 18,
        paddingHorizontal: 18,
        borderWidth: 1,
        borderColor: '#222',
        zIndex: 1,
    },
    qOptionRowSelected: {
        borderColor: '#FFF',
        backgroundColor: '#1C1C1C',
    },
    qOptionLabel: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
    qOptionLabelSelected: {
        color: '#FFF',
        fontWeight: '700',
    },
    qRadio: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#444',
        justifyContent: 'center',
        alignItems: 'center',
    },
    qRadioSelected: {
        borderColor: '#FFF',
    },
    qRadioDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#FFF',
    },
    qContinueBtn: {
        backgroundColor: '#FFF',
        borderRadius: 30,
        paddingVertical: 18,
        alignItems: 'center',
        marginTop: 16,
        zIndex: 1,
    },
    qContinueBtnDisabled: {
        opacity: 0.35,
    },
    qContinueBtnText: {
        color: '#000',
        fontSize: 17,
        fontWeight: '800',
    },
    qNameInput: {
        backgroundColor: '#141414',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#333',
        color: '#FFF',
        fontSize: 20,
        fontWeight: '600',
        paddingVertical: 18,
        paddingHorizontal: 18,
        zIndex: 1,
    },
    qTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 28,
        zIndex: 1,
    },
    qProgressTrack: {
        flex: 1,
        height: 4,
        backgroundColor: '#2A2A2A',
        borderRadius: 2,
        overflow: 'hidden',
    },
    qProgressFill: {
        height: '100%',
        backgroundColor: '#FFF',
        borderRadius: 2,
    },
    globalProgressBarContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 6,
        backgroundColor: '#333',
        zIndex: 100,
    },
    globalProgressBarFill: {
        height: '100%',
        backgroundColor: '#D4FF00',
    },

    // ─── SIMPLICITY STYLES ───
    simplicityContainer: {
        flex: 1,
        backgroundColor: '#000',
        paddingHorizontal: 24,
        paddingBottom: 24, // Match heroBottom
        // Remove space-between to allow flex-end stacking or layout control
        justifyContent: 'flex-end',
        gap: 20, // Match heroBottom
    },
    simplicityVisual: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    simplicityContent: {
        width: '100%',
        gap: 20, // Match heroBottom exactly
    },
    simplicityHead: {
        fontSize: 30,
        fontWeight: '700',
        color: '#FFF',
        lineHeight: 38,
        letterSpacing: -0.5,
    },
    simplicitySub: {
        fontSize: 18,
        color: '#BBB',
        lineHeight: 26,
        fontWeight: '400',
        marginBottom: 8,
    },
    simplicityReinforce: {
        fontSize: 14,
        color: '#666',
        marginTop: 8,
        fontWeight: '500',
        marginBottom: 30,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    simplicityBtn: {
        width: '100%',
        height: 56,
        backgroundColor: '#FFF',
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
    },
    simplicityBtnText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
    },
    simplicityVisualBox: {
        width: width * 0.85,  // Wider, card-like
        height: height * 0.45, // Square-ish ratio
        borderRadius: 20,     // Card radius, not phone
        // Removed border to look cleaner or keep thin border
        borderWidth: 1,
        borderColor: '#222',
        overflow: 'hidden',
        backgroundColor: '#111',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
        alignSelf: 'center',
    },
    simplicityImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    simplicityVideo: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    // Path Card
    pathCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#141414',
        padding: 14, // Thinner padding
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#222',
        gap: 12,
    },
    pathCardSelected: {
        backgroundColor: '#D4FF00',
        borderColor: '#D4FF00',
    },
    pathIconBox: {
        width: 40, // Smaller icon box
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.1)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    pathTitle: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 4,
    },
    pathTitleSelected: {
        color: '#000',
    },
    pathDesc: {
        color: '#888',
        fontSize: 14,
        fontWeight: '500',
    },
    checkCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#FFF',
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Float
    floatLabel: {
        position: 'absolute',
        bottom: 20,
        right: 20,
        backgroundColor: 'rgba(255,255,255,0.15)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
    floatLabelText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '600',
    },
    powerBadge: {
        position: 'absolute',
        top: 15,
        left: 15,
        backgroundColor: '#D4FF00',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 4,
    },
    powerBadgeText: {
        color: '#000',
        fontSize: 11,
        fontWeight: '800',
    },
    gridVisual: {
        width: '100%',
        height: 320,
        justifyContent: 'center',
    },
    gridRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    gridItem: {
        width: '48%',
        height: 150,
        borderRadius: 12,
        backgroundColor: '#222',
        resizeMode: 'cover',
    },
    // Timeline
    timelineLine: {
        width: 2,
        height: 200,
        backgroundColor: '#333',
        position: 'absolute',
        left: 40,
        top: '15%',
    },
    timelineDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#666',
        position: 'absolute',
        left: -4,
    },
    timelineText: {
        position: 'absolute',
        left: 70,
        fontSize: 16,
        color: '#FFF',
    },
    // Diff
    diffContainer: {
        flexDirection: 'row',
        gap: 15,
        marginTop: 40,
        height: 220,
    },
    diffBad: {
        flex: 1,
        backgroundColor: '#1A1A1A',
        borderRadius: 12,
        padding: 4,
        alignItems: 'center',
        opacity: 0.6,
    },
    diffGood: {
        flex: 1,
        backgroundColor: '#222',
        borderRadius: 12,
        padding: 4,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#D4FF00',
    },
    diffImg: {
        width: '100%',
        height: 140,
        borderRadius: 8,
        marginTop: 8,
    },
    diffLabelRed: {
        color: '#FF3B30',
        fontSize: 12,
        fontWeight: '700',
        marginTop: 8,
    },
    diffLabelGreen: {
        color: '#D4FF00',
        fontSize: 12,
        fontWeight: '700',
        marginTop: 8,
    },
    diffX: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(255,59,48,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    diffCheck: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#D4FF00',
        justifyContent: 'center',
        alignItems: 'center',
    },
});
