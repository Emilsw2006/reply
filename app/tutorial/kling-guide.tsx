import React, { useMemo, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { X, Type, Image as ImageIcon, Sliders } from 'lucide-react-native';
import { USD_PRICE } from '../../lib/monetization';
import { formatAppUsdUnitAmount, useAppCurrencyDisplay } from '../../lib/appCurrencyDisplay';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - 48;
const ITEM_WIDTH = width;

export default function KlingGuideScreen() {
    const router = useRouter();
    const currencyDisplay = useAppCurrencyDisplay();
    const [index, setIndex] = useState(0);
    const listRef = useRef<FlatList>(null);

    const STEPS = useMemo(
        () => [
            { id: '1', num: '1', title: 'Describe la escena', desc: 'Escribe con detalle lo que quieres ver: quién aparece, qué hace, dónde está, el ambiente o estilo.', icon: Type },
            { id: '2', num: '2', title: 'Foto de referencia', desc: 'Sube una foto que defina el personaje o estilo visual. La IA la usará para generar el video.', icon: ImageIcon },
            {
                id: '3',
                num: '3',
                title: 'Duración y formato',
                desc: `Elige 5 o 10 segundos. Ratio 9:16 (Stories/TikTok), 3:4 o 1:1 (feed). El coste es ${formatAppUsdUnitAmount(USD_PRICE.klingPerSecond, currencyDisplay)} por segundo generado.`,
                icon: Sliders,
            },
        ],
        [currencyDisplay]
    );

    const onScroll = (e: any) => {
        const i = Math.round(e.nativeEvent.contentOffset.x / ITEM_WIDTH);
        if (i !== index) setIndex(i);
    };

    const renderStep = ({ item }: { item: typeof STEPS[0] }) => {
        const Icon = item.icon;
        return (
            <View style={[styles.stepWrapper, { width: ITEM_WIDTH }]}>
                <View style={styles.stepCard}>
                    <View style={styles.stepHeader}>
                        <View style={styles.stepNum}>
                            <Text style={styles.stepNumText}>{item.num}</Text>
                        </View>
                        <Icon size={28} color="#D4FF00" style={{ marginLeft: 12 }} />
                    </View>
                    <Text style={styles.stepTitle}>{item.title}</Text>
                    <Text style={styles.stepDesc}>{item.desc}</Text>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Kling 3.0</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
            </View>

            <Text style={styles.intro}>
                Genera videos desde una descripción y una foto.{' '}
                {formatAppUsdUnitAmount(USD_PRICE.klingPerSecond, currencyDisplay)} por segundo.
            </Text>

            <FlatList
                ref={listRef}
                data={STEPS}
                renderItem={renderStep}
                keyExtractor={(item) => item.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={onScroll}
                onScroll={onScroll}
                scrollEventThrottle={16}
                decelerationRate="fast"
                snapToInterval={ITEM_WIDTH}
                snapToAlignment="start"
                contentContainerStyle={styles.listContent}
            />

            <View style={styles.dots}>
                {STEPS.map((_, i) => (
                    <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
                ))}
            </View>

            <TouchableOpacity style={styles.ctaButton} onPress={() => router.back()}>
                <Text style={styles.ctaText}>Entendido</Text>
            </TouchableOpacity>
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
        paddingTop: 16,
        paddingBottom: 8,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '900',
        color: '#FFF',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    closeBtn: {
        padding: 4,
        backgroundColor: '#1A1A1A',
        borderRadius: 20,
    },
    intro: {
        color: '#888',
        fontSize: 16,
        lineHeight: 22,
        paddingHorizontal: 24,
        marginBottom: 30,
        fontWeight: '500',
    },
    listContent: {
        paddingBottom: 32,
    },
    stepWrapper: {
        flex: 1,
        paddingHorizontal: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepCard: {
        width: CARD_WIDTH,
        backgroundColor: '#0A0A0A',
        borderRadius: 32,
        padding: 32,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        shadowColor: "#000",
        shadowOpacity: 0.5,
        shadowRadius: 20,
        elevation: 10,
    },
    stepHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 24,
    },
    stepNum: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#D4FF00',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: "#D4FF00",
        shadowOpacity: 0.3,
        shadowRadius: 10,
    },
    stepNumText: {
        color: '#000',
        fontSize: 20,
        fontWeight: '900',
    },
    stepTitle: {
        color: '#FFF',
        fontSize: 22,
        fontWeight: '800',
        marginBottom: 12,
    },
    stepDesc: {
        color: '#999',
        fontSize: 16,
        lineHeight: 26,
        fontWeight: '400',
    },
    dots: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 12,
        marginBottom: 32,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#222',
    },
    dotActive: {
        backgroundColor: '#D4FF00',
        width: 32,
    },
    ctaButton: {
        marginHorizontal: 24,
        backgroundColor: '#D4FF00',
        paddingVertical: 20,
        borderRadius: 24,
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: "#D4FF00",
        shadowOpacity: 0.2,
        shadowRadius: 15,
    },
    ctaText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
});
