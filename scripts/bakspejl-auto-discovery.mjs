export const BAKSPEJL_MAIN_SERIES="Bakspejl", BAKSPEJL_PUBLISHER="DR", BAKSPEJL_COVER="https://api.dr.dk/podcasts/v1/images/urn:dr:podcast:image:67e14d6f6273e8fc7077aa53.jpg", BAKSPEJL_DISCOVERY_BASELINE="2026-10-06T20:32:20.000Z";
export const normalizeBakspejlIdentity=v=>String(v??"").trim().toLocaleLowerCase("da-DK").normalize("NFD").replace(/[\u0300-\u036f]/gu,"").replace(/æ/g,"ae").replace(/ø/g,"oe").replace(/å/g,"aa").replace(/[^a-z0-9]+/gu," ").trim().replace(/\s+/gu," ");
const hash=v=>{let h=2166136261;for(const c of v){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,"0")};
const isBakspejl=r=>normalizeBakspejlIdentity(r?.Hovedserie??r?.hovedserie)===normalizeBakspejlIdentity(BAKSPEJL_MAIN_SERIES);
export function parseBakspejlChildTitle(title){const value=String(title??"").trim();if(/^(?:teaser|trailer|bonus|arkiv|hør flere afsnit)\b/iu.test(value))return{kind:"special",title:value};const m=value.match(/^(.+?)\s+\d+\s*:\s*\d+\b/iu);return m?.[1]?.trim()?{kind:"candidate",title:m[1].trim(),discovery_key:normalizeBakspejlIdentity(m[1])}:{kind:"unsafe",title:value}}
// Planned labels describe the series. Only DR imports create rateable episodes.
export function numberedBakspejlTitles(record) {
  if (record?.hovedserie !== "Bakspejl" || !record.source_episode_guid) return [];
  const match = record.source_episode_title?.match(/^(.+?) ([1-9]\d?):([1-9]\d?)$/u);
  if (!match || match[1] !== record.title || match[1].includes(";") || +match[2] > +match[3]) return [];
  return Array.from({ length: Number(match[3]) }, (_, index) => record.title + " " + (index + 1) + ":" + match[3]);
}

function withSeriesTitles(row, record) {
  const titles = numberedBakspejlTitles(record);
  if (!titles.length || row.Titel !== record.title) return row;
  if (row.manualEpisodes?.length) {
    if (row.manualEpisodes.length !== titles.length ||
        row.manualEpisodes.some((value, index) => value !== titles[index])) return row;
    const { manualEpisodes, ...rest } = row;
    row = rest;
  }
  return { ...row, "Antal afsnit": row["Antal afsnit"] || String(titles.length), seriesEpisodeTitles: titles };
}

function verifiedEpisodeSource(item, guid) {
  const link = String(item.link ?? "").trim();
  const description = String(item.description ?? "").trim();
  const source = link.match(/^https:\/\/www\.dr\.dk\/lyd\/special-radio\/bakspejl\/[a-z0-9-]+\/[a-z0-9-]+-(\d{6,})$/iu);
  if (!description || source?.[1] !== guid) return {};
  return { source_episode_guid: guid, source_episode_title: item.title.trim(), source_url: link, source_description: description };
}

