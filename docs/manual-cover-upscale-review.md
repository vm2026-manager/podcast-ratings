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

## Næste 100 laveste coveropløsninger — 2026-12-01

Efter seneste publicerede batch blev katalogets ikke-manuelle, ikke-placeholder covers rangeret efter eksisterende manifest-originalens pixelareal; covers der foretrækker et andet aktuelt Billedlink og uafklarede/historiske identiteter blev udeladt. Denne batch omfatter 100 eksakte Podcast-ID'er (160×160: 9, 172×172: 1, 200×200: 1, 224×225: 2, 225×225: 29, 250×250: 11, 336×189: 3, 256×256: 12, 268×268: 1, 300×300: 31). Kilderne blev kopieret byte-identisk fra de eksisterende manifest-originaler; intake lavede 1400×1400 sRGB PNG med LANCZOS, uden beskæring, tekst, grafik eller genereret detalje. en generel opskaleringskommando findes ikke i projektet; projektets almindelige cover-intake er den anvendte opskaleringsmetode.

En 172×172 Migræne-original blev fravalgt, fordi filens hash ikke matchede manifestet; den næste verificerede post blev taget i stedet. Den 150×150 All-In-post blev ikke migreret, fordi dens gamle manifesttitel ikke matcher den aktuelle katalogtitel; den eksisterende coveridentitet blev ikke ændret. Andre historiske/ambigue aliaser blev også udeladt af eksakt-ID-reglen.

Manuelt tilfældigt stikprøvetjek efter opskalering: **Drengen på knallerten** (300×300 til 1400×1400) — titel, billedmotiv og komposition er bevaret; billedet ser stadig begrænset ud af den oprindelige kildes opløsning. Ingen beskæring eller nye detaljer blev tilføjet.

