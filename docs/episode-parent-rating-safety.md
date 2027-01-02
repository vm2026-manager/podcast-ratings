# Bevar samlede karakterer ved episodehandlinger

## Status og afgrænsning

Forberedt til kodegennemgang på `aa2bec3141a6ba612049f8585c309c5c75c6b313`.
Ingen deploy, migration, SQL-/RLS-ændring eller produktionsmutation er en del af
rettelsen. Testdata er udelukkende fiktive.

Den eksisterende model gemmer både direkte og tidligere episodeafledte værdier i
`user_ratings`, uden et pålideligt oprindelsesfelt. En browserbackup med
`hasManualRating` kan være en oprindelig værdi, en senere serverværdi eller et
forældet snapshot fra en anden handling. En klient kan ikke gøre den sondring
sikker ved at sammenligne karakterer, tidsstempler eller et selvangivet formatflag.

## Konstaterede kodeforløb

1. Sidste episodevurdering kunne slettes i en browser uden backup, hvorefter
   synkroniseringen slettede en eksisterende `user_ratings`-række.
2. Gemning startede efterbehandling uden at afvente den. En efterfølgende sletning
   kunne gendanne en karakter og rydde backupen. Den forsinkede efterbehandling
   kunne derefter se nul episoder uden backup og slette karakteren igen.
3. En statistikfejl efter en gennemført episodesletning kunne udløse et
   kompenserende upsert af den gamle episodekarakter. Det kunne tilsidesætte en
   nyere handling i en anden klient eller blive udført efter et kontoskift.

Disse er reproducerede kodeveje med kontrollerede mocks, ikke identificerede
produktionshændelser. Der er ikke rekonstrueret eller rettet individuel historik.

## Konservativ klientrettelse

- Episodegemning, -sletning og baggrundsafstemning skriver ikke automatisk til
  `user_ratings`. Den gamle persistenshjælper er fjernet. Direkte, eksplicitte
  podcastvurderinger bruger fortsat deres eksisterende gemme-/sletteforløb.
- Den personlige episodeafledte karakter vises som en overlejring, også for
  almindelige podcasts. Nul episoder afslører den bevarede serverværdi, inklusive
  værdien 0; den fortolkes ikke som en beviseligt oprindelig manuel karakter.
- Eksisterende browserbackups bevares uændret. De promoveres, gendannes eller
  ryddes ikke automatisk. Der indføres ingen heuristisk migrering.
- Det første episodegem kræver ikke længere en browserbackup for at beskytte
  serverkarakteren, fordi denne ikke overskrives. Lokal episodelagring kan stadig
  fejle, hvis browserlagringen ikke virker.
- Gemning afventer efterbehandlingen, før dens eksisterende podcastlås frigives.
  Et andet episodeindgreb på samme podcast i samme fane afvises, mens låsen holdes.
  Låsen dækker mutation og efterbehandling; den erhverves efter eventuelle
  asynkrone identitetsopslag. Disse opslag har fortsat ingen rækkefølgegaranti.
- Efterbehandling får den oprindelige bruger-/sessionsgeneration. Den kontrolleres
  før og efter asynkrone læsninger. Gemme-/sletteforløb kontrollerer også konteksten
  efter databasesvaret og før UI-/cacheopdateringer. Efterbehandling kontrollerer
  også, at den aktuelle lokale episodekarakter stadig svarer til gemningen, så
  en kendt efterfølgende sletning/ændring ikke får en gammel profilopdatering.
- `finally` frigiver den oprindelige låsemængde. En gammel kontos svar kan ikke
  frigive en ny kontos lås eller nulstille dens busy-visning.
- En gennemført episodesletning omgøres ikke ved en efterfølgende statistikfejl.
  Fejlede mutationer giver heller ikke et blindt kompenserende upsert.

