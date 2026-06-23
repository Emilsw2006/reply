import type { PurchasesPackage, PurchasesStoreProduct } from 'react-native-purchases';
import { formatAppPaywallSubscriptionAmount } from './appCurrencyDisplay';
import type { AppCurrencyDisplay } from './currencyDisplayTypes';
import { SUBSCRIPTION_USD } from './monetization';

export type MonthlyPriceLabels = {
    primary: string;
};

/** Trial gratuito: solo intro con precio 0 (StoreKit / ASC). */
export function hasFreeTrialIntro(product: PurchasesStoreProduct | null): boolean {
    const intro = product?.introPrice;
    if (!intro) return false;
    return intro.price === 0;
}

export function getMonthlyPlanPriceLabels(
    pkg: PurchasesPackage | null,
    currencyDisplay: AppCurrencyDisplay,
): MonthlyPriceLabels {
    // Sempre mostrem el preu hardcoded (5,99) per garantir consistència
    // entre simulador, TestFlight i producció, independentment del que retorni RevenueCat.
    const regular = formatAppPaywallSubscriptionAmount(SUBSCRIPTION_USD.monthlyRegular, currencyDisplay);
    return { primary: regular };
}

export function getAnnualPlanPriceLabel(
    pkg: PurchasesPackage | null,
    currencyDisplay: AppCurrencyDisplay,
): string {
    // Sempre mostrem el preu hardcoded (39,99) per la mateixa raó.
    return formatAppPaywallSubscriptionAmount(SUBSCRIPTION_USD.annual, currencyDisplay);
}

export type MonthlyPurchaseMode = 'free_trial' | 'standard';
