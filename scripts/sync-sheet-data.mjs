import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSupplementarySimilarities } from "./manual-similarity-supplements.mjs";
import { mergeAutoDiscoveredDjaevlenRows } from "./djaevlen-auto-discovery.mjs";
import { mergeAutoDiscoveredBakspejlRows } from "./bakspejl-auto-discovery.mjs";
import { mergeAutoDiscoveredRadioIIIIRows } from "./radio-iiii-auto-discovery.mjs";
import { mergeAutoDiscoveredTyranRows } from "./tyran-auto-discovery.mjs";
import { partitionSheetPodcastRows } from "./catalogue-intake.mjs";
import {
  applyManualCatalogueMetadataOverrides,
  loadManualCatalogueMetadataRegistry
} from "./manual-catalogue-metadata.mjs";

const SPREADSHEET_BASE_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQRBWQdj-WDNN3l9yxIMCCu_O2dYfP7modSODcYgJRoQDG3GYsu83W_wIFyijPx6v8l-W011zrFyOdq/pub";

const SHEETS = [
  {
    outputPath: "data/podcasts.json",
    sheetName: "Ark1",
    gid: "0"
  },
  {
    outputPath: "data/featured-reviews.json",
    sheetName: "Udvalgte vurderinger",
    gid: "1418051000"
  },
  {
    outputPath: "data/explore-clusters.json",
    sheetName: "Udforsk-klynger"
  }
];

const PODCAST_FIELDS = [
  { output: "Titel", candidates: ["Titel", "Title"] },
  { output: "Vært", candidates: ["Vært", "Vaert", "Host", "Værter"] },
  {
    output: "Vuring (1-10)",
    candidates: [
      "Vuring",
      "Vuring (1-10)",
      "Vurdering",
      "Vurdering (1-10)",
      "Vuring/Vurdering",
      "Vuring/Vurdering (1-10)",
      "Rating",
      "Score"
    ]
  },
  { output: "Genre", candidates: ["Genre"] },
  { output: "Udgiver", candidates: ["Udgiver", "Publisher"] },
  {
    output: "Hovedserie",
    candidates: ["Hovedserie", "Hoved serie", "Main series", "MainSeries", "mainSeries"]
  },
  { output: "Antal afsnit", candidates: ["Antal afsnit", "Afsnit", "Episodes"] },
  { output: "Årstal afspillet", candidates: ["Årstal afspillet", "Aarstal afspillet", "År", "Aar"] },
  { output: "Link", candidates: ["Link", "URL"] },
  { output: "Feed", candidates: ["Feed", "RSS", "RSS feed", "Episode feed"] },
  {
    output: "Afgivet vurdering",
    candidates: ["Afgivet vurdering", "Dato", "Vurderingsdato", "Bedømt"]
  },
  {
    output: "Billedlink",
    candidates: ["Billedlink", "Billedefil", "Billede", "Cover", "Image"]
  },
  {
    output: "Kort beskrivelse",
    candidates: ["Kort beskrivelse", "Kortbeskrivelse", "Beskrivelse", "Description"]
  },
  {
    output: "Lang beskrivelse",
    candidates: ["Lang beskrivelse", "Langbeskrivelse"]
  },
  {
    output: "Undervurderet perle",
    candidates: ["Undervurderet perle", "Undervurderede perler", "Underrated pearl", "Underrated"]
  },
  { output: "Uaktuel", candidates: ["Uaktuel"] },
  { output: "Placering", candidates: ["Placering", "Rank", "Rangering"] },
  { output: "Podcast-ID", candidates: ["Podcast-ID", "Podcast ID", "PodcastID"] }
];

const SECONDARY_GENRE_FIELDS = ["2. genre"];
// Optional until the source sheet adds the third genre column.
const TERTIARY_GENRE_FIELDS = ["3. genre"];
const TOPIC_FIELDS = ["Emner"];
const MANUAL_EPISODES_FIELDS = ["Episoder", "Manual episodes", "ManualEpisodes"];
const MANUAL_EPISODE_KEYS_FIELDS = ["Manual episode keys", "ManualEpisodeKeys"];
const MISROUTED_JOACHIM_PODCAST_ID = "superzoom";
const JOACHIM_PODCAST_ID = "joachim b olsen";
const MISROUTED_JOACHIM_EPISODES = Object.freeze([
  "Kapitel 1: Fodret som en foie gras-gås - Joachim B. Olsen",
  "Kapitel 2: Smidt hjem fra OL - Joachim B. Olsen",
  "Kapitel 3: Er du ikke ham Joachim Boldsen? - Joachim B. Olsen",
  "Kapitel 4: En grinagtig spidskandidat - Joachim B. Olsen",
  "Kapitel 5: Hovedet oppe i egen røv - Joachim B. Olsen"
]);
const ENGLISH_FIELDS = ["Engelsk"];
const SUPPLEMENTARY_SIMILARITIES_HEADER = "Supplerende ligheder";
const SUPPLEMENTARY_SIMILARITIES_COLUMN_INDEX = 19;
const ACCESS_TYPE_FIELDS = ["Adgang"];
const ACCESS_EVIDENCE_URL_FIELDS = ["Kilde"];
const ACCESS_CHECKED_AT_FIELDS = ["Tjekket dato"];

const EXPLORE_CLUSTER_HEADERS = [
  "Klynge-ID",
  "Titel",
  "Beskrivelse",
  "Podcast-ID'er",
  "Aktiv",
  "Specificitet",
  "Sortering"
];

const ACCESS_TYPE_VALUES = new Map([
  ["gratis", "free"],
  ["delvist", "paid"],
  ["betalt", "paid"],
  ["betaling", "paid"]
]);

