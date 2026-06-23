-- 1. CLEANUP (Drop existing to start fresh)
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop table if exists public.generations cascade;
drop table if exists public.influencer_references cascade;
drop table if exists public.influencers cascade;
drop table if exists public.error_logs cascade;
drop table if exists public.profiles cascade;

-- 2. PROFILES (Linked to Auth) - Solo se crean al completar onboarding
create table public.profiles (
  id uuid references auth.users not null primary key,
  email text,
  full_name text,
  avatar_url text,
  goal text,
  sector text,
  business text,
  source text,
  credits bigint default 10,
  tier text default 'free',
  created_at timestamptz default now()
);

-- 3. INFLUENCERS
create table public.influencers (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  name text not null,
  image_url text not null, -- Main avatar
  created_at timestamptz default now()
);

-- 4. INFLUENCER REFERENCES
create table public.influencer_references (
  id uuid default gen_random_uuid() primary key,
  influencer_id uuid references public.influencers(id) on delete cascade not null,
  image_url text not null,
  created_at timestamptz default now()
);

-- 5. GENERATIONS (Multishots / Motion / Edit)
create table public.generations (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  influencer_id uuid references public.influencers(id) on delete cascade,
  type text check (type in ('multishot', 'motion', 'edit')) not null,
  image_url text, -- For multishot/edit result
  video_url text, -- For motion result
  prompt text,
  status text default 'completed',
  created_at timestamptz default now()
);

-- 6. STORAGE BUCKETS (Idempotent)
insert into storage.buckets (id, name, public) 
values ('media', 'media', true)
on conflict (id) do nothing;

-- 7. RLS POLICIES

-- Profiles
alter table public.profiles enable row level security;
create policy "Public profiles are viewable by everyone." on public.profiles for select using (true);
create policy "Users can insert their own profile." on public.profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile." on public.profiles for update using (auth.uid() = id);

-- Influencers
alter table public.influencers enable row level security;
create policy "Users can view own influencers" on public.influencers for select using (auth.uid() = user_id);
create policy "Users can insert own influencers" on public.influencers for insert with check (auth.uid() = user_id);
create policy "Users can update own influencers" on public.influencers for update using (auth.uid() = user_id);
create policy "Users can delete own influencers" on public.influencers for delete using (auth.uid() = user_id);

-- Influencer References
alter table public.influencer_references enable row level security;
create policy "Users can view own references" on public.influencer_references for select using (
  exists (select 1 from public.influencers where id = influencer_references.influencer_id and user_id = auth.uid())
);
create policy "Users can insert own references" on public.influencer_references for insert with check (
  exists (select 1 from public.influencers where id = influencer_references.influencer_id and user_id = auth.uid())
);
create policy "Users can delete own references" on public.influencer_references for delete using (
  exists (select 1 from public.influencers where id = influencer_references.influencer_id and user_id = auth.uid())
);

-- Generations
alter table public.generations enable row level security;
create policy "Users can view own generations" on public.generations for select using (auth.uid() = user_id);
create policy "Users can insert own generations" on public.generations for insert with check (auth.uid() = user_id);
create policy "Users can delete own generations" on public.generations for delete using (auth.uid() = user_id);

-- Storage Policies (Media Bucket) - Drop old policies to avoid conflicts if they exist
drop policy if exists "Give users access to own folder 1u1g1" on storage.objects;
drop policy if exists "Give users access to own folder insert" on storage.objects;
drop policy if exists "Give users access to own folder update" on storage.objects;
drop policy if exists "Give users access to own folder delete" on storage.objects;

create policy "Give users access to own folder 1u1g1" on storage.objects for select using (bucket_id = 'media');
create policy "Give users access to own folder insert" on storage.objects for insert with check (bucket_id = 'media' and auth.role() = 'authenticated');
create policy "Give users access to own folder update" on storage.objects for update using (bucket_id = 'media' and auth.role() = 'authenticated');
create policy "Give users access to own folder delete" on storage.objects for delete using (bucket_id = 'media' and auth.role() = 'authenticated');

-- 8. NO TRIGGER: profiles se crean solo al completar onboarding (no al registrar)
-- Ver migración 20260309_profiles_onboarding_only.sql

-- 9. ERROR LOGS
create table public.error_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id),
  error_message text,
  context text,
  details text,
  created_at timestamptz default now()
);

alter table public.error_logs enable row level security;
create policy "Users can insert own errors" on public.error_logs for insert with check (auth.uid() = user_id);

-- 10. RPC: Add Credits (RevenueCat webhook - suscripciones)
create or replace function public.add_credits(user_uuid uuid, amount int)
returns void as $$
begin
  insert into public.profiles (id, email, full_name, credits, tier)
  select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''),
         amount, 'premium'
  from auth.users u where u.id = user_uuid
  on conflict (id) do update set
    credits = coalesce(public.profiles.credits, 0) + amount,
    tier = 'premium';
end;
$$ language plpgsql security definer;

grant execute on function public.add_credits(uuid, int) to authenticated;
grant execute on function public.add_credits(uuid, int) to anon;
grant execute on function public.add_credits(uuid, int) to service_role;

-- 11. RPC: Deduct Credits
create or replace function public.deduct_credits(user_uuid uuid, amount int)
returns boolean as $$
declare
  current_credits int;
begin
  select credits into current_credits from public.profiles where id = user_uuid;
  
  if current_credits >= amount then
    update public.profiles set credits = credits - amount where id = user_uuid;
    return true;
  else
    return false;
  end if;
end;
$$ language plpgsql security definer;
