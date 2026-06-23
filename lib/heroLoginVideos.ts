import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { AVPlaybackStatus, Video } from 'expo-av';
import { clearPaywallHeroResume } from './paywallHeroResume';

/** Tres clips de la pantalla de inicio de sesión (`assets/videos/auth/`). */
export const LOGIN_HERO_VIDEOS = [
    require('../assets/videos/auth/login_1.mov'),
    require('../assets/videos/auth/login_2.mov'),
    require('../assets/videos/auth/login_3.mov'),
];

/** Tres clips de paywall / cierre tutorial — orden: último, central, primero (antes 1→2→3). */
export const PAYWALL_HERO_VIDEOS = [
    require('../assets/videos/paywall/paywall_3.mov'),
    require('../assets/videos/paywall/paywall_2.mov'),
    require('../assets/videos/paywall/paywall_1.mov'),
];

/** Vídeo único en bucle — pantalla «Prueba gratuita» (overlay trial paso 1). */
export const TRIAL_GRATIS_HERO_VIDEO = require('../assets/videos/gratis/trial_gratis.mov');

/** Mismo padding horizontal que la paywall para alinear dots + hueco del botón. */
export const PAYWALL_HERO_NAV_PAD = 24;

/** Margen extra hacia el borde izquierdo del hero (sobre el padding) para acercar los dots al borde. */
export const HERO_PAYWALL_DOTS_LEFT_NUDGE = -16;

/** Opacidad del enlace «Restaurar compras» en la paywall. */
export const HERO_PAYWALL_RESTORE_TEXT_OPACITY = 0.45;

/** Fundido a negro completo (opacidad 0) sobre el clip que sigue reproduciéndose debajo. */
export const HERO_FADE_OUT_MS = 300;
/** Pausa negra mínima entre clips (oculta el corte del cambio de source). */
export const HERO_BLACK_HOLD_MS = 90;
export const HERO_FADE_IN_MS = 420;
/**
 * Antes del final natural del clip se dispara el cambio (ms), para que el fundido
 * ocurra mientras el vídeo aún se mueve; así no se ve un frame congelado al acabar.
 */
export const HERO_AUTO_ADVANCE_LEAD_MS = 1300;

/** Misma geometría de hero vídeo en `pricing` y cierre de `tutorial` (vídeo desde el borde superior, sin franja negra). */
export function getPaywallHeroLayout(screenHeight: number, _insetsTop: number) {
    const videoBlockHeight = Math.max(300, Math.floor(screenHeight * 0.52));
    return { videoBlockHeight, topBlack: 0 };
}

export type HeroCarouselOptions = {
    initialIndex?: number;
    /** Primer onLoad: saltar a esta posición (ms) para continuar desde el tutorial. */
    resumeSeekMs?: number;
    /** Si true, tras el primer onLoad se llama `clearPaywallHeroResume()`. */
    consumeResumeAfterFirstLoad?: boolean;
};

