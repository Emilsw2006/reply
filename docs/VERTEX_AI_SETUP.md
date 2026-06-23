# Configuración para usar créditos de Google Cloud

La Edge Function `generate-gemini` usa **Gemini via Generative Language API** con una **API key creada en Google Cloud Console**.  
Cuando la cuota se agota (429/RESOURCE_EXHAUSTED), automáticamente hace **fallback a Vertex AI** si tienes configurada una cuenta de servicio, consumiendo tus créditos de GCP.

## Opción 1: Solo API key (límite gratuito)

Ya configurado. La key se crea en **Google Cloud Console**:

1. [Google Cloud Console](https://console.cloud.google.com) → tu proyecto
2. **APIs & Services** → **Library** → habilita **Generative Language API**
3. **APIs & Services** → **Credentials** → **Create credentials** → **API key**

Si alcanzas el límite, espera unos minutos o añade la Opción 2.

## Opción 2: Fallback a Vertex AI (créditos GCP)

Cuando la API de Gemini devuelve 429, la función intenta Vertex AI usando una **Service Account**.

### 1. Crear cuenta de servicio

1. [Google Cloud Console](https://console.cloud.google.com) → tu proyecto (ej. 1069028278925)
2. **IAM & Admin** → **Service Accounts** → **Create Service Account**
3. Nombre: `supabase-gemini` (o similar)
4. **Grant access** → Rol: **Vertex AI User**
5. **Done**

### 2. Crear y descargar la key

1. Haz clic en la cuenta creada → **Keys** → **Add Key** → **Create new key** → **JSON**
2. Se descargará un archivo `.json`

### 3. Configurar en Supabase

**Opción A - Script (recomendado):**
```bash
./scripts/add-vertex-secret.sh ~/Downloads/tu-proyecto-12345.json
```

**Opción B - Manual:**
```bash
supabase secrets set GCP_SERVICE_ACCOUNT_JSON="$(cat ruta/al/archivo.json)" --project-ref zejkwhqalqnlnqngcivb
```

### 4. Habilitar Vertex AI API

1. GCP Console → **APIs & Services** → **Library**
2. Busca **Vertex AI API** → **Enable**

## Comportamiento

- Sin `GCP_SERVICE_ACCOUNT_JSON`: usa solo Gemini API (API key). Si hay 429, falla.
- Con `GCP_SERVICE_ACCOUNT_JSON`: usa Gemini API primero; si 429, hace fallback automático a Vertex AI con tus créditos GCP.
