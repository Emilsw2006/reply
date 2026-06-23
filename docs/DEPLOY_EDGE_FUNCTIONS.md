# Desplegar Edge Functions de Supabase (OBLIGATORIO antes de enviar la app)

## Por qué es necesario

Las **Edge Functions** viven en los servidores de Supabase, no dentro de tu app. Cuando la app hace edición de fotos con IA, video Kling, etc., llama por internet a URLs como:

```
https://TU_PROYECTO.supabase.co/functions/v1/generate-gemini
https://TU_PROYECTO.supabase.co/functions/v1/generate-wavespeed-image
https://TU_PROYECTO.supabase.co/functions/v1/generate-wavespeed-motion
```

Si la Edge Function **no está desplegada**, la app devolverá error 404 o 500 y las funciones de IA no funcionarán.

**Debes desplegar las Edge Functions ANTES de enviar la app a TestFlight o App Store.**

---

## Paso 1: Instalar Supabase CLI y enlazar proyecto

```bash
# Instalar CLI
npm install -g supabase

# Login (abre el navegador)
supabase login

# Enlazar tu proyecto (si aún no está enlazado)
cd /ruta/a/tu/proyecto
supabase link --project-ref zejkwhqalqnlnqngcivb
```

El `project-ref` está en Supabase Dashboard → Project Settings → General.

---

## Paso 2: Configurar los Secrets

Las Edge Functions necesitan claves privadas. En **Supabase Dashboard**:

1. **Project Settings** → **Edge Functions** → **Secrets**
2. Añade (o verifica) estos secrets:

| Secret | Descripción |
|--------|-------------|
| `GOOGLE_CLOUD_API_KEY` | **API key creada en Google Cloud Console** para la **Generative Language API (Gemini)** |
| `WAVESPEED_API_KEY` | API key de Wavespeed (Kling) |
| `GCP_SERVICE_ACCOUNT_JSON` | *(Opcional)* JSON de cuenta de servicio para fallback a Vertex AI cuando Gemini da 429. Ver `docs/VERTEX_AI_SETUP.md` |
| `SUPABASE_URL` | Lo inyecta Supabase automáticamente |
| `SUPABASE_SERVICE_ROLE_KEY` | Lo inyecta Supabase automáticamente |

Los dos últimos ya existen si el proyecto está bien configurado. Solo añades los que falten.

### Crear `GOOGLE_CLOUD_API_KEY` (solo Google Cloud Console)

1. Ve a [Google Cloud Console](https://console.cloud.google.com) → selecciona tu proyecto
2. **APIs & Services** → **Library** → habilita **Generative Language API**
3. **APIs & Services** → **Credentials** → **Create credentials** → **API key**
4. (Recomendado) Restringe la key a la API **Generative Language API** y, si quieres, a IPs/HTTP referrers según tu uso

Esa key es la que va en `GOOGLE_CLOUD_API_KEY`. No necesitas AI Studio para esto.

---

## Paso 3: Desplegar TODAS las Edge Functions

Ejecuta estos comandos en la carpeta del proyecto:

```bash
# Desplegar todas las funciones que usa la app
supabase functions deploy generate-gemini
supabase functions deploy generate-wavespeed-image
supabase functions deploy generate-wavespeed-motion

# Opcional: las que usan webhooks/otros flujos
supabase functions deploy revenuecat-webhook
supabase functions deploy delete-user
supabase functions deploy generate-wavespeed-multishot
```

O todas de una vez:

```bash
supabase functions deploy
```

---

## Paso 4: Comprobar que están activas

1. Ve a **Supabase Dashboard** → **Edge Functions**
2. Deberías ver `generate-gemini`, `generate-wavespeed-image`, `generate-wavespeed-motion` con estado **Deployed**

Para probar manualmente (ejemplo con generate-gemini):

```bash
curl -X POST "https://zejkwhqalqnlnqngcivb.supabase.co/functions/v1/generate-gemini" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TU_JWT_USUARIO" \
  -d '{"type":"edit","prompt":"test","imageUrls":["https://..."]}'
```

(Sin JWT válido dará 401, pero confirma que la función responde y está activa.)

---

## Checklist antes de enviar la app a TestFlight / App Store

- [ ] **Supabase CLI** instalado y `supabase login` hecho
- [ ] **Proyecto enlazado** con `supabase link`
- [ ] **Secrets** configurados en Dashboard (GOOGLE_CLOUD_API_KEY, WAVESPEED_API_KEY, etc.)
- [ ] **Edge Functions desplegadas**: `supabase functions deploy` o una por una
- [ ] **EXPO_PUBLIC_SUPABASE_URL** en el build de producción apunta a tu proyecto (ej: `https://zejkwhqalqnlnqngcivb.supabase.co`)
- [ ] Probado en la app que la edición de imagen / video funciona antes de subir

---

## Comando rápido antes de cada release

Crea un script en `package.json`:

```json
"scripts": {
  "deploy:functions": "supabase functions deploy generate-gemini && supabase functions deploy generate-wavespeed-image && supabase functions deploy generate-wavespeed-motion"
}
```

Antes de enviar la app:

```bash
npm run deploy:functions
```

---

## Resumen

| Acción | Cuándo |
|--------|--------|
| Desplegar Edge Functions | Antes de subir la app a TestFlight/App Store |
| Configurar Secrets | Una vez (o cuando cambies claves) |
| Re-desplegar | Cada vez que cambies código de una Edge Function |

Las Edge Functions están **siempre activas** una vez desplegadas. No hay botón de "activar"; desplegar = activar.
