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
