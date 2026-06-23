-- Add legal acceptance timestamps to profiles
-- Run this in Supabase SQL Editor

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;

COMMENT ON COLUMN public.profiles.terms_accepted_at IS 'When the user accepted Terms and Conditions';
COMMENT ON COLUMN public.profiles.privacy_accepted_at IS 'When the user accepted Privacy Policy';
