# Prompt para Claude Code / Antigravity – Proteger API keys y sanitizar inputs

**Copia este prompt completo y pégalo en Antigravity (Claude Code) para que implemente los cambios.**

---

## TAREA

Proteger las API keys de la app Reply (Expo/React Native) y sanitizar inputs en Edge Functions. Actualmente las keys están expuestas en el bundle del cliente y hay keys hardcodeadas en archivos de debug/test.

## CONTEXTO

- **App**: Expo/React Native que genera imágenes y vídeos con Wavespeed, RunPod y Gemini/Vertex.
- **Problema 1**: Variables `EXPO_PUBLIC_*` se incrustan en el JS al compilar; cualquiera puede extraerlas.
- **Problema 2**: Archivos `debug_*.js`, `test_*.js` tienen API keys en texto plano.
- **Problema 3**: Falta validación/sanitización de inputs en Edge Functions.

## ACCIONES REQUERIDAS

### 1. Crear Edge Functions en `supabase/functions/`

Crear **3 Edge Functions** que reciban datos del cliente y llamen a las APIs externas usando keys desde `Deno.env.get()`.

#### A) `generate-multishot/index.ts`

- **Input** (body JSON): `{ imageUrl: string, userId?: string }`
- **Auth**: Requerir `Authorization: Bearer <JWT>` (usuario autenticado).
- **Validación**: `imageUrl` debe ser URL válida (http/https), max 2048 chars. `userId` max 128 chars.
- **Lógica**: Llamar a `https://api.wavespeed.ai/api/v3/kwaivgi/kling-v1/ai-multi-shot` con `Authorization: Bearer ${Deno.env.get('WAVESPEED_API_KEY')}`. Hacer polling hasta completar. Devolver outputs.
- **Créditos**: Verificar que el usuario tenga créditos suficientes (4) antes de llamar. Descontar tras éxito.

#### B) `generate-motion/index.ts`

- **Input**: `{ imageUrl: string, videoUrl: string, prompt?: string, characterOrientation?: 'image'|'video' }`
- **Auth**: JWT requerido.
- **Validación**: URLs válidas, max 2048 chars cada una. `prompt` max 500 chars. `characterOrientation` solo 'image' o 'video'.
- **Lógica**: Llamar a Wavespeed Kling motion-control (`https://api.wavespeed.ai/api/v3/kwaivgi/kling-v2.6-std/motion-control`) con `WAVESPEED_API_KEY`. Polling. Devolver URL del vídeo.
- **Créditos**: Verificar según cost (inputData.cost o calcular por duración). Descontar tras éxito.

#### C) `edit-image/index.ts`

- **Input**: `{ type: 'flux'|'gemini_multi', imageUris: string[], prompt: string, userId?: string }`  
  Para `flux`: 1 imagen. Para `gemini_multi`: 2+ imágenes.
- **Auth**: JWT requerido.
- **Validación**: `imageUris` array de URLs, max 5 elementos, cada URL max 2048 chars. `prompt` max 2000 chars.
- **Lógica**:
  - Si `type === 'flux'`: llamar a Flux Dev (`https://api.wavespeed.ai/api/v3/wavespeed-ai/flux-dev`) o Flux Schnell para generación.
  - Si `type === 'gemini_multi'`: llamar a `https://api.wavespeed.ai/api/v3/google/gemini-2.5-flash-image/edit`.
- **Créditos**: 1 para flux/single, 2 para gemini_multi. Verificar y descontar.

#### D) `generate-image/index.ts` (opcional, para Flux/Gemini/Vertex)

- **Input**: `{ provider: 'flux'|'gemini'|'vertex', prompt: string }`
- **Validación**: `prompt` max 2000 chars.
- **Lógica**: Según provider, llamar a la API correspondiente con la key desde env.

### 2. Modificar la app para usar Edge Functions

En lugar de llamar directamente a Wavespeed/RunPod/Gemini desde el cliente:

- **`lib/wavespeed.ts`**: Reemplazar cada `fetch` directo por `supabase.functions.invoke('generate-multishot'|'generate-motion'|'edit-image'|'generate-image', { body: {...} })`. Pasar el JWT del usuario en la llamada (Supabase lo añade automáticamente si usas `supabase.auth.getSession()`).
- **`lib/runpod.ts`**: Si aún se usa RunPod para motion, crear Edge Function `runpod-motion` o integrar en `generate-motion` (actualmente la app usa Wavespeed Kling para motion).
- **`lib/gemini.ts`**, **`lib/vertex.ts`**: Si se usan para generación desde el cliente, mover a Edge Functions.

