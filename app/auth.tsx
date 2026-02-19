import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Mail, Lock } from 'lucide-react-native';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import { StatusBar } from 'expo-status-bar';

export default function AuthScreen() {
    const router = useRouter();
    const { checkSession, setHasSeenOnboarding } = useStore();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [isSignup, setIsSignup] = useState(false);

    const handleAuth = async () => {
        if (!email || !password) {
            Alert.alert('Error', 'Please enter both email and password.');
            return;
        }

        setLoading(true);
        try {
            if (isSignup) {
                const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: { full_name: email.split('@')[0] } // Mock name from email
                    }
                });
                if (error) throw error;
                Alert.alert('Success', 'Account created! Please check your email or log in.');
                setIsSignup(false);
            } else {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });
                if (error) throw error;

                // Refresh store state
                await checkSession();
                router.replace('/(tabs)');
            }
        } catch (err: any) {
            Alert.alert('Authentication Error', err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="light" />
            <View style={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.title}>{isSignup ? 'Create Account' : 'Welcome back'}</Text>
                    <Text style={styles.subtitle}>
                        {isSignup ? 'Join to start creating.' : 'Log in to continue creating.'}
                    </Text>
                </View>

                <View style={styles.form}>
                    <View style={styles.inputContainer}>
                        <Mail size={20} color="#666" style={styles.icon} />
                        <TextInput
                            style={styles.input}
                            placeholder="Email"
                            placeholderTextColor="#666"
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                        />
                    </View>
                    <View style={styles.inputContainer}>
                        <Lock size={20} color="#666" style={styles.icon} />
                        <TextInput
                            style={styles.input}
                            placeholder="Password"
                            placeholderTextColor="#666"
                            secureTextEntry={true}
                            value={password}
                            onChangeText={setPassword}
                        />
                    </View>

                    <TouchableOpacity
                        style={[styles.loginButton, loading && styles.disabledButton]}
                        onPress={handleAuth}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <Text style={styles.loginButtonText}>{isSignup ? 'Sign Up' : 'Log In'}</Text>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.switchButton} onPress={() => setIsSignup(!isSignup)}>
                        <Text style={styles.switchText}>
                            {isSignup ? 'Already have an account? Log In' : "Don't have an account? Sign Up"}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.restartButton}
                        onPress={() => {
                            setHasSeenOnboarding(false);
                            router.replace('/onboarding');
                        }}
                    >
                        <Text style={styles.restartText}>↩ Ver Onboarding</Text>
                    </TouchableOpacity>

                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000', // Pure Black
    },
    content: {
        flex: 1,
        padding: 32,
        justifyContent: 'center',
    },
    header: {
        marginBottom: 48,
        alignItems: 'center', // Center align title
    },
    title: {
        fontSize: 32,
        fontWeight: '900', // Bold like Hero
        color: '#FFFFFF',
        marginBottom: 8,
        letterSpacing: -1,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: '#BBBBBB',
        textAlign: 'center',
    },
    form: {
        gap: 16,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1E1E1E', // Dark Input
        borderRadius: 16,
        paddingHorizontal: 16,
        height: 56,
        borderWidth: 1,
        borderColor: '#333',
    },
    icon: {
        marginRight: 12,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#FFFFFF', // White text
    },
    loginButton: {
        backgroundColor: '#FFFFFF', // White Button
        height: 56,
        borderRadius: 30, // Pill Shape
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 16,
        shadowColor: '#FFF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    disabledButton: {
        opacity: 0.7,
    },
    loginButtonText: {
        color: '#000000', // Black Text
        fontSize: 18,
        fontWeight: '700',
    },
    switchButton: {
        marginTop: 24,
        alignItems: 'center',
    },
    switchText: {
        color: '#666',
        fontSize: 14,
        fontWeight: '600',
    },
    restartButton: {
        marginTop: 32,
        alignItems: 'center',
        paddingVertical: 10,
    },
    restartText: {
        color: '#444',
        fontSize: 13,
        fontWeight: '500',
    },
});
