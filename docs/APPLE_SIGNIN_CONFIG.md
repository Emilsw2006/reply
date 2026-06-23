# Configurar Sign in with Apple en Supabase

## Error: "Unacceptable audience in id_token: [com.manu.reply]"

Este error indica que Supabase rechaza el token porque el **Client ID** configurado no coincide con el audience que Apple envía en el token (tu bundle ID `com.manu.reply`).

## Solución (paso a paso)

1. Entra en [Supabase Dashboard](https://supabase.com/dashboard) → tu proyecto.
2. **Authentication** → **Providers** → **Apple**.
3. Activa el proveedor Apple.
4. En **Client ID (Services ID)** escribe exactamente:
   ```
   com.manu.reply
   ```
   (tu bundle ID, el mismo que en `app.json` → `ios.bundleIdentifier`)

5. Para Sign in with Apple **nativo** en iOS no hace falta configurar:
   - Key ID, Team ID, Private Key (solo si usas OAuth web).
6. Guarda los cambios.

## Comprobar en Apple Developer

- En **Certificates, Identifiers & Profiles** → **Identifiers** → tu App ID (`com.manu.reply`).
- Activa **Sign in with Apple** como capability.
- Haz un nuevo build si cambias algo.

## Nota

Si tenías un Services ID (ej. `com.manu.reply.service`) para OAuth web, para el flujo nativo usa el bundle ID `com.manu.reply` como Client ID.