| Podcast-ID | Titel | Kildeopløsning | Kilde-SHA-256 |
|---|---|---:|---|
| `la mif` | LA MIF | 160×160 | `ea70f53e8c3f056ba0c7a7cfc3ed0a574798337e3aa8d5d94f18d37c7d3299a6` |
| `lsd kælderen` | LSD-kælderen | 160×160 | `ba486364ad17e1f20171394914381cc983191b35032d1f3df4f2e327d5bad5d8` |
| `man stoler vel pa præsten` | Man stoler vel på præsten | 160×160 | `663e99d91e610b77f28430b417ec269262de8be0936ee74d9d85277e71def6db` |
| `marcela 1989` | Marcela 1989 | 160×160 | `1d164bbb538cd5b85fca7b1fa4ce35cd664156918f508b452dfd674c0af5f66f` |
| `mens vi husker det` | Mens vi husker det | 160×160 | `d0ca2e24417b8f232a8b7f59738ce909a95d8f82cbed9906aefafd37c5424c0d` |
| `narkohunden tjalfe og pushere pa snapchat` | Narkohunden Tjalfe og pushere på Snapchat | 160×160 | `08b88c57ece3f440e9aee394d06644037f34731ae446981ad31c1b9ce3f3cc34` |
| `rolf er rørt` | Rolf er rørt | 160×160 | `f8308afa628d74727a586ebffdc968289deaf732c8a23b1bc41dd4736bfaa249` |
| `skriget fra asylet` | Skriget fra asylet | 160×160 | `e9b026c39c2d2c4899abd5d1a7da042d979c0d461618e9f8a964d2a08fa6b2ea` |
| `weekend med k` | Weekend med K | 160×160 | `95a40a5ce224f625e99c95a57b248d1cad894f68b3782584a758658b6dd9d43c` |
| `at vente pa sin mors død med christina brunken` | At vente på sin mors død med Christina Brunken | 172×172 | `79610de93b75d418bdfe97a68c72131550c72310a285666edcf80cc9bef84c24` |
| `fangeflugten fra vridsløselille` | Fangeflugten fra Vridsløselille | 200×200 | `af2bfaee8a3028e5cdaa4a26f208e8297c7e9861a6da6c47f9c2b0cc20d46d68` |
| `morgenoverblikket` | Morgenoverblikket | 224×225 | `23f43827b0fdd188362539d3629ef61e5bd99531b6b04785daaf7837b868fd0c` |
| `snyd og bedrag` | Snyd & Bedrag | 224×225 | `31dbf0b7ce2b3bfbb5d24bc891f204f42338f2e6f03a9d668b56acdb74692779` |
| `anders fogh` | Anders Fogh | 225×225 | `a8d1eb551b0efecd9fc263379dc53e01ec1b3462cbdb72cfb288875914be1e4d` |
| `bag om bachelorette sæson 1` | Bag om bachelorette (sæson 1) | 225×225 | `688208d92ac6005a1ef226a77d2d03ebe035391c1b17e4a05c874cdd6b88bc5f` |
| `bag om bachelorette sæson 2` | Bag om Bachelorette (sæson 2) | 225×225 | `57b7ed0ef02425e62190013aee65c313f309c6501f091dc43edc2f0931af1c69` |
| `casper ringer til frank` | Casper ringer til Frank | 225×225 | `3553c8934193de88b1d707582095cb8e1417fbf5627e98947dc2ca38fe1bea2f` |
| `cyberslaverne` | Cyberslaverne | 225×225 | `6988697782f6bf45fcbc165da8dff80a0c5ff1e39194ee4a1f57c0e38202c61c` |
| `den lyse side` | Den lyse side | 225×225 | `48017991327dfe61ecb4399f636899d0af6600c3e608a59d07cbc7a084ac747d` |
| `der brev` | Der' brev! | 225×225 | `ed15767e0cde34a0eec14ea76d10e944deb0f537c7216ef4cb66c0fb7d6dabd4` |
| `eksorcismen pa ærø` | Eksorcismen på Ærø | 225×225 | `da7162df2b1efc41be19df2f45bd585e73fc711267f7f619fc504c8ed11b39e4` |
| `ekstra tour tour de france 2023` | Ekstra Tour (Tour de France 2023) | 225×225 | `1d6d3fea023ce8b78c8e18ae77a28a8ff5cccf19591a10f434e5ac9fe15dfe4f` |
| `i de forkerte hænder` | I de forkerte hænder | 225×225 | `18ccfc75a5ce514a85c83bf7d5aafc83fa879790eff3d877f141ce8b4488dd11` |
| `i don domingos fodspor` | I Don Domingos Fodspor | 225×225 | `5d208ed6e95d7c412b52df4fa33500b17f0825304d9d174f2dfef9e7a9e38c81` |
| `if books could kill` | If Books Could Kill | 225×225 | `e51e752f8569033dc35b98c02f6dd892337b49eb5b9c8f279d2824fec9dcff48` |
| `kampen om historien` | Kampen om historien | 225×225 | `33905010f3e13388ee785c07df806d7bfc2abf458d62a4b7927ea13d1554f90c` |
| `kvindetribunalet` | Kvindetribunalet | 225×225 | `06093a1aaefeb65c0902bc3b36ea8d23ca3d13e73ae07c637a2e9c870780dfb5` |
| `lasses brevkasse` | Lasses Brevkasse | 225×225 | `788565243954b407cd578f8eaa59d888605543e1f108e10dfeb68ad848c99e17` |
| `ludomania` | Ludomania | 225×225 | `194933ed1c6b729fa10e26b6f2a1141f238e11a273f940fe61d8747d2d7fe2ed` |
| `løgn og morfin` | Løgn og morfin | 225×225 | `36024bc994e2f9f1b400dae42e8bbd704f943db609d230f3ec38d6c0eef161d7` |
| `meldgaard hardtalk` | Meldgaard Hardtalk | 225×225 | `9f3c8262c74606f666c0f613975d5794e6dabe9f96bfdca7045d054e19ec935e` |
| `muammar gaddafi` | Muammar Gaddafi | 225×225 | `97afc3d887aa8400441206fceb5cce1165193f5163b99a9e6f7cb5842115a1d7` |
| `mythos` | Mythos | 225×225 | `a1f9f687edb051e91aca3692aceedd6985bd5dfa1330c0e773844b476b6c0a02` |
| `noter fra bruxelles` | Noter fra Bruxelles | 225×225 | `01e6cc213547e8f6d09ff0b0acb8112704874ee320eadfab07db9fe6f53f61c4` |
| `politiske dynastier` | Politiske dynastier | 225×225 | `fdb833bce0a1809596ece35456f0d9a73dda9f3ea825a377b63cf83066455e10` |
| `ren bold` | Ren bold | 225×225 | `10df47ea56eb3ddb2d0180513f6d1c83b37299310cc4a997d1b45abd852d7c28` |
| `rockerne` | Rockerne | 225×225 | `a0a6d795dd2fbc6e5489591f52a8febafc3184112ce24cace8d854ad65d130e4` |
| `stram diskurs ll` | Stram Diskurs ll | 225×225 | `0e994f3afb72939c0f364dec801bb774892278bf54f79d380a2be2f628f25369` |
| `søster elsker elsker ikke` | Søster - elsker, elsker ikke | 225×225 | `28d88c24551dc39181cf518ac80e672de65bf31a2266747490c8650099095f1b` |
| `sa længe du lever` | Så længe du lever | 225×225 | `7169089ed6710275573832085e84a4a863a5cce650fada1f91fe1bc281f178e4` |
| `tiktok manden` | TikTok-Manden | 225×225 | `c3217f8e11c658fe9f7e7283b5d4e27dfc5321018bcb93be496098b2b33b6103` |
| `voksne mennesker` | Voksne mennesker | 225×225 | `0f58c0966993ee272972c60fd689fdcf43bb9e32865501d668789763900875c2` |
| `alliancen` | Alliancen | 250×250 | `29af9891f8ae5caabac5962506893750c47e5c7a422a092d2a959c68abab2f92` |
| `bagstiv sidste censurfri zone` | Bagstiv - Sidste censurfri zone | 250×250 | `32c3ebb19752374eb30015a852068fc9a65f4cf980437b594303b07274283bb0` |
| `danske hjerter` | Danske Hjerter | 250×250 | `00eaef7dc275a71c0ff9fcb200facf6f558855ba6c65f24b21a2518bebc22cd6` |
| `detektor` | Detektor | 250×250 | `b8488fb28e87d44e115c53ceee7e9b569d3488c5f3d444f13ddf4a7280eb4efe` |
| `en jihadist bliver til` | En jihadist bliver til | 250×250 | `520d9e39b42af67096a95fb1109666d965cb98bce18dbbcac78989721eb8be28` |
| `f c københavn` | F.C København | 250×250 | `c1e2545c82cb78f67834896778c196e86613ca1678a35677aaf9d9188a09af0f` |
| `fodbold em` | Fodbold EM | 250×250 | `070b587d8eae1a604a9d931b431c4a1193d42f8663082ef9dffd11a887a17f7c` |
| `fodboldlisten` | Fodboldlisten | 250×250 | `51056df64b3a03ca341edc6ddc63b4b0da97ed284e839fdf211df40a224a3f38` |
| `ministertid` | Ministertid | 250×250 | `a3b339031cfcc6dc3e2210bc78ab60aa78fa7732bfcf63b1a79a7ca7f6a90cfd` |
| `spiller til spiller` | Spiller til Spiller | 250×250 | `f533fde7fb761714aec6073878037601a5efd5832965ed0c56f18f3de6447c76` |
| `ugens transfer suppe` | Ugens transfer suppe | 250×250 | `e37d99b63c2b86202e3636a6739346fec1194352ce8ddd4d789515b8d19767f7` |
| `hvem er infernal` | Hvem er Infernal? | 336×189 | `1bfc47620b577e3a5597765e545c926a8ec92c14cf266baed1e7e8fb6066ab97` |
| `hvem er scarlet pleasure` | Hvem er Scarlet Pleasure? | 336×189 | `94d954cdd83ee23441577c926ce394e04ccb0827387893b5ec4639da5a9076ef` |
| `hvem er the minds of 99 ii` | Hvem er The Minds of 99? II | 336×189 | `56856d9882abc5b0b01ac24bf23905ecceca3eedacf550ac92257fa41613e9c5` |
| `69 eren` | 69’eren | 256×256 | `c534f40fbb4270f6067ea71eb9dff9cf36d5b1bbcb8931112c2e014a3b4b9d5e` |
| `deutschstunde` | Deutschstunde | 256×256 | `04ba90944ed4bd97fd03a410ee184cad74901e9b799237abc39af315f41f64c4` |
| `grønlandske tilstande` | Grønlandske tilstande | 256×256 | `aafe45991e16caa1f7505d80d96decfb71f3a80ade2446dadbb44465a49de5b3` |
| `hagekors over danmark` | Hagekors over Danmark | 256×256 | `d02ae11716ff7dc69b173a129078394e44034ca986b243bcf121d09258d5bffa` |
| `information gar til valg` | Information går til valg | 256×256 | `091af810490b10984e84f11aa056684fcede9cd8975f52df7ab93464d547714c` |
| `informations befrielses lydfortællinger fra arkivet` | Informations befrielses lydfortællinger fra arkivet | 256×256 | `67fda9574d65089392e55e125413aff3527c32ddd7d4aef859c8514e72f4614b` |
| `livets vand` | Livets vand | 256×256 | `f970d95e7982c30a16acdbb8b2bc1e5626be8e17d41c25a9bc48a3b187b2a9fd` |
| `lunde og linding` | Lunde & Linding | 256×256 | `c0d03372d84b01ccf04b47afc09bcd4bcd7ff49855b422a7bd329bd1a1ffd418` |
| `millionærklubben` | Millionærklubben | 256×256 | `1f37db6a618d05a18a16bd5e42fb0989c585a389a791b2217452288214fd79c2` |
| `mysteriet om pia` | Mysteriet om Pia | 256×256 | `41e590aa4e053eef9db412f2f5e16765676be9cb8a5aeb9f4624fcba981517ad` |
| `the shawn ryan show` | The Shawn Ryan Show | 256×256 | `f3d6a4249f4d04ad88fecd579b2a7a4ce0c31a9cdf8a65309d8a33828005f560` |
| `trumpistisk bogklub` | Trumpistisk Bogklub | 256×256 | `963607339c26db2727f41cb450ab321b040c62d65f1d40cf07371bc8ed348f6b` |
| `første række` | Første række | 268×268 | `7636702c88e4a209eef3922ec151df436c113a81dd22771cc904a13d53b79ae3` |
| `arnesen og lerby` | Arnesen & Lerby | 300×300 | `c888eae0b90d5826240497219201239e0e67ddb2f2e9ba62aaf40ad101902ad3` |
| `babylon` | Babylon | 300×300 | `2c751c8317ac7cc4c132d4b5aaefb9cdb6f5e04cf6181b462999c196b1bdc482` |
| `bernstein cigaretetui` | Bernstein cigaretetui | 300×300 | `70a860357e791f6c36880ac338307ff83ac316e73e7214950922c2a440ca9a5d` |
| `breaking news from pod save america` | Breaking News from Pod Save America | 300×300 | `2a51027d382a598190de7bf3ac204c535dc17f3da3bc59bd80b2e949b42f3b50` |
| `børn under himlen` | Børn under himlen | 300×300 | `82c2be857b130596d03f17fae39c113b84867431cdb427cc2c063c1403022bbd` |
| `danmarks titanic` | Danmarks Titanic | 300×300 | `27318f1a45c79e541bfaf8ea627b0c9365bf5bebf7d97a848b4d64cea050c1df` |
| `danskertjek` | Danskertjek | 300×300 | `275325d058558a3b690b2db24d7250a925e7b283e1f6d534165dbe5718fdac89` |
| `den danske seriemorder` | Den danske seriemorder | 300×300 | `478a80f1a8aafe156051246fc9ee688d73ba67602a8b7d975b0619d886551a3a` |
| `den man tugter` | Den man tugter | 300×300 | `da112d4ed36e01734115ab11231b0ba0d1e4bc1fe5efed73cf5775e99a5463cd` |
| `den sorte liste` | Den Sorte Liste | 300×300 | `8ab26e27117cce4e4868a173eac2b8186790fd3e9af3328ee4ac5f5f65857568` |
| `den uafhængige` | Den Uafhængige | 300×300 | `8800c8fa078df647516661275c802ded4031517f3c8ecd528f3145b563e2c158` |
| `devil in the desert` | Devil in the Desert | 300×300 | `85679ba7292dd597bacc8040c22c42dca4547ee3b73cd99480903da2bc718b48` |
| `drengen pa knallerten` | Drengen på knallerten | 300×300 | `b641cf9f0dd1faf694bd6319945f04c16ca6c5e86cfe503a095d2cd76c29c2d2` |
| `famøse fangeflugter flugten fra alcatraz` | Famøse fangeflugter: flugten fra alcatraz | 300×300 | `68b784c8aa60bea2a5dd985487c13c7a84527c0568bad4bd03271ebf4b075b90` |
| `fodbold var værre i 70 erne` | Fodbold var værre i 70'erne | 300×300 | `275325d058558a3b690b2db24d7250a925e7b283e1f6d534165dbe5718fdac89` |
| `fodboldministeriet` | Fodboldministeriet | 300×300 | `ae71d993128649bc78617d9be7532bba3c3e3e7bec0dfbcd9a276545b5dbc92c` |
| `fa mere eventyr ind i hverdagen` | Få mere eventyr ind i hverdagen | 300×300 | `f3df78ece5254f9acbf585a25e7040e78ac91e2a5b9b7d7258ac35d02e81f6f6` |
| `gianni infantino` | Gianni Infantino | 300×300 | `d0ada410e3da1842c81053df9d4bd685fd58847daaa59a71f6c3264045c93fe5` |
| `guldnalen` | Guldnålen | 300×300 | `a2c09ed12a5317303d3b541b33494f1be18a1462e3a9838f3bc45d57648c8b9f` |
| `hindenburgluftkatastrofen` | Hindenburgluftkatastrofen | 300×300 | `27318f1a45c79e541bfaf8ea627b0c9365bf5bebf7d97a848b4d64cea050c1df` |
| `hjemvendt` | Hjemvendt | 300×300 | `d98c16d0bf271cb38cf38f3d5120c455be1987f3b9323c8e90221e0bd52bbe15` |
| `jeff bezos` | Jeff Bezos | 300×300 | `eff26aefc355a1c5ca02487437abffc338755626b74b8b0b0b8c4a0859d8488c` |
| `jeffrey epstein` | Jeffrey Epstein | 300×300 | `f028c71ecab42cc85d08d44c4c55f535c01b01ebca4e97c2355929d420747a28` |
| `jubilee` | Jubilee | 300×300 | `a532504ec5d627d642edde09bc9dc41f8d208846f2085fa14a1b8ae605195721` |
| `kongerækken` | Kongerækken | 300×300 | `43411291299a5bc8289c032180d9cc6c419b1754555f39740a31224c4938223c` |
| `kummefryseren` | Kummefryseren | 300×300 | `79a6a389ed563340511dda85fc6f041c80f549aba603a465eb47c8e3f060d2ec` |
| `langsomme samtaler` | Langsomme samtaler | 300×300 | `25f3fc0c2494af15ddd3fffe3da01e3eae4ef247622d30fb7f6181c593133a25` |
| `mediano 1 division` | Mediano 1. division | 300×300 | `275325d058558a3b690b2db24d7250a925e7b283e1f6d534165dbe5718fdac89` |
| `mediano bossword` | Mediano Bossword | 300×300 | `275325d058558a3b690b2db24d7250a925e7b283e1f6d534165dbe5718fdac89` |
| `mette frederiksen anne pilegaard` | Mette Frederiksen | 300×300 | `7d5635fb28d921cfddd43589f3a2fa1b8f97900d584a2bae9691ee9a00ac9ea3` |
| `modi` | Modi | 300×300 | `eb0b15dc7879236a6a1f9715f62a3932c894329c14a86139133e3b87186bda96` |


