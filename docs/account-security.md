# Konto og adgangskode

## Anmodning om kontosletning

Profil → Indstillinger → Slet konto viser kontaktadressen og åbner en mail med et fast emne. Linket indeholder ingen kontooplysninger. Brugeren skal selv sende anmodningen. Kontoen er fortsat aktiv, og mailen er ikke i sig selv bevis for ejerskab.

Bekræft identiteten via en godkendt procedure, før der handles på anmodningen. Bed aldrig om adgangskoder, engangskoder eller nulstillingslinks. Send først en bekræftelse på sletning efter verificeret behandling. Feltet til svar på podcastforslag vises til brugeren og må ikke bruges til interne noter.

Automatisk sletning forudsætter en separat beslutning om behandling af brugerdata, bedømmelser, forslag og sessioner. Test med to fiktive brugere i et isoleret miljø. Kontrollér både manglende login, afbrudt handling, ejerskab, eksisterende sessioner og uændrede data for den anden bruger. Følg projektets krav om backup, før- og efterkontrol og specifik godkendelse af produktionsændringer.

## Nye adgangskoder

Siden har ingen egen længdegrænse for adgangskoder. Felterne skal være udfyldt, og ved ændring og nulstilling skal gentagelsen matche. Supabase Auth afgør, om adgangskoden accepteres.

## Lokal test

Kør `node scripts/test-account-security.mjs` fra projektroden med Playwright og Chromium. Testen bruger fiktive kontodata og blokerer eksterne forespørgsler. Den kontrollerer browserens kald til en simuleret tjeneste og adressefeltets placering på mobil og desktop. Den bekræfter hverken serverindstillinger eller modtagelse af mail.
