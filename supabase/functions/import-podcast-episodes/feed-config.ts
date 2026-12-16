import { MEDIANO_SITE_RSS_URL, PUBLIC_MEDIANO_RSS_URL, buildMedianoPublicFeedRoutes } from "./mediano-routing.mjs";
import { DJAEVLEN_FEED_KEY, DJAEVLEN_FEED_URL, DJAEVLEN_IMPORT_LABEL, DJAEVLEN_SOURCE } from "./djaevlen-routing.mjs";
import { BAKSPEJL_FEED_KEY, BAKSPEJL_FEED_URL, BAKSPEJL_IMPORT_LABEL, BAKSPEJL_SOURCE } from "./bakspejl-routing.mjs";
import { KROP_MANUAL_LINKS } from "./manual-podimo.ts";
import { RADIO_IIII_FEED_KEY, RADIO_IIII_FEED_URL } from "./radio-iiii-routing.mjs";
import {
  HISTORIEN_OM_ALT_PODIMO_CROSSWALK,
  HISTORIEN_OM_ALT_PODIMO_INITIAL_NEW_GUIDS,
  HISTORIEN_OM_ALT_PODIMO_UNRESOLVED_GUIDS
} from "./historien-om-alt-podimo-identity.ts";
import { FRIHEDSBREVET_NEWSLETTERS } from "./frihedsbrevet-newsletters.mjs";
import { FRIHEDSBREVET_PODCASTS } from "./frihedsbrevet-podcasts.mjs";

export type FeedFormat = "rss" | "radio4_json" | "dr_lyd_next_data" | "apple_podcasts_html" | "podimo_graphql" | "fri_mads_article_json" | "frihedsbrevet_article_json" | "frihedsbrevet_podcast_json";

export type FeedRouteMatcher = {
  // Regular expressions are evaluated against normalized, case-folded text.
  patterns?: RegExp[];
  // Aliases are normalized and matched as literal phrases.
  aliases?: string[];
  // Prefixes require a title-start match and an explicit title separator.
  prefixes?: string[];
  // Literal starts are reserved for verified series conventions that continue
  // in prose rather than with an explicit title separator.
  startsWith?: string[];
  // Whole words are matched only in the configured field. Use this for a
  // verified series name that may appear away from the title prefix.
  words?: string[];
};

export type FeedRoute = {
  key: string;
  // A null target marks a recognized series that must be reported but not persisted.
  podcast_key: string | null;
  title?: FeedRouteMatcher;
  description?: FeedRouteMatcher;
  // Exact public RSS category labels. Category routes are only evaluated as a
  // fallback and are restricted to the official Mediano site feed in core.ts.
  categories?: string[];
  // A higher value resolves an intentional, verified overlap within an
  // umbrella registry. Routes with the same priority remain ambiguous.
  priority?: number;
  // Exact source episode identities for verified exceptions only.
  external_guids?: string[];
};

export type FeedConfig = {
  // Normal feeds use this as their episode destination. Umbrella feeds use it
  // as their import-run label and route each item with `routes` instead.
  podcast_key: string;
  source: string;
  feed_url: string;
  // Optional official DR radio API fallback for a page adapter when DR Lyd
  // returns an explicit access denial. This is code-owned, never Sheet input.
  dr_radio_api_url?: string;
  format?: FeedFormat;
  // Only code-owned configs and the frozen approved Sheet-feed baseline are
  // scheduled. A metadata-only new/changed feed is kept disabled until reviewed.
  enabled?: boolean;
  // Generated sheet entries are replaced from PODCASTS_JSON_URL at runtime.
  generated_from_sheet?: boolean;
  apple_show_id?: string;
  podcast_id?: string;
  podimo_show_id?: string;
  // Canonical public show URL used to build the episode page URL. This must be
  // configured per show; adapters must not infer a show slug from a title.
  podimo_show_url?: string;
  // Optional exact identity pins for single-show RSS sources.
  expected_rss_channel_title?: string;
  expected_external_guid_prefix?: string;
  // Reject an ambiguous feed before importing any item if any GUID repeats.
  expected_rss_unique_guids?: boolean;
  // Pipeline-attested identities for new ordinary RSS feeds. These exact
  // pins are generated from the official show page and feed, never Sheet-only.
  expected_rss_channel_link?: string;
  expected_rss_self_url?: string;
  expected_rss_publisher?: string;
  auto_verified_rss?: boolean;
  // Reviewed archive feeds retain GUID ownership checks without the auto-discovery 50-item window.
  reviewed_rss_archive?: { guid_pattern: RegExp; manual_guids?: readonly string[]; max_pages?: number };
  // A shared RSS feed may contain a previous show's archive. These
  // code-owned bounds require a verified premiere date, GUID anchors, and an
  // exact GUID shape before any post-premiere entries can be imported.
  rss_publication_boundary?: {
    not_before: string;
    required_guids: string[];
    guid_pattern: string;
  };
  // A reviewed code-owned source can supersede a stale provider locator in the Sheet.
  supersedes_sheet_feed?: boolean;
  owned_podcast_keys?: string[];
  routes?: FeedRoute[];
  metadata_only?: boolean;
  dedupe_by_episode_url_with_sources?: string[];
  // Some canonical permalink sources require an exact URL collision check
  // across all current sources before introducing a new episode identity.
  dedupe_by_episode_url_globally?: boolean;
  manual_identity_links?: typeof KROP_MANUAL_LINKS;
  // Version-controlled evidence for an exact same-show RSS relocation. Never
  // populate from Sheet input; changed GUIDs require a separate identity plan.
  reviewed_sheet_feeds?: Array<{ from_url: string; to_url: string; same_show_and_guids: true; evidence: string }>;
  // Optional code-owned guard for a deliberately staged RSS relocation. Sheet
  // metadata cannot set this or use it to activate a new feed.
  sheet_feed_change?: { from_url: string; to_url: string; minimum_guid_overlap: number };
  // Historically mapped Podimo sources are enabled from the Sheet only after
  // the ordinary same-source episode lookup proves GUID continuity.
  podimo_history_overlap_minimum?: number;
  // Exact, code-approved Podcast-ID + Podimo UUID pair must be present in the
  // current Sheet before this otherwise-disabled adapter can be scheduled.
  sheet_podimo_identity_required?: boolean;
  podimo_public_rss_identity_required?: boolean;
  podimo_catalogue_id?: string;
  apple_collection_id?: string;
  // Narrow ART19-to-Podimo transition. Cross-source identities are pinned by
  // immutable GUIDs; unresolved historical IDs are held out; unseen future
  // episodes must have a season/episode title and publication after the cutover.
  podimo_transition?: {
    historical_source: string;
    crosswalk: ReadonlyArray<{ podimo_guid: string; legacy_guid: string }>;
    unresolved_guids: readonly string[];
    initial_new_guids: readonly string[];
    future_episode_not_before: string;
  };
  frihedsbrevet_newsletter_slug?: string;
  frihedsbrevet_podcast_slug?: string;
};

export type FeedConfigMap = Record<string, FeedConfig>;

// Supplemental public DR Lyd metadata sources. Keep historical RSS sources active
// and deduplicate by canonical episode_url rather than changing stored GUIDs.
export const DJAEVLEN_LYD_FULL_FEED_KEY = "djaevlen_lyd_full";
export const BAKSPEJL_LYD_FULL_FEED_KEY = "bakspejl_lyd_full";
export const TYRAN_MACIAS_LYD_FULL_FEED_KEY = "tyran_macias_lyd_full";
export const TYRAN_MARCOS_LYD_FULL_FEED_KEY = "tyran_marcos_lyd_full";
export { RADIO_IIII_FEED_KEY };

const KRIMILAND_RSS = "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/14a56dcd-916d-49f6-9f69-ad4800e69178/132a6534-d359-4aa6-977b-ad4800e69182/podcast.rss";

const RSS_UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const ACAST_GUID = /^[0-9a-f]{24}$/;

function reviewedArchive(config: Required<Pick<FeedConfig,
  "podcast_key" | "source" | "feed_url" | "expected_rss_channel_title" | "expected_rss_channel_link" |
  "expected_rss_publisher" | "reviewed_rss_archive">> & Pick<FeedConfig, "expected_rss_self_url">): FeedConfig {
  return { format: "rss", expected_rss_unique_guids: true, expected_rss_self_url: config.feed_url, ...config };
}

