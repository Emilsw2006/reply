import React, { useState, useCallback, useRef } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, TextInput, Alert,
    KeyboardAvoidingView, Platform, Linking, Animated, ScrollView, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// Moved specific auth imports to lib/auth.ts to centralize handling logic
import { supabase } from '../lib/supabase';
import { signInWithGoogle, signInWithApple } from '../lib/auth';
import { Eye, EyeOff } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Video, ResizeMode } from 'expo-av';
import { LOGIN_HERO_VIDEOS, useHeroLoginVideos } from '../lib/heroLoginVideos';
import Constants from 'expo-constants';
import { useStore } from '../lib/store';

/** Sessió fake per a Expo Go (els SDK natius de Google/Apple no estan disponibles). */
const IS_EXPO_GO = Constants.appOwnership === 'expo';
const fakeExpoGoSession = (provider: 'google' | 'apple') => {
    const id = `expo-go-${provider}-${Date.now()}`;
    const email = `dev-${provider}@expogo.local`;
    const session: any = {
        access_token: 'expo-go-fake-token',
        refresh_token: 'expo-go-fake-refresh',
        expires_in: 3600,
        token_type: 'bearer',
        user: { id, email, app_metadata: { provider }, user_metadata: {} },
    };
    const user: any = { id, email, full_name: 'Dev Expo Go', tier: 'free', credits: 0 };
    return { session, user };
};

interface AuthUIProps {
    onAuthSuccess: (session: any, user: any) => void;
    initialMode?: 'login' | 'signup';
    /** Se llama una vez cuando el primer vídeo del hero ha cargado (lista para mostrarse). */
    onHeroReady?: () => void;
}

