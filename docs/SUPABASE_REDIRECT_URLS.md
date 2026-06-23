# URLs de redirección en Supabase

En **Supabase Dashboard** → **Authentication** → **URL Configuration** → **Redirect URLs** añade:

## URLs obligatorias (Development Build y TestFlight)

La app usa `influ-ai://auth/callback` para que el redirect abra la app directamente (no Expo). Añade **ambas** por compatibilidad:

```
influ-ai://auth/callback
influ-ai:///auth/callback
```

**Importante:** No uses URLs `exp://` ni del desarrollo de Expo. El redirect debe ir siempre a la app con scheme `influ-ai`.

## Opcional: wildcard para cubrir variaciones

```
influ-ai://*
```

## URLs a ELIMINAR o evitar

- `influ-ai://auth-callback` — **INCORRECTO** (guión en lugar de slash)
- URLs `exp://` variadas — solo necesarias si usas Expo Go; con Development Build no hacen falta

## Resumen mínimo

| URL | Uso |
|-----|-----|
| `influ-ai://auth/callback` | OAuth Google/Apple en Development Build y producción |
| `influ-ai://*` | Wildcard por si hay variaciones |

Con solo `influ-ai://auth/callback` suele ser suficiente.
