import { useEffect, useRef, useState } from 'react';
import Purchases, { CustomerInfo, PurchasesPackage, PurchasesStoreProduct } from 'react-native-purchases';
import { supabase } from './supabase';
import { appendTopUpEvent } from './topUpHistory';
import { useStore } from './store';
import { BALANCE_TOP_UP_CENTS_BY_PRODUCT_ID, CREDITS, ENTITLEMENT_ID, PRODUCT_IDS, SUBSCRIPTION_OFFER_IDS } from './subscriptionConfig';
import { ensureRevenueCatConfigured } from './revenueCat';
import type { MonthlyPurchaseMode } from './subscriptionOffers';

function getCreditsForProductId(productId: string): number {
    if (!productId) return 0;
    const s = productId.toLowerCase();
    if (s.includes('mensual') || s.includes('monthly')) return CREDITS[PRODUCT_IDS.MONTHLY];
    if (s.includes('semanal') || s.includes('weekly')) return CREDITS[PRODUCT_IDS.WEEKLY];
    return 0;
}

async function addCredits(userId: string, amount: number): Promise<boolean> {
    if (!userId || amount <= 0) return false;
    const { error } = await supabase.rpc('add_credits', { user_uuid: userId, amount });
    if (error) {
        const { data } = await supabase.from('profiles').select('credits').eq('id', userId).maybeSingle();
        const newCredits = (data?.credits ?? 0) + amount;
        const u = useStore.getState().user;
        const { error: err } = await supabase.from('profiles').upsert({
            id: userId,
            email: u?.email ?? '',
            full_name: u?.full_name ?? '',
            credits: newCredits,
            tier: 'premium',
        }, { onConflict: 'id' });
        return !err;
    }
    return true;
}

/**
 * Actualitza el tier + opcionalment la subscription_source.
 * - `source = 'apple'` quan la subscripció ve via App Store / RevenueCat.
 * - `source = null` per esborrar (es cancel·la o queda free).
 * - `source = undefined` (default) per NO tocar el camp (mantenir el que hi hagi, p. ex. 'web').
 */
async function setTier(
    userId: string,
    tier: 'premium' | 'free',
    source?: 'apple' | 'web' | null
) {
    const update: { tier: 'premium' | 'free'; subscription_source?: string | null } = { tier };
    if (source !== undefined) update.subscription_source = source;
    await supabase.from('profiles').update(update).eq('id', userId);
}

function getEntitlement(info: CustomerInfo) {
    return info.entitlements.active[ENTITLEMENT_ID] ?? null;
}

/** Resultado de suscripción (StoreKit / RevenueCat): éxito, usuario canceló el sheet, o fallo. */
export type PurchaseResult = 'success' | 'cancelled' | 'failed';

function isUserCancelled(e: unknown): boolean {
    return !!(e && typeof e === 'object' && (e as { userCancelled?: boolean }).userCancelled);
}

