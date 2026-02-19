import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Dimensions, Modal, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Play, Download, Hand } from 'lucide-react-native';
import { Video, ResizeMode } from 'expo-av';
import { StatusBar } from 'expo-status-bar';
import { useStore } from '../lib/store';

const { width, height } = Dimensions.get('window');

// Sample Data (Replace with real URLs)
const MOTION_VIDEOS = [
    { id: '1', title: 'Dance Flow', duration: '12s', thumbnail: 'https://images.pexels.com/photos/1701202/pexels-photo-1701202.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/4919733/4919733-uhd_2160_3840_25fps.mp4' },
    { id: '2', title: 'Walking Strut', duration: '08s', thumbnail: 'https://images.pexels.com/photos/1926769/pexels-photo-1926769.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/5385966/5385966-uhd_2160_3840_25fps.mp4' },
    { id: '3', title: 'Jump Shot', duration: '05s', thumbnail: 'https://images.pexels.com/photos/2820884/pexels-photo-2820884.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/4761426/4761426-uhd_2160_3840_30fps.mp4' },
    { id: '4', title: 'Yoga Pose', duration: '15s', thumbnail: 'https://images.pexels.com/photos/3823039/pexels-photo-3823039.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/3196238/3196238-uhd_2160_3840_25fps.mp4' },
    { id: '5', title: 'Spin Turn', duration: '06s', thumbnail: 'https://images.pexels.com/photos/1701193/pexels-photo-1701193.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/4919740/4919740-uhd_2160_3840_25fps.mp4' },
    { id: '6', title: 'Hand Gestures', duration: '10s', thumbnail: 'https://images.pexels.com/photos/5971275/pexels-photo-5971275.jpeg?auto=compress&cs=tinysrgb&w=600', videoUri: 'https://videos.pexels.com/video-files/6093498/6093498-uhd_2160_3840_25fps.mp4' },
];

