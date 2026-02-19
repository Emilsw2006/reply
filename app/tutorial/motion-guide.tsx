import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { X, Video, User, Wand2 } from 'lucide-react-native';

const { width, height } = Dimensions.get('window');

export default function MotionGuideScreen() {
    const router = useRouter();

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Herramienta</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
            </View>

            <View style={styles.content}>
                <View style={styles.massiveCard}>
                    {/* Visual Preview at Top (Matching creation-guide style) */}
                    <View style={styles.miniVideoCard}>
                        <View style={styles.videoPlaceholder}>
                            <Video size={50} color="#D4FF00" />
                            <View style={styles.playIconOverlay}>
                                <View style={styles.playIconInner} />
                            </View>
                            <View style={styles.previewIndicator}>
                                <Text style={styles.previewText}>PREVIEW</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.cardInfo}>
                        <Text style={styles.cardTitle}>Motion Control</Text>

                        <View style={styles.stepsContainer}>
                            <View style={styles.stepRow}>
                                <View style={styles.stepNumBox}><Text style={styles.stepNum}>1</Text></View>
                                <Text style={styles.stepText}>Video de referencia con el movimiento.</Text>
                            </View>
                            <View style={styles.stepRow}>
                                <View style={styles.stepNumBox}><Text style={styles.stepNum}>2</Text></View>
                                <Text style={styles.stepText}>Foto de tu personaje o influencer.</Text>
                            </View>
                            <View style={styles.stepRow}>
                                <View style={styles.stepNumBox}><Text style={styles.stepNum}>3</Text></View>
                                <Text style={styles.stepText}>Genera y mira cómo cobra vida.</Text>
                            </View>
                        </View>

                        <View style={styles.costBadge}>
                            <Text style={styles.costText}>4 CRÉDITOS / SEG</Text>
                        </View>
                    </View>
                </View>
            </View>

            <View style={styles.footer}>
                <TouchableOpacity style={styles.ctaButton} onPress={() => router.back()}>
                    <Text style={styles.ctaText}>Comenzar ahora</Text>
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
    content: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    massiveCard: {
        width: '100%',
        backgroundColor: '#1E1E1E',
        borderRadius: 40,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        height: height * 0.65, // Match creation-guide height
        justifyContent: 'space-between',
        marginTop: -20, // Move up slightly as requested ('una mica mes amun')
    },
    miniVideoCard: {
        width: '100%',
        height: '45%', // Match creation-guide proportions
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
    playIconOverlay: {
        position: 'absolute',
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(212, 255, 0, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    playIconInner: {
        width: 0,
        height: 0,
        backgroundColor: 'transparent',
        borderStyle: 'solid',
        borderLeftWidth: 12,
        borderTopWidth: 8,
        borderBottomWidth: 8,
        borderLeftColor: '#D4FF00',
        borderTopColor: 'transparent',
        borderBottomColor: 'transparent',
        marginLeft: 4,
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
        width: '100%',
        paddingBottom: 10,
    },
    cardTitle: {
        fontSize: 28, // Unified title size
        fontWeight: '900',
        color: '#FFF',
        textAlign: 'center',
        marginBottom: 20,
    },
    stepsContainer: {
        width: '100%',
        gap: 12,
        paddingHorizontal: 10,
    },
    stepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    stepNumBox: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(212, 255, 0, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.2)',
    },
    stepNum: {
        color: '#D4FF00',
        fontSize: 12,
        fontWeight: '800',
    },
    stepText: {
        color: '#888', // Unified description color
        fontSize: 15, // Unified description size
        fontWeight: '500',
        flex: 1,
    },
    costBadge: {
        marginTop: 20,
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
