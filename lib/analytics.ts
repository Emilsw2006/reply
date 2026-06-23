/**
 * Firebase Analytics - eventos de onboarding y navegación.
 * Solo funciona en development build con Firebase configurado.
 */

type AnalyticsEvent = 
  | { name: 'onboarding_step_viewed'; params: { step_id: string; step_index: number } }
  | { name: 'onboarding_completed'; params?: Record<string, string> }
  | { name: 'onboarding_skipped'; params?: Record<string, string> }
  | { name: 'screen_view'; params: { screen_name: string } };

let analyticsModule: typeof import('@react-native-firebase/analytics') | null = null;

async function getAnalytics() {
  if (analyticsModule) return analyticsModule.default;
  try {
    const mod = require('@react-native-firebase/analytics') as typeof import('@react-native-firebase/analytics');
    analyticsModule = mod;
    return mod.default;
  } catch {
    return null;
  }
}

export async function logEvent(event: AnalyticsEvent): Promise<void> {
  try {
    const analytics = await getAnalytics();
    if (!analytics) return;

    if (event.name === 'onboarding_step_viewed') {
      await analytics().logEvent('onboarding_step_viewed', {
        step_id: event.params.step_id,
        step_index: event.params.step_index,
      });
    } else if (event.name === 'onboarding_completed') {
      await analytics().logEvent('onboarding_completed', event.params ?? {});
    } else if (event.name === 'onboarding_skipped') {
      await analytics().logEvent('onboarding_skipped', event.params ?? {});
    } else if (event.name === 'screen_view') {
      await analytics().logScreenView({
        screen_name: event.params.screen_name,
        screen_class: event.params.screen_name,
      });
    }
  } catch (_) {
    // Firebase no disponible (Expo Go, etc.)
  }
}