const AuthUI = ({ onAuthSuccess, initialMode = 'signup', onHeroReady }: AuthUIProps) => {
    const insets = useSafeAreaInsets();
    const { height: winH } = useWindowDimensions();
    /** Altura aproximada del bloque formulario + OAuth + pie legal (px); evita que el hero empuje el texto bajo el safe area. */
    const spaceForFormAndFooter = 392 + insets.bottom;
    /** Altura del hero: ahora intenta ocupar todo el espacio superior disponible y solaparse un poco. */
    const heroFrameHeight = Math.max(
        Math.round(winH * 0.48),
        Math.round(winH - spaceForFormAndFooter + 100)
    );
    const heroFadeHeight = Math.max(180, Math.min(Math.floor(winH * 0.60), Math.floor(heroFrameHeight * 0.98)));
    const [isLogin, setIsLogin] = useState(initialMode === 'login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const {
        heroVideoIndex,
        heroVideoProgress,
        heroVideoFade,
        heroVideoRef,
        jumpToHeroVideo,
        handleHeroVideoStatus,
        handleHeroVideoLoad,
    } = useHeroLoginVideos();

    const heroReadyFired = useRef(false);
    const onHeroVideoLoaded = useCallback(() => {
        handleHeroVideoLoad();
        if (!heroReadyFired.current && onHeroReady) {
            heroReadyFired.current = true;
            onHeroReady();
        }
    }, [handleHeroVideoLoad, onHeroReady]);

    const handleAppleLogin = async () => {
        if (IS_EXPO_GO) {
            const { session, user } = fakeExpoGoSession('apple');
            useStore.getState().setSession(session);
            useStore.getState().setUser(user);
            onAuthSuccess(session, user);
            return;
        }
        setLoading(true);
        try {
            const session = await signInWithApple();
            if (session) {
                onAuthSuccess(session, session.user);
            }
        } catch (e: any) {
            console.error('Error in Apple Sign In:', e);
            const msg = e?.message || '';
            const code = e?.code || '';
            if (code === 'ERR_REQUEST_CANCELED') {
                // user cancelled, no alert needed
            } else if (msg.includes('Unacceptable audience') || msg.includes('id_token')) {
                Alert.alert(
                    "Configuración Apple",
                    "En Supabase Dashboard → Auth → Providers → Apple, pon el Client ID exactamente como: com.manu.reply (tu bundle ID)."
                );
            } else if (msg.includes('authorization attempt failed') || code === 'ERR_REQUEST_UNKNOWN' || code === '1000') {
                Alert.alert(
                    "Sign in with Apple no disponible",
                    "El App ID (com.manu.reply) no tiene activada la capacidad 'Sign in with Apple' en Apple Developer Portal, o el perfil de aprovisionamiento del build actual no la incluye.\n\n1) developer.apple.com → Identifiers → com.manu.reply → activa 'Sign in with Apple'.\n2) Regenera el provisioning profile.\n3) Rebuild la app (eas build o expo prebuild + Xcode).\n\nEste error también aparece en simulador si no hay sesión de iCloud."
                );
            } else {
                Alert.alert("Error Apple", msg || "No se pudo iniciar sesión con Apple.");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        if (IS_EXPO_GO) {
            const { session, user } = fakeExpoGoSession('google');
            useStore.getState().setSession(session);
            useStore.getState().setUser(user);
            onAuthSuccess(session, user);
            return;
        }
        setLoading(true);
        try {
            const session = await signInWithGoogle();
            if (session) {
                onAuthSuccess(session, session.user);
            }
        } catch (error: any) {
            console.error('Error in Google Sign In:', error);
            Alert.alert("Error Google", error.message || "No se pudo iniciar sesión con Google.");
        } finally {
            setLoading(false);
        }
    };

    const [showEmailFields, setShowEmailFields] = useState(false);

    const handleEmailAuth = async () => {
        if (!email.trim() || !password.trim()) {
            Alert.alert("Error", "Por favor, introduce tu email y contraseña.");
            return;
        }

        setLoading(true);
        try {
            if (isLogin) {
                const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
                if (data.session) onAuthSuccess(data.session, data.user);
            } else {
                const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
                if (error) throw error;
                if (data.session) {
                    onAuthSuccess(data.session, data.user);
                } else {
                    Alert.alert("Revisa tu correo", "Te hemos enviado un enlace para confirmar tu cuenta.");
                }
            }
        } catch (error: any) {
            Alert.alert("Error", error.message || "Ha ocurrido un error durante la autenticación.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#000' }}>
            <LinearGradient
                colors={['#050505', '#0D0D0D', '#000000']}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={StyleSheet.absoluteFillObject}
            />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <View style={[styles.screenWrap, { paddingBottom: Math.max(insets.bottom, 10) + 6 }]}>
                    <View style={[styles.heroDotsRow, { top: Math.max(insets.top + 8, 14) }]}>
                        {LOGIN_HERO_VIDEOS.map((_, idx) => (
                            <TouchableOpacity
                                key={`hero-dot-${idx}`}
                                style={styles.heroDotHit}
                                onPress={() => jumpToHeroVideo(idx)}
                                activeOpacity={0.85}
                            >
                                <View style={[styles.heroDotTrack, idx === heroVideoIndex && styles.heroDotTrackActive]}>
                                    <View
                                        style={[
                                            styles.heroDotFill,
                                            { width: `${Math.round((heroVideoProgress[idx] || 0) * 100)}%` },
                                        ]}
                                    />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <ScrollView
                        style={styles.lowerScroll}
                        contentContainerStyle={styles.lowerScrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* Hero Section takes remaining space */}
                        <View style={{ flex: 1, marginTop: -20 }}>
                            <View style={styles.heroVisualSection}>
                                <View style={[styles.whitePhotoFrame, { height: heroFrameHeight }]}>
                                    <Animated.View style={[styles.whitePhotoVideoLayer, { opacity: heroVideoFade }]}>
                                        <Video
                                            key={`auth-hero-video-${heroVideoIndex}`}
                                            ref={heroVideoRef}
                                            source={LOGIN_HERO_VIDEOS[heroVideoIndex]}
                                            style={styles.whitePhotoImage}
                                            resizeMode={ResizeMode.COVER}
                                            shouldPlay
                                            isLooping={false}
                                            isMuted
                                            progressUpdateIntervalMillis={250}
                                            onLoad={onHeroVideoLoaded}
                                            onPlaybackStatusUpdate={handleHeroVideoStatus}
                                        />
                                    </Animated.View>
                                    <LinearGradient
                                        colors={['rgba(255,255,255,0)', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.85)', '#000000', '#000000']}
                                        locations={[0, 0.4, 0.7, 0.9, 1]}
                                        style={[styles.whitePhotoFade, { height: heroFadeHeight }]}
                                        pointerEvents="none"
                                    />
                                </View>
                            </View>
                        </View>

                        {/* Actions & Footer pushed to the bottom */}
                        <View style={styles.actionsBottomContainer}>
                            <LinearGradient
                                colors={['transparent', 'rgba(0,0,0,0.7)', '#000000', '#000000']}
                                locations={[0, 0.3, 0.55, 1]}
                                style={styles.actionsFade}
                            />
                            <View style={styles.socialSection}>
                                <TouchableOpacity style={styles.googleBtn} onPress={handleGoogleLogin}>
                                    <Ionicons name="logo-google" size={18} color="#000" />
                                    <Text style={styles.googleBtnText}>Continuar con Google</Text>
                                </TouchableOpacity>

                                {Platform.OS === 'ios' ? (
                                    <TouchableOpacity style={styles.appleBtn} onPress={handleAppleLogin}>
                                        <Ionicons name="logo-apple" size={20} color="#FFF" />
                                        <Text style={styles.appleBtnText}>Continuar con Apple</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            {/* Toggle login / signup */}
                            <TouchableOpacity onPress={() => setIsLogin(!isLogin)} style={styles.toggleWrap}>
                                <Text style={styles.toggleText}>
                                    {isLogin
                                        ? '¿No tienes cuenta? '
                                        : '¿Ya tienes cuenta? '}
                                    <Text style={styles.toggleTextBold}>
                                        {isLogin ? 'Crear cuenta' : 'Inicia sesión'}
                                    </Text>
                                </Text>
                            </TouchableOpacity>

                            {/* Bottom legal */}
                            <View style={styles.bottomBlock}>
                                <View style={styles.legalFooter}>
                                    <Text style={styles.legalText}>Al continuar, aceptas nuestros </Text>
                                    <TouchableOpacity onPress={() => Linking.openURL('https://www.replyapp.es/terms')}>
                                        <Text style={styles.legalLink}>Términos</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.legalText}> y </Text>
                                    <TouchableOpacity onPress={() => Linking.openURL('https://www.replyapp.es/privacy')}>
                                        <Text style={styles.legalLink}>Política de Privacidad</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </View>
    );
};

const styles = StyleSheet.create({
    screenWrap: {
        flex: 1,
    },
    lowerScroll: {
        flex: 1,
    },
    lowerScrollContent: {
        flexGrow: 1,
    },
    actionsBottomContainer: {
        // Botons pujats: reduït paddingTop perquè queden just sota el final del difuminat,
        // i compensem amb marginBottom al socialSection per mantenir el toggle al mateix lloc.
        paddingTop: 0,
        paddingBottom: 48,
        marginTop: -80,
        zIndex: 10,
        backgroundColor: '#000',
    },
    actionsFade: {
        ...StyleSheet.absoluteFillObject,
        height: 180,
        top: -100,
    },
    bottomBlock: {
        alignItems: 'center',
        // Reduït per atansar el text legal al toggle.
        marginTop: 0,
        paddingHorizontal: 8,
    },
    toggleWrap: {
        // Push down: deixem el «¿Ya tienes cuenta?» just sobre els termes legals.
        marginTop: 60,
        marginBottom: 4,
        paddingVertical: 4,
        alignItems: 'center',
    },
    input: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        height: 56,
        paddingHorizontal: 20,
        paddingVertical: Platform.OS === 'android' ? 0 : undefined,
        paddingTop: Platform.OS === 'ios' ? 17 : undefined,
        paddingBottom: Platform.OS === 'ios' ? 15 : undefined,
        borderRadius: 14,
        color: '#FFF',
        fontSize: 16,
        lineHeight: 22,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        textAlignVertical: 'center',
        ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },
    formSection: {
        gap: 10,
        paddingHorizontal: 24,
        marginTop: 0,
        zIndex: 2,
    },
    primaryBtn: {
        backgroundColor: '#FFFFFF',
        width: '100%',
        height: 56,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12
    },
    primaryBtnText: {
        color: '#000',
        fontSize: 13,
        fontWeight: '800',
        letterSpacing: 1.2
    },
    divider: {
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: 18,
        paddingHorizontal: 24,
    },
    line: {
        flex: 1,
        height: 1,
        backgroundColor: '#1A1A1A'
    },
    dividerText: {
        color: 'rgba(255,255,255,0.4)',
        fontSize: 11,
        fontWeight: '700'
    },
    socialSection: {
        gap: 10,
        paddingHorizontal: 24,
        // Compensa el paddingTop:0 del contenidor: el toggle / legal es queden a la mateixa altura.
        marginBottom: 40,
        zIndex: 2,
    },
    appleBtn: {
        backgroundColor: 'transparent',
        width: '100%',
        height: 56,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 10,
        borderWidth: 1,
        borderColor: '#333'
    },
    appleBtnText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.2
    },
    emailOptionBtn: {
        backgroundColor: 'transparent',
        width: '100%',
        height: 56,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 10,
        borderWidth: 1,
        borderColor: '#333'
    },
    emailOptionBtnText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.2
    },
    googleBtn: {
        backgroundColor: '#FFF',
        width: '100%',
        height: 56,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 10
    },
    googleBtnText: {
        color: '#000',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.2
    },
    toggleText: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 14,
        fontWeight: '500',
        textAlign: 'center',
    },
    toggleTextBold: {
        color: '#FFFFFF',
        fontWeight: '800',
    },
    backText: {
        color: '#666',
        fontSize: 12,
        fontWeight: '600'
    },
    legalFooter: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 16,
        maxWidth: 420,
        alignSelf: 'center',
    },
    legalText: {
        color: 'rgba(255,255,255,0.72)',
        fontSize: 11,
    },
    legalLink: {
        color: '#FFFFFF',
        fontSize: 11,
        textDecorationLine: 'underline',
    },
    heroVisualSection: {
        width: '100%',
        marginBottom: 0,
    },
    whitePhotoFrame: {
        width: '100%',
        backgroundColor: '#000',
        overflow: 'hidden',
        position: 'relative',
    },
    whitePhotoVideoLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    whitePhotoImage: {
        width: '130%',
        height: '100%',
        transform: [{ translateX: -117 }],
    },
    whitePhotoFade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
    },
    heroDotsRow: {
        position: 'absolute',
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        zIndex: 999,
        gap: 6,
    },
    heroDotHit: {
        paddingVertical: 6,
        paddingHorizontal: 2,
    },
    heroDotTrack: {
        width: 16,
        height: 4,
        borderRadius: 999,
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    heroDotTrackActive: {
        backgroundColor: 'rgba(255,255,255,0.34)',
    },
    heroDotFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
    },
});

export default AuthUI;
