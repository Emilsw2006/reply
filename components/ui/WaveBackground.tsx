
import React, { useEffect, useRef } from 'react';
import { View, Dimensions, StyleSheet, Animated, Easing } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const { width, height } = Dimensions.get('window');

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface WaveBackgroundProps {
    progress: number; // 0 to 1
}

export const WaveBackground: React.FC<WaveBackgroundProps> = ({ progress }) => {
    const waveHeightAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(waveHeightAnim, {
            toValue: progress,
            duration: 800,
            easing: Easing.bezier(0.4, 0.0, 0.2, 1),
            useNativeDriver: false, // SVG props often need JS driver or Reanimated (using standard Animated here for simplicity with SVG)
        }).start();
    }, [progress]);

    // Interpolate progress to visual height (from bottom)
    // 0 -> 20% height
    // 1 -> 100% height
    // Interpolate progress to visual height (from bottom)
    // 0 -> Hidden below screen
    // 1 -> Full Screen Green (Wave moved up past top)
    const translateY = waveHeightAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [height, -height * 0.8], // Adjusted to ensure full coverage at 1
    });

    // We can just translate the whole SVG up
    return (
        <View style={styles.container}>
            <Animated.View style={[styles.waveContainer, { transform: [{ translateY }] }]}>
                <Svg
                    height={height * 1.5} // Extra height for the fill below wave
                    width={width}
                    viewBox={`0 0 1440 320`}
                    style={styles.svg}
                    preserveAspectRatio="none" // Stretch to fill
                >
                    {/* Green Wave Path (#D4FF00) */}
                    <Path
                        fill="#D4FF00"
                        d="M0,96L48,112C96,128,192,160,288,160C384,160,480,128,576,112C672,96,768,96,864,112C960,128,1056,160,1152,160C1248,160,1344,128,1392,112L1440,96L1440,3200L1392,3200C1344,3200,1248,3200,1152,3200C1056,3200,960,3200,864,3200C768,3200,672,3200,576,3200C480,3200,384,3200,288,3200C192,3200,96,3200,48,3200L0,3200Z"
                    />
                </Svg>
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 0,
        backgroundColor: '#000000', // Base background
        overflow: 'hidden',
    },
    waveContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
    },
    svg: {
        // We render a path that has a "wave" at top and extends very deep down
    }
});
