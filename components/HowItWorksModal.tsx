import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { X } from 'lucide-react-native';

export interface HowItWorksStep {
    text: string;
}

interface HowItWorksModalProps {
    visible: boolean;
    onClose: () => void;
    title: string;
    steps: HowItWorksStep[];
    price: string; // e.g. "5 TOKENS / SEG. (video)" or "2 CRÉDITOS / imagen"
}

export default function HowItWorksModal({ visible, onClose, title, steps, price }: HowItWorksModalProps) {
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
                <TouchableOpacity style={styles.card} activeOpacity={1} onPress={() => {}}>
                    {/* Close Button */}
                    <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                        <X size={20} color="#8E8E93" />
                    </TouchableOpacity>

                    {/* Title */}
                    <Text style={styles.title}>{title}</Text>

                    {/* Steps */}
                    {steps.map((step, i) => (
                        <View key={i} style={styles.stepRow}>
                            <Text style={styles.stepNum}>{i + 1}.</Text>
                            <Text style={styles.stepText}>{step.text}</Text>
                        </View>
                    ))}

                    {/* Price */}
                    <Text style={styles.price}>{price}</Text>
                </TouchableOpacity>
            </TouchableOpacity>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
    },
    card: {
        backgroundColor: '#1C1C1E',
        borderRadius: 24,
        padding: 28,
        width: '100%',
        maxWidth: 380,
        position: 'relative',
    },
    closeButton: {
        position: 'absolute',
        top: 20,
        right: 20,
        zIndex: 10,
        padding: 4,
    },
    title: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '800',
        marginBottom: 20,
        marginRight: 30, // space for X button
    },
    stepRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 16,
        paddingRight: 8,
    },
    stepNum: {
        color: '#D4FF00',
        fontSize: 15,
        fontWeight: '700',
        marginRight: 10,
        lineHeight: 22,
        minWidth: 20,
    },
    stepText: {
        color: '#AEAEB2',
        fontSize: 15,
        lineHeight: 22,
        flex: 1,
    },
    price: {
        color: '#D4FF00',
        fontSize: 14,
        fontWeight: '700',
        marginTop: 10,
        letterSpacing: 0.5,
    },
});