export const FEED_CONFIGS: FeedConfigMap = {
  // catalogue-v1-4df0ebee
  cramerhuset: reviewedArchive({
    podcast_key: "cramerhuset",
    source: "cramerhuset_rss",
    feed_url: "https://rss.libsyn.com/shows/603710/destinations/5255600.xml",
    expected_rss_channel_title: "Cramerhuset",
    expected_rss_channel_link: "https://sites.libsyn.com/603710",
    expected_rss_publisher: "Jonas Oliver Cramer",
    reviewed_rss_archive: { guid_pattern: RSS_UUID }
  }),
  // catalogue-v1-29531f93
  radio4_tar_jeg_fejl: reviewedArchive({
    podcast_key: "ta'r jeg fejl",
    source: "radio4_tar_jeg_fejl_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/71e381a2-b9a2-4bbf-8c94-b1c7007b6c64/859b8ea2-c8ca-4aa7-8160-b1c7007cc4d8/podcast.rss",
    expected_rss_channel_title: "Ta'r jeg fejl?",
    expected_rss_channel_link: "https://radio4.dk/podcasts/tager-jeg-fejl",
    expected_rss_publisher: "RADIO IIII",
    reviewed_rss_archive: { guid_pattern: RSS_UUID, max_pages: 6 }
  }),
  // catalogue-v1-84c458c4
  dr_maa_jeg_leve_mens_du_forsvinder: reviewedArchive({
    podcast_key: "må jeg leve mens du forsvinder",
    source: "dr_maa_jeg_leve_mens_du_forsvinder_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/maa-jeg-leve-mens-du-forsvinder",
    expected_rss_channel_title: "Må jeg leve mens du forsvinder?",
    expected_rss_channel_link: "https://www.dr.dk/lyd/p1/maa-jeg-leve-mens-du-forsvinder-6641319150200",
    expected_rss_publisher: "DR",
    reviewed_rss_archive: { guid_pattern: /^1612\d{7}$/ }
  }),
  // catalogue-v1-fed807c1
  cepos_bag_om_nyhederne: reviewedArchive({
    podcast_key: "bag om nyhederne",
    source: "cepos_bag_om_nyhederne_rss",
    feed_url: "https://anchor.fm/s/fb93118c/podcast/rss",
    expected_rss_channel_title: "Bag Om Nyhederne",
    expected_rss_channel_link: "Cepos.dk",
    expected_rss_publisher: "CEPOS",
    reviewed_rss_archive: { guid_pattern: RSS_UUID }
  }),
  // catalogue-v1-6688fff8
  divaernes_dilemmaer: reviewedArchive({
    podcast_key: "divaernes dilemmaer",
    source: "divaernes_dilemmaer_rss",
    feed_url: "https://feeds.acast.com/public/shows/divaernes-dilemmaerny",
    expected_rss_channel_title: "Divaernes Dilemmaer",
    expected_rss_channel_link: "https://shows.acast.com/divaernes-dilemmaerny",
    expected_rss_publisher: "Pluto TV",
    expected_rss_self_url: "https://feeds.acast.com/public/shows/6aba64c98ec4e79ce6d5df4c",
    reviewed_rss_archive: { guid_pattern: ACAST_GUID }
  }),
  // catalogue-v1-fbacd2f6
  poej_poej: reviewedArchive({
    podcast_key: "pøj pøj",
    source: "poej_poej_rss",
    feed_url: "https://feeds.acast.com/public/shows/pj-pj",
    expected_rss_channel_title: "PØJ PØJ",
    expected_rss_channel_link: "https://shows.acast.com/pj-pj",
    expected_rss_publisher: "Jakob Thrane & Peter Werner",
    expected_rss_self_url: "https://feeds.acast.com/public/shows/64c35fb0c501f60011c7f7e5",
    reviewed_rss_archive: { guid_pattern: ACAST_GUID }
  }),
  // catalogue-v1-6dd85c9c
  anders_grau_anmelder_alt: reviewedArchive({
    podcast_key: "anders grau anmelder alt",
    source: "anders_grau_anmelder_alt_rss",
    feed_url: "https://anchor.fm/s/1167fa7e4/podcast/rss",
    expected_rss_channel_title: "Anders Grau Anmelder Alt",
    expected_rss_channel_link: "https://podcasters.spotify.com/pod/show/anders-grau2",
    expected_rss_publisher: "Anders Grau",
    reviewed_rss_archive: { guid_pattern: RSS_UUID }
  }),
  // catalogue-v1-07006e1e
  dr_p1_debat: reviewedArchive({
    podcast_key: "p1 debat",
    source: "dr_p1_debat_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/p1-debat",
    expected_rss_channel_title: "P1 Debat",
    expected_rss_channel_link: "https://www.dr.dk/lyd/p1/p1-debat-759567340000",
    expected_rss_publisher: "DR",
    reviewed_rss_archive: { guid_pattern: /^1116\d{7}$/ }
  }),
  // catalogue-v1-f36820bc
  til_volden_os_skiller: reviewedArchive({
    podcast_key: "til volden os skiller",
    source: "til_volden_os_skiller_rss",
    feed_url: "https://feeds.acast.com/public/shows/til-volden-os-skiller",
    expected_rss_channel_title: "Til volden os skiller",
    expected_rss_channel_link: "https://feeds.acast.com/public/shows/til-volden-os-skiller",
    expected_rss_publisher: "Birgitte Toft-Petersen",
    expected_rss_self_url: "https://feeds.acast.com/public/shows/63f8b8ead3264300112a70d1",
    reviewed_rss_archive: { guid_pattern: ACAST_GUID }
  }),
  radio4_krimiland: {
    podcast_key: "krimiland",
    source: "radio4_krimiland_rss",
    feed_url: KRIMILAND_RSS,
    format: "rss",
    expected_rss_channel_title: "Krimiland",
    expected_rss_channel_link: "https://www.radio4.dk/program/krimiland/",
    expected_rss_self_url: KRIMILAND_RSS,
    expected_rss_publisher: "RADIO IIII",
    expected_rss_unique_guids: true,
    reviewed_rss_archive: {
      guid_pattern: /^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\d{12}_krimiland)$/,
      manual_guids: [
        // Dagmar Overbye
        "9e323efe-4d27-47a2-9f88-b28100422344",
        "7549471a-5847-4f97-ab4f-b2810040b159",
        "198a6ec5-4eaa-46c0-81e3-b281003f54d6",
        // Attentater på amerikanske præsidenter
        "976bc10a-20f7-4f4c-9dc5-b2340042157d",
        "371c7e1b-3fb1-4d8d-99f2-b22d0042209d",
        // Charles Manson
        "24849d03-9abd-4a7f-9cda-b18f004a6e74",
        "6fea312a-6e07-4999-af2a-b18800423652",
        "1b4d0952-192e-4e66-8e3c-b181004226d6",
        "dfa707c0-6f03-47fd-bfbd-b17a0042272e",
        "288609de-7586-4685-99dd-b0e80066983a",
        "783083a7-2b51-4af8-bc97-b0e100669a0a",
        "5cf4e652-15c2-4f1d-aa35-b0da00668fe9",
        "4368a4eb-9157-4243-84cb-b0a90054c2ec",
        "57884591-0811-4d16-846e-b0a20054c098",
        "d8e598c4-397a-427e-ac69-b09b0054bee2",
        "5f28774d-0a43-4289-92de-b09400611892",
        "46417cc1-903d-4060-b2ce-b08d0054c3fc",
        "3fd0b4f2-21aa-4faf-befa-b08600821cf0",
        "e1d62c50-ba2f-41eb-bb9f-b07f0054bc32",
        "0fd9db08-bd75-4071-99e0-b0780054c20e",
      ]
    }
  },
  fri_mads_official_articles: {
    podcast_key: "fri mads",
    source: "fri_mads_official_article",
    feed_url: "https://podcastlisten.dk/data/fri-mads-articles.json",
    format: "fri_mads_article_json",
    // The public metadata is generated by the existing daily official-overview
    // discovery and uses the existing normal feed-import cadence.
    dedupe_by_episode_url_globally: true
  },
  ...Object.fromEntries(FRIHEDSBREVET_NEWSLETTERS.map((newsletter) => [
    `frihedsbrevet_${newsletter.slug.replace(/-/gu, "_")}`,
    {
      podcast_key: newsletter.podcastKey,
      source: newsletter.source,
      feed_url: newsletter.feedUrl,
      format: "frihedsbrevet_article_json" as const,
      frihedsbrevet_newsletter_slug: newsletter.slug,
      dedupe_by_episode_url_globally: true
    }
  ])),
  ...Object.fromEntries(FRIHEDSBREVET_PODCASTS.map((podcast) => [
    `frihedsbrevet_${podcast.slug.replace(/-/gu, "_")}`,
    {
      podcast_key: podcast.podcastKey,
      source: podcast.source,
      feed_url: podcast.feedUrl,
      format: "frihedsbrevet_podcast_json" as const,
      frihedsbrevet_podcast_slug: podcast.slug,
      dedupe_by_episode_url_with_sources: ["apple_podcasts_6818511364"],
      dedupe_by_episode_url_globally: true
    }
  ])),
  kampen_om_historien_dr: {
    podcast_key: "kampen om historien dr",
    source: "dr_kampen_om_historien_p1_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/kampen-om-historien-3.xml?format=podcast",
    format: "rss",
    expected_rss_channel_title: "Kampen om historien",
    expected_rss_unique_guids: true,
    // The feed is verified, but its import destination and historic episode
    // identities still require owner approval before activation.
    enabled: false
  },
  podimo_gangster: {
    podcast_key: "gangster",
    source: "podimo_gangster",
    feed_url: "https://graphql.podimo.com/graphql",
    format: "podimo_graphql",
    podcast_id: "e340d4b5-6e16-488b-961e-3624a058c077",
    podimo_show_url: "https://open.podimo.com/podcast/e340d4b5-6e16-488b-961e-3624a058c077"
  },
  podimo_styr_pa_historien: {
    podcast_key: "styr på historien",
    source: "podimo_styr_pa_historien",
    feed_url: "https://graphql.podimo.com/graphql",
    format: "podimo_graphql",
    podcast_id: "3717c2b0-c85f-43bb-8a28-a992018f14de",
    podimo_show_url: "https://podimo.com/dk/shows/styr-pa-historien",
    podimo_catalogue_id: "catalogue-v1-4a74e834",
    // Runtime activation requires an exact Podcast-ID + open.podimo show-ID
    // match in the current catalogue sheet.
    sheet_podimo_identity_required: true,
    enabled: false
  },
  podimo_public_rss_politik_for_viderekomne_med_sos_og_huxi: {
    podcast_key: "politik for viderekomne med søs og huxi",
    source: "podimo_rss_politik_for_viderekomne_med_sos_og_huxi",
    feed_url: "https://feeds.simplecast.com/JE_rplcf",
    format: "rss",
    podimo_show_url: "https://podimo.com/dk/shows/politik-for-viderekomne-med-sos-huxi",
    podimo_show_id: "3520dd9b-1787-4183-b091-aaa5ebd74a5b",
    podimo_catalogue_id: "catalogue-v1-047662a4",
    apple_collection_id: "6833021858",
    podimo_public_rss_identity_required: true,
    expected_rss_channel_title: "Politik for viderekomne - med Søs & Huxi",
    expected_rss_channel_link: "https://politik-for-viderekomne-med-sos-huxi.simplecast.com",
    expected_rss_self_url: "https://feeds.simplecast.com/JE_rplcf",
    expected_rss_publisher: "Podimo Studios",
    expected_rss_unique_guids: true,
    auto_verified_rss: true
  },
  sig_noget_klogt_omny: {
    podcast_key: "sig noget klogt",
    source: "omny_sig_noget_klogt_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/658a58e7-b8a0-4210-b45c-b118008ddee5/714649ec-193a-45d1-9638-b118008ddef3/podcast.rss",
    format: "rss",
    expected_rss_channel_title: "Sig noget klogt",
    rss_publication_boundary: {
      // Verified first publication date. The source is shared with the
      // historical "Under gulvtæppet" archive, so earlier items are excluded.
      not_before: "2026-10-28",
      required_guids: [
        "93ac0c93-55eb-4224-a8da-b4f000b887a2",
        "5dee2725-781b-4109-b0ba-b4f700db5f68"
      ],
      guid_pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    }
  },
  "podimo_krop_til_salg": {
    podcast_key: "krop til salg",
    source: "podimo_krop_til_salg",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "616ec836-7d90-4c98-8ad3-9cea17e067e1",
    podimo_show_url: "https://podimo.com/dk/shows/krop-til-salg",
    manual_identity_links: KROP_MANUAL_LINKS
  },
  "podimo_q_og_co": {
    podcast_key: "q og co",
    source: "podimo_q_og_co",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "1aba8d20-8fbd-4606-aed0-1329f597cf32",
    podimo_show_url: "https://podimo.com/dk/shows/q-og-co",
    podimo_history_overlap_minimum: 3
  },
  "podimo_historien_om_alt": {
    podcast_key: "historien om alt",
    source: "podimo_historien_om_alt",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "138a7a8f-7248-4801-83b5-7b499ffc7241",
    podimo_show_url: "https://podimo.com/dk/shows/simon-jul-rane-willerslev",
    enabled: false,
    sheet_podimo_identity_required: true,
    dedupe_by_episode_url_with_sources: ["sheet_historien_om_alt_rss"],
    podimo_transition: {
      historical_source: "sheet_historien_om_alt_rss",
      crosswalk: HISTORIEN_OM_ALT_PODIMO_CROSSWALK,
      unresolved_guids: HISTORIEN_OM_ALT_PODIMO_UNRESOLVED_GUIDS,
      initial_new_guids: HISTORIEN_OM_ALT_PODIMO_INITIAL_NEW_GUIDS,
      future_episode_not_before: "2026-11-04T00:00:00.000Z"
    }
  },
  [DJAEVLEN_FEED_KEY]: {
    // The historical source is the GUID/episode identity namespace. Routes
    // are populated only from the runtime catalogue before this feed activates.
    podcast_key: DJAEVLEN_IMPORT_LABEL,
    source: DJAEVLEN_SOURCE,
    feed_url: DJAEVLEN_FEED_URL,
    routes: [],
    enabled: false
  },
  [BAKSPEJL_FEED_KEY]: { podcast_key: BAKSPEJL_IMPORT_LABEL, source: BAKSPEJL_SOURCE, feed_url: BAKSPEJL_FEED_URL, routes: [], enabled: false },
  // DR's RSS carries full episodes but can lag the newest DR Lyd releases.
  // Use the official page to get current full-episode metadata when available.
  // Only catalogue-approved destination series are ever imported.
  [DJAEVLEN_LYD_FULL_FEED_KEY]: {
    podcast_key: DJAEVLEN_IMPORT_LABEL,
    source: "dr_lyd_djaevlen_full",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/special-radio/djaevlen-i-detaljen-1865892085000",
    dedupe_by_episode_url_with_sources: [DJAEVLEN_SOURCE],
    routes: [],
    enabled: false
  },
  [BAKSPEJL_LYD_FULL_FEED_KEY]: {
    podcast_key: BAKSPEJL_IMPORT_LABEL,
    source: "dr_lyd_bakspejl_full",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/special-radio/bakspejl-2868092680000",
    dedupe_by_episode_url_with_sources: [BAKSPEJL_SOURCE],
    routes: [],
    enabled: false
  },
  // Exact DR child-series pages expose full episodes where the umbrella RSS
  // only has short migration teasers. Keep these adapters explicitly disabled
  // until a separate import-activation review approves production routing.
  [TYRAN_MACIAS_LYD_FULL_FEED_KEY]: {
    podcast_key: "tyran-auto-v1-08d0021f",
    source: "dr_lyd_tyran_macias_full",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/p3/tyran-macias-6641072699897",
    enabled: false
  },
  [TYRAN_MARCOS_LYD_FULL_FEED_KEY]: {
    podcast_key: "marcos",
    source: "dr_lyd_tyran_marcos_full",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/p3/tyran-marcos-6641325831949",
    enabled: false
  },
  "podimo_grebet_af_gvfb": {
    podcast_key: "grebet af gvfb",
    source: "podimo_grebet_af_gvfb",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "54f85576-6b0e-4da9-b56a-b1298272ed2b",
    podimo_show_url: "https://podimo.com/dk/shows/grebet-af-gvfb",
    owned_podcast_keys: ["romantik pa hotellet"],
    routes: [
      { key: "hotel_romantik", podcast_key: "romantik pa hotellet", title: { aliases: ["Hotel Romantik", "Romantik på Hotellet"] }, description: { aliases: ["Hotel Romantik"] } },
      { key: "gift_ved_forste_blik", podcast_key: "grebet af gvfb", description: { aliases: ["Gift ved første blik"] }, external_guids: ["beaa8a13-edc9-4670-85f9-dd4948f543b3"] }
    ]
  },
  "podimo_livet_ifolge_emil_og_thomas": {
    podcast_key: "livet ifølge emil og thomas",
    source: "podimo_livet_ifolge_emil_og_thomas",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "274d3039-b004-4c08-87bf-6b0f952093fb",
    podimo_show_url: "https://podimo.com/dk/shows/274d3039-b004-4c08-87bf-6b0f952093fb"
  },
  "mediano_public": {
    // Import-run compatibility label; each destination is set by title routing.
    podcast_key: "mediano superliga",
    source: "mediano_public_rss",
    feed_url: PUBLIC_MEDIANO_RSS_URL,
    // Production all-feed activation follows two verified manual imports.
    enabled: true,
    routes: buildMedianoPublicFeedRoutes()
  },
  "mediano_site": {
    // Supplemental public-site metadata; never a replacement for Spreaker.
    podcast_key: "mediano superliga",
    source: "mediano_site_rss",
    feed_url: MEDIANO_SITE_RSS_URL,
    enabled: true,
    metadata_only: true,
    dedupe_by_episode_url_with_sources: ["mediano_public_rss"],
    routes: buildMedianoPublicFeedRoutes()
  },
  "apple_1575533784": {
    podcast_key: "mads og a holdet",
    source: "apple_podcasts_1575533784",
    format: "apple_podcasts_html",
    feed_url: "https://podcasts.apple.com/dk/podcast/id1575533784",
    apple_show_id: "1575533784",
    enabled: true
  },
  "apple_6818511364": {
    podcast_key: "eksterne affaerer r8dio frihedsbrevet",
    source: "apple_podcasts_6818511364",
    format: "apple_podcasts_html",
    feed_url: "https://podcasts.apple.com/dk/podcast/id6818511364",
    apple_show_id: "6818511364",
    enabled: true,
    dedupe_by_episode_url_with_sources: ["frihedsbrevet_eksterne_affaerer_official"]
  },
  "genstart": {
    podcast_key: "genstart",
    source: "dr_genstart_rss",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/special-radio/genstart-2642056922000",
    dr_radio_api_url: "https://api.dr.dk/radio/v2/series/genstart-2642056922000/episodes?limit=50"
  },

  "dobbeltliv_dr_rss": {
    podcast_key: "dobbeltliv",
    source: "dr_dobbeltliv_rss",
    format: "rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/bedraget",
    expected_rss_channel_title: "Dobbeltliv",
    expected_external_guid_prefix: "1612259280",
    expected_rss_unique_guids: true
  },

  "podimo_112_for_parforhold": {
    podcast_key: "112 for parforhold",
    source: "podimo_112_for_parforhold",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "556dfd00-ae31-49b0-a346-0bf66eb9b0e3",
    podimo_show_url: "https://podimo.com/dk/shows/112-for-parforhold"
  },

  "det_vi_taler_om": {
    podcast_key: "det vi taler om",
    source: "radio4_det_vi_taler_om_rss",
    format: "radio4_json",
    feed_url: "https://radio4.dk/api/programs/1569c4cf-003d-492d-945b-b39800d86f5d/episodes?orderBy=published&order=desc&limit=25"
  },

  [RADIO_IIII_FEED_KEY]: {
    // One official program API supplies every guest season. Runtime routes use
    // exact GUIDs and are enabled only from the verified RADIO IIII catalogue.
    podcast_key: "radio iii et kapitel for sig",
    source: "radio_iiii_et_kapitel_for_sig_api",
    format: "radio4_json",
    feed_url: RADIO_IIII_FEED_URL,
    routes: [],
    enabled: false
  },

  "morkeland": {
    podcast_key: "mørkeland",
    source: "podplay_morkeland_rss",
    feed_url: "https://rss.podplaystudio.com/1032.xml"
  },

  "podimo_verdens_klogeste_land": {
    podcast_key: "verdens klogeste land",
    source: "podimo_verdens_klogeste_land",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "d0c2f206-9e2b-4ec6-9071-c5155c48accd",
    podimo_show_url: "https://podimo.com/dk/shows/verdensklogesteland"
  },

  "podimo_smat_braendbart": {
    podcast_key: "smat brændbart",
    source: "podimo_smat_braendbart",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "0db490b8-907e-4f35-bd48-60eae9f8805b",
    podimo_show_url: "https://podimo.com/dk/shows/smat-braendbart"
  },

  "podimo_sidste_nedtaelling": {
    podcast_key: "sidste nedtælling",
    source: "podimo_sidste_nedtaelling",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "cf50f8b4-eb76-4eec-a355-b4e99e4e30bf",
    podimo_show_url: "https://podimo.com/dk/shows/cf50f8b4-eb76-4eec-a355-b4e99e4e30bf",
    enabled: false,
    sheet_podimo_identity_required: true
  },

  "borgen_unplugged_2_0": {
    podcast_key: "borgen unplugged 2 0",
    source: "soundcloud_borgen_unplugged_rss",
    feed_url: "https://feeds.soundcloud.com/users/soundcloud:users:154832827/sounds.rss"
  },

  "tipsbladet_lyd": {
    // The import-run table requires a podcast key. Episode destinations below
    // are authoritative; this existing key is only the run's compatibility label.
    podcast_key: "transfer talk",
    source: "buzzsprout_tipsbladet_lyd_rss",
    feed_url: "https://feeds.buzzsprout.com/2307562.rss",
    routes: [
      {
        // The independent free relaunch lives under this distinct Google Sheets Podcast-ID.
        // Title-only markers avoid accidental matches in other series' descriptions.
        key: "transferguru_tipsbladet",
        podcast_key: "transferguru tipsbladet",
        title: { patterns: [/^transferguru\s*[:|–—-]\s*.+/i, /\|\s*transferguru(?:\s*[-–—]\s*(?:episode|afsnit)\s*\d+)?\s*$/i] }
      },
      {
        key: "transfer_talk",
        podcast_key: "transfer talk",
        title: { patterns: [/\btransfer\s*[- ]?\s*talk\b/i] },
        description: { patterns: [/\btransfer\s*[- ]?\s*talk\b/i] }
      },
      {
        key: "spillet_bag_spillet",
        podcast_key: "spillet bag spillet",
        title: { patterns: [/\bspillet\s+bag\s+spillet\b/i] },
        description: { patterns: [/\bspillet\s+bag\s+spillet\b/i] }
      },
      {
        key: "superligaens_sandheder",
        podcast_key: "superligaens sandheder",
        title: { patterns: [/\bsuperligaens\s+sandheder\b/i] },
        description: { patterns: [/\bsuperligaens\s+sandheder\b/i] }
      },
      {
        key: "femtedommer",
        podcast_key: "femtedommer",
        title: { patterns: [/\bfemtedommer\b/i] },
        description: { patterns: [/\bfemtedommer\b/i] }
      },
      {
        key: "trash_talk",
        podcast_key: null,
        title: { patterns: [/\btrash\s+talk\b/i] },
        description: { patterns: [/\btrash\s+talk\b/i] }
      }
    ]
  },

  "jagten_paa_det_evige_liv": {
    podcast_key: "jagten pa det evige liv",
    source: "dr_jagten_paa_det_evige_liv_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/jagten-paa-det-evige-liv.xml?format=podcast"
  },

  "hva_saa": {
    podcast_key: "hva sa",
    source: "simplecast_hva_saa_rss",
    feed_url: "https://feeds.simplecast.com/Sx_KSW_a"
  },

  "112_for_knuste_hjerter": {
    podcast_key: "112 for knuste hjerter",
    source: "podimo_112_for_knuste_hjerter",
    format: "podimo_graphql",
    feed_url: "https://graphql.podimo.com/graphql",
    podcast_id: "acb176b6-9a09-475e-9bab-52432506f02b",
    podimo_show_url: "https://podimo.com/dk/shows/112-for-knuste-hjerter",
    // Keep historical Spreaker rows and ratings. Exact title/date fingerprints
    // prevent the new Podimo source from creating a second episode row.
    dedupe_by_episode_url_with_sources: ["spreaker_112_for_knuste_hjerter_rss"]
  },

  "langt_fra_lognen": {
    podcast_key: "langt fra løgnen",
    source: "radio4_langt_fra_lognen_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/ef4988a6-bd27-432c-af66-b39900b38278/7d5c52ff-2f88-45c2-a2e8-b39900b38693/podcast.rss"
  },

  "dkpol": {
    podcast_key: "dkpol",
    source: "acast_dkpol_rss",
    feed_url: "https://feeds.acast.com/public/shows/61a5eeac54ee100013a59fc1"
  },

  "millionaerklubben": {
    podcast_key: "millionærklubben",
    source: "omny_millionaerklubben_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/1283f5f4-2508-4981-a99f-acb500e64dcf/27dfeb66-f61a-4fcc-aa6d-ad0800b05139/dc61232c-7e07-438e-981a-ad0800b05142/podcast.rss"
  },

  "sagen_genaabnet": {
    podcast_key: "sagen genabnet",
    source: "simplecast_sagen_genaabnet_rss",
    feed_url: "https://feeds.simplecast.com/a9oRWwkE"
  },

  "vi_ser_paa_det": {
    podcast_key: "vi ser pa det",
    source: "radio4_vi_ser_paa_det_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/e44b8d36-d752-41df-81f5-b2eb00b5cd69/60cece64-81a0-4758-b200-b2eb00b5d2b9/podcast.rss"
  },

  "marcus_og_realitypanelet": {
    podcast_key: "marcus og realitypanelet",
    source: "spreaker_marcus_og_realitypanelet_rss",
    feed_url: "https://www.spreaker.com/show/5669466/episodes/feed"
  },

  "se_og_hor_lige_her": {
    podcast_key: "se og hor lige her",
    source: "spreaker_se_og_hor_lige_her_rss",
    feed_url: "https://www.spreaker.com/show/7077680/episodes/feed",
    format: "rss",
    enabled: true,
    expected_rss_self_url: "https://www.spreaker.com/show/7077680/episodes/feed",
    expected_external_guid_prefix: "https://api.spreaker.com/episode/",
    supersedes_sheet_feed: true
  },

  "borgerlig_tabloid": {
    podcast_key: "borgerlig tabloid",
    source: "omny_borgerlig_tabloid_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/1283f5f4-2508-4981-a99f-acb500e64dcf/a8df889a-1ef0-40fd-94bb-af1e00cff416/89869564-4bca-4df0-bca3-af1e00d05284/podcast.rss"
  },

  "magten": {
    podcast_key: "magten",
    source: "dr_magten_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/slotsholmen"
  },

  "frontlinjen": {
    podcast_key: "frontlinjen",
    source: "omny_frontlinjen_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/26a394b6-bb29-44cb-86ae-ad4800e68f25/53456d7d-3279-4ec3-916e-ad4800e68f2e/podcast.rss"
  },

  "sig_det_loegn": {
    podcast_key: "sig det løgn",
    source: "omny_sig_det_loegn_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/5dc13326-10a9-4001-a42a-ae89005d1415/ec5db2e9-c7c2-4115-b6a7-ae89005efd15/podcast.rss"
  },

  "aegte_par": {
    podcast_key: "ægte par",
    source: "omny_aegte_par_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/2ea14cbf-00be-4ae3-b533-b43200757bdf/a02ea517-5ab2-40ee-aadd-b43200758166/podcast.rss"
  },

  "aftalt_spil": {
    podcast_key: "aftalt spil",
    source: "omny_aftalt_spil_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/6c770d83-49db-4a52-8c1c-b4630072714a/c841749c-e2b8-4d8c-a0f6-b46300727593/podcast.rss"
  },

  "alt_det_vi_arver": {
    podcast_key: "alt det vi arver",
    source: "omny_alt_det_vi_arver_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/07431c6a-28a1-4961-987a-b47200d1be71/3a38300d-b692-4cf5-8a6e-b47200d1c322/podcast.rss"
  },

  "boernefri": {
    podcast_key: "børnefri",
    source: "omny_boernefri_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/262c3b36-6d2a-46cc-b4ff-b1c6008964f3/2383e53e-c396-4a36-bbb7-b1c6008c379a/podcast.rss"
  },

  "boersen_braender": {
    podcast_key: "børsen brænder",
    source: "omny_boersen_braender_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/a9a80167-49ec-4598-9ec5-ad4800e693e3/33f428b7-2f95-4d9d-92a8-ad4800e693e8/podcast.rss"
  },

  "du_er_ikke_alene": {
    podcast_key: "du er ikke alene",
    source: "omny_du_er_ikke_alene_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/77739099-b0ae-439a-ba42-ad4800b0bb89/7c2ff43c-f90b-4198-b81a-ad4800b0bb8e/podcast.rss"
  },

  "epstein_filerne": {
    podcast_key: "epstein filerne",
    source: "omny_epstein_filerne_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/871f2ea3-7923-4eb9-82c9-b3fd0095b10e/b7de45d1-fea4-4d85-9c75-b3fd0095b988/podcast.rss"
  },

  "europa_i_krig": {
    podcast_key: "europa i krig",
    source: "omny_europa_i_krig_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/a7be809e-e8eb-4b1d-96c6-b33000d86d0e/2f907f30-3c9b-4688-84ad-b33000d872a6/podcast.rss"
  },

  "fixerummet": {
    podcast_key: "fixerummet",
    source: "omny_fixerummet_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/d7a20df2-5d54-424f-bf7b-b1cb007ee4e6/4d0f2750-bc5d-4e70-ade2-b1cb00808e08/podcast.rss"
  },

  "har_du_hoert": {
    podcast_key: "har du hørt",
    // Apple 1851213764 identifies Nikita/Viaplay. The old Omny import was
    // William Ejsing's different show: never reuse its GUID/source namespace.
    // Existing Omny rows/UUIDs remain untouched; see the UI source boundary.
    source: "transistor_har_du_hoert_nikita_rss",
    feed_url: "https://feeds.transistor.fm/har-du-hort-med-nikita-klaestrup"
  },

  "hvis_du_vil_vide_mere": {
    podcast_key: "hvis du vil vide mere",
    source: "omny_hvis_du_vil_vide_mere_rss",
    // The old OmnyContent playlist is stale; use the publisher's canonical show RSS.
    feed_url: "https://omny.fm/shows/hvis-du-vil-vide-mere/playlists/podcast.rss"
  },

  "loegn_og_morfin": {
    podcast_key: "løgn og morfin",
    source: "omny_loegn_og_morfin_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/46fcf984-bb68-4608-9842-ae6a00e09400/22bdbf38-0046-47cd-90a7-ae6a00e21e6f/podcast.rss"
  },

  "mathias_helts_talkshow": {
    podcast_key: "mathias helts talkshow",
    source: "omny_mathias_helts_talkshow_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/ad004ce7-93d5-4253-814d-b0de00e4c9e5/5ce4dab5-d3b0-4199-b796-b0de00ed4d57/podcast.rss"
  },

  "only_in_america": {
    podcast_key: "only in america",
    source: "omny_only_in_america_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/b672af00-1456-4b2e-b3c2-afbe0083aba4/e0d94ab6-e7d9-4aaa-94dd-afbe008b0d0a/podcast.rss"
  },

  "portraetalbum": {
    podcast_key: "portrætalbum",
    source: "omny_portraetalbum_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/d32c8e84-d488-459e-982c-ae1900df1a62/19111071-6b3e-469e-a67f-ae1900dfd1f2/podcast.rss"
  },

  "skytsenglen": {
    podcast_key: "skytsenglen",
    source: "omny_skytsenglen_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/c586c92c-b5ea-42ec-baf6-b2ea00b687d8/f88d9d88-9a5e-453f-afeb-b2ea00b68d19/podcast.rss"
  },

  "vaagn_lidt_op": {
    podcast_key: "vagn lidt op",
    source: "omny_vaagn_lidt_op_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/0103ecf3-d5d8-4b67-92a0-b1f700db1986/3a07fb86-54b1-4b71-86c2-b1f700ddc7b4/podcast.rss"
  },

  // BEGIN GENERATED SHEET FEEDS
  // Generated by scripts/generate-feed-config-from-podcasts.mjs. Do not edit by hand.
  "guld_og_grønne_skove": {
    podcast_key: "guld og grønne skove",
    source: "sheet_guld_og_grønne_skove_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/guld-og-groenne-skove",
    generated_from_sheet: true
  },
  "brinkmanns_briks": {
    podcast_key: "brinkmanns briks",
    source: "sheet_brinkmanns_briks_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/brinkmanns-briks",
    generated_from_sheet: true
  },
  "tabloid": {
    podcast_key: "tabloid",
    source: "sheet_tabloid_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/tabloid-3",
    generated_from_sheet: true
  },
  "tiden": {
    podcast_key: "tiden",
    source: "sheet_tiden_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/tiden",
    generated_from_sheet: true
  },
  "prompt": {
    podcast_key: "prompt",
    source: "sheet_prompt_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/prompt",
    generated_from_sheet: true
  },
  "du_lytter_til_politiken": {
    podcast_key: "du lytter til politiken",
    source: "sheet_du_lytter_til_politiken_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/8ebf283e-6f42-4edd-83fa-b17f00f7df44/34df3ad1-08b4-4095-90fc-b17f00f7e069/podcast.rss",
    generated_from_sheet: true
  },
  "livet_ifølge_emil_og_thomas": {
    podcast_key: "livet ifølge emil og thomas",
    source: "sheet_livet_ifølge_emil_og_thomas_rss",
    feed_url: "https://feeds.simplecast.com/TBCuWUyN",
    generated_from_sheet: true
  },
  "station_llll": {
    podcast_key: "station llll",
    source: "sheet_station_llll_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/ba817502-00ef-4a30-a661-b1e000d86d41/2db04a75-66a0-46a3-a869-b1e000dfe1ad/podcast.rss",
    generated_from_sheet: true
  },
  "altinget_ajour": {
    podcast_key: "altinget ajour",
    source: "sheet_altinget_ajour_rss",
    feed_url: "https://feeds.acast.com/public/shows/e0a05b05-4086-405c-9edd-1ebce8ec89b6",
    generated_from_sheet: true
  },
  "sørine_og_livskraften": {
    podcast_key: "sørine og livskraften",
    source: "sheet_sørine_og_livskraften_rss",
    feed_url: "https://audioboom.com/channels/5115932.rss",
    generated_from_sheet: true
  },
  "borgenudenfilter": {
    podcast_key: "borgenudenfilter",
    source: "sheet_borgenudenfilter_rss",
    feed_url: "https://feeds.simplecast.com/OvoXT1qQ",
    generated_from_sheet: true
  },
  "kvart_i_bold": {
    podcast_key: "kvart i bold",
    source: "sheet_kvart_i_bold_rss",
    feed_url: "https://feeds.acast.com/public/shows/60360b096386dc3ac1a645a5",
    generated_from_sheet: true
  },
  "nu_snakker_vi_om_det": {
    podcast_key: "nu snakker vi om det",
    source: "sheet_nu_snakker_vi_om_det_rss",
    feed_url: "https://rss.libsyn.com/shows/249365/destinations/1877210.xml",
    generated_from_sheet: true
  },
  "bøvlede_mænd": {
    podcast_key: "bøvlede mænd",
    source: "sheet_bøvlede_mænd_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/504fd940-e457-44cf-9019-abca00be97ea/9573e445-b7d7-47af-aee1-b448009f4a90/20e88c16-511c-4876-b945-b448009f50a0/podcast.rss%20[1]",
    generated_from_sheet: true
  },
  "lyssky": {
    podcast_key: "lyssky",
    source: "sheet_lyssky_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/lyssky",
    generated_from_sheet: true
  },
  "ikke_et_ord_om_politik": {
    podcast_key: "ikke et ord om politik",
    source: "sheet_ikke_et_ord_om_politik_rss",
    feed_url: "https://www.spreaker.com/show/5968966/episodes/feed",
    generated_from_sheet: true
  },
  "ugens_suppe": {
    podcast_key: "ugens suppe",
    source: "sheet_ugens_suppe_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/6805c8af-abba-4e80-9e1b-b13f00dd44af/4025528b-a7eb-49f7-a261-b13f00de1e25/podcast.rss",
    generated_from_sheet: true
  },
  "damerne_først": {
    podcast_key: "damerne først",
    source: "sheet_damerne_først_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/damerne-foerst",
    generated_from_sheet: true
  },
  "f_c_københavns_fanradio": {
    podcast_key: "f c københavns fanradio",
    source: "sheet_f_c_københavns_fanradio_rss",
    feed_url: "https://feeds.soundcloud.com/users/soundcloud:users:135167893/sounds.rss",
    generated_from_sheet: true
  },
  "primus_optimus_det_irrationelle_menneske": {
    podcast_key: "primus optimus det irrationelle menneske",
    source: "sheet_primus_optimus_det_irrationelle_menneske_rss",
    feed_url: "https://rss.podplaystudio.com/1091.xml",
    generated_from_sheet: true
  },
  "magtindsigt_visbys_verden": {
    podcast_key: "magtindsigt visbys verden",
    source: "sheet_magtindsigt_visbys_verden_rss",
    feed_url: "https://rss.buzzsprout.com/245087.rss",
    generated_from_sheet: true
  },
  "panser": {
    podcast_key: "panser",
    source: "sheet_panser_rss",
    feed_url: "https://rss.art19.com/panser",
    generated_from_sheet: true
  },
  "darlig_stemning": {
    podcast_key: "darlig stemning",
    source: "sheet_darlig_stemning_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/daarlig-stemning",
    generated_from_sheet: true
  },
  "bagstiv_sidste_censurfri_zone": {
    podcast_key: "bagstiv sidste censurfri zone",
    source: "sheet_bagstiv_sidste_censurfri_zone_rss",
    feed_url: "https://feeds.simplecast.com/7bDXOWbk",
    generated_from_sheet: true
  },
  "b_t_valgkamp": {
    podcast_key: "b t valgkamp",
    source: "sheet_b_t_valgkamp_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/1283f5f4-2508-4981-a99f-acb500e64dcf/9bb41e53-28fa-4a3d-899b-ad0800ae3d37/00ad7c08-8a51-46d7-8e8f-ad0800ae3d41/podcast.rss",
    generated_from_sheet: true
  },
  "reality_tjek": {
    podcast_key: "reality tjek",
    source: "sheet_reality_tjek_rss",
    feed_url: "https://feeds.acast.com/public/shows/reality-tjek",
    generated_from_sheet: true
  },
  "følsom_tonser": {
    podcast_key: "følsom tonser",
    source: "sheet_følsom_tonser_rss",
    feed_url: "https://anchor.fm/s/f5931188/podcast/rss",
    generated_from_sheet: true
  },
  "ludvigs_podcast": {
    podcast_key: "ludvigs podcast",
    source: "sheet_ludvigs_podcast_rss",
    feed_url: "https://feeds.simplecast.com/bNBKSjgq",
    generated_from_sheet: true
  },
  "absalons_radio": {
    podcast_key: "absalons radio",
    source: "sheet_absalons_radio_rss",
    feed_url: "https://rss.buzzsprout.com/883612.rss",
    generated_from_sheet: true
  },
  "voksendating": {
    podcast_key: "voksendating",
    source: "sheet_voksendating_rss",
    feed_url: "https://feeds.simplecast.com/xQXpgwsc",
    generated_from_sheet: true
  },
  "momkind_podcast": {
    podcast_key: "momkind podcast",
    source: "sheet_momkind_podcast_rss",
    feed_url: "https://feeds.simplecast.com/ngIW0Sme",
    generated_from_sheet: true
  },
  "store_penge": {
    podcast_key: "store penge",
    source: "sheet_store_penge_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/3fbe8edc-3bc4-464e-9bcf-b11100854baf/077d3658-064a-4a8d-8f3d-b11100854dff/podcast.rss",
    generated_from_sheet: true
  },
  "fries_before_guys": {
    podcast_key: "fries before guys",
    source: "sheet_fries_before_guys_rss",
    feed_url: "https://rss.libsyn.com/shows/108204/destinations/587954.xml",
    generated_from_sheet: true
  },
  "avistid": {
    podcast_key: "avistid",
    source: "sheet_avistid_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/1283f5f4-2508-4981-a99f-acb500e64dcf/fb3a977a-4990-43b8-a721-ad0800b112ce/e0860d64-3c50-4ea3-8817-ad0800b112e1/podcast.rss",
    generated_from_sheet: true
  },
  "fodboldlisten": {
    podcast_key: "fodboldlisten",
    source: "sheet_fodboldlisten_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/fodboldlisten",
    generated_from_sheet: true
  },
  "bernstein_cigaretetui": {
    podcast_key: "bernstein cigaretetui",
    source: "sheet_bernstein_cigaretetui_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/504fd940-e457-44cf-9019-abca00be97ea/d5214b28-0234-40b2-bfad-b0f300c8f317/241f965e-0d7b-4262-babc-b0f300c9f366/podcast.rss?type=ApplePremium&accessToken=eyJhbGciOiJIUzI1NiIsImtpZCI6Im40Sk1JTVFQV2tpU3pyRHpBTXBwMVEiLCJ0eXAiOiJKV1QifQ.eyJwbGF5bGlzdCI6IjI0MWY5NjVlLTBkN2ItNDI2Mi1iYWJjLWIwZjMwMGM5ZjM2NiIsImtleSI6IioifQ.AMW7bAqhVc0lP1NpGv_M-sM0qVcH_Adpsjz09ecXVvY",
    generated_from_sheet: true
  },
  "p1_morgen": {
    podcast_key: "p1 morgen",
    source: "sheet_p1_morgen_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/p1-morgen",
    generated_from_sheet: true
  },
  "i_selskab_med_q": {
    podcast_key: "i selskab med q",
    source: "sheet_i_selskab_med_q_rss",
    feed_url: "https://feeds.simplecast.com/GYgQi89q",
    generated_from_sheet: true
  },
  "friis_diplomatpost": {
    podcast_key: "friis diplomatpost",
    source: "sheet_friis_diplomatpost_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/88c335ba-6520-4de0-97b0-ad3a00d192cf/ecc6d888-f515-4503-b845-ad3d01309f8d/87ba21bb-905f-4fc1-bcf3-ae470110fd21/podcast.rss",
    generated_from_sheet: true
  },
  "tal_til_mig": {
    podcast_key: "tal til mig",
    source: "sheet_tal_til_mig_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/tal-til-mig-2",
    generated_from_sheet: true
  },
  "single": {
    podcast_key: "single",
    source: "sheet_single_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/ffb9c298-61e2-4ef9-bf96-b3a000f53480/7c14ad4f-a266-4547-b0d4-b3a000f5390c/podcast.rss",
    generated_from_sheet: true
  },
  "hemmeligheder": {
    podcast_key: "hemmeligheder",
    source: "sheet_hemmeligheder_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/hemmeligheder-2",
    generated_from_sheet: true
  },
  "stjerner_og_striber": {
    podcast_key: "stjerner og striber",
    source: "sheet_stjerner_og_striber_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/stjerner-og-striber-podcast",
    generated_from_sheet: true
  },
  "morgensutterne": {
    podcast_key: "morgensutterne",
    source: "sheet_morgensutterne_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/504fd940-e457-44cf-9019-abca00be97ea/db118a2e-3dbb-49a3-885c-afee006b4c45/fd30f5a6-7014-4670-a35c-afee006d2c1b/podcast.rss?type=ApplePremium&accessToken=eyJhbGciOiJIUzI1NiIsImtpZCI6IlZqN0FTYVJxdWs2ZWxhX3VBRzR2b3ciLCJ0eXAiOiJKV1QifQ.eyJwbGF5bGlzdCI6ImZkMzBmNWE2LTcwMTQtNDY3MC1hMzVjLWFmZWUwMDZkMmMxYiIsImtleSI6IioifQ.4Q8k8KSVlZ1PIez1w7kUgoy175IeXlXIovLE0SzIR4w",
    generated_from_sheet: true
  },
  "munkens_efterfølger": {
    podcast_key: "munkens efterfølger",
    source: "sheet_munkens_efterfølger_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/504fd940-e457-44cf-9019-abca00be97ea/0def6762-8931-4ed6-930c-b436009bca14/5afa106c-b405-4f0a-9171-b436009bce59/podcast.rss",
    generated_from_sheet: true
  },
  "bag_om_forbrydelsen": {
    podcast_key: "bag om forbrydelsen",
    source: "sheet_bag_om_forbrydelsen_rss",
    feed_url: "https://feeds.acast.com/public/shows/bag-om-forbrydelsen",
    generated_from_sheet: true
  },
  "sara_og_monopolet": {
    podcast_key: "sara og monopolet",
    source: "sheet_sara_og_monopolet_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/mads-monopolet-podcast.xml?format=podcast",
    generated_from_sheet: true
  },
  "det_sidste_maltid": {
    podcast_key: "det sidste maltid",
    source: "sheet_det_sidste_maltid_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/det-sidste-maaltid",
    generated_from_sheet: true
  },
  "børsen_morgenbriefing": {
    podcast_key: "børsen morgenbriefing",
    source: "sheet_børsen_morgenbriefing_rss",
    feed_url: "https://feed.pod.space/borsenmorgenbriefing",
    generated_from_sheet: true
  },
  "dybt_go_nat_dk": {
    podcast_key: "dybt go nat dk",
    source: "sheet_dybt_go_nat_dk_rss",
    feed_url: "https://feeds.simplecast.com/BHMUcDf_",
    generated_from_sheet: true
  },
  "du_kender_typen": {
    podcast_key: "du kender typen",
    source: "sheet_du_kender_typen_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/du-kender-typen",
    generated_from_sheet: true
  },
  "ubegribeligt": {
    podcast_key: "ubegribeligt",
    source: "sheet_ubegribeligt_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/ubegribeligt",
    generated_from_sheet: true
  },
  "flyvende_tallerken": {
    podcast_key: "flyvende tallerken",
    source: "sheet_flyvende_tallerken_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/flyvende-tallerken",
    generated_from_sheet: true
  },
  "elskovspony": {
    podcast_key: "elskovspony",
    source: "sheet_elskovspony_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/hjerteflimmer-for-voksne",
    generated_from_sheet: true
  },
  "første_række": {
    podcast_key: "første række",
    source: "sheet_første_række_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/4-division",
    generated_from_sheet: true
  },
  "anmelderne": {
    podcast_key: "anmelderne",
    source: "sheet_anmelderne_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/anmelderne",
    generated_from_sheet: true
  },
  "k_live": {
    podcast_key: "k live",
    source: "sheet_k_live_rss",
    feed_url: "https://drpodcast.nu/kulturen-pa-p1/feed.xml",
    generated_from_sheet: true
  },
  "bibelen_leth_fortalt": {
    podcast_key: "bibelen leth fortalt",
    source: "sheet_bibelen_leth_fortalt_rss",
    feed_url: "https://drpodcast.nu/bibelen-leth-fortalt/feed.xml",
    generated_from_sheet: true
  },
  "skønlitteratur": {
    podcast_key: "skønlitteratur",
    source: "sheet_skønlitteratur_rss",
    feed_url: "https://drpodcast.nu/skoenlitteratur/feed.xml",
    generated_from_sheet: true
  },
  "parnasset": {
    podcast_key: "parnasset",
    source: "sheet_parnasset_rss",
    feed_url: "https://drpodcast.nu/parnasset/feed.xml",
    generated_from_sheet: true
  },
  "verdens_bedste_film": {
    podcast_key: "verdens bedste film",
    source: "sheet_verdens_bedste_film_rss",
    feed_url: "https://drpodcast.nu/verdens-bedste-film/feed.xml",
    generated_from_sheet: true
  },
  "norsken_svensken_og_dansken": {
    podcast_key: "norsken svensken og dansken",
    source: "sheet_norsken_svensken_og_dansken_rss",
    feed_url: "https://drpodcast.nu/norsken-svensken-og-dansken/feed.xml",
    generated_from_sheet: true
  },
  "popsmart": {
    podcast_key: "popsmart",
    source: "sheet_popsmart_rss",
    feed_url: "https://drpodcast.nu/popsmart/feed.xml",
    generated_from_sheet: true
  },
  "sort_søndag": {
    podcast_key: "sort søndag",
    source: "sheet_sort_søndag_rss",
    feed_url: "https://drpodcast.nu/sort-soendag/feed.xml",
    generated_from_sheet: true
  },
  "10_20_30": {
    podcast_key: "10 20 30",
    source: "sheet_10_20_30_rss",
    feed_url: "https://drpodcast.nu/10-20-30/feed.xml",
    generated_from_sheet: true
  },
  "musikquizzen": {
    podcast_key: "musikquizzen",
    source: "sheet_musikquizzen_rss",
    feed_url: "https://drpodcast.nu/musikquizzen/feed.xml",
    generated_from_sheet: true
  },
  "hvem_er_anton_westerlin": {
    podcast_key: "hvem er anton westerlin",
    source: "sheet_hvem_er_anton_westerlin_rss",
    feed_url: "https://drpodcast.nu/hvem-er-anton-westerlin/feed.xml",
    generated_from_sheet: true
  },
  "langefredag": {
    podcast_key: "langefredag",
    source: "sheet_langefredag_rss",
    feed_url: "https://drpodcast.nu/langefredag/feed.xml",
    generated_from_sheet: true
  },
  "fonk_det_er_podcast": {
    podcast_key: "fonk det er podcast",
    source: "sheet_fonk_det_er_podcast_rss",
    feed_url: "https://drpodcast.nu/fonk-det-er-podcast/feed.xml",
    generated_from_sheet: true
  },
  "formiddag_med_simpson": {
    podcast_key: "formiddag med simpson",
    source: "sheet_formiddag_med_simpson_rss",
    feed_url: "https://drpodcast.nu/formiddag-med-simpson/feed.xml",
    generated_from_sheet: true
  },
  "bangers_med_ena": {
    podcast_key: "bangers med ena",
    source: "sheet_bangers_med_ena_rss",
    feed_url: "https://drpodcast.nu/bangers-med-ena/feed.xml",
    generated_from_sheet: true
  },
  "døde_forældres_klub": {
    podcast_key: "døde forældres klub",
    source: "sheet_døde_forældres_klub_rss",
    feed_url: "https://drpodcast.nu/doede-foraeldres-klub/feed.xml",
    generated_from_sheet: true
  },
  "tættere_pa_himlen": {
    podcast_key: "tættere pa himlen",
    source: "sheet_tættere_pa_himlen_rss",
    feed_url: "https://drpodcast.nu/taettere-paa-himlen/feed.xml",
    generated_from_sheet: true
  },
  "torsdagskoncerten": {
    podcast_key: "torsdagskoncerten",
    source: "sheet_torsdagskoncerten_rss",
    format: "dr_lyd_next_data",
    feed_url: "https://www.dr.dk/lyd/p2/torsdagskoncerten-4012849570000",
    generated_from_sheet: true
  },
  "hvem_er_simon_kvamm": {
    podcast_key: "hvem er simon kvamm",
    source: "sheet_hvem_er_simon_kvamm_rss",
    feed_url: "https://drpodcast.nu/hvem-er-simon-kvamm/feed.xml",
    generated_from_sheet: true
  },
  "tyvstart": {
    podcast_key: "tyvstart",
    source: "sheet_tyvstart_rss",
    feed_url: "https://drpodcast.nu/tyvstart/feed.xml",
    generated_from_sheet: true
  },
  "kejserens_nye_klub": {
    podcast_key: "kejserens nye klub",
    source: "sheet_kejserens_nye_klub_rss",
    feed_url: "https://drpodcast.nu/kejserens-nye-klub/feed.xml",
    generated_from_sheet: true
  },
  "sommeren_21": {
    podcast_key: "sommeren 21",
    source: "sheet_sommeren_21_rss",
    feed_url: "https://drpodcast.nu/sommeren-21/feed.xml",
    generated_from_sheet: true
  },
  "forført_af_fart": {
    podcast_key: "forført af fart",
    source: "sheet_forført_af_fart_rss",
    feed_url: "https://drpodcast.nu/forfoert-af-fart/feed.xml",
    generated_from_sheet: true
  },
  "giganterne": {
    podcast_key: "giganterne",
    source: "sheet_giganterne_rss",
    feed_url: "https://drpodcast.nu/giganterne/feed.xml",
    generated_from_sheet: true
  },
  "rolf_er_rørt": {
    podcast_key: "rolf er rørt",
    source: "sheet_rolf_er_rørt_rss",
    feed_url: "https://drpodcast.nu/rolf-er-roert/feed.xml",
    generated_from_sheet: true
  },
  "liga": {
    podcast_key: "liga",
    source: "sheet_liga_rss",
    feed_url: "https://drpodcast.nu/liga/feed.xml",
    generated_from_sheet: true
  },
  "hjulmand_mennesket_lederen_landstræneren": {
    podcast_key: "hjulmand mennesket lederen landstræneren",
    source: "sheet_hjulmand_mennesket_lederen_landstræneren_rss",
    feed_url: "https://drpodcast.nu/hjulmand-mennesket-lederen-landstraeneren/feed.xml",
    generated_from_sheet: true
  },
  "gyldne_generationer_burgaard_mortensen_og_tanderup": {
    podcast_key: "gyldne generationer burgaard mortensen og tanderup",
    source: "sheet_gyldne_generationer_burgaard_mortensen_og_tanderup_rss",
    feed_url: "https://drpodcast.nu/gyldne-generationer-burgaard-mortensen-og-tanderup/feed.xml",
    generated_from_sheet: true
  },
  "ministermord": {
    podcast_key: "ministermord",
    source: "sheet_ministermord_rss",
    feed_url: "https://drpodcast.nu/ministermord/feed.xml",
    generated_from_sheet: true
  },
  "hollywood_hacket": {
    podcast_key: "hollywood hacket",
    source: "sheet_hollywood_hacket_rss",
    feed_url: "https://drpodcast.nu/kup-hollywood-hacket/feed.xml",
    generated_from_sheet: true
  },
  "klatretyven_i_paris": {
    podcast_key: "klatretyven i paris",
    source: "sheet_klatretyven_i_paris_rss",
    feed_url: "https://drpodcast.nu/kup-klatretyven-i-paris/feed.xml",
    generated_from_sheet: true
  },
  "piger_pa_piller": {
    podcast_key: "piger pa piller",
    source: "sheet_piger_pa_piller_rss",
    feed_url: "https://drpodcast.nu/piger-paa-piller/feed.xml",
    generated_from_sheet: true
  },
  "huller_i_historien": {
    podcast_key: "huller i historien",
    source: "sheet_huller_i_historien_rss",
    feed_url: "https://drpodcast.nu/huller-i-historien/feed.xml",
    generated_from_sheet: true
  },
  "verdens_navle": {
    podcast_key: "verdens navle",
    source: "sheet_verdens_navle_rss",
    feed_url: "https://drpodcast.nu/verdens-navle/feed.xml",
    generated_from_sheet: true
  },
  "ring_til_trine": {
    podcast_key: "ring til trine",
    source: "sheet_ring_til_trine_rss",
    feed_url: "https://drpodcast.nu/ring-til-trine/feed.xml",
    generated_from_sheet: true
  },
  "mikies_ni_liv": {
    podcast_key: "mikies ni liv",
    source: "sheet_mikies_ni_liv_rss",
    feed_url: "https://drpodcast.nu/mikies-ni-liv/feed.xml",
    generated_from_sheet: true
  },
  "hvad_tænder_os_to": {
    podcast_key: "hvad tænder os to",
    source: "sheet_hvad_tænder_os_to_rss",
    feed_url: "https://drpodcast.nu/hvad-taender-os-to/feed.xml",
    generated_from_sheet: true
  },
  "fantasier": {
    podcast_key: "fantasier",
    source: "sheet_fantasier_rss",
    feed_url: "https://drpodcast.nu/fantasier/feed.xml",
    generated_from_sheet: true
  },
  "sex_med_p3": {
    podcast_key: "sex med p3",
    source: "sheet_sex_med_p3_rss",
    feed_url: "https://drpodcast.nu/sex-med-p3-2/feed.xml",
    generated_from_sheet: true
  },
  "hvorfor_har_jeg_ikke_en_kæreste": {
    podcast_key: "hvorfor har jeg ikke en kæreste",
    source: "sheet_hvorfor_har_jeg_ikke_en_kæreste_rss",
    feed_url: "https://drpodcast.nu/hvorfor-har-jeg-ikke-en-kaereste/feed.xml",
    generated_from_sheet: true
  },
  "er_der_liv_pa_venus": {
    podcast_key: "er der liv pa venus",
    source: "sheet_er_der_liv_pa_venus_rss",
    feed_url: "https://drpodcast.nu/er-der-liv-pa-venus/feed.xml",
    generated_from_sheet: true
  },
  "mohammed_og_julie": {
    podcast_key: "mohammed og julie",
    source: "sheet_mohammed_og_julie_rss",
    feed_url: "https://drpodcast.nu/mohammed-og-julie/feed.xml",
    generated_from_sheet: true
  },
  "signes_have": {
    podcast_key: "signes have",
    source: "sheet_signes_have_rss",
    feed_url: "https://drpodcast.nu/signes-have/feed.xml",
    generated_from_sheet: true
  },
  "hvad_ville_jesus_have_sagt": {
    podcast_key: "hvad ville jesus have sagt",
    source: "sheet_hvad_ville_jesus_have_sagt_rss",
    feed_url: "https://drpodcast.nu/hvad-ville-jesus-have-sagt/feed.xml",
    generated_from_sheet: true
  },
  "ibens_harem_18_ar_efter": {
    podcast_key: "ibens harem 18 ar efter",
    source: "sheet_ibens_harem_18_ar_efter_rss",
    feed_url: "https://drpodcast.nu/ibens-harem-18-aar-efter/feed.xml",
    generated_from_sheet: true
  },
  "supertanker": {
    podcast_key: "supertanker",
    source: "sheet_supertanker_rss",
    feed_url: "https://drpodcast.nu/supertanker/feed.xml",
    generated_from_sheet: true
  },
  "pilgrim_pa_rejse_i_troens_univers": {
    podcast_key: "pilgrim pa rejse i troens univers",
    source: "sheet_pilgrim_pa_rejse_i_troens_univers_rss",
    feed_url: "https://drpodcast.nu/pilgrim-pa-rejse-i-troens-univers/feed.xml",
    generated_from_sheet: true
  },
  "sagnfolket": {
    podcast_key: "sagnfolket",
    source: "sheet_sagnfolket_rss",
    feed_url: "https://drpodcast.nu/sagnfolket/feed.xml",
    generated_from_sheet: true
  },
  "søster_elsker_elsker_ikke": {
    podcast_key: "søster elsker elsker ikke",
    source: "sheet_søster_elsker_elsker_ikke_rss",
    feed_url: "https://drpodcast.nu/soester-elsker-elsker-ikke/feed.xml",
    generated_from_sheet: true
  },
  "gemt_i_mørket": {
    podcast_key: "gemt i mørket",
    source: "sheet_gemt_i_mørket_rss",
    feed_url: "https://drpodcast.nu/gemt-i-moerket/feed.xml",
    generated_from_sheet: true
  },
  "troldspejlet_podcast": {
    podcast_key: "troldspejlet podcast",
    source: "sheet_troldspejlet_podcast_rss",
    feed_url: "https://drpodcast.nu/troldspejlet-podcast/feed.xml",
    generated_from_sheet: true
  },
  "weekend_med_k": {
    podcast_key: "weekend med k",
    source: "sheet_weekend_med_k_rss",
    feed_url: "https://drpodcast.nu/weekend-med-k/feed.xml",
    generated_from_sheet: true
  },
  "søvnudsigten": {
    podcast_key: "søvnudsigten",
    source: "sheet_søvnudsigten_rss",
    feed_url: "https://drpodcast.nu/soevnudsigten/feed.xml",
    generated_from_sheet: true
  },
  "ro_pa_recept": {
    podcast_key: "ro pa recept",
    source: "sheet_ro_pa_recept_rss",
    feed_url: "https://drpodcast.nu/ro-paa-recept/feed.xml",
    generated_from_sheet: true
  },
  "musik_og_meditation": {
    podcast_key: "musik og meditation",
    source: "sheet_musik_og_meditation_rss",
    feed_url: "https://drpodcast.nu/musik-og-meditation/feed.xml",
    generated_from_sheet: true
  },
  "en_helvedes_fortid": {
    podcast_key: "en helvedes fortid",
    source: "sheet_en_helvedes_fortid_rss",
    feed_url: "https://drpodcast.nu/helvedes-fortid/feed.xml",
    generated_from_sheet: true
  },
  "det_perfekte_offer_iii": {
    podcast_key: "det perfekte offer iii",
    source: "sheet_det_perfekte_offer_iii_rss",
    feed_url: "https://drpodcast.nu/det-perfekte-offer-iii/feed.xml",
    generated_from_sheet: true
  },
  "pausen": {
    podcast_key: "pausen",
    source: "sheet_pausen_rss",
    feed_url: "https://drpodcast.nu/pausen/feed.xml",
    generated_from_sheet: true
  },
  "jeg_skammer_mig": {
    podcast_key: "jeg skammer mig",
    source: "sheet_jeg_skammer_mig_rss",
    feed_url: "https://drpodcast.nu/jeg-skammer-mig/feed.xml",
    generated_from_sheet: true
  },
  "vildt_naturligt": {
    podcast_key: "vildt naturligt",
    source: "sheet_vildt_naturligt_rss",
    feed_url: "https://drpodcast.nu/vildt-naturligt/feed.xml",
    generated_from_sheet: true
  },
  "vores_vejr_podcast": {
    podcast_key: "vores vejr podcast",
    source: "sheet_vores_vejr_podcast_rss",
    feed_url: "https://drpodcast.nu/vores-vejr-podcast/feed.xml",
    generated_from_sheet: true
  },
  "lægens_bord": {
    podcast_key: "lægens bord",
    source: "sheet_lægens_bord_rss",
    feed_url: "https://drpodcast.nu/laegens-bord-podcast/feed.xml",
    generated_from_sheet: true
  },
  "den_sidste_modstandsmand": {
    podcast_key: "den sidste modstandsmand",
    source: "sheet_den_sidste_modstandsmand_rss",
    feed_url: "https://drpodcast.nu/den-sidste-modstandsmand/feed.xml",
    generated_from_sheet: true
  },
  "far_har_været_i_krig": {
    podcast_key: "far har været i krig",
    source: "sheet_far_har_været_i_krig_rss",
    feed_url: "https://drpodcast.nu/radiofortaellinger/feed.xml",
    generated_from_sheet: true
  },
  "den_sandsynlige_morder": {
    podcast_key: "den sandsynlige morder",
    source: "sheet_den_sandsynlige_morder_rss",
    feed_url: "https://drpodcast.nu/den-sandsynlige-morder/feed.xml",
    generated_from_sheet: true
  },
  "sig_noget_sjovt_historien_om_dansk_stand_up": {
    podcast_key: "sig noget sjovt historien om dansk stand up",
    source: "sheet_sig_noget_sjovt_historien_om_dansk_stand_up_rss",
    feed_url: "https://drpodcast.nu/sig-noget-sjovt-historien-om-dansk-stand-up/feed.xml",
    generated_from_sheet: true
  },
  "undskyld_vi_roder": {
    podcast_key: "undskyld vi roder",
    source: "sheet_undskyld_vi_roder_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/504fd940-e457-44cf-9019-abca00be97ea/aa9b1acb-fc7d-48f6-b067-abca00beaa16/6af053db-da47-47dc-aee5-abca00c013d7/podcast.rss",
    generated_from_sheet: true
  },
  "det_vilde_vesten": {
    podcast_key: "det vilde vesten",
    source: "sheet_det_vilde_vesten_rss",
    feed_url: "https://drpodcast.nu/det-vilde-vesten/feed.xml",
    generated_from_sheet: true
  },
  "fantino_og_bonde": {
    podcast_key: "fantino og bonde",
    source: "sheet_fantino_og_bonde_rss",
    feed_url: "https://rss.podplaystudio.com/1130.xml",
    generated_from_sheet: true
  },
  "nationens_mareridt": {
    podcast_key: "nationens mareridt",
    source: "sheet_nationens_mareridt_rss",
    feed_url: "https://rss.podplaystudio.com/1134.xml",
    generated_from_sheet: true
  },
  "børsen_investor": {
    podcast_key: "børsen investor",
    source: "sheet_børsen_investor_rss",
    feed_url: "https://borsen.dk/rss/investor",
    generated_from_sheet: true
  },
  "akkurat_med_clement": {
    podcast_key: "akkurat med clement",
    source: "sheet_akkurat_med_clement_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/akkurat-med-clement.xml?format=podcast",
    generated_from_sheet: true
  },
  "sorte_tal": {
    podcast_key: "sorte tal",
    source: "sheet_sorte_tal_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/foelg-pengene.xml?format=podcast",
    generated_from_sheet: true
  },
  "hard_fork": {
    podcast_key: "hard fork",
    source: "sheet_hard_fork_rss",
    feed_url: "https://feeds.simplecast.com/6HKOhNgS",
    generated_from_sheet: true
  },
  "opkald_til_fronten": {
    podcast_key: "opkald til fronten",
    source: "sheet_opkald_til_fronten_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/genstart-dox.xml?format=podcast",
    generated_from_sheet: true
  },
  "svingdøren": {
    podcast_key: "svingdøren",
    source: "sheet_svingdøren_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/svingdoeren.xml?format=podcast",
    generated_from_sheet: true
  },
  "mord_down_under": {
    podcast_key: "mord down under",
    source: "sheet_mord_down_under_rss",
    feed_url: "https://feeds.soundcloud.com/users/soundcloud:users:998126356/sounds.rss",
    generated_from_sheet: true
  },
  "udsyn": {
    podcast_key: "udsyn",
    source: "sheet_udsyn_rss",
    feed_url: "https://api.dr.dk/podcasts/v1/feeds/orientering.xml?format=podcast&limit=100",
    generated_from_sheet: true
  },
  "den_hvide_dame": {
    podcast_key: "den hvide dame",
    source: "sheet_den_hvide_dame_rss",
    feed_url: "https://feeds.acast.com/public/shows/den-hvide-dame",
    generated_from_sheet: true
  },
  "børssnak": {
    podcast_key: "børssnak",
    source: "sheet_børssnak_rss",
    feed_url: "https://feed.podbean.com/borssnak/feed.xml",
    generated_from_sheet: true
  },
  "det_hemmeligste_af_det_hemmelige": {
    podcast_key: "det hemmeligste af det hemmelige",
    source: "sheet_det_hemmeligste_af_det_hemmelige_rss",
    feed_url: "https://www.spreaker.com/show/5326314/episodes/feed",
    generated_from_sheet: true
  },
  "ingen_dumme_spørgsmal": {
    podcast_key: "ingen dumme spørgsmal",
    source: "sheet_ingen_dumme_spørgsmal_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/414edbb4-4b91-4960-8650-ad4000dbc027/1ea4b534-d8fa-4976-a620-ad4800e69157/3f3433ec-8d39-4501-b0b8-ad4800e69161/podcast.rss",
    generated_from_sheet: true
  },
  "bliv_fri_af_psykisk_vold": {
    podcast_key: "bliv fri af psykisk vold",
    source: "sheet_bliv_fri_af_psykisk_vold_rss",
    feed_url: "https://www.spreaker.com/show/5510156/episodes/feed",
    generated_from_sheet: true
  },
  "sort_snak": {
    podcast_key: "sort snak",
    source: "sheet_sort_snak_rss",
    feed_url: "https://feeds.soundcloud.com/users/soundcloud:users:353182352/sounds.rss",
    generated_from_sheet: true
  },
  "englevingen": {
    podcast_key: "englevingen",
    source: "sheet_englevingen_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/53699e57-2829-4c09-b2d7-b17f00e847cd/193f965b-eccd-4ea5-b8c0-b17f00e84a35/podcast.rss",
    generated_from_sheet: true
  },
  "kongerækken_hos_politiken_historie": {
    podcast_key: "kongerækken hos politiken historie",
    source: "sheet_kongerækken_hos_politiken_historie_rss",
    feed_url: "https://www.omnycontent.com/d/playlist/87e48115-d0ce-4e9b-83f0-ae5b01244e0a/da273c02-f19e-4846-9fa3-b17f00c0aff9/ebd1a02b-81d7-4da2-b08f-b17f00c0b286/podcast.rss",
    generated_from_sheet: true
  },
  "saas_købmænd": {
    podcast_key: "saas købmænd",
    source: "sheet_saas_købmænd_rss",
    feed_url: "https://anchor.fm/s/10eb99934/podcast/rss",
    generated_from_sheet: true
  },
  "sa_ma_du_have_held_og_lykke_med_det": {
    podcast_key: "sa ma du have held og lykke med det",
    source: "sheet_sa_ma_du_have_held_og_lykke_med_det_rss",
    feed_url: "https://www.spreaker.com/show/6715011/episodes/feed",
    generated_from_sheet: true
  },
  "thorborgs_dagbog": {
    podcast_key: "thorborgs dagbog",
    source: "sheet_thorborgs_dagbog_rss",
    feed_url: "https://rss.buzzsprout.com/2144473.rss",
    generated_from_sheet: true
  },
  "celebkebab": {
    podcast_key: "celebkebab",
    source: "sheet_celebkebab_rss",
    feed_url: "https://feeds.acast.com/public/shows/celebkebab",
    generated_from_sheet: true
  },
  // END GENERATED SHEET FEEDS
};

// The shared scheduled import reads this list at runtime, so adding a feed
// configuration automatically includes it unless it is explicitly disabled.
export function getEnabledFeedKeys(): string[] {
  return Object.entries(FEED_CONFIGS)
    .filter(([, config]) => config.enabled !== false)
    .map(([feedKey]) => feedKey);
}
