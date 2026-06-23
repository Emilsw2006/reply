import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Alert, Dimensions, Share, ScrollView, TextInput, Linking, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertCircle, X, Download, Share2, Lock } from 'lucide-react-native';
import { useStore, uploadFile } from '../lib/store';
import { generateMotionWithWavespeed, editImageWithGeminiMulti, editImageWithWavespeedEdge, generateKlingV3, generateSeedanceMarketing } from '../lib/wavespeed';
import { editImageWithGemini } from '../lib/gemini';
import { editImageWithVertex } from '../lib/vertex';
import { VideoView, useVideoPlayer } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import GlowLoader from '../components/ui/GlowLoader';
import { generateMotion, checkStatus } from '../lib/runpod';
import { supabase } from '../lib/supabase';
import { resolveGenerationCostCents } from '../lib/monetization';
import { formatAppBalanceFromUsdCents } from '../lib/appCurrencyDisplay';

const { width, height } = Dimensions.get('window');

function VideoPreview({ uri }: { uri: string }) {
    const player = useVideoPlayer(uri, (p) => {
        p.loop = true;
        p.play();
    });
    return <VideoView player={player} style={styles.previewMedia} contentFit="contain" />;
}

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
    const current = await MediaLibrary.getPermissionsAsync(true);
    if (current.granted || current.status === 'granted') return true;

    const requested = current.canAskAgain ? await MediaLibrary.requestPermissionsAsync(true) : current;
    if (requested.granted || requested.status === 'granted') return true;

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

