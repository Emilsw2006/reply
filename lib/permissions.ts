import { Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

/**
 * Checks and requests Photo Library (Camera Roll) permissions.
 * If strictly denied, prompts the user via an Alert to open device Settings.
 * Returns true if granted, false otherwise.
 */
export async function requestMediaLibraryPermissions(): Promise<boolean> {
    const { status, canAskAgain } = await ImagePicker.getMediaLibraryPermissionsAsync();

    // Already granted
    if (status === 'granted') return true;

    // Not yet asked, or we can ask again
    if (canAskAgain || status === 'undetermined') {
        const result = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (result.granted) return true;
    }

    // Strictly denied, and cannot ask again (or they just denied the system prompt).
    // Let's explain why we need it and direct to Settings.
    Alert.alert(
        "Acceso a la Galería requerido",
        "INFLU AI necesita acceder a tus fotos para que puedas crear y animar a tus influencers con Inteligencia Artificial. Por favor, habilita el acceso a las Fotos en los Ajustes de tu dispositivo.",
        [
            { text: "Cancelar", style: "cancel" },
            {
                text: "Abrir Ajustes",
                onPress: () => {
                    if (Platform.OS === 'ios') {
                        Linking.openSettings();
                    } else {
                        Linking.openSettings(); // Expo Linking.openSettings() handles Android app settings too
                    }
                }
            }
        ]
    );

    return false;
}

/**
 * Checks and requests Camera permissions.
 * If strictly denied, prompts the user via an Alert to open device Settings.
 * Returns true if granted, false otherwise.
 */
export async function requestCameraPermissions(): Promise<boolean> {
    const { status, canAskAgain } = await ImagePicker.getCameraPermissionsAsync();

    if (status === 'granted') return true;

    if (canAskAgain || status === 'undetermined') {
        const result = await ImagePicker.requestCameraPermissionsAsync();
        if (result.granted) return true;
    }

    Alert.alert(
        "Acceso a la Cámara requerido",
        "INFLU AI necesita acceso a tu cámara para que puedas tomar fotos de referencia en vivo y convertirlas en contenido con IA. Por favor, habilita el acceso en los Ajustes de tu dispositivo.",
        [
            { text: "Cancelar", style: "cancel" },
            {
                text: "Abrir Ajustes",
                onPress: () => Linking.openSettings()
            }
        ]
    );

    return false;
}