## Bitcoin-bedraget owner-supplied cover replacement — 2026-12-02

The owner supplied Bitcoin presset mod ryggen.png for the exact canonical Podcast-ID bitcoin bedraget (title Bitcoin-bedraget, publisher DR, catalogue ID catalogue-v1-5276537b). Source asset assets/podcast-covers/manual-inbox/bitcoin_bedraget_owner.png is a 1254×1254 RGB PNG; SHA-256 d37c7c97c11462597f956cb0f461439846601c2441a326ffaab5b5d3a20c0e52. This is owner-approved editorial artwork, not a claim that the image was supplied by DR.

The previous manifest cover hashes were verified against all five referenced files before replacement. The historical stable key bitcoin-bedraget-9b99520baf and its title/publisher identity are preserved with an exact legacyReview; the updated entry now also carries the canonical Podcast-ID. The normal manual-cover intake embeds sRGB and creates a full-image 1400×1400 PNG without cropping or adding detail. Generated output SHA-256: 9197378c4b208cca6c3deaea31c9c41f668c4ed45a3a957a8f883d12a105091a. The app resolves this entry by canonical Podcast-ID before its legacy-key fallback, so the shared manifest source updates the podcast cover across site views. No catalogue row, rating, episode or source URL was changed.

The previous hyphen-named master, original and 480/800/1400 variants remain on disk but are no longer referenced by this manifest entry; they were retained without deletion. The live catalogue now resolves the shared cover by the exact canonical Podcast-ID to the new 1400 PNG.

## Dødsdømt (2026-12-15)

The owner approved a square AI adaptation of the supplied widescreen artwork for all five DR entries in Dødsdømt. The editorial PNG (SHA-256 e3fc7bd5ba4d54f34f3501d760fac47e919ff0ec24c6c50e3a7c45f580da32c5) is registered separately for each exact catalogue ID to retain independent identity checks. The intake preserves the stable keys and emits 1400 × 1400 sRGB covers.

- `gestapos danske mand`
- `danmarks største fangeoprør`
- `den unge falskmønter`
- `giftmorderen fra sønder økse`
- `kvinden bag et mordkomplot`
