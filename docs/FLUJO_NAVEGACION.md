# Flujo de navegación: Dónde va el usuario y por qué

## Resumen visual

```
                    ┌─────────────┐
                    │   App abierta │
                    └──────┬──────┘
                           │
              ¿Tiene sesión? │
                    ┌───────┴───────┐
                   NO              SÍ
                    │               │
                    ▼               ▼
            ┌──────────────┐  ¿Aceptó legal?
            │  Onboarding  │       │
            └──────┬───────┘  ┌────┴────┐
                   │         NO        SÍ
                   │          │         │
                   ▼          ▼         ▼
            ┌──────────┐ ┌─────────┐  ¿Vio onboarding?
            │   Auth   │ │ Pricing │      │
            └────┬─────┘ └────┬────┘  ┌──┴───┐
                 │            │      NO     SÍ
                 │            │       │      │
                 │            ▼       ▼      ▼
                 │     ┌──────────┐ Onboard  Tabs
                 │     │  Legal   │    │     (app)
                 └────►│ (términos)│   │      │
                       └────┬─────┘   │      │
                            │         │      │
                            └─────────┴──────┘
```

## Dónde va el usuario

### 1. Sin sesión
| Situación | Va a | Por qué |
|-----------|------|---------|
| Abre la app, no ha visto onboarding | `/onboarding` | Primera vez |
| Abre la app, ya vio onboarding | `/auth` | Debe iniciar sesión |
| Nunca puede ir a tabs, pricing ni settings | — | El layout redirige |

### 2. Con sesión, legal no aceptado
| Situación | Va a | Por qué |
|-----------|------|---------|
| Cualquier ruta salvo pricing/legal | `/pricing` | Debe pasar por pricing primero |
| En pricing, toca cerrar/volver | `/legal` | Aceptar términos |
| En legal, acepta | Layout redirige a tabs u onboarding | Según si vio onboarding |

### 3. Con sesión, legal aceptado
| Situación | Va a | Por qué |
|-----------|------|---------|
| Sale de auth o legal | `/(tabs)` o `/onboarding` | Entrar a la app |
| No ha visto onboarding | `/onboarding` | Completar onboarding |
| Ya vio onboarding | `/(tabs)` | App principal |
| Toca "Suscribirse" en Ajustes | `/pricing` | `router.push` manual |
| Sin créditos en crear influencer/motion/multishot | `/pricing` | Alert "Conseguir Créditos" |

### 4. Pantalla Pricing
| Condición | Ve | Por qué |
|-----------|-----|---------|
| `isPremium` = true (RevenueCat) | "Ya eres Premium" + Gestionar | Tiene entitlement activo |
| `isPremium` = false | Planes (Mensual/Semanal) + Suscribirse | No tiene suscripción |
| Al cerrar pricing | `/legal` si !hasAcceptedLegal, sino `/(tabs)` | handleDismiss |

### 5. Ajustes
| Condición | Botón | Acción |
|-----------|-------|--------|
| `subscribed` (isPremium) | "Gestionar" | Abre Apple manage subscriptions |
| `!subscribed` | "Suscribirse" | `router.push('/pricing')` |

## Cómo sabemos cuándo va a cada sitio

1. **`hasAcceptedLegal`** (store): Si aceptó términos → puede entrar a la app.
2. **`hasSeenOnboarding`** (store): Si completó onboarding → va a tabs en lugar de onboarding.
3. **`session`** (store): Si hay sesión de Supabase → usuario logueado.
4. **`isPremium`** (useSubscriptions): RevenueCat entitlement "Reply App Premium" activo → premium.

El `_layout.tsx` corre un `useEffect` que lee `segments`, `session`, `hasAcceptedLegal`, `hasSeenOnboarding` y hace `router.replace` según las reglas anteriores.

## Rutas que nunca se visitan "directamente" por navegación libre

- `/pricing` sin sesión: el layout redirige a onboarding o auth.
- `/(tabs)` sin legal: el layout impide llegar hasta tabs.
- `/legal` sin pasar antes por pricing: el flujo obliga pricing → legal.

---

## Con Expo Go vs sin Expo Go (build nativo)

### Cómo sabemos dónde corre la app

| Valor | Condición | Significado |
|-------|-----------|-------------|
| `Constants.appOwnership === 'expo'` | true | **Expo Go**: app abierta dentro del cliente Expo Go |
| `Constants.appOwnership !== 'expo'` | false | **Build nativo**: development build, EAS build o producción |

### Dónde corre la app (entornos)

| Entorno | Comando / Origen | `appOwnership` | RevenueCat | In‑App Purchases |
|---------|------------------|----------------|------------|------------------|
| **Expo Go** | `expo start` → abrir en Expo Go | `'expo'` | No se inicializa | No funciona |
| **Dev (simulador)** | `expo run:ios` | no `'expo'` | Sí | StoreKit (Reply.storekit) |
| **Dev (dispositivo)** | `expo run:ios` / EAS development | no `'expo'` | Sí | App Store Connect |
| **Preview** | `eas build --profile preview` | no `'expo'` | Sí | App Store Connect |
| **Producción** | `eas build --profile production` / App Store | no `'expo'` | Sí | App Store Connect |

### Por qué importa

1. **Expo Go** (`appOwnership === 'expo'`):
   - `react-native-purchases` no está disponible con todos los native modules.
   - No se configura RevenueCat.
   - No se hace `Purchases.logIn` tras login.
   - `useSubscriptions` devuelve `isPremium: false` y no intenta ofertas.
   - Pricing muestra: *"Prueba en un build nativo (no Expo Go)."*
   - Auth (Google/Apple) sí funciona; el redirect URI cambia (ej. `exp://.../--/auth/callback`).

2. **Sin Expo Go** (build nativo):
   - RevenueCat se inicializa con la API key.
   - Tras login se llama `Purchases.logIn(userId)`.
   - Suscripciones y compras funcionan.
   - Pricing muestra ofertas reales o mensaje de configuración si faltan productos.

### Nota sobre desarrollo

El proyecto usa `expo-dev-client`. Para probar pagos, usar:

- `expo run:ios` (simulador o dispositivo)
- o un build EAS (preview/production)

No se puede probar pagos en Expo Go.
