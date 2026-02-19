import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Image, FlatList, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Plus, Layers } from 'lucide-react-native';
import { useStore } from '../lib/store';
import { useRouter } from 'expo-router';

const { width } = Dimensions.get('window');

export default function InfluencerSelectorScreen() {
    const { influencers, fetchInfluencers, generations } = useStore();
    const router = useRouter();

    useEffect(() => {
        fetchInfluencers();
    }, []);

    const handleSelect = (influencer: any) => {
        // Navigate back to Home and pass the selection via params
        router.push({
            pathname: '/(tabs)',
            params: { selectedInfluencerImage: influencer.image }
        });
    };

    const renderInfluencerItem = ({ item }: { item: any }) => {
        const multishots = generations.filter(g => g.influencer_id === item.id && g.type === 'multishot');

        return (
            <View style={styles.influencerRowContainer}>
                <Text style={styles.influencerRowName}>{item.name}</Text>
                <View style={styles.influencerRowContent}>
                    <TouchableOpacity
                        style={styles.thumbnailCard}
                        onPress={() => handleSelect(item)}
                    >
                        <Image source={{ uri: item.image }} style={styles.thumbnailImage} />
                    </TouchableOpacity>

                    <View style={styles.multishotSection}>
                        {multishots.length > 0 ? (
                            <FlatList
                                horizontal
                                data={multishots}
                                keyExtractor={shot => shot.id}
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={{ gap: 8 }}
                                renderItem={({ item: shot }) => (
                                    <TouchableOpacity
                                        style={styles.thumbnailCard}
                                        onPress={() => handleSelect({ image: shot.image_url })}
                                    >
                                        <Image source={{ uri: shot.image_url }} style={styles.thumbnailImage} />
                                    </TouchableOpacity>
                                )}
                            />
                        ) : (
                            <View style={styles.noMultishotPlaceholder}>
                                <Layers size={16} color="#444" />
                                <Text style={styles.noMultishotText}>Sin Multi Shots</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Seleccionar Influencer</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
                    <X size={28} color="#FFF" />
                </TouchableOpacity>
            </View>

            <FlatList
                data={influencers}
                keyExtractor={item => item.id}
                renderItem={renderInfluencerItem}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={<View style={{ height: 20 }} />}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyText}>Aún no tienes influencers.</Text>
                        <Text style={styles.emptySubtext}>Añade tu personaje o crea un influencer nuevo para tus vídeos.</Text>
                        <View style={styles.emptyActions}>
                            <TouchableOpacity
                                style={styles.minimalistCTA}
                                onPress={() => router.push('/add-influencer')}
                            >
                                <Text style={styles.minimalistCTAText}>Añadir influencer</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.minimalistCTA}
                                onPress={() => router.push({ pathname: '/(tabs)/influ', params: { mode: 'influencer' } })}
                            >
                                <Text style={styles.minimalistCTAText}>Crear influencer</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                }
            />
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
        color: '#FFF',
        fontSize: 20,
        fontWeight: '800',
    },
    closeBtn: {
        padding: 4,
    },
    listContent: {
        paddingBottom: 40,
    },
    influencerRowContainer: {
        paddingHorizontal: 24,
        marginBottom: 32,
    },
    influencerRowName: {
        color: '#666',
        fontSize: 14,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 12,
    },
    influencerRowContent: {
        flexDirection: 'row',
        gap: 12,
        height: 120,
    },
    thumbnailCard: {
        width: 120,
        height: 120,
        borderRadius: 24,
        backgroundColor: '#1E1E1E',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#333',
    },
    thumbnailImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    multishotSection: {
        flex: 1,
    },
    noMultishotPlaceholder: {
        flex: 1,
        backgroundColor: '#181818',
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        borderStyle: 'dashed',
        gap: 8,
    },
    noMultishotText: {
        color: '#444',
        fontSize: 12,
        fontWeight: '600',
    },
    emptyState: {
        alignItems: 'center',
        marginTop: 100,
        paddingHorizontal: 40,
    },
    emptyText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 8,
    },
    emptySubtext: {
        color: '#666',
        fontSize: 14,
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 20,
    },
    emptyActions: {
        flexDirection: 'row',
        gap: 12,
    },
    minimalistCTA: {
        backgroundColor: '#1E1E1E',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#333',
    },
    minimalistCTAText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '700',
    }
});
