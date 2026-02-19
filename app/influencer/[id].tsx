import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Image, FlatList, TouchableOpacity, Dimensions, Modal, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useStore } from '../../lib/store';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

const { width, height } = Dimensions.get('window');
const COLUMN_COUNT = 3;
const ITEM_SIZE = width / COLUMN_COUNT;

export default function InfluencerDetailScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { influencers, generations } = useStore();

    const influencer = influencers.find(i => i.id === id);
    // Filter specifically for Gallery items (Edit & Multishot)
    const galleryItems = generations.filter(g => g.influencer_id === id && (g.type === 'edit' || g.type === 'multishot'));
    const motionCount = generations.filter(g => g.influencer_id === id && g.type === 'motion').length;

    // Full Screen State
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!influencer) {
            // Handle not found
        }
    }, [influencer]);

    const handleSaveToLibrary = async (imageUrl: string) => {
        setSaving(true);
        try {
            const { status } = await MediaLibrary.requestPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert("Permission needed", "Please grant access to save images.");
                return;
            }

            // Download to verify it's a file
            const filename = imageUrl.split('/').pop() || 'saved_image.jpg';
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;

            const { uri } = await FileSystem.downloadAsync(imageUrl, fileUri);

            await MediaLibrary.saveToLibraryAsync(uri);
            Alert.alert("Saved!", "Image saved to your Photos.");
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setSaving(false);
        }
    };

    const handleShare = async (imageUrl: string) => {
        try {
            // For sharing, we usually need a local file
            const filename = imageUrl.split('/').pop() || 'share_image.jpg';
            const fileUri = `${FileSystem.cacheDirectory}${filename}`;
            await FileSystem.downloadAsync(imageUrl, fileUri);

            if (!(await Sharing.isAvailableAsync())) {
                Alert.alert("Error", "Sharing is not available on this device");
                return;
            }
            await Sharing.shareAsync(fileUri);
        } catch (error: any) {
            Alert.alert("Error", error.message);
        }
    };

    const renderItem = ({ item }: { item: any }) => (
        <TouchableOpacity style={styles.gridItem} onPress={() => setSelectedImage(item.image_url)}>
            <Image source={{ uri: item.image_url }} style={styles.image} resizeMode="cover" />
            {item.type === 'multishot' && (
                <View style={styles.badge}>
                    <Feather name="layers" size={12} color="white" />
                </View>
            )}
            {item.type === 'edit' && (
                <View style={[styles.badge, { backgroundColor: 'rgba(0,0,0,0.4)' }]}>
                    <Feather name="edit-2" size={12} color="white" />
                </View>
            )}
        </TouchableOpacity>
    );

    if (!influencer) return <View style={styles.container} />;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Feather name="arrow-left" size={24} color="black" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>{influencer.name}</Text>
            </View>

            <View style={styles.profileHeader}>
                <Image source={{ uri: influencer.image }} style={styles.avatarLarge} />
                <Text style={styles.stats}>
                    {galleryItems.length} Images • {motionCount} Motions
                </Text>
            </View>

            <View style={styles.galleryHeader}>
                <Text style={styles.sectionTitle}>Gallery</Text>
            </View>

            <FlatList
                data={galleryItems}
                keyExtractor={item => item.id}
                renderItem={renderItem}
                numColumns={COLUMN_COUNT}
                contentContainerStyle={styles.grid}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>No edits or multishots yet.</Text>
                    </View>
                }
            />

            {/* FULL SCREEN MODAL */}
            <Modal visible={!!selectedImage} transparent={true} animationType="fade">
                <View style={styles.modalContainer}>
                    <TouchableOpacity
                        style={styles.closeButton}
                        onPress={() => setSelectedImage(null)}
                    >
                        <Feather name="x" size={30} color="white" />
                    </TouchableOpacity>

                    {selectedImage && (
                        <Image
                            source={{ uri: selectedImage }}
                            style={styles.fullScreenImage}
                            resizeMode="contain"
                        />
                    )}

                    <View style={styles.modalActions}>
                        <TouchableOpacity
                            style={styles.actionButton}
                            onPress={() => selectedImage && handleSaveToLibrary(selectedImage)}
                            disabled={saving}
                        >
                            {saving ? <ActivityIndicator color="white" /> : <Feather name="download" size={24} color="white" />}
                            <Text style={styles.actionText}>Save</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.actionButton}
                            onPress={() => selectedImage && handleShare(selectedImage)}
                        >
                            <Feather name="share" size={24} color="white" />
                            <Text style={styles.actionText}>Share</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 24,
        borderBottomWidth: 1,
        borderBottomColor: '#F2F2F7',
    },
    backButton: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
    },
    profileHeader: {
        alignItems: 'center',
        paddingVertical: 32,
    },
    avatarLarge: {
        width: 100,
        height: 100,
        borderRadius: 50,
        marginBottom: 16,
        backgroundColor: '#F2F2F7',
    },
    stats: {
        fontSize: 16,
        color: '#8E8E93',
    },
    galleryHeader: {
        paddingHorizontal: 24,
        paddingBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    grid: {
        paddingBottom: 40,
    },
    gridItem: {
        width: ITEM_SIZE,
        height: ITEM_SIZE, // Square
        borderWidth: 1,
        borderColor: '#FFFFFF',
    },
    image: {
        width: '100%',
        height: '100%',
    },
    badge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        backgroundColor: 'rgba(0,0,0,0.6)',
        padding: 4,
        borderRadius: 4,
    },
    emptyContainer: {
        padding: 40,
        alignItems: 'center',
    },
    emptyText: {
        color: '#C7C7CC',
        fontSize: 16,
    },
    // Modal Styles
    modalContainer: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.95)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    closeButton: {
        position: 'absolute',
        top: 60,
        right: 20,
        padding: 10,
        zIndex: 10,
    },
    fullScreenImage: {
        width: width,
        height: height * 0.7,
    },
    modalActions: {
        position: 'absolute',
        bottom: 50,
        flexDirection: 'row',
        gap: 40,
    },
    actionButton: {
        alignItems: 'center',
        gap: 8,
    },
    actionText: {
        color: 'white',
        fontSize: 14,
        fontWeight: '500',
    }
});
