# Arreglar MCP de RevenueCat (403 - token expired)

El MCP de RevenueCat devuelve 403 porque falta el **API v2 Secret Key** en la configuración.

**La estructura ya está añadida** en `~/.cursor/mcp.json`. Solo falta que **reemplaces** `TU_REVENUECAT_API_V2_SECRET_KEY` por tu clave real.

## Pasos para arreglarlo

### 1. Obtener tu API v2 Secret Key

1. Entra en [app.revenuecat.com](https://app.revenuecat.com)
2. Selecciona tu proyecto
3. Ve a **Project settings** (engranaje) → **API Keys**
4. Crea una nueva **API v2 secret key** (o usa una existente con permisos de lectura)
5. Copia el valor (empieza por `sk_...`)

### 2. Editar la configuración del MCP

Abre el archivo de configuración de Cursor:

```bash
open ~/.cursor/mcp.json
```

O en Cursor: **Settings** → **MCP** → editar el archivo.

### 3. Añadir el header de Authorization

El bloque de RevenueCat debe quedar así (reemplaza `TU_API_V2_SECRET_KEY` por tu clave real):

```json
"revenuecat": {
  "url": "https://mcp.revenuecat.ai/mcp",
  "headers": {
    "Authorization": "Bearer TU_API_V2_SECRET_KEY"
  }
}
```

Ejemplo con una clave de ejemplo:
```json
"revenuecat": {
  "url": "https://mcp.revenuecat.ai/mcp",
  "headers": {
    "Authorization": "Bearer sk_abcdef123456..."
  }
}
```

### 4. Reiniciar Cursor

Cierra y vuelve a abrir Cursor para que cargue la nueva configuración.

---

## Nota de seguridad

No subas tu `mcp.json` a un repositorio público si contiene claves reales. El archivo está en `~/.cursor/mcp.json`, fuera del proyecto.
