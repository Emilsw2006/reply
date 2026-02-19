import React, { useRef, useState, useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions, FlatList, StatusBar, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

const SLIDES = [
    {
        id: '1',
        title: 'Crea tu Influencer',
        video: 'https://cdn.coverr.co/videos/coverr-fashion-model-posing-for-photographer-5309/1080p.mp4',
        bottomText: 'Siguiente',
        isLast: false,
    },
    {
        id: '2',
        title: 'Genera Movimiento',
        video: 'https://cdn.coverr.co/videos/coverr-dancing-in-studio-5312/1080p.mp4',
        bottomText: 'Empezar',
        isLast: true,
    }
];

// Extracted Component for Video Hook usage
const SlideItem = ({ item, isActive, onNext }: { item: typeof SLIDES[0], isActive: boolean, onNext: () => void }) => {
    const router = useRouter();
    const player = useVideoPlayer(item.video, player => {
        player.loop = true;
        player.muted = true;
        if (isActive) {
            player.play();
        }
    });

    useEffect(() => {
        if (isActive) {
            player.play();
        } else {
            player.pause();
        }
    }, [isActive, player]);

    return (
        <View style={styles.slide}>
            {/* TOP TITLE */}
            <View style={styles.header}>
                <Text style={styles.title}>{item.title}</Text>
            </View>

            {/* MIDDLE VIDEO */}
            <View style={styles.videoContainer}>
                <VideoView
                    player={player}
                    style={styles.video}
                    contentFit="cover"
                    nativeControls={false}
                />
            </View>

            {/* BOTTOM SECTION */}
            <View style={styles.footer}>
                {item.isLast ? (
                    <TouchableOpacity style={styles.startButton} onPress={() => router.replace('/(tabs)')}>
                        <Text style={styles.startButtonText}>Empezar</Text>
                        <Feather name="arrow-right" size={24} color="white" />
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity style={styles.startButton} onPress={onNext}>
                        <Text style={styles.startButtonText}>Siguiente</Text>
                        <Feather name="arrow-right" size={24} color="white" />
                    </TouchableOpacity>
                )}
            </View>
        </View>
    );
};

export default function TutorialScreen() {
    const [activeIndex, setActiveIndex] = useState(0);
    const flatListRef = useRef<FlatList>(null);

    const scrollToNext = (index: number) => {
        if (index < SLIDES.length - 1) {
            flatListRef.current?.scrollToIndex({ index: index + 1, animated: true });
        }
    };

    const renderItem = ({ item, index }: { item: typeof SLIDES[0], index: number }) => (
        <SlideItem item={item} isActive={activeIndex === index} onNext={() => scrollToNext(index)} />
    );

    return (
        <View style={styles.container}>
            <StatusBar barStyle="dark-content" />

            <FlatList
                ref={flatListRef}
                data={SLIDES}
                renderItem={renderItem}
                keyExtractor={item => item.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                bounces={false}
                onMomentumScrollEnd={(e) => {
                    const newIndex = Math.round(e.nativeEvent.contentOffset.x / width);
                    setActiveIndex(newIndex);
                }}
            />

            {/* Pagination Dots */}
            <View style={styles.pagination}>
                {SLIDES.map((_, i) => (
                    <View
                        key={i}
                        style={[styles.dot, i === activeIndex && styles.activeDot]}
                    />
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    slide: {
        width: width,
        height: height,
        alignItems: 'center',
        paddingVertical: 60,
    },
    header: {
        marginBottom: 20,
        height: 60,
        justifyContent: 'center',
    },
    title: {
        fontSize: 32,
        fontWeight: '800',
        color: '#000000',
        textAlign: 'center',
        letterSpacing: -1,
    },
    videoContainer: {
        width: width * 0.85,
        height: height * 0.55,
        borderRadius: 32,
        overflow: 'hidden',
        backgroundColor: '#F2F2F7',
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 12,
        },
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 10,
    },
    video: {
        width: '100%',
        height: '100%',
    },
    footer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
    },
    bottomTextContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 16,
    },
    bottomText: {
        fontSize: 18,
        color: '#8E8E93',
        fontWeight: '600',
    },
    startButton: {
        backgroundColor: '#000000',
        paddingVertical: 20,
        paddingHorizontal: 40,
        borderRadius: 30,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    startButtonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    pagination: {
        position: 'absolute',
        bottom: 40,
        flexDirection: 'row',
        alignSelf: 'center',
        gap: 8,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#E5E5EA',
    },
    activeDot: {
        backgroundColor: '#000000',
        width: 24,
    },
});