const FEATURED_FIELDS = [
  { output: "Aktiv", candidates: ["Aktiv"] },
  { output: "Titel", candidates: ["Titel"] },
  { output: "Podcast-ID", candidates: ["Podcast-ID", "Podcast ID", "PodcastID"] },
  { output: "Matchtitel", candidates: ["Matchtitel"] },
  { output: "Kort vurdering", candidates: ["Kort vurdering"] },
  { output: "Historie", candidates: ["Historie", "Historie/sag"] },
  {
    output: "Fortæller",
    candidates: [
      "Fortæller",
      "Fortaeller",
      "Vært",
      "Vaert",
      "Vært/formidling",
      "Vaert/formidling",
      "Fortælling"
    ]
  },
  { output: "Lydside", candidates: ["Lydside", "Produktion"] },
  { output: "Aktualitet", candidates: ["Aktualitet", "Aktualitet/relevans", "Relevans"] },
  { output: "Samlet score", candidates: ["Samlet score"] },
  {
    output: "Anmeldelsesdato",
    candidates: ["Anmeldelsesdato", "Anmeldelsesdat", "Anmeldt"]
  },
  { output: "Visningsrækkefølge", candidates: ["Visningsrækkefølge"] },
  { output: "Auto-udgiver", candidates: ["Auto-udgiver"] },
  { output: "Auto-link", candidates: ["Auto-link"] },
  { output: "Auto-link adfærd", candidates: ["Auto-link adfærd"] },
  { output: "Auto-billedlink", candidates: ["Auto-billedlink"] },
  { output: "Auto-genre", candidates: ["Auto-genre"] },
  { output: "Auto-vært", candidates: ["Auto-vært", "Auto-vaert"] }
];

const IMAGE_EXTENSION_BY_MIME = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg"
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");
const FRIHEDSBREVET_PODCASTS_PATH = path.join(repoRoot, "scripts", "frihedsbrevet-newsletter-podcasts.json");
const FRIHEDSBREVET_EPISODES_PATH = path.join(repoRoot, "data", "frihedsbrevet-episodes");
const FRIHEDSBREVET_COVERS_PATH = path.join(repoRoot, "data", "frihedsbrevet-covers.json");
const FRIHEDSBREVET_NEWSLETTER_SLUGS = Object.freeze({
  "fri politik": "fri-politik", "fri finans": "fri-finans", "fri kultur": "fri-kultur",
  "fri tænkning": "fri-taenkning", "fri stat": "fri-stat", "fri bandit": "fri-bandit", "fri forsvar": "fri-forsvar"
});

function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^\uFEFF/, "")
    .replace(/\s+/g, " ");
}

function buildSheetUrl(gid) {
  return `${SPREADSHEET_BASE_URL}?gid=${gid}&single=true&output=csv`;
}

async function resolveSheetGid(sheetName) {
  const response = await fetch(SPREADSHEET_BASE_URL, {
    headers: { "cache-control": "no-cache" }
  });
  if (!response.ok) {
    throw new Error(`Kunne ikke hente Sheet-indekset (${response.status}).`);
  }
  const indexHtml = await response.text();
  const escapedName = sheetName.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = indexHtml.match(
    new RegExp(`name: "${escapedName}", pageUrl: [^,]+, gid: "(-?\\d+)"`, "u")
  );
  if (!match) {
    throw new Error(
      `Kunne ikke finde det publicerede Sheet-faneblad ${JSON.stringify(sheetName)}.`
    );
  }
  return match[1];
}

function parseCsv(text) {
  const rows = [];
  let currentRow = [];
  let currentCell = "";
  let insideQuotes = false;
  let sourceRowNumber = 1;

  const normalizedText = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  for (let index = 0; index < normalizedText.length; index += 1) {
    const character = normalizedText[index];
    const nextCharacter = normalizedText[index + 1];

    if (character === '"' && insideQuotes && nextCharacter === '"') {
      currentCell += '"';
      index += 1;
      continue;
    }

    if (character === '"') {
      insideQuotes = !insideQuotes;
      continue;
    }

    if (character === "," && !insideQuotes) {
      currentRow.push(currentCell);
      currentCell = "";
      continue;
    }

    if (character === "\n" && !insideQuotes) {
      currentRow.push(currentCell);

      if (currentRow.some((cell) => normalizeText(cell) !== "")) {
        Object.defineProperty(currentRow, "__sourceRowNumber", { value: sourceRowNumber, enumerable: false });
        rows.push(currentRow);
      }

      currentRow = [];
      currentCell = "";
      sourceRowNumber += 1;
      continue;
    }

    currentCell += character;
  }

  currentRow.push(currentCell);

  if (currentRow.some((cell) => normalizeText(cell) !== "")) {
    Object.defineProperty(currentRow, "__sourceRowNumber", { value: sourceRowNumber, enumerable: false });
    rows.push(currentRow);
  }

  return rows;
}

function rowsToObjects(rows) {
  if (!rows.length) {
    return [];
  }

  const headers = rows[0].map((header) => normalizeText(header));

  return rows
    .slice(1)
    .map((row, sourceIndex) => {
      const item = {};

      headers.forEach((header, index) => {
        item[header] = normalizeText(row[index] || "");
      });
      Object.defineProperty(item, "__sourceRowNumber", {
        value: Number.isInteger(row?.__sourceRowNumber) ? row.__sourceRowNumber : sourceIndex + 2,
        enumerable: false
      });

      return item;
    })
    .filter((row) => Object.values(row).some((value) => normalizeText(value) !== ""));
}