Magten og Kampen om historien beholder deres visningsbaserede særregel. Direkte
sæsonkarakterer (også 0) har fortsat prioritet; syntetiske sæsonidentiteter bevares. Gruppemedlemskab, offentlige
RPC'er, ID'er, kildegrænser og redaktionelle karakterer ændres ikke.

## Faner, enheder og begrænsninger

Beskyttelsen af `user_ratings` afhænger ikke af en delt browserbackup, storage-
events, BroadcastChannel eller Web Locks: ingen af de opdaterede episodeklienter
udsteder de implicitte parent-writes. Tests kører to uafhængige kontekster med
henholdsvis fælles og separat browserlagring mod en fælles fiktiv server.

Podcastlåsen er lokal for fanen. Den serialiserer ikke samme episode på forskellige
enheder. Direkte episodehandlinger bruger fortsat serverens eksisterende
sidst-gennemførte-write-adfærd. Kontrollen af antal episoder før en direkte
podcastændring og selve ændringen er heller ikke en samlet servertransaktion;
en anden enhed kan ændre episoder imellem de to trin. Et allerede sendt kald for den tidligere konto kan
ikke trækkes tilbage ved kontoskift, men kalderens oprindelige bruger-ID bevares,
og dets svar må ikke ændre den nye kontos klienttilstand. Andre faners/enheders
visningscache bliver ikke automatisk synkroniseret af rettelsen; et genindlæst
serverresultat er nødvendigt for at se deres seneste ændringer.

Gamle faner med den tidligere JavaScript-version kan stadig udføre de gamle writes.
En klientrettelse er derfor ikke en universel servergaranti. Ingen browserbaseret
lås kan beskytte mod gamle klienter eller koordinere alle enheder.

### Betydning for offentlige og gemte karakterer

Det offentlige view prioriterer fortsat en eksisterende `user_ratings`-værdi over
episodegennemsnittet. Denne rettelse lader den værdi stå. Egen episodevisning og
lytternes gennemsnit kan derfor afvige. Profilstatistik, der direkte bruger gemte
samlede karakterer, kan også afvige fra den aktuelle episodeoverlejring.
Sæsongruppens eksisterende sammenregning læser ligeledes gemte sæsonrækker.
En sæson med kun episodevurderinger får derfor ikke længere automatisk en ny
samlet sæsonrække med i den sammenregning. Dette er en bevidst sikkerhedsbegrænsning
i reviewforslaget, ikke fuld funktionsparitet med den gamle materialisering.

Når ingen direkte række findes, kan det eksisterende offentlige view bruge
episodevurderingerne uden en ny `user_ratings`-række. Historiske serverværdier, der
allerede er episodegennemsnit, bliver ikke automatisk omklassificeret eller
gendannet. Produktvalget mellem offentlig manuel prioritet og episodeprioritet
skal godkendes særskilt før en senere udgivelse.

Den skrivefrie audit i den forudgående opgave fandt en installeret Kirsten-RPC
med sæsonprioritet, som er nyere end repositoryets historiske beskrivelse.
Rettelsen anvender ingen lokal SQL som erstatning for produktionsfunktionen.

## Hvad en fuld serverløsning kræver

Følgende er et designforslag, ikke SQL til afvikling:

1. Adskil eksplicit manuelt input og beregnede værdier. Giv historiske værdier
   status som `legacy_unknown`, indtil oprindelsen er verificeret; gæt ikke.
2. Brug et autentificeret, transaktionelt mutationskald pr. bruger/podcast med
   forventet revision og idempotensnøgle. Det skal kontrollere konto, episode,
   kilde/sæson, ændre vurderingen og beregne resultatet under samme lås/transaktion.
3. Bevar eksplicitte manuelle værdier serverbaseret. En nul-episodehandling må
   aldrig slette dem ud fra fravær af en browserbackup.
4. Afvis forældede revisioner og lad klienten genlæse og prøve bevidst igen.
   To enheder skal ikke kunne genanvende et gammelt snapshot som skriveautoritet.
