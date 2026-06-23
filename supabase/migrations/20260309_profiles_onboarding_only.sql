-- Profiles solo se crean al completar onboarding (no al registrar)
-- Adaptar tabla para preguntas del quiz actual: sector, business, goal, source

-- 1. Quitar trigger que crea profile en cada registro
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- 2. Adaptar profiles: columnas del quiz de onboarding
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS sector text,
  ADD COLUMN IF NOT EXISTS business text,
  ADD COLUMN IF NOT EXISTS source text;

-- 3. Quitar columnas obsoletas (style, level) si existen
ALTER TABLE public.profiles DROP COLUMN IF EXISTS style;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS level;

-- 4. Comentarios para documentar
COMMENT ON COLUMN public.profiles.sector IS 'Quiz: ecommerce, marketing, creator, cinema, other';
COMMENT ON COLUMN public.profiles.business IS 'Quiz: yes_active, yes_building, no_employee, no_student';
COMMENT ON COLUMN public.profiles.goal IS 'Quiz: viral, ads, brand, automate';
COMMENT ON COLUMN public.profiles.source IS 'Quiz: instagram, youtube, friend, google, other';
