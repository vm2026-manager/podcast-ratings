# #710 - Kontrollér nye podcastserier uden AI-kørsler

## Formål og afgrænsning

Erstatter de gentagne AI-starter til kontrol af nye importerede podcastserier med en daglig, skrivebeskyttet GitHub-kørsel. Den gamle Codex-automatisering `d69ac093-939d-421b-8c2c-c921cc09f196` forbliver pauset, ligesom de øvrige fire opgaver, brugeren har pauset. Denne ændring genaktiverer ingen af dem og erstatter kun Sheets-kontrollens detektion, ikke de øvrige opgavers funktioner.

Kontrollen kalder ingen AI og foretager ingen database-, katalog- eller Sheet-writes. Nye kandidater samles til manuel afklaring. En bruger kan derefter vælge at bruge AI til en konkret verificeret ny serie; der startes ingen agent automatisk.

## Autoritativt katalog og identitet

Google Sheets-filen `1V21y9uMx_fGethrT47hILWczgK_ZSNRfksSKWuR69ss`, fanen Ark1 (gid 0), er katalogmaster. Den publicerede CSV-URL fra den eksisterende katalogsync bruges. Dens 1.566 udfyldte Podcast-ID'er blev 22. december 2026 sammenholdt med den oprindelige fils kolonne V gennem den godkendte Google Sheets-forbindelse: præcis samme ID-mængde, uden dubletter. Arkets 2.957 rækker omfatter tomme rækker.

Kun et eksakt Podcast-ID-match fjerner en kandidat. Der bruges ingen casefolding, accentfjernelse eller fuzzy titelidentitet. Manglende/blanke eller dublerede katalog-ID'er stopper kontrollen før databasekald. Kandidater er ikke automatisk nye podcasts: artikelkilder, historiske aliases og redaktionelt fravalg skal afklares, uden remapping af episode- eller ratingidentiteter.

## Læseadgang og ressourcebudget

`episode_import_runs` er ikke offentligt læsbar, og der tilføjes hverken en RPC, privilegeret nøgle eller nye RLS-rettigheder. Scriptet læser de allerede offentligt tilgængelige aktive `podcast_episodes` gennem frontendens eksisterende publishable/anon-konfiguration i `index.html`. Det accepterer ikke secret- eller service-role-nøgler. Publishable keys sendes kun som `apikey`, legacy anon JWT også som bearer.

Kun `id,podcast_key,imported_at,source` hentes; ingen lyd, episodebeskrivelser, ratings eller brugerdata. Kontrollen beviser, at en aktiv episode er tilgængelig; den dokumenterer ikke, at alle importjobs er gennemført. Der kaldes ingen importfunktion og ændres ingen importfrekvens.

En aggregeret read-only baseline viste 59 aktive episodeposter med 40 nøgler importeret i det seneste døgn. Den første live CLI-kørsel fra AI-pausens tidspunkt læste 51 poster med to REST-kald, og genkørsel med overlap læste 59 med to REST-kald og nul nye kandidater. En Fri Politik-artikelkilde blev bevaret som manuel kandidat. Ingen øvrige produktionsdata blev ændret.

Kontrollen fra #710 havde intet indeks på `imported_at`. Den 28. december blev HTTP 500 reproduceret med PostgreSQL-kode `57014` (statement timeout), og `EXPLAIN` under rollen `anon` viste sekventiel læsning og sortering. Produktionskataloget havde seks andre episodeindeks, men ingen på importkontrolpunktet. Sidebudgettet begrænser HTTP-kald og returnerede rækker, ikke PostgreSQL's interne antal undersøgte rækker.

#713 forbereder det ikke-unikke, partielle indeks `podcast_episodes_active_import_cursor_idx` på `(imported_at, id) WHERE is_active = true` i `supabase/migrations/20261228175542_index_active_episode_import_cursor.sql`. Det matcher den eksisterende forespørgsel og ændrer ingen data, RLS-politikker eller identiteter. Migrationen blev efter brugerens konkrete godkendelse aktiveret i produktion 28. december 2026 kl. 17.55 UTC og registreret af Supabase med version `20261228175542`. SQL-filen følger denne faktisk registrerede version; ingen historiske migrationsrækker er ændret. Migrationen bruger én transaktion, `lock_timeout = 1s` og `statement_timeout = 15s`. Det almindelige indeksbyg kan kortvarigt blokere writes under kørslen; ved låsekonflikt eller timeout rulles transaktionen tilbage. Indeksvaliditet og readiness er bekræftet i produktion. Indekset fylder 2.113.536 bytes. Episodeantal og identitetsfingerprint samt alle 441 episodevurderinger havde uændrede fingerprints før og efter aktivering. Ingen generel `db push`, højere timeout eller ændret kørselsfrekvens er nødvendig.

