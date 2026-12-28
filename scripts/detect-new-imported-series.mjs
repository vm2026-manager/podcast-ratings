import { readFile, writeFile, mkdir, rename, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseCsv, rowsToObjects } from './sync-sheet-data.mjs';

export const CATALOGUE_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQRBWQdj-WDNN3l9yxIMCCu_O2dYfP7modSODcYgJRoQDG3GYsu83W_wIFyijPx6v8l-W011zrFyOdq/pub?gid=0&single=true&output=csv';
export const BOOTSTRAP_SINCE = '2026-12-20T15:40:00.000Z';
const OVERLAP_MS = 24 * 60 * 60 * 1000;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) throw Error('Invalid timestamp');
  return Date.parse(value);
}

function identity(value) {
  if (typeof value !== 'string' || !value || value !== value.trim()) throw Error('Invalid exact Podcast-ID');
  return value;
}

export function validateState(state) {
  if (state.version !== 2 || !Array.isArray(state.pending)) throw Error('Invalid state; restore the last valid artifact');
  if (state.cursor) timestamp(state.cursor);
  const keys = new Set();
  for (const candidate of state.pending) {
    identity(candidate.podcastKey);
    if (keys.has(candidate.podcastKey) || candidate.status !== 'needs-review') throw Error('Invalid candidate queue');
    keys.add(candidate.podcastKey);
    timestamp(candidate.firstDetectedAt);
    timestamp(candidate.importedAt);
  }
  return state;
}

export function reconcile(previous, episodes, catalogue, until) {
  validateState(previous);
  const cutoff = timestamp(until);
  if (!Array.isArray(catalogue) || !catalogue.length) throw Error('Empty catalogue');
  const ids = catalogue.map(row => identity(row['Podcast-ID']));
  if (new Set(ids).size !== ids.length) throw Error('Duplicate catalogue Podcast-ID');
  const existing = new Set(ids);
  const pending = new Map(previous.pending.filter(item => !existing.has(item.podcastKey)).map(item => [item.podcastKey, item]));
  let added = 0;
  for (const episode of episodes) {
    const key = identity(episode.podcast_key);
    if (timestamp(episode.imported_at) > cutoff) throw Error('Episode exceeds snapshot cutoff');
    if (existing.has(key) || pending.has(key)) continue;
    pending.set(key, { podcastKey: key, firstDetectedAt: until, importedAt: episode.imported_at,
      source: String(episode.source ?? ''), status: 'needs-review' });
    added++;
  }
  return { version: 2, cursor: until, pending: [...pending.values()].sort((a,b) => a.podcastKey.localeCompare(b.podcastKey)), added };
}

export function publicHeaders(key) {
  if (typeof key !== 'string' || !key) throw Error('Missing public Supabase key');
  if (key.startsWith('sb_publishable_')) return { apikey: key };
  let payload;
  try { payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()); } catch { /* fail below */ }
  if (key.split('.').length !== 3 || payload?.role !== 'anon') throw Error('Only publishable or legacy anon keys are accepted');
  return { apikey: key, authorization: `Bearer ${key}` };
}

async function get(url, headers, fetchImpl, budget, label, sleepImpl = sleep) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (budget.used >= budget.max) throw Error(`Read budget reached (${label}); checkpoint unchanged`);
    budget.used++;
    let response;
    try { response = await fetchImpl(url, { method: 'GET', headers, signal: AbortSignal.timeout(30000) }); }
    catch {
      if (attempt === 2) throw Error(`Read failed (${label}): network error`);
      await sleepImpl((attempt + 1) * 1000);
      continue;
    }
    if (response.ok) return response;
    const retryable = [500, 502, 503, 504].includes(response.status);
    const status = response.status;
    if (label === 'public episodes' && status === 500) {
      // Retrying the same timed-out scan only repeats database work. Do not log
      // the response body: it may contain details unrelated to this detector.
      let code;
      try { code = (await response.clone().json()).code; } catch { /* retain normal HTTP handling */ }
      if (code === '57014') {
        await response.body?.cancel();
        throw Error('Read failed (public episodes): database statement timeout (57014); check the active import cursor index; checkpoint unchanged');
      }
    }
    await response.body?.cancel();
    if (!retryable || attempt === 2) throw Error(`Read failed (${label}): HTTP ${status}`);
    await sleepImpl((attempt + 1) * 1000);
  }
}

