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


## Næste tyve laveste coverkvaliteter — 2026-12-01

Efter de foregående 17 coveropdateringer blev de næste synlige podcast valgt ved at sortere den oprindelige manifestkvalitet stigende (D før C før B), derefter originalens pixelareal og alfabetisk titel ved lighed. Ved publiceringskontrollen viste GitHub, at Bedraget, Hvem er Phlake? og Hammer & Brüchmann var nødvendige verificerede originaler for Instagram-planens 15 kandidater. Deres eksisterende covers blev derfor bevaret. Tre næste kandidater — 112 for knuste hjerter, Om Søndagen Græder Vi og Efter Epstein-filerne — erstattede dem, så batchen fortsat indeholder 20 nye covers. Det endelige batch består af 14 D-covers (13 på 400×400 og ét på 447×447), ét C-cover på 720×720 og fem B-covers på 1000×1000 px eller derover. Udvalget bruger katalogets faktiske visningsliste; allerede manuelle covers og skjulte historiske aliaser er udeladt.

| Podcast-ID | Titel | Klasse | Brugt kilde | Format | SHA-256 |
|---|---|---:|---:|---|---|
| `panser` | Panser | D | 1200×1200 | JPEG | `b448f692d2ff1c4f2a1d1b3deea7856b45afb4e4bca3537b4bb9d5d0e7d4079d` |
| `pa flugt fra min stalker` | På flugt fra min stalker | D | 1200×1200 | JPEG | `5cd625c6ae4c3d5bf117c35e1f967f525edfdf2863df573c59a1b1c1398dd28e` |
| `romantik pa hotellet` | Romantik på hotellet | D | 400×400 | WEBP | `6e4e6bb54fcbc0ff813ece638fa7218df9ead58ff22e5cc37c41868a484a6d81` |
| `saftigt` | Saftigt | D | 400×400 | WEBP | `63c0fb25aad7de79557dd51be02f784948dcb25d7cad44b9d334b88c4a0ba7bf` |
| `single igen sæson 3` | Single igen (sæson 3) | D | 400×400 | WEBP | `97e4a1f63198cbba1848164d84c2fc717ff9747b318a718a0ebdc86097191000` |
| `swipe match date` | Swipe. Match. Date. | D | 400×400 | WEBP | `61e43a855684d62093ed9d9dcf2f5ba7c513c9c8a407c68d77b138b0a848f39c` |
| `transferguru` | Transferguru | D | 400×400 | WEBP | `03fac4e3378149bf53fe656e369dd116f61d2a97b4d7655b16e45d047b0550c0` |
| `uopklaret` | Uopklaret | D | 400×400 | WEBP | `451c789e3521e84a16f4a4cbc760789d82ef8a4778046088d2b7a4630364ae2a` |
| `voxen` | Voxen | D | 400×400 | WEBP | `7c8a789b39188e37c6003677cdd3ee981e300413f08019397082b4019202ccd4` |
| `wichmaskinen` | Wichmaskinen | D | 400×400 | WEBP | `303d4260b2ad3fb9663eaf70cffff88cdc655dd4d419426476a5d583e125e178` |
| `ypg` | YPG | D | 400×400 | WEBP | `b40c40f5f73ece7d413e68d4c1628337b981120c72471dc36b1e7e565d63f71f` |
| `krigen pa isen` | Krigen på isen | D | 800×800 | WEBP | `9563cb370b6cef0f8740e3594c3715afca64775bac98238a1f9db683fcfe1bcb` |
| `mors afskedsbrev` | Mors afskedsbrev | C | 1400×1400 | JPEG | `c36601350bdc81b8b74e147f7254d7c43e06c4f5bd7004be155f43de4e8d72ac` |
| `112 for knuste hjerter` | 112 for knuste hjerter | D | 400×400 | WEBP | `74c759db3e94c20a3db16dcc297984faedcb6fcec983f161a04f6f01ae6e2816` |
| `om søndagen græder vi` | Om Søndagen Græder Vi | D | 400×400 | WEBP | `c82343554297893593bd4fa4ae8f2807c6ac910d8d744018f630acfd68129236` |
| `albert speer hitlers kæledægge undgik galgen` | Albert Speer – Hitlers kæledægge undgik galgen | B | 2000×2000 | JPEG | `fc15942e8a8bf5226b18b051c01f655984666cf93be4b6a88cf35a325ceaab2d` |
| `den store illusion billy mcfarland og fyre festival` | Den store illusion: Billy McFarland og Fyre Festival | B | 2000×2000 | JPEG | `fc15942e8a8bf5226b18b051c01f655984666cf93be4b6a88cf35a325ceaab2d` |
| `den store illusion gregor macgregor` | Den store illusion: Gregor MacGregor | B | 2000×2000 | JPEG | `fc15942e8a8bf5226b18b051c01f655984666cf93be4b6a88cf35a325ceaab2d` |
| `den store illusion jho low` | Den store illusion: Jho Low | B | 2000×2000 | JPEG | `fc15942e8a8bf5226b18b051c01f655984666cf93be4b6a88cf35a325ceaab2d` |
| `efter epstein filerne` | Efter Epstein-filerne | B | 2000×2000 | JPEG | `fc15942e8a8bf5226b18b051c01f655984666cf93be4b6a88cf35a325ceaab2d` |

