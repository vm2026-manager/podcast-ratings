# Hurtig visning af forsiden

Pages bygger to filer direkte i udgivelsesmappen med `node scripts/build-homepage.mjs "$RUNNER_TEMP/site/data"`. De skal ikke committes. Den originale katalogfil, billedoversigt og synkroniseringen fra Google Sheets bevares.

- `homepage.json` indeholder offentlige kort fra karrusellens pulje, de faste podcasts og ugens anbefalinger. Browseren vælger selv den aktuelle time. Filen bruges kun til visning. Detaljer og gemte favoritter venter på den fulde post fra kataloget.
- `podcast-covers.json` bevarer billedopslag, manuelle valg, kildeadresser, størrelser og fulde kontrolsummer. Historik fra billedbehandlingen udelades.

HTML i Pages-udgivelsen aktiverer filerne efter vellykket validering. Et almindeligt lokalt checkout bruger standardfilerne. Ved fejl i en af de afledte filer kan den fulde visning stadig indlæses. Filerne genvalideres via HTTP ved genbesøg.

Kør `node scripts/test-homepage-preview.mjs` med projektets Playwright-installation. Testen bygger begge filer i hukommelsen, forsinker kataloget ved fire skærmbredder og afprøver også bortfald af begge filer. Kør `node scripts/build-homepage.mjs` uden argument for at kontrollere alle billedopslag og 24 timer af karrusellens rotation uden at skrive filer.

Ved ændringer i billedopslag eller kortvisning skal feltlisterne i byggeren kontrolleres. Den tidlige visning kan slås fra ved at fjerne trinnet til generering af forsidedata fra Pages-workflowet.