function validateRequiredHeaders(rows, requiredHeaders, sheetName) {
  const normalizedHeaders = new Set((rows?.[0] || []).map(normalizeHeader));
  const missingHeaders = requiredHeaders.filter(
    (header) => !normalizedHeaders.has(normalizeHeader(header))
  );
  if (missingHeaders.length) {
    throw new Error(
      `${sheetName} mangler påkrævede kolonner: ${missingHeaders.join(", ")}.`
    );
  }
}

function parseClusterPodcastIds(value) {
  return String(value ?? "")
    .split(";")
    .map(normalizeText)
    .filter(Boolean);
}

function buildExploreClustersPayload(
  clusterRows,
  catalogueRows,
  generatedAt = new Date().toISOString()
) {
  const errors = [];
  const clusterIds = new Set();
  const catalogueIdCounts = new Map();
  for (const podcast of catalogueRows) {
    const id = normalizeText(podcast["Podcast-ID"]);
    if (id) catalogueIdCounts.set(id, (catalogueIdCounts.get(id) || 0) + 1);
  }

  const clusters = [];
  clusterRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const id = getField(row, ["Klynge-ID"]);
    const title = getField(row, ["Titel"]);
    const description = getField(row, ["Beskrivelse"]);
    const active = getField(row, ["Aktiv"]).toLocaleUpperCase("da-DK");
    const specificityValue = getField(row, ["Specificitet"]);
    const sortOrderValue = getField(row, ["Sortering"]);
    const podcastIds = parseClusterPodcastIds(getField(row, ["Podcast-ID'er"]));

    if (!id) errors.push(`Række ${rowNumber}: Klynge-ID må ikke være tomt.`);
    else if (clusterIds.has(id)) errors.push(`Række ${rowNumber}: Klynge-ID ${JSON.stringify(id)} er dubleret.`);
    else clusterIds.add(id);
    if (active !== "JA" && active !== "NEJ") errors.push(`Række ${rowNumber}: Aktiv skal være JA eller NEJ.`);
    if (!/^[123]$/u.test(specificityValue)) errors.push(`Række ${rowNumber}: Specificitet skal være et heltal fra 1 til 3.`);
    if (!sortOrderValue || !Number.isFinite(Number(sortOrderValue))) errors.push(`Række ${rowNumber}: Sortering skal være numerisk.`);
    if (active !== "JA") return;
    if (!id || !title || !description) errors.push(`Række ${rowNumber}: Aktiv klynge mangler id, titel eller beskrivelse.`);
    if (podcastIds.length < 3) errors.push(`Række ${rowNumber}: Aktiv klynge skal indeholde mindst 3 podcast-ID'er.`);

    const idsInCluster = new Set();
    for (const podcastId of podcastIds) {
      if (idsInCluster.has(podcastId)) errors.push(`Række ${rowNumber}: Podcast-ID ${JSON.stringify(podcastId)} forekommer flere gange i samme klynge.`);
      idsInCluster.add(podcastId);
      if (catalogueIdCounts.get(podcastId) !== 1) errors.push(`Række ${rowNumber}: Podcast-ID ${JSON.stringify(podcastId)} skal findes præcis én gang i det aktuelle katalog.`);
    }
    clusters.push({ id, title, description, specificity: Number(specificityValue), sortOrder: Number(sortOrderValue), podcastIds });
  });
  if (errors.length) throw new Error(`Udforsk-klynger validering fejlede:\n- ${errors.join("\n- ")}`);
  return { version: 1, positiveRatingThreshold: 7, generatedAt, clusters };
}

function getColumnTHeader(rows) {
  return normalizeText(rows?.[0]?.[SUPPLEMENTARY_SIMILARITIES_COLUMN_INDEX] || "");
}

function validateSupplementarySimilaritiesColumn(rows) {
  const header = getColumnTHeader(rows);
  if (!header) {
    throw new Error(
      `Could not identify Column T for ${JSON.stringify(SUPPLEMENTARY_SIMILARITIES_HEADER)}.`
    );
  }
  if (normalizeHeader(header) !== normalizeHeader(SUPPLEMENTARY_SIMILARITIES_HEADER)) {
    throw new Error(
      `Column T must be ${JSON.stringify(SUPPLEMENTARY_SIMILARITIES_HEADER)}; found ${JSON.stringify(header)}.`
    );
  }
  return header;
}

function getField(row, candidates) {
  const normalizedCandidates = candidates.map(normalizeHeader);

  for (const [key, value] of Object.entries(row)) {
    if (normalizedCandidates.includes(normalizeHeader(key))) {
      return normalizeText(value);
    }
  }

  return "";
}

function formatEditorialRowLabel(title) {
  return title ? ` for ${JSON.stringify(title)}` : "";
}

function parseEnglishFlag(value, title) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return false;

  const normalizedFlag = normalizedValue.toLocaleLowerCase("da-DK");
  if (["x", "ja", "yes", "true"].includes(normalizedFlag)) return true;
  if (["nej", "no", "false"].includes(normalizedFlag)) return false;

  throw new Error(
    `Ugyldig værdi i Engelsk${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}.`
  );
}

function mapAccessType(value, title) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return "free";

  const accessType = ACCESS_TYPE_VALUES.get(
    normalizedValue.toLocaleLowerCase("da-DK")
  );
  if (!accessType) {
    console.warn(
      `Ukendt værdi i Adgang${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}. Bruger free som sikker standard.`
    );
    return "free";
  }

  return accessType;
}

