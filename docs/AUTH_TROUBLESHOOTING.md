# Solución de problemas: Inicio de sesión (Apple y Google)

## Apple Sign In: "Unacceptable audience in id_token: [com.manu.reply]"

**Causa:** El Client ID configurado en Supabase no coincide con el audience del token de Apple (tu bundle ID).

**Solución en Supabase Dashboard** → **Authentication** → **Providers** → **Apple**:

1. **Client ID (Services ID):** Pon exactamente `com.manu.reply` (tu bundle ID).
2. Para Sign in with Apple **nativo** en iOS, el Client ID debe ser el bundle ID, no un Services ID web.
3. Guarda los cambios.

Ver más en [APPLE_SIGNIN_CONFIG.md](./APPLE_SIGNIN_CONFIG.md).

---

## Google: "te redirige a Expo" o no vuelve a la app

**Causa:** El redirect después de OAuth podría estar usando una URL de Expo en lugar del scheme nativo.

**Solución:**

1. La app usa `influ-ai://auth/callback` como redirect fijo.
2. En **Supabase Dashboard** → **Authentication** → **URL Configuration** → **Redirect URLs**, añade:
   ```
   influ-ai://auth/callback
   influ-ai:///auth/callback
   ```
3. En **Google Cloud Console** → APIs & Services → Credentials → tu OAuth client:
   - Tipo "iOS" o "Web" según corresponda.
   - Para Supabase OAuth, Google redirige a Supabase primero; el redirect final lo controla Supabase. Asegúrate de que las Redirect URLs de Supabase estén bien.

**En TestFlight:** El build de producción usa `influ-ai://` y debería abrir la app correctamente. Si en desarrollo con `expo start` ves comportamientos raros, prueba en un build de TestFlight.

---

## Invalid Refresh Token

Si ves `Invalid Refresh Token: Refresh Token Not Found` al abrir la app:

- Es habitual cuando el token guardado ha expirado o fue revocado.
- Supabase cierra la sesión automáticamente y te manda al login.
- No requiere cambios de código; el flujo de auth maneja este caso.
