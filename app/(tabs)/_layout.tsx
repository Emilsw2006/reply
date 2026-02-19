import { Tabs } from 'expo-router';
import { View, Platform, StyleSheet } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';

export default function TabLayout() {
    const insets = useSafeAreaInsets();

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    position: 'absolute',
                    bottom: 30, // Floating
                    left: 0,
                    right: 0,
                    marginHorizontal: 16, // Match default iOS Dock margins
                    height: 95, // Photo match height
                    elevation: 0,
                    backgroundColor: 'transparent',
                    borderTopWidth: 0, // No border line
                    borderRadius: 35, // iOS Dock rounded corners
                    paddingHorizontal: 25, // Balanced spacing
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 10 }, // Deeper shadow for float
                    shadowOpacity: 0.25,
                    shadowRadius: 15,
                },
                tabBarBackground: () => (
                    <BlurView
                        intensity={85} // Standard iOS blur
                        tint="dark"
                        style={{
                            ...StyleSheet.absoluteFillObject,
                            borderRadius: 35, // Match container
                            overflow: 'hidden',
                            backgroundColor: 'rgba(30,30,35,0.75)', // Glassy, slightly lighter than fully opaque
                            // NO BORDER ("que no tingui linea bordea")
                        }}
                    />
                ),
                tabBarShowLabel: false,
                tabBarActiveTintColor: '#D4FF00',
                tabBarInactiveTintColor: '#FFF',
                tabBarItemStyle: {
                    height: 95, // Match bar
                    paddingTop: 28, // "Una mica mes abaix... just al centre"
                    paddingBottom: 0,
                    justifyContent: 'center',
                    alignItems: 'center',
                },
            }}
        >
            <Tabs.Screen
                name="influ"
                options={{
                    title: 'Crear',
                    tabBarIcon: ({ focused }) => (
                        <View style={[styles.appIcon, focused && styles.appIconActive]}>
                            <Feather name="plus" size={28} color={focused ? '#D4FF00' : '#FFF'} />
                        </View>
                    )
                }}
            />

            <Tabs.Screen
                name="index"
                options={{
                    title: 'Inicio',
                    tabBarIcon: ({ focused }) => (
                        <View style={[styles.appIcon, focused && styles.appIconActive]}>
                            <Feather name="home" size={28} color={focused ? '#D4FF00' : '#FFF'} />
                        </View>
                    )
                }}
            />

            <Tabs.Screen
                name="history"
                options={{
                    title: 'Historial',
                    tabBarIcon: ({ focused }) => (
                        <View style={[styles.appIcon, focused && styles.appIconActive]}>
                            <Feather name="clock" size={28} color={focused ? '#D4FF00' : '#FFF'} />
                        </View>
                    )
                }}
            />
        </Tabs>
    );
}

const styles = StyleSheet.create({
    appIcon: {
        width: 62, // "Iconos de app mes grans"
        height: 62,
        borderRadius: 20, // Slightly larger radius for larger icon
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.08)', // Consistent glass look
    },
    appIconActive: {
        backgroundColor: 'rgba(255,255,255,0.15)', // Subtle highlight, NOT green
        transform: [{ scale: 1.02 }], // Tiny scale
    }
});
