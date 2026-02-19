import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { X, Image as ImageIcon, Zap, Layers } from 'lucide-react-native';

const { width, height } = Dimensions.get('window');

const TUTORIAL_CARDS = [
    {
        icon: <ImageIcon size={64} color="#D4FF00" />,
        title: "Editar Imagen",
        description: "Sube una imagen de referencia y añade tus especificaciones para que la transformemos con IA.",
        cost: "1 CRÉDITO",
        color: "#D4FF00"
    },
    {
        icon: <Zap size={64} color="#D4FF00" />,
        title: "Crear Influencer",
        description: "Crea personajes con identidad propia. Diseña un rostro y estilo que podrás usar en todas tus creaciones.",
        cost: "1 CRÉDITO",
        color: "#D4FF00"
    },
    {
        icon: <Layers size={64} color="#D4FF00" />,
        title: "Multi Shot",
        description: "Consistencia perfecta en cada ángulo. Genera múltiples tomas de tu personaje de forma simultánea.",
        cost: "4 CRÉDITOS",
        color: "#D4FF00"
    }
];

export default function CreationGuideScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();

    // Determine initial index based on param
    const getInitialIndex = () => {
        if (params.tab === 'multishot') return 2;
        if (params.tab === 'influencer') return 1;
        if (params.tab === 'create') return 0;
        return 0;
    };

    const [activeIndex, setActiveIndex] = useState(getInitialIndex());
    const flatListRef = React.useRef<FlatList>(null);

    const renderCard = ({ item }: { item: typeof TUTORIAL_CARDS[0] }) => (
        <View style={styles.cardContainer}>
            <View style={styles.card}>
                {/* Visual Preview at Top */}
                <View style={styles.miniVideoCard}>
                    <View style={styles.videoPlaceholder}>
                        {item.icon}
                        <View style={styles.previewIndicator}>
                            <Text style={styles.previewText}>PREVIEW</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardDescription}>{item.description}</Text>
                    <View style={styles.costBadge}>
                        <Text style={styles.costText}>{item.cost}</Text>
                    </View>
                </View>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Herramientas</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
            </View>

            <View style={styles.carouselContainer}>
                <FlatList
                    ref={flatListRef}
                    data={TUTORIAL_CARDS}
                    renderItem={renderCard}
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    keyExtractor={(_, index) => index.toString()}
                    initialScrollIndex={getInitialIndex()}
                    getItemLayout={(_, index) => ({
                        length: width,
                        offset: width * index,
                        index,
                    })}
                    onMomentumScrollEnd={(e) => {
                        const index = Math.round(e.nativeEvent.contentOffset.x / width);
                        setActiveIndex(index);
                    }}
                />

                {/* Pagination Dots Moved Inside Card Area */}
                <View style={styles.dotsContainer}>
                    {TUTORIAL_CARDS.map((_, i) => (
                        <View key={i} style={[styles.dot, i === activeIndex && styles.activeDot]} />
                    ))}
                </View>
            </View>

            <View style={styles.footer}>
                <TouchableOpacity style={styles.ctaButton} onPress={() => router.back()}>
                    <Text style={styles.ctaText}>Entendido</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 16,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
    },
    closeBtn: {
        padding: 4,
    },
    carouselContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    cardContainer: {
        width: width,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    card: {
        width: '100%',
        backgroundColor: '#1E1E1E',
        borderRadius: 40,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        height: height * 0.65,
        justifyContent: 'space-between',
    },
    miniVideoCard: {
        width: '100%',
        height: '45%',
        backgroundColor: '#252525',
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#333',
    },
    videoPlaceholder: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(212, 255, 0, 0.05)',
    },
    previewIndicator: {
        position: 'absolute',
        bottom: 12,
        right: 12,
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    previewText: {
        color: '#D4FF00',
        fontSize: 10,
        fontWeight: '800',
    },
    cardInfo: {
        alignItems: 'center',
        paddingBottom: 20,
    },
    cardTitle: {
        fontSize: 28,
        fontWeight: '900',
        color: '#FFF',
        textAlign: 'center',
        marginBottom: 12,
    },
    cardDescription: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
        paddingHorizontal: 10,
    },
    costBadge: {
        backgroundColor: 'rgba(212, 255, 0, 0.1)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.2)',
    },
    costText: {
        color: '#D4FF00',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1.5,
    },
    footer: {
        paddingHorizontal: 24,
        paddingBottom: 40,
        alignItems: 'center',
    },
    dotsContainer: {
        position: 'absolute',
        bottom: 30, // Lowered to position below badge as requested
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#333',
    },
    activeDot: {
        width: 24,
        backgroundColor: '#D4FF00',
    },
    ctaButton: {
        width: '100%',
        backgroundColor: '#FFF',
        paddingVertical: 18,
        borderRadius: 30,
        alignItems: 'center',
    },
    ctaText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '700',
    }
});
