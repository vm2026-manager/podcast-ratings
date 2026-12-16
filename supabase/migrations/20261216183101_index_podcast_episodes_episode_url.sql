-- Exact cross-provider URL lookups include inactive episodes and collisions.
-- Keep this non-unique. An existing URL may belong to more than one source.
set local lock_timeout = '1s';
set local statement_timeout = '15s';

create index if not exists podcast_episodes_episode_url_idx
  on public.podcast_episodes (episode_url)
  where episode_url is not null;