function validateAccessEvidenceUrl(value, title) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return "";

  let parsedUrl;
  try {
    parsedUrl = new URL(normalizedValue);
  } catch {
    console.warn(
      `Ugyldig URL i Kilde${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}. Ignorerer kildefeltet, men bevarer podcastrækken.`
    );
    return "";
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    console.warn(
      `Kilde skal bruge http eller https${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}. Ignorerer kildefeltet, men bevarer podcastrækken.`
    );
    return "";
  }

  return normalizedValue;
}

function validateAccessCheckedAt(value, title) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return "";

  const isoMatch = normalizedValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const danishMatch = normalizedValue.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!isoMatch && !danishMatch) {
    throw new Error(
      `Tjekket dato skal have formatet YYYY-MM-DD eller DD-MM-YYYY${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}.`
    );
  }

  const year = isoMatch ? isoMatch[1] : danishMatch[3];
  const month = isoMatch ? isoMatch[2] : danishMatch[2];
  const day = isoMatch ? isoMatch[3] : danishMatch[1];
  const isoDate = `${year}-${month}-${day}`;
  const parsedDate = new Date(`${isoDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getUTCFullYear() !== Number(year) ||
    parsedDate.getUTCMonth() + 1 !== Number(month) ||
    parsedDate.getUTCDate() !== Number(day)
  ) {
    throw new Error(
      `Tjekket dato skal være en gyldig dato${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)}.`
    );
  }

  if (danishMatch) {
    console.warn(
      `Normaliserer Tjekket dato fra DD-MM-YYYY til YYYY-MM-DD${formatEditorialRowLabel(title)}: ${JSON.stringify(normalizedValue)} -> ${isoDate}.`
    );
  }
  return isoDate;
}

function applyEditorialAccessMetadata(podcast, row, title) {
  const accessType = mapAccessType(getField(row, ACCESS_TYPE_FIELDS), title);
  const accessEvidenceUrl = validateAccessEvidenceUrl(
    getField(row, ACCESS_EVIDENCE_URL_FIELDS),
    title
  );
  const accessCheckedAt = validateAccessCheckedAt(
    getField(row, ACCESS_CHECKED_AT_FIELDS),
    title
  );

  if (accessType) podcast.accessType = accessType;
  if (accessEvidenceUrl) podcast.accessEvidenceUrl = accessEvidenceUrl;
  if (accessCheckedAt) podcast.accessCheckedAt = accessCheckedAt;
}

function parseTopics(value) {
  const topics = [];
  const seen = new Set();

  String(value ?? "")
    .split(";")
    .forEach((part) => {
      const topic = normalizeText(part);
      if (!topic) return;

      const key = topic.normalize("NFC").toLocaleLowerCase("da-DK");
      if (seen.has(key)) return;

      seen.add(key);
      topics.push(topic);
    });

  return topics;
}

function parseManualEpisodeKeys(value) {
  return String(value ?? "")
    .split(";")
    .map((key) => normalizeText(key))
    .filter(Boolean);
}

function parseManualEpisodes(value, keyValue = "") {
  const episodes = [];
  const seen = new Set();
  const keys = parseManualEpisodeKeys(keyValue);
  const hasExplicitKeys = keys.length > 0;
  const titles = String(value ?? "")
    .split(";")
    .map((part) => normalizeText(part))
    .filter(Boolean);

  if (hasExplicitKeys && keys.length !== titles.length) {
    throw new Error("Manual episode keys skal have præcis samme antal værdier som episoder.");
  }

  titles.forEach((title, index) => {
      if (seen.has(title)) return;

      seen.add(title);
      episodes.push(
        hasExplicitKeys
          ? { title, manual_episode_key: keys[index] }
          : title
      );
    });

  return episodes;
}

function compactObject(entries) {
  return Object.fromEntries(
    Object.entries(entries).filter(([, value]) => normalizeText(value) !== "")
  );
}

function slugify(value) {
  return normalizeText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function normalizeCatalogueIdentityPart(value) {
  return normalizeText(value)
    .toLocaleLowerCase("da-DK")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function catalogueHash(value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function createCatalogueId({ title, host, publisher, link, feed }) {
  const identity = [title, host, publisher, link, feed]
    .map(normalizeCatalogueIdentityPart)
    .join("|");
  return `catalogue-v1-${catalogueHash(identity)}`;
}

function parseInlineImage(value) {
  const normalizedValue = normalizeText(value);

  if (!normalizedValue.startsWith("data:image")) {
    return null;
  }

  const separatorIndex = normalizedValue.indexOf(",");

  if (separatorIndex === -1) {
    return null;
  }

  const header = normalizedValue.slice(0, separatorIndex);
  const payload = normalizedValue.slice(separatorIndex + 1);
  const mimeMatch = header.match(/^data:(image\/[a-z0-9.+-]+);base64$/i);

  if (!mimeMatch || !payload) {
    return null;
  }

  return {
    mimeType: mimeMatch[1].toLowerCase(),
    base64: payload
  };
}

async function writeInlineImageFile(assetBaseName, inlineImage, outputDirectory = "") {
  const extension = IMAGE_EXTENSION_BY_MIME[inlineImage.mimeType] || "png";
  const relativePath = `data/covers/${assetBaseName}.${extension}`;
  const absolutePath = path.join(repoRoot, outputDirectory, relativePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, Buffer.from(inlineImage.base64, "base64"));

  return relativePath.replace(/\\/g, "/");
}

async function getPreservedCoverBaseName(row, previousRows, outputDirectory = "") {
  const podcastId = normalizeText(getField(row, ["Podcast-ID"]));
  if (!podcastId) return null;

  const matches = previousRows.filter((previous) => normalizeText(previous["Podcast-ID"]) === podcastId);
  if (matches.length > 1) {
    throw new Error(`Cannot preserve cover for duplicate published Podcast-ID: ${podcastId}`);
  }
  if (!matches.length) return null;

  const candidateCover = normalizeText(getField(row, ["Billedlink", "Cover"]));
  const publishedCover = normalizeText(matches[0].Billedlink);
  if (!publishedCover.startsWith("data/covers/")) return null;
  const safeCoverMatch = publishedCover.match(/^data\/covers\/([A-Za-z0-9._-]+)\.(png|jpg|webp|gif|svg)$/u);
  if (!safeCoverMatch || safeCoverMatch[1].includes("..")) {
    throw new Error(`Cannot safely preserve published cover path for ${podcastId}: ${publishedCover || "missing"}`);
  }

  const inlineImage = parseInlineImage(candidateCover);
  if (!inlineImage) {
    if (candidateCover === publishedCover) return null;
    throw new Error(`Cover source conflicts with published asset for ${podcastId}`);
  }

  const extension = IMAGE_EXTENSION_BY_MIME[inlineImage.mimeType];
  if (!extension || extension !== safeCoverMatch[2]) {
    throw new Error(`Cover format conflicts with published asset for ${podcastId}`);
  }

  const previousPath = path.join(repoRoot, publishedCover);
  const previousStat = await lstat(previousPath);
  if (!previousStat.isFile()) {
    throw new Error(`Published cover is not a regular file for ${podcastId}`);
  }
  const oldBytes = await readFile(previousPath);
  const newBytes = Buffer.from(inlineImage.base64, "base64");
  const oldHash = createHash("sha256").update(oldBytes).digest("hex");
  const newHash = createHash("sha256").update(newBytes).digest("hex");
  if (oldHash !== newHash) {
    throw new Error(`Cover bytes changed without verified source/variant provenance for ${podcastId}`);
  }

  await writeInlineImageFile(`${safeCoverMatch[1]}`, inlineImage, outputDirectory);
  return safeCoverMatch[1];
}

async function sanitizeExportValue(outputKey, value, assetBaseName, outputDirectory = "") {
  const normalizedValue = normalizeText(value);

  if (!normalizedValue) {
    return "";
  }

  if (outputKey === "Billedlink" || outputKey === "Auto-billedlink") {
    const inlineImage = parseInlineImage(normalizedValue);

    if (inlineImage) {
      return writeInlineImageFile(assetBaseName, inlineImage, outputDirectory);
    }
  }

  return normalizedValue;
}

async function pickFields(row, fieldMap, assetBaseName, outputDirectory = "") {
  const output = {};

  for (const { output: outputKey, candidates } of fieldMap) {
    const value = await sanitizeExportValue(
      outputKey,
      getField(row, candidates),
      assetBaseName,
      outputDirectory
    );

    if (value) {
      output[outputKey] = value;
    }
  }

  return compactObject(output);
}

function filterPodcastRows(rows) {
  return rows.filter((row) => normalizeText(row.Titel || row.Title));
}

async function applyLatestFrihedsbrevetCovers(rows) {
  let latestCovers = {};
  try {
    const coverArchive = JSON.parse(await readFile(FRIHEDSBREVET_COVERS_PATH, "utf8"));
    if (coverArchive?.schemaVersion === 1 && coverArchive?.sourceArchive === "https://frihedsbrevet.dk/artikler/" &&
        coverArchive.covers && typeof coverArchive.covers === "object" && !Array.isArray(coverArchive.covers)) {
      latestCovers = coverArchive.covers;
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  return Promise.all(rows.map(async (row) => {
    const podcastId = normalizeText(row["Podcast-ID"]);
    const cover = latestCovers[podcastId];
    if (cover?.imageUrl && cover?.publishedDate && cover?.articleUrl) {
      return { ...row, Billedlink: cover.imageUrl };
    }
    const slug = FRIHEDSBREVET_NEWSLETTER_SLUGS[podcastId];
    if (!slug) return row;
    try {
      const sidecar = JSON.parse(await readFile(path.join(FRIHEDSBREVET_EPISODES_PATH, `${slug}.json`), "utf8"));
      const latest = (Array.isArray(sidecar.items) ? sidecar.items : [])
        .filter((item) => item?.imageUrl && item?.publishedDate)
        .sort((left, right) => right.publishedDate.localeCompare(left.publishedDate))[0];
      return latest ? { ...row, Billedlink: latest.imageUrl } : row;
    } catch (error) {
      if (error?.code === "ENOENT") return row;
      throw error;
    }
  }));
}

function filterFeaturedRows(rows) {
  return rows.filter((row) =>
    normalizeText(row.Titel || row.Matchtitel || row["Kort vurdering"])
  );
}

function repairMisroutedJoachimEpisodes(podcasts) {
  const episodeOrder = new Map(MISROUTED_JOACHIM_EPISODES.map((title, index) => [title, index]));
  const sourceRows = podcasts.filter((podcast) =>
    normalizeText(podcast["Podcast-ID"]) === MISROUTED_JOACHIM_PODCAST_ID
  );
  if (sourceRows.length !== 1) return;

  const source = sourceRows[0];
  const sourceEpisodes = Array.isArray(source.manualEpisodes) ? source.manualEpisodes : [];
  const misplacedEpisodes = sourceEpisodes.filter((entry) =>
    episodeOrder.has(normalizeText(typeof entry === "object" ? entry?.title : entry))
  );

  // This fallback exists only while Ark1 still has the known misplacement.
  // Once the Sheet is corrected, it is a no-op and never overrides that source.
  if (!misplacedEpisodes.length) return;

  const destinationRows = podcasts.filter((podcast) =>
    normalizeText(podcast["Podcast-ID"]) === JOACHIM_PODCAST_ID
  );
  if (destinationRows.length !== 1) {
    throw new Error("Joachim B. Olsen episode correction requires exactly one destination Podcast-ID.");
  }

  const destination = destinationRows[0];
  const destinationEpisodes = Array.isArray(destination.manualEpisodes) ? destination.manualEpisodes : [];
  const chosenEntries = new Map();
  for (const entry of destinationEpisodes) {
    const title = normalizeText(typeof entry === "object" ? entry?.title : entry);
    if (episodeOrder.has(title) && !chosenEntries.has(title)) chosenEntries.set(title, entry);
  }
  for (const entry of misplacedEpisodes) {
    const title = normalizeText(typeof entry === "object" ? entry?.title : entry);
    if (!chosenEntries.has(title)) chosenEntries.set(title, entry);
  }

  const firstExistingIndex = destinationEpisodes.findIndex((entry) =>
    episodeOrder.has(normalizeText(typeof entry === "object" ? entry?.title : entry))
  );
  const unrelatedEpisodes = destinationEpisodes.filter((entry) =>
    !episodeOrder.has(normalizeText(typeof entry === "object" ? entry?.title : entry))
  );
  const insertionIndex = firstExistingIndex < 0
    ? unrelatedEpisodes.length
    : destinationEpisodes.slice(0, firstExistingIndex).filter((entry) =>
        !episodeOrder.has(normalizeText(typeof entry === "object" ? entry?.title : entry))
      ).length;
  const orderedEpisodes = MISROUTED_JOACHIM_EPISODES.map((title) => chosenEntries.get(title) || title);
  destination.manualEpisodes = [
    ...unrelatedEpisodes.slice(0, insertionIndex),
    ...orderedEpisodes,
    ...unrelatedEpisodes.slice(insertionIndex)
  ];

  const remainingSourceEpisodes = sourceEpisodes.filter((entry) =>
    !episodeOrder.has(normalizeText(typeof entry === "object" ? entry?.title : entry))
  );
  if (remainingSourceEpisodes.length) source.manualEpisodes = remainingSourceEpisodes;
  else delete source.manualEpisodes;
}

async function slimPodcastRows(rows, outputDirectory = "", previousRows = []) {
  const candidateIds = new Set();
  for (const row of rows) {
    const podcastId = normalizeText(getField(row, ["Podcast-ID"]));
    if (!podcastId) continue;
    if (candidateIds.has(podcastId)) throw new Error(`Cannot generate duplicate Podcast-ID: ${podcastId}`);
    candidateIds.add(podcastId);
  }

  const slimRows = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const title = getField(row, ["Titel", "Title"]);
    const placement = getField(row, ["Placering", "Rank", "Rangering"]) || String(index + 1);
    const generatedAssetBaseName = `${String(placement).padStart(3, "0")}-${slugify(title) || `podcast-${index + 1}`}`;
    const assetBaseName = await getPreservedCoverBaseName(row, previousRows, outputDirectory) || generatedAssetBaseName;
    const podcast = await pickFields(row, PODCAST_FIELDS, assetBaseName, outputDirectory);
    podcast.catalogue_id = createCatalogueId({
      title,
      host: getField(row, ["Vært", "Vaert", "Host", "Værter"]),
      publisher: getField(row, ["Udgiver", "Publisher"]),
      link: getField(row, ["Link", "URL"]),
      feed: getField(row, ["Feed", "RSS", "RSS feed", "Episode feed"])
    });
    podcast.secondaryGenre = getField(row, SECONDARY_GENRE_FIELDS);
    const tertiaryGenre = getField(row, TERTIARY_GENRE_FIELDS);
    if (tertiaryGenre) podcast.tertiaryGenre = tertiaryGenre;
    podcast.topics = parseTopics(getField(row, TOPIC_FIELDS));
    podcast.isEnglish = parseEnglishFlag(getField(row, ENGLISH_FIELDS), title);
    applyEditorialAccessMetadata(podcast, row, title);
    const manualEpisodes = Array.isArray(row.manualEpisodes)
      ? row.manualEpisodes.map((episode) => typeof episode === "object" ? structuredClone(episode) : normalizeText(episode)).filter(Boolean)
      : parseManualEpisodes(
        getField(row, MANUAL_EPISODES_FIELDS),
        getField(row, MANUAL_EPISODE_KEYS_FIELDS)
      );
    if (manualEpisodes.length) {
      podcast.manualEpisodes = manualEpisodes;
    }
    // Radio IIII umbrella routing needs the exact official episode GUIDs and
    // season identity at runtime. These fields exist only on generated child
    // candidates; owner-authored catalogue rows pass through unchanged.
    if (Array.isArray(row.radioIIIIEpisodes) && row.radioIIIIReviewStatus) {
      podcast.radioIIIISeason = Number(row.radioIIIISeason);
      podcast.radioIIIISeasonUrl = normalizeText(row.radioIIIISeasonUrl);
      podcast.radioIIIIEpisodes = structuredClone(row.radioIIIIEpisodes);
      podcast.radioIIIIReviewStatus = normalizeText(row.radioIIIIReviewStatus);
    }
    const supplementarySimilaritiesRaw = getField(row, [
      SUPPLEMENTARY_SIMILARITIES_HEADER
    ]);
    if (supplementarySimilaritiesRaw) {
      podcast.supplementarySimilaritiesRaw = supplementarySimilaritiesRaw;
      const supplementarySimilarities = parseSupplementarySimilarities(
        supplementarySimilaritiesRaw
      );
      if (supplementarySimilarities.length) {
        podcast.supplementarySimilarities = supplementarySimilarities;
      }
    }
    slimRows.push(podcast);
  }

  repairMisroutedJoachimEpisodes(slimRows);

  return slimRows;
}

async function slimFeaturedRows(rows, outputDirectory = "") {
  const slimRows = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const title = getField(row, ["Titel"]) || getField(row, ["Matchtitel"]);
    const order = getField(row, ["Visningsrækkefølge"]) || String(index + 1);
    const assetBaseName = `featured-${String(order).padStart(3, "0")}-${slugify(title) || `review-${index + 1}`}`;
    slimRows.push(await pickFields(row, FEATURED_FIELDS, assetBaseName, outputDirectory));
  }

  return slimRows;
}

async function fetchSheetCsv(sheet) {
  const gid = sheet.gid || (await resolveSheetGid(sheet.sheetName));
  const response = await fetch(buildSheetUrl(gid), {
    headers: {
      "cache-control": "no-cache"
    }
  });

  if (!response.ok) {
    throw new Error(
      `Kunne ikke hente CSV for ${sheet.sheetName} (${response.status}).`
    );
  }

  return { csv: await response.text(), gid };
}

async function writeJsonFile(outputPath, payload) {
  const absolutePath = path.join(repoRoot, outputPath);
  const temporaryPath = `${absolutePath}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(temporaryPath, `${JSON.stringify(payload)}\n`, "utf8");
  await rename(temporaryPath, absolutePath);
}

