import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, FlatList, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { X, Image as ImageIcon, Zap, Layers } from 'lucide-react-native';
import { USD_PRICE } from '../../lib/monetization';
import { formatAppUsdUnitAmount, useAppCurrencyDisplay } from '../../lib/appCurrencyDisplay';

const { width, height } = Dimensions.get('window');

export default function CreationGuideScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const currencyDisplay = useAppCurrencyDisplay();

    const TUTORIAL_CARDS = useMemo(
        () => [
            {
                id: 'create',
                icon: <ImageIcon size={64} color="#D4FF00" />,
                title: "Editar / Crear contenido",
                description: "Transforma tus ideas en contenido realista con IA. Sube una referencia o describe lo que buscas. Se descuenta saldo (USD) al generar.",
                cost: `${formatAppUsdUnitAmount(USD_PRICE.image, currencyDisplay)} / imagen`,
                color: "#D4FF00",
            },
            {
                id: 'influencer',
                icon: <Zap size={64} color="#D4FF00" />,
                title: "Crear Influencer",
                description: "Crea personajes con identidad propia. Diseña un rostro y estilo que podrás usar siempre. Se descuenta saldo al guardar.",
                cost: `${formatAppUsdUnitAmount(USD_PRICE.image, currencyDisplay)} / influencer`,
                color: "#D4FF00",
            },
        ],
        [currencyDisplay]
    );

    const getInitialIndex = () => {
        if (params.tab === 'influencer') return 1;
        return 0;
    };

    const [activeIndex, setActiveIndex] = useState(getInitialIndex());
    const flatListRef = React.useRef<FlatList>(null);

    const renderCard = ({ item }: { item: typeof TUTORIAL_CARDS[0] }) => (
        <View style={styles.cardContainer}>
            <View style={styles.innerContent}>
                <View style={styles.iconContainer}>
                    {item.icon}
                </View>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDescription}>{item.description}</Text>
                <View style={styles.costBadge}>
                    <Text style={styles.costText}>{item.cost}</Text>
                </View>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Cómo crear contenido</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
            </View>

            <View style={styles.mainContent}>
                <View style={styles.phoneContainer}>
                    <View style={styles.screenArea}>
                        <FlatList
                            ref={flatListRef}
                            data={TUTORIAL_CARDS}
                            renderItem={renderCard}
                            horizontal
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            keyExtractor={(item) => item.id}
                            initialScrollIndex={getInitialIndex()}
                            getItemLayout={(_, index) => ({
                                length: width * 0.77, // Adjusting for internal phone screen width
                                offset: width * 0.77 * index,
                                index,
                            })}
                            onMomentumScrollEnd={(e) => {
                                const index = Math.round(e.nativeEvent.contentOffset.x / (width * 0.77));
                                setActiveIndex(index);
                            }}
                        />

                        <View style={styles.dotsContainer}>
                            {TUTORIAL_CARDS.map((_, i) => (
                                <View key={i} style={[styles.dot, i === activeIndex && styles.activeDot]} />
                            ))}
                        </View>
                    </View>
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
        backgroundColor: '#000',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 20,
        paddingBottom: 10,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFF',
    },
    closeBtn: {
        padding: 4,
    },
    mainContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    phoneContainer: {
        width: width * 0.85,
        height: height * 0.7,
        justifyContent: 'center',
        alignItems: 'center',
    },
    screenArea: {
        width: '88%',
        height: '96%',
        borderRadius: 45,
        overflow: 'hidden',
        backgroundColor: '#111',
        justifyContent: 'center',
    },
    cardContainer: {
        width: width * 0.77, // Width matches the screen area roughly
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 30,
    },
    innerContent: {
        alignItems: 'center',
        width: '100%',
    },
    iconContainer: {
        marginBottom: 30,
        backgroundColor: 'rgba(212, 255, 0, 0.1)',
        padding: 20,
        borderRadius: 30,
    },
    cardTitle: {
        fontSize: 24,
        fontWeight: '900',
        color: '#FFF',
        textAlign: 'center',
        marginBottom: 16,
    },
    cardDescription: {
        fontSize: 14,
        color: '#888',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 30,
    },
    costBadge: {
        backgroundColor: '#D4FF0022',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#D4FF0044',
    },
    costText: {
        color: '#D4FF00',
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
    },
    dotsContainer: {
        position: 'absolute',
        bottom: 50,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#333',
    },
    activeDot: {
        width: 16,
        backgroundColor: '#D4FF00',
    },
    footer: {
        paddingHorizontal: 24,
        paddingBottom: 40,
        alignItems: 'center',
    },
    ctaButton: {
        width: '80%',
        backgroundColor: '#D4FF00',
        paddingVertical: 18,
        borderRadius: 30,
        alignItems: 'center',
    },
    ctaText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '800',
    }
});
