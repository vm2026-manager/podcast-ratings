import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { reconcile, collectEpisodes, publicHeaders, run, readPublicConfig } from './detect-new-imported-series.mjs';

const catalogue = [{ 'Podcast-ID': 'kendt', Titel: 'Kendt' }, { 'Podcast-ID': 'anden-identitet', Titel: 'Samme titel' }];
const until = '2026-12-21T16:00:00Z';
const uuid = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const episode = (key, n = 1) => ({ id: uuid(n), podcast_key: key, imported_at: '2026-12-21T15:00:00.123456+00:00', source: 'official' });
const empty = () => ({ version: 2, pending: [] });
let state = reconcile(empty(), [episode('kendt'), episode('ny'), episode('ny'), episode('Samme titel')], catalogue, until);
assert.equal(state.added, 2);
state = reconcile(state, [episode('ny')], catalogue, until);
assert.equal(state.added, 0);
assert.equal(state.pending.length, 2, 'Quiet runs preserve unreviewed candidates');
state = reconcile(state, [], [...catalogue, { 'Podcast-ID': 'ny' }], until);
assert.equal(state.pending.length, 1, 'Only the exact catalogue ID acknowledges a candidate');
assert.equal(reconcile(empty(), [episode('Kendt'), episode('kèndt')], catalogue, until).added, 2, 'No fuzzy identity, case folding or accent removal');
assert.throws(() => reconcile(empty(), [], [], until));
assert.throws(() => reconcile(empty(), [], [...catalogue, catalogue[0]], until));
assert.throws(() => reconcile({ version: 1, pending: [] }, [], catalogue, until));
assert.throws(() => reconcile(empty(), [episode(' ny ')], catalogue, until));
assert.deepEqual(publicHeaders('sb_publishable_test'), { apikey: 'sb_publishable_test' });
const jwt = role => `header.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`;
assert.ok(publicHeaders(jwt('anon')).authorization);
assert.throws(() => publicHeaders(jwt('service_role')));
assert.throws(() => publicHeaders('sb_secret_test'));

let calls = 0;
const fetchPages = async (url, options) => {
  calls++;
  assert.equal(options.method, 'GET');
  assert.equal(options.headers.authorization, undefined);
  assert.match(String(url), /podcast_episodes/);
  assert.doesNotMatch(String(url), /episode_import_runs/);
  if (calls === 2) {
    assert.match(new URL(url).searchParams.get('or'), /123456\+00:00/);
    return new Response(JSON.stringify([episode('anden', 2)]));
  }
  return new Response(JSON.stringify(calls === 1 ? [episode('ny')] : []));
};
const collected = await collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, { fetchImpl: fetchPages });
assert.equal(collected.episodes.length, 2);
assert.equal(calls, 3, 'Continue after short pages and timestamp ties');
let retries = 0;
let delays = [];
const retried = await collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  fetchImpl: async () => ++retries === 1 ? new Response('', { status: 500 }) : new Response('[]'),
  sleepImpl: async ms => delays.push(ms)
});
assert.equal(retried.requests, 2, 'Transient failure attempts count toward the request budget');
assert.deepEqual(delays, [1000]);
retries = 0;
await assert.rejects(collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  fetchImpl: async () => { retries++; throw Error('temporary connection failure'); }, sleepImpl: async () => {}
}), /network error/);
assert.equal(retries, 3, 'Network failures have at most two retries');
retries = 0;
await assert.rejects(collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  fetchImpl: async () => { retries++; return new Response('', { status: 403 }); }, sleepImpl: async () => {}
}), /403/);
assert.equal(retries, 1, 'Authorization errors are not retried');
retries = 0;
await assert.rejects(collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  fetchImpl: async () => ++retries % 2 ? new Response('', { status: 500 }) : new Response(JSON.stringify([episode('ny', retries)])),
  sleepImpl: async () => {}
}), /budget/);
assert.equal(retries, 20, 'Retries cannot exceed the total database request budget');
await assert.rejects(collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  fetchImpl: async () => new Response(JSON.stringify([episode('ny')]))
}), /no progress/);
await assert.rejects(collectEpisodes('https://example.test', 'sb_publishable_test', '2026-12-20T00:00:00Z', until, {
  maxPages: 1, fetchImpl: async () => new Response(JSON.stringify([episode('ny')]))
}), /budget/);

