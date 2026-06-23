-- Fix add_credits: ensure coalesce for NULL credits + grant execute
-- Run this in Supabase SQL Editor if credits are not being added

create or replace function public.add_credits(user_uuid uuid, amount int)
returns void as $$
begin
  insert into public.profiles (id, email, full_name, credits, tier)
  select
    u.id,
    u.email,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''),
    amount,
    'premium'
  from auth.users u
  where u.id = user_uuid
  on conflict (id) do update set
    credits = coalesce(public.profiles.credits, 0) + amount,
    tier = 'premium';
end;
$$ language plpgsql security definer;

-- Ensure authenticated and anon can call it
grant execute on function public.add_credits(uuid, int) to authenticated;
grant execute on function public.add_credits(uuid, int) to anon;
grant execute on function public.add_credits(uuid, int) to service_role;