Indeksdefinitionen er afprøvet i isoleret PGlite/PostgreSQL med 60.000 syntetiske episoder: planer skifter fra sekventiel læsning/sortering til indekslæsning under `anon`-RLS, 180 aktuelle aktive episoder bevares i præcis samme rækkefølge, mikrosekund-tidsstempelkollisioner pagineres korrekt, og fingerprints for alle episodefelter, vurderinger og RLS-politikker er uændrede. Indekset fyldte 2.220.032 bytes i prøven; produktionsstørrelsen og samtidige writers er ikke målt af den isolerede test.

Ved PostgreSQL-kode `57014` afslutter scriptet nu efter første forsøg med en konkret fejl om importindekset. Svaret logges ikke, og kø og kontrolpunkt bevares. Andre midlertidige 500-fejl, 502/503/504 og netværksfejl har fortsat højst to genforsøg inden for samme budget.

Scriptet kører dagligt kl. 05.45 UTC. Sider på højst 500 poster læses med `(imported_at,id)`-pagination, også hvis serveren returnerer en kortere side. Budgettet er højst 20 REST-kald og 10.000 minimale metadata-rækker pr. kørsel; budgetoverskridelse fejler uden nyt kontrolpunkt. Typisk forventes én kataloglæsning og to REST-kald dagligt ud fra baselinen. Dette bruger GitHub Actions-minutter og almindelig Supabase-trafik, men ingen ChatGPT-/Codex-kapacitet.

Netværksfejl og HTTP 500/502/503/504 genforsøges højst to gange med henholdsvis ét og to sekunders pause. Ark1 har højst tre GET-forsøg; samtlige episodeforsøg inklusive genforsøg tæller mod det fælles budget på 20. HTTP 401/403, ugyldigt indhold og andre permanente fejl genforsøges ikke. Fejlmeldingen angiver Ark1 eller offentlige episoder uden at logge en nøgle. Dette håndterer den midlertidige HTTP 500, som den første GitHub-kørsel efter #799 ramte; kø og kontrolpunkt var ikke blevet gemt.

## Vedvarende kø og fejl

Kontrolpunkt og hele køen ligger i samme JSON-state. Første kørsel starter et døgn før AI-pausen, `2026-12-20T15:40:00Z`, så mellemrummet mellem den sidste AI-kontrol og pausen også er dækket; den er ikke en historisk fuld audit. Senere kørsler genlæser et døgn før kontrolpunktet for at fange forsinkede transaktioner. Forsinkelser længere end et døgn kræver målrettet manuel genkontrol. Eksisterende køposter forbliver, selv når ingen nye episoder findes.

GitHub-workflowet serialiserer alle kørsler. Det gendanner artifact `imported-series-review-state` fra den seneste vellykkede main-kørsel og uploader en ny version efter succes. State læses aldrig fra en PR- eller anden branch. Artifact beholdes i 90 dage; en manglende/udløbet artifact fra en tidligere vellykket kørsel stopper jobbet frem for at nulstille køen. Ved lang driftsstandsning skal seneste state gendannes manuelt. Den daglige drift fornyer retentionstiden.

Lokale processer bruger desuden en eksklusiv lock. Efter et procesnedbrud kræver en efterladt `.lock` manuel kontrol af, at processen er stoppet. Læsefejl, ufuldstændig pagination og ugyldig state flytter ikke kontrolpunktet. Kø og kontrolpunkt udskiftes atomisk efter færdig læsning. Et fejlet artifact-upload efter scriptet gør workflowet mislykket; næste kørsel genbruger den forrige vellykkede state og genbehandler sikkert uden agentstarter.

