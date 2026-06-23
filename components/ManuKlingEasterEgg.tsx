import React, { useEffect, useMemo, useRef } from 'react';
import {
    Animated,
    Dimensions,
    Modal,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/** Frase exacta (Kling 3.0) + Enter para el easter egg. */
export const MANU_KLING_EASTER_PHRASE = 'Em dic Manu i soc el millor';

export function shouldTriggerManuKlingEaster(text: string): boolean {
    const n = text.replace(/\r\n/g, '\n');
    if (!n.endsWith('\n')) return false;
    return n.slice(0, -1) === MANU_KLING_EASTER_PHRASE;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const CENTER_X = SCREEN_W / 2;
const CENTER_Y = SCREEN_H / 2;
const CONFETTI_N = 52;
const CONFETTI_COLORS = ['#D4FF00', '#FF6B9D', '#FFD93D', '#6BCB77', '#4D96FF', '#FFFFFF', '#C084FC', '#F97316'];

type Props = {
    visible: boolean;
    onComplete: () => void;
};

export default function ManuKlingEasterEgg({ visible, onComplete }: Props) {
    const fade = useRef(new Animated.Value(0)).current;
    const burst = useRef(new Animated.Value(0)).current;
    const cardScale = useRef(new Animated.Value(0.86)).current;
    const ranRef = useRef(false);

    const pieces = useMemo(
        () =>
            Array.from({ length: CONFETTI_N }, (_, i) => {
                const angle = (Math.PI * 2 * i) / CONFETTI_N + (Math.random() - 0.5) * 0.9;
                const dist = 72 + Math.random() * 160;
                return {
                    tx: Math.cos(angle) * dist,
                    ty: Math.sin(angle) * dist,
                    rot: (Math.random() - 0.5) * 720,
                    w: 5 + Math.random() * 7,
                    h: 7 + Math.random() * 16,
                    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                };
            }),
        []
    );

    useEffect(() => {
        if (!visible) {
            ranRef.current = false;
            fade.setValue(0);
            burst.setValue(0);
            cardScale.setValue(0.86);
            return;
        }
        if (ranRef.current) return;
        ranRef.current = true;

        const easeOut = Animated.timing;
        Animated.sequence([
            Animated.parallel([
                easeOut(fade, { toValue: 1, duration: 320, useNativeDriver: true }),
                easeOut(burst, { toValue: 1, duration: 420, useNativeDriver: true }),
                Animated.spring(cardScale, {
                    toValue: 1,
                    friction: 7,
                    tension: 80,
                    useNativeDriver: true,
                }),
            ]),
            Animated.delay(1000),
            Animated.parallel([
                easeOut(fade, { toValue: 0, duration: 420, useNativeDriver: true }),
                easeOut(burst, { toValue: 0, duration: 420, useNativeDriver: true }),
                easeOut(cardScale, { toValue: 0.92, duration: 420, useNativeDriver: true }),
            ]),
        ]).start(({ finished }) => {
            if (finished) onComplete();
        });
    }, [visible, fade, burst, cardScale, onComplete]);

    if (!visible) return null;

    return (
        <Modal visible transparent animationType="none" statusBarTranslucent>
            <Animated.View style={[styles.backdrop, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.62] }) }]} />
            <View style={styles.fill} pointerEvents="none">
                {pieces.map((c, i) => (
                    <Animated.View
                        key={i}
                        style={[
                            styles.confettiPiece,
                            {
                                width: c.w,
                                height: c.h,
                                backgroundColor: c.color,
                                left: CENTER_X - c.w / 2,
                                top: CENTER_Y - c.h / 2,
                                opacity: fade,
                                transform: [
                                    {
                                        translateX: burst.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: [0, c.tx],
                                        }),
                                    },
                                    {
                                        translateY: burst.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: [0, c.ty],
                                        }),
                                    },
                                    {
                                        rotate: burst.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: ['0deg', `${c.rot}deg`],
                                        }),
                                    },
                                ],
                            },
                        ]}
                    />
                ))}
                <Animated.View
                    style={[
                        styles.cardWrap,
                        {
                            opacity: fade,
                            transform: [{ scale: cardScale }],
                        },
                    ]}
                >
                    <LinearGradient
                        colors={['#1a1a1e', '#0d0d10', '#050506']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.cardGradient}
                    >
                        <View style={styles.cardAccent} />
                        <Text style={styles.cardTitle}>Tienes toda la razón</Text>
                    </LinearGradient>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    fill: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#000',
    },
    confettiPiece: {
        position: 'absolute',
        borderRadius: 2,
    },
    cardWrap: {
        maxWidth: '86%',
        minWidth: 260,
        borderRadius: 20,
        overflow: 'hidden',
        shadowColor: '#D4FF00',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.35,
        shadowRadius: 24,
        elevation: 16,
    },
    cardGradient: {
        paddingVertical: 28,
        paddingHorizontal: 32,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.22)',
    },
    cardAccent: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        backgroundColor: '#D4FF00',
        opacity: 0.9,
    },
    cardTitle: {
        color: 'rgba(255,255,255,0.96)',
        fontSize: 22,
        fontWeight: '600',
        letterSpacing: 0.4,
        textAlign: 'center',
        lineHeight: 30,
    },
});