export function discoverBakspejlChildren({episodeItems,catalogueRows,registry={version:1,records:[],processed_guids:[]},aliases={}}){const next=structuredClone(registry);next.records||=[];next.processed_guids||=[];next.baseline_published_at||=BAKSPEJL_DISCOVERY_BASELINE;const seen=new Set(next.processed_guids),known=new Set(next.records.map(r=>r.discovery_key)),byTitle=new Map(),ids=new Set();for(const r of [...(catalogueRows||[]),...next.records.map(r=>({Titel:r.title,"Podcast-ID":r.podcast_id,Hovedserie:r.hovedserie}))]){const k=normalizeBakspejlIdentity(r.Titel??r.title);if(k)byTitle.set(k,[...(byTitle.get(k)||[]),r]);const id=String(r["Podcast-ID"]??r.podcast_id??"").trim();if(id)ids.add(id)}const legacy=new Set(Object.entries(aliases||{}).flatMap(([k,v])=>[normalizeBakspejlIdentity(k),normalizeBakspejlIdentity(v)]).filter(Boolean));const report={created:[],existing:[],special:[],unsafe:[],collisions:[],baseline_ignored:[],duplicate_guid_ignored:[]};for(const item of episodeItems||[]){const guid=String(item?.guid??"").trim(),published=String(item?.published_at??"").trim(),title=String(item?.title??"").trim();if(!guid||!published||Number.isNaN(Date.parse(published))||Date.parse(published)<=Date.parse(next.baseline_published_at)){report.baseline_ignored.push({guid,title,published_at:published});continue}if(seen.has(guid)){report.duplicate_guid_ignored.push({guid,title});continue}seen.add(guid);next.processed_guids.push(guid);const p=parseBakspejlChildTitle(title);if(p.kind!=="candidate"){report[p.kind].push({...p,guid});continue}const matches=byTitle.get(p.discovery_key)||[];if(matches.length){(matches.every(isBakspejl)?report.existing:report.collisions).push({...p,guid,reason:matches.every(isBakspejl)?undefined:"same-title unrelated catalogue identity"});continue}if(known.has(p.discovery_key)||legacy.has(p.discovery_key)){report.collisions.push({...p,guid,reason:"legacy or persisted identity"});continue}const podcast_id=`bakspejl-auto-v1-${hash(p.discovery_key)}`;if(ids.has(podcast_id)){report.collisions.push({...p,guid,podcast_id,reason:"Podcast-ID collision"});continue}const record={discovery_key:p.discovery_key,podcast_id,title:p.title,hovedserie:BAKSPEJL_MAIN_SERIES,publisher:BAKSPEJL_PUBLISHER,cover:BAKSPEJL_COVER,...verifiedEpisodeSource(item,guid)};next.records.push(record);known.add(p.discovery_key);ids.add(podcast_id);report.created.push(record)}return{registry:next,report}}
export function mergeAutoDiscoveredBakspejlRows(sheetRows,registry){const sheet=Array.isArray(sheetRows)?sheetRows:[],out=[];for(const r of registry?.records||[]){const matches=sheet.filter(x=>normalizeBakspejlIdentity(x.Titel)===r.discovery_key);if(matches.length){if(matches.length!==1||!isBakspejl(matches[0])||String(matches[0]["Podcast-ID"]??"").trim()!==r.podcast_id)throw new Error(`Unsafe Sheet takeover for ${JSON.stringify(r.title)}`);continue}if(sheet.some(x=>String(x["Podcast-ID"]??"").trim()===r.podcast_id))throw new Error(`Podcast-ID collision for ${JSON.stringify(r.podcast_id)}`);const metadata=metadataForVerifiedDrRecord(r);const similarities=metadata?.supplementarySimilarities||[];out.push({Titel:r.title,"Podcast-ID":r.podcast_id,Hovedserie:r.hovedserie,Udgiver:r.publisher,Billedlink:r.cover,Link:metadata?.sourceUrl||r.source_url||"",Kilde:metadata?.sourceUrl||r.source_url||"",Genre:metadata?.genre||"","Kort beskrivelse":metadata?.shortDescription||"","Lang beskrivelse":metadata?.longDescription||"",Emner:metadata?.topics.join("; ")||"",topics:metadata?.topics||[],"Supplerende ligheder":similarities.join("; "),supplementarySimilaritiesRaw:similarities.join("; "),supplementarySimilarities:similarities.map(title=>({title,hostQualifier:null})),needs_editorial_review:metadata?.needsEditorialReview??true,source_episode_guid:metadata?.sourceEpisodeGuid||r.source_episode_guid||""})}const byId = new Map((registry?.records || []).map(record => [record.podcast_id, record]));
  return [...sheet, ...out].map(row => withSeriesTitles(row, byId.get(row["Podcast-ID"])));}
import { metadataForVerifiedDrRecord } from "./verified-dr-series-metadata.mjs";
