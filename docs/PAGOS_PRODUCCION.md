# Pagos en producción (App Store Connect + RevenueCat)

Configuración para enviar a Apple. Todo debe coincidir.

## IDs de producto (exactos)

| ID en App Store Connect | Créditos |
|-------------------------|----------|
| `Reply_Mensual`         | 600/mes  |
| `reply_semanal`         | 150/semana |

**Importante:** Mayúsculas/minúsculas importan. Deben ser idénticos en App Store Connect, RevenueCat y el código.

## Checklist App Store Connect

1. [appstoreconnect.apple.com](https://appstoreconnect.apple.com) → tu app (bundle `com.manu.reply`)
2. **Suscripciones in-app** → Crear productos con IDs exactos: `Reply_Mensual`, `reply_semanal`
3. Estado: **Ready to Submit**
4. **Acuerdos de pago** firmados

## RevenueCat (ya configurado)

- Products: Reply_Mensual, reply_semanal ✓
- Entitlement: Reply App Premium ✓
- Offering: default ✓
- Añade el **App Store Shared Secret** en RevenueCat → Project → Apps → Reply App (App Store) si no está

## Simulador (opcional)

Para probar sin dispositivo: Xcode → Edit Scheme → Run → Options → StoreKit Configuration → `Reply.storekit`

## Flujo

1. App solicita offerings a RevenueCat
2. RevenueCat devuelve paquetes que apuntan a Reply_Mensual / reply_semanal
3. StoreKit/App Store busca esos productos
4. Si existen en App Store Connect → se muestran. Si no → "no hay suscripciones"
