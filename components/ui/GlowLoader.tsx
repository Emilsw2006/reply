import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withRepeat,
    withTiming,
    Easing,
    useDerivedValue,
    runOnJS,
    interpolate,
    SharedValue,
    useAnimatedProps
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import Svg, { Rect, Defs, LinearGradient, Stop, Mask } from 'react-native-svg';

const { width, height } = Dimensions.get('window');

// Extended SVG components
const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Main Loader Component
export default function GlowLoader({
    progress,
    seconds = 0,
    type = 'video'
}: {
    progress: number;
    seconds?: number;
    type?: 'video' | 'image' | string;
}) {
    const animatedProgress = useSharedValue(0);
    const [displayProgress, setDisplayProgress] = React.useState(0);

    useEffect(() => {
        animatedProgress.value = withTiming(progress / 100, { duration: 500 });
    }, [progress]);

    useDerivedValue(() => {
        runOnJS(setDisplayProgress)(Math.round(animatedProgress.value * 100));
    });

    return (
        <View style={styles.container}>
            {/* Wave Frame Effect (All 4 sides) */}
            <WaveFrameEffect />

            {/* Central Content */}
            <View style={styles.centerMinimalist}>
                <View style={styles.statusBadge}>
                    <Text style={styles.statusTag}>GENERANDO {type === 'image' || type === 'edit' ? 'IMAGEN' : 'VIDEO'}</Text>
                </View>

                <View style={styles.countersRow}>
                    <View style={styles.counterItem}>
                        <Text style={styles.counterLabel}>TIEMPO</Text>
                        <Text style={styles.counterValue}>{seconds}s</Text>
                    </View>
                    <View style={styles.counterDivider} />
                    <View style={styles.counterItem}>
                        <Text style={styles.counterLabel}>AVANCE</Text>
                        <Text style={styles.counterValue}>{displayProgress}%</Text>
                    </View>
                </View>

                {/* Shorter 1px Progress Bar */}
                <View style={styles.miniBarContainer}>
                    <Animated.View style={[styles.miniBar, { width: `${displayProgress}%` }]} />
                </View>
            </View>
        </View>
    );
}

function WaveFrameEffect() {
    return (
        <View style={StyleSheet.absoluteFill}>
            {/* Fixed thickness of 80px (avg of previous 60-100) */}
            <WaveFrameStrip position="top" thickness={80} colors={['#D4FF00', '#00FFFF']} />
            <WaveFrameStrip position="bottom" thickness={80} colors={['#00FFFF', '#D4FF00']} />
            <WaveFrameStrip position="left" thickness={80} colors={['#D4FF00', '#32CD32']} />
            <WaveFrameStrip position="right" thickness={80} colors={['#32CD32', '#D4FF00']} />

            {/* Inner Blur to soften the edges further */}
            <BlurView intensity={40} style={StyleSheet.absoluteFill} tint="dark" />
        </View>
    );
}

function WaveFrameStrip({ position, thickness, colors }: {
    position: 'top' | 'bottom' | 'left' | 'right',
    thickness: number,
    colors: [string, string]
}) {
    const flow = useSharedValue(0);

    // Constant looping animation for the wave
    useEffect(() => {
        flow.value = withRepeat(
            withTiming(1, { duration: 2000, easing: Easing.linear }),
            -1,
            false
        );
    }, []);

    // Layout Logic
    const isHorizontal = position === 'top' || position === 'bottom';



    // Mask Gradient Coords (Fade Inward)
    const getMaskCoords = () => {
        switch (position) {
            case 'top': return { x1: "0%", y1: "0%", x2: "0%", y2: "100%" }; // Fade Top to Bottom
            case 'bottom': return { x1: "0%", y1: "100%", x2: "0%", y2: "0%" }; // Fade Bottom to Top
            case 'left': return { x1: "0%", y1: "0%", x2: "100%", y2: "0%" }; // Fade Left to Right
            case 'right': return { x1: "100%", y1: "0%", x2: "0%", y2: "0%" }; // Fade Right to Left
        }
    };
    const { x1, y1, x2, y2 } = getMaskCoords();

    // Orientation Dimensions for the Animated Rect
    // If Horizontal: Width 200%, Height 100%. Animate X.
    // If Vertical: Width 100%, Height 200%. Animate Y.

    const animatedProps = useAnimatedProps(() => {
        const translate = interpolate(flow.value, [0, 1], [0, -100]); // -100% shift

        return {
            x: isHorizontal ? `${translate}%` : '0%',
            y: isHorizontal ? '0%' : `${translate}%`
        };
    });

    return (
        <View style={[
            { position: 'absolute' },
            isHorizontal ? { width: '100%', height: thickness } : { width: thickness, height: '100%' },
            { [position]: 0 }
        ]}>
            <Svg width="100%" height="100%">
                <Defs>
                    {/* Mask that fades out towards the center of screen */}
                    <LinearGradient id={`fade-mask-${position}`} x1={x1} y1={y1} x2={x2} y2={y2}>
                        <Stop offset="0%" stopColor="white" stopOpacity="1" />
                        <Stop offset="100%" stopColor="white" stopOpacity="0" />
                    </LinearGradient>
                    <Mask id={`mask-${position}`}>
                        <Rect width="100%" height="100%" fill={`url(#fade-mask-${position})`} />
                    </Mask>

                    {/* The Wave Gradient (Flows along the length) */}
                    {/* We construct a gradient that repeats: Color1 -> Color2 -> Color1 */}
                    <LinearGradient
                        id={`wave-grad-${position}`}
                        x1={isHorizontal ? "0%" : "0%"}
                        y1={isHorizontal ? "0%" : "0%"}
                        x2={isHorizontal ? "100%" : "0%"}
                        y2={isHorizontal ? "0%" : "100%"}
                    >
                        {/* 0% -> 50% -> 100% to create seamless loop when shifting 50% of 200% width */}
                        <Stop offset="0%" stopColor={colors[0]} stopOpacity="1" />
                        <Stop offset="25%" stopColor={colors[1]} stopOpacity="1" />
                        <Stop offset="50%" stopColor={colors[0]} stopOpacity="1" />
                        <Stop offset="75%" stopColor={colors[1]} stopOpacity="1" />
                        <Stop offset="100%" stopColor={colors[0]} stopOpacity="1" />
                    </LinearGradient>
                </Defs>

                {/* Animated Rect */}
                <AnimatedRect
                    width={isHorizontal ? "200%" : "100%"}
                    height={isHorizontal ? "100%" : "200%"}
                    fill={`url(#wave-grad-${position})`}
                    mask={`url(#mask-${position})`}
                    animatedProps={animatedProps}
                />
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000',
        justifyContent: 'center',
        alignItems: 'center',
    },
    centerMinimalist: {
        alignItems: 'center',
        zIndex: 100,
        width: '100%',
        paddingHorizontal: 40,
    },
    statusBadge: {
        marginBottom: 32,
    },
    statusTag: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '900',
        letterSpacing: 4,
        textAlign: 'center',
    },
    countersRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 32,
        marginBottom: 40,
    },
    counterItem: {
        alignItems: 'center',
    },
    counterLabel: {
        color: '#666',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 8,
    },
    counterValue: {
        color: '#FFF',
        fontSize: 32,
        fontWeight: '900',
        fontVariant: ['tabular-nums'],
    },
    counterDivider: {
        width: 1,
        height: 30,
        backgroundColor: '#333',
    },
    miniBarContainer: {
        width: '40%',
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.1)',
        overflow: 'hidden',
    },
    miniBar: {
        height: '100%',
        backgroundColor: '#D4FF00',
    },
});
