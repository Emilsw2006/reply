import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    ActivityIndicator,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Linking,
    Alert,
    Dimensions,
    Animated,
    Easing,
    Platform,
    useWindowDimensions,
    Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Purchases, { PurchasesPackage, PurchasesStoreProduct } from 'react-native-purchases';
import { PRODUCT_IDS, SUBSCRIPTION_OFFER_IDS } from '../lib/subscriptionConfig';
import { PurchaseResult, useSubscriptions } from '../lib/useSubscriptions';
import { useStore } from '../lib/store';
import { SUBSCRIPTION_USD } from '../lib/monetization';
import {
    getMonthlyPlanPriceLabels,
    getAnnualPlanPriceLabel,
} from '../lib/subscriptionOffers';
import {
    formatAppBalanceFromUsdCents,
    formatAppPaywallSubscriptionAmount,
    useAppCurrencyDisplay,
} from '../lib/appCurrencyDisplay';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Check, Crown, X as CloseIcon } from 'lucide-react-native';
import { Video, ResizeMode } from 'expo-av';
import {
    PAYWALL_HERO_VIDEOS,
    TRIAL_GRATIS_HERO_VIDEO,
    useHeroVideoCarousel,
    HERO_PAYWALL_DOTS_LEFT_NUDGE,
    HERO_PAYWALL_RESTORE_TEXT_OPACITY,
    getPaywallHeroLayout,
} from '../lib/heroLoginVideos';
import { getPaywallHeroResume } from '../lib/paywallHeroResume';
import { ensureRevenueCatConfigured } from '../lib/revenueCat';

// Enlaces que Apple espera como "functional links" en la paywall (3.1.2c).
// Deben coincidir con lo declarado en App Store Connect.
const PRIVACY_URL = 'https://www.replyapp.es/privacy';
const EULA_URL = 'https://www.replyapp.es/terms';

/** Lima Reply — acento principal (paywall, CTAs, badges) */
const BRAND = '#D4FF00';

const SCREEN_W = Dimensions.get('window').width;
const SCREEN_H = Dimensions.get('window').height;
const PAYWALL_PAD = 24;

/** Duración mostrada en la pantalla “Cómo funciona tu prueba” (alinear con App Store Connect si aplica). */
const FREE_TRIAL_DAYS = 3;

/** Al pulsar X: el paywall principal se desvanece antes del overlay trial. */
const PAYWALL_EXIT_FADE_MS = 520;
/** Intro trial: solo «No te preocupes» → negro → revelar prueba gratis. */
const TRIAL_INTRO_BLACK_IN_MS = 380;
const TRIAL_PHRASE1_IN_MS = 520;
const TRIAL_PHRASE1_HOLD_MS = 1350;
const TRIAL_PHRASE1_OUT_MS = 360;
const TRIAL_PURE_BLACK_MS = 720;
const TRIAL_REVEAL_BLACK_OUT_MS = 680;
const TRIAL_REVEAL_CONTENT_IN_MS = 780;
/** El vídeo de prueba gratis empieza a reproducirse 300 ms antes de que comience el fade-in del contenido. */
const TRIAL_VIDEO_PRESTART_MS = 300;
/** Ms de intro (hasta justo antes del parallel de reveal) — debe coincidir con `runTrialIntroSequence`. */
const TRIAL_MS_BEFORE_REVEAL_PARALLEL =
    TRIAL_INTRO_BLACK_IN_MS +
    TRIAL_PHRASE1_IN_MS +
    TRIAL_PHRASE1_HOLD_MS +
    TRIAL_PHRASE1_OUT_MS +
    TRIAL_PURE_BLACK_MS;
const TRIAL_REMINDER_DAY = 2;
const TRIAL_CHARGE_DAY = 3;
/** Hero vídeo prueba gratis: alto respecto al ancho (pantalla completa de ancho → más alto = llega más abajo). */
const TRIAL_GRATIS_HERO_HEIGHT_RATIO = 1.32;
/** No ocupar más de ~58 % de la altura útil en pantallas muy altas. */
const TRIAL_GRATIS_HERO_MAX_SCREEN_H_FRACTION = 0.58;
/** Cierre trial: icono y trazo ~85 % del tamaño base (22 / 2.5). */
const TRIAL_CLOSE_ICON_SIZE = Math.round(22 * 0.85);
const TRIAL_CLOSE_ICON_STROKE = 2.2;
/** Entre tarjeta «Prueba gratuita» y botón; copy editable (2–3 líneas). */
const TRIAL_STEP1_PLAN_COPY =
    'Tendrás acceso completo a Reply durante la prueba. Te avisaremos antes de que termine el periodo gratuito.';

/** Etiqueta UI fija −33% en mensual (comercial). */
/** Beneficios (lista con ✓): paywall principal y pantalla prueba gratis. */
type PaywallFeature = { text: string; smallSuffix?: string };
const PAYWALL_FEATURES: PaywallFeature[] = [
    { text: 'Acceso a generación a coste', smallSuffix: '(recargando saldo)' },
    { text: 'Seedance 2.0 Marketing Studio' },
    { text: 'Kling 2.6 Motion Control' },
    { text: 'Kling 3.0 Generación de Vídeo' },
    { text: 'Chat inteligente' },
];

function classifyPackage(pkg: PurchasesPackage): 'monthly' | 'annual' | 'unknown' {
    const productId = (pkg.product as any)?.identifier ?? '';
    if (productId === PRODUCT_IDS.ANNUAL || productId === PRODUCT_IDS.ANNUAL_NO_TRIAL) return 'annual';
    if (productId === PRODUCT_IDS.MONTHLY) return 'monthly';
    const id = (pkg.identifier + productId).toLowerCase();
    if (id.includes('annual') || id.includes('anual') || id.includes('rc_annual')) return 'annual';
    if (id.includes('monthly') || id.includes('mensual') || id.includes('rc_monthly')) return 'monthly';
    return 'unknown';
}

function makePreviewPackages(): PurchasesPackage[] {
    return [
        {
            identifier: '$rc_monthly_preview',
            packageType: 'monthly',
            product: {
                identifier: PRODUCT_IDS.MONTHLY,
                description: 'Reply Premium mensual',
                title: 'Mensual',
                price: SUBSCRIPTION_USD.monthlyRegular,
                priceString: `$${SUBSCRIPTION_USD.monthlyRegular.toFixed(2)}`,
                currencyCode: 'USD',
            },
            offeringIdentifier: 'preview',
        } as unknown as PurchasesPackage,
        {
            identifier: '$rc_annual_preview',
            packageType: 'annual',
            product: {
                identifier: PRODUCT_IDS.ANNUAL_NO_TRIAL,
                description: 'Reply Premium anual',
                title: 'Anual',
                price: SUBSCRIPTION_USD.annual,
                priceString: `$${SUBSCRIPTION_USD.annual.toFixed(2)}`,
                currencyCode: 'USD',
            },
            offeringIdentifier: 'preview',
        } as unknown as PurchasesPackage,
        {
            identifier: '$rc_annual_trial_preview',
            packageType: 'annual',
            product: {
                identifier: PRODUCT_IDS.ANNUAL,
                description: 'Reply Premium anual con prueba',
                title: 'Anual',
                price: SUBSCRIPTION_USD.annual,
                priceString: `$${SUBSCRIPTION_USD.annual.toFixed(2)}`,
                currencyCode: 'USD',
            },
            offeringIdentifier: 'preview',
        } as unknown as PurchasesPackage,
    ];
}

function isPreviewPackage(pkg: PurchasesPackage | null) {
    return !pkg || pkg.offeringIdentifier === 'preview' || pkg.identifier.includes('_preview');
}

