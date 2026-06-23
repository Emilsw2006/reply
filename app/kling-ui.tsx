import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, Image, ScrollView, Alert } from 'react-native';
import { MicOff, Mic, Plus, Edit3, Image as ImageIcon } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { formatEurFromCredits4 } from '../lib/wallet';

export function KlingUI({ user, router }: any) {
    const [prompt, setPrompt] = useState('');
    const [image, setImage] = useState<string | null>(null);
    const [sound, setSound] = useState(false);
    const [duration, setDuration] = useState(5);

    const costPerSec = sound ? 1370 : 950;
    const totalCost = costPerSec * duration;

    const pickImage = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: 'images',
            allowsEditing: false,
            quality: 0.6,
        });

        if (!result.canceled) {
            setImage(result.assets[0].uri);
        }
    };

    const handleGenerate = () => {
        if (!image) {
            Alert.alert("Error", "Debes seleccionar una imagen");
            return;
        }
        if (!prompt.trim()) {
            Alert.alert("Error", "Debes escribir una escena");
            return;
        }
        if ((user?.credits || 0) < totalCost) {
            Alert.alert("Saldo insuficiente", `Necesitas ${formatEurFromCredits4(totalCost)} €`);
            return;
        }

        router.push({
            pathname: '/generating',
            params: {
                type: 'kling_video',
                data: JSON.stringify({
                    imageUri: image,
                    prompt: prompt,
                    duration: duration,
                    sound: sound
                })
            }
        });
    };

    return (
        <View style={styles.container}>
            <View style={styles.row}>
                <View style={styles.card}>
                    <View style={styles.iconCircle}><Edit3 size={20} color="#FFF" /></View>
                    <TextInput 
                        style={styles.textInput} 
                        placeholder="Escribe la escena..." 
                        placeholderTextColor="#666"
                        multiline 
                        value={prompt}
                        onChangeText={setPrompt}
                    />
                    <Text style={styles.cardLabel}>ESCENA</Text>
                </View>

                <TouchableOpacity style={styles.card} onPress={pickImage}>
                    {image ? (
                        <Image source={{ uri: image }} style={StyleSheet.absoluteFill} borderRadius={16} />
                    ) : (
                        <View style={styles.iconCircle}><Plus size={20} color="#FFF" /></View>
                    )}
                    <Text style={[styles.cardLabel, image && { backgroundColor: 'rgba(0,0,0,0.5)', padding: 4 }]}>IMAGEN</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
                <TouchableOpacity style={styles.iconButton} onPress={() => setSound(!sound)}>
                    {sound ? <Mic size={24} color="#FFF" /> : <MicOff size={24} color="#666" />}
                </TouchableOpacity>

                <TouchableOpacity style={styles.durationButton} onPress={() => setDuration(d => d === 5 ? 10 : 5)}>
                    <Text style={styles.durationText}>{duration}s v</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.generateButton} onPress={handleGenerate}>
                    <Text style={styles.generateTitle}>GENERAR</Text>
                    <Text style={styles.generatePrice}>{formatEurFromCredits4(totalCost)} €</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { gap: 16 },
    row: { flexDirection: 'row', gap: 16, height: 180 },
    card: { 
        flex: 1, 
        backgroundColor: '#1E1E1E', 
        borderRadius: 16, 
        padding: 16, 
        borderWidth: 1, 
        borderColor: '#333',
        justifyContent: 'flex-end'
    },
    iconCircle: {
        position: 'absolute', top: 16, left: 16,
        width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center', justifyContent: 'center'
    },
    textInput: {
        position: 'absolute', top: 56, left: 16, right: 16, bottom: 40,
        color: '#FFF', fontSize: 14, textAlignVertical: 'top'
    },
    cardLabel: { color: '#FFF', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
    actionRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
    iconButton: { 
        width: 56, height: 56, borderRadius: 16, backgroundColor: '#1E1E1E', 
        alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#333'
    },
    durationButton: {
        width: 80, height: 56, borderRadius: 16, backgroundColor: '#1E1E1E', 
        alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#333'
    },
    durationText: { color: '#D4FF00', fontSize: 16, fontWeight: '600' },
    generateButton: {
        flex: 1, height: 56, borderRadius: 16, backgroundColor: '#D4FF00',
        alignItems: 'center', justifyContent: 'center'
    },
    generateTitle: { color: '#000', fontSize: 16, fontWeight: '800', letterSpacing: 2 },
    generatePrice: { color: '#000', fontSize: 10, fontWeight: '600', opacity: 0.8 },
});
