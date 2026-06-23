import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, StyleSheet, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Camera, Zap } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../lib/store';

export default function CreateInfluencerScreen() {
    const router = useRouter();
    const createInfluencer = useStore((state) => state.createInfluencer);

    const [name, setName] = useState('');
    const [image, setImage] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const pickImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: false,
            aspect: [1, 1],
            quality: 0.6,
        });

        if (!result.canceled) {
            setImage(result.assets[0].uri);
        }
    };

    const handleCreate = async () => {
        if (!name || !image) {
            Alert.alert('Missing Data', 'Please add a name and a photo.');
            return;
        }

        setLoading(true);
        try {
            await createInfluencer(name, image);
            Alert.alert('Success', 'Influencer created successfully!');
            router.replace('/(tabs)');
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to create influencer');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 }]}>

                <View style={styles.header}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <ArrowLeft size={24} color="black" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>New Influencer</Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.label}>1. Base Photo</Text>
                    <TouchableOpacity onPress={pickImage} style={styles.imagePicker}>
                        <Image
                            source={require('../assets/images/premium_influencer.png')}
                            style={[StyleSheet.absoluteFill, { opacity: 0.25 }]}
                            resizeMode="cover"
                        />
                        {image ? (
                            <Image source={{ uri: image }} style={styles.uploadedImage} />
                        ) : (
                            <View style={styles.placeholderContainer}>
                                <Camera size={32} color="#000" />
                                <Text style={[styles.placeholderText, { color: '#000' }]}>Toca para añadir foto</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    <Text style={styles.label}>2. Character Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex. Cyber Sonya"
                        placeholderTextColor="#8E8E93"
                        value={name}
                        onChangeText={setName}
                    />

                    <TouchableOpacity
                        style={[styles.button, (!name || !image) && styles.disabledButton]}
                        onPress={handleCreate}
                        disabled={!name || !image}
                    >
                        {loading ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <>
                                <Text style={styles.buttonText}>Generate Influencer</Text>
                                <Zap size={20} color="white" />
                            </>
                        )}
                    </TouchableOpacity>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    scrollContent: {
        padding: 24,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 32,
    },
    backButton: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#000000',
    },
    card: {
        backgroundColor: '#FFFFFF',
    },
    label: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 12,
    },
    imagePicker: {
        width: '100%',
        aspectRatio: 1,
        backgroundColor: '#F2F2F7',
        borderRadius: 24,
        marginBottom: 32,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    uploadedImage: {
        width: '100%',
        height: '100%',
    },
    placeholderContainer: {
        alignItems: 'center',
        gap: 8,
    },
    placeholderText: {
        color: '#8E8E93',
        fontWeight: '600',
    },
    input: {
        backgroundColor: '#F2F2F7',
        borderRadius: 16,
        padding: 20,
        fontSize: 18,
        color: '#000000',
        marginBottom: 32,
    },
    button: {
        backgroundColor: '#000000',
        paddingVertical: 20,
        borderRadius: 16,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 5,
    },
    disabledButton: {
        opacity: 0.5,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    }
});
