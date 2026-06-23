import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Image, FlatList, TouchableOpacity, Dimensions, Modal, Share, Alert, Platform, useWindowDimensions, ActivityIndicator, Linking } from 'react-native';
import { scale, fScale } from '../../lib/responsive';
import { useTabSwipe } from '../../lib/useTabSwipe';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Trash2, Play, Settings, Image as ImageIcon, Users, X, Layers, Plus, Share2, Download } from 'lucide-react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useStore } from '../../lib/store';
import { formatAppBalanceFromUsdCents, useAppCurrencyDisplay } from '../../lib/appCurrencyDisplay';
import { tabGreetingStyles, GREETING_TO_PRIMARY_TOP_OFFSET } from '../../lib/tabGreetingStrip';
import { FLOATING_TAB_BAR_BOTTOM_OFFSET, FLOATING_TAB_BAR_HEIGHT } from '../../lib/floatingTabBarInset';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';

const GRID_PADDING = scale(24);
const GRID_GAP = scale(8);
const MEDIA_NUM_COLUMNS = 3;
/** Amplada de cel·la per la graella de mitjans (3 columnes, padding i vores). */
function mediaColumnWidth(screenWidth: number) {
    return (screenWidth - GRID_PADDING * 2 - GRID_GAP * (MEDIA_NUM_COLUMNS - 1)) / MEDIA_NUM_COLUMNS;
}
const SCREEN_WIDTH = Dimensions.get('window').width;
/** Estil legacy no usat en el render actual; manté coherència amb l’antiga graella de 2 columnes. */
const LEGACY_TWO_COL_WIDTH = (SCREEN_WIDTH - GRID_PADDING * 2) / 2;
const CARD_ASPECT = 1;
const SHARE_MESSAGE_VIDEO = '¡Mira este video que creé con Reply! Creado con IA 🎬';
const SHARE_MESSAGE_IMAGE = '¡Mira lo que creé con Reply! Creado con IA ✨';

