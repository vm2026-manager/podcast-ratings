import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => readFileSync(path.join(root, name), 'utf8');
const app = read('app.js');
const index = read('index.html');
const manifest = JSON.parse(read('data/podcast-cover-manifest.json'));
const registrations = JSON.parse(read('data/manual-podcast-cover-registrations.json')).registrations;
const rows = JSON.parse(execFileSync(process.execPath, ['scripts/manual-cover-catalogue.mjs', root], { cwd: root, maxBuffer: 32 * 1024 * 1024 }));
assert.ok(rows.some(r => r['Podcast-ID'] === 'mediano special'));
assert.ok(!rows.some(r => r['Podcast-ID'] === 'mediano special hvad siger data om superligaen'), 'Historical episode ID is not a current cover destination');
function extract(name) {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  let depth = 0;
  for (let i = start; i < app.length; i++) {
    if (app[i] === '{') depth++;
    if (app[i] === '}' && --depth === 0) return app.slice(start, i+1);
  }
  throw new Error(name);
}
const context = { state: { coverMetaByPrimarySrc: {}, userRatingPersistedKeyByCanonical: {} } };
vm.createContext(context);
for (const name of ['MEDIANO_LEGACY_CATALOGUE_CANONICAL_IDS', 'LEGACY_PODCAST_RATING_KEY_ALIASES']) {
  const declaration = app.match(new RegExp(`const ${name} = Object\\.freeze\\([\\s\\S]*?\\n\\}\\);`));
  assert.ok(declaration, name);
  vm.runInContext(declaration[0], context);
}
vm.runInContext(`function normalizeText(v) { return String(v ?? '').trim(); }
function normalizeImageSource(v) { return normalizeText(v); }
function normalizeMatchKey(v) { return normalizeText(v).toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/&/g, ' og ').replace(/[^a-z0-9æøå]+/g, ' ').trim(); }
${['getPodcastId','getLegacyPodcastKey','getPodcastKey','getCoverManifestSignature','getManifestVariantEntries','normalizeCoverManifestEntries','applyLocalCoverManifest','resolvePodcastByStoredKey','resolveCanonicalPodcastId','getPersistedUserRatingKey'].map(extract).join('\n')}`, context);
const podcasts = rows.map(r => ({ podcastId: r['Podcast-ID'], title: r.Titel, publisher: r.Udgiver, host: r['Vært'] || '', image: r.Billedlink || '', rating: r['Vuring (1-10)'] }));
context.state.podcastById = Object.fromEntries(podcasts.map(p => [p.podcastId, p]));
context.state.podcastByLegacyKey = {};
const identities = podcasts.map(p => [context.getPodcastKey(p), p.title, p.rating]);
const ratings = Object.fromEntries(registrations.map((r,i) => [r.podcastId, 7+i]));
const ratingsBefore = structuredClone(ratings);
context.state.userRatingsByKey = ratings;
for (const r of registrations) context.state.userRatingPersistedKeyByCanonical[r.podcastId] = `stored:${r.podcastId}`;
const targetIds = new Set(registrations.map(r => r.podcastId));
const baseline = structuredClone(podcasts);
context.applyLocalCoverManifest(baseline, context.normalizeCoverManifestEntries({ podcasts: manifest.podcasts.filter(e => !targetIds.has(e.podcastId)) }));
context.applyLocalCoverManifest(podcasts, context.normalizeCoverManifestEntries(manifest));
assert.deepEqual(podcasts.filter(p => !targetIds.has(p.podcastId)), baseline.filter(p => !targetIds.has(p.podcastId)), 'Unrelated catalogue and cover resolution unchanged');
for (const r of registrations) {
  const podcast = podcasts.find(p => p.podcastId === r.podcastId);
  const entry = manifest.podcasts.find(e => e.podcastId === r.podcastId);
  assert.ok(podcast.localCoverVariants.some(variant => variant.path === entry.variants['1400'].path));
  assert.equal(podcast.preferExternalCoverSource, false);
  assert.equal(context.getPersistedUserRatingKey(r.podcastId), `stored:${r.podcastId}`);
}
const upscaleIds = [
  'eksplosionen der maske ændrede verden', 'troels bech i en samtale',
  'europa rundt med hebo', 'souplesse', 'fodbold var bedre i 90 erne',
  'reality tjek', 'peter og profeterne',
  'em bold', 'i dinosaurernes fodspor', 'spiralkampagnen', 'banderelateret',
  'brødrene fuhlendorff', 'dødskulten the zizians',
  'endnu et attentatforsøg pa trump', 'gaslight', 'internettets hustlere',
  'lundin pa livstid',
  'panser', 'pa flugt fra min stalker', 'romantik pa hotellet', 'saftigt',
  'single igen sæson 3', 'swipe match date', 'transferguru', 'uopklaret',
  'voxen', 'wichmaskinen', 'ypg', 'krigen pa isen', 'mors afskedsbrev',
  '112 for knuste hjerter', 'om søndagen græder vi', 'efter epstein filerne',
  'albert speer hitlers kæledægge undgik galgen',
  'den store illusion billy mcfarland og fyre festival',
  'den store illusion gregor macgregor', 'den store illusion jho low'
];
assert.deepEqual(
  registrations.filter(r => upscaleIds.includes(r.podcastId)).map(r => r.podcastId).sort(),
  [...upscaleIds].sort(),
  'each visible low-resolution cover has one exact canonical registration'
);
for (const id of upscaleIds) {
  const registration = registrations.find(r => r.podcastId === id);
  const entry = manifest.podcasts.find(e => e.podcastId === id);
  assert.ok(registration.legacyReview, `${id}: legacy manifest update has an explicit identity review`);
  assert.equal(entry.stableKey, registration.legacyReview.stableKey, `${id}: stable key is preserved`);
  assert.equal(entry.manualIntakeSourcePath, registration.sourcePath, `${id}: exact source is recorded`);
}
for (const id of ['den store talentserie', 'sagen om de 15 point forsvandt fra i lommen af den gamle dame', 'landsholdets analytiker mounir akhiat']) {
  assert.ok(!registrations.some(r => r.podcastId === id), `${id}: hidden historical alias is not given a separate cover`);
}
assert.deepEqual(podcasts.map(p => [context.getPodcastKey(p), p.title, p.rating]), identities);
assert.deepEqual(context.state.userRatingsByKey, ratingsBefore);
const jennings = podcasts.find(p => p.podcastId === 'magasinet jennings');
const sport = podcasts.find(p => p.podcastId === 'mediano sport og perspektiv');
assert.notEqual(jennings.localCoverVariants[0].path, sport.localCoverVariants[0].path);
assert.equal(registrations.find(r => r.sourcePath.endsWith('/mediano jennings.png')).podcastId, sport.podcastId);
assert.equal(registrations.find(r => r.sourcePath.endsWith('/Magasinet Jennings.png')).podcastId, jennings.podcastId);
const amerikas = registrations.filter(r => r.podcastId === 'amerikas kolde drom dr');
assert.equal(amerikas.length, 1, 'Amerikas kolde drøm has one explicit verified mapping');
assert.equal(amerikas[0].sourcePath, 'assets/podcast-covers/manual-inbox/amerikas kolde drom dr.png');
assert.equal(amerikas[0].sourceSha256, 'ee8b2d7766d78a0a41f853de77e24d8af6ba033d815aa63bcec003668a3aee0c');
assert.equal(amerikas[0].verdict, 'VERIFIED');
for (const id of ['mediano special','bruchmann ringer til','bandeland sæson 1','bandeland sæson 2']) {
  assert.ok(!registrations.some(r => r.podcastId === id), `${id} remains unresolved`);
}
const derVarRegistrations = registrations.filter(r => r.podcastId === 'der var engang et mal');
assert.equal(derVarRegistrations.length, 1, 'the owner-approved editorial cover has one exact canonical registration');
const derVar = derVarRegistrations[0];
assert.equal(derVar.sourcePath, 'assets/podcast-covers/manual-inbox/der_var_engang_et_mal_editorial.png');
assert.equal(derVar.sourceSha256, '9807a7db699e0ba8b1b8b78ef27bd66d89a5d039711a9d3f7a352e387d960177');
assert.equal(derVar.stableKey, 'der_var_engang_et_mal_user_editorial');
assert.equal(derVar.verdict, 'VERIFIED');
assert.match(derVar.evidence, /not an official Mediano cover/u);
const source = readFileSync(path.join(root, derVar.sourcePath));
assert.equal(createHash('sha256').update(source).digest('hex'), derVar.sourceSha256, 'registered source bytes match the approved checksum');
assert.equal(source.readUInt32BE(16), 1254, 'the approved source is 1254 pixels wide');
assert.equal(source.readUInt32BE(20), 1254, 'the approved source is 1254 pixels tall');
const derVarEntry = manifest.podcasts.filter(e => e.podcastId === derVar.podcastId);
assert.equal(derVarEntry.length, 1, 'the canonical programme has exactly one manual cover manifest entry');
assert.equal(derVarEntry[0].stableKey, derVar.stableKey);
assert.equal(derVarEntry[0].manualIntakeSourcePath, derVar.sourcePath);
assert.equal(derVarEntry[0].manualIntakeSourceChecksum, derVar.sourceSha256);
assert.equal(derVarEntry[0].manualOverride, true);
assert.equal(derVarEntry[0].needsPlaceholder, false);
assert.equal(derVarEntry[0].variants['1400'].path, 'data/covers/1400/der_var_engang_et_mal_user_editorial.png');
assert.equal(derVarEntry[0].original.path, 'data/covers/original/der_var_engang_et_mal_user_editorial.png');
assert.equal(derVarEntry[0].sourceWidth, 1400);
assert.equal(derVarEntry[0].sourceHeight, 1400);
for (const [relative, checksum] of [
  [derVarEntry[0].manualSourcePath, derVarEntry[0].sourceChecksum],
  [derVarEntry[0].original.path, derVarEntry[0].original.checksum],
  [derVarEntry[0].variants['1400'].path, derVarEntry[0].variants['1400'].checksum]
]) {
  const output = readFileSync(path.join(root, relative));
  assert.equal(createHash('sha256').update(output).digest('hex'), checksum, `${relative} matches its manifest checksum`);
  assert.equal(output.toString('latin1', 0, 8), '\x89PNG\r\n\x1a\n', `${relative} remains PNG`);
  assert.equal(output.readUInt32BE(16), 1400, `${relative} is 1400 pixels wide`);
  assert.equal(output.readUInt32BE(20), 1400, `${relative} is 1400 pixels tall`);
}
assert.match(app, /const DATA_VERSION = "2026-11-11-issue60-bosnien-cover";/u, 'the catalogue and cover manifest cache version is advanced');
assert.match(index, /app\.js\?[^"']*issue58-approved-editorial-cover-v1=1/u, 'the browser receives the updated app script');
assert.match(index, /app\.js\?[^"']*issue60-bosnien-cover-v1=1/u, 'the browser cache is invalidated for Bosnien cover routing');
const historicalSponsor = manifest.podcasts.find(e => e.appPodcastKey === 'der var engang et mal af peter møller mod farum');
assert.equal(historicalSponsor?.stableKey, 'der-var-engang-et-mal-af-peter-moeller-mod-farum-882602eb57', 'the historical episode identity stays intact');
assert.equal(historicalSponsor?.originalImageUrl, 'https://images.squarespace-cdn.com/content/v1/573c1b7d01dbae9b52cd0936/1734814778696-D3YD9G3CPWE799BSEX4V/sparekassen-kronjylland.jpg', 'the historical sponsor record is preserved and never used for the series cover');
const canonicalPodcast = podcasts.find(p => p.podcastId === derVar.podcastId);
assert.equal(canonicalPodcast.localCoverVariants[0].path, derVarEntry[0].variants['1400'].path, 'the actual canonical podcast resolves to the approved cover');
assert.equal(context.getPersistedUserRatingKey(derVar.podcastId), 'stored:der var engang et mal', 'cover assignment does not alter the personal rating key');
const bosniaRegistration = registrations.filter(r => r.podcastId === 'krigen i bosnien');
assert.equal(bosniaRegistration.length, 1, 'Bosnien has one exact manual cover registration');
assert.equal(bosniaRegistration[0].sourcePath, 'assets/podcast-covers/manual-inbox/krigen_i_bosnien_editorial.png');
assert.equal(bosniaRegistration[0].sourceSha256, 'eabde7a7ab0a05313516fda1d9c863c6f59968f60ba8fc4124534922d65bf1da');
assert.equal(bosniaRegistration[0].stableKey, 'krigen_i_bosnien_editorial');
assert.equal(bosniaRegistration[0].artworkKind, 'OWNER_APPROVED_EDITORIAL');
assert.equal(bosniaRegistration[0].expectedImageUrl, '', 'editorial art is not attributed to a publisher image URL');
assert.match(bosniaRegistration[0].evidence, /not official Politiken artwork/u);
const bosniaRow = rows.filter(r => r['Podcast-ID'] === 'krigen i bosnien');
assert.equal(bosniaRow.length, 1, 'staged catalogue output contains exactly one Bosnien ID');
assert.equal(bosniaRow[0].Titel, 'Krigen i Bosnien');
assert.equal(bosniaRow[0].Vært, 'Frederik Gabrielsson');
assert.equal(bosniaRow[0].Udgiver, 'Politiken');
assert.equal(bosniaRow[0].Hovedserie, 'Flashback');
assert.equal(bosniaRow[0].Link, 'https://politiken.dk/podcast/Flashback/');
assert.equal(bosniaRow[0].Billedlink, bosniaRegistration[0].sourcePath);
assert.equal(bosniaRow[0].accessType, 'paid');
const bosniaEntry = manifest.podcasts.filter(e => e.podcastId === 'krigen i bosnien');
assert.equal(bosniaEntry.length, 1, 'Bosnien has one exact manifest identity');
assert.equal(bosniaEntry[0].stableKey, 'krigen_i_bosnien_editorial');
assert.equal(bosniaEntry[0].manualIntakeSourcePath, bosniaRegistration[0].sourcePath);
assert.equal(bosniaEntry[0].manualIntakeSourceChecksum, bosniaRegistration[0].sourceSha256);
assert.equal(bosniaEntry[0].manualOverride, true);
assert.equal(bosniaEntry[0].variants['1400'].path, 'data/covers/1400/krigen_i_bosnien_editorial.png');
assert.equal(context.getPersistedUserRatingKey(bosniaRegistration[0].podcastId), 'stored:krigen i bosnien');
assert.doesNotMatch(read('scripts/publish-manual-podcast-covers.ps1'), /HEAD:main|Invoke-Git|git push/);
console.log('Manual intake frontend identity, ratings, Jennings separation and no-publication checks passed.');
