# Configuración de Auth en Supabase

## Recuperar contraseña (Reset Password)

Supabase Auth ya incluye el flujo de recuperación de contraseña. No hace falta crear nada adicional.

### 1. URL de redirección

En **Supabase Dashboard** → **Authentication** → **URL Configuration** → **Redirect URLs**:

**Añade estas URLs** (la app usa `influ-ai:///auth/callback` con tres barras):

| URL | Nota |
|-----|------|
| `influ-ai:///auth/callback` | Obligatoria (tres barras) |
| `influ-ai://auth/callback` | Por compatibilidad |
| `influ-ai://*` | Opcional. Wildcard |

Importante: `influ-ai://auth-callback` (con guión) es incorrecto y no funcionará.

### 2. Apple Sign In (si usas "Iniciar sesión con Apple")

Si sale el error **"Unacceptable audience in id_token"**, ve a **Providers** → **Apple** y configura **Client ID** = `com.manu.reply` (tu bundle ID). Ver `docs/APPLE_SIGNIN_CONFIG.md`.

### 3. Plantilla de email (opcional)

En **Authentication** → **Email Templates** → **Reset Password** puedes personalizar el mensaje que recibe el usuario.

### 4. Flujo

1. El usuario pulsa "¿Olvidaste tu contraseña?" en la app.
2. Introduce su email y pulsa "Enviar enlace".
3. Recibe un email de Supabase con un enlace.
4. Abre el enlace, introduce la nueva contraseña en la web de Supabase.
5. Supabase redirige a `influ-ai://auth/callback` con los tokens.
6. La app maneja el deep link y el usuario queda logueado con la nueva contraseña.