export default function GeneratingScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const { type, data, runId } = params;
    const runIdStr =
        typeof runId === 'string' ? runId : Array.isArray(runId) && runId[0] ? String(runId[0]) : '';
    const inputData = data ? JSON.parse(data as string) : {};

    const { createGeneration, createInfluencer, user, checkCredits, deductCredits, logError, fetchUser } = useStore();

    const [status, setStatus] = useState<'generating' | 'success' | 'error'>('generating');
    const [result, setResult] = useState<any>(null);
    const [errorMsg, setErrorMsg] = useState('');
    const [loadingTip, setLoadingTip] = useState('Initializing magic...');
    const [progress, setProgress] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [selectedImageIdx, setSelectedImageIdx] = useState(0);
    const [influencerName, setInfluencerName] = useState('');
    const [isSavingToGallery, setIsSavingToGallery] = useState(false);
    const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
    /** Evita doble `processGeneration` en el mismo montaje (Strict Mode / efecto repetido). */
    const lastGenerationKeyRef = useRef<string | null>(null);

    const isUserSubscribed = (() => {
        const tier = (user?.tier || 'free').toLowerCase();
        const source = (user?.subscription_source || '').toLowerCase();
        return tier !== 'free' || source === 'web';
    })();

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

    useEffect(() => {
        const timer = setInterval(() => {
            setSeconds((s) => s + 1);
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const generationKey = runIdStr || `legacy:${String(type)}:${String(data)}`;
        if (lastGenerationKeyRef.current === generationKey) {
            return;
        }
        lastGenerationKeyRef.current = generationKey;

        console.log('GeneratingScreen: processGeneration', { type, hasRunId: !!runIdStr });
        processGeneration();

        return () => {
            if (progressRef.current) {
                clearInterval(progressRef.current);
                progressRef.current = null;
            }
        };
    }, [type, data, runIdStr]);

    const processGeneration = async () => {
        try {
            console.log("Starting generation for:", type);

            // Usuario sin plan: no generamos de verdad. Mostramos flujo fake + preview borrosa + CTA a paywall.
            if (!isUserSubscribed) {
                const previewUri =
                    inputData?.imageUri ||
                    (Array.isArray(inputData?.imageUris) ? inputData.imageUris[0] : null) ||
                    (Array.isArray(inputData?.images) ? inputData.images[0] : null) ||
                    inputData?.thumbnailUri ||
                    null;

                setLoadingTip('Preparando vista previa...');
                setProgress(5);
                startSimulatedProgress(7);
                await new Promise((resolve) => setTimeout(resolve, 7200));
                stopSimulatedProgress();
                setResult({
                    uri: previewUri || null,
                    type: 'image',
                    paywallLocked: true,
                });
                setStatus('success');
                return;
            }

            const currencyMode = useStore.getState().currencyDisplay;
            const cost = resolveGenerationCostCents(String(type), inputData as Record<string, unknown>, currencyMode);
            if (cost <= 0) {
                throw new Error('No se pudo calcular el coste de esta generación.');
            }

            if (!checkCredits(cost)) {
                throw new Error(`Saldo insuficiente (se necesitan ${formatAppBalanceFromUsdCents(cost, currencyMode)}).`);
            }

            setProgress(5); // Start at 5%

            const refreshBalance = async () => {
                await fetchUser().catch(() => {});
            };

            let clientCharged = false;
            const chargeClientSide = async () => {
                if (clientCharged) return;
                clientCharged = true;
                try {
                    await deductCredits(cost);
                } catch (e) {
                    console.warn('[generating] deductCredits failed:', e);
                }
            };

            const onSuccess = async () => {
                await refreshBalance();
                setStatus('success');
            };

            let runPodJobId = null;

            if (type === 'motion' || type === 'runpod_motion') {
                // For Home Screen 'runpod_motion', we use Wavespeed (Kling) now
                if (type === 'runpod_motion') {
                    setLoadingTip('Generating motion with Wavespeed (Kling)...');
                    startSimulatedProgress(120); // ~2 mins

                    // generateMotionWithWavespeed now takes (imageUri, videoUri, prompt)
                    const charOrientation = inputData.character_orientation === 'image' ? 'image' : 'video';
                    const videoUrl = await generateMotionWithWavespeed(
                        inputData.imageUri,
                        inputData.videoUri,
                        inputData.prompt,
                        charOrientation,
                        { durationSeconds: inputData.durationSeconds, cost }
                    );

                    stopSimulatedProgress();
                    setResult({ uri: videoUrl, type: 'video' });

                    await createGeneration('motion', inputData.influencerId || null, videoUrl, inputData.prompt, undefined, inputData.imageUri, cost);
                    await refreshBalance();
                    setStatus('success');
                    return;

                } else {
                    // Legacy 'motion' from create-motion screen
                    if (inputData.videoUri && inputData.influencerId) {
                        await chargeClientSide();
                        await createGeneration('motion', inputData.influencerId, inputData.videoUri, undefined, undefined, undefined, cost);
                        setResult({ uri: inputData.videoUri, type: 'video' });
                        await onSuccess();
                        return;
                    }
                }

            } else if (type === 'edit') {
                const images = inputData.images || [];
                const firstImage = images[0] || inputData.imageUri;

                if (images.length > 1) {
                    setLoadingTip('Editando imágenes con GPT Image 2...');
                    startSimulatedProgress(40);
                    const wavespeedResult = await editImageWithGeminiMulti(images, inputData.prompt);
                    stopSimulatedProgress();
                    setResult({ uri: wavespeedResult, type: 'image' });
                    await createGeneration('edit', inputData.influencerId || null, wavespeedResult, inputData.prompt, undefined, undefined, cost);
                    await onSuccess();
                } else if (firstImage) {
                    setLoadingTip('Editando con GPT Image 2...');
                    startSimulatedProgress(30);
                    const wavespeedSingle = await editImageWithWavespeedEdge(firstImage, inputData.prompt, 'gpt_image_2_edit');
                    stopSimulatedProgress();
                    setResult({ uri: wavespeedSingle, type: 'image' });
                    await createGeneration('edit', inputData.influencerId || null, wavespeedSingle, inputData.prompt, undefined, undefined, cost);
                    await onSuccess();
                } else {
                    setLoadingTip('Generando imagen con GPT Image 2...');
                    startSimulatedProgress(30);
                    const wavespeedText = await editImageWithWavespeedEdge('', inputData.prompt, 'gpt_image_2_text_to_image');
                    stopSimulatedProgress();
                    setResult({ uri: wavespeedText, type: 'image' });
                    await createGeneration('edit', inputData.influencerId || null, wavespeedText, inputData.prompt, undefined, undefined, cost);
                    await onSuccess();
                }

            } else if (type === 'influencer_create') {
                setLoadingTip('Creando tu influencer con Wavespeed (Flux)...');
                startSimulatedProgress(45);

                // For influencer create, we use the Edge Function so the API key stays server-side
                const wavespeedResult = await editImageWithWavespeedEdge(inputData.imageUri, inputData.prompt);
                stopSimulatedProgress();

                setResult({
                    uri: wavespeedResult,
                    type: 'image',
                    isInfluencerCreate: true,
                });
                await onSuccess();
                return;

            } else if (type === 'kling_v3') {
                setLoadingTip('Preparando imagen...');
                let imageUrl = inputData.imageUris?.[0];
                if (!imageUrl) throw new Error('Se necesita al menos una imagen para Kling 3.0');

                setLoadingTip('Generando vídeo con Kling 3.0 (~1-3 min)...');
                startSimulatedProgress(180); // 3 mins

                // Call client-side Kling 3.0 generation (direct API call)
                const videoUrl = await generateKlingV3(
                    imageUrl,
                    inputData.prompt || '',
                    inputData.duration ?? 5,
                    inputData.ratio || '9:16',
                    inputData.withSound ?? false
                );

                if (!videoUrl) {
                    throw new Error("No se obtuvo la URL del video de Kling");
                }

                stopSimulatedProgress();
                setResult({ uri: videoUrl, type: 'video' });
                await createGeneration('motion', inputData.influencerId || null, videoUrl, inputData.prompt, undefined, imageUrl, cost);
                await onSuccess();
                return;
            } else if (type === 'seedance_marketing') {
                setLoadingTip('Preparando archivos para Marketing Studio...');
                
                setLoadingTip('Generando anuncio con Seedance 2.0 (~1-3 min)...');
                startSimulatedProgress(180); // 3 mins

                const videoUrl = await generateSeedanceMarketing(
                    inputData.imageUris || [],
                    inputData.videoUri,
                    inputData.prompt || '',
                    inputData.format || '9:16',
                    inputData.quality || '720p',
                    inputData.duration
                );

                if (!videoUrl) {
                    throw new Error("No se obtuvo la URL del video de Seedance");
                }

                stopSimulatedProgress();
                setResult({ uri: videoUrl, type: 'video' });
                await createGeneration('motion', inputData.influencerId || null, videoUrl, inputData.prompt, undefined, (inputData.imageUris && inputData.imageUris[0]) || null, cost);
                await onSuccess();
                return;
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
                            const historyType = type === 'edit' ? 'edit' : 'motion';
                            if (inputData.influencerId) {
                                await createGeneration(historyType, inputData.influencerId, outputVideo, inputData.prompt, undefined, undefined, cost);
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
            // Use warn to avoid triggering the dev red overlay; full details are logged to Supabase below.
            console.warn("Generation Failed:", err);

            // Log full details to Supabase
            await useStore.getState().logError(
                err.message || 'Unknown generation error',
                `generation_${type}`,
                { inputData, stack: err.stack }
            );

            // Mensajes específicos por tipo de error
            const msg = (err?.message || '').toLowerCase();
            const isQuotaError = msg.includes('límite de uso') || msg.includes('quota') ||
                msg.includes('resource_exhausted') || msg.includes('429');
            const isWavespeedCredits = msg.includes('insufficient credits') || msg.includes('please top up');
            const needsImage = msg.includes('añade al menos una imagen') || msg.includes('requires imageurls');
            const isMotionControlError = String(type) === 'runpod_motion' || msg.includes('motion control') || msg.includes('kling');
            setErrorMsg(
                needsImage
                    ? 'Añade al menos una imagen para editarla con GPT Image 2.'
                    : isWavespeedCredits
                    ? 'El servicio de generación no tiene saldo disponible en la plataforma. Inténtalo más tarde.'
                    : isQuotaError
                        ? 'Se ha alcanzado el límite de uso de la IA. Espera unos minutos e inténtalo de nuevo.'
                        : isMotionControlError
                            ? (err?.message || 'Motion Control no pudo generar el vídeo. Prueba con un vídeo más corto o una imagen más clara.')
                        : 'Algo salió mal durante la creación. Nuestro equipo ha sido notificado. Por favor intenta de nuevo.'
            );
            setStatus('error');
        }
    };

    const handleDownload = async () => {
        if (isSavingToGallery) return;
        setIsSavingToGallery(true);
        try {
            if (!result?.uri) return;

            const isVideo = result.type === 'video';
            const canSave = await ensureGallerySavePermission();
            if (!canSave) return;

            const localUri = await prepareMediaForGallery(result.uri, isVideo);
            await MediaLibrary.saveToLibraryAsync(localUri);
            Alert.alert("Guardado", isVideo ? "El vídeo se ha guardado en tu galería." : "La imagen se ha guardado en tu galería.");
        } catch (e: any) {
            console.error("Download failed:", e);
            Alert.alert("Error al guardar", e.message || "No se pudo guardar el archivo.");
        } finally {
            setIsSavingToGallery(false);
        }
    };

    const handleShare = async () => {
        try {
            if (!result?.uri) return;

            let fileUri = result.uri; // Default to result.uri

            if (result.uri.startsWith('http')) {
                const fileName = result.type === 'video' ? `motion_${Date.now()}.mp4` : `image_${Date.now()}.jpg`;
                fileUri = FileSystem.cacheDirectory + fileName;
                await FileSystem.downloadAsync(result.uri, fileUri);
            }

            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri);
            } else {
                Alert.alert("Error", "Compartir no est? disponible.");
            }
        } catch (e) {
            console.error(e);
            Alert.alert("Error", "No se pudo compartir.");
        }
    };

    if (status === 'generating') {
        return <GlowLoader progress={progress} seconds={seconds} type={type as string} loadingTip={loadingTip} />;
    }

    if (status === 'error') {
        return (
            <SafeAreaView style={[styles.container, styles.darkBg]}>
                <View style={styles.centerContent}>
                    <AlertCircle size={64} color="#FF453A" />
                    <Text style={styles.errorTitle}>Algo sali? mal</Text>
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
        const selectedImage = result?.uri;
        const name = influencerName.trim() || 'Mi Influencer';

        if (!selectedImage) return;

        try {
            await createInfluencer(name, selectedImage);
            Alert.alert('?Guardado!', `"${name}" se guard? como influencer.`, [
                { text: 'Ver', onPress: () => router.dismissTo('/(tabs)/history') }
            ]);
        } catch (err: any) {
            Alert.alert('Error', 'No se pudo guardar el influencer.');
        }
    };

    // SUCCESS
    const isLockedPreview = !!result?.paywallLocked;

    return (
        <SafeAreaView style={[styles.container, styles.darkBg]}>
            <LinearGradient
                colors={['rgba(212, 255, 0, 0.05)', 'transparent', 'transparent']}
                style={StyleSheet.absoluteFill}
            />
            {!isLockedPreview && (
                <View style={styles.header}>
                    <View>
                        <Text style={styles.headerTitle}>
                            {result?.isInfluencerCreate ? '¡Tu influencer está ready!' : "Ya está listo"}
                        </Text>
                        <Text style={styles.headerSub}>Desliza o descarga tu creación</Text>
                    </View>
                    <TouchableOpacity onPress={() => router.dismissTo('/(tabs)/history')} style={styles.closeBtn}>
                        <X size={24} color="#FFF" />
                    </TouchableOpacity>
                </View>
            )}

            <View style={[styles.resultContainer, isLockedPreview && styles.resultContainerLocked]}>
                {result?.paywallLocked ? (
                    <View style={styles.lockedPreviewWrap}>
                        {result?.uri ? (
                            <Image source={{ uri: result.uri }} style={styles.previewMedia} resizeMode="cover" blurRadius={75} />
                        ) : (
                            <Image source={require('../assets/images/logo_reply.jpg')} style={styles.previewMedia} resizeMode="cover" blurRadius={75} />
                        )}
                        <LinearGradient
                            colors={['rgba(0,0,0,0.24)', 'rgba(0,0,0,0.72)']}
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.lockedPreviewCenterLock}>
                            <Lock size={28} color="#FFFFFF" strokeWidth={2.6} />
                        </View>
                        <TouchableOpacity style={styles.lockedSubscribeBtnOnCard} onPress={() => router.push('/pricing')}>
                            <Text style={styles.lockedSubscribeBtnText}>Suscribirme para desbloquear</Text>
                        </TouchableOpacity>
                    </View>
                ) : result.type === 'video' ? <VideoPreview uri={result.uri} /> : (
                    <Image source={{ uri: result.uri }} style={styles.previewMedia} resizeMode="cover" />
                )}
            </View>

            <View style={[styles.footer, isLockedPreview && styles.footerLocked]}>
                {result?.paywallLocked ? (
                    <>
                        {/* CTA integrada dentro de la tarjeta borrosa */}
                    </>
                ) : result?.isInfluencerCreate ? (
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
                        <TouchableOpacity
                            style={[styles.btnSecondary, { marginTop: 12 }, isSavingToGallery && styles.btnDisabled]}
                            onPress={handleDownload}
                            disabled={isSavingToGallery}
                        >
                            {isSavingToGallery ? (
                                <ActivityIndicator color="#FFF" />
                            ) : (
                                <>
                                    <Download size={20} color="#FFF" />
                                    <Text style={styles.btnTextSecondary}>Descargar</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <TouchableOpacity
                            style={[styles.btnPrimary, isSavingToGallery && styles.btnDisabled]}
                            onPress={handleDownload}
                            disabled={isSavingToGallery}
                        >
                            {isSavingToGallery ? (
                                <ActivityIndicator color="#000" />
                            ) : (
                                <>
                                    <Download size={20} color="#000" />
                                    <Text style={styles.btnTextPrimary}>Descargar</Text>
                                </>
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.btnSecondary} onPress={handleShare}>
                            <Share2 size={20} color="#FFF" />
                            <Text style={styles.btnTextSecondary}>Compartir</Text>
                        </TouchableOpacity>
                    </>
                )}
                {!result?.paywallLocked && (
                    <TouchableOpacity style={[styles.btnSecondary, { marginTop: 12 }]} onPress={() => router.dismissTo('/(tabs)/history')}>
                        <Text style={styles.btnTextSecondary}>Ir a Historial</Text>
                    </TouchableOpacity>
                )}

                <Text style={styles.accuracyLegal}>
                    Recuerda: El contenido subido y generado es responsabilidad única del usuario. Debes usar contenido de tu propiedad. Está prohibido el contenido ofensivo, sexual o ilegal.
                </Text>
            </View>
        </SafeAreaView >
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
        fontSize: 26,
        fontWeight: '800',
        color: '#D4FF00',
        letterSpacing: -0.5,
    },
    headerSub: {
        fontSize: 14,
        color: '#888',
        marginTop: 2,
    },
    closeBtn: {
        padding: 10,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 25,
    },
    resultContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 0,
    },
    resultContainerLocked: {
        marginTop: 70,
    },
    lockedPreviewWrap: {
        width: width - 16,
        height: height * 0.6,
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 28,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
    },
    previewMedia: {
        width: width,
        height: height * 0.6,
        borderRadius: 0,
        backgroundColor: '#000',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(212, 255, 0, 0.2)', // Subtle green border at bottom of media
    },
    lockedPreviewCenterLock: {
        position: 'absolute',
        top: '46%',
        left: '50%',
        transform: [{ translateX: -28 }, { translateY: -28 }],
        backgroundColor: 'rgba(0,0,0,0.48)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        borderRadius: 28,
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockedSubscribeBtnOnCard: {
        position: 'absolute',
        left: 14,
        right: 14,
        top: '58%',
        backgroundColor: '#14141A',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        borderRadius: 20,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockedSubscribeBtn: {
        backgroundColor: '#14141A',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        borderRadius: 24,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockedSubscribeBtnText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    footer: {
        padding: 24,
        gap: 12,
        paddingBottom: 60, // Increased even more to safely clear the iOS home indicator/tab bar
        backgroundColor: '#000', // Solid background for buttons area
    },
    footerLocked: {
        paddingTop: 24,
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
    btnDisabled: {
        opacity: 0.7,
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
    accuracyLegal: {
        color: '#666',
        fontSize: 10,
        textAlign: 'center',
        marginTop: 20,
        marginBottom: 40, // Avoid overlap with bottom bar/home indicator
        width: '100%',
    }
});