**Importante**: La app debe seguir subiendo imágenes locales a Supabase Storage antes de llamar a las Edge Functions (eso ya lo hace `uploadFile`). Las Edge Functions reciben URLs públicas.

### 3. Configurar secrets en Supabase

Añadir en Supabase Dashboard → Project Settings → Edge Functions → Secrets (o vía CLI):

- `WAVESPEED_API_KEY`
- `RUNPOD_API_KEY` (si se usa RunPod)
- `GOOGLE_CLOUD_API_KEY` o `GEMINI_API_KEY` (para Gemini/Vertex)

### 4. Eliminar variables públicas del cliente

En `.env` y `.env.example`, **quitar** (o dejar vacías y documentar que ya no se usan):

- `EXPO_PUBLIC_WAVESPEED_API_KEY`
- `EXPO_PUBLIC_RUNPOD_API_KEY`
- `EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY`

### 5. Sanitización en Edge Functions existentes

- **`revenuecat-webhook`**: Validar que `event` exista, `event.type` sea string válido (INITIAL_PURCHASE, RENEWAL, PRODUCT_CHANGE, EXPIRATION, CANCELLATION), `event.app_user_id` max 256 chars (UUID), `event.product_id` max 128 chars. Rechazar JSON malformado con 400.
- **`delete-user`**: Ya está bien (usa solo JWT, no body). Opcional: validar que no se envíe body con userId para evitar confusión.

### 6. Archivos debug/test

- **Opción A**: Añadir a `.gitignore`: `debug_*.js`, `test_*.js`, `diagnose_api.js`, `list_models.js`, `test_models.js`, `test_nano.js`.
- **Opción B**: Reemplazar todas las API keys hardcodeadas por `process.env.GOOGLE_API_KEY` / `process.env.WAVESPEED_API_KEY` etc., y lanzar error si no están definidas. Así no hay keys en el código.

## ESTRUCTURA DE RESPUESTA DE EDGE FUNCTION

Todas las Edge Functions deben:

1. Verificar `Authorization: Bearer <token>` y extraer usuario.
2. Validar y sanitizar todos los inputs.
3. Verificar créditos del usuario (usar RPC `add_credits` con valor negativo o función `deduct_credits` si existe).
4. Llamar a la API externa con la key desde `Deno.env.get('KEY')`.
5. Devolver `{ data: ... }` en éxito, `{ error: string }` en error con status 400/500.

## ARCHIVOS CLAVE

- `lib/wavespeed.ts` – generateMultishot, generateMotionWithWavespeed, editImageWithWavespeed, editMultiImageWithWavespeed, generateImageWithWavespeed
- `lib/runpod.ts` – generateMotion, checkStatus (RunPod; la app usa Wavespeed Kling para motion en la mayoría de flujos)
- `lib/gemini.ts` – generateImageWithGemini, editImageWithGemini
- `lib/vertex.ts` – generateImageWithVertex, editImageWithVertex
- `app/generating.tsx` – orquesta las llamadas según `type`
- `supabase/functions/revenuecat-webhook/index.ts`
- `supabase/functions/delete-user/index.ts`

## NOTAS

- El workflow de RunPod (`assets/motion_workflow.json`) se usa en `generateMotion` de runpod.ts. Si se crea Edge Function para RunPod, incluir ese JSON en la función o leerlo desde un asset.
- La app ya sube archivos a Supabase con `uploadFile` en `lib/store.ts`. Las Edge Functions reciben URLs públicas.
- Para polling largo (Kling puede tardar 10 min), la Edge Function puede hacer el polling internamente y devolver cuando termine, o devolver un jobId y que el cliente haga polling a otra Edge Function `check-motion-status`. La opción más simple es que la Edge Function haga el polling (con timeout adecuado).

---

**Al terminar**, la app no debe contener ninguna API key en el bundle del cliente. Todas las llamadas a Wavespeed, RunPod, Gemini y Vertex deben pasar por Edge Functions.