export default function PricingScreen({
    isOnboarding = false,
    onComplete,
    onAuthRequest
}: {
    isOnboarding?: boolean;
    onComplete?: () => void;
    onAuthRequest?: () => void
}) {
    const router = useRouter();
    const searchParams = useLocalSearchParams<{ openTrial?: string | string[]; fromTutorial?: string | string[] }>();
    const insets = useSafeAreaInsets();
    const { isPremium, purchasePackage, purchaseStoreProduct, restorePurchases } = useSubscriptions();
    const user = useStore((s) => s.user);
    const hasAcceptedLegal = useStore((s) => s.hasAcceptedLegal);
    const currencyDisplay = useAppCurrencyDisplay();
    const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
    const [packages, setPackages] = useState<PurchasesPackage[]>([]);
    const [useProductFallback, setUseProductFallback] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [purchasing, setPurchasing] = useState<string | null>(null);
    const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
    const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    /** 1 = mateixa UI que paywall + «Empieza…»; 2 = només «Cómo funciona» + «Iniciar». */
    const [trialStep, setTrialStep] = useState<1 | 2>(1);

    /** Transición negro → frases finas → pantalla prueba gratis (solo trial paso 1). */
    const trialIntroBlack = useRef(new Animated.Value(0)).current;
    const trialIntroPhrase1 = useRef(new Animated.Value(0)).current;
    const trialIntroReveal = useRef(new Animated.Value(0)).current;
    const trialIntroRanRef = useRef(false);
    const trialIntroCancelledRef = useRef(false);
    const trialGratisVideoRef = useRef<Video | null>(null);
    const trialIntroPrestartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** True tras el instante programado de `playAsync`; si el vídeo carga después, `onLoad` reintenta. */
    const trialVideoPlayRequestedRef = useRef(false);

    const { width: windowWidth } = useWindowDimensions();

    /** 1 = paywall visible; al cerrar con X baja a 0 antes de montar el overlay trial. */
    const paywallDismissFade = useRef(new Animated.Value(1)).current;
    const [paywallClosingAnim, setPaywallClosingAnim] = useState(false);

    const pricingHeroResumeRef = useRef(getPaywallHeroResume());
    const paywallCarouselOpts = useMemo(() => {
        const r = pricingHeroResumeRef.current;
        if (!r) return undefined;
        return {
            initialIndex: r.index,
            resumeSeekMs: r.positionMillis,
            consumeResumeAfterFirstLoad: true,
        };
    }, []);

    const {
        heroVideoIndex,
        heroVideoProgress,
        heroVideoFade,
        heroVideoRef,
        jumpToHeroVideo,
        handleHeroVideoStatus,
        handleHeroVideoLoad,
    } = useHeroVideoCarousel(PAYWALL_HERO_VIDEOS, paywallCarouselOpts);

    const openTrialParam = Array.isArray(searchParams.openTrial)
        ? searchParams.openTrial[0]
        : searchParams.openTrial;

    const fromTutorialParam = Array.isArray(searchParams.fromTutorial)
        ? searchParams.fromTutorial[0]
        : searchParams.fromTutorial;

    const screenEnterOpacity = useRef(new Animated.Value(fromTutorialParam === '1' ? 0 : 1)).current;

    useEffect(() => {
        if (fromTutorialParam !== '1') return;
        Animated.timing(screenEnterOpacity, {
            toValue: 1,
            duration: 520,
            easing: Easing.bezier(0.33, 0, 0.2, 1),
            useNativeDriver: true,
        }).start();
    }, [fromTutorialParam, screenEnterOpacity]);

    useEffect(() => {
        if (openTrialParam === '1') {
            setTrialStep(1);
            setShowExitConfirm(true);
        }
        if (openTrialParam === '2') {
            setTrialStep(2);
            setShowExitConfirm(true);
        }
    }, [openTrialParam]);

    // Suscripción "desde web"
    // Este valor se sincroniza desde Supabase (profiles.subscription_source).
    const subscriptionSource = (user?.subscription_source ?? '').toLowerCase();
    const isWebSubscribed = subscriptionSource === 'web';

    const handleManageFromWeb = async () => {
        // Página web donde el usuario pueda gestionar su suscripción (ajústala si tenéis un path específico).
        const url = 'https://www.replyapp.es/pricing';
        try {
            await Linking.openURL(url);
        } catch {
            Alert.alert('Gestionar desde la web', 'No se pudo abrir el enlace. Intenta manualmente desde el navegador.');
        }
    };

    const loadOfferings = async () => {
        setStatus('loading');
        let pkgs: PurchasesPackage[] = [];
        const revenueCatReady = ensureRevenueCatConfigured();

        try {
            // 1. Intentar obtener Offerings reales.
            if (revenueCatReady) {
                const offerings = await Purchases.getOfferings();
                const currentPkgs = offerings.current?.availablePackages ?? [];
                const defaultPkgs = offerings.all?.['default']?.availablePackages ?? [];
                let found = currentPkgs.length > 0 ? currentPkgs : defaultPkgs;

                if (found.length === 0 && offerings.all) {
                    const fallback = offerings.all['default'] ?? Object.values(offerings.all).find((o) => o.availablePackages?.length);
                    found = fallback?.availablePackages ?? [];
                }

                if (found.length > 0) {
                    // Ordenar y asegurar productos básicos
                    pkgs = [...found].sort((a, b) => {
                        const order = { annual: 0, monthly: 1, unknown: 2 };
                        return order[classifyPackage(a)] - order[classifyPackage(b)];
                    });
                }
            }
        } catch (e) {
            if (__DEV__) console.warn('[Pricing] Error cargando offerings reales:', e);
        }

        // 1b. Asegurar que l'anual sense trial (20010101) sigui sempre present, encara que no estigui
        //     a l'Offering de RevenueCat. Si no és al paquet trobat, el carreguem via getProducts.
        const hasNoTrialAnnual = pkgs.some((p) => (p.product as any)?.identifier === PRODUCT_IDS.ANNUAL_NO_TRIAL);
        if (!hasNoTrialAnnual && ensureRevenueCatConfigured()) {
            try {
                const extra = await Purchases.getProducts([PRODUCT_IDS.ANNUAL_NO_TRIAL]);
                const noTrialProduct = extra.find((p) => p.identifier === PRODUCT_IDS.ANNUAL_NO_TRIAL);
                if (noTrialProduct) {
                    const syntheticNoTrial = {
                        identifier: noTrialProduct.identifier,
                        packageType: 'annual',
                        product: noTrialProduct,
                        offeringIdentifier: 'default',
                    } as unknown as PurchasesPackage;
                    pkgs = [syntheticNoTrial, ...pkgs];
                }
            } catch (e) {
                if (__DEV__) console.warn('[Pricing] No se pudo cargar el anual sin trial:', e);
            }
        }

        // 2. Si tenemos paquetes reales, los mostramos
        if (pkgs.length > 0) {
            if (__DEV__) console.log('[Pricing] Paquetes reales encontrados:', pkgs.length);
            setPackages(pkgs);
            setStatus('ready');
            setUseProductFallback(false);
            return;
        }

        // 3. Fallback final: Intentar obtener productos directamente (getProducts)
        try {
            if (!revenueCatReady) {
                if (Constants.appOwnership === 'expo') {
                    if (__DEV__) console.warn('[Pricing] Expo Go: mostrando paywall en modo vista previa.');
                    setPackages(makePreviewPackages());
                    setUseProductFallback(false);
                    setStatus('ready');
                    return;
                }
                setPackages(makePreviewPackages());
                setUseProductFallback(true);
                setStatus('ready');
                setErrorMessage('RevenueCat no está listo. Comprueba la clave de RevenueCat y vuelve a abrir la pantalla de pago.');
                return;
            }
            const products = await Purchases.getProducts([PRODUCT_IDS.MONTHLY, PRODUCT_IDS.ANNUAL, PRODUCT_IDS.ANNUAL_NO_TRIAL]);
            if (products.length > 0) {
                const synthetic: PurchasesPackage[] = products.map((p) => ({
                    identifier: p.identifier,
                    packageType: 'custom',
                    product: p,
                    offeringIdentifier: 'default',
                } as unknown as PurchasesPackage));

                const sorted = [...synthetic].sort((a, b) => {
                    const order = { monthly: 0, annual: 1, unknown: 2 };
                    return order[classifyPackage(a)] - order[classifyPackage(b)];
                });

                setPackages(sorted);
                setUseProductFallback(true);
                setStatus('ready');
                return;
            }
        } catch (err) {
            if (__DEV__) console.warn('[Pricing] Error en fallback getProducts:', err);
        }

        // 5. Si todo falla, seguimos mostrando nuestra paywall.
        // El botón de compra volverá a intentar cargar productos reales antes de abrir Apple Pay/StoreKit.
        setPackages(makePreviewPackages());
        setUseProductFallback(true);
        setStatus('ready');
        setErrorMessage('No se han podido cargar las suscripciones. Verifica tu conexión o configuración de RevenueCat.');
    };

    useEffect(() => {
        loadOfferings();
    }, []);

    /** Contenido bajo el vídeo: aparece junto con un fade corto al estar listos los precios. */
    const paywallRestOpacity = useRef(new Animated.Value(0)).current;
    const paywallRestTranslateY = useRef(new Animated.Value(10)).current;

    useEffect(() => {
        if (status !== 'ready') {
            if (status === 'loading') {
                paywallRestOpacity.setValue(0);
                paywallRestTranslateY.setValue(10);
            }
            return;
        }
        paywallRestOpacity.setValue(0);
        paywallRestTranslateY.setValue(8);
        Animated.parallel([
            Animated.timing(paywallRestOpacity, {
                toValue: 1,
                duration: 340,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(paywallRestTranslateY, {
                toValue: 0,
                duration: 340,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [status]);

    const monthlyPkg = packages.find((p) => classifyPackage(p) === 'monthly') ?? null;
    // Dos anuals: el del paywall principal (sense trial, 20010101) i el del paywall de free trial (reply_anual).
    const annualPkgNoTrial = packages.find((p) => (p.product as any)?.identifier === PRODUCT_IDS.ANNUAL_NO_TRIAL) ?? null;
    const annualPkgWithTrial = packages.find((p) => (p.product as any)?.identifier === PRODUCT_IDS.ANNUAL) ?? null;
    // Anual visible al paywall principal: prioritza el sense-trial; cau al de trial si l'altre no carrega.
    const annualPkg = annualPkgNoTrial ?? annualPkgWithTrial ?? packages.find((p) => classifyPackage(p) === 'annual') ?? null;
    // Anual usat per la prova gratuïta (intro offer d'Apple aplicada sobre reply_anual).
    const trialAnnualPkg = annualPkgWithTrial ?? annualPkg;

    /** Paywall: mismos importes numéricos; EUR solo si España/Europa en onboarding, si no USD. */
    const monthlyPrices = useMemo(
        () => getMonthlyPlanPriceLabels(monthlyPkg, currencyDisplay),
        [monthlyPkg, currencyDisplay, packages]
    );

    const annualPriceLabel = useMemo(
        () => getAnnualPlanPriceLabel(annualPkg, currencyDisplay),
        [annualPkg, currencyDisplay, packages]
    );

    const monthlyPriceLabel = monthlyPrices.primary;

    // Free trial: SEMPRE es renova al pla ANUAL (reply_anual, 39,99€/any) si no es cancel·la.
    // Els textos i el preu mostrat reflecteixen el pla anual encara que el paquet no estigui
    // disponible momentàniament (mostrarà el fallback de SUBSCRIPTION_USD.annual via annualPriceLabel).
    const trialIsAnnual = true;
    const trialPriceLabel = annualPriceLabel;
    const trialPeriodWord = 'anual';
    const trialRenewalUnit = 'año';

    useEffect(() => {
        // Preferim anual per defecte (millor valor, badge destacat i el que usa el trial)
        if (annualPkg) setSelectedPlan('annual');
        else if (monthlyPkg) setSelectedPlan('monthly');
    }, [monthlyPkg?.identifier, annualPkg?.identifier]);

    const resetTrialIntroAnimations = useCallback(() => {
        trialIntroCancelledRef.current = true;
        if (trialIntroPrestartTimeoutRef.current) {
            clearTimeout(trialIntroPrestartTimeoutRef.current);
            trialIntroPrestartTimeoutRef.current = null;
        }
        trialVideoPlayRequestedRef.current = false;
        trialGratisVideoRef.current?.pauseAsync?.().catch(() => {});
        [trialIntroBlack, trialIntroPhrase1, trialIntroReveal].forEach((v) => {
            v.stopAnimation?.();
            v.setValue(0);
        });
        trialIntroRanRef.current = false;
    }, [trialIntroBlack, trialIntroPhrase1, trialIntroReveal]);

    useEffect(() => {
        if (!showExitConfirm) {
            paywallDismissFade.setValue(1);
            setPaywallClosingAnim(false);
        }
    }, [showExitConfirm]);

    const runTrialIntroSequence = useCallback(() => {
        trialIntroCancelledRef.current = false;
        trialIntroBlack.setValue(0);
        trialIntroPhrase1.setValue(0);
        trialIntroReveal.setValue(0);

        const ease = Easing.out(Easing.cubic);
        const timing = (v: Animated.Value, to: number, d: number) =>
            Animated.timing(v, { toValue: to, duration: d, easing: ease, useNativeDriver: true });

        if (trialIntroPrestartTimeoutRef.current) {
            clearTimeout(trialIntroPrestartTimeoutRef.current);
            trialIntroPrestartTimeoutRef.current = null;
        }
        const prestartDelay = Math.max(0, TRIAL_MS_BEFORE_REVEAL_PARALLEL - TRIAL_VIDEO_PRESTART_MS);
        trialIntroPrestartTimeoutRef.current = setTimeout(() => {
            trialIntroPrestartTimeoutRef.current = null;
            if (trialIntroCancelledRef.current) return;
            trialVideoPlayRequestedRef.current = true;
            trialGratisVideoRef.current
                ?.playAsync?.()
                .then(() => {
                    trialVideoPlayRequestedRef.current = false;
                })
                .catch(() => {});
        }, prestartDelay);

        Animated.sequence([
            timing(trialIntroBlack, 1, TRIAL_INTRO_BLACK_IN_MS),
            timing(trialIntroPhrase1, 1, TRIAL_PHRASE1_IN_MS),
            Animated.delay(TRIAL_PHRASE1_HOLD_MS),
            timing(trialIntroPhrase1, 0, TRIAL_PHRASE1_OUT_MS),
            Animated.delay(TRIAL_PURE_BLACK_MS),
            Animated.parallel([
                timing(trialIntroBlack, 0, TRIAL_REVEAL_BLACK_OUT_MS),
                timing(trialIntroReveal, 1, TRIAL_REVEAL_CONTENT_IN_MS),
            ]),
        ]).start(({ finished }) => {
            if (finished && !trialIntroCancelledRef.current) {
                trialIntroPhrase1.setValue(0);
                trialIntroBlack.setValue(0);
            }
        });
    }, [trialIntroBlack, trialIntroPhrase1, trialIntroReveal]);

    useEffect(() => {
        if (!showExitConfirm || trialStep !== 1) {
            if (!showExitConfirm) {
                resetTrialIntroAnimations();
            }
            return;
        }
        if (trialIntroRanRef.current) return;
        trialIntroRanRef.current = true;
        runTrialIntroSequence();
    }, [showExitConfirm, trialStep, runTrialIntroSequence, resetTrialIntroAnimations]);

    const navigateAwayFromPaywall = useCallback(() => {
        resetTrialIntroAnimations();
        setShowExitConfirm(false);
        setTrialStep(1);
        if (isOnboarding && onComplete) {
            onComplete();
            return;
        }
        router.replace('/(tabs)');
    }, [isOnboarding, onComplete, router, resetTrialIntroAnimations]);

    /**
     * Cas web → app: l'usuari es va subscriure a replyapp.es i ara obre l'app per primer cop.
     * Quan arriba a la paywall des del tutorial/onboarding, si ja consta com a premium
     * (per tier='premium' a Supabase), saltem directament a /(tabs) sense ensenyar res.
     * Així no se li ofereix tornar a pagar pel mateix.
     */
    const autoSkipFiredRef = useRef(false);
    useEffect(() => {
        if (autoSkipFiredRef.current) return;
        if (!isPremium) return;
        // Només saltem si arribem del tutorial o estem en mode onboarding
        // (no quan obre la paywall manualment des de settings després de ser premium).
        const arrivingFromOnboarding = fromTutorialParam === '1' || isOnboarding;
        if (!arrivingFromOnboarding) return;
        autoSkipFiredRef.current = true;
        // setTimeout perquè el re-direct no entri en conflicte amb cap render en curs.
        setTimeout(() => {
            navigateAwayFromPaywall();
        }, 0);
    }, [isPremium, fromTutorialParam, isOnboarding, navigateAwayFromPaywall]);

    const handleClosePress = () => {
        if (paywallClosingAnim || showExitConfirm) return;
        setSelectedPlan('monthly');
        setTrialStep(1);
        setPaywallClosingAnim(true);
        Animated.timing(paywallDismissFade, {
            toValue: 0,
            duration: PAYWALL_EXIT_FADE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (!finished) {
                setPaywallClosingAnim(false);
                return;
            }
            setPaywallClosingAnim(false);
            setShowExitConfirm(true);
        });
    };

    const goEmpiezaPruebaGratuita = () => {
        resetTrialIntroAnimations();
        if (!user?.id) {
            setShowExitConfirm(false);
            router.push({ pathname: '/auth', params: { returnTo: '/pricing?openTrial=2' } });
            return;
        }
        setTrialStep(2);
    };

    const fetchStoreProductForPlan = async (plan: 'monthly' | 'annual') => {
        if (!ensureRevenueCatConfigured()) return null;
        // El paywall principal compra l'anual sense trial (20010101). Si no està disponible, cau a reply_anual.
        const expectedId = plan === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.ANNUAL_NO_TRIAL;
        const fallbackId = plan === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.ANNUAL;
        const products = await Purchases.getProducts([PRODUCT_IDS.MONTHLY, PRODUCT_IDS.ANNUAL, PRODUCT_IDS.ANNUAL_NO_TRIAL]);
        return (
            products.find((p) => p.identifier === expectedId) ??
            products.find((p) => p.identifier === fallbackId) ??
            products.find((p) => {
                const id = p.identifier.toLowerCase();
                return plan === 'monthly'
                    ? id.includes('mensual') || id.includes('monthly')
                    : id.includes('anual') || id.includes('annual');
            }) ??
            null
        );
    };

    const handlePurchasePkg = async (pkg: PurchasesPackage | null, discountIdOverride?: string, allowTrial: boolean = false) => {
        if (purchasing) return;
        if (!pkg) {
            Alert.alert(
                'Planes no disponibles',
                'No se pudo cargar el plan. Comprueba la conexión o inténtalo de nuevo en unos segundos.',
            );
            return;
        }
        if (!user?.id) {
            router.push({ pathname: '/auth', params: { returnTo: '/pricing' } });
            return;
        }
        setPurchasing(pkg.identifier);
        try {
            if (Constants.appOwnership === 'expo') {
                Alert.alert(
                    'Vista previa de pago',
                    'Estás en Expo Go: aquí puedes revisar la pantalla, pero Apple no permite abrir la compra real. Para probar el pago usa un development build, TestFlight o producción.'
                );
                return;
            }
            if (!ensureRevenueCatConfigured()) {
                Alert.alert(
                    'Pago no disponible',
                    'RevenueCat no está listo. Comprueba la configuración y vuelve a abrir la pantalla de pago.'
                );
                return;
            }
            await Purchases.logIn(user.id);
            let result: PurchaseResult = 'failed';
            if (isPreviewPackage(pkg)) {
                const realProduct = await fetchStoreProductForPlan(selectedPlan);
                if (!realProduct) {
                    const onSimulator = Platform.OS === 'ios' && Constants.isDevice === false;
                    Alert.alert(
                        'Pago no disponible',
                        onSimulator
                            ? 'En el simulador, Apple solo devuelve productos si ejecutas la app desde Xcode con StoreKit Configuration = Reply.storekit (Product → Scheme → Edit Scheme → Run → Options). Si ya lo tienes, haz Clean Build y vuelve a lanzar desde Xcode (no solo Metro).'
                            : 'La paywall se muestra en modo vista previa, pero Apple no devuelve Reply_Mensual ni reply_anual. Revisa que estén activos en App Store Connect y RevenueCat, y prueba en dispositivo real o TestFlight con cuenta Sandbox.',
                    );
                    return;
                }
                const syntheticPkg = {
                    identifier: realProduct.identifier,
                    packageType: selectedPlan === 'annual' ? 'annual' : 'monthly',
                    product: realProduct,
                    offeringIdentifier: 'default',
                } as unknown as PurchasesPackage;
                if (discountIdOverride) {
                    result = await purchasePackage(syntheticPkg, { monthlyMode: 'free_trial', discountId: discountIdOverride });
                } else {
                    result = await purchaseStoreProduct(realProduct);
                }
            } else if (useProductFallback) {
                if (discountIdOverride) {
                    result = await purchasePackage(pkg, { monthlyMode: 'free_trial', discountId: discountIdOverride });
                } else {
                    result = await purchaseStoreProduct(pkg.product as PurchasesStoreProduct);
                }
            } else {
                if (discountIdOverride) {
                    result = await purchasePackage(pkg, { monthlyMode: 'free_trial', discountId: discountIdOverride });
                } else if (allowTrial) {
                    // Permet que Apple apliqui l'intro offer (3 dies gratis) — usat des de la prova gratis.
                    result = await purchasePackage(pkg);
                } else {
                    // purchaseStoreProduct evita l'intro offer d'Apple — pagament directe sense trial.
                    result = await purchaseStoreProduct(pkg.product as PurchasesStoreProduct);
                }
            }
            if (result === 'success') navigateAwayFromPaywall();
            else if (result === 'failed') {
                Alert.alert(
                    'No se pudo completar la compra',
                    'No se pudo aplicar la oferta o la prueba gratuita. En Sandbox, usa un usuario de prueba nuevo; en simulador, ejecuta desde Xcode con Reply.storekit y vuelve a intentar.',
                );
            }
        } finally {
            setPurchasing(null);
        }
    };

    /** Inicia la prueba gratuita de 3 dies.
     *  L'oferta d'introducció (Gratis els primers 3 dies) està configurada a App Store Connect
     *  i Apple l'aplica automàticament als nous subscriptors. No cal discountId. */
    const handleFreeTrialFromExitModal = async () => {
        if (!user?.id) {
            router.push({ pathname: '/auth', params: { returnTo: '/pricing?openTrial=2' } });
            return;
        }
        const trialPkg = trialAnnualPkg ?? monthlyPkg;
        if (!trialPkg) {
            Alert.alert(
                'Planes no disponibles',
                'No se ha podido cargar el plan. Reintenta o vuelve a abrir esta pantalla.',
            );
            return;
        }
        await handlePurchasePkg(trialPkg, undefined, true);
    };

    const handleRestore = async () => {
        if (purchasing) return;
        if (!user?.id) {
            router.push({ pathname: '/auth', params: { returnTo: '/pricing' } });
            return;
        }
        setRestoreMessage(null);
        setPurchasing('restore');
        try {
            if (Constants.appOwnership !== 'expo') {
                if (!ensureRevenueCatConfigured()) {
                    setRestoreMessage('RevenueCat no está listo. Cierra y vuelve a abrir esta pantalla.');
                    return;
                }
                await Purchases.logIn(user.id);
            }
            const ok = await restorePurchases();
            if (ok) navigateAwayFromPaywall();
            else setRestoreMessage('No se encontraron compras anteriores.');
        } catch (e) {
            console.warn('[Pricing] Error restaurando compras:', e);
            setRestoreMessage('No se pudo restaurar. Inténtalo de nuevo.');
        } finally {
            setPurchasing(null);
        }
    };

    const handleManageSubscription = async () => {
        // Si ya es premium (RevenueCat), abrir gestión de Apple directamente.
        try {
            if (!ensureRevenueCatConfigured()) {
                Alert.alert('Gestionar suscripción', 'RevenueCat no está listo. Reabre la pantalla e inténtalo de nuevo.');
                return;
            }
            await Purchases.showManageSubscriptions();
        } catch {
            try {
                await Linking.openURL('https://apps.apple.com/account/subscriptions');
            } catch {
                Alert.alert(
                    'Gestionar suscripción',
                    'En el simulador no se puede abrir. En un iPhone real: Ajustes → [tu nombre] → Suscripciones.'
                );
            }
        }
    };

    // --- ERROR / UNAVAILABLE ---
    if (status === 'unavailable' || status === 'error') {
        const retry = async () => {
            setStatus('loading');
            try {
                if (!ensureRevenueCatConfigured()) {
                    setStatus('unavailable');
                    setErrorMessage('RevenueCat no está listo. Cierra y vuelve a abrir la pantalla de pago.');
                    return;
                }
                const offerings = await Purchases.getOfferings();
                let pkgs = offerings.current?.availablePackages ?? offerings.all?.['default']?.availablePackages ?? [];
                if (pkgs.length === 0 && offerings.all) {
                    const fallback = (offerings.all['default'] ?? Object.values(offerings.all)[0])?.availablePackages ?? [];
                    pkgs = fallback.length ? fallback : (Object.values(offerings.all).find((o) => o.availablePackages?.length)?.availablePackages ?? []);
                }
                if (pkgs.length > 0) {
                    setUseProductFallback(false);
                    const sorted = [...pkgs].sort((a, b) => {
                        const order = { monthly: 0, annual: 1, unknown: 2 };
                        return order[classifyPackage(a)] - order[classifyPackage(b)];
                    });
                    setPackages(sorted);
                    setStatus('ready');
                } else {
                    const products = await Purchases.getProducts([PRODUCT_IDS.MONTHLY, PRODUCT_IDS.ANNUAL, PRODUCT_IDS.ANNUAL_NO_TRIAL]);
                    if (products.length > 0) {
                        const synthetic: PurchasesPackage[] = products.map((p) => ({
                            identifier: p.identifier,
                            packageType: 'custom',
                            product: p,
                            offeringIdentifier: 'default',
                        } as unknown as PurchasesPackage));
                        const sorted = [...synthetic].sort((a, b) => {
                            const order = { monthly: 0, annual: 1, unknown: 2 };
                            return order[classifyPackage(a)] - order[classifyPackage(b)];
                        });
                        setUseProductFallback(true);
                        setPackages(sorted);
                        setStatus('ready');
                    } else {
                        setStatus('unavailable');
                        setErrorMessage('RevenueCat no devolvió ofertas ni productos. Verifica app.revenuecat.com y el Shared Secret.');
                    }
                }
            } catch (e: any) {
                try {
                    if (!ensureRevenueCatConfigured()) {
                        setStatus('unavailable');
                        setErrorMessage('RevenueCat no está listo. Cierra y vuelve a abrir la pantalla de pago.');
                        return;
                    }
                    const products = await Purchases.getProducts([PRODUCT_IDS.MONTHLY, PRODUCT_IDS.ANNUAL, PRODUCT_IDS.ANNUAL_NO_TRIAL]);
                    if (products.length > 0) {
                        const synthetic: PurchasesPackage[] = products.map((p) => ({
                            identifier: p.identifier,
                            packageType: 'custom',
                            product: p,
                            offeringIdentifier: 'default',
                        } as unknown as PurchasesPackage));
                        const sorted = [...synthetic].sort((a, b) => {
                            const order = { monthly: 0, annual: 1, unknown: 2 };
                            return order[classifyPackage(a)] - order[classifyPackage(b)];
                        });
                        setUseProductFallback(true);
                        setPackages(sorted);
                        setStatus('ready');
                        return;
                    }
                } catch {
                    // fallthrough to error
                }
                setStatus('error');
                setErrorMessage(e?.message || 'Error al cargar planes.');
            }
        };
        return (
            <View style={styles.center}>
                <Text style={styles.errorTitle}>Suscripciones no disponibles</Text>
                <Text style={styles.errorSub}>{errorMessage}</Text>
                <TouchableOpacity style={styles.calButton} onPress={retry}>
                    <Text style={styles.calButtonText}>Reintentar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.errorCloseBtn} onPress={navigateAwayFromPaywall}>
                    <Text style={styles.errorCloseText}>Cerrar</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // --- ALREADY SUBSCRIBED ---
    if (isPremium) {
        const handleRestoreFromPremium = async () => {
            setRestoreMessage(null);
            try {
                if (Constants.appOwnership !== 'expo' && user?.id) {
                    if (!ensureRevenueCatConfigured()) {
                        setRestoreMessage('RevenueCat no está listo. Reabre la pantalla e inténtalo de nuevo.');
                        return;
                    }
                    await Purchases.logIn(user.id);
                }
                const ok = await restorePurchases();
                if (ok) navigateAwayFromPaywall();
                else setRestoreMessage('No se encontraron compras.');
            } catch {
                setRestoreMessage('No se pudo restaurar. Inténtalo de nuevo.');
            }
        };

        return (
            <View style={styles.premiumRoot}>
                {/* Top bar: Restaurar (esquerra-centre) + tancar (dreta) */}
                <View style={[styles.premiumTopBar, { paddingTop: insets.top + 10 }]}>
                    <TouchableOpacity
                        onPress={handleRestoreFromPremium}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        accessibilityRole="button"
                        accessibilityLabel="Restaurar compras"
                    >
                        <Text style={styles.premiumRestoreTop}>Restaurar compras</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={navigateAwayFromPaywall}
                        style={styles.premiumCloseHit}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        accessibilityRole="button"
                        accessibilityLabel="Cerrar"
                    >
                        <Text style={styles.premiumCloseIcon}>✕</Text>
                    </TouchableOpacity>
                </View>

                {/* Cos: scroll vertical entre la top bar i el peu fix */}
                <ScrollView
                    style={styles.premiumScroll}
                    contentContainerStyle={styles.premiumScrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Saldo (focus principal a dalt) */}
                    <View style={styles.premiumBalanceCard}>
                        <Text style={styles.premiumBalanceLabel}>TU SALDO</Text>
                        <Text style={styles.premiumBalanceAmount}>
                            {formatAppBalanceFromUsdCents(user?.credits, currencyDisplay)}
                        </Text>
                        <View style={styles.premiumBalanceDivider} />
                        <View style={styles.premiumPlanRow}>
                            <View style={styles.premiumPlanDot} />
                            <Text style={styles.premiumPlanText}>Reply Premium · Activo</Text>
                        </View>
                    </View>

                    {/* Banner d'estat */}
                    <View style={styles.premiumStatusBanner}>
                        <Text style={styles.premiumStatusTitle}>
                            Eres <Text style={styles.premiumStatusTitleAccent}>Premium</Text>
                        </Text>
                        <Text style={styles.premiumStatusSub}>
                            Todas las funciones de Reply activadas.
                        </Text>
                    </View>

                    {restoreMessage && (
                        <Text style={styles.premiumRestoreMsg}>{restoreMessage}</Text>
                    )}
                </ScrollView>

                {/* Accions fixades a baix */}
                <View
                    style={[
                        styles.premiumFooter,
                        { paddingBottom: Math.max(insets.bottom, 16) + 8 },
                    ]}
                >
                    <TouchableOpacity
                        style={styles.premiumPrimaryBtn}
                        onPress={handleManageSubscription}
                        activeOpacity={0.88}
                        accessibilityRole="button"
                        accessibilityLabel="Gestionar suscripción"
                    >
                        <Text style={styles.premiumPrimaryBtnText}>Gestionar suscripción</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.premiumSecondaryBtn}
                        onPress={() => router.push('/plan-balance')}
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        accessibilityLabel="Ver planes y saldo"
                    >
                        <Text style={styles.premiumSecondaryBtnText}>Ver planes y saldo</Text>
                    </TouchableOpacity>

                    <Text style={styles.premiumFooterNote}>
                        Esto abrirá los ajustes de suscripción de Apple donde podrás cambiar o cancelar tu plan.
                    </Text>

                    <View style={styles.premiumLegalRow}>
                        <TouchableOpacity onPress={() => Linking.openURL(EULA_URL)}>
                            <Text style={styles.premiumLegalLink}>Términos de Servicio</Text>
                        </TouchableOpacity>
                        <Text style={styles.premiumLegalSep}>·</Text>
                        <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_URL)}>
                            <Text style={styles.premiumLegalLink}>Política de Privacidad</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        );
    }

    const selectedPlanDescriptionLong =
        selectedPlan === 'annual'
            ? `Anual: descuento del 50%, pago único anual de ${annualPriceLabel} y acceso completo.`
            : `Mensual: pago flexible cada mes de ${monthlyPriceLabel} para crear cada día al mejor precio.`;
    /** Alçada mínima del cos per omplir una sola pantalla (hero + peu fixos); dins, space-between reparteix */
    /** Reserva para hero fijo + pie claro (tarjeta planes + texto + CTA; crece con el pie). */
    const paywallFooterReserve = Math.floor(SCREEN_H * 0.36) + 44;
    const payBodyMinHeight = Math.max(
        SCREEN_H - (insets.top + 44) - paywallFooterReserve - Math.max(insets.bottom, 8),
        300
    );

    /** Hero amb els tres vídeos de paywall (`assets/videos/paywall/`) + difuminat cap al negre. */
    const renderWaveHero = (nav: React.ReactNode) => {
        // Hero més baixet a la paywall principal perquè caben els 5 ticks abans de la tarjeta blanca.
        const heroVideoBlockHeight = Math.max(280, Math.floor(SCREEN_H * 0.44));
        const heroNavPadTop = Math.max(insets.top + 4, 10);
        return (
            <View style={[styles.heroContainer, { height: heroVideoBlockHeight }]}>
                <View style={{ height: heroVideoBlockHeight, width: '100%', overflow: 'hidden' }}>
                    <View style={styles.heroImageCrop}>
                        <Animated.View
                            style={[styles.heroVideoLayer, StyleSheet.absoluteFillObject, { opacity: heroVideoFade }]}
                        >
                            <Video
                                key={`paywall-hero-${heroVideoIndex}`}
                                ref={heroVideoRef}
                                source={PAYWALL_HERO_VIDEOS[heroVideoIndex]}
                                style={StyleSheet.absoluteFillObject}
                                resizeMode={ResizeMode.COVER}
                                shouldPlay
                                isLooping={false}
                                isMuted
                                progressUpdateIntervalMillis={250}
                                onLoad={handleHeroVideoLoad}
                                onPlaybackStatusUpdate={handleHeroVideoStatus}
                            />
                        </Animated.View>
                    </View>
                    <LinearGradient
                        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,1)']}
                        locations={[0, 0.58, 1]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                    <View style={[styles.heroNavOverlay, { paddingTop: heroNavPadTop }]}>{nav}</View>
                </View>
            </View>
        );
    };

    /** Hero trial paso 1: vídeo a ancho de pantalla, bloque más alto que ancho; COVER llena hasta los bordes. */
    const renderTrialGratisHero = (nav: React.ReactNode) => {
        const heroNavPadTop = Math.max(insets.top + 4, 10);
        const trialW = windowWidth;
        const trialHeroH = Math.min(
            trialW * TRIAL_GRATIS_HERO_HEIGHT_RATIO,
            SCREEN_H * TRIAL_GRATIS_HERO_MAX_SCREEN_H_FRACTION
        );
        return (
            <View
                style={[
                    styles.heroContainer,
                    styles.trialGratisHeroBlock,
                    { height: trialHeroH, width: trialW, alignSelf: 'stretch' },
                ]}
            >
                <View style={[styles.trialGratisHeroInner, { height: trialHeroH, width: trialW }]}>
                    <View style={styles.heroImageCrop}>
                        <Video
                            ref={trialGratisVideoRef}
                            source={TRIAL_GRATIS_HERO_VIDEO}
                            style={StyleSheet.absoluteFillObject}
                            resizeMode={ResizeMode.COVER}
                            shouldPlay={false}
                            isLooping
                            isMuted
                            onLoad={() => {
                                if (trialVideoPlayRequestedRef.current && !trialIntroCancelledRef.current) {
                                    trialGratisVideoRef.current
                                        ?.playAsync?.()
                                        .then(() => {
                                            trialVideoPlayRequestedRef.current = false;
                                        })
                                        .catch(() => {});
                                }
                            }}
                        />
                    </View>
                    <LinearGradient
                        colors={[
                            'rgba(0,0,0,0)',
                            'rgba(0,0,0,0.12)',
                            'rgba(0,0,0,0.55)',
                            'rgba(0,0,0,0.92)',
                            '#000000',
                        ]}
                        locations={[0, 0.35, 0.62, 0.82, 1]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                    <View style={[styles.heroNavOverlay, { paddingTop: heroNavPadTop }]}>{nav}</View>
                </View>
            </View>
        );
    };

    const renderHeroNavRestoreCenter = (onClose: () => void) => (
        <View style={styles.heroNavBarSlot}>
            <View style={styles.heroNavRow}>
                <View style={[styles.heroDotsLeftCluster, { marginLeft: HERO_PAYWALL_DOTS_LEFT_NUDGE }]}>
                    <View style={styles.heroDotsCluster}>
                        {PAYWALL_HERO_VIDEOS.map((_, idx) => (
                            <TouchableOpacity
                                key={`paywall-hero-dot-${idx}`}
                                style={styles.heroDotHit}
                                onPress={() => jumpToHeroVideo(idx)}
                                activeOpacity={0.85}
                            >
                                <View style={[styles.heroDotTrack, idx === heroVideoIndex && styles.heroDotTrackActive]}>
                                    <View
                                        style={[
                                            styles.heroDotFill,
                                            { width: `${Math.round((heroVideoProgress[idx] || 0) * 100)}%` },
                                        ]}
                                    />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
                <View style={styles.heroRestoreCenterFlex}>
                    <TouchableOpacity
                        onPress={handleRestore}
                        disabled={!!purchasing}
                        hitSlop={{ top: 14, bottom: 14, left: 24, right: 24 }}
                        activeOpacity={0.75}
                    >
                        <Text style={[styles.heroRestoreText, { opacity: HERO_PAYWALL_RESTORE_TEXT_OPACITY }]}>
                            Restaurar compras
                        </Text>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity
                    style={styles.heroNavSide}
                    onPress={onClose}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityLabel="Cerrar"
                >
                    <Text style={styles.heroCloseText}>✕</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    /** Misma fila que paywall pero sin puntos del carrusel (solo restaurar + cerrar). */
    const renderHeroNavTrialMinimal = (onClose: () => void) => (
        <View style={styles.heroNavBarSlot}>
            <View style={styles.heroNavRow}>
                <TouchableOpacity
                    style={styles.heroNavSide}
                    onPress={onClose}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityLabel="Cerrar"
                    activeOpacity={0.75}
                >
                    <Text style={[styles.heroCloseText, styles.heroTrialCloseGlyph]}>✕</Text>
                </TouchableOpacity>
                <View style={styles.heroRestoreCenterFlex}>
                    <TouchableOpacity
                        onPress={handleRestore}
                        disabled={!!purchasing}
                        hitSlop={{ top: 14, bottom: 14, left: 24, right: 24 }}
                        activeOpacity={0.75}
                    >
                        <Text style={[styles.heroRestoreText, { opacity: HERO_PAYWALL_RESTORE_TEXT_OPACITY }]}>
                            Restaurar compras
                        </Text>
                    </TouchableOpacity>
                </View>
                <View style={styles.heroNavSide} />
            </View>
        </View>
    );

    const renderPlanCardsRow = () => (
        <View style={styles.planRowMin}>
            <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setSelectedPlan('monthly')}
                style={[
                    styles.planCardMin,
                    selectedPlan === 'monthly' && styles.planCardMinSelected,
                ]}
            >
                <Text style={styles.planCardLineText}>Mensual {monthlyPriceLabel}</Text>
            </TouchableOpacity>

            <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setSelectedPlan('annual')}
                style={[
                    styles.planCardMin,
                    styles.planCardMinMonthlyWithBadge,
                    selectedPlan === 'annual' && styles.planCardMinSelected,
                ]}
            >
                <View pointerEvents="none" style={styles.planPopularBadge}>
                    <Text style={styles.planPopularBadgeText}>−50%</Text>
                </View>
                <Text style={styles.planCardLineText}>Anual {annualPriceLabel}</Text>
            </TouchableOpacity>
        </View>
    );

    const renderPaywallFeatureList = () => (
        <View style={styles.vlFeatures}>
            {PAYWALL_FEATURES.map((feat, i) => (
                <View key={i} style={styles.vlFeatureRow}>
                    <Text style={styles.vlFeatureCheck}>✓</Text>
                    <Text
                        style={styles.vlFeatureText}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                    >
                        {feat.text}
                        {feat.smallSuffix ? (
                            <Text style={styles.vlFeatureSuffixSmall}>{` ${feat.smallSuffix}`}</Text>
                        ) : null}
                    </Text>
                </View>
            ))}
        </View>
    );

    const renderPaywallMainBody = () => (
        <View style={[styles.paywallMainColumn, { minHeight: payBodyMinHeight }]}>
            <View style={styles.paywallTopBlock}>
                <View style={[styles.paywallFeaturesShell, styles.paywallFeaturesShellMain]}>
                    {renderPaywallFeatureList()}
                </View>
            </View>
        </View>
    );

    /** X del paywall de free trial: SEMPRE va directament a home, sense pantalles intermèdies. */
    const closeTrialToSubscriber = () => {
        resetTrialIntroAnimations();
        setShowExitConfirm(false);
        setTrialStep(1);
        router.replace('/(tabs)');
    };

    const paywallRestAnimatedStyle = {
        opacity: paywallRestOpacity,
        transform: [{ translateY: paywallRestTranslateY }],
    };
    /** Empuje responsivo del bloque "Términos · Privacidad" hacia el borde inferior en trial paso 1. */
    const trialLegalBottomNudge = Math.max(10, Math.round(insets.bottom * 0.65));

    return (
        <Animated.View style={[styles.container, { opacity: screenEnterOpacity }]}>
            <Animated.View
                style={[styles.paywallPrimaryLayer, { opacity: paywallDismissFade }]}
                pointerEvents={paywallClosingAnim ? 'none' : 'auto'}
            >
                <View style={styles.payColumn}>
                    {renderWaveHero(renderHeroNavRestoreCenter(handleClosePress))}
                    {status === 'loading' && (
                        <View style={styles.paywallLoadingOverlay} pointerEvents="none">
                            <ActivityIndicator color="#D4FF00" size="small" />
                            <Text style={styles.inlineLoadingText}>Cargando precios...</Text>
                        </View>
                    )}
                    <Animated.View style={[{ flex: 1, minHeight: 0 }, paywallRestAnimatedStyle]}>
                        <View
                            style={[
                                styles.payBodyScroll,
                                styles.payBodyScrollContent,
                                { minHeight: payBodyMinHeight },
                            ]}
                        >
                            <View style={[styles.payBodyPad, styles.payBodyPadLifted]}>{renderPaywallMainBody()}</View>
                        </View>
                    </Animated.View>
                </View>

                <Animated.View
                    style={[styles.payFooterDock, { paddingBottom: Math.max(insets.bottom, 12) }, paywallRestAnimatedStyle]}
                >
                    <View style={styles.payFooterInner}>
                        {renderPlanCardsRow()}
                        <Text style={styles.planDescriptionInFooter}>{selectedPlanDescriptionLong}</Text>

                        <View style={styles.payFooterBottomCluster}>
                            {!user?.id ? (
                                <TouchableOpacity
                                    style={[styles.ctaSheet, purchasing && styles.calButtonDisabled]}
                                    onPress={
                                        isOnboarding && onAuthRequest
                                            ? onAuthRequest
                                            : () => router.push({ pathname: '/auth', params: { returnTo: '/pricing' } })
                                    }
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.ctaSheetText}>Continuar</Text>
                                </TouchableOpacity>
                            ) : (
                                <TouchableOpacity
                                    style={[styles.ctaSheet, purchasing && styles.calButtonDisabled]}
                                    onPress={() => handlePurchasePkg(selectedPlan === 'monthly' ? monthlyPkg : annualPkg)}
                                    disabled={!!purchasing}
                                    activeOpacity={0.88}
                                >
                                    {purchasing ? (
                                        <ActivityIndicator color={BRAND} />
                                    ) : (
                                        <Text style={styles.ctaSheetText}>Continuar</Text>
                                    )}
                                </TouchableOpacity>
                            )}

                            <View style={styles.payFooterBottomLegal}>
                                <Text style={styles.calFooterVl}>
                                    Renovación automática. Cancela cuando quieras en Ajustes.
                                </Text>

                                <View style={styles.calLegalLinksVl}>
                                    <TouchableOpacity onPress={() => Linking.openURL(EULA_URL)}>
                                        <Text style={styles.calLinkVl}>Términos</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.calLinkSepVl}>·</Text>
                                    <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_URL)}>
                                        <Text style={styles.calLinkVl}>Privacidad</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>
                </Animated.View>
            </Animated.View>

            {showExitConfirm && (
                <View style={[StyleSheet.absoluteFill, styles.trialExplainOverlay]} pointerEvents="box-none">
                    <View
                        style={[
                            styles.trialExplainPage,
                            trialStep === 1
                                ? { paddingTop: 0, paddingBottom: 0 }
                                : { paddingTop: insets.top + 2, paddingBottom: insets.bottom + 8 },
                        ]}
                    >
                        {trialStep === 1 ? (
                            <View style={styles.trial1Layout}>
                                <Animated.View style={[styles.trial1LayoutInner, { opacity: trialIntroReveal }]}>
                                    <View
                                        style={[
                                            styles.payColumn,
                                            styles.trialStep1PayBleed,
                                            styles.trialStep1PayColumnBleed,
                                            styles.trialStep1HeroColumn,
                                            { width: windowWidth, maxWidth: windowWidth },
                                        ]}
                                    >
                                        {renderTrialGratisHero(renderHeroNavTrialMinimal(closeTrialToSubscriber))}
                                    </View>
                                    <View style={styles.trialStep1MidColumn}>
                                        <View style={styles.trialStep1FeaturesSlot}>
                                            <View style={styles.trialStep1FeaturesMainColumn}>
                                                <View style={styles.paywallTopBlock}>
                                                    <View style={styles.paywallFeaturesShell}>
                                                        {renderPaywallFeatureList()}
                                                    </View>
                                                </View>
                                            </View>
                                        </View>
                                        <View
                                            style={[
                                                styles.payFooterDock,
                                                styles.trialStep1FooterDock,
                                                { paddingBottom: Math.max(insets.bottom, 12) },
                                            ]}
                                        >
                                            <View style={[styles.payFooterInner, styles.trialStep1FooterInner]}>
                                                <TouchableOpacity
                                                    style={styles.trialSinglePlanCard}
                                                    onPress={goEmpiezaPruebaGratuita}
                                                    activeOpacity={0.8}
                                                >
                                                    <Text
                                                        style={styles.trialSinglePlanOneLine}
                                                        numberOfLines={1}
                                                        adjustsFontSizeToFit={Platform.OS === 'ios'}
                                                        minimumFontScale={0.82}
                                                    >
                                                        {`Prueba gratuita ${FREE_TRIAL_DAYS} días`}
                                                    </Text>
                                                </TouchableOpacity>
                                                <Text style={styles.planDescriptionInFooter}>{TRIAL_STEP1_PLAN_COPY}</Text>
                                                <View style={[styles.payFooterBottomCluster, styles.trialStep1BottomCluster]}>
                                                    <TouchableOpacity
                                                        style={[styles.ctaSheet, styles.trialStep1CtaLift]}
                                                        onPress={goEmpiezaPruebaGratuita}
                                                        activeOpacity={0.88}
                                                        disabled={!!purchasing}
                                                    >
                                                        {purchasing ? (
                                                            <ActivityIndicator color={BRAND} />
                                                        ) : (
                                                            <Text style={styles.ctaSheetText}>Inicia prueba gratuita</Text>
                                                        )}
                                                    </TouchableOpacity>
                                                    <View style={[styles.payFooterBottomLegal, styles.trialStep1BottomLegal]}>
                                                        <Text style={[styles.calFooterVl, styles.trialStep1FooterTextLift]}>
                                                            Inicia prueba gratis de {FREE_TRIAL_DAYS} días.
                                                        </Text>
                                                        <View
                                                            style={[
                                                                styles.calLegalLinksVl,
                                                                styles.trialStep1LegalLinksNearEdge,
                                                                { marginBottom: -trialLegalBottomNudge },
                                                            ]}
                                                        >
                                                            <TouchableOpacity onPress={() => Linking.openURL(EULA_URL)}>
                                                                <Text style={styles.calLinkVl}>Términos</Text>
                                                            </TouchableOpacity>
                                                            <Text style={styles.calLinkSepVl}>·</Text>
                                                            <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_URL)}>
                                                                <Text style={styles.calLinkVl}>Privacidad</Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    </View>
                                                </View>
                                            </View>
                                        </View>
                                    </View>
                                </Animated.View>
                                <Animated.View
                                    style={[StyleSheet.absoluteFill, styles.trialIntroBlackLayer, { opacity: trialIntroBlack }]}
                                    pointerEvents="none"
                                />
                                <View style={styles.trialIntroPhraseWrap} pointerEvents="none">
                                    <Animated.View style={[styles.trialIntroPhraseBlock, { opacity: trialIntroPhrase1 }]}>
                                        <Text style={styles.trialIntroPhraseText}>No te preocupes</Text>
                                    </Animated.View>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.trialStep2Wrap}>
                                <View style={styles.trialStep2TopBar}>
                                    <View style={styles.trialStep2TopSide} />
                                    <View style={styles.trialStep2TitleWrap}>
                                        <Text style={styles.trialStep2MainTitle}>
                                            Cómo funciona tu prueba gratuita
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        onPress={closeTrialToSubscriber}
                                        style={styles.trialStep2CloseHit}
                                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        accessibilityLabel="Cerrar"
                                        activeOpacity={0.75}
                                    >
                                        <CloseIcon
                                            color="#FFFFFF"
                                            size={TRIAL_CLOSE_ICON_SIZE}
                                            strokeWidth={TRIAL_CLOSE_ICON_STROKE}
                                        />
                                    </TouchableOpacity>
                                </View>

                                <ScrollView
                                    style={styles.trialStep2Scroll}
                                    contentContainerStyle={styles.trialStep2ScrollContent}
                                    showsVerticalScrollIndicator={false}
                                    bounces={false}
                                >
                                    <View style={styles.trialTimelineVl}>
                                        <View style={styles.trialStepRow}>
                                            <View style={styles.trialStepLeft}>
                                                <View style={[styles.trialDot, styles.trialDotActive]}>
                                                    <Crown color="#0A0A0A" size={18} strokeWidth={2.2} />
                                                </View>
                                                <View style={styles.trialConnector} />
                                            </View>
                                            <View style={styles.trialStepRight}>
                                                <Text style={styles.trialStepLabel}>Hoy</Text>
                                                <Text style={styles.trialStepDesc}>
                                                    Empieza a usar Reply con acceso completo durante tu prueba gratuita.
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.trialStepRow}>
                                            <View style={styles.trialStepLeft}>
                                                <View style={[styles.trialDot, styles.trialDotMuted]}>
                                                    <Bell color="#FFF" size={17} strokeWidth={2.2} />
                                                </View>
                                                <View style={styles.trialConnector} />
                                            </View>
                                            <View style={styles.trialStepRight}>
                                                <Text style={styles.trialStepLabel}>
                                                    En {TRIAL_REMINDER_DAY} días
                                                </Text>
                                                <Text style={styles.trialStepDesc}>
                                                    Te avisaremos antes de que termine tu prueba gratuita.
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.trialStepRow}>
                                            <View style={styles.trialStepLeft}>
                                                <View style={[styles.trialDot, styles.trialDotMuted]}>
                                                    <Check color="#FFF" size={18} strokeWidth={2.5} />
                                                </View>
                                            </View>
                                            <View style={styles.trialStepRight}>
                                                <Text style={styles.trialStepLabel}>
                                                    En {TRIAL_CHARGE_DAY} días
                                                </Text>
                                                <Text style={styles.trialStepDesc}>
                                                    Si no cancelas antes, se renovará automáticamente con la suscripción
                                                    {' '}{trialPeriodWord} de {trialPriceLabel}. Puedes cancelarla cuando
                                                    quieras desde Ajustes.
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                </ScrollView>

                                <View style={styles.trialStep2Footer}>
                                    <Text style={styles.trialPriceSummary}>
                                        Prueba de {FREE_TRIAL_DAYS} días gratis, luego {trialPriceLabel}/{trialRenewalUnit}
                                    </Text>
                                    <TouchableOpacity
                                        style={[styles.trialCtaBtn, purchasing && styles.calButtonDisabled]}
                                        onPress={handleFreeTrialFromExitModal}
                                        disabled={!!purchasing}
                                        activeOpacity={0.88}
                                    >
                                        {purchasing ? (
                                            <ActivityIndicator color="#0A0A0A" />
                                        ) : (
                                            <Text style={styles.trialCtaBtnText}>Empezar prueba gratuita</Text>
                                        )}
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => {
                                            setShowExitConfirm(false);
                                            setTrialStep(1);
                                        }}
                                        style={styles.trialShowAllPlansHit}
                                        hitSlop={{ top: 8, bottom: 8 }}
                                    >
                                        <Text style={styles.trialShowAllPlansText}>Ver todos los planes</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    </View>
                </View>
            )}
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },
    /** Hero + scroll + footer del paywall principal (se desvanece al pulsar X antes del overlay trial). */
    paywallPrimaryLayer: {
        flex: 1,
        minHeight: 0,
    },
    center: { flex: 1, backgroundColor: '#050505', justifyContent: 'center', alignItems: 'center', padding: 32 },

    heroContainer: {
        width: '100%',
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    heroImageCrop: {
        ...StyleSheet.absoluteFillObject,
        overflow: 'hidden',
        backgroundColor: '#000',
    },
    heroVideoLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    heroNavOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        zIndex: 2,
    },
    heroNavBarSlot: {
        position: 'relative',
        width: '100%',
        minHeight: 44,
    },
    /** «Restaurar compras» entre dots y cierre; evita capas absolutas que bloqueen toques. */
    heroRestoreCenterFlex: {
        flex: 1,
        minWidth: 0,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroNavRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: PAYWALL_PAD,
        minHeight: 44,
        width: '100%',
    },
    heroDotsLeftCluster: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    heroNavSide: {
        width: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroDotsCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    heroDotHit: {
        paddingVertical: 6,
        paddingHorizontal: 2,
    },
    heroDotTrack: {
        width: 16,
        height: 4,
        borderRadius: 999,
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    heroDotTrackActive: {
        backgroundColor: 'rgba(255,255,255,0.34)',
    },
    heroDotFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
    },
    heroRestoreText: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '600',
        textDecorationLine: 'underline',
        textDecorationColor: 'rgba(255,255,255,0.28)',
    },
    heroCloseText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '700',
    },
    /** ✕ pantalla prueba gratis: ~85 % de tamaño visual respecto al cierre del paywall principal. */
    heroTrialCloseGlyph: {
        transform: [{ scale: 0.85 }],
    },
    payColumn: {
        flex: 1,
        minHeight: 0,
        position: 'relative',
    },
    paywallLoadingOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: '38%',
        zIndex: 45,
        elevation: 45,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        opacity: 0.9,
    },
    payBodyNoScroll: {
        flex: 1,
        minHeight: 0,
    },
    payBodyScroll: {
        flex: 1,
        minHeight: 0,
        // Superpone el contenido de beneficios sobre el hero (hero un poco más bajo → menos solapamiento).
        marginTop: -230,
        position: 'relative',
        zIndex: 20,
        elevation: 20,
    },
    payBodyScrollContent: {
        flexGrow: 1,
        /** Mínim aire damunt del peu blanc: ticks just sobre la tarjeta, com a la pantalla de trial. */
        paddingBottom: 4,
    },
    payBodyPad: {
        paddingHorizontal: PAYWALL_PAD,
        paddingTop: 0,
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        flex: 1,
        minHeight: 0,
    },
    payBodyPadLifted: {
        marginTop: 64,
        position: 'relative',
        zIndex: 30,
        elevation: 30,
    },
    inlineLoadingText: {
        color: 'rgba(255,255,255,0.75)',
        fontSize: 12,
        fontWeight: '600',
    },
    /** Columna principal: llista ancorada a baix per quedar just a sobre del peu clar amb els plans. */
    paywallMainColumn: {
        flex: 1,
        width: '100%',
        minHeight: 0,
        justifyContent: 'flex-end',
        paddingTop: 16,
        paddingBottom: 0,
    },
    paywallTopBlock: {
        flexShrink: 1,
        width: '100%',
        alignSelf: 'stretch',
        gap: 10,
        marginTop: 0,
        marginBottom: 0,
        position: 'relative',
        zIndex: 40,
        elevation: 40,
        alignItems: 'center',
    },
    /** Centrat a la pantalla i lleuger desplaçament cap a la dreta (només paywall principal). */
    paywallFeaturesShell: {
        width: '92%',
        maxWidth: 380,
        alignSelf: 'center',
        marginLeft: 14,
        paddingRight: 4,
    },
    /** Solo paywall principal: separa la lista de ticks del bloque claro de planes. */
    paywallFeaturesShellMain: {
        paddingBottom: 10,
    },
    paywallBottomCluster: {
        width: '100%',
        gap: 12,
        marginTop: 6,
        paddingBottom: 2,
    },
    payFooterDock: {
        width: '100%',
        alignSelf: 'stretch',
        paddingHorizontal: 0,
        paddingTop: 16,
        paddingBottom: 12,
        backgroundColor: '#F4F4F6',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        minHeight: Math.floor(SCREEN_H * 0.32),
        maxHeight: Math.floor(SCREEN_H * 0.40),
    },
    payFooterInner: {
        paddingHorizontal: 14,
        width: '100%',
        paddingTop: 4,
        paddingBottom: 6,
        flex: 1,
    },
    payFooterBottomCluster: {
        width: '100%',
    },
    payFooterBottomLegal: {
        marginTop: 8,
        paddingBottom: 0,
    },
    ctaSheet: {
        backgroundColor: '#14141A',
        borderRadius: 20,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        marginTop: 0,
    },
    ctaSheetText: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '800',
    },
    ctaBlue: {
        backgroundColor: BRAND,
        borderRadius: 28,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
    },
    ctaBlueText: {
        color: '#000000',
        fontSize: 17,
        fontWeight: '800',
    },
    vlHeadline: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
        textAlign: 'center',
        letterSpacing: -0.8,
        marginTop: 0,
        marginBottom: 2,
    },
    vlHeadlineAccent: {
        color: BRAND,
        fontWeight: '800',
    },
    vlSubhead: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 12,
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 16,
        marginBottom: 6,
        paddingHorizontal: 0,
    },
    vlFeatures: {
        gap: 10,
        marginTop: 0,
        marginBottom: 0,
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        paddingHorizontal: 4,
    },
    /** Descripción anual/mensual entre selector de plan y Continuar (fondo claro del pie). */
    planDescriptionInFooter: {
        marginTop: 12,
        marginBottom: 14,
        paddingHorizontal: 8,
        textAlign: 'center',
        fontSize: 12,
        lineHeight: 17,
        color: 'rgba(28,28,34,0.72)',
        fontWeight: '600',
    },
    payCostTableBlock: {
        width: '100%',
        marginBottom: 0,
    },
    payCostTableHeading: {
        color: '#FFF',
        fontSize: 17,
        fontWeight: '900',
        letterSpacing: -0.4,
        marginBottom: 4,
        textAlign: 'center',
    },
    payCostTableHint: {
        color: 'rgba(255,255,255,0.5)',
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 10,
        textAlign: 'center',
        lineHeight: 16,
    },
    costTableCardPaywall: {
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: 'rgba(212, 255, 0, 0.35)',
        backgroundColor: 'rgba(14, 14, 18, 0.98)',
        paddingHorizontal: 14,
        paddingVertical: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 12,
        elevation: 8,
    },
    costTableRowPaywall: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 11,
    },
    costTableRowBorderPaywall: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: 'rgba(255,255,255,0.14)',
    },
    costTableLabelPaywall: {
        flex: 1,
        color: 'rgba(255,255,255,0.92)',
        fontSize: 14,
        fontWeight: '600',
        lineHeight: 19,
        paddingRight: 6,
    },
    costTableDetailPaywall: {
        color: BRAND,
        fontSize: 14,
        fontWeight: '800',
        textAlign: 'right',
        maxWidth: '48%',
        lineHeight: 19,
    },
    vlFeatureRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        gap: 10,
        width: '100%',
        alignSelf: 'stretch',
        paddingHorizontal: 0,
    },
    vlFeatureCheck: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        width: 22,
        textAlign: 'left',
        marginTop: 1,
    },
    vlFeatureSuffixSmall: {
        fontSize: 11,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.72)',
    },
    vlFeatureText: {
        flex: 1,
        flexShrink: 1,
        color: 'rgba(255,255,255,0.92)',
        fontSize: 13,
        fontWeight: '700',
        lineHeight: 18,
        textAlign: 'left',
    },
    planRowMin: {
        flexDirection: 'row',
        gap: 6,
        alignItems: 'stretch',
        marginBottom: 10,
        width: '100%',
        backgroundColor: '#D9D9DE',
        borderRadius: 16,
        padding: 4,
    },
    planCardOuterMin: {
        flex: 1,
        paddingTop: 12,
        position: 'relative',
        minWidth: 0,
    },
    /** Anual una mica més ample i protagonista */
    planCardOuterAnnual: {
        flex: 1.14,
    },
    planCardOuterMonthly: {
        flex: 0.86,
    },
    badgeAnnualHero: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 3,
        backgroundColor: BRAND,
        paddingHorizontal: 14,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgeAnnualHeroTxt: {
        color: '#000000',
        fontSize: 11,
        fontWeight: '900',
        letterSpacing: 0.4,
    },
    badgePctBlue: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 3,
        backgroundColor: 'rgba(255,255,255,0.14)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(212,255,0,0.35)',
    },
    badgePctBlueTxt: {
        color: BRAND,
        fontSize: 10,
        fontWeight: '900',
    },
    planCardMin: {
        flex: 1,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 10,
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderColor: 'transparent',
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    /** Post-it «Más popular» que sobresale un poco fuera de la casilla. */
    planCardMinMonthlyWithBadge: {
        position: 'relative',
        overflow: 'visible',
    },
    planPopularBadge: {
        position: 'absolute',
        top: -9,
        right: -5,
        zIndex: 4,
        backgroundColor: '#000000',
        paddingHorizontal: 7,
        paddingVertical: 4,
        borderRadius: 7,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.22,
                shadowRadius: 2,
            },
            android: { elevation: 3 },
        }),
    },
    planPopularBadgeText: {
        color: '#FFFFFF',
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.15,
    },
    planCardMinSelected: {
        borderColor: '#1A1A1F',
        borderWidth: 1.8,
        backgroundColor: '#FFFFFF',
    },
    planCardLineText: {
        textAlign: 'center',
        fontSize: 26 / 1.5,
        lineHeight: 30 / 1.5,
        color: '#111111',
        fontWeight: '800',
    },
    planCardMinPeriod: {
        fontSize: 12,
        fontWeight: '500',
        color: 'rgba(0,0,0,0.5)',
        marginTop: 4,
    },
    planMinStrikeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
    },
    planMinStrike: {
        fontSize: 14,
        color: 'rgba(0,0,0,0.35)',
        textDecorationLine: 'line-through',
        fontWeight: '600',
    },
    planCardMinSoloMes: {
        fontSize: 10,
        fontWeight: '700',
        color: '#121212',
        marginTop: 4,
    },
    planCardMinThen: {
        fontSize: 10,
        fontWeight: '500',
        color: 'rgba(0,0,0,0.45)',
        marginTop: 4,
        textAlign: 'center',
    },
    calFooterVl: {
        color: 'rgba(0,0,0,0.56)',
        fontSize: 9,
        textAlign: 'center',
        lineHeight: 12,
        marginTop: 8,
        paddingHorizontal: 8,
    },
    calLegalLinksVl: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
    },
    calLinkVl: {
        color: '#111111',
        fontSize: 10,
        fontWeight: '700',
        opacity: 0.9,
    },
    calLinkSepVl: {
        color: 'rgba(0,0,0,0.35)',
        fontSize: 10,
    },
    trialSinglePlanCard: {
        width: '100%',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#DADAE0',
        backgroundColor: '#FFFFFF',
        paddingVertical: 14,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
        alignSelf: 'stretch',
    },
    trialSinglePlanOneLine: {
        textAlign: 'center',
        fontSize: 20,
        lineHeight: 26,
        fontWeight: '900',
        color: '#111111',
    },
    trial1Layout: {
        flex: 1,
        minHeight: 0,
        position: 'relative',
    },
    trial1LayoutInner: {
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
    },
    trialIntroBlackLayer: {
        backgroundColor: '#000000',
        zIndex: 52,
    },
    trialIntroPhraseWrap: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 55,
    },
    trialIntroPhraseBlock: {
        position: 'absolute',
        left: 24,
        right: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    trialIntroPhraseText: {
        color: 'rgba(255,255,255,0.92)',
        fontSize: 18,
        fontWeight: '300',
        letterSpacing: 1,
        textAlign: 'center',
        lineHeight: 26,
    },
    /** Anula el flex:1 de payColumn: el hero solo ocupa su altura intrínseca. */
    trialStep1HeroColumn: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto' as const,
    },
    /** Zona negra entre vídeo y pie: lista de ticks + pie claro. */
    trialStep1MidColumn: {
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
        justifyContent: 'flex-start',
    },
    /**
     * Lista ✓ anclada abajo: queda en la franja entre el degradado del hero y la tarjeta clara,
     * con aire fijo arriba/abajo (no centrada en toda la zona negra).
     */
    trialStep1FeaturesMainColumn: {
        flex: 1,
        width: '100%',
        minHeight: 0,
        justifyContent: 'flex-end',
        paddingBottom: 6,
    },
    trialStep1FeaturesSlot: {
        flex: 1,
        minHeight: 0,
        paddingHorizontal: PAYWALL_PAD,
        paddingTop: 10,
        paddingBottom: 0,
    },
    /** Misma base que `payFooterDock`; sin esquinas inferiores (overlay trial). */
    trialStep1FooterDock: {
        flexGrow: 0,
        flexShrink: 0,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
    },
    /** Trial paso 1: más aire arriba y legal anclado abajo. */
    trialStep1FooterInner: {
        paddingBottom: 0,
    },
    trialStep1BottomCluster: {
        marginTop: 'auto',
    },
    trialStep1BottomLegal: {
        marginTop: 10,
        paddingBottom: 0,
    },
    /** Ajuste fino: subir ligeramente CTA y texto auxiliar en trial paso 1. */
    trialStep1CtaLift: {
        marginBottom: 6,
    },
    trialStep1FooterTextLift: {
        marginBottom: 4,
    },
    /** Solo trial paso 1: baja "Términos · Privacidad" hacia el borde inferior. */
    trialStep1LegalLinksNearEdge: {
        marginTop: 20,
    },
    /** Fa el hero d’onades a amplada completa dins del padding de `trialExplainPage`. */
    trialStep1PayBleed: {
        marginHorizontal: 0,
    },
    /** Columna paso 1: ocupa todo el ancho del overlay (vídeo hasta los bordes). */
    trialStep1PayColumnBleed: {
        alignSelf: 'stretch',
    },
    trialGratisHeroBlock: {
        overflow: 'hidden',
        alignSelf: 'stretch',
    },
    trialGratisHeroInner: {
        overflow: 'hidden',
        position: 'relative',
    },
    trialExitPlanWrap: {
        width: '100%',
        marginTop: 2,
        paddingTop: 12,
        position: 'relative',
        alignItems: 'stretch',
    },
    trialExitBadgeTop: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 3,
        backgroundColor: BRAND,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 8,
    },
    trialExitBadgeTopTxt: {
        color: '#000000',
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    trialExitSingleCard: {
        width: '100%',
        marginTop: 10,
        alignSelf: 'stretch',
    },
    trialOneCard: {
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: 'rgba(212, 255, 0, 0.45)',
        backgroundColor: 'rgba(22, 26, 32, 0.95)',
        paddingVertical: 20,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    trialOneKicker: {
        color: BRAND,
        fontSize: 11,
        fontWeight: '900',
        letterSpacing: 2,
        marginBottom: 8,
    },
    trialOneBig: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        marginBottom: 10,
    },
    trialOneThen: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 19,
    },

    paywallPage: {
        flex: 1,
        paddingHorizontal: PAYWALL_PAD,
    },
    paywallMiddle: {
        flex: 1,
        justifyContent: 'center',
        minHeight: 0,
    },
    paywallFooter: {},
    topNav: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 40,
        marginBottom: 6,
    },
    restoreNavLeft: {
        justifyContent: 'center',
        paddingVertical: 8,
        paddingRight: 8,
    },
    restoreTopLink: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
        textDecorationLine: 'underline',
        textDecorationColor: 'rgba(255,255,255,0.55)',
    },
    closeBtnTop: {
        position: 'absolute',
        right: 16,
        zIndex: 100,
        width: 32,
        height: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
    closeIcon: { color: '#FFF', fontSize: 16, fontWeight: '800', opacity: 0.9 },

    scrollContent: { paddingBottom: 150 },

    premiumHero: {
        paddingTop: 88,
        paddingHorizontal: 24,
        alignItems: 'center',
        marginBottom: 24,
    },
    premiumTitle: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        textAlign: 'center',
        letterSpacing: -0.5,
    },
    premiumTitleAccent: {
        color: BRAND,
        fontWeight: '900',
    },

    costTableCard: {
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.28)',
        backgroundColor: 'rgba(18, 18, 20, 0.95)',
        paddingHorizontal: 10,
        paddingVertical: 8,
        marginBottom: 8,
    },
    costTableTitle: {
        color: '#FFF',
        fontSize: 17,
        fontWeight: '900',
        letterSpacing: -0.4,
        marginBottom: 2,
        textAlign: 'center',
    },
    costTableSubtitle: {
        color: 'rgba(255,255,255,0.45)',
        fontSize: 10,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 6,
    },
    costTableRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 6,
        paddingVertical: 3,
    },
    costTableRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: 'rgba(255,255,255,0.12)',
    },
    costTableLabel: {
        flex: 1,
        color: 'rgba(255,255,255,0.88)',
        fontSize: 10,
        fontWeight: '600',
        lineHeight: 13,
    },
    costTableDetail: {
        color: BRAND,
        fontSize: 10,
        fontWeight: '700',
        textAlign: 'right',
        maxWidth: '52%',
        lineHeight: 13,
    },
    headlineVl: {
        fontSize: 22,
        fontWeight: '800',
        color: '#FFF',
        textAlign: 'center',
        letterSpacing: -0.5,
        marginBottom: 6,
    },
    titlePro: {
        color: BRAND,
        fontWeight: '800',
    },
    ftTrialKicker: {
        color: 'rgba(255,255,255,0.65)',
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
        marginTop: -2,
        marginBottom: 6,
    },
    featuresListVl: {
        marginBottom: 8,
        gap: 4,
    },
    featureItemVl: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    featureCheckVl: {
        color: BRAND,
        fontSize: 12,
        fontWeight: '700',
        marginTop: 0,
        width: 14,
    },
    featureTextVl: {
        flex: 1,
        color: 'rgba(255,255,255,0.88)',
        fontSize: 12,
        fontWeight: '500',
        lineHeight: 16,
    },
    planRowVl: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 8,
        marginBottom: 10,
        marginTop: 0,
    },
    planCardWrapVl: {
        flex: 1,
        paddingTop: 11,
        position: 'relative',
        minWidth: 0,
    },
    badgeMejorValor: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 4,
        backgroundColor: BRAND,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 8,
    },
    badgeMejorValorTxt: {
        fontSize: 10,
        fontWeight: '900',
        color: '#000',
        letterSpacing: 0.3,
    },
    vlPlanCard: {
        borderRadius: 14,
        paddingTop: 16,
        paddingBottom: 10,
        paddingHorizontal: 8,
        backgroundColor: 'rgba(28,28,30,0.95)',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.18)',
        minHeight: 138,
        flex: 1,
        justifyContent: 'flex-start',
    },
    vlPlanCardSpacer: {
        flexGrow: 1,
        minHeight: 4,
    },
    vlPlanCardSelected: {
        borderColor: BRAND,
        borderWidth: 2,
        backgroundColor: 'rgba(212, 255, 0, 0.08)',
    },
    vlPlanTier: {
        fontSize: 17,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 4,
    },
    vlPlanMoney: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFF',
        letterSpacing: -0.2,
    },
    vlPlanPeriod: {
        fontSize: 11,
        fontWeight: '500',
        color: 'rgba(255,255,255,0.55)',
        marginTop: 2,
    },
    vlMonthlyPriceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        marginTop: 2,
    },
    vlStrike: {
        fontSize: 15,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.35)',
        textDecorationLine: 'line-through',
    },
    vlPlanSub: {
        fontSize: 9,
        fontWeight: '500',
        color: 'rgba(255,255,255,0.45)',
        marginTop: 4,
        lineHeight: 12,
    },
    vlDiscountTag: {
        marginTop: 4,
        fontSize: 9,
        fontWeight: '800',
        color: BRAND,
        letterSpacing: 0.2,
    },
    ctaMainVl: {
        marginTop: 0,
        paddingVertical: 14,
        borderRadius: 24,
        backgroundColor: BRAND,
    },
    calButtonTextVl: {
        color: '#000',
        fontSize: 17,
        fontWeight: '800',
        letterSpacing: 0.2,
    },
    noPaymentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
        gap: 8,
    },
    noPaymentIcon: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '900',
    },
    noPaymentText: {
        color: '#FFF',
        fontSize: 15,
        fontWeight: '700',
    },
    calButton: {
        backgroundColor: '#D4FF00',
        borderRadius: 100,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        marginBottom: 6,
    },
    ctaMain: {
        marginTop: 4,
    },
    ctaFine: {
        marginTop: 6,
        fontSize: 12,
        fontWeight: '600',
        color: 'rgba(0,0,0,0.55)',
        textAlign: 'center',
        paddingHorizontal: 8,
        lineHeight: 16,
    },
    calButtonDisabled: {
        opacity: 0.7,
    },
    calButtonText: {
        color: '#000',
        fontSize: 17,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    restoreBtnCal: {
        alignItems: 'center',
        marginBottom: 10,
    },
    restoreTextCal: {
        color: 'rgba(212, 255, 0, 0.55)',
        fontSize: 13,
        fontWeight: '600',
    },
    calFooter: {
        color: 'rgba(255,255,255,0.28)',
        fontSize: 9,
        textAlign: 'center',
        lineHeight: 12,
        paddingHorizontal: 8,
        marginBottom: 2,
    },
    calLink: {
        color: '#666',
        fontWeight: '700',
        textDecorationLine: 'underline',
    },

    // Subscribed View Styles
    activeLabelSub: {
        color: '#666',
        fontSize: 16,
        textAlign: 'center',
        marginTop: 8,
    },
    activeCardCal: {
        backgroundColor: '#0A0A0A',
        borderRadius: 24,
        padding: 24,
        marginHorizontal: 24,
        marginBottom: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.18)',
    },
    activeLabelTitle: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1,
        marginBottom: 8,
        opacity: 0.5,
    },
    activePlanName: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '900',
        marginBottom: 8,
    },
    activeCreditsCount: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
        opacity: 0.4,
    },
    restoreMsgCal: {
        color: '#888',
        fontSize: 12,
        textAlign: 'center',
        marginBottom: 10,
    },
    manageSubNote: {
        color: '#444',
        fontSize: 12,
        textAlign: 'center',
        lineHeight: 18,
        marginTop: 10,
    },
    calLegalLinks: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        marginTop: 4,
        marginBottom: 0,
    },
    calLinkSmall: {
        color: 'rgba(212, 255, 0, 0.55)',
        fontSize: 10,
        fontWeight: '600',
    },
    calLinkSep: {
        color: 'rgba(255,255,255,0.2)',
        fontSize: 12,
    },

    // ---- Pantalla "Eres Premium" (redissenyada) ----
    premiumRoot: {
        flex: 1,
        backgroundColor: '#000',
    },
    premiumTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 12,
    },
    premiumRestoreTop: {
        color: 'rgba(212, 255, 0, 0.75)',
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: -0.1,
    },
    premiumCloseHit: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    premiumCloseIcon: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: '800',
        opacity: 0.9,
    },
    premiumScroll: {
        flex: 1,
    },
    premiumScrollContent: {
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: 24,
    },
    premiumBalanceCard: {
        backgroundColor: '#0B0B0E',
        borderRadius: 28,
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.22)',
        paddingVertical: 32,
        paddingHorizontal: 24,
        alignItems: 'center',
        shadowColor: BRAND,
        shadowOpacity: 0.18,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
    },
    premiumBalanceLabel: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.6,
        marginBottom: 12,
    },
    premiumBalanceAmount: {
        color: '#FFF',
        fontSize: 56,
        fontWeight: '900',
        letterSpacing: -1.5,
        lineHeight: 60,
    },
    premiumBalanceDivider: {
        height: 1,
        width: '100%',
        backgroundColor: 'rgba(255,255,255,0.08)',
        marginTop: 22,
        marginBottom: 16,
    },
    premiumPlanRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    premiumPlanDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: BRAND,
        shadowColor: BRAND,
        shadowOpacity: 0.8,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 },
    },
    premiumPlanText: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 14,
        fontWeight: '700',
    },
    premiumStatusBanner: {
        marginTop: 28,
        alignItems: 'center',
    },
    premiumStatusTitle: {
        color: '#FFF',
        fontSize: 26,
        fontWeight: '900',
        letterSpacing: -0.6,
        textAlign: 'center',
    },
    premiumStatusTitleAccent: {
        color: BRAND,
        fontWeight: '900',
    },
    premiumStatusSub: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 14,
        fontWeight: '500',
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
    },
    premiumRestoreMsg: {
        color: '#888',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 18,
    },
    premiumFooter: {
        paddingHorizontal: 24,
        paddingTop: 14,
        gap: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
        backgroundColor: '#000',
    },
    premiumPrimaryBtn: {
        backgroundColor: BRAND,
        borderRadius: 100,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    premiumPrimaryBtnText: {
        color: '#000',
        fontSize: 17,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    premiumSecondaryBtn: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderRadius: 100,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    premiumSecondaryBtnText: {
        color: '#FFF',
        fontSize: 15,
        fontWeight: '700',
        letterSpacing: -0.2,
    },
    premiumFooterNote: {
        color: 'rgba(255,255,255,0.32)',
        fontSize: 11,
        textAlign: 'center',
        lineHeight: 16,
        marginTop: 4,
        paddingHorizontal: 6,
    },
    premiumLegalRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
    },
    premiumLegalLink: {
        color: 'rgba(212, 255, 0, 0.55)',
        fontSize: 11,
        fontWeight: '600',
    },
    premiumLegalSep: {
        color: 'rgba(255,255,255,0.25)',
        fontSize: 12,
    },

    trialExplainOverlay: {
        backgroundColor: '#000000',
        zIndex: 50,
    },
    trialExplainPage: {
        flex: 1,
        paddingHorizontal: 0,
        backgroundColor: '#000000',
    },
    trialStep2Wrap: {
        flex: 1,
    },
    trialStep2TopBar: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 16,
        minHeight: 44,
        paddingHorizontal: PAYWALL_PAD,
        paddingTop: 22,
    },
    trialStep2TopSide: {
        width: 44,
        height: 44,
    },
    trialStep2TitleWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 4,
        minHeight: 44,
    },
    trialStep2MainTitle: {
        color: '#FFF',
        fontSize: 40 / 1.45,
        fontWeight: '800',
        textAlign: 'center',
        letterSpacing: -0.5,
        lineHeight: 48 / 1.45,
    },
    trialStep2CloseHit: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'flex-end',
    },
    trialStep2Scroll: {
        flex: 1,
        minHeight: 0,
    },
    trialStep2ScrollContent: {
        paddingTop: 26,
        paddingBottom: 22,
        paddingHorizontal: PAYWALL_PAD,
        flexGrow: 1,
        justifyContent: 'center',
    },
    trialStep2FreeBlock: {
        marginBottom: 12,
        alignItems: 'center',
    },
    trialFreeTrialWord: {
        color: BRAND,
        fontSize: 13,
        fontWeight: '900',
        letterSpacing: 3,
        marginBottom: 4,
    },
    trialThreeDaysGratis: {
        color: '#FFF',
        fontSize: 28,
        fontWeight: '900',
        letterSpacing: -0.8,
        marginBottom: 8,
        textAlign: 'center',
    },
    trialThenPriceHint: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 14,
        paddingHorizontal: 8,
    },
    trialThenMuted: {
        color: 'rgba(255,255,255,0.45)',
        fontWeight: '500',
    },
    trialPickPlanLabel: {
        color: 'rgba(255,255,255,0.55)',
        fontSize: 12,
        fontWeight: '700',
        marginBottom: 8,
        alignSelf: 'stretch',
        textAlign: 'center',
    },
    trialStep2Footer: {
        paddingTop: 14,
        paddingHorizontal: PAYWALL_PAD,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: 'rgba(255,255,255,0.08)',
        paddingBottom: 4,
    },
    trialPriceSummary: {
        color: 'rgba(255,255,255,0.92)',
        fontSize: 15,
        fontWeight: '600',
        textAlign: 'center',
        lineHeight: 21,
        marginBottom: 16,
        paddingHorizontal: 8,
    },
    trialShowAllPlansHit: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    trialShowAllPlansText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        opacity: 0.92,
    },
    trialBlockTop: {},
    trialExplainTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    trialExplainTopSpacer: {
        flex: 1,
    },
    trialExplainCloseHit: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
    },
    trialHeroCard: {
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: 'rgba(212, 255, 0, 0.45)',
        backgroundColor: 'rgba(22, 22, 24, 0.98)',
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 8,
    },
    trialHeroKicker: {
        color: BRAND,
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 1,
        textAlign: 'center',
        marginBottom: 4,
    },
    trialHeroBig: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '900',
        textAlign: 'center',
        letterSpacing: -0.6,
        marginBottom: 4,
    },
    trialHeroThen: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
    },
    trialHeroThenMuted: {
        color: 'rgba(255,255,255,0.55)',
        fontWeight: '600',
    },
    trialHeroLegal: {
        marginTop: 14,
        color: 'rgba(255,255,255,0.42)',
        fontSize: 12,
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 17,
    },
    trialPickPlanTitle: {
        color: 'rgba(255,255,255,0.75)',
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 12,
        letterSpacing: -0.2,
    },
    trialPlanRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 8,
        marginBottom: 28,
    },
    trialPlanWrap: {
        flex: 1,
        minWidth: 0,
        paddingTop: 12,
        position: 'relative',
    },
    trialPlanSpacerBadge: {
        height: 22,
    },
    trialBadgeMejor: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 4,
        backgroundColor: BRAND,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    trialBadgeMejorTxt: {
        fontSize: 9,
        fontWeight: '900',
        color: '#000',
        letterSpacing: 0.2,
    },
    trialMiniCard: {
        borderRadius: 14,
        paddingTop: 18,
        paddingBottom: 12,
        paddingHorizontal: 8,
        backgroundColor: 'rgba(28,28,30,0.95)',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.18)',
        minHeight: 132,
        flex: 1,
        justifyContent: 'flex-start',
    },
    trialMiniCardSelected: {
        borderColor: BRAND,
        borderWidth: 2,
        backgroundColor: 'rgba(212, 255, 0, 0.08)',
    },
    trialMiniTier: {
        fontSize: 17,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 4,
        textAlign: 'center',
    },
    trialMiniMoney: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFF',
        textAlign: 'center',
    },
    trialMiniPeriod: {
        fontSize: 11,
        fontWeight: '500',
        color: 'rgba(255,255,255,0.5)',
        marginTop: 4,
        textAlign: 'center',
    },
    trialMiniPriceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        flexWrap: 'wrap',
    },
    trialMiniStrike: {
        fontSize: 13,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.35)',
        textDecorationLine: 'line-through',
    },
    trialMiniSub: {
        fontSize: 10,
        fontWeight: '500',
        color: 'rgba(255,255,255,0.45)',
        marginTop: 6,
        textAlign: 'center',
        lineHeight: 13,
    },
    trialTimelineVl: {
        paddingBottom: 8,
        width: '100%',
        alignSelf: 'center',
    },
    trialStepRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    trialStepLeft: {
        width: 48,
        alignItems: 'center',
    },
    trialDot: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    trialDotActive: {
        backgroundColor: '#FFFFFF',
    },
    trialDotMuted: {
        backgroundColor: '#2C2C2E',
    },
    trialConnector: {
        width: 2,
        height: 52,
        backgroundColor: 'rgba(255,255,255,0.14)',
        marginVertical: 4,
    },
    trialStepRight: {
        flex: 1,
        paddingLeft: 16,
        paddingBottom: 36,
    },
    trialStepLabel: {
        color: '#FFF',
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 8,
        letterSpacing: -0.2,
    },
    trialStepDesc: {
        color: 'rgba(255,255,255,0.70)',
        fontSize: 15,
        fontWeight: '500',
        lineHeight: 22,
    },
    trialCtaBtn: {
        backgroundColor: '#FFFFFF',
        width: '100%',
        paddingVertical: 16,
        borderRadius: 14,
        alignItems: 'center',
        marginBottom: 10,
    },
    trialCtaBtnText: {
        color: '#0A0A0A',
        fontSize: 17,
        fontWeight: '800',
    },
    // Shared Extras
    errorTitle: { color: '#FFF', fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
    errorSub: { color: 'rgba(255,255,255,0.55)', fontSize: 14, textAlign: 'center', marginBottom: 28, lineHeight: 20 },
    errorCloseBtn: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: 'rgba(212, 255, 0, 0.45)',
        borderRadius: 100,
        paddingVertical: 14,
        alignItems: 'center',
        width: '100%',
        maxWidth: 300,
        marginTop: 4,
    },
    errorCloseText: {
        color: BRAND,
        fontSize: 16,
        fontWeight: '800',
    },
});
