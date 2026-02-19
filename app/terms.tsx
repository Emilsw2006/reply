import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import Markdown from 'react-native-markdown-display';

export default function TermsScreen() {
    const router = useRouter();
    const [content, setContent] = useState<string>('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchTerms();
    }, []);

    const fetchTerms = async () => {
        try {
            const { data, error } = await supabase
                .from('legal_docs')
                .select('content')
                .eq('slug', 'terms_of_service')
                .single();

            if (data) {
                setContent(data.content);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Feather name="arrow-left" size={24} color="#FFF" />
                </TouchableOpacity>
                <Text style={styles.title}>Terms of Service</Text>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
                {loading ? (
                    <ActivityIndicator size="large" color="#D4FF00" />
                ) : (
                    <Markdown style={markdownStyles}>
                        {content || "No content available."}
                    </Markdown>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#121212' },
    header: { flexDirection: 'row', alignItems: 'center', padding: 20, gap: 16 },
    backBtn: { padding: 4 },
    title: { fontSize: 20, fontWeight: '700', color: '#FFF' },
    content: { padding: 20, paddingBottom: 40 },
});

const markdownStyles = StyleSheet.create({
    body: { color: '#CCC', fontSize: 16, lineHeight: 24 },
    heading1: { color: '#FFF', fontSize: 24, fontWeight: '700', marginBottom: 10, marginTop: 20 },
    heading2: { color: '#FFF', fontSize: 20, fontWeight: '600', marginBottom: 8, marginTop: 16 },
    heading3: { color: '#FFF', fontSize: 18, fontWeight: '600', marginBottom: 6, marginTop: 12 },
    strong: { color: '#FFF', fontWeight: '700' },
    link: { color: '#D4FF00' },
    list_item: { color: '#CCC', marginBottom: 4 },
}) as any;