## Brug og verifikation

```powershell
node scripts/test-detect-new-imported-series.mjs
# Separat isoleret SQL-test; PGlite er kun et lokalt testværktøj, ikke en ny projektdependency.
node scripts/test-imported-series-index.mjs C:/path/to/pglite/dist/index.js
node scripts/detect-new-imported-series.mjs --state C:/persistent-state/podcast-series/state.json
```

Ingen nye miljøvariabler eller secrets er nødvendige. `--catalogue FILE` accepterer et JSON-array af katalogrækker til lokal test. `--since ISO_TIMESTAMP` angiver kun startpunktet for en ny state; et eksisterende kontrolpunkt bevares. `--until ISO_TIMESTAMP` giver en reproducerbar snapshotgrænse mindst ét minut tilbage.

Testene dækker præcis identitet, titelkonflikter, bevaret kø, dubletter, mikrosekund-tidsstempler, korte REST-sider, tidsstempelkollisioner, pagination uden fremskridt, sidebudget, 24-timers overlap, public-only nøgler, samtidighed, kilde- og statefejl samt workflowets daglige frekvens og read-only permissions. Testen er med i den eksisterende fulde critical-regression-gate.

I GitHub Actions åbnes **Imported series review without AI**. Joboversigten viser nye og afventende kandidater; den fulde kø downloades fra run-artifactet. Ingen issue-, mail- eller chatbeskeder sendes automatisk. Ark1-rækker, metadata, genres, covers og lignende podcasts kræver fortsat verificering og den sædvanlige godkendte redaktionelle proces.

Rollback: deaktivér workflowet i GitHub og bevar/download seneste state. De gamle AI-tidsplaner skal ikke genaktiveres automatisk.

## Aktivering og rollback af #713

En merged PR aktiverer ikke indekset i Supabase. Efter godkendt indekstilføjelse: kontroller `pg_index.indisvalid`/`indisready`, gentag den præcise read-only `EXPLAIN` under `anon`, og kør den daglige GitHub-kontrol én gang fra main. Den skal gendanne seneste vellykkede state, indhente hele pausen med det eksisterende overlap og gemme nyt artifact. En anden kørsel må ikke oprette dubletter. Produktionsaktivering er udført efter særskilt godkendelse. `EXPLAIN` under `anon` bruger nu det nye indeks uden sekventiel læsning og sortering. Resultatet af driftsprøverne dokumenteres nedenfor.

Rollback af scriptet kan ske ved revert af PR-en. Et allerede aktiveret indeks skal kun fjernes ved særskilt godkendelse med `DROP INDEX public.podcast_episodes_active_import_cursor_idx`; bevar kandidat-køen og genaktivér ikke AI-tidsplanerne automatisk.


### Verificeret drift efter aktivering

[Indhentningskørslen](https://github.com/vm2026-manager/podcast-ratings/actions/runs/52352529340) gennemførte med den gendannede kø fra sidste vellykkede main-kørsel: 271 episodeposter, to databasekald og én Ark1-læsning, to nye kandidater og tre afventende i alt. Kontrolpunktet blev flyttet til 28. december, og nyt state-artifact blev gemt.

[Genkørslen](https://github.com/vm2026-manager/podcast-ratings/actions/runs/52352736986) gennemførte med 43 episodeposter, to databasekald, én Ark1-læsning og nul nye kandidater. De to artifacts blev sammenlignet: den afventende kø er identisk, har tre entydige nøgler og ingen dubletter. Kandidater er fortsat kun forslag til manuel afklaring; ingen Ark1-rækker er skrevet.

Indekset er bekræftet både `indisvalid` og `indisready`, og den offentlige forespørgsel bruger indekslæsning. De uændrede før-/efter-fingerprints omfattede alle 51.966 episodeidentiteter og alle 441 episodevurderinger. Det aktive indeks fylder 2.113.536 bytes. Den eksisterende daglige kørsel kl. 05.45 UTC og grænsen på 20 databasekald er uændret. Ingen AI-tidsplaner er aktiveret. En fremtidig planlagt kørsel er ikke allerede observeret ved denne aktivering; de to verificerede main-kørsler var manuelle kald af det samme skrivebeskyttede workflow.
