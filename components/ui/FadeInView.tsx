import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

interface FadeInViewProps {
    children: React.ReactNode;
    style?: any;
    duration?: number;
    delay?: number;
}

const FadeInView = ({ children, style, duration = 600, delay = 0 }: FadeInViewProps) => {
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration,
            delay,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [fadeAnim, delay, duration]);

    return <Animated.View style={[style, { opacity: fadeAnim }]}>{children}</Animated.View>;
};

export default FadeInView;