export function useSubscriptions() {
    const [isPremium, setIsPremium] = useState(false);
    const [loading, setLoading] = useState(true);
    const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
    const user = useStore((s) => s.user);
    const fetchUser = useStore((s) => s.fetchUser);

    useEffect(() => {
        if (!user?.id) return;
        if (!ensureRevenueCatConfigured()) return;
        Purchases.logIn(user.id).catch(() => {});
    }, [user?.id]);

    useEffect(() => {
        if (!ensureRevenueCatConfigured()) {
            setLoading(false);
            return;
        }

        let unsub: (() => void) | undefined;

        const syncState = async (info: CustomerInfo) => {
            const ent = getEntitlement(info);
            const rcPremium = !!ent;
            setCustomerInfo(info);

            const uid = useStore.getState().user?.id;

            // Llegir l'estat REAL de la BD (no la cache stale del store) per decidir si resetejar.
            let dbTier: string | null = null;
            let dbSource: string | null = null;
            if (uid) {
                const { data: prof } = await supabase
                    .from('profiles')
                    .select('tier, subscription_source')
                    .eq('id', uid)
                    .single();
                dbTier = prof?.tier ?? null;
                dbSource = (prof?.subscription_source ?? '').toLowerCase() || null;
            }

            // Subscriptor manual/web: tier premium a la BD i source 'web' → MAI es downgrada.
            const isWebSubscriber = dbSource === 'web';
            const isManualPremium = dbTier === 'premium';
            const premium = rcPremium || isManualPremium || isWebSubscriber;

            setIsPremium(premium);

            if (uid) {
                if (rcPremium) {
                    // RevenueCat ens diu que té entitlement actiu → ve d'App Store.
                    await setTier(uid, 'premium', 'apple');
                } else if (!isManualPremium && !isWebSubscriber) {
                    // Cap font activa (ni RC, ni manual, ni web): tornem a free i netegem el source.
                    await setTier(uid, 'free', null);
                }
                // Si és web/manual premium → NO toquem res.
                await fetchUser();

                if (premium) {
                    const credits = useStore.getState().user?.credits ?? 0;
                    if (credits === 0) {
                        const productId = ent?.productIdentifier ?? '';
                        const amt = getCreditsForProductId(productId) || CREDITS[PRODUCT_IDS.MONTHLY];
                        if (amt > 0) await addCredits(uid, amt);
                        await fetchUser();
                    }
                }
            }
        };

        const init = async () => {
            try {
                const info = await Purchases.getCustomerInfo();
                await syncState(info);
            } catch {
                setIsPremium(false);
            } finally {
                setLoading(false);
                unsub = Purchases.addCustomerInfoUpdateListener(syncState) as any;
            }
        };

        init();
        return () => unsub?.();
    }, [user?.id]);

    useEffect(() => {
        if (user?.tier === 'premium' && !isPremium) {
            setIsPremium(true);
        }
    }, [user?.tier, isPremium]);

    const purchasePackage = async (
        pkg: PurchasesPackage,
        options?: { discountId?: string; monthlyMode?: MonthlyPurchaseMode },
    ): Promise<PurchaseResult> => {
        try {
            if (!ensureRevenueCatConfigured()) return 'failed';
            const monthlyMode = options?.monthlyMode ?? 'standard';
            let discountId = options?.discountId;

            if (monthlyMode === 'free_trial') {
                // discountId el passa qui invoca (ANNUAL_FREE_TRIAL per a la pantalla de prueba gratis).
            }

            let result;
            // Per intent de compra amb descompte promocional (firmat per servidor).
            // Si NO es pot resoldre el promo offer, fem fallback a `purchasePackage` normal:
            // StoreKit aplicarà automàticament l'introductory price (preu de benvinguda)
            // als usuaris nous elegibles, així que el preu de 3,99€ sortirà igual.
            const tryPromotional = !!discountId && Array.isArray(pkg.product.discounts);
            if (tryPromotional) {
                const discountObj = pkg.product.discounts!.find((d) => d.identifier === discountId);
                if (discountObj) {
                    try {
                        const promoOffer = await Purchases.getPromotionalOffer(pkg.product, discountObj);
                        if (promoOffer) {
                            result = await Purchases.purchaseDiscountedPackage(pkg, promoOffer);
                        } else {
                            console.warn('[Subscriptions] Promo offer null, fallback to purchasePackage');
                            result = await Purchases.purchasePackage(pkg);
                        }
                    } catch (offerErr: unknown) {
                        if (isUserCancelled(offerErr)) throw offerErr;
                        console.warn('[Subscriptions] Promo offer error, fallback to purchasePackage:', offerErr);
                        result = await Purchases.purchasePackage(pkg);
                    }
                } else {
                    // El descompte no està registrat al producte; fem fallback per que igual
                    // s'apliqui l'introductory price si l'usuari és elegible.
                    console.warn('[Subscriptions] Discount not on product, fallback:', discountId);
                    result = await Purchases.purchasePackage(pkg);
                }
            } else {
                result = await Purchases.purchasePackage(pkg);
            }
            const { customerInfo: info } = result;
            const ent = getEntitlement(info);
            const premium = !!ent;
            setIsPremium(premium);

            if (premium) {
                let uid = useStore.getState().user?.id;
                if (!uid) await new Promise(r => setTimeout(r, 1500));
                uid = useStore.getState().user?.id;
                if (uid) {
                    const productId = ent?.productIdentifier ?? (pkg.product as any)?.productIdentifier ?? '';
                    const amt = getCreditsForProductId(productId) || CREDITS[PRODUCT_IDS.MONTHLY];
                    if (amt > 0) await addCredits(uid, amt);
                    await setTier(uid, 'premium', 'apple');
                    await fetchUser();
                }
            }
            return premium ? 'success' : 'failed';
        } catch (e: unknown) {
            if (isUserCancelled(e)) return 'cancelled';
            console.warn('[Subscriptions] Purchase error:', e);
            return 'failed';
        }
    };

    const purchaseStoreProduct = async (product: PurchasesStoreProduct): Promise<PurchaseResult> => {
        try {
            if (!ensureRevenueCatConfigured()) return 'failed';
            const { customerInfo: info } = await Purchases.purchaseStoreProduct(product);
            const ent = getEntitlement(info);
            const premium = !!ent;
            setIsPremium(premium);

            if (premium) {
                let uid = useStore.getState().user?.id;
                if (!uid) await new Promise(r => setTimeout(r, 1500));
                uid = useStore.getState().user?.id;
                if (uid) {
                    const productId = ent?.productIdentifier ?? product.identifier ?? '';
                    const amt = getCreditsForProductId(productId) || CREDITS[PRODUCT_IDS.MONTHLY];
                    if (amt > 0) await addCredits(uid, amt);
                    await setTier(uid, 'premium', 'apple');
                    await fetchUser();
                }
            }
            return premium ? 'success' : 'failed';
        } catch (e: unknown) {
            if (isUserCancelled(e)) return 'cancelled';
            console.warn('[Subscriptions] Purchase error:', e);
            return 'failed';
        }
    };

    const restorePurchases = async (): Promise<boolean> => {
        try {
            if (!ensureRevenueCatConfigured()) {
                // RevenueCat no configurat: si l'usuari ja és premium via web, ho tractem com a restore OK.
                const currentTier = useStore.getState().user?.tier;
                if (currentTier === 'premium') {
                    setIsPremium(true);
                    return true;
                }
                return false;
            }
            const info = await Purchases.restorePurchases();
            const ent = getEntitlement(info);
            const applePremium = !!ent;

            const uid = useStore.getState().user?.id;
            const currentTier = useStore.getState().user?.tier;
            // Si Apple no retorna res però l'usuari ja consta premium a Supabase (subscripció web),
            // ho considerem "restore amb èxit" — l'usuari ja té accés complet.
            const webPremium = !applePremium && currentTier === 'premium';
            const premium = applePremium || webPremium;
            setIsPremium(premium);

            if (uid) {
                if (applePremium) {
                    await setTier(uid, 'premium', 'apple');
                } else if (!webPremium) {
                    await setTier(uid, 'free', null);
                }
                // Si webPremium: NO toquem (manté tier='premium' i subscription_source='web').
                await fetchUser();
                if (applePremium) {
                    const credits = useStore.getState().user?.credits ?? 0;
                    if (credits === 0) {
                        const amt = getCreditsForProductId(ent?.productIdentifier ?? '') || CREDITS[PRODUCT_IDS.MONTHLY];
                        if (amt > 0) await addCredits(uid, amt);
                        await fetchUser();
                    }
                }
            }
            return premium;
        } catch (e) {
            console.warn('[Subscriptions] restorePurchases:', e);
            return false;
        }
    };

    /** Compra consumible de saldo (céntimos USD según `BALANCE_TOP_UP_CENTS_BY_PRODUCT_ID`). */
    const purchaseBalanceTopUp = async (
        productIdOrProduct: string | PurchasesStoreProduct
    ): Promise<'ok' | 'cancelled' | 'fail'> => {
        const product =
            typeof productIdOrProduct === 'string'
                ? (ensureRevenueCatConfigured() ? (await Purchases.getProducts([productIdOrProduct]))[0] : null)
                : productIdOrProduct;
        const pid = product?.identifier ?? '';
        const cents = BALANCE_TOP_UP_CENTS_BY_PRODUCT_ID[pid];
        if (!product || !cents || cents <= 0) {
            console.warn('[Subscriptions] Producto de saldo no configurado o no encontrado:', pid);
            return 'fail';
        }
        try {
            if (!ensureRevenueCatConfigured()) return 'fail';
            await Purchases.purchaseStoreProduct(product);
            const uid = useStore.getState().user?.id;
            if (uid) {
                await addCredits(uid, cents);
                await appendTopUpEvent(uid, cents);
                await fetchUser();
            }
            return 'ok';
        } catch (e: any) {
            if (e?.userCancelled) return 'cancelled';
            console.warn('[Subscriptions] Error compra saldo:', e);
            return 'fail';
        }
    };

    return { isPremium, loading, customerInfo, purchasePackage, purchaseStoreProduct, restorePurchases, purchaseBalanceTopUp };
}
