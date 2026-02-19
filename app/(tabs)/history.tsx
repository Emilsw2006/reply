import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Image, FlatList, TouchableOpacity, Dimensions, ScrollView, Modal, Share, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Trash2, Play, Settings, Image as ImageIcon, Users, X, Layers, Plus, Share2, Download } from 'lucide-react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useStore } from '../../lib/store';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';

const { width } = Dimensions.get('window');
const COLUMN_WIDTH = (width - 48) / 2;

export default function HistoryScreen() {
    const { influencers, generations, fetchGenerations, fetchInfluencers, user, deleteInfluencer, deleteGeneration } = useStore();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'influencers' | 'media'>('media');
    const [filter, setFilter] = useState<'all' | 'motion' | 'image'>('all');
    const [selectedImageForView, setSelectedImageForView] = useState<{ uri: string, type: 'influencer' | 'generation', id: string, name?: string, original_video_url?: string } | null>(null);

    useEffect(() => {
        fetchGenerations();
        fetchInfluencers();
    }, []);

    const handleDelete = async (item: { id: string, type: 'influencer' | 'generation' }) => {
        if (item.type === 'influencer') {
            await deleteInfluencer(item.id);
        } else {
            await deleteGeneration(item.id);
        }
        if (selectedImageForView?.id === item.id) setSelectedImageForView(null);
    };

    const mediaItems = generations
        .filter(g => g.status === 'completed' && (g.image_url || g.video_url))
        .filter(g => {
            if (filter === 'all') return true;
            if (filter === 'motion') return g.type === 'motion';
            if (filter === 'image') return g.type !== 'motion';
            return true;
        });

    const renderInfluencerItem = ({ item }: { item: any }) => {
        const multishots = generations.filter(g => g.influencer_id === item.id && g.type === 'multishot');

        return (
            <View style={styles.influencerRowContainer}>
                <Text style={styles.influencerRowName}>{item.name}</Text>
                <View style={styles.influencerRowContent}>
                    <TouchableOpacity
                        style={styles.thumbnailCard}
                        onPress={() => setSelectedImageForView({ uri: item.image, type: 'influencer', id: item.id, name: item.name })}
                    >
                        <Image source={{ uri: item.image }} style={styles.thumbnailImage} />
                        <TouchableOpacity
                            style={styles.miniDeleteButton}
                            onPress={() => handleDelete({ id: item.id, type: 'influencer' })}
                        >
                            <Trash2 size={14} color="#FFF" />
                        </TouchableOpacity>
                    </TouchableOpacity>

                    <View style={styles.multishotSection}>
                        {multishots.length > 0 ? (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                                {multishots.map((shot) => (
                                    <TouchableOpacity
                                        key={shot.id}
                                        style={styles.thumbnailCard}
                                        onPress={() => setSelectedImageForView({ uri: shot.image_url || '', type: 'generation', id: shot.id })}
                                    >
                                        <Image source={{ uri: shot.image_url }} style={styles.thumbnailImage} />
                                        <TouchableOpacity
                                            style={styles.miniDeleteButton}
                                            onPress={() => handleDelete({ id: shot.id, type: 'generation' })}
                                        >
                                            <Trash2 size={14} color="#FFF" />
                                        </TouchableOpacity>
                                    </TouchableOpacity>
                                ))}
                                <TouchableOpacity
                                    style={styles.createMultishotCardSquare}
                                    onPress={() => router.push({ pathname: '/(tabs)/influ', params: { mode: 'multishot', selectedInfluencerId: item.id } })}
                                >
                                    <Layers size={24} color="#FFF" />
                                    <Text style={styles.createMultishotText}>Multi Shot</Text>
                                </TouchableOpacity>
                            </ScrollView>
                        ) : (
                            <TouchableOpacity
                                style={styles.createMultishotCardSquare}
                                onPress={() => router.push({ pathname: '/(tabs)/influ', params: { mode: 'multishot', selectedInfluencerId: item.id } })}
                            >
                                <Layers size={24} color="#FFF" />
                                <Text style={styles.createMultishotText}>Multi Shot</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    const renderMediaItem = ({ item }: { item: any }) => (
        <TouchableOpacity
            style={styles.mediaCard}
            onPress={() => setSelectedImageForView({ uri: item.image_url || item.video_url, type: 'generation', id: item.id, original_video_url: item.original_video_url })}
        >
            <Image
                source={{ uri: item.image_url || item.video_url }}
                style={[styles.mediaImage, { aspectRatio: item.type === 'motion' ? 9 / 16 : 3 / 4 }]}
            />
            {item.type === 'motion' && (
                <View style={styles.videoBadge}>
                    <Play size={12} color="#000" />
                </View>
            )}
            <TouchableOpacity
                style={styles.miniDeleteButton}
                onPress={() => handleDelete({ id: item.id, type: 'generation' })}
            >
                <Trash2 size={14} color="#FFF" />
            </TouchableOpacity>
        </TouchableOpacity>
    );


    const renderHeader = () => (
        <View>
            <View style={styles.greetingContainer}>
                <Text style={styles.greetingText}>
                    <Text style={styles.greetingGray}>{user?.full_name?.split(' ')[0] || 'Creator'},{'\n'}</Text>
                    <Text style={styles.greetingColor}>{activeTab === 'media' ? 'tu historial de creación' : 'tus influencers'}</Text>
                </Text>
            </View>

            {/* Square Selectors */}
            <View style={styles.selectorRow}>
                <TouchableOpacity
                    style={styles.selectorCard}
                    onPress={() => setActiveTab('media')}
                >
                    <View style={[styles.iconCircle, activeTab === 'media' && styles.activeIconCircle]}>
                        <ImageIcon size={24} color={activeTab === 'media' ? '#000' : '#FFF'} />
                    </View>
                    <Text style={[styles.selectorText, activeTab === 'media' && styles.activeSelectorText]}>Galería</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.selectorCard}
                    onPress={() => setActiveTab('influencers')}
                >
                    <View style={[styles.iconCircle, activeTab === 'influencers' && styles.activeIconCircle]}>
                        <Users size={24} color={activeTab === 'influencers' ? '#000' : '#FFF'} />
                    </View>
                    <Text style={[styles.selectorText, activeTab === 'influencers' && styles.activeSelectorText]}>Influencers</Text>
                </TouchableOpacity>
            </View>

            {/* Filter Bar (Only for Media for now, or unified) */}
            {activeTab === 'media' && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    <TouchableOpacity
                        style={[styles.filterChip, filter === 'all' && styles.activeFilterChip]}
                        onPress={() => setFilter('all')}
                    >
                        <Text style={[styles.filterText, filter === 'all' && styles.activeFilterText]}>Todo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.filterChip, filter === 'motion' && styles.activeFilterChip]}
                        onPress={() => setFilter('motion')}
                    >
                        <Text style={[styles.filterText, filter === 'motion' && styles.activeFilterText]}>Videos</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.filterChip, filter === 'image' && styles.activeFilterChip]}
                        onPress={() => setFilter('image')}
                    >
                        <Text style={[styles.filterText, filter === 'image' && styles.activeFilterText]}>Imágenes</Text>
                    </TouchableOpacity>
                </ScrollView>
            )}

            {((activeTab === 'media' && mediaItems.length > 0) || (activeTab === 'influencers' && influencers.length > 0)) && (
                <View style={styles.contextualActions}>
                    {activeTab === 'media' ? (
                        <>
                            <TouchableOpacity style={styles.miniActionBtn} onPress={() => router.push('/(tabs)')}>
                                <Text style={styles.miniActionText}>Motion Control</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.miniActionBtn} onPress={() => router.push('/(tabs)/influ')}>
                                <Text style={styles.miniActionText}>Crear imagen</Text>
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <TouchableOpacity style={styles.miniActionBtn} onPress={() => router.push('/add-influencer')}>
                                <Plus size={16} color="#FFF" />
                                <Text style={styles.miniActionText}>Añadir</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.miniActionBtn} onPress={() => router.push({ pathname: '/(tabs)/influ', params: { mode: 'influencer' } })}>
                                <Text style={styles.miniActionText}>Crear</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            )}

            <View style={{ height: 20 }} />
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* Top App Header (Fixed) */}
            <View style={styles.headerContainer}>
                <View style={styles.creditsBadge}>
                    <Text style={styles.creditsAmount}>{user?.credits ?? 0}</Text>
                    <Text style={styles.creditsLabel}>CRÉDITOS</Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                    <Settings size={18} color="#FFF" />
                </TouchableOpacity>
            </View>

            <FlatList
                data={activeTab === 'influencers' ? influencers : mediaItems}
                keyExtractor={item => item.id}
                renderItem={activeTab === 'influencers' ? renderInfluencerItem : renderMediaItem}
                numColumns={activeTab === 'influencers' ? 1 : 2}
                key={activeTab}
                columnWrapperStyle={activeTab === 'influencers' ? undefined : styles.gridRow}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={renderHeader}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        {activeTab === 'influencers' ? (
                            <View style={styles.emptyContent}>
                                <Text style={styles.emptyText}>Aún no tienes influencers.</Text>
                                <Text style={styles.emptySubtext}>Añade tu personaje o crea un influencer nuevo para tus vídeos.</Text>
                                <View style={styles.emptyActions}>
                                    <TouchableOpacity style={styles.minimalistCTA} onPress={() => router.push('/add-influencer')}>
                                        <Text style={styles.minimalistCTAText}>Añadir influencer</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.minimalistCTA} onPress={() => router.push({ pathname: '/(tabs)/influ', params: { mode: 'influencer' } })}>
                                        <Text style={styles.minimalistCTAText}>Crear influencer</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.emptyContent}>
                                <Text style={styles.emptyText}>Aún no has creado nada.</Text>
                                <Text style={styles.emptySubtext}>Empieza en Motion Control o crea imágenes para tus vídeos.</Text>
                                <View style={styles.emptyActions}>
                                    <TouchableOpacity style={styles.minimalistCTA} onPress={() => router.push('/(tabs)')}>
                                        <Text style={styles.minimalistCTAText}>Motion Control</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.minimalistCTA} onPress={() => router.push('/(tabs)/influ')}>
                                        <Text style={styles.minimalistCTAText}>Crear imagen</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    </View>
                }
            />


            {/* Full Screen Image/Video Modal */}
            {selectedImageForView && (
                <FullScreenMedia
                    item={selectedImageForView}
                    onClose={() => setSelectedImageForView(null)}
                    onDelete={() => handleDelete(selectedImageForView)}
                />
            )}
        </SafeAreaView>
    );
}

