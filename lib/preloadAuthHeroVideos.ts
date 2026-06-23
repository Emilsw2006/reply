import { Asset } from 'expo-asset';

/** Mismos assets que `components/AuthUI` LOGIN_HERO_VIDEOS — precarga antes de abrir /auth. */
const AUTH_HERO_MODULES = [
    require('../assets/videos/auth/login_1.mov'),
    require('../assets/videos/auth/login_2.mov'),
    require('../assets/videos/auth/login_3.mov'),
];

export async function preloadAuthHeroVideos(): Promise<void> {
    await Promise.all(
        AUTH_HERO_MODULES.map(async (mod) => {
            const asset = Asset.fromModule(mod);
            if (!asset.downloaded) {
                await asset.downloadAsync();
            }
        }),
    );
}