function buildPodcastPayload(rows, source, generatedAt = new Date().toISOString()) {
  return {
    generatedAt,
    source,
    count: rows.length,
    rows
  };
}

async function loadSheet(sheet) {
  const { csv, gid } = await fetchSheetCsv(sheet);
  const parsedRows = parseCsv(csv);
  if (sheet.sheetName === "Ark1") {
    validateSupplementarySimilaritiesColumn(parsedRows);
  }
  if (sheet.sheetName === "Udforsk-klynger") {
    validateRequiredHeaders(parsedRows, EXPLORE_CLUSTER_HEADERS, sheet.sheetName);
  }
  return { gid, objects: rowsToObjects(parsedRows) };
}

async function syncSheet(sheet, loadedSheet, catalogueRows = [], assetOutputDirectory = "") {
  const { gid, objects } = loadedSheet;
  if (sheet.sheetName === "Udforsk-klynger") {
    const payload = buildExploreClustersPayload(objects, catalogueRows);
    await writeJsonFile(sheet.outputPath, payload);
    console.log(`Skrev ${payload.clusters.length} klynger til ${sheet.outputPath}`);
    return;
  }

  const filteredRows =
    sheet.sheetName === "Udvalgte vurderinger"
      ? filterFeaturedRows(objects)
      : filterPodcastRows(objects);

  const slimRows =
    sheet.sheetName === "Udvalgte vurderinger"
      ? await slimFeaturedRows(filteredRows, assetOutputDirectory)
      : await slimPodcastRows(filteredRows);

  const payload =
    sheet.sheetName === "Udvalgte vurderinger"
      ? slimRows
      : buildPodcastPayload(slimRows, buildSheetUrl(gid));

  await writeJsonFile(sheet.outputPath, payload);

  console.log(`Skrev ${slimRows.length} rækker til ${sheet.outputPath}`);
}