// Sub-component for Full Screen Media to handle Hooks correctly
function FullScreenMedia({ item, onClose, onDelete }: { item: any, onClose: () => void, onDelete: () => void }) {
    const isVideo = item.type === 'generation' && (item.uri.endsWith('.mp4') || item.original_video_url);

    // 1. Visual Player (The generated video - often silent or to be muted)
    const player = useVideoPlayer(item.uri, player => {
        if (isVideo) {
            player.loop = true;
            player.muted = true; // Always mute the visual track
            player.play();
        }
    });

    // 2. Audio Player (The original video - for sound)
    const audioSource = item.original_video_url || item.uri;
    const audioPlayer = useVideoPlayer(audioSource, player => {
        if (isVideo) {
            player.loop = true;
            player.muted = false; // Enable sound here
            player.play();
        }
    });

    // Sync Players (Basic)
    useEffect(() => {
        if (!isVideo) return;

        const subscription = player.addListener('playingChange', (isPlaying) => {
            if (isPlaying) audioPlayer.play();
            else audioPlayer.pause();
        });

        return () => subscription.remove();
    }, [player, audioPlayer, isVideo]);

    const handleShare = async () => {
        try {
            // Download first to share as file
            const fileName = isVideo ? `motion_${Date.now()}.mp4` : `image_${Date.now()}.jpg`;
            const fileUri = FileSystem.cacheDirectory + fileName;

            await FileSystem.downloadAsync(item.uri, fileUri);

            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri);
            } else {
                Alert.alert("Error", "Compartir no está disponible en este dispositivo");
            }
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "No se pudo compartir el archivo.");
        }
    };

    const handleDownload = async () => {
        try {
            console.log("Requesting permissions...");
            const { status } = await MediaLibrary.requestPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert("Permiso denegado", "Necesitamos acceso a tu galería para guardar.");
                return;
            }

            console.log("Downloading file from:", item.uri);
            const fileName = isVideo ? `motion_${Date.now()}.mp4` : `image_${Date.now()}.jpg`;
            const fileUri = FileSystem.cacheDirectory + fileName;

            console.log("Saving to temporary path:", fileUri);
            const downloadRes = await FileSystem.downloadAsync(item.uri, fileUri);

            console.log("Download finished, saving to library:", downloadRes.uri);
            await MediaLibrary.saveToLibraryAsync(downloadRes.uri);

            Alert.alert("Guardado", "Se ha guardado en tu galería.");
        } catch (error: any) {
            console.error("Download failed:", error);
            Alert.alert("Error al guardar", error.message || "No se pudo guardar el archivo.");
        }
    };


    return (
        <Modal visible={true} transparent={true} animationType="fade" onRequestClose={onClose}>
            <View style={styles.fullScreenModal}>
                <BlurView intensity={100} tint="dark" style={StyleSheet.absoluteFill} />

                <TouchableOpacity style={styles.closeModalButton} onPress={onClose}>
                    <X size={24} color="#FFF" />
                </TouchableOpacity>

                {isVideo ? (
                    <View style={styles.fullScreenImage}>
                        <VideoView
                            player={player}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="contain"
                        />
                        {/* Hidden Audio Player */}
                        <VideoView
                            player={audioPlayer}
                            style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }}
                        />
                    </View>
                ) : (
                    <Image source={{ uri: item.uri }} style={styles.fullScreenImage} resizeMode="contain" />
                )}

                <View style={styles.modalActions}>
                    <TouchableOpacity style={styles.iconActionButton} onPress={handleShare}>
                        <Share2 size={24} color="#FFF" />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.iconActionButton} onPress={handleDownload}>
                        <Download size={24} color="#FFF" />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.iconActionButton} onPress={onDelete}>
                        <Trash2 size={24} color="#FF453A" />
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    // Header
    headerContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24, // Match standard
        paddingTop: 12, // More breathing room
        paddingBottom: 12,
        marginBottom: 0,
    },
    creditsBadge: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 4,
    },
    creditsAmount: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
    },
    creditsLabel: {
        color: '#666',
        fontSize: 10,
        fontWeight: '600',
    },
    appName: {
        color: '#E0E0E0',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 2, // Spaced out uppercase
        textTransform: 'uppercase',
    },
    settingsButton: {
        padding: 4,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    contextualActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 4,
        marginTop: -10, // Pull up closer to the grid/selectors
        marginBottom: 4,
    },
    miniActionBtn: {
        backgroundColor: '#1E1E1E',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333',
    },
    miniActionText: {
        color: '#FFF',
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    headerActionButton: {
        padding: 4,
    },
    headerActionText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    greetingContainer: {
        paddingHorizontal: 0, // Removed extra padding, relying on listContent
        marginBottom: 24,
    },
    greetingText: {
        fontSize: 22,
        fontWeight: '600',
        lineHeight: 28,
        textAlign: 'left',
    },
    greetingGray: {
        color: '#666',
    },
    greetingColor: {
        color: '#E0E0E0',
    },
    selectorRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 24,
    },
    selectorCard: {
        flex: 1,
        aspectRatio: 1.1, // Slightly square-ish
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        padding: 16,
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },

    iconCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    activeIconCircle: {
        backgroundColor: '#D4FF00',
    },
    selectorText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#888',
    },
    activeSelectorText: {
        color: '#FFF',
    },
    filterRow: {
        flexDirection: 'row',
        gap: 10,
        paddingBottom: 4,
    },
    // Add Influencer Row
    addInfluencerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1E1E1E',
        marginHorizontal: 24,
        padding: 16,
        borderRadius: 24,
        gap: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#333',
        borderStyle: 'dashed',
    },
    addInfluencerCircle: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#2A2A2A',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#444',
    },
    addInfluencerRowTitle: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '700',
    },
    addInfluencerRowSub: {
        color: '#666',
        fontSize: 12,
        marginTop: 2,
    },
    filterChip: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: '#1E1E1E',
        borderWidth: 1,
        borderColor: '#333',
    },
    activeFilterChip: {
        backgroundColor: '#FFFFFF',
        borderColor: '#FFFFFF',
    },
    filterText: {
        color: '#888',
        fontWeight: '600',
    },
    activeFilterText: {
        color: '#000',
    },
    listContent: {
        paddingHorizontal: 24, // Standard 24
        paddingTop: 24, // Push content down
        paddingBottom: 130, // Increased to clear Tab Bar (125px)
    },
    gridRow: {
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    // Same card styles as before...
    influencerCard: {
        width: COLUMN_WIDTH,
        height: COLUMN_WIDTH * 1.3,
        borderRadius: 20,
        overflow: 'hidden',
        backgroundColor: '#1E1E1E',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    influencerImage: {
        width: '100%',
        height: '100%',
    },
    influencerInfo: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    influencerName: {
        color: 'white',
        fontWeight: '700',
        fontSize: 14,
        flex: 1,
        marginRight: 8,
    },
    mediaCard: {
        width: COLUMN_WIDTH,
        marginBottom: 0,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#1E1E1E',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    mediaImage: {
        width: '100%',
        borderRadius: 16,
    },
    videoBadge: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#D4FF00',
        justifyContent: 'center',
        alignItems: 'center',
    },
    mediaDateBadge: {
        position: 'absolute',
        bottom: 8,
        left: 8,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    dateText: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 10,
        fontWeight: '500',
    },
    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 60,
        paddingHorizontal: 40,
    },
    emptyContent: {
        alignItems: 'center',
        gap: 12,
    },
    emptyText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '600',
        textAlign: 'center',
    },
    emptySubtext: {
        color: '#666',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    emptyActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 12,
    },
    minimalistCTA: {
        backgroundColor: '#1E1E1E',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333',
    },
    minimalistCTAText: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '600',
    },
    // New Influencer Row Styles
    influencerRowContainer: {
        marginBottom: 24,
    },
    influencerRowName: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFF',
        marginBottom: 12,
        paddingHorizontal: 4,
    },
    influencerRowContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    thumbnailCard: {
        width: 100,
        height: 100,
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#333',
    },
    thumbnailImage: {
        width: '100%',
        height: '100%',
    },
    miniDeleteButton: {
        position: 'absolute',
        top: 6,
        right: 6,
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
    },
    multishotSection: {
        flex: 1,
        justifyContent: 'center',
    },
    createMultishotCardSquare: {
        width: 100,
        height: 100,
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333',
        gap: 6,
    },
    createMultishotText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    // Full Screen Modal
    fullScreenModal: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 1000,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.95)',
    },
    closeModalButton: {
        position: 'absolute',
        top: 60,
        right: 24,
        zIndex: 1001,
        padding: 8,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 20,
    },
    fullScreenImage: {
        width: '100%',
        height: '80%',
    },
    modalActions: {
        position: 'absolute',
        bottom: 40,
        flexDirection: 'row',
        gap: 32, // More space between icons
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
    },
    iconActionButton: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: 'rgba(255,255,255,0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    // Removed old modalActionButton styles
});
