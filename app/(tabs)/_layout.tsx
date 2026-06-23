import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

export default function TabLayout() {
    return (
        <Tabs
            initialRouteName="influ"
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    position: 'absolute',
                    bottom: 30, // Floating
                    left: 0,
                    right: 0,
                    marginHorizontal: 12,
                    height: 95,
                    elevation: 0,
                    backgroundColor: 'transparent',
                    borderTopWidth: 0,
                    borderRadius: 35,
                    paddingHorizontal: 14,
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
                            <Feather name="plus" size={26} color={focused ? '#D4FF00' : '#FFF'} />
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
                            <Feather name="home" size={26} color={focused ? '#D4FF00' : '#FFF'} />
                        </View>
                    )
                }}
            />

            <Tabs.Screen
                name="ai-agent"
                options={{
                    title: 'Agente IA',
                    tabBarIcon: ({ focused }) => (
                        <View style={[styles.appIcon, focused && styles.appIconActive]}>
                            <MaterialCommunityIcons
                                name="robot-outline"
                                size={28}
                                color={focused ? '#D4FF00' : '#FFF'}
                            />
                        </View>
                    ),
                }}
            />

            <Tabs.Screen
                name="history"
                options={{
                    title: 'Historial',
                    tabBarIcon: ({ focused }) => (
                        <View style={[styles.appIcon, focused && styles.appIconActive]}>
                            <Feather name="clock" size={26} color={focused ? '#D4FF00' : '#FFF'} />
                        </View>
                    )
                }}
            />
        </Tabs>
    );
}

const styles = StyleSheet.create({
    appIcon: {
        width: 54,
        height: 54,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.08)', // Consistent glass look
    },
    appIconActive: {
        backgroundColor: 'rgba(255,255,255,0.15)', // Subtle highlight, NOT green
        transform: [{ scale: 1.02 }], // Tiny scale
    }
});
