import { Platform } from 'react-native';
import Constants from 'expo-constants';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';

let configured = false;
let logHandlerSet = false;

export function canUseRevenueCat() {
    return Platform.OS === 'ios';
}

export function ensureRevenueCatConfigured() {
    if (!canUseRevenueCat()) return false;
    if (configured) return true;

    const isExpoGo = Constants.appOwnership === 'expo';
    const testStoreKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_KEY;
    if (isExpoGo && !testStoreKey) {
        if (__DEV__) console.log('RevenueCat: Expo Go detected. Skipping App Store key; use EXPO_PUBLIC_REVENUECAT_TEST_STORE_KEY for Test Store.');
        return false;
    }

    const envKey = isExpoGo ? testStoreKey : process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
    const fallbackKey = 'appl_JFUqdyMIfRqvQfPUWmXUBehpzjX';
    const rcKey = envKey || (isExpoGo ? '' : fallbackKey);
    if (!rcKey) return false;

    try {
        Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR);
        if (!logHandlerSet) {
            (Purchases as any).setLogHandler?.((level: any, message: any) => {
                const text = String(message ?? '');
                const looksLikeOfferings =
                    text.toLowerCase().includes('offerings') ||
                    text.toLowerCase().includes('offeringsmanager') ||
                    text.toLowerCase().includes('problem with your configuration') ||
                    text.toLowerCase().includes('app store connect') ||
                    text.toLowerCase().includes('storekit configuration');

                if (looksLikeOfferings) {
                    console.warn(`[RevenueCat] ${text}`);
                    return;
                }
                if (__DEV__ && level !== LOG_LEVEL.ERROR) console.log(`[RevenueCat] ${text}`);
            });
            logHandlerSet = true;
        }
        Purchases.configure({ apiKey: rcKey });
        configured = true;
        console.log(`RevenueCat: Initialized with API Key (${envKey ? 'env' : 'fallback'})`);
        return true;
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.toLowerCase().includes('already') && msg.toLowerCase().includes('config')) {
            configured = true;
            return true;
        }
        if (__DEV__) console.log('RevenueCat: Error configuring Purchases:', e);
        return false;
    }
}