For Panser og På flugt fra min stalker blev identiske 1200×1200 billeder fra de eksakte Apple Podcasts/Podimo lister brugt. Krigen på isen bruger sit aktuelle Apple Podcasts Billedlink ved 800×800. Mors afskedsbrev bruger samme DR-billedressource i 1400×1400-levering. Fem RADIO IIII/Radio4 entries deler den samme Krimiland-ikonsti, hentet ved 2000×2000 i stedet for 1000×1000. Alle varianter blev visuelt sammenlignet med katalog-/legacybilledet.

Flere Podimo-covers havde signerede billedlinks, som returnerede 404. Deres eksisterende identitetskontrollerede WEBP-originaler blev brugt. Apple-søgeresultater for Wichmaskinen og Uopklaret viste andre motiver og blev afvist; de indgår ikke som kilder. Bedraget, Hvem er Phlake? og Hammer & Brüchmann beholdt deres eksisterende verificerede lokale covers.

Alle kilder køres gennem den checksum-bundne intake til 1400×1400 sRGB PNG, uden beskæring, ny tekst, grafik eller genereret detalje. Kilder i 400–1000 px bliver større filer, men opskalering genskaber ikke tabte detaljer. Katalog-ID, titel, udgiver, Billedlink og legacy identity er kontrolleret eksakt for samtlige tyve.

De eksisterende lokale varianter blev sammenlignet med de valgte kilder ved samme opløsning før erstatning. Alle 20 viste samme artwork (maksimal gennemsnitlig pixelafvigelse 3,1/255 efter skalering); der blev ikke fundet et tidligere brugeropskaleret billede med andet artwork, som skulle bevares.
## Næste 30 laveste coverkvaliteter — 2026-12-02

Efter de tidligere 37 opdateringer blev den aktuelle viste liste afstemt mod covermanifestet. Manuelle overrides, placeholders og eksternt foretrukne kilder blev udeladt. De resterende synlige covers blev sorteret efter den lokale kildes pixelareal og titel; denne batch er 21 covers på 150×150 og de næste 9 på 160×160. Alle eksisterende manuelle overrides blev sorteret fra, så brugeropskalerede covers ikke blev overskrevet.

Der blev hentet 16 eksakte Apple Podcasts cover-originaler på 600×600 og 9 eksakte DR Lyd varianter på 720×720, når artwork matchede det aktuelt viste cover. For fem covers afveg større søgeresultaters artwork/farvedesign, så den eksisterende viste original blev bevaret. Alle kilder blev sammenlignet visuelt; opskalering tilføjer ikke nye detaljer. Intake laver 1400×1400 sRGB PNG uden beskæring, tekst, grafik eller genereret indhold.

