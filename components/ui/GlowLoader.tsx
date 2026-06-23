import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Animated, {
    useSharedValue,
    withTiming,
    useDerivedValue,
    runOnJS,
} from 'react-native-reanimated';
const { width, height } = Dimensions.get('window');

// Main Loader Component
export default function GlowLoader({
    progress,
    seconds = 0,
    type = 'video',
    loadingTip
}: {
    progress: number;
    seconds?: number;
    type?: 'video' | 'image' | string;
    loadingTip?: string;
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
            {/* Central Content */}
            <View style={styles.centerMinimalist}>
                <View style={styles.statusBadge}>
                    <Text style={styles.statusTag}>GENERANDO {type === 'image' || type === 'edit' ? 'IMAGEN' : 'VIDEO'}</Text>
                    {loadingTip && (
                        <Text style={styles.loadingTipText}>{loadingTip}</Text>
                    )}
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
    loadingTipText: {
        color: '#888',
        fontSize: 14,
        marginTop: 8,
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