export function useHeroVideoCarousel(sources: number[], options?: HeroCarouselOptions) {
    const n = sources.length;
    const initialIdx = Math.min(n - 1, Math.max(0, options?.initialIndex ?? 0));
    const [heroVideoIndex, setHeroVideoIndex] = useState(initialIdx);
    const [heroVideoProgress, setHeroVideoProgress] = useState<number[]>(() => Array.from({ length: n }, () => 0));
    // Comença ocult (0). Després del primer onLoad puja a 1 amb un fade curt per evitar
    // mostrar un frame negre/buit mentre el `<Video>` encara s'està inicialitzant.
    const heroVideoFade = useRef(new Animated.Value(0)).current;
    const firstLoadRef = useRef(true);
    const heroVideoIndexRef = useRef(initialIdx);
    const lastHeroAutoSwitchAt = useRef(0);
    const heroVideoRef = useRef<Video | null>(null);
    const resumeSeekPendingRef = useRef<number | null>(
        typeof options?.resumeSeekMs === 'number' && options.resumeSeekMs > 0 ? options.resumeSeekMs : null
    );
    const consumeResumeAfterFirstLoadRef = useRef(!!options?.consumeResumeAfterFirstLoad);
    /** Tras fundido a negro + cambio de índice, el siguiente onLoad hace hold negro + fade in. */
    const pendingHeroFadeInRef = useRef(false);
    /** Evita auto-avance duplicado hasta que cambie el índice. */
    const autoAdvanceScheduledRef = useRef(false);
    /** Evita didJustFinish / status mientras hay un crossfade activo. */
    const isHeroTransitioningRef = useRef(false);

    useEffect(() => {
        heroVideoIndexRef.current = heroVideoIndex;
    }, [heroVideoIndex]);

    useEffect(() => {
        autoAdvanceScheduledRef.current = false;
    }, [heroVideoIndex]);

    const jumpToHeroVideo = useCallback(
        (targetIndex: number, smooth = true) => {
            if (targetIndex === heroVideoIndexRef.current) return;
            setHeroVideoProgress(Array(n).fill(0));

            if (!smooth) {
                isHeroTransitioningRef.current = false;
                pendingHeroFadeInRef.current = false;
                heroVideoFade.stopAnimation();
                setHeroVideoIndex(targetIndex);
                heroVideoFade.setValue(1);
                return;
            }

            isHeroTransitioningRef.current = true;
            heroVideoFade.stopAnimation();

            Animated.timing(heroVideoFade, {
                toValue: 0,
                duration: HERO_FADE_OUT_MS,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (!finished) {
                    isHeroTransitioningRef.current = false;
                    return;
                }
                heroVideoFade.setValue(0);
                pendingHeroFadeInRef.current = true;
                setHeroVideoIndex(targetIndex);
            });
        },
        [heroVideoFade, n],
    );

    const handleHeroVideoStatus = useCallback(
        (status: AVPlaybackStatus) => {
            if (!status.isLoaded) return;
            if (isHeroTransitioningRef.current) return;

            const currentIndex = heroVideoIndexRef.current;
            const duration = status.durationMillis || 0;
            const position = status.positionMillis || 0;
            const progress = duration > 0 ? Math.min(1, position / duration) : 0;

            setHeroVideoProgress((prev) => prev.map((_, idx) => (idx === currentIndex ? progress : 0)));

            const now = Date.now();
            if (now - lastHeroAutoSwitchAt.current < 420) return;

            const remaining = duration > 0 ? duration - position : 0;

            if (
                duration > 0 &&
                remaining > 0 &&
                remaining <= HERO_AUTO_ADVANCE_LEAD_MS &&
                !autoAdvanceScheduledRef.current
            ) {
                autoAdvanceScheduledRef.current = true;
                lastHeroAutoSwitchAt.current = now;
                const nextIndex = (currentIndex + 1) % n;
                jumpToHeroVideo(nextIndex, true);
                return;
            }

            if (status.didJustFinish && !autoAdvanceScheduledRef.current) {
                lastHeroAutoSwitchAt.current = now;
                const nextIndex = (currentIndex + 1) % n;
                jumpToHeroVideo(nextIndex, true);
            }
        },
        [jumpToHeroVideo, n],
    );

    const handleHeroVideoLoad = useCallback(() => {
        requestAnimationFrame(() => {
            void (async () => {
                const seekMs = resumeSeekPendingRef.current;
                resumeSeekPendingRef.current = null;

                if (seekMs != null && seekMs > 0) {
                    await heroVideoRef.current?.setPositionAsync(seekMs).catch(() => {});
                } else {
                    await heroVideoRef.current?.setPositionAsync(0).catch(() => {});
                }

                if (consumeResumeAfterFirstLoadRef.current) {
                    consumeResumeAfterFirstLoadRef.current = false;
                    clearPaywallHeroResume();
                }

                await heroVideoRef.current?.playAsync().catch(() => {});

                if (pendingHeroFadeInRef.current) {
                    pendingHeroFadeInRef.current = false;
                    await new Promise<void>((r) => setTimeout(r, HERO_BLACK_HOLD_MS));
                    Animated.timing(heroVideoFade, {
                        toValue: 1,
                        duration: HERO_FADE_IN_MS,
                        easing: Easing.inOut(Easing.cubic),
                        useNativeDriver: true,
                    }).start(() => {
                        isHeroTransitioningRef.current = false;
                    });
                } else if (firstLoadRef.current) {
                    // Primer onLoad del carousel: fade-in suau per evitar pop-in negre.
                    firstLoadRef.current = false;
                    Animated.timing(heroVideoFade, {
                        toValue: 1,
                        duration: HERO_FADE_IN_MS,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }).start();
                } else {
                    heroVideoFade.setValue(1);
                }
            })();
        });
    }, [heroVideoFade]);

    return {
        heroVideoIndex,
        heroVideoProgress,
        heroVideoFade,
        heroVideoRef,
        jumpToHeroVideo,
        handleHeroVideoStatus,
        handleHeroVideoLoad,
    };
}

export function useHeroLoginVideos() {
    return useHeroVideoCarousel(LOGIN_HERO_VIDEOS);
}