export async function collectEpisodes(base, key, since, until, { fetchImpl = globalThis.fetch, maxPages = 20, sleepImpl = sleep } = {}) {
  timestamp(since); timestamp(until);
  const headers = publicHeaders(key);
  if (new URL(base).protocol !== 'https:') throw Error('Supabase endpoint must use HTTPS');
  const episodes = [];
  const budget = { used: 0, max: 20 };
  let after;
  for (let page = 0; page < maxPages; page++) {
    const url = new URL('/rest/v1/podcast_episodes', base);
    url.searchParams.set('select', 'id,podcast_key,imported_at,source');
    url.searchParams.set('is_active', 'eq.true');
    url.searchParams.append('imported_at', `gte.${since}`);
    url.searchParams.append('imported_at', `lte.${until}`);
    url.searchParams.set('order', 'imported_at.asc,id.asc');
    url.searchParams.set('limit', '500');
    if (after) url.searchParams.set('or', `(imported_at.gt.${after.imported_at},and(imported_at.eq.${after.imported_at},id.gt.${after.id}))`);
    const rows = await (await get(url, headers, fetchImpl, budget, 'public episodes', sleepImpl)).json();
    if (!Array.isArray(rows)) throw Error('Invalid episode response');
    if (!rows.length) return { episodes, requests: budget.used };
    for (const row of rows) {
      identity(row.podcast_key);
      const time = timestamp(row.imported_at);
      if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(row.id) || time < timestamp(since) || time > timestamp(until)) throw Error('Invalid episode page');
    }
    const next = rows.at(-1);
    if (after && (next.imported_at < after.imported_at || (next.imported_at === after.imported_at && next.id <= after.id))) throw Error('Pagination made no progress');
    episodes.push(...rows);
    after = next;
  }
  throw Error('20-page budget reached; checkpoint unchanged');
}

export async function readPublicConfig(root = ROOT) {
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  const block = html.match(/window\.PODCAST_SUPABASE_CONFIG\s*=\s*\{([\s\S]*?)\}/)?.[1];
  const base = block?.match(/url:\s*"([^"]+)"/)?.[1];
  const key = block?.match(/anonKey:\s*"([^"]+)"/)?.[1];
  if (!base || !key) throw Error('Public frontend Supabase configuration is missing');
  publicHeaders(key);
  return { base, key };
}

export async function run({ statePath, catalogueUrl = CATALOGUE_URL, catalogueFile, since: firstSince = BOOTSTRAP_SINCE,
  until = new Date(Date.now() - 5 * 60000).toISOString(), base, key, fetchImpl = globalThis.fetch, sleepImpl = sleep } = {}) {
  timestamp(until);
  if (timestamp(until) > Date.now() - 60000) throw Error('Cutoff must be at least one minute in the past');
  await mkdir(path.dirname(statePath), { recursive: true });
  let lock;
  try { lock = await open(`${statePath}.lock`, 'wx'); }
  catch (error) { if (error.code === 'EEXIST') throw Error('Another run or stale lock exists'); throw error; }
  try {
    let previous = { version: 2, pending: [] };
    try { previous = validateState(JSON.parse(await readFile(statePath, 'utf8'))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    // Revisit a bounded day of public metadata to catch delayed transactions.
    // Exact IDs and the durable queue prevent repeated candidates or AI work.
    const since = previous.cursor ? new Date(timestamp(previous.cursor) - OVERLAP_MS).toISOString() : firstSince;
    if (timestamp(since) > timestamp(until) || (previous.cursor && timestamp(until) < timestamp(previous.cursor))) throw Error('Cursor is ahead of cutoff');
    const catalogueBudget = { used: 0, max: 3 };
    const catalogue = catalogueFile
      ? JSON.parse(await readFile(catalogueFile, 'utf8'))
      : rowsToObjects(parseCsv(await (await get(catalogueUrl, { 'cache-control': 'no-cache' }, fetchImpl, catalogueBudget, 'Ark1', sleepImpl)).text()));
    // Check source identity before making any database requests.
    reconcile(previous, [], catalogue, until);
    const result = await collectEpisodes(base, key, since, until, { fetchImpl, sleepImpl });
    const state = reconcile(previous, result.episodes, catalogue, until);
    await writeFile(`${statePath}.tmp`, JSON.stringify(state, null, 2) + '\n');
    await rename(`${statePath}.tmp`, statePath);
    return { checkedEpisodes: result.episodes.length, databaseRequests: result.requests, catalogueRequests: catalogueBudget.used,
      newCandidates: state.added, pendingReview: state.pending.length, statePath };
  } finally { await lock.close(); await unlink(`${statePath}.lock`); }
}

async function main() {
  const args = process.argv.slice(2);
  const option = name => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const config = await readPublicConfig();
  const result = await run({ statePath: path.resolve(option('--state') ?? '.series-review/state.json'),
    catalogueFile: option('--catalogue'), since: option('--since'), until: option('--until'),
    base: config.base, key: config.key });
  console.log(JSON.stringify(result));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `## Kontrol af nye importerede serier\n\n` +
      `${result.checkedEpisodes} offentlige episodeposter kontrolleret med ${result.databaseRequests} databasekald. ` +
      `${result.newCandidates} nye kandidater; ${result.pendingReview} afventer manuel afklaring.\n\n` +
      `Køen findes i workflowets imported-series-review-state-artifact. Ingen AI-kald eller database-/Sheet-writes.\n`, { flag: 'a' });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
