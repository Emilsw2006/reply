import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useReminderStore } from '../lib/reminderStore';
import { Check, X } from 'lucide-react-native';

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        backgroundColor: '#1E1E1E', // Very dark grey/black
        borderRadius: 24,
        padding: 24,
        width: '100%',
        maxWidth: 360,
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
        color: '#FFF',
        fontSize: 20,
        fontWeight: '700',
        marginBottom: 20,
    },
    subtitle: {
        color: '#8E8E93',
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 1,
        marginBottom: 16,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 16,
        paddingRight: 10,
    },
    bulletDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#D4FF00', // Lime green
        marginTop: 6,
        marginRight: 12,
    },
    bulletText: {
        color: '#D1D1D6',
        fontSize: 14,
        lineHeight: 20,
        flex: 1, // Let text wrap
    },
    bottomRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 20,
    },
    checkboxContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: 6,
        backgroundColor: '#FFF',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    checkboxUnchecked: {
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderColor: '#666',
    },
    acceptText: {
        color: '#AEAEB2',
        fontSize: 14,
    },
    btn: {
        backgroundColor: '#D4FF00',
        borderRadius: 20,
        paddingVertical: 12,
        paddingHorizontal: 24,
    },
    btnDisabled: {
        backgroundColor: '#333', // Disabled dark grey
    },
    btnText: {
        color: '#000',
        fontSize: 15,
        fontWeight: '600',
    },
    btnTextDisabled: {
        color: '#666',
    },
});

export default function ReminderModal() {
    const { visible, hide } = useReminderStore();
    const [accepted, setAccepted] = useState(false);

    // Reset when modal shows
    useEffect(() => {
        if (visible) {
            setAccepted(false);
        }
    }, [visible]);

    if (!visible) return null;

    const handleAccept = () => {
        if (accepted) {
            hide(true);
        }
    };

    const handleClose = () => {
        hide(false);
    };

    return (
        <Modal visible={visible} transparent animationType="fade">
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
                        <X size={20} color="#8E8E93" />
                    </TouchableOpacity>

                    <Text style={styles.title}>Antes de crear</Text>
                    <Text style={styles.subtitle}>TEN EN CUENTA</Text>

                    <View style={styles.bulletRow}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            Solo debes enviar imágenes y texto si tienes derecho a usarlos: eres el titular o tienes autorización para reproducirlos o transformarlos.
                        </Text>
                    </View>

                    <View style={styles.bulletRow}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            No debes generar contenido que imite sin permiso a personas identificables ni marcas de forma engañosa o que vulnere derechos de terceros.
                        </Text>
                    </View>

                    <View style={styles.bulletRow}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            El resultado generado y cómo lo compartas o uses es tu responsabilidad; debes cumplir la ley aplicable y las normas de la plataforma donde lo publiques.
                        </Text>
                    </View>

                    <View style={styles.bottomRow}>
                        <TouchableOpacity 
                            style={styles.checkboxContainer} 
                            onPress={() => setAccepted(!accepted)}
                            activeOpacity={1}
                        >
                            <View style={[styles.checkbox, !accepted && styles.checkboxUnchecked]}>
                                {accepted && <Check size={14} color="#000" />}
                            </View>
                            <Text style={styles.acceptText}>Acepto</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                            style={[styles.btn, !accepted && styles.btnDisabled]} 
                            disabled={!accepted}
                            onPress={handleAccept}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.btnText, !accepted && styles.btnTextDisabled]}>Continuar</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}
