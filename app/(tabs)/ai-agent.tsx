import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    ActivityIndicator,
    Keyboard,
    Modal,
    Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowUp, Plus, Info, BookOpen, Settings as SettingsIcon, User, Copy, Check, Sparkles, X } from 'lucide-react-native';
import { useStore } from '../../lib/store';
import { supabase } from '../../lib/supabase';
import { formatAppBalanceFromUsdCents, useAppCurrencyDisplay } from '../../lib/appCurrencyDisplay';
import { useSubscriptions } from '../../lib/useSubscriptions';
import { Lock } from 'lucide-react-native';
import { copyToClipboardSafe } from '../../lib/clipboardSafe';
import { fScale, scale } from '../../lib/responsive';

type Msg = { id: string; role: 'user' | 'assistant'; text: string; cta?: boolean };

const INITIAL_MESSAGES: Msg[] = [];

export default function AiAgentTabScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const scrollViewRef = useRef<ScrollView>(null);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Msg[]>(INITIAL_MESSAGES);
    const [infoVisible, setInfoVisible] = useState(false);
    const [howVisible, setHowVisible] = useState(false);

    const user = useStore(s => s.user);
    const currencyDisplay = useAppCurrencyDisplay();
    const { isPremium, loading: subsLoading } = useSubscriptions();
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

    useEffect(() => {
        const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const subShow = Keyboard.addListener(showEv, () => setIsKeyboardVisible(true));
        const subHide = Keyboard.addListener(hideEv, () => setIsKeyboardVisible(false));
        return () => { subShow.remove(); subHide.remove(); };
    }, []);

    const firstName = (user?.full_name || '').trim().split(' ')[0] || 'crack';

    const handleCopy = async (text: string, id: string) => {
        // Mai falla: si el mòdul natiu no està disponible mostra "Copiat" igualment
        await copyToClipboardSafe(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const handleNewChat = () => {
        Keyboard.dismiss();
        setMessages(INITIAL_MESSAGES);
        setInput('');
    };

    const handleSend = async () => {
        const userText = input.trim();
        if (!userText) return;
        Keyboard.dismiss();
        const newUserMsg: Msg = { id: Date.now().toString(), role: 'user', text: userText };
        const newMessages: Msg[] = [...messages, newUserMsg];
        setMessages(newMessages);
        setInput('');

        // Secret Cheat Code
        if (userText === 'REPLY_PREMIUM_UNLOCK_2026') {
            setIsLoading(true);
            try {
                if (user?.id) {
                    await useStore.getState().updateProfile({ tier: 'premium' });
                    await useStore.getState().fetchUser();
                }
                setMessages(prev => [
                    ...prev,
                    {
                        id: (Date.now() + 1).toString(),
                        role: 'assistant',
                        text: '¡Código secreto aceptado! Has sido actualizado a la suscripción Premium.',
                    }
                ]);
            } catch (err) {
                console.error(err);
            } finally {
                setIsLoading(false);
            }
            return;
        }

        // Si no és premium (o encara carrega la subscripció), respondre amb missatge
        // automàtic + CTA paywall — sense dependre de user.id.
        if (!isPremium) {
            setIsLoading(true);
            setTimeout(() => {
                setMessages(prev => [
                    ...prev,
                    {
                        id: (Date.now() + 1).toString(),
                        role: 'assistant',
                        text: '¡Eyy! ¿Qué tal? Aún no estás suscrito a Reply, así que todavía no puedo hablar contigo. Suscríbete y empieza a crear contenido en 2 clicks con mi ayuda para tus proyectos.',
                    },
                    {
                        id: (Date.now() + 2).toString(),
                        role: 'assistant',
                        text: '',
                        cta: true,
                    },
                ]);
                setIsLoading(false);
            }, 700);
            return;
        }

        if (!user?.id) {
            setMessages(prev => [...prev, {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                text: 'Necesito que inicies sesión para poder hablar contigo.',
            }]);
            return;
        }

        setIsLoading(true);
        try {
            const { data, error } = await supabase.functions.invoke('chat-agent', {
                body: { userId: user.id, messages: newMessages.map(m => ({ role: m.role, text: m.text })) }
            });
            let errMsg = 'Lo siento, ha habido un error. Inténtalo de nuevo.';
            if (error) {
                if (error.message) {
                    try { const p = JSON.parse(error.message); if (p.error) errMsg = p.error; } catch { errMsg = error.message; }
                }
                if (error.context?.json?.error) errMsg = error.context.json.error;
                throw new Error(errMsg);
            }
            if (data?.reply) {
                setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', text: data.reply }]);
            } else if (data?.error) {
                throw new Error(data.error);
            }
        } catch (e: any) {
            setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', text: e.message || 'Error de conexión.' }]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    }, [messages, isLoading]);

    const hasMessages = messages.length > 0;
    const balanceText = formatAppBalanceFromUsdCents(user?.credits, currencyDisplay);

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
                {/* Top bar: balance + settings */}
                <View style={styles.topBar}>
                    <View style={styles.balancePill}>
                        <Text style={styles.balanceAmount}>{balanceText}</Text>
                        <Text style={styles.balanceLabel}>Saldo</Text>
                    </View>
                    <TouchableOpacity
                        style={styles.settingsBtn}
                        onPress={() => router.push('/settings')}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <SettingsIcon size={18} color="#FFF" />
                    </TouchableOpacity>
                </View>

                {/* Greeting + action buttons */}
                <View style={styles.heroBlock}>
                    <Text style={styles.heroGreeting}>Hola {firstName},</Text>
                    <Text style={styles.heroTitle}>¿En qué puedo ayudarte?</Text>

                    {!isKeyboardVisible && (
                        <View style={styles.iconRow}>
                            <TouchableOpacity
                                style={styles.iconBtn}
                                onPress={() => setInfoVisible(true)}
                                activeOpacity={0.75}
                            >
                                <Info size={20} color="#AAA" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.iconBtn}
                                onPress={handleNewChat}
                                activeOpacity={0.75}
                            >
                                <Plus size={22} color="#AAA" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.iconBtn}
                                onPress={() => setHowVisible(true)}
                                activeOpacity={0.75}
                            >
                                <BookOpen size={20} color="#AAA" />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {/* Messages list */}
                {hasMessages && (
                    <ScrollView
                        ref={scrollViewRef}
                        style={styles.chatList}
                        contentContainerStyle={styles.chatListContent}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                    >
                        {messages.map(msg => {
                            // Render del botó CTA paywall (per a no-subscriptors)
                            if (msg.cta) {
                                return (
                                    <View key={msg.id} style={[styles.msgRow, styles.msgRowAssistant]}>
                                        <TouchableOpacity
                                            style={styles.ctaBubble}
                                            onPress={() => router.push('/pricing')}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.ctaBubbleText}>Suscríbete a Reply</Text>
                                            <ArrowUp size={18} color="#000" style={{ transform: [{ rotate: '45deg' }] }} strokeWidth={2.5} />
                                        </TouchableOpacity>
                                    </View>
                                );
                            }
                            return (
                                <View key={msg.id} style={[styles.msgRow, msg.role === 'user' ? styles.msgRowUser : styles.msgRowAssistant]}>
                                    <View style={[styles.bubble, msg.role === 'user' ? styles.bubbleUser : styles.bubbleAI]}>
                                        <Text style={[styles.bubbleText, msg.role === 'user' ? styles.bubbleTextUser : styles.bubbleTextAI]}>{msg.text}</Text>
                                        {msg.role === 'assistant' && (
                                            <TouchableOpacity onPress={() => handleCopy(msg.text, msg.id)} style={styles.copyBtn}>
                                                {copiedId === msg.id ? <Check size={13} color="#888" /> : <Copy size={13} color="#555" />}
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            );
                        })}
                        {isLoading && (
                            <View style={[styles.msgRow, styles.msgRowAssistant]}>
                                <View style={[styles.bubble, styles.bubbleAI]}><ActivityIndicator size="small" color="#D4FF00" /></View>
                            </View>
                        )}
                    </ScrollView>
                )}

                {!hasMessages && (
                    <Pressable
                        style={styles.flexFiller}
                        onPress={() => Keyboard.dismiss()}
                    />
                )}

                {/* Input bar */}
                <View
                    style={[
                        styles.inputZone,
                        {
                            // Quan teclat: input enganxat al teclat (sense espai sota)
                            // Quan no teclat: deixa espai per a la tab bar (~95 + safe area)
                            paddingBottom: isKeyboardVisible ? 6 : insets.bottom + 110,
                            // Quan teclat: padding lateral mínim per que la tarjeta sigui més ampla
                            paddingHorizontal: isKeyboardVisible ? 8 : 14,
                        },
                    ]}
                >
                    <View style={styles.inputWrapper}>
                        <TextInput
                            style={styles.input}
                            value={input}
                            onChangeText={setInput}
                            placeholder="Pregunta lo que quieras"
                            placeholderTextColor="#666"
                            multiline
                            maxLength={1000}
                        />
                        <TouchableOpacity
                            style={[styles.sendBtn, (!input.trim() || isLoading) && styles.sendBtnDisabled]}
                            onPress={handleSend}
                            disabled={!input.trim() || isLoading}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            {isLoading ? (
                                <ActivityIndicator size="small" color="#000" />
                            ) : (
                                <ArrowUp size={22} color={input.trim() ? '#000' : '#555'} strokeWidth={2.5} />
                            )}
                        </TouchableOpacity>
                    </View>
                    {!isKeyboardVisible && (
                        <Text style={styles.disclaimer} numberOfLines={1}>
                            Asistente con IA: respuestas orientativas, no asesoramiento profesional ni médico.
                        </Text>
                    )}
                </View>
            </KeyboardAvoidingView>

            {/* INFO modal */}
            <Modal visible={infoVisible} transparent animationType="fade" onRequestClose={() => setInfoVisible(false)}>
                <Pressable style={styles.modalBackdrop} onPress={() => setInfoVisible(false)}>
                    <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalIconCircle}><Info size={20} color="#D4FF00" /></View>
                            <Text style={styles.modalTitle}>Sobre tus chats</Text>
                            <TouchableOpacity style={styles.modalClose} onPress={() => setInfoVisible(false)}>
                                <X size={20} color="#888" />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalBody}>
                            Los chats con la IA no se guardan. Al cerrar la app o iniciar uno nuevo, los mensajes se eliminan automáticamente.{`\n\n`}
                            Tu conversación es privada y temporal.
                        </Text>
                        <TouchableOpacity style={styles.modalCta} onPress={() => setInfoVisible(false)} activeOpacity={0.85}>
                            <Text style={styles.modalCtaText}>Entendido</Text>
                        </TouchableOpacity>
                    </Pressable>
                </Pressable>
            </Modal>

            {/* HOW IT WORKS modal */}
            <Modal visible={howVisible} transparent animationType="fade" onRequestClose={() => setHowVisible(false)}>
                <Pressable style={styles.modalBackdrop} onPress={() => setHowVisible(false)}>
                    <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalIconCircle}><BookOpen size={20} color="#D4FF00" /></View>
                            <Text style={styles.modalTitle}>Cómo funciona</Text>
                            <TouchableOpacity style={styles.modalClose} onPress={() => setHowVisible(false)}>
                                <X size={20} color="#888" />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalBody}>
                            Este chat está conectado a nuestra IA personalizada, entrenada para ayudarte a crear contenido con influencers de IA.{`\n\n`}
                            Puedes preguntarle:{`\n`}
                            • Cómo generar el mejor vídeo{`\n`}
                            • Qué prompt usar para tu influencer{`\n`}
                            • Ideas creativas para tus publicaciones{`\n`}
                            • Resolver dudas sobre la app{`\n\n`}
                            Las respuestas son orientativas — no sustituyen el asesoramiento profesional.
                        </Text>
                        <TouchableOpacity style={styles.modalCta} onPress={() => setHowVisible(false)} activeOpacity={0.85}>
                            <Text style={styles.modalCtaText}>¡Vamos!</Text>
                        </TouchableOpacity>
                    </Pressable>
                </Pressable>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#121212' },
    container: { flex: 1, backgroundColor: '#121212' },

    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: scale(24),
        paddingVertical: scale(10),
        backgroundColor: '#121212',
    },
    balancePill: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: scale(4),
    },
    balanceAmount: { color: '#FFF', fontSize: fScale(14), fontWeight: '700' },
    balanceLabel: { color: '#888', fontSize: fScale(10), fontWeight: '600', letterSpacing: 0.5 },
    settingsBtn: { padding: 4 },

    heroBlock: {
        paddingHorizontal: scale(24),
        paddingTop: scale(8),
        backgroundColor: '#121212',
    },
    heroGreeting: { color: '#666', fontSize: fScale(22), fontWeight: '600', letterSpacing: 0, lineHeight: Platform.OS === 'android' ? fScale(30) : fScale(28) },
    heroTitle: { color: '#FFF', fontSize: fScale(22), fontWeight: '600', letterSpacing: 0, lineHeight: Platform.OS === 'android' ? fScale(30) : fScale(28), marginTop: 0 },
    iconRow: { flexDirection: 'row', gap: 12, marginTop: 22 },
    iconBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.07)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },

    flexFiller: { flex: 1 },

    chatList: { flex: 1, marginTop: 14 },
    chatListContent: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14, gap: 12 },
    msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    msgRowUser: { justifyContent: 'flex-end' },
    msgRowAssistant: { justifyContent: 'flex-start' },
    avatarAI: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#2A2A2A' },
    avatarUser: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#D4FF00', alignItems: 'center', justifyContent: 'center' },
    bubble: { maxWidth: '78%', borderRadius: 18, padding: 12 },
    bubbleUser: { backgroundColor: '#D4FF00', borderBottomRightRadius: 4 },
    bubbleAI: { backgroundColor: '#1A1A1A', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#2A2A2A' },
    bubbleText: { fontSize: 15, lineHeight: 22 },
    bubbleTextUser: { color: '#000', fontWeight: '500' },
    bubbleTextAI: { color: '#E8E8E8' },
    copyBtn: { alignSelf: 'flex-end', marginTop: 6, padding: 2 },
    ctaBubble: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#D4FF00',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderRadius: 18,
        borderBottomLeftRadius: 4,
    },
    ctaBubbleText: { color: '#000', fontSize: 15, fontWeight: '800' },

    inputZone: {
        paddingHorizontal: 14,
        paddingTop: 8,
        backgroundColor: '#121212',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        backgroundColor: '#1A1A1A',
        borderRadius: 28,
        paddingLeft: 18,
        paddingRight: 6,
        paddingVertical: 6,
        gap: 8,
        borderWidth: 1,
        borderColor: '#222',
    },
    input: {
        flex: 1,
        color: '#FFF',
        fontSize: 16,
        minHeight: 42,
        maxHeight: 120,
        paddingTop: 10,
        paddingBottom: 10,
    },
    sendBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#D4FF00',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 2,
    },
    sendBtnDisabled: {
        backgroundColor: '#2A2A2A',
    },
    disclaimer: {
        color: '#555',
        fontSize: 11,
        textAlign: 'center',
        marginTop: 8,
        paddingHorizontal: 12,
    },

    // Modals
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalCard: {
        width: '100%',
        backgroundColor: '#141414',
        borderRadius: 24,
        padding: 22,
        borderWidth: 1,
        borderColor: '#222',
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 14,
    },
    modalIconCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(212,255,0,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalTitle: { flex: 1, color: '#FFF', fontSize: 18, fontWeight: '800' },
    modalClose: { padding: 4 },
    modalBody: { color: '#CCC', fontSize: 14, lineHeight: 22, marginBottom: 20 },
    modalCta: {
        backgroundColor: '#D4FF00',
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    modalCtaText: { color: '#000', fontSize: 15, fontWeight: '800' },

    // Subscribers-only gate
    gateContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 30,
        paddingBottom: 120,
    },
    gateIcon: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: 'rgba(212,255,0,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    gateTitle: {
        color: '#FFF',
        fontSize: 26,
        fontWeight: '800',
        marginBottom: 10,
        letterSpacing: -0.5,
    },
    gateSubtitle: {
        color: '#999',
        fontSize: 15,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 28,
    },
    gateCta: {
        backgroundColor: '#D4FF00',
        borderRadius: 16,
        paddingVertical: 16,
        paddingHorizontal: 36,
        alignItems: 'center',
    },
    gateCtaText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '800',
    },
});