function mediaExtension(uri: string, isVideo: boolean) {
    const dataMatch = uri.match(/^data:([^;]+);base64,/i);
    if (dataMatch?.[1]) {
        if (dataMatch[1].includes('png')) return 'png';
        if (dataMatch[1].includes('webp')) return 'webp';
        if (dataMatch[1].includes('quicktime')) return 'mov';
        if (dataMatch[1].includes('mp4')) return 'mp4';
    }

    const clean = uri.split('?')[0]?.split('#')[0] ?? '';
    const ext = clean.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
    if (ext && ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm'].includes(ext)) return ext;
    return isVideo ? 'mp4' : 'jpg';
}

async function ensureGallerySavePermission() {
    const current = await MediaLibrary.getPermissionsAsync(false);
    if (current.status === 'granted') return true;

    const requested = current.canAskAgain ? await MediaLibrary.requestPermissionsAsync(false) : current;
    if (requested.status === 'granted') return true;

    Alert.alert(
        'Permiso necesario',
        'Para guardar el archivo en tu galería, activa el permiso de Fotos para Reply.',
        [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Abrir ajustes', onPress: () => Linking.openSettings().catch(() => {}) },
        ]
    );
    return false;
}

async function prepareMediaForGallery(uri: string, isVideo: boolean) {
    const ext = mediaExtension(uri, isVideo);
    const target = `${FileSystem.cacheDirectory}reply_${isVideo ? 'video' : 'image'}_${Date.now()}.${ext}`;

    if (uri.startsWith('data:')) {
        const base64 = uri.split(',')[1];
        if (!base64) throw new Error('El archivo generado no tiene datos válidos.');
        await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
        return target;
    }

    if (uri.startsWith('file://')) return uri;

    const downloaded = await FileSystem.downloadAsync(uri, target);
    if (downloaded.status && downloaded.status >= 400) {
        throw new Error(`No se pudo descargar el archivo (${downloaded.status}).`);
    }
    return downloaded.uri;
}

/** Alçada aproximada del bloc salutació + filtres (FlatList header) per centrar l’estat buit */
const HISTORY_LIST_HEADER_APPROX_H = scale(168);

export default function HistoryScreen() {
    const insets = useSafeAreaInsets();
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const columnWidth = mediaColumnWidth(windowWidth);

    const creditsHeaderH = 52;
    const tabBarVisualSpace =
        FLOATING_TAB_BAR_BOTTOM_OFFSET + FLOATING_TAB_BAR_HEIGHT + Math.max(insets.bottom, 12);
    const flatListViewportH =
        windowHeight - insets.top - insets.bottom - creditsHeaderH;
    const emptyBlockMinHeight = Math.max(
        260,
        flatListViewportH - HISTORY_LIST_HEADER_APPROX_H - tabBarVisualSpace
    );

    const { influencers, generations, fetchGenerations, fetchInfluencers, user, deleteInfluencer, deleteGeneration } = useStore();
    const currencyDisplay = useAppCurrencyDisplay();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'influencers' | 'media'>('media');
    const [filter, setFilter] = useState<'all' | 'motion' | 'image'>('all');
    const [selectedImageForView, setSelectedImageForView] = useState<{ uri: string, type: 'influencer' | 'generation', id: string, name?: string, original_video_url?: string, isVideo?: boolean } | null>(null);

    useEffect(() => {
        fetchGenerations();
        fetchInfluencers();
    }, []);

    useEffect(() => {
        const urls = [
            ...influencers.map(i => i.image),
            ...generations.map(g => g.image_url),
        ].filter((u): u is string => !!u && u.startsWith('http'));
        urls.forEach(url => Image.prefetch(url).catch(() => {}));
    }, [influencers, generations]);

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
                        <Image source={{ uri: item.image }} style={styles.thumbnailImage} resizeMode="cover" />
                        <TouchableOpacity
                            style={styles.miniDeleteButton}
                            onPress={() => handleDelete({ id: item.id, type: 'influencer' })}
                        >
                            <Trash2 size={14} color="#FFF" />
                        </TouchableOpacity>
                    </TouchableOpacity>

                    <View style={styles.multishotSection}>
                        {multishots.length > 0 && (
                            <View style={styles.multishotThumbsRow}>
                                {multishots.map((shot) => (
                                    <TouchableOpacity
                                        key={shot.id}
                                        style={styles.thumbnailCard}
                                        onPress={() => setSelectedImageForView({ uri: shot.image_url || '', type: 'generation', id: shot.id })}
                                    >
                                        <Image source={{ uri: shot.image_url }} style={styles.thumbnailImage} resizeMode="cover" />
                                        <TouchableOpacity
                                            style={styles.miniDeleteButton}
                                            onPress={() => handleDelete({ id: shot.id, type: 'generation' })}
                                        >
                                            <Trash2 size={14} color="#FFF" />
                                        </TouchableOpacity>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    const renderMediaItem = ({ item }: { item: any }) => {
        const isVideo = item.type === 'motion' || (item.video_url && item.video_url.length > 0);
        // Important: For videos, mediaUri must be the video_url to be played,
        // and we use item.image_url as the thumbnail preview.
        const mediaUri = isVideo ? item.video_url : item.image_url;
        const thumbnailUri = item.image_url;

        return (
            <MediaThumbnail
                item={item}
                cardWidth={columnWidth}
                mediaUri={mediaUri}
                thumbnailUri={thumbnailUri}
                isVideo={isVideo}
                onPress={() => setSelectedImageForView({
                    uri: mediaUri,
                    type: 'generation',
                    id: item.id,
                    original_video_url: item.original_video_url,
                    isVideo
                })}
                onDelete={() => handleDelete({ id: item.id, type: 'generation' })}
            />
        );
    };

    // Sub-component for video player to avoid hook issues
    function VideoPreview({ mediaUri }: { mediaUri: string }) {
        const player = useVideoPlayer(mediaUri, p => {
            p.muted = true;
            p.loop = true;
            p.play();
        });

        return (
            <VideoView
                player={player}
                style={styles.mediaImage}
                contentFit="cover"
                nativeControls={false}
            />
        );
    }

    // Sub-component for individual media thumbnails to handle video previews
    function MediaThumbnail({ item, cardWidth, mediaUri, thumbnailUri, isVideo, onPress, onDelete }: any) {
        // Show static thumbnail (image_url) immediately if video
        const [showVideo, setShowVideo] = useState(false);
        const [saving, setSaving] = useState(false);

        // Defer video loading slightly to keep scroll smooth
        useEffect(() => {
            if (isVideo) {
                const timer = setTimeout(() => setShowVideo(true), 1500); // Wait 1.5s before loading video
                return () => clearTimeout(timer);
            }
        }, [isVideo]);

        const handleCardDownload = async (e: any) => {
            e?.stopPropagation?.();
            if (saving) return;
            setSaving(true);
            try {
                const canSave = await ensureGallerySavePermission();
                if (!canSave) return;
                const localUri = await prepareMediaForGallery(mediaUri, isVideo);
                await MediaLibrary.saveToLibraryAsync(localUri);
                Alert.alert('Guardado', isVideo ? 'El vídeo se ha guardado en tu galería.' : 'La imagen se ha guardado en tu galería.');
            } catch (error: any) {
                console.error('Download failed:', error);
                Alert.alert('Error al guardar', error.message || 'No se pudo guardar el archivo.');
            } finally {
                setSaving(false);
            }
        };

        return (
            <TouchableOpacity style={[styles.mediaCard, { width: cardWidth }]} onPress={onPress}>
                <View style={[styles.mediaImageWrapper, { aspectRatio: CARD_ASPECT }]}>
                    {isVideo && showVideo ? (
                        <VideoPreview mediaUri={mediaUri} />
                    ) : (
                        (isVideo && !thumbnailUri) ? (
                            <View style={styles.videoThumbnailPlaceholder}>
                                <View style={styles.videoPlayCircle}>
                                    <Play size={24} color="#FFF" fill="rgba(255,255,255,0.2)" />
                                </View>
                                <Text style={styles.videoPlaceholderLabel}>VIDEO</Text>
                            </View>
                        ) : (
                            <Image
                                source={{ uri: isVideo ? (thumbnailUri || mediaUri) : (mediaUri || thumbnailUri) }}
                                style={styles.mediaImage}
                                resizeMode="cover"
                            />
                        )
                    )}
                </View>
                {/* Play badge (esquerra) per indicar que és vídeo */}
                {isVideo && (
                    <View style={styles.videoBadge}>
                        <Play size={10} color="#000" fill="#000" />
                    </View>
                )}
                {/* Botó descarregar (separat del de borrar) */}
                <TouchableOpacity
                    style={styles.miniDownloadButton}
                    onPress={handleCardDownload}
                    disabled={saving}
                >
                    {saving
                        ? <ActivityIndicator size="small" color="#FFF" />
                        : <Download size={14} color="#FFF" />}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.miniDeleteButton}
                    onPress={onDelete}
                >
                    <Trash2 size={14} color="#FFF" />
                </TouchableOpacity>
            </TouchableOpacity>
        );
    }


    const renderListHeader = () => (
        <View>
            <View style={tabGreetingStyles.stripCompactInList} pointerEvents="box-none">
                <View style={styles.greetingContainer}>
                    <Text style={tabGreetingStyles.text}>
                        <Text style={tabGreetingStyles.gray}>
                            Hola {user?.full_name?.split(' ')[0] || 'Creator'},{'\n'}
                        </Text>
                        <Text style={tabGreetingStyles.white}>Tu historial de creación</Text>
                    </Text>
                </View>
            </View>
            <View style={styles.filterRow}>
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
                    <Text style={[styles.filterText, filter === 'image' && styles.activeFilterText]}>Fotos</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const tabSwipeHandlers = useTabSwipe('/history');

    return (
        <View style={[styles.container, { paddingTop: insets.top }]} {...tabSwipeHandlers}>
            <View style={styles.header}>
                <View style={styles.creditsBadge}>
                    <Text style={styles.creditsAmount}>
                        {formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}
                    </Text>
                    <Text style={styles.creditsLabel}>Saldo</Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                    <Settings size={18} color="#FFF" />
                </TouchableOpacity>
            </View>

            <FlatList
                data={mediaItems}
                keyExtractor={item => item.id}
                renderItem={renderMediaItem}
                numColumns={MEDIA_NUM_COLUMNS}
                key={`media-${MEDIA_NUM_COLUMNS}`}
                columnWrapperStyle={styles.gridRow}
                contentContainerStyle={[
                    styles.listContent,
                    mediaItems.length === 0 && { paddingBottom: tabBarVisualSpace },
                ]}
                bounces={false}
                overScrollMode="never"
                ListHeaderComponent={renderListHeader}
                style={styles.historyFlatList}
                ListFooterComponent={
                    mediaItems.length > 0 ? (
                        <View style={{ paddingHorizontal: 24 }}>
                            <Text style={[styles.accuracyLegal, styles.accuracyLegalFooter]}>
                                La IA puede generar resultados inexactos o inesperados. Use con discreción.
                            </Text>
                        </View>
                    ) : null
                }
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <View style={[styles.emptyStateCenter, { minHeight: emptyBlockMinHeight }]}>
                        <View style={styles.emptyStateInner}>
                            <Text style={styles.emptyText}>Aún no has creado nada.</Text>
                            <Text style={styles.emptySubtext}>
                                En Inicio, tus vídeos con IA. En Crear, imágenes y edición.
                                {'\n\n'}
                                ¿No sabes cómo funciona? El agente te ayuda paso a paso.
                            </Text>
                        </View>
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
        </View>
    );
}

// Sub-component for Full Screen Media to handle Hooks correctly
function FullScreenMedia({ item, onClose, onDelete }: { item: any, onClose: () => void, onDelete: () => void }) {
    const isVideo = item.isVideo ?? (item.type === 'generation' && (item.original_video_url || /\.(mp4|webm|mov)(\?|$)/i.test(item.uri || '')));

    const player = useVideoPlayer(item.uri, p => {
        if (isVideo) {
            p.loop = true;
            p.muted = false;
            p.play();
        }
    });

    const handleShare = async () => {
        try {
            const fileName = isVideo ? `motion_${Date.now()}.mp4` : `image_${Date.now()}.jpg`;
            const fileUri = FileSystem.cacheDirectory + fileName;
            await FileSystem.downloadAsync(item.uri, fileUri);

            const message = isVideo ? SHARE_MESSAGE_VIDEO : SHARE_MESSAGE_IMAGE;
            if (Platform.OS === 'ios') {
                await Share.share({
                    message: message + '\n\nhttps://replyapp.es',
                    url: fileUri,
                    title: 'Creado con Reply',
                });
            } else {
                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(fileUri, {
                        mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
                        dialogTitle: 'Compartir - Creado con Reply ✨',
                    });
                } else {
                    await Share.share({ message, url: fileUri, title: 'Creado con Reply' });
                }
            }
        } catch (error: any) {
            if (error?.message?.includes('cancel') || error?.message?.includes('dismiss')) return;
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
                    <View style={styles.fullScreenVideoContainer}>
                        <VideoView
                            player={player}
                            style={styles.fullScreenVideo}
                            contentFit="contain"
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
    accuracyLegal: {
        color: '#666',
        fontSize: 12,
        lineHeight: 16,
        textAlign: 'center',
    },
    accuracyLegalFooter: {
        paddingVertical: 12,
        paddingHorizontal: 24,
        marginBottom: 8,
    },
    container: {
        flex: 1,
        backgroundColor: '#121212',
    },
    historyFlatList: {
        flex: 1,
    },
    // Header (mateix que home / crear imagen)
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: scale(24),
        paddingVertical: scale(10),
        backgroundColor: '#121212',
        width: '100%',
    },
    creditsBadge: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: scale(4),
    },
    creditsAmount: {
        color: '#FFF',
        fontSize: fScale(14),
        fontWeight: '700',
    },
    creditsLabel: {
        color: '#888',
        fontSize: fScale(10),
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    settingsButton: {
        padding: scale(4),
    },
    appName: {
        color: '#E0E0E0',
        fontSize: fScale(14),
        fontWeight: '700',
        letterSpacing: 2, // Spaced out uppercase
        textTransform: 'uppercase',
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
        alignSelf: 'stretch',
        alignItems: 'flex-start',
        flexShrink: 0,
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
        marginTop: GREETING_TO_PRIMARY_TOP_OFFSET,
        paddingTop: 0,
        paddingBottom: 8,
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
        paddingHorizontal: GRID_PADDING,
        paddingTop: 0,
        flexGrow: 1,
        paddingBottom: 32,
    },
    gridRow: {
        flexDirection: 'row',
        gap: GRID_GAP,
        marginBottom: 12,
    },
    // Same card styles as before...
    influencerCard: {
        width: LEGACY_TWO_COL_WIDTH,
        height: LEGACY_TWO_COL_WIDTH * 1.3,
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
        marginBottom: 0,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#1E1E1E',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    mediaImageWrapper: {
        width: '100%',
        borderRadius: 16,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoThumbnailPlaceholder: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#1a1a1a',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoPlayCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: 'rgba(255,255,255,0.3)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoPlaceholderLabel: {
        marginTop: 8,
        fontSize: 11,
        color: '#888',
        letterSpacing: 1,
    },
    mediaImage: {
        ...StyleSheet.absoluteFillObject,
        width: '100%',
        height: '100%',
        borderRadius: 16,
    },
    videoBadge: {
        position: 'absolute',
        top: 8,
        left: 8,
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
    /** Centra el títol + text entre els filtres i la barra de pestanyes flotant */
    emptyStateCenter: {
        alignSelf: 'stretch',
        justifyContent: 'center',
        paddingHorizontal: 28,
    },
    emptyStateInner: {
        maxWidth: 360,
        alignSelf: 'center',
        width: '100%',
    },
    emptyText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '600',
        textAlign: 'center',
    },
    emptySubtext: {
        marginTop: 14,
        color: '#888',
        fontSize: 14,
        lineHeight: 22,
        textAlign: 'center',
        fontWeight: '400',
        letterSpacing: 0.1,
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
    miniDownloadButton: {
        position: 'absolute',
        bottom: 6,
        right: 6,
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
    },
    multishotSection: {
        flex: 1,
        justifyContent: 'center',
    },
    multishotThumbsRow: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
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
    fullScreenVideoContainer: {
        flex: 1,
        width: '100%',
        justifyContent: 'center',
    },
    fullScreenVideo: {
        width: '100%',
        height: '100%',
        minHeight: 300,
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
