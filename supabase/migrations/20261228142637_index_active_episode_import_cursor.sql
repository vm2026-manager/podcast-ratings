-- Daily series review pages active episodes by (imported_at, id).
-- Non-unique: timestamp ties and existing episode identities remain valid.
-- Apply only after separate production approval, in a transaction.
set local lock_timeout = '1s';
set local statement_timeout = '15s';

create index if not exists podcast_episodes_active_import_cursor_idx
  on public.podcast_episodes (imported_at, id)
  where is_active = true;
