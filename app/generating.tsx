import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Alert, Dimensions, Share, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertCircle, X, Download, Share2 } from 'lucide-react-native';
import { useStore } from '../lib/store';
import { generateMultishot, editImageWithWavespeed, generateMotionWithWavespeed } from '../lib/wavespeed';
import { editImageWithGemini } from '../lib/gemini';
import { editImageWithVertex } from '../lib/vertex';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import GlowLoader from '../components/ui/GlowLoader';
import { generateMotion, checkStatus } from '../lib/runpod';

const { width, height } = Dimensions.get('window');

export default function GeneratingScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const { type, data } = params;
    const inputData = data ? JSON.parse(data as string) : {};

    const { createGeneration, createInfluencer, user, checkCredits, deductCredits, logError } = useStore();

    const [status, setStatus] = useState<'generating' | 'success' | 'error'>('generating');
    const [result, setResult] = useState<any>(null);
    const [errorMsg, setErrorMsg] = useState('');
    const [loadingTip, setLoadingTip] = useState('Initializing magic...');
    const [progress, setProgress] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [selectedImageIdx, setSelectedImageIdx] = useState(0);
    const [influencerName, setInfluencerName] = useState('');
    const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Simulated progress that smoothly goes up
    const startSimulatedProgress = useCallback((durationSecs: number = 60) => {
        const targetPercent = 90;
        const intervalMs = 1000;
        const incrementPerTick = targetPercent / durationSecs;

        progressRef.current = setInterval(() => {
            setProgress(old => {
                if (old >= targetPercent) return targetPercent;
                return Math.min(old + incrementPerTick + (Math.random() * 0.5), targetPercent);
            });
        }, intervalMs);
    }, []);

    const stopSimulatedProgress = useCallback(() => {
        if (progressRef.current) {
            clearInterval(progressRef.current);
            progressRef.current = null;
        }
        setProgress(100);
    }, []);

    // Animation & Timers
    useEffect(() => {
        console.log("GeneratingScreen mounted. Status:", status, "Type:", type);
        processGeneration();

        const timer = setInterval(() => {
            setSeconds(s => s + 1);
        }, 1000);

        return () => {
            clearInterval(timer);
            if (progressRef.current) clearInterval(progressRef.current);
        };
    }, []);

    const processGeneration = async () => {
        try {
            console.log("Starting generation for:", type);

            // Determine Cost
            let cost = 0;
            if (type === 'influencer_create' || type === 'edit') cost = 1;
            else if (type === 'multishot') cost = 4;
            else if (type === 'motion' || type === 'runpod_motion') cost = inputData.cost || 10; // Default to 3s cost if not passed

            // Final Credit Check
            if (!checkCredits(cost)) {
                throw new Error(`Créditos insuficientes (${cost} necesarios).`);
            }

            setProgress(5); // Start at 5%

            const onSuccess = async () => {
                const deducted = await deductCredits(cost);
                if (!deducted) console.warn("Credit deduction failed or verified as insufficient after generation.");
                setStatus('success');
            };

            let runPodJobId = null;

            if (type === 'motion' || type === 'runpod_motion') {
                // For Home Screen 'runpod_motion', we use Wavespeed (Kling) now
                if (type === 'runpod_motion') {
                    setLoadingTip('Generating motion with Wavespeed (Kling)...');
                    startSimulatedProgress(120); // ~2 mins

                    // generateMotionWithWavespeed now takes (imageUri, videoUri, prompt)
                    const videoUrl = await generateMotionWithWavespeed(inputData.imageUri, inputData.videoUri, inputData.prompt);

                    stopSimulatedProgress();
                    setResult({ uri: videoUrl, type: 'video' });

                    // Save to history
                    await createGeneration('motion', inputData.influencerId || null, videoUrl, inputData.prompt);
                    await onSuccess();
                    return;

                } else {
                    // Legacy 'motion' from create-motion screen
                    if (inputData.videoUri && inputData.influencerId) {
                        await createGeneration('motion', inputData.influencerId, inputData.videoUri);
                        setResult({ uri: inputData.videoUri, type: 'video' });
                        await onSuccess();
                        return;
                    }
                }

            } else if (type === 'edit') {
                setLoadingTip('Editando con Imagen 3.0 (Vertex AI)...');
                startSimulatedProgress(30);

                const geminiResult = await editImageWithGemini(inputData.imageUri, inputData.prompt);
                // const vertexResult = await editImageWithVertex(inputData.imageUri, inputData.prompt);

                stopSimulatedProgress();
                setResult({ uri: geminiResult, type: 'image' });
                await createGeneration('edit', inputData.influencerId || null, geminiResult, inputData.prompt);
                await onSuccess();
                return;

            } else if (type === 'influencer_create') {
                setLoadingTip('Generando tu influencer con IA...');
                startSimulatedProgress(30);

                const geminiResult = await editImageWithGemini(inputData.imageUri, inputData.prompt);
                stopSimulatedProgress();

                setResult({
                    uri: geminiResult,
                    type: 'image',
                    isInfluencerCreate: true,
                });
                await onSuccess();
                return;

            } else if (type === 'multishot') {
                setLoadingTip('Generando Multishot con Kling (~1 min)...');
                startSimulatedProgress(60);
                const outputs = await generateMultishot(inputData.imageUri, user?.id || 'anonymous');
                stopSimulatedProgress();

                // Extract all image URLs from the outputs array
                const allImages: string[] = [];
                if (Array.isArray(outputs) && outputs.length > 0) {
                    for (const item of outputs) {
                        const url = typeof item === 'string' ? item : item.url || item.image || item.video;
                        if (url) allImages.push(url);
                    }
                }

                if (allImages.length > 0) {
                    console.log(`Multishot generated ${allImages.length} images`);
                    setResult({ uri: allImages[0], type: 'image', allImages });

                    // Save ALL images to gallery
                    setLoadingTip('Guardando imágenes...');
                    for (let i = 0; i < allImages.length; i++) {
                        try {
                            await createGeneration('multishot', inputData.influencerId || null, allImages[i], `multishot ${i + 1}/${allImages.length}`);
                        } catch (saveErr) {
                            console.error(`Failed to save multishot ${i}:`, saveErr);
                        }
                    }

                    await onSuccess();
                    return;
                } else {
                    throw new Error("No output from Wavespeed");
                }
            }

            // Common RunPod Polling Logic
            if (runPodJobId) {
                setLoadingTip('Generating with WanVideo (approx 5-7 mins)...');
                let start = Date.now();
                const timeout = 10 * 60 * 1000; // 10 mins

                // Simulate progress
                const progressInterval = setInterval(() => {
                    setProgress(old => {
                        if (old >= 95) return 95; // Cap at 95% until done
                        // Random increment between 0.1 and 0.5
                        const increment = Math.random() * 0.4 + 0.1;
                        return Math.min(old + increment, 95);
                    });
                }, 1000); // Update every second

                while (true) {
                    if (Date.now() - start > timeout) throw new Error("Generation timed out.");

                    const statusRes = await checkStatus(runPodJobId);
                    console.log(`Job ${runPodJobId} status: ${statusRes.status}`);

                    if (statusRes.status === 'COMPLETED') {
                        const outputVideo = statusRes.output?.video_base64 || statusRes.output?.video || statusRes.output;

                        if (outputVideo && typeof outputVideo === 'string') {
                            setResult({ uri: outputVideo, type: 'video' });
                            // Determine type for history based on interaction
                            const historyType = type === 'edit' ? 'edit' : type === 'multishot' ? 'multishot' : 'motion';
                            if (inputData.influencerId) {
                                await createGeneration(historyType, inputData.influencerId, outputVideo, inputData.prompt);
                            }
                            await onSuccess();
                            break;
                        }
                    } else if (statusRes.status === 'FAILED' || statusRes.status === 'CANCELLED') {
                        throw new Error(`RunPod Generation ${statusRes.status}: ` + JSON.stringify(statusRes.error || "Unknown Error"));
                    }
                    await new Promise(r => setTimeout(r, 5000));
                }
                clearInterval(progressInterval);
                setProgress(100); // Snap to 100%
            }

        } catch (err: any) {
            console.error("Generation Failed:", err);

            // Log full details to Supabase
            await useStore.getState().logError(
                err.message || 'Unknown generation error',
                `generation_${type}`,
                { inputData, stack: err.stack }
            );

            // Show friendly message to user
            setErrorMsg("Algo salió mal durante la creación. Nuestro equipo ha sido notificado y estamos revisándolo. Por favor intenta de nuevo.");
            setStatus('error');
        }
    };

    const handleDownload = async () => {
        try {
            if (!result?.uri) return;

            let uriToSave = result.uri;

            // If data uri, write to file first
            if (uriToSave.startsWith('data:')) {
                const base64Code = uriToSave.split("data:image/jpeg;base64,")[1] || uriToSave.split(',')[1];
                const filename = FileSystem.documentDirectory + `save_${Date.now()}.jpg`;
                await FileSystem.writeAsStringAsync(filename, base64Code, { encoding: FileSystem.EncodingType.Base64 });
                uriToSave = filename;
            } else if (uriToSave.startsWith('http')) {
                const filename = FileSystem.documentDirectory + `save_${Date.now()}.jpg`;
                const { uri } = await FileSystem.downloadAsync(uriToSave, filename);
                uriToSave = uri;
            }

            const { status } = await MediaLibrary.requestPermissionsAsync();
            if (status === 'granted') {
                await MediaLibrary.saveToLibraryAsync(uriToSave);
                Alert.alert("Saved", "Saved to your gallery!");
            } else {
                Alert.alert("Permission required", "Need permission to save to gallery");
            }
        } catch (e) {
            Alert.alert("Error", "Failed to download");
        }
    };

    const handleShare = async () => {
        try {
            if (!result?.uri) return;

            let fileUri = result.uri; // Default to result.uri

            // Handle multishot selection
            if (result.allImages && result.allImages.length > 0) {
                const selected = result.allImages[selectedImageIdx];
                if (selected) {
                    fileUri = FileSystem.cacheDirectory + `multishot_${Date.now()}.jpg`;
                    await FileSystem.downloadAsync(selected, fileUri);
                }
            } else if (result.uri.startsWith('http')) {
                const fileName = result.type === 'video' ? `motion_${Date.now()}.mp4` : `image_${Date.now()}.jpg`;
                fileUri = FileSystem.cacheDirectory + fileName;
                await FileSystem.downloadAsync(result.uri, fileUri);
            }

            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri);
            } else {
                Alert.alert("Error", "Compartir no está disponible.");
            }
        } catch (e) {
            console.error(e);
            Alert.alert("Error", "No se pudo compartir.");
        }
    };

    // --- Render Helpers ---



    const renderVideo = () => {
        // Simple player for preview
        const player = useVideoPlayer(result.uri, player => {
            player.loop = true;
            player.play();
        });
        return <VideoView player={player} style={styles.previewMedia} contentFit="contain" />;
    };

    if (status === 'generating') {
        return <GlowLoader progress={progress} seconds={seconds} type={type as string} />;
    }

    if (status === 'error') {
        return (
            <SafeAreaView style={[styles.container, styles.darkBg]}>
                <View style={styles.centerContent}>
                    <AlertCircle size={64} color="#FF453A" />
                    <Text style={styles.errorTitle}>Algo salió mal</Text>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                    <TouchableOpacity style={styles.btnPrimary} onPress={() => {
                        setStatus('generating');
                        setProgress(0);
                        setSeconds(0);
                        processGeneration();
                    }}>
                        <Text style={styles.btnTextPrimary}>Reintentar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btnSecondary, { marginTop: 12 }]} onPress={() => router.back()}>
                        <Text style={styles.btnTextSecondary}>Volver</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    // Save as influencer handler
    const handleSaveAsInfluencer = async () => {
        const selectedImage = result?.allImages?.[selectedImageIdx] || result?.uri;
        const name = influencerName.trim() || 'Mi Influencer';

        if (!selectedImage) return;

        try {
            await createInfluencer(name, selectedImage);
            Alert.alert('¡Guardado!', `"${name}" se guardó como influencer.`, [
                { text: 'Ver', onPress: () => router.replace('/(tabs)/history') }
            ]);
        } catch (err: any) {
            Alert.alert('Error', 'No se pudo guardar el influencer.');
        }
    };

    // SUCCESS
    return (
        <SafeAreaView style={[styles.container, styles.darkBg]}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>
                    {result?.isInfluencerCreate ? '¡Tu influencer está list@!' : "It's Ready!"}
                </Text>
                <TouchableOpacity onPress={() => router.replace('/(tabs)/history')} style={styles.closeBtn}>
                    <X size={24} color="#FFF" />
                </TouchableOpacity>
            </View>

            <View style={styles.resultContainer}>
                {result.type === 'video' ? renderVideo() : (
                    result.allImages && result.allImages.length > 1 ? (
                        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width, height: height * 0.55 }}
                            onMomentumScrollEnd={(e) => {
                                const idx = Math.round(e.nativeEvent.contentOffset.x / width);
                                setSelectedImageIdx(idx);
                            }}
                        >
                            {result.allImages.map((img: string, idx: number) => (
                                <Image key={idx} source={{ uri: img }} style={{ width, height: height * 0.55 }} resizeMode="cover" />
                            ))}
                        </ScrollView>
                    ) : (
                        <Image source={{ uri: result.uri }} style={styles.previewMedia} resizeMode="cover" />
                    )
                )}
                {result.allImages && result.allImages.length > 1 && (
                    <View style={styles.countBadge}>
                        <Text style={styles.countBadgeText}>{selectedImageIdx + 1} / {result.allImages.length}</Text>
                    </View>
                )}
            </View>

            <View style={styles.footer}>
                {result?.isInfluencerCreate ? (
                    <>
                        <TextInput
                            style={styles.nameInput}
                            placeholder="Nombre de tu influencer..."
                            placeholderTextColor="#666"
                            value={influencerName}
                            onChangeText={setInfluencerName}
                            autoFocus={true}
                        />
                        <TouchableOpacity
                            style={[styles.btnPrimary, !influencerName.trim() && { opacity: 0.5 }]}
                            onPress={handleSaveAsInfluencer}
                            disabled={!influencerName.trim()}
                        >
                            <Text style={styles.btnTextPrimary}>Guardar como Influencer</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.btnSecondary, { marginTop: 12 }]} onPress={handleDownload}>
                            <Download size={20} color="#FFF" />
                            <Text style={styles.btnTextSecondary}>Descargar</Text>
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <TouchableOpacity style={styles.btnPrimary} onPress={handleDownload}>
                            <Download size={20} color="#000" />
                            <Text style={styles.btnTextPrimary}>Descargar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.btnSecondary} onPress={handleShare}>
                            <Share2 size={20} color="#FFF" />
                            <Text style={styles.btnTextSecondary}>Compartir</Text>
                        </TouchableOpacity>
                    </>
                )}
                <TouchableOpacity style={[styles.btnSecondary, { marginTop: 12 }]} onPress={() => router.replace('/(tabs)/history')}>
                    <Text style={styles.btnTextSecondary}>Ir a Historial</Text>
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
    darkBg: {
        backgroundColor: '#000000',
    },
    centerContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    loadingCircle: {
        marginBottom: 32,
    },
    loadingTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 12,
    },
    loadingText: {
        fontSize: 16,
        color: '#888888',
        textAlign: 'center',
    },
    errorTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        marginTop: 24,
        marginBottom: 12,
    },
    errorText: {
        fontSize: 16,
        color: '#FF453A',
        textAlign: 'center',
        marginBottom: 32,
    },
    header: {
        padding: 24,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#D4FF00',
    },
    closeBtn: {
        padding: 8,
        backgroundColor: '#1E1E1E',
        borderRadius: 20,
    },
    resultContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 0,
    },
    previewMedia: {
        width: width,
        height: height * 0.6,
        borderRadius: 0,
        backgroundColor: '#000',
    },
    footer: {
        padding: 24,
        gap: 12,
    },
    nameInput: {
        backgroundColor: '#1E1E1E',
        borderRadius: 14,
        paddingHorizontal: 18,
        paddingVertical: 14,
        color: '#FFF',
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#333',
        marginBottom: 4,
    },
    btnPrimary: {
        backgroundColor: '#D4FF00',
        paddingVertical: 18,
        borderRadius: 24,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    btnTextPrimary: {
        color: '#000000',
        fontSize: 18,
        fontWeight: '700',
    },
    btnSecondary: {
        backgroundColor: '#1E1E1E',
        paddingVertical: 18,
        borderRadius: 24,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    btnTextSecondary: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    countBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: 'rgba(0,0,0,0.7)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    countBadgeText: {
        color: '#D4FF00',
        fontSize: 13,
        fontWeight: '700',
    },
});
