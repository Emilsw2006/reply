# Configurar suscripciones: StoreKit + RevenueCat

Cuando ves **"Suscripciones no disponibles"** o **"No hay planes disponibles"**, suele deberse a que los productos no están configurados para el entorno en el que pruebas.

## Cómo probar suscripciones ahora

### En simulador (StoreKit)

1. **Ejecuta desde Xcode** (más fiable que terminal para StoreKit):
   ```bash
   xed ios
   # o: open ios/INFLUAI.xcworkspace
   ```
   - En Xcode: **Product** → **Scheme** → **INFLUAI** (asegúrate de que está seleccionado)
   - **Product** → **Run** (⌘R) o botón ▶

   Si prefieres terminal: `npx expo run:ios` (a veces StoreKit no se aplica bien).

2. **StoreKit ya está configurado** en el scheme `INFLUAI`. Si algo falla, verifica:
   ```bash
   xed ios
   ```
   - **Product** → **Scheme** → **Edit Scheme...** (⌘<)
   - **Run** → pestaña **Options**
   - **StoreKit Configuration** debe ser `Reply.storekit`. Si dice "None", elígelo manualmente.

3. **Llega a Pricing**: inicia sesión → acepta legal → ve a Ajustes → Suscribirse, o usa el flujo que te lleve a `/pricing`.

### En dispositivo físico

En iPhone real se usan productos de **App Store Connect**, no el `.storekit`. Los IDs `Reply_Mensual` y `reply_semanal` deben existir en App Store Connect y estar en "Ready to Submit".

---

## Con `npx expo run:ios`

### En simulador

En el simulador **no** se usan productos de App Store Connect. Se usa el **StoreKit Configuration** (`Reply.storekit`) ya asignado al scheme.

Si sigue fallando:

1. **Abrir Xcode y verificar StoreKit**
   ```bash
   xed ios
   ```
   - **Product** → **Scheme** → **Edit Scheme...** (o ⌘<)
   - Selecciona **Run** en la columna izquierda
   - Pestaña **Options**
   - En **StoreKit Configuration** debe aparecer `Reply.storekit`. Si dice "None", selecciónalo manualmente.
   - **Close**

2. **Clean y ejecutar**
   - **Product** → **Clean Build Folder** (⇧⌘K)
   - Luego: `npx expo run:ios` o Play (▶) desde Xcode

---

### En dispositivo físico

En un iPhone real con `npx expo run:ios`:

- Se usan productos reales de **App Store Connect** (o Sandbox si tienes cuenta de pruebas).
- Los productos deben estar creados y en estado "Ready to Submit".
- Los IDs del `.storekit` (`Reply_Mensual`, `reply_semanal`) deben coincidir con App Store Connect.
- Si usas otros IDs (p. ej. `Reply_Mensual`), configura los mismos en RevenueCat.

---

## RevenueCat: productos, entitlement y offering

**Importante:** Incluso con StoreKit configurado, los planes los sirve RevenueCat. Si no tienes offerings en el dashboard, verás "No hay planes disponibles". Configura RevenueCat antes de probar.

### 1. Productos

- Entra en [RevenueCat Dashboard](https://app.revenuecat.com) → tu proyecto → **Products**.
- Asegúrate de tener productos con los IDs que usas:
  - `com.manu.reply.monthly` (o el que uses)
  - `com.manu.reply.weekly`
- Si usas otros IDs en App Store Connect (p. ej. `Reply_Mensual`), créalos también en RevenueCat con esos IDs.

### 2. Entitlement

- **Entitlements** → el entitlement debe llamarse **Reply App Premium** (como usa el código).
- Asocia el producto al entitlement.

### 3. Offering

- **Offerings** → debe existir un offering (p. ej. `default`).
- Dentro, crea paquetes que referencien los productos del paso 1.
- Asigna esos paquetes al entitlement **Reply App Premium**.

---

## Comprobar IDs de producto

Tu código reconoce estos patrones para créditos:

| Patrón         | Créditos |
|----------------|----------|
| monthly, mensual, rc_monthly | 600 |
| weekly, semanal, rc_weekly   | 150 |

Ejemplos de IDs compatibles:  
`com.manu.reply.monthly`, `Reply_Mensual`, `rc_monthly` (mensual)  
`com.manu.reply.weekly`, `reply_semanal`, `rc_weekly` (semanal)

---

## Resumen rápido

| Dónde pruebas    | Qué necesitas                                  |
|------------------|------------------------------------------------|
| Simulador        | StoreKit Configuration activo en el scheme   |
| iPhone real      | Productos en App Store Connect + Sandbox      |
| Ambos            | RevenueCat: productos, entitlement y offering correctos |

---

## Error: "None of the products could be fetched from StoreKit Configuration"

1. **Ejecuta desde Xcode** (no desde terminal): abre `ios/INFLUAI.xcworkspace` y pulsa ▶.
2. **Edit Scheme** → **Run** → **Options** → **StoreKit Configuration** = `Reply.storekit`.
3. **Clean Build**: Product → Clean Build Folder (⇧⌘K), luego Run.
4. Más info: https://rev.cat/why-are-offerings-empty