5. Håndhæv den nye kontrakt på serveren, også for gamle klienter. Afklar RLS/
   skriveadgang og kompatibilitet som en separat ændring med konkret godkendelse.
6. Fastlæg personlig/offentlig prioritet og regler for sæsoner, kilder, 0,
   inaktive episoder, offline data og delvist fejlede forespørgsler. Test restore
   og rollback uden at overskrive nye brugerhandlinger.

Schemaændringer, backfill, adgangsændringer og aktivering kræver isoleret test,
backup, review og særskilt produktionstilladelse. Ingen af dem udføres her.

## Reviewrettelse: manuel episodeliste uden episodeConfig

Den første reviewpakke krævede fejlagtigt en ikke-null `episodeConfig` i
`getUserRatingForPodcast`. Det udelukkede gyldige manuelle episodelister, selv om
`podcastSupportsEpisodes` og den eksisterende indlæsningslogik understøtter dem.
`bitcoin bedraget` (`catalogue-v1-5276537b`) er et offentligt katalogeksempel med
fem manuelle titler og uden feedkonfiguration; ingen af dets brugerdata er læst.
Reproduktionen bruger udelukkende fiktive podcasts og vurderinger.

Den almindelige overlejring kræver nu `podcastSupportsEpisodes`, uden særskilt
krav om konfiguration. Afventningsgrenen bruger `episodeConfig?.ownRatingMode`,
så en manglende konfiguration ikke udløser en fejl. Magten/Kampen beholder den
konfigurerede særregel, og eksplicitte sæsonrækker har uændret prioritet.

En afklaret manuel liste med episodegennemsnit 9,0 viser 9,0, både over en gemt
6,3, over gemt 0 og uden gemt karakter. Nul episoder afslører den gemte værdi.
Version 2 brugte ved uafklaret indlæsning den gemte værdi som fallback.
Den efterfølgende ranglisterettelse nedenfor erstatter denne del: ukendte egne
karakterer vises ikke, før episoderne er afklaret. Et delvist kendt gennemsnit
promoveres ikke til afklaret karakter.

De nye tests bruger de faktiske funktioner for manuelle titler, understøttelse,
indlæsningsstatus, episodegennemsnit, egen-rangering og mobile scorefelter. De
kontrollerer også lokal gemning/sletning uden konfiguration og uden databasewrites.
Den oprindelige pakke fejlede 9 af de første 42 scenarier før kodeændringen;
efter rettelsen består de udvidede 45 scenarier. Ingen persistensregel ændres i
denne reviewopfølgning; beskyttelsen af `user_ratings` er uændret.

## Reviewrettelse v3: samlet læsemodel for egen rangliste

Den faktiske v2-app blev reproduceret med en ny session: 6,3 kunne sortere en
podcast som nr. 42, selv om episodegennemsnittet var 9,0. En podcast uden direkte
række kunne helt mangle en egen karakter. Scroll kunne hente værdien uden at
omplacere rækken, og mobile scorefelter kunne blive stående med et gammelt tal.

`ensureOwnRatingHydration` indlæser nu én delt snapshot pr. konto/session og
katalogversion ved besøg på ranglisten. Brugerens aktive episodevurderinger læses
via det eksisterende join, med eksplicit brugerfilter, keyset-pagination i sider
på højst 500 og et eksakt antal fra første side. En lavere servergrænse udløser
flere sider, ikke en falsk færdig cache. Fejlede sider, manglende antal, modstridende
identiteter og ændrede svar giver fejl; intet delvist gennemsnit frigives. Budgettet
er højst 100 sider / 50.000 rækker pr. læseforløb, ellers vises en fejl.

