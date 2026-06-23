s# Guía: Probar suscripciones con TestFlight

## ⚠️ Antes de todo: desplegar Edge Functions

Para que la app funcione (edición de imagen, video Kling, etc.), **debes desplegar las Edge Functions de Supabase**. Si no, la IA fallará en producción.

```bash
npm run deploy:functions
```

O ver la guía completa: [DEPLOY_EDGE_FUNCTIONS.md](./DEPLOY_EDGE_FUNCTIONS.md)

---

## Requisitos previos
- Cuenta de Apple Developer (99€/año)
- App configurada en App Store Connect (bundle ID: com.manu.reply)
- Productos de suscripción en App Store Connect con IDs **exactos**:
  - `Reply_Mensual` (600 créditos/mes)
  - `reply_semanal` (150 créditos/semana)
- Los mismos IDs deben estar en [RevenueCat](https://app.revenuecat.com) (ya configurados)

## Paso 1: Crear build para TestFlight

### Opción A: Con EAS Build (recomendado)
```bash
# Instalar EAS CLI si no lo tienes
npm install -g eas-cli

# Login en Expo
eas login

# Crear build de producción para iOS
eas build --platform ios --profile production
```

### Opción B: Con Xcode
1. Abre el proyecto: `xed ios`
2. Selecciona **Any iOS Device** como destino (no simulador)
3. **Product** → **Archive**
4. Cuando termine: **Distribute App** → **App Store Connect** → **Upload**

## Paso 2: En App Store Connect
1. Ve a [appstoreconnect.apple.com](https://appstoreconnect.apple.com)
2. **Mis apps** → tu app (Reply/INFLU AI)
3. La build aparecerá en **TestFlight** en unos minutos
4. Si pide "Missing Compliance" → responde las preguntas de exportación

## Paso 3: Añadir testers
1. En TestFlight → **Testadores internos** (hasta 100, mismo equipo) o **Testadores externos** (requiere revisión de Apple la primera vez)
2. Añade emails de los testers
3. Ellos recibirán un correo con el enlace para instalar TestFlight

## Paso 4: Probar compras
1. El tester instala **TestFlight** desde la App Store
2. Abre el enlace de invitación y instala tu app
3. **Importante:** En el iPhone, ve a **Ajustes → App Store → Cuenta de prueba (Sandbox)** e inicia sesión con una cuenta de prueba creada en App Store Connect → Usuarios y acceso → Sandbox → Testadores
4. Abre tu app y prueba la compra/suscripción
5. Las compras en Sandbox no cobran dinero real

## Cuentas Sandbox
- Crea testers en: App Store Connect → **Usuarios y acceso** → **Sandbox** → **Testadores**
- Usa un email ficticio (ej: tester@reply.com) - no necesita existir
- La contraseña la defines tú al crear el tester
- Esa cuenta solo sirve para probar compras, no para iCloud ni nada más
