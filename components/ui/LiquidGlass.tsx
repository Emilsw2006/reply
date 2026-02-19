import React from 'react';
import { View, StyleSheet, ViewStyle, DimensionValue, Platform } from 'react-native';
import { BlurView, BlurViewProps } from 'expo-blur';

interface LiquidGlassProps {
    children: React.ReactNode;
    style?: ViewStyle;
    intensity?: number;
    tint?: BlurViewProps['tint'];
    borderRadius?: number;
    borderWidth?: number;
    glowColor?: string;
}

export const LiquidGlass: React.FC<LiquidGlassProps> = ({
    children,
    style,
    intensity = 95, // Higher intensity for "crystal" look
    tint = 'light',
    borderRadius = 30,
    borderWidth = 1.5, // Thicker border for the "refraction" edge
    glowColor = "rgba(255, 255, 255, 0.6)" // Brighter edge
}) => {
    return (
        <View style={[
            styles.container,
            {
                borderRadius,
                backgroundColor: 'rgba(255,255,255,0.02)', // Ultra-transparent for crystal look
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.2,
                shadowRadius: 20,
                borderColor: glowColor,
                borderWidth, // Apply border directly to container for simpler handling if possible, or keep separate layer
            },
            style
        ]}>
            <BlurView
                intensity={intensity}
                tint={tint}
                style={[StyleSheet.absoluteFill, { borderRadius }]}
            />
            {/* Inner Border / Gloss Highlight */}
            <View style={[
                StyleSheet.absoluteFill,
                styles.borderLayer,
                {
                    borderRadius,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.3)', // Inner subtle ring
                }
            ]} pointerEvents="none" />

            {/* Content */}
            <View style={styles.content}>
                {children}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        overflow: 'hidden', // Ensure blur doesn't leak, but might clip shadows on Android
        // To fix shadow clipping on Android/iOS with overflow hidden, we usually need a wrapper.
        // For simplicity in this primitive, we assume the user might wrap it if needed for external shadows,
        // but we add basic elevation here.
        elevation: 10,
    },
    borderLayer: {
        zIndex: 2,
    },
    content: {
        zIndex: 3,
    }
});