Manuelle titler og lokale data læses uden migrationshjælpere. Ulæselig eller
ugyldig lokal lagring giver fejl, så manglende adgang ikke fortolkes som nul ratings. Kun allerede ratede
serverepisoder med manuel kilde og lokalt ratede manuelle nøgler kræver yderligere
mapping-læsninger; nøgler batches med højst 100 nøgler og 3.000 URL-kodede
tegn pr. gruppe, også med pagination. Den nye
ranglistesti kalder ikke `fetchManualCanonicalEpisodeMappings`, da denne ældre
hjælper også kan oprette mappings og migrere vurderinger. På denne sti er alle
serverkald SELECT; ingen RPC, insert, upsert eller delete anvendes. Eksisterende
særlige identity-/source-/sæsonregler og manuel karakter 0 bevares.

Uafklarede egne episodekarakterer vises som ukendte. Ved aktiv “Min vurdering”
afventer listen den komplette læsning og viser en eksplicit fejl/genprøvning ved
problemer. Andre ranglistevisninger kan fortsat vise de offentlige placeringer.
Efter afklaring opdateres scorefelter, rækkefølge og rangtal ved én samlet rendering;
scrollanker og tastaturfokus bevares. Mobile felter genopbygges ligeledes. Fejl i
gemte bogmærker blokerer ikke egne karakterer, hvis podcastkaraktererne er læst.

Igangværende læsninger deles, og rendering genstarter ikke en fejlet læsning.
“Prøv igen” genlæser bevidst. Et nyt konto-/sessionsforløb nulstiller modellen.
En episodegemning/-sletning invaliderer et igangværende snapshot og holder en ny
læsning tilbage, mens mutationslåsen holdes. Gamle konto-, katalog- og mutationssvar
må ikke udgive cache eller opdatere en ny konto. Ældre per-podcast-læsninger har
også versionskontrol, så de ikke overskriver et nyere samlet læseforløb.

Dette er en klientbaseret læserettelse, ikke et atomisk database-snapshot. Ændringer
fra andre enheder kan fortsat kræve en ny session eller bevidst genindlæsning;
der tilføjes ingen polling eller driftsjobs. Produktionskvoter, latency og RLS er
ikke målt eller ændret. Det eksisterende read af direkte podcastkarakterer er
fortsat separat; offentlige gennemsnit og profil-/sæsonpolitik ændres ikke.
Gamle klienters writes og historiske værdier uden provenance kræver fortsat den
separate serverløsning beskrevet ovenfor. Ingen cacheversion eller deployændring
er aktiveret i denne reviewopgave.

Nye tests: `test-own-rating-hydration.mjs` tester pagination, servertrunkering,
samtidige læsere, fejl/genprøvning, kontoskift, mutationer, manuelle mappings,
identitetskonflikter, kilder, sæsoner, 0 og decimaler. Browsertesten kører den faktiske
app i isolerede kontekster med fiktive API-svar og blokeret eksternt netværk. Den
tester kold rangliste, delayed/error/retry, flere karakterer inklusive episodes-only,
320/390/768 px, mobilopdatering, fokus/scroll, manuelle lister og kontoskift.
Begge er føjet til den fulde kritiske gate.

## Verifikation

`node scripts/test-episode-parent-rating-safety.mjs` tester de faktiske klient-
funktioner med fiktiv server, browserlagring, konti og kontrollerede forsinkelser.
De 45 scenarier dækker begge risici, backup med/uden værdi, et selvangivet proveniensflag,
karakter 0, manglende samlet karakter, fejl ved gemning/sletning/statistik/lokal
lagring, kontoskift under identitetsafklaring, mutation og efterbehandling,
faner/enheder, Magten, Kampen om historien og sæsoner. Selv et backupformat,
der påstår kendt manuel oprindelse, bruges ikke som serverautoritet.
En uløst episodeforespørgsel viser nu ingen verificeret egen karakter.
Den gemte værdi bruges først efter afklaring af nul episodevurderinger.
Magten/Kampen beholder den hidtidige afventende visning i samme situation.

Testen er tilføjet den eksisterende `critical-regression-gate.mjs`. De konkrete
gennemførte checks og eventuelle begrænsninger rapporteres med reviewmaterialet;
en grøn klienttest beviser ikke en produktionsdeploy eller en global serverlås.