| Podcast-ID | Titel | Kildeopløsning | Kilde | Kilde-SHA-256 |
|---|---|---:|---|---|
| `creepcast` | CreepCast | 150×150 | bevaret vist artwork | `a72bddbcd3434feda871b8a25f1517883e2d3ad89cd093e8307e62636b2a9fa6` |
| `directed by` | Directed By | 150×150 | bevaret vist artwork | `c1e18a68c7fd40c462f039421fd8f41ffb3d28ca94ef33383cc8faa71eb9a985` |
| `distractible` | Distractible | 600×600 | Apple Podcasts | `48fcd36f9c55e94c3fd0cefc9ab3edbe7ebc38055fae604b861b17abcebcebd1` |
| `forhjulslir` | Forhjulslir | 150×150 | bevaret vist artwork | `872902a9e2db35697c6677f80b7e2930bcf1384d68141bdd2af53cef5ac47c56` |
| `kill tony` | KILL TONY | 150×150 | bevaret vist artwork | `12dc1d5772dcdb0e11f1d8f504f4ca3d7169486d7bc382352fb4cc48359b12f6` |
| `med dansk tale` | Med dansk tale | 600×600 | Apple Podcasts | `aa27e6f6d83f790beeb807e02abda527008a5d2c8485abfb872113694c6532a2` |
| `modern wisdom` | Modern Wisdom | 600×600 | Apple Podcasts | `8e4af2b51f7dfd5c0221a08d65185d4d79cdb5d1c084b7e3baf81ed2cc5b4183` |
| `moskva kontoret` | Moskva-kontoret | 600×600 | Apple Podcasts | `f086cbf632d9de106722a8f9d022c36e1bcda2cd7337c316dd82c8bdab4243be` |
| `mrballen podcast strange dark og mysterious stories` | MrBallen Podcast: Strange, Dark & Mysterious Stories | 600×600 | Apple Podcasts | `5e18105772dc6460cdc7d4543aeda1e170a5abe05ffe8b33d1e55996d36cd04f` |
| `pardon my take` | Pardon My Take | 600×600 | Apple Podcasts | `b84e06e57131205eec0d81d60238a0b977af436690fac7aa0671f45bae7137e6` |
| `pbd podcast` | PBD Podcast | 600×600 | Apple Podcasts | `66ea90a6d57da775db4075bdaa9c9a296ca5b605414477f3582c12204966549b` |
| `pod save america` | Pod Save America | 600×600 | Apple Podcasts | `2f33fb32de205d0c05c749dcb8f8c0dcc8fcf29fcc6751d53ea1a5242101e045` |
| `smartless` | SmartLess | 600×600 | Apple Podcasts | `8de5ddc41f4a540a60b781b547e918392df5ca0659bc8537654a46ae11a2e972` |
| `smosh reads reddit stories` | Smosh Reads Reddit Stories | 600×600 | Apple Podcasts | `8c6dc8f4df7bf171d0b38c3b178d8a58025f48c75c9c9ce6bca0c00b9833ca52` |
| `the basement yard` | The Basement Yard | 600×600 | Apple Podcasts | `3ca3ffe126f3930657241bd74bc508450d3707832104e80e9112de1b809cb8b7` |
| `the ben shapiro show` | The Ben Shapiro Show | 600×600 | Apple Podcasts | `2514a36b0ce1a903c9fd70d1afc1d234c6c28b0824f7bfe86020b76dd0df8cbf` |
| `the bill simmons podcast` | The Bill Simmons Podcast | 150×150 | bevaret vist artwork | `6a1193b7d38d08fc16b7d09ac4dae56cf1e07b68a83b007966cd3d3023786803` |
| `the ezra klein show` | The Ezra Klein Show | 600×600 | Apple Podcasts | `78f05d7d64abbb5f61430bfb70adb794f4c4846b952e39c162de4df949fc80eb` |
| `the megyn kelly show` | The Megyn Kelly Show | 600×600 | Apple Podcasts | `d065000e778f2aebcd42d52b75024df0d64b34a73ac6cf3aca1af310d9909003` |
| `the tim dillon show` | The Tim Dillon Show | 600×600 | Apple Podcasts | `46bc4fb323e9bdfe3956a8ae2b5e7e86c4ae5e69a103705fedffe3fa858c09ed` |
| `videnskab fra vilde hjerner` | Videnskab fra vilde hjerner | 600×600 | Apple Podcasts | `67ab42462b48f62dbdd4705f1428bd6514998a851d4f3e1fb5615d2509ef2e4c` |
| `barneliget pa fejø` | Barneliget på Fejø | 720×720 | DR Lyd | `3425aa811428b27cc940b26518791f5cbff136b8f4693193ebde8456e91afe28` |
| `de første lovløse` | De første lovløse | 720×720 | DR Lyd | `c48efee70b8c6b000adff6db37c4a183664ce8218786dbd6bf540212c2af582e` |
| `den stjalne dreng` | Den stjålne dreng | 720×720 | DR Lyd | `b65d8ef5869238fd10acc58e971b41eec26deefa2f2ea33acb32f2f2f24ac9aa` |
| `det gode skib` | Det gode skib | 720×720 | DR Lyd | `e1a4d8b5a5c11a0c9c0c9675ed943f2f2dc8824853d4cfe8970b1e3444c525bd` |
| `det ukendte` | Det ukendte | 720×720 | DR Lyd | `513c557eed65f7e827689ea7682e3a9c35510e264692fadf01ea874411b67466` |
| `det vilde vesten` | Det vilde Vesten | 720×720 | DR Lyd | `2e78f314e3fa3786ba20eee1f971a0eae93bf476a3161993f50f06a2366c5661` |
| `gummikongens krig` | Gummikongens krig | 720×720 | DR Lyd | `e8a8fc4eb4d7776a9a5bdeb92a0c916ff08f511e2a60d1fe379a45e7e822cf4d` |
| `hemmeligheder` | Hemmeligheder | 720×720 | DR Lyd | `26bb37a5a9cc80cdcda2500d62c914186175468033f84f70403845ad918f9ea4` |
| `hvem er pil` | Hvem er Pil? | 720×720 | DR Lyd | `29642439d4220c1041796fc7258c8d2912f01c596fa1b998db3627690a082471` |

Alle 30 registreringer blev valideret mod eksakt Podcast-ID, titel, udgiver og eksisterende stable key. Kørsel uden `--apply` verificerede 30 filer og rapporterede 0 uregistrerede inbox-filer. De eksisterende `manualOverride` covers før batchen blev udeladt.


\r\n