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
    SafeAreaView,
    ActivityIndicator,
    Keyboard,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Send, Sparkles, User, Copy, Check } from 'lucide-react-native';
import { copyToClipboardSafe } from '../lib/clipboardSafe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSubscriptions } from '../lib/useSubscriptions';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';

export default function ChatScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const scrollViewRef = useRef<ScrollView>(null);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [messages, setMessages] = useState([
        {
            id: '1',
            role: 'assistant',
            text: '¡Hola! Soy tu Agente IA. ¿En qué puedo ayudarte a crear hoy? Puedes preguntarme cómo generar el mejor video o crear el influencer perfecto.',
        }
    ]);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const { isPremium, loading } = useSubscriptions();
    const user = useStore(s => s.user);

    useEffect(() => {
        if (!loading && !isPremium) {
            // Push inside timeout to prevent state update during render warnings
            setTimeout(() => {
                router.replace('/subscriber-only');
            }, 0);
        }
    }, [loading, isPremium, router]);

    const handleCopy = async (text: string, id: string) => {
        await copyToClipboardSafe(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const handleSend = async () => {
        const userText = input.trim();
        if (!userText || !user?.id) return;

        Keyboard.dismiss();
        
        const newUserMsg = {
            id: Date.now().toString(),
            role: 'user',
            text: userText,
        };
        
        const newMessages = [...messages, newUserMsg];
        setMessages(newMessages);
        setInput('');
        setIsLoading(true);

        // Secret Cheat Code
        if (userText === 'REPLY_PREMIUM_UNLOCK_2026') {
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

        try {
            const apiMessages = newMessages.map(m => ({
                role: m.role,
                text: m.text
            }));

            const { data, error } = await supabase.functions.invoke('chat-agent', {
                body: {
                    userId: user.id,
                    messages: apiMessages
                }
            });

            if (error) {
                // Supabase HttpError object might contain context
                let errMsg = 'Lo siento, ha habido un error de conexión al procesar tu mensaje. Inténtalo de nuevo.';
                
                try {
                    if (error.context && typeof error.context.json === 'function') {
                        const parsedContext = await error.context.json();
                        if (parsedContext?.error) {
                            errMsg = parsedContext.error;
                        }
                    } else if (error.message && error.message !== 'Edge Function returned a non-2xx status code') {
                        try {
                            const parsed = JSON.parse(error.message);
                            if (parsed.error) errMsg = parsed.error;
                        } catch {
                            errMsg = error.message;
                        }
                    } else if (error.context?.json?.error) {
                        errMsg = error.context.json.error;
                    }
                } catch (e) {
                    // Ignore parse errors and keep default errMsg
                }
                
                throw new Error(errMsg);
            }

            if (data?.reply) {
                setMessages(prev => [
                    ...prev,
                    {
                        id: (Date.now() + 1).toString(),
                        role: 'assistant',
                        text: data.reply,
                    }
                ]);
            } else if (data?.error) {
                throw new Error(data.error);
            } else {
                throw new Error("No response");
            }
        } catch (error: any) {
            setMessages(prev => [
                ...prev,
                {
                    id: (Date.now() + 1).toString(),
                    role: 'assistant',
                    text: error.message || 'Lo siento, ha habido un error de conexión al procesar tu mensaje. Inténtalo de nuevo.',
                }
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
    }, [messages, isLoading]);

    if (loading || !isPremium) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                    <ActivityIndicator size="large" color="#D4FF00" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={[styles.header, { paddingTop: Platform.OS === 'android' ? insets.top : 10 }]}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => router.back()}
                        hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                    >
                        <ArrowLeft size={24} color="#FFF" />
                    </TouchableOpacity>
                    <View style={styles.headerTitleContainer}>
                        <Sparkles size={18} color="#D4FF00" />
                        <Text style={styles.headerTitle}>Chat IA</Text>
                    </View>
                    <View style={{ width: 24 }} />
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    style={styles.chatList}
                    contentContainerStyle={styles.chatListContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {messages.map((msg) => {
                        const isAssistant = msg.role === 'assistant';
                        return (
                            <View
                                key={msg.id}
                                style={[
                                    styles.messageRow,
                                    isAssistant ? styles.messageRowAssistant : styles.messageRowUser
                                ]}
                            >
                                {isAssistant && (
                                    <View style={styles.avatar}>
                                        <Sparkles size={16} color="#000" />
                                    </View>
                                )}
                                
                                <View
                                    style={[
                                        styles.messageBubble,
                                        isAssistant ? styles.messageBubbleAssistant : styles.messageBubbleUser
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.messageText,
                                            isAssistant ? styles.messageTextAssistant : styles.messageTextUser
                                        ]}
                                    >
                                        {msg.text}
                                    </Text>
                                    
                                    {isAssistant && (
                                        <TouchableOpacity 
                                            style={styles.copyBtn} 
                                            onPress={() => handleCopy(msg.text, msg.id)}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        >
                                            {copiedId === msg.id ? (
                                                <Check size={14} color="#888" />
                                            ) : (
                                                <Copy size={14} color="#888" />
                                            )}
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        );
                    })}
                    
                    {isLoading && (
                        <View style={[styles.messageRow, styles.messageRowAssistant]}>
                            <View style={styles.avatar}>
                                <Sparkles size={16} color="#000" />
                            </View>
                            <View style={[styles.messageBubble, styles.messageBubbleAssistant, styles.typingBubble]}>
                                <ActivityIndicator size="small" color="#D4FF00" />
                            </View>
                        </View>
                    )}
                </ScrollView>

                <View style={[styles.inputContainer, { paddingBottom: Platform.OS === 'ios' ? 20 : 16 }]}>
                    <View style={styles.inputWrapper}>
                        <TextInput
                            style={styles.input}
                            placeholder="Pregúntale cualquier cosa a la IA..."
                            placeholderTextColor="#666"
                            value={input}
                            onChangeText={setInput}
                            multiline
                            maxLength={1000}
                        />
                        <TouchableOpacity
                            style={[
                                styles.sendBtn,
                                !input.trim() && styles.sendBtnDisabled
                            ]}
                            onPress={handleSend}
                            disabled={!input.trim() || isLoading}
                        >
                            <Send size={18} color={input.trim() ? "#000" : "#555"} />
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#121212',
    },
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#222',
    },
    backBtn: {
        padding: 4,
    },
    headerTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    headerTitle: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '700',
    },
    chatList: {
        flex: 1,
    },
    chatListContent: {
        padding: 20,
        gap: 20,
    },
    messageRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 12,
        maxWidth: '90%',
    },
    messageRowAssistant: {
        alignSelf: 'flex-start',
    },
    messageRowUser: {
        alignSelf: 'flex-end',
    },
    avatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#D4FF00',
        alignItems: 'center',
        justifyContent: 'center',
    },
    messageBubble: {
        padding: 14,
        borderRadius: 20,
    },
    messageBubbleAssistant: {
        backgroundColor: '#1E1E1E',
        borderBottomLeftRadius: 4,
    },
    messageBubbleUser: {
        backgroundColor: '#2D7EF8',
        borderBottomRightRadius: 4,
    },
    messageText: {
        fontSize: 16,
        lineHeight: 22,
    },
    messageTextAssistant: {
        color: '#FFF',
    },
    messageTextUser: {
        color: '#FFF',
    },
    copyBtn: {
        position: 'absolute',
        right: 12,
        bottom: 12,
    },
    typingBubble: {
        paddingHorizontal: 20,
        paddingVertical: 15,
    },
    inputContainer: {
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: '#222',
        backgroundColor: '#121212',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        backgroundColor: '#1E1E1E',
        borderRadius: 24,
        paddingHorizontal: 16,
        paddingVertical: 10,
        gap: 12,
    },
    input: {
        flex: 1,
        color: '#FFF',
        fontSize: 16,
        minHeight: 24,
        maxHeight: 120,
        paddingTop: 0,
        paddingBottom: 0,
    },
    sendBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#D4FF00',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: -4,
    },
    sendBtnDisabled: {
        backgroundColor: '#333',
    },
});
