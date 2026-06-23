import { Linking, Platform, Alert } from 'react-native';

/** App Store ID - Get it from App Store Connect when your app is published */
const APP_STORE_ID = process.env.EXPO_PUBLIC_APP_STORE_ID || '';

/**
 * Opens the App Store review page for the app.
 * On iOS: opens the write-review URL.
 * On Android: opens the Play Store (if you add the package ID).
 * Falls back to app page if APP_STORE_ID is not set.
 */
export function openAppStoreReview(): void {
    if (Platform.OS === 'ios') {
        const url = APP_STORE_ID
            ? `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`
            : null;
        if (url) {
            Linking.openURL(url).catch(() => {
                Alert.alert('Error', 'No se pudo abrir la App Store.');
            });
        } else {
            Alert.alert(
                'Configuración pendiente',
                'Añade EXPO_PUBLIC_APP_STORE_ID en tu .env con el ID numérico de tu app en App Store Connect (ej: 1234567890).'
            );
        }
    } else if (Platform.OS === 'android') {
        // Play Store: https://play.google.com/store/apps/details?id=com.manu.reply
        Linking.openURL('https://play.google.com/store/apps/details?id=com.manu.reply').catch(() => { });
    }
}
