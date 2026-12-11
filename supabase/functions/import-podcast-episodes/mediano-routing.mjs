// Shared editorial registry for the public Mediano umbrella source. A destination
// is enabled only when its stable Podcast-ID exists in the public catalogue.
export const PUBLIC_MEDIANO_RSS_URL = "https://www.spreaker.com/show/6169233/episodes/feed";
export const MEDIANO_SITE_RSS_URL = "https://www.mediano.nu/oversigt?format=rss";

const enabled = (key, canonicalTitle, podcastKey, aliases, literalStarts = [], titleWords = [], priority = 0) => ({ key, canonicalTitle, podcastKey, aliases, literalStarts, titleWords, priority, status: "enabled" });
const pending = (key, canonicalTitle, proposedPodcastKey, aliases) => ({ key, canonicalTitle, podcastKey: null, proposedPodcastKey, aliases, status: "pending_catalogue" });
const skipped = (key, canonicalTitle, aliases, reason) => ({ key, canonicalTitle, podcastKey: null, aliases, status: "skip", reason });
const pendingCategory = (key, canonicalTitle, proposedPodcastKey, aliases, categories) => ({
  key, canonicalTitle, podcastKey: null, proposedPodcastKey, aliases, categories, status: "pending_catalogue"
});

export const MEDIANO_PUBLIC_ROUTE_DEFINITIONS = [
  enabled("mediano_superliga", "Mediano Superliga", "mediano superliga", ["Mediano Superliga"]),
  enabled("max_mediano", "Max Mediano", "max mediano", ["Max Mediano", "Max Update", "Max Mediano Special"]),
  enabled("mediano_pl", "Mediano PL", "mediano pl", ["Mediano PL", "Mediano PL Special"]),
  enabled("superliga_preview", "Superliga Preview", "superliga preview", ["Superliga Preview"]),
  enabled("superliga_for_voksne", "Superliga for voksne", "superliga for voksne", ["Superliga for Voksne"]),
  enabled("klub_mediano", "Klub Mediano", "klub mediano", ["Klub Mediano"]),
  enabled("mediano_landshold", "Mediano Landshold", "mediano landshold", ["Mediano Landshold", "Landshold Special", "Landshold Preview"]),
  enabled("mediano_breaking", "Mediano Breaking", "mediano breaking", ["Mediano Breaking"]),
  enabled("fodbold_90erne", "Fodbold var bedre i 90'erne", "fodbold var bedre i 90 erne", ["Fodbold var bedre i 90'erne", "Fodbold var bedre i 90’erne"]),
  enabled("fredagsfrokosten", "Fredagsfrokosten", "fredagsfrokosten", ["Fredagsfrokosten"]),
  enabled("mediano_serie_a", "Mediano Serie A", "mediano serie a", ["Mediano Serie A"]),
  enabled("mediano_1_division", "Mediano 1. division", "mediano 1 division", ["Mediano 1. division"]),
  enabled("mediano_business", "Mediano Business", "mediano business", ["Mediano Business"]),
  enabled("mediano_la_liga", "Mediano La Liga", "mediano la liga", ["Mediano La Liga"]),
  enabled("bold_boger", "Bold & Bøger", "bold boger", ["Bold & Bøger", "Bold og Bøger"]),
  enabled("mediano_bundesliga", "Mediano Bundesliga", "mediano bundesliga", ["Mediano Bundesliga", "Bundesliga"]),
  enabled("mediano_garra", "Mediano Garra", "mediano garra", ["Mediano Garra"]),
  enabled("superliga_special", "Superliga Special", "superliga special", ["Superliga Special"]),
  enabled("mediano_2_division", "Mediano 2. division", "mediano 2 division", ["Mediano 2. division"]),
  enabled("fredagsbold", "Fredagsbold", "fredagsbold", ["Fredagsbold"]),
  enabled("mediano_championship", "Mediano Championship", "mediano championship", ["Mediano Championship"]),
  enabled("mediano_sport_perspektiv", "Mediano Sport og Perspektiv", "mediano sport og perspektiv", ["Mediano Sport og Perspektiv"]),
  enabled("mediano_q", "Mediano Q", "mediano q", ["Mediano Q", "MedianoQ"]),
  enabled("mediano_bossword", "Mediano Bossword", "mediano bossword", ["Mediano Bossword", "Bossword"]),
  enabled("mediano_marketing", "Mediano Marketing", "mediano marketing", ["Mediano Marketing"]),
  enabled("souplesse", "Souplesse", "souplesse", ["Souplesse"]),
  enabled("camp_canada", "Camp Canada", "camp canada", ["Camp Canada"]),
  enabled("minimax", "Minimax", "minimax", ["Minimax", "Mini Max"]),
  enabled("fodbold_70erne", "Fodbold var værre i 70'erne", "fodbold var værre i 70 erne", ["Fodbold var værre i 70'erne", "Fodbold var værre i 70’erne"]),
  skipped("fodboldministeriet_source_overlap", "Fodboldministeriet", ["Fodboldministeriet"], "has_dedicated_feed"),
  enabled("magasinet_jennings", "Magasinet Jennings", "magasinet jennings", ["Magasinet Jennings", "Jennings", "Jennings Ekstra"], [], ["jennings"], 1),
  // These are verified site titles. Do not route on a person's name alone.
  enabled("troels_bech_i_en_samtale", "Troels Bech i en samtale", "troels bech i en samtale", ["Troels Bech i en samtale", "Troels Bech i en samtale med Thomas Thomasberg", "Landsholdets analytiker: Mounir Akhiat"], ["Troels Bech i en samtale med "]),
  enabled("transfer_special", "Transfer Special", "transfer special", ["Transfer Special"]),
  enabled("bruchmann_ringer_til", "Brüchmann ringer til", "bruchmann ringer til", ["Brüchmann ringer til", "Bruchmann ringer til"]),
  pending("der_var_engang_et_maal", "Der var engang et mål", "der var engang et mal", ["Der var engang et mål"]),
  pending("fodboldens_kongeraekke", "Fodboldens Kongerække", "fodboldens kongeraekke", ["Fodboldens Kongerække"]),
  pending("vm_showet", "VM Showet", "vm showet", ["VM Showet"]),
  pending("em_roadshow", "EM Roadshow", "em roadshow", ["EM Roadshow"]),
  pending("mediano_story", "Mediano Story", "mediano story", ["Mediano Story"]),
  pending("superliga_update", "Superliga Update", "superliga update", ["Superliga Update"]),
  pending("bornefodboldkommissionen", "Børnefodboldkommissionen", "bornefodboldkommissionen", ["Børnefodboldkommissionen"]),
  pending("europa_magasinet", "Europa Magasinet", "europa magasinet", ["Europa Magasinet"]),
  pending("det_taktiske_vaerksted", "Det taktiske værksted", "det taktiske vaerksted", ["Det taktiske værksted"]),
  pending("pl_preview", "PL Preview", "pl preview", ["PL Preview"]),
  pending("premier_league_update", "Premier League Update", "premier league update", ["Premier League Update"]),
  pending("det_spiller_ikke", "Det spiller ikke", "det spiller ikke", ["Det spiller ikke"]),
  pending("mediano_cl", "Mediano CL", "mediano cl", ["Mediano CL"]),
  pending("mediano_futsal", "Mediano Futsal", "mediano futsal", ["Mediano Futsal"]),
  pending("mediano_vm", "Mediano VM", "mediano vm", ["Mediano VM"]),
  pending("mediano_socrates", "Mediano Sócrates", "mediano socrates", ["Mediano Sócrates"]),
  pending("mediano_talks", "Mediano Talks", "mediano talks", ["Mediano Talks"]),
  pending("hillsborough_katastrofen", "Hillsborough-katastrofen", "hillsborough katastrofen", ["Hillsborough-katastrofen 1989", "Hillsborough Dokumentar"]),
  pending("superligaens_storste_ojeblikke", "Superligaens største øjeblikke", "superligaens storste ojeblikke", ["Superligaens største øjeblikke"]),
  // The official page identifies this exclusive special as a Støt Mediano
  // episode. Keep this title alias narrowly scoped; runtime catalogue
  // verification must activate it before either umbrella can route it.
  pendingCategory(
    "stot_mediano",
    "Støt Mediano",
    "stot mediano",
    ["Mediano Special: Farvel, Christian - fra stortalent til storspiller"],
    ["Støt Mediano"]
  )
];