// The current Sheet replaced the Flashback parent with two child-series rows.
// Preserve the exact already-published canonical parent until it is restored in Sheets.
// Never synthesize an identity or disable the global ID/rating integrity gate.
function preserveFlashbackParentIdentity(sheetRows, previousRows) {
  const parentId = "flashback politiken";
  if (sheetRows.some((row) => row["Podcast-ID"] === parentId)) return sheetRows;
  const requiredChildren = ["tsunamien i 2004", "em i 1992"];
  const flashbackChildIds = new Set(sheetRows
    .filter((row) => row.Hovedserie === "Flashback")
    .map((row) => row["Podcast-ID"]));
  if (!requiredChildren.every((id) => flashbackChildIds.has(id))) return sheetRows;
  const savedParents = (Array.isArray(previousRows) ? previousRows : [])
    .filter((row) => row["Podcast-ID"] === parentId);
  if (
    savedParents.length !== 1 ||
    savedParents[0].Titel !== "Flashback" ||
    savedParents[0].Udgiver !== "Politiken" ||
    !savedParents[0].catalogue_id
  ) {
    throw new Error("Kan ikke bevare den eksakte Flashback-moderidentitet fra forrige katalog.");
  }
  console.warn("Flashback-moderpost mangler i Sheet; bevarer uændret tidligere Podcast-ID flashback politiken indtil originalrækken er tilbage.");
  return [...sheetRows, savedParents[0]];
}

