import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const read = async (relative) => readFile(fileURLToPath(new URL(relative, import.meta.url)), "utf8");
const migration = await read("../supabase/migrations/20261203194007_user_episode_follows.sql");
const app = await read("../app.js");
const css = await read("../episode-feed.css");

assert.match(migration, /create table if not exists public\.user_episode_follows/u);
assert.match(migration, /user_id uuid not null references auth\.users\(id\) on delete cascade/u);
assert.match(migration, /primary key \(user_id, subscription_key\)/u);
assert.match(migration, /subscription_key like 'podcast:%' or subscription_key like 'series:%'/u);
assert.match(migration, /enable row level security/u);
assert.match(migration, /grant select, insert, delete on public\.user_episode_follows to authenticated/u);
assert.match(migration, /for select\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/u);
assert.match(migration, /for insert\s+to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/u);
assert.match(migration, /for delete\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/u);
assert.doesNotMatch(migration, /grant .* to (public|anon)\b|drop table|truncate\b|delete from\s+(public\.)?(episode_ratings|podcast_episodes|user_ratings)/iu);

assert.match(app, /const EPISODE_FOLLOW_TABLE = "user_episode_follows"/u);
assert.match(app, /\.from\(EPISODE_FOLLOW_TABLE\)[\s\S]{0,180}\.eq\("user_id", userId\)/u);
assert.match(app, /ignoreDuplicates: true/u, "follow inserts must not require UPDATE permission");
assert.match(app, /function isMedianoEpisodeFollowPodcast\(podcast\)\s*\{\s*return normalizeComparable\(podcast\?\.publisher\) === "mediano"/u);
assert.match(app, /function getPodcastEpisodeFollowKey\([\s\S]*?if \(!mainSeries \|\| isMedianoEpisodeFollowPodcast\(podcast\)\) return `podcast:\$\{podcastKey\}`/u);
assert.match(app, /episodeFeedRatedIds\.add\(episodeId\)/u, "rating an episode removes it from the visible feed immediately");
assert.match(app, /episodeFeedRatedIds\.has\(getEpisodeKey\(episode\)\)/u);
assert.match(app, /const expandedCount = isMobile \? 6 : 10/u);
assert.match(app, /EPISODE_FEED_MAX_AGE_MS = 5 \* 24 \* 60 \* 60 \* 1000/u);
assert.match(app, /if \(daysAgo === 0\) return "I dag"/u);
assert.match(app, /if \(daysAgo === 1\) return "I går"/u);
assert.match(app, /section\.hidden = true/u, "the feed stays absent until follow data is ready and at least one podcast is followed");
assert.match(css, /\.episode-feed-row__title[^{}]*\{[^}]*overflow-wrap: anywhere/su);
assert.match(css, /@media \(max-width: 768px\)[\s\S]*?\.episode-feed__list\.is-expanded \{ max-height: none; overflow: visible; \}/u);
assert.match(css, /prefers-reduced-motion/u);

console.log("Episode follow migration and PC/mobile feed contract passed.");