const dir = await mkdtemp(path.join(os.tmpdir(), 'series-detector-'));
try {
  const statePath = path.join(dir, 'state.json');
  const catalogueFile = path.join(dir, 'catalogue.json');
  await writeFile(catalogueFile, JSON.stringify(catalogue));
  const options = { statePath, catalogueFile, since: '2026-12-20T00:00:00Z', until, base: 'https://example.test', key: 'sb_publishable_test' };
  let page = 0;
  let result = await run({ ...options, fetchImpl: async () => new Response(JSON.stringify(page++ ? [] : [episode('ny')])) });
  assert.equal(result.newCandidates, 1);
  page = 0;
  result = await run({ ...options, fetchImpl: async url => {
    assert.equal(new URL(url).searchParams.getAll('imported_at')[0], 'gte.2026-12-20T16:00:00.000Z');
    return new Response(JSON.stringify(page++ ? [] : [episode('ny')]));
  } });
  assert.equal(result.newCandidates, 0);
  assert.equal(result.pendingReview, 1);
  const saved = await readFile(statePath, 'utf8');
  await writeFile(`${statePath}.lock`, '');
  await assert.rejects(run(options), /lock/);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await rm(`${statePath}.lock`);
  let failures = 0;
  await assert.rejects(run({ ...options, fetchImpl: async () => { failures++; return new Response('', { status: 503 }); }, sleepImpl: async () => {} }), /503/);
  assert.equal(failures, 3);
  assert.equal(await readFile(statePath, 'utf8'), saved, 'Exhausted retries preserve the checkpoint and queue');
  let timeouts = 0;
  await assert.rejects(run({ ...options, fetchImpl: async () => {
    timeouts++;
    return new Response(JSON.stringify({ code: '57014', message: 'private server detail' }), { status: 500 });
  }, sleepImpl: async () => { throw Error('A statement timeout must not be retried'); } }), error => {
    assert.match(error.message, /statement timeout \(57014\).*index/);
    assert.doesNotMatch(error.message, /private server detail/);
    return true;
  });
  assert.equal(timeouts, 1, 'A deterministic statement timeout consumes one database attempt');
  assert.equal(await readFile(statePath, 'utf8'), saved, 'Timeout preserves the exact checkpoint and candidate queue');
  assert.equal(await readFile(`${statePath}.lock`, 'utf8').catch(error => error.code), 'ENOENT', 'Timeout releases the local lock');
  let catalogueAttempts = 0;
  const recovered = await run({ ...options, statePath: path.join(dir, 'catalogue-retry.json'), catalogueFile: undefined,
    sleepImpl: async () => {}, fetchImpl: async url => {
      if (String(url).includes('google.com')) {
        catalogueAttempts++;
        return catalogueAttempts === 1 ? new Response('', { status: 500 }) : new Response('Podcast-ID,Titel\nkendt,Kendt\n');
      }
      return new Response('[]');
    } });
  assert.equal(recovered.catalogueRequests, 2, 'The observed Ark1 500 can recover without a fresh job');
  assert.equal(recovered.databaseRequests, 1);
  await assert.rejects(run({ ...options, fetchImpl: async () => new Response('', { status: 403 }) }), /403/);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await writeFile(catalogueFile, '[]');
  await assert.rejects(run({ ...options, fetchImpl: async () => { throw Error('Must not access database'); } }), /Empty catalogue/);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await writeFile(statePath, '{invalid');
  await assert.rejects(run(options), SyntaxError);
  const config = await readPublicConfig();
  assert.ok(config.base.startsWith('https://'));
  publicHeaders(config.key);
} finally { await rm(dir, { recursive: true, force: true }); }

const workflow = await readFile('.github/workflows/imported-series-review.yml', 'utf8');
assert.match(workflow, /cron: '45 5 \* \* \*'/);
assert.match(workflow, /cancel-in-progress: false/);
assert.match(workflow, /--branch main --status success/);
assert.match(workflow, /if-no-files-found: error/);
assert.doesNotMatch(workflow, /contents: write|issues: write|OPENAI_API_KEY|codex exec/);
console.log('PASS: exact identity, durable queue, pagination, overlap, public-only access, concurrency, error recovery and daily workflow');
