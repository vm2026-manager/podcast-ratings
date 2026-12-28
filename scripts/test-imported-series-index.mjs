// Isolated PostgreSQL only. Pass a local @electric-sql/pglite@0.3.14 module path.
// No production credentials, database connection, or fixture downloads are used.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

assert.ok(process.argv[2], 'Pass the local PGlite dist/index.js path');
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
const migration = await readFile(new URL('../supabase/migrations/20261228175542_index_active_episode_import_cursor.sql', import.meta.url), 'utf8');
const query = `select id,podcast_key,imported_at,source from public.podcast_episodes
  where is_active = true and imported_at >= '2026-12-21T00:00:00Z'
    and imported_at <= '2026-12-28T00:00:00Z'
  order by imported_at asc,id asc limit 500`;
const fingerprint = async () => (await db.query(`select
  (select md5(string_agg(row(e.*)::text, E'\\n' order by id)) from public.podcast_episodes e) as episodes,
  (select md5(string_agg(row(r.*)::text, E'\\n' order by episode_id)) from public.episode_ratings r) as ratings,
  (select md5(string_agg(row(p.*)::text, E'\\n' order by policyname)) from pg_policies p where tablename='podcast_episodes') as policies`)).rows;
const explain = async sql => (await db.query(`explain (format json) ${sql}`)).rows[0]['QUERY PLAN'];
try {
  await db.exec(`
    create role anon;
    create table public.podcast_episodes (
      id uuid primary key, podcast_key text not null, imported_at timestamptz not null,
      source text not null, external_guid text not null, is_active boolean not null
    );
    create table public.episode_ratings (episode_id uuid references public.podcast_episodes(id), rating numeric);
    insert into public.podcast_episodes
      select md5(n::text)::uuid, 'exact-series-' || n % 17,
        case when n > 59800 then '2026-12-22T12:00:00.123456Z'::timestamptz
          else '2026-01-01T00:00:00Z'::timestamptz end,
        'verified-source', 'stable-guid-' || n, n % 10 <> 0
      from generate_series(1,60000) n;
    insert into public.episode_ratings select id,8.5 from public.podcast_episodes order by id limit 3;
    alter table public.podcast_episodes enable row level security;
    create policy public_active on public.podcast_episodes for select to anon using (is_active = true);
    grant select on public.podcast_episodes to anon;
    analyze public.podcast_episodes;
  `);
  const before = await fingerprint();
  await db.exec('set role anon');
  const expected = (await db.query(query)).rows;
  assert.equal(expected.length, 180);
  const oldPlan = await explain(query);
  assert.match(JSON.stringify(oldPlan), /Seq Scan/);
  await db.exec('reset role; begin');
  await db.exec(migration);
  await db.exec('commit');
  await db.exec('set role anon');
  const indexedPlan = await explain(query);
  assert.match(JSON.stringify(indexedPlan), /podcast_episodes_active_import_cursor_idx/);
  assert.doesNotMatch(JSON.stringify(indexedPlan), /Seq Scan|"Node Type":"Sort"/);
  assert.deepEqual((await db.query(query)).rows, expected, 'Index preserves ordered results and timestamp ties under RLS');
  const after = expected[79];
  // Keep the database's microseconds; JavaScript Date would truncate the tie.
  const cursorTime = '2026-12-22T12:00:00.123456Z';
  const nextQuery = query.replace('order by', `and (imported_at > '${cursorTime}'
    or (imported_at = '${cursorTime}' and id > '${after.id}')) order by`);
  assert.deepEqual((await db.query(nextQuery)).rows, expected.slice(80), 'Composite cursor retains every tied episode');
  await db.exec('reset role');
  assert.deepEqual(await fingerprint(), before, 'All episode fields, GUIDs, identities, ratings and RLS policies remain unchanged');
  await db.exec('begin');
  await db.exec(migration);
  await db.exec('commit');
  assert.deepEqual(await fingerprint(), before, 'Reapplying the migration is idempotent');
  const size = (await db.query("select pg_relation_size('public.podcast_episodes_active_import_cursor_idx') as bytes")).rows[0].bytes;
  console.log(JSON.stringify({ passed: true, fixtureEpisodes: 60000, recentActiveEpisodes: expected.length,
    previousPlan: 'sequential scan and sort', indexedPlan: 'index scan', indexBytes: size,
    preserved: 'episode identity, GUIDs, ratings, RLS, timestamp ties and migration idempotence' }));
} finally {
  await db.close();
}