export function normalizeMedianoText(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("da-DK").replace(/&/g, " og ").replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizePrefix(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("da-DK").replace(/&/g, " og ").replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ").trim();
}

function escapeRegExp(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export function matchesExplicitTitlePrefix(title, aliases) {
  const normalizedTitle = normalizePrefix(title);
  return (aliases || []).some((alias) => new RegExp(
    `^${escapeRegExp(normalizePrefix(alias))}(?:$|\\s*(?::|#|[-–—|]|\\.{2,}))`, "u"
  ).test(normalizedTitle));
}

export function routeMedianoPublicTitle(title, definitions = MEDIANO_PUBLIC_ROUTE_DEFINITIONS) {
  const normalizedTitle = normalizeMedianoText(title);
  const matches = definitions.filter((definition) => (
    matchesExplicitTitlePrefix(title, definition.aliases)
    || definition.literalStarts?.some((prefix) => normalizedTitle.startsWith(prefix.toLocaleLowerCase("da-DK")))
    || definition.titleWords?.some((word) => ` ${normalizedTitle} `.includes(` ${normalizeMedianoText(word)} `))
  ));
  const highestPriority = matches.length ? Math.max(...matches.map((definition) => definition.priority || 0)) : 0;
  const prioritizedMatches = matches.filter((definition) => (definition.priority || 0) === highestPriority);
  if (prioritizedMatches.length === 1) return { status: prioritizedMatches[0].podcastKey ? "routed" : "known_no_destination", route: prioritizedMatches[0] };
  if (prioritizedMatches.length > 1) return { status: "ambiguous", routes: prioritizedMatches };
  return { status: "unmatched", routes: [] };
}

export function buildMedianoPublicFeedRoutes() {
  return MEDIANO_PUBLIC_ROUTE_DEFINITIONS.map((definition) => ({
    key: definition.key,
    podcast_key: definition.podcastKey,
    ...(definition.aliases?.length ? { title: {
      prefixes: definition.aliases,
      // Deliberately scoped to the verified Troels title convention. Other
      // Mediano routes retain their strict separator-bound prefix behavior.
      ...(definition.literalStarts?.length
        ? { startsWith: definition.literalStarts }
        : {}),
      // Jennings has verified title variants such as "JENNINGS BREAKING".
      // This remains scoped to the two feeds built from this shared registry.
      ...(definition.titleWords?.length ? { words: definition.titleWords } : {})
    } } : {}),
    ...(definition.categories?.length ? { categories: definition.categories } : {}),
    // The verified Jennings title word wins any coincident Mediano prefix.
    ...(definition.priority ? { priority: definition.priority } : {})
  }));
}

// Operational description for the public site RSS. The importer enforces
// metadata-only rows so subscriber audio can never be persisted.
export function describeStotMedianoSource() {
  return {
    source: "mediano_site_rss",
    feed_url: MEDIANO_SITE_RSS_URL,
    routes: buildMedianoPublicFeedRoutes(),
    metadata_only: true,
    activation: "catalogue_gated"
  };
}