export default function MotionLibraryScreen() {
    const router = useRouter();
    const { user } = useStore();
    const [selectedVideo, setSelectedVideo] = useState<{ id: string, title: string, duration: string, thumbnail: string, videoUri: string } | null>(null);

    const handleUseVideo = (videoUri: string) => {
        // Navigate back to Home and pass the video URI
        // We'll use router.dismiss() to go back if it was a modal, or push to home with params?
        // Since it's a stack, we usually go back. But we need to pass data.
        // We can use a global store or navigation params.
        // For now, let's try pushing with params to refresh home.
        router.push({
            pathname: '/(tabs)',
            params: { selectedMotionVideo: videoUri }
        });
    };



    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* Absolute Minimalist Back Button */}
            <SafeAreaView style={styles.floatingBackButtonContainer} edges={['top']}>
                <TouchableOpacity onPress={() => router.push('/(tabs)')} style={styles.minimalistBackButton}>
                    <ChevronLeft size={32} color="#FFF" />
                </TouchableOpacity>
            </SafeAreaView>

            {/* Grid with Header inside */}
            <FlatList
                data={MOTION_VIDEOS}
                ListHeaderComponent={() => (
                    <View style={styles.headerContent}>
                        {/* Spacer for Back Button */}
                        <View style={{ height: 120 }} />

                        {/* Greeting / Title */}
                        <View style={styles.greetingPadding}>
                            <View style={styles.greetingContainer}>
                                <Text style={styles.greetingText}>
                                    <Text style={styles.greetingGray}>Hola {user?.full_name?.split(' ')[0] || 'Creator'},{"\n"}</Text>
                                    <Text style={styles.greetingColor}>Aquí tienes referencias de movimiento</Text>
                                </Text>
                            </View>
                        </View>
                    </View>
                )}
                renderItem={({ item, index }) => (
                    <TouchableOpacity
                        style={[
                            styles.gridItem,
                            index % 2 === 0 ? { marginTop: 24 } : null
                        ]}
                        onPress={() => setSelectedVideo(item)}
                    >
                        <Image source={{ uri: item.thumbnail }} style={styles.thumbnail} />
                        <View style={styles.durationBadge}>
                            <Text style={styles.durationText}>{item.duration}</Text>
                        </View>
                        <View style={styles.titleOverlay}>
                            <Text style={styles.videoTitle}>{item.title}</Text>
                        </View>
                    </TouchableOpacity>
                )}
                keyExtractor={(item) => item.id}
                numColumns={2}
                contentContainerStyle={styles.listContent}
                columnWrapperStyle={styles.columnWrapper}
                showsVerticalScrollIndicator={false}
            />

            {/* Preview Modal */}
            <Modal
                visible={!!selectedVideo}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setSelectedVideo(null)}
            >
                <View style={styles.modalContainer}>
                    {selectedVideo && (
                        <View style={styles.modalContent}>
                            {/* Video Player */}
                            <Video
                                source={{ uri: selectedVideo.videoUri }}
                                style={styles.fullScreenVideo}
                                resizeMode={ResizeMode.COVER}
                                isLooping
                                shouldPlay
                                isMuted={false}
                            />

                            {/* Overlay Controls */}
                            <View style={styles.modalOverlay}>
                                <TouchableOpacity
                                    style={styles.closeButton}
                                    onPress={() => setSelectedVideo(null)}
                                >
                                    <ChevronLeft size={32} color="#FFF" />
                                </TouchableOpacity>

                                <View style={styles.modalBottomContent}>
                                    <View>
                                        <Text style={styles.modalTitle}>{selectedVideo.title}</Text>
                                        <Text style={styles.modalDuration}>{selectedVideo.duration} • Professional Reference</Text>
                                    </View>

                                    <TouchableOpacity
                                        style={styles.useButton}
                                        onPress={() => handleUseVideo(selectedVideo.videoUri)}
                                    >
                                        <Text style={styles.useButtonText}>Usar movimiento</Text>
                                        <Hand size={20} color="#000" />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
    },
    floatingBackButtonContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        zIndex: 10,
        paddingHorizontal: 20,
    },
    minimalistBackButton: {
        paddingVertical: 12,
        // No background, just icon as requested ("minimalista")
    },
    headerContent: {
        marginBottom: 10,
    },
    greetingPadding: {
        paddingHorizontal: 20,
        marginBottom: 10,
    },
    greetingContainer: {
        alignItems: 'flex-start',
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
    listContent: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    columnWrapper: {
        justifyContent: 'space-between',
        marginBottom: 16,
        gap: 16, // Add gap between columns
    },
    gridItem: {
        flex: 1,
        // height: 280, // Dynamic height? No, fixed aspect ratio 9:16
        aspectRatio: 9 / 16,
        backgroundColor: '#1E1E1E',
        borderRadius: 16,
        overflow: 'hidden',
        position: 'relative',
        marginBottom: 0, // Handled by columnWrapper gap if supported, or logic
    },
    thumbnail: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    durationBadge: {
        position: 'absolute',
        top: 8,
        right: 8,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    durationText: {
        color: '#FFF',
        fontSize: 10,
        fontWeight: '600',
    },
    titleOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 12,
        paddingTop: 24,
        // Note: linear-gradient not supported directly in RN standard styles without library, using solid for now or simple opacity
        // Simple fallback
        backgroundColor: 'rgba(0,0,0,0.3)',
    },
    videoTitle: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },

    // Modal Styles
    modalContainer: {
        flex: 1,
        backgroundColor: '#000',
    },
    modalContent: {
        flex: 1,
        position: 'relative',
    },
    fullScreenVideo: {
        flex: 1,
        width: width,
        height: height,
    },
    modalOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'space-between',
        padding: 20,
        paddingTop: 60,
        paddingBottom: 40,
    },
    closeButton: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        borderRadius: 22,
    },
    modalBottomContent: {
        gap: 20,
    },
    modalTitle: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 4,
    },
    modalDuration: {
        color: '#AAA',
        fontSize: 14,
    },
    useButton: {
        backgroundColor: '#D4FF00',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 30,
        gap: 8,
    },
    useButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
    },
});
