# Setup completo - Resumen

## ✅ Ya configurado

- **Edge Functions** desplegadas (generate-gemini, generate-wavespeed-image, generate-wavespeed-motion)
- **Secrets** en Supabase: GOOGLE_CLOUD_API_KEY, WAVESPEED_API_KEY
- **Prebuild** ejecutado (ios/ y android/ generados)
- **Bundle ID** iOS/Android: `com.manu.reply`

## ⚠️ Si pod install falló

Después de `npx expo prebuild --clean`, si ves error en `pod install`:

```bash
cd ios && pod install && cd ..
```

Luego ejecuta la app:

```bash
npx expo run:ios
```

## 🔑 Fallback Vertex AI (cuando Gemini da 429)

Para usar tus créditos de GCP cuando la API de Gemini alcanza el límite:

1. Crea una **Service Account** en [GCP Console](https://console.cloud.google.com/iam-admin/serviceaccounts) con rol **Vertex AI User**
2. Descarga la key JSON
3. Ejecuta: `./scripts/add-vertex-secret.sh ~/Downloads/tu-proyecto-xxxx.json`
4. Habilita **Vertex AI API** en tu proyecto GCP

Ver detalles: [VERTEX_AI_SETUP.md](./VERTEX_AI_SETUP.md)

## ✅ API key (Google Cloud Console)

La key `GOOGLE_CLOUD_API_KEY` se crea en **Google Cloud Console** (no hace falta AI Studio):

1. **APIs & Services** → **Library** → habilita **Generative Language API**
2. **APIs & Services** → **Credentials** → **Create credentials** → **API key**

## 📱 google-services.json (Android)

El archivo `google-services.json` en la raíz es un placeholder. Para producción Android, descárgalo desde [Firebase Console](https://console.firebase.google.com) → tu proyecto → Añadir app Android → package `com.manu.reply`.

## Comandos útiles

```bash
# Ejecutar en iOS
npx expo run:ios

# Desplegar Edge Functions antes de TestFlight
npm run deploy:functions

# Añadir Vertex fallback (cuando tengas el JSON)
./scripts/add-vertex-secret.sh /ruta/al/archivo.json
```
