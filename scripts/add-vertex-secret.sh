#!/bin/bash
# Añade GCP_SERVICE_ACCOUNT_JSON a Supabase para fallback a Vertex AI cuando Gemini API da 429.
# Uso: ./scripts/add-vertex-secret.sh /ruta/al/archivo-service-account.json

set -e
JSON_PATH="${1:-}"

if [ -z "$JSON_PATH" ] || [ ! -f "$JSON_PATH" ]; then
  echo "Uso: $0 /ruta/al/archivo-service-account.json"
  echo ""
  echo "Crea la Service Account en:"
  echo "  https://console.cloud.google.com/iam-admin/serviceaccounts"
  echo "  - Rol: Vertex AI User"
  echo "  - Keys → Add Key → JSON"
  exit 1
fi

echo "Añadiendo GCP_SERVICE_ACCOUNT_JSON desde $JSON_PATH..."
supabase secrets set GCP_SERVICE_ACCOUNT_JSON="$(cat "$JSON_PATH")" --project-ref zejkwhqalqnlnqngcivb

echo "✅ Secret configurado. La Edge Function hará fallback a Vertex AI cuando Gemini dé 429."
