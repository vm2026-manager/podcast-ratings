# Coveropskalering — kontrolnotat (2026-12-01)

Syv covers på den viste podcastliste havde kildemateriale på højst 225×225 px. De er erstattet via den checksum-bundne manuelle intake. Den bedste tilgængelige *Katastrofe*-forside på 640×640 px blev brugt til *Eksplosionen der (måske) ændrede verden*.

| Podcast-ID | Titel | Kilde | Kildeformat | SHA-256 |
|---|---|---:|---|---|
| `eksplosionen der maske ændrede verden` | Eksplosionen der (måske) ændrede verden | 640×640 | JPEG | `92af92c0001525143868edafb62686ec5697be958c3fb650f6b88a5c716416b7` |
| `europa rundt med hebo` | Europa rundt med Hebo | 225×225 | WEBP | `10c81699984ec100ad5203c37e138199530dad7f0e868dd2e18a66406e17733a` |
| `souplesse` | Souplesse | 225×225 | WEBP | `10c81699984ec100ad5203c37e138199530dad7f0e868dd2e18a66406e17733a` |
| `fodbold var bedre i 90 erne` | Fodbold var bedre i 90'erne | 225×225 | WEBP | `10c81699984ec100ad5203c37e138199530dad7f0e868dd2e18a66406e17733a` |
| `reality tjek` | Reality tjek | 225×225 | WEBP | `348814470789d16d60694ce32b0f59d7dafa3f19f0a75fac0475862011ed2596` |
| `peter og profeterne` | Peter og Profeterne | 225×225 | WEBP | `ddfd2f58006720ba8fa1ba69b8e0dfc6343b4188b6d572e7f45fe6701d2eca01` |
| `troels bech i en samtale` | Troels Bech i en samtale | 225×225 | JPEG | `d6953eb98d8fe8fa5a791eb83a3386e0571ee64de1ebf9906aaba53dc7c90cfb` |

## Metode

Intake laver 1400×1400 PNG med sRGB og LANCZOS, og bevarer hele billedet med padding ved behov. Der tilføjes ingen tekst eller grafik, og der foretages ingen beskæring eller AI-generering. Opskalering interpolerer eksisterende pixels; den genskaber ikke detaljer, som ikke findes i de små kilder. Det er derfor de samme godkendte motiver i større, ensartede filer, ikke en nytegning.

## Identitetskontrol

Tre tidligere fund var historiske Mediano-episodeposter, som sitet undertrykker, når den kanoniske hovedserie findes. De fik derfor ikke selvstændige covers: `den store talentserie` vises under `klub mediano`, `sagen om de 15 point forsvandt fra i lommen af den gamle dame` under `mediano special`, og `landsholdets analytiker mounir akhiat` under `troels bech i en samtale`. Den viste hovedserie *Troels Bech i en samtale* er med i ændringerne. De andre to underliggende posters hovedserier har ikke dette 225 px cover i den viste katalogliste.

Katalog-ID, titel, udgiver og aktuelt `Billedlink` er valideret præcist for hver registrering. De tidligere manifest-stable keys er bevaret og knyttet til det eksakte `Podcast-ID` gennem `legacyReview`; der er ikke matchet på filnavne alene.


## Næste ti laveste coverkvaliteter — 2026-12-01

Efter de første syv opdateringer blev de næste synlige podcast valgt ved at sortere kvalitetsklasse stigende (E før D), derefter kildens pixelareal stigende, og til sidst titel alfabetisk for ens kilder. Det gav tre E-covers på 225×225 px og syv D-covers på 400×400 px. Udvalget omfatter kun podcast, som katalogets visningslogik faktisk viser; skjulte historiske aliaser er udeladt.

| Podcast-ID | Titel | Klasse | Kilde | Kildeformat | SHA-256 |
|---|---|---:|---:|---|---|
| `em bold` | EM-bold | E | 225×225 | PNG | `4f1cd77b33938f5b03fa24dbf40f4b7aa0f3f34b4195489f9132d415c401649f` |
| `i dinosaurernes fodspor` | I Dinosaurernes Fodspor | E | 225×225 | JPEG | `e347f9d884808e23311c78c175e014da7f95d248e7c2c64281d0a7927e6e8114` |
| `spiralkampagnen` | Spiralkampagnen | E | 225×225 | PNG | `63d5dc887911a5871a85d8a0e88a2fd4123ffd6cb0866397dde309a94e70aa07` |
| `banderelateret` | Banderelateret | D | 400×400 | WEBP | `d8dc090e1a55aede0b1e681d6a4f4f8c9312f4e78a83b7769053f3db7d12f48b` |
| `brødrene fuhlendorff` | Brødrene Fuhlendorff | D | 400×400 | WEBP | `5329518017b3d1224e9967203d58ab43b318bdb2deebac0b89786aa789f8d7bb` |
| `dødskulten the zizians` | Dødskulten The Zizians | D | 1000×1000 | JPEG | `d773c2ba1ec7a6983aeefd40f55321614e80d862622843331fc5230e0412ed27` |
| `endnu et attentatforsøg pa trump` | Endnu et attentatforsøg på Trump | D | 1000×1000 | JPEG | `d773c2ba1ec7a6983aeefd40f55321614e80d862622843331fc5230e0412ed27` |
| `gaslight` | Gaslight | D | 400×400 | WEBP | `c00d7d9927e248e11e10c3c4bda5918ee592a9bf98e3b27ca9a8f77e9100d525` |
| `internettets hustlere` | Internettets hustlere | D | 1000×1000 | JPEG | `d773c2ba1ec7a6983aeefd40f55321614e80d862622843331fc5230e0412ed27` |
| `lundin pa livstid` | Lundin på livstid | D | 400×400 | WEBP | `96e69d67be79a19965c187210b1526f8ac19421ce0a4cee7e950db9c7f769f10` |

De tre Radio IIII covers deler samme officielle billedsti. Kilden blev hentet ved 1000×1000 i stedet for katalogets 400×400; nedskaleret til sammenligning afviger den i gennemsnit 1,527 niveauer pr. farvekanal fra den gemte 400 px kilde. Podimo-links til Banderelateret, Brødrene Fuhlendorff og Lundin på livstid returnerede 404, så deres eksisterende identitetskontrollerede 400 px originaler blev bevaret. SAGA Talks/Gaslight forblev også på den tilgængelige 400 px original, da højere signerede varianter ikke kunne hentes.

EM-bold havde en uoverensstemmelse: det aktuelle eksterne kataloglink viser et andet motiv end EM-bold-logoet i den eksisterende manifest-original. Den eksisterende original blev brugt og den manuelle override knyttet til det eksakte EM-bold-ID, så et fremmed cover ikke bliver knyttet til podcasten. Alle ti ID/titel/udgiver-koblinger blev valideret mod den aktuelle katalogrække og manifestets fulde legacy identity tuple.

Intake producerer ensartede 1400×1400 sRGB PNG-filer med LANCZOS og uden beskæring, tekst, grafik eller genereret detalje. Kilder på 225 eller 400 px bliver større filer, men opskalering genskaber ikke tabte detaljer.