function preserveCatalogueIdsByPodcastId(rows, previousRows) {
  const previousById = new Map();
  for (const row of Array.isArray(previousRows) ? previousRows : []) {
    const id = normalizeText(row?.["Podcast-ID"]);
    if (!id) continue;
    if (previousById.has(id)) throw new Error(`Previous catalogue contains duplicate Podcast-ID ${JSON.stringify(id)}.`);
    previousById.set(id, row);
  }
  return rows.map((row) => {
    const previous = previousById.get(normalizeText(row?.["Podcast-ID"]));
    if (!previous) return row;
    if (row.needs_editorial_review === true) return previous;
    return previous.catalogue_id ? { ...row, catalogue_id: previous.catalogue_id } : row;
  });
}

async function main() {
  const outputDirectoryIndex = process.argv.indexOf("--output-dir");
  const outputDirectory = outputDirectoryIndex === -1 ? "" : process.argv[outputDirectoryIndex + 1];
  if (outputDirectoryIndex !== -1 && !outputDirectory) throw new Error("--output-dir kræver en mappe.");
  const intakeOnly = process.argv.includes("--intake-only");
  if (intakeOnly && !outputDirectory) throw new Error("--intake-only kræver --output-dir for at holde rapporten isoleret.");
  const outputSheets = outputDirectory
    ? SHEETS.map((sheet) => ({ ...sheet, outputPath: path.join(outputDirectory, sheet.outputPath) }))
    : SHEETS;
  const loadedSheets = await Promise.all(
    outputSheets.map(async (sheet) => [sheet, await loadSheet(sheet)])
  );
  const podcastsSheet = loadedSheets.find(([sheet]) => sheet.sheetName === "Ark1");
  const previousCatalogue = JSON.parse(await readFile(path.join(repoRoot, "data", "podcasts.json"), "utf8"));
  const editoriallyEnrichedSheetRows = applyManualCatalogueMetadataOverrides({
    sheetRows: filterPodcastRows(podcastsSheet[1].objects),
    publishedRows: previousCatalogue.rows,
    registry: loadManualCatalogueMetadataRegistry(repoRoot),
    root: repoRoot
  });
  const intake = partitionSheetPodcastRows(editoriallyEnrichedSheetRows, previousCatalogue.rows);
  if (intakeOnly) {
    await writeJsonFile(path.join(outputDirectory, "catalogue-intake-candidates.json"), {
      generatedAt: new Date().toISOString(),
      source: buildSheetUrl(podcastsSheet[1].gid),
      candidates: intake.intakeRows
    });
    console.log("Read-only intake audit: " + intake.intakeRows.length + " candidate(s); catalogue generation skipped.");
    return;
  }
  if (intake.intakeRows.length && !outputDirectory) {
    throw new Error(`Ark1 has ${intake.intakeRows.length} incomplete intake candidate(s). Use --output-dir to stage a review report; no catalogue files were written.`);
  }
  const sheetCatalogueRows = await slimPodcastRows(intake.publishableRows, outputDirectory, previousCatalogue.rows);
  const frihedsbrevetCatalogue = JSON.parse(await readFile(FRIHEDSBREVET_PODCASTS_PATH, "utf8"));
  const frihedsbrevetRows = filterPodcastRows(await applyLatestFrihedsbrevetCovers(
    Array.isArray(frihedsbrevetCatalogue.rows) ? frihedsbrevetCatalogue.rows : []
  ));
  const slimFrihedsbrevetRows = await slimPodcastRows(frihedsbrevetRows, outputDirectory, previousCatalogue.rows);
  const identitySafeSheetRows = preserveFlashbackParentIdentity(
    [...sheetCatalogueRows, ...slimFrihedsbrevetRows],
    previousCatalogue.rows
  );
  // This registry is committed separately from the Sheet export. Sheet rows win
  // editorially, while a previously allocated auto identity is never discarded.
  const registry = JSON.parse(await readFile(path.join(repoRoot, "data", "auto-discovered-djaevlen.json"), "utf8"));
  const bakspejlRegistry = JSON.parse(await readFile(path.join(repoRoot, "data", "auto-discovered-bakspejl.json"), "utf8"));
  const radioIIIIRegistry = JSON.parse(await readFile(path.join(repoRoot, "data", "auto-discovered-radio-iiii.json"), "utf8"));
  const tyranRegistry = JSON.parse(await readFile(path.join(repoRoot, "data", "auto-discovered-tyran.json"), "utf8"));
  const mergedCatalogueRows = mergeAutoDiscoveredRadioIIIIRows(
    mergeAutoDiscoveredTyranRows(mergeAutoDiscoveredBakspejlRows(mergeAutoDiscoveredDjaevlenRows(identitySafeSheetRows, registry), bakspejlRegistry), tyranRegistry),
    radioIIIIRegistry
  );
  const catalogueRows = preserveCatalogueIdsByPodcastId(mergedCatalogueRows, previousCatalogue.rows).map((row) => row.catalogue_id ? row : {
    ...row,
    catalogue_id: createCatalogueId({ title: row.Titel, host: row["Vært"], publisher: row.Udgiver, link: row.Link, feed: row.Feed })
  });
  for (const [sheet, loadedSheet] of loadedSheets) {
    if (sheet.sheetName === "Ark1") {
      if (outputDirectory) {
        await writeJsonFile(path.join(outputDirectory, "catalogue-intake-candidates.json"), {
          generatedAt: new Date().toISOString(),
          source: buildSheetUrl(loadedSheet.gid),
          candidates: intake.intakeRows
        });
      }
      await writeJsonFile(
        sheet.outputPath,
        buildPodcastPayload(catalogueRows, buildSheetUrl(loadedSheet.gid))
      );
      console.log(`Skrev ${catalogueRows.length} rækker til ${sheet.outputPath}`);
    } else {
      await syncSheet(sheet, loadedSheet, catalogueRows, outputDirectory);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

export {
  buildPodcastPayload,
  preserveFlashbackParentIdentity,
  preserveCatalogueIdsByPodcastId,
  buildExploreClustersPayload,
  createCatalogueId,
  getField,
  applyEditorialAccessMetadata,
  mapAccessType,
  normalizeHeader,
  parseEnglishFlag,
  parseCsv,
  parseClusterPodcastIds,
  parseSupplementarySimilarities,
  partitionSheetPodcastRows,
  parseManualEpisodes,
  parseManualEpisodeKeys,
  parseTopics,
  rowsToObjects,
  slimPodcastRows,
  validateRequiredHeaders,
  validateAccessCheckedAt,
  validateAccessEvidenceUrl,
  validateSupplementarySimilaritiesColumn
};
