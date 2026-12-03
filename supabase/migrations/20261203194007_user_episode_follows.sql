begin;

set local lock_timeout = '5s';

create table if not exists public.user_episode_follows (
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, subscription_key),
  constraint user_episode_follows_subscription_key_check check (
    subscription_key like 'podcast:%' or subscription_key like 'series:%'
  )
);

alter table public.user_episode_follows enable row level security;

grant select, insert, delete on public.user_episode_follows to authenticated;

drop policy if exists "Users can read own episode follows" on public.user_episode_follows;
create policy "Users can read own episode follows"
on public.user_episode_follows
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own episode follows" on public.user_episode_follows;
create policy "Users can insert own episode follows"
on public.user_episode_follows
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own episode follows" on public.user_episode_follows;
create policy "Users can delete own episode follows"
on public.user_episode_follows
for delete
to authenticated
using ((select auth.uid()) = user_id);

commit;
