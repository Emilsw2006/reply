# Configuración definitiva de pagos (RevenueCat + StoreKit)

Configuración oficial para enviar a Apple. Los **IDs de producto** deben coincidir exactamente entre RevenueCat, App Store Connect y StoreKit.

**Estado RevenueCat (verificado):** Products Reply_Mensual y reply_semanal activos, offering "default", entitlement "Reply App Premium", app com.manu.reply.

## IDs oficiales (Reply App)

| Product ID      | Créditos | Periodo   |
|-----------------|----------|-----------|
| `Reply_Mensual` | 600      | Mensual   |
| `reply_semanal` | 150      | Semanal   |

## Paso 1: RevenueCat Dashboard

1. Entra en [app.revenuecat.com](https://app.revenuecat.com) → tu proyecto
2. **Products** → Verifica que existan productos con alguno de los IDs anteriores (el que uses en App Store Connect)
3. **Entitlements** → Debe existir **"Reply App Premium"** (tal cual, el código lo usa así)
4. **Offerings** → Debe existir un offering (ej: "default") con **Packages** que referencien esos productos
5. Asegúrate de que el **bundle ID** de la app iOS sea `com.manu.reply`

## Paso 2: App Store Connect (producción / TestFlight)

1. En App Store Connect → tu app (com.manu.reply) → **Suscripciones in-app**
2. Crea productos con los IDs oficiales: **`Reply_Mensual`** y **`reply_semanal`**
3. Deben estar en estado "Ready to Submit"

## Paso 3: StoreKit Configuration (simulador)

El archivo `Reply.storekit` incluye los IDs oficiales `Reply_Mensual` y `reply_semanal` para pruebas en simulador.

## Checklist rápido

- [ ] RevenueCat: Products con IDs correctos
- [ ] RevenueCat: Entitlement "Reply App Premium"
- [ ] RevenueCat: Offering con packages
- [ ] RevenueCat: App iOS con bundle ID `com.manu.reply`
- [ ] StoreKit/App Store Connect: Productos con los mismos IDs

## MCP de RevenueCat

Si el MCP devuelve `403 - token expired`, reconecta o actualiza el token en la configuración de Cursor para poder usar las herramientas (list-projects, list-products, etc.) y verificar la configuración desde aquí.
