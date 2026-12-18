# Eltérések a „Táblázatok” tervlap és a játék között (2026-12-18)

## Tulajdonságok
- A hat érték és a bónusztáblák átvéve (`src/game/attributes.ts`), a karakterlapon látszanak.
- **Még semmilyen szabály nem használja a bónuszokat** (támadás, sebzés, ár, mentődobás stb.). A D20-as képességpróba sincs meg.
- A két karakter alapértékeit mi választottuk (a lap szerint lehet adott vagy véletlen).
- A tárgyak minimum Erő/Ügyesség követelménye nem érvényesül.

## Varázslatok
| Varázslat | Lap | Játék |
|---|---|---|
| Mágikus lövedék | 1-4, +1/szint | 5-9 (nem változott) |
| Mana költségek | üres | Páncélvarázs 8, Tüzes érintés 9, Félelem 12 (saját) |
| Páncélvarázs | 1. szintű komponens + 1 arany, 5 kör, 1 szövetséges | komponens kell, arany nem (nincs pénz a játékban); 30 mp; automatikusan a legsérültebb társ |
| Tüzes érintés | 2-8, felező mentődobás, 80% égés, szén | 2-8 találati eséllyel (nincs mentődobás), 80% égés = 3×1 sebzés; 1 komponens + 1 szén |
| Félelem | 3 kör, mentődobás | 18 mp, az ellenfél 40%-ban ellenáll; 3 cella hatótáv; sarokba szorítva harcol |

A „kör” itt 6 másodperc.

## Hozzávalók
- A 24 hiányzó bekerült; a Rozsdás taplógomba sima (ehető) tárgy, nem komponens-alapanyag, és még nem ehető meg.
- Ahol a lap nem ad számot: 3 darab egy adag, 20 fér el; ahol 0-t ad (Sírföld, Holtak csontjai): 1.
- Az árakat mi adtuk.
- A korábban átvett 5 hozzávaló adagolása eltér a laptól (nem módosítottuk). Goblin fül: lap 6/12, játék 1/10; Ark gyümölcs: lap 3/12, játék 2/20.
- **Nincs meg:** lelőhely szerinti előfordulás, gyűjtőeszköz, gyűjtéskori hatás (Álomszirom altat, Sárkánytövis sebez), ellenfelekből hullás. A pályákra a szerkesztővel kell lerakni.
- A növények begyűjtve eltűnnek; nincs „leszedett” állapot.

## Tárgyképek
- A beépített tárgyaknál a hátizsák-ikon (`public/fantasy-ui/item-*.webp`) és a pályán látható kép (`public/textures/item_*`) külön fájl, tehát eltérhet.
- Az Eszközkezelőben a felvehető tárgynak külön hátizsák-kép adható (96 px, a tárgy adatai között tárolva); e nélkül a pályán használt kép látszik.

## Fegyverek, páncélok
- A módosítók (vérzés, bénítás, kritikus csökkentés, hidegellenállás, élőholt elleni bónusz) csak adatként vannak meg.
- A páncélárakat mi adtuk.

## „A játék történetének gerince” és a játék
| A doksi | A játék |
|---|---|
| Balzaali egyetlen varázslattal kezd (Mágikus lövedék) | 5 varázslatot ismer (Varázsfény + a három új, átmenetileg, kipróbáláshoz) |
| Kezdőfelszerelés: 1 gyógyital, 2 mana ital, 13 arany, üres pergamen, ásó, ezüst homlokpánt, sárgaköves védelmi gyűrű (+1 VÉ, +1 MVÉ) | Megvan, plusz a grimoár; a homlokpánt a meglévő fém homlokpánt, a gyűrű a pecsétgyűrű (+1 védelem, mágikus védelem nincs); az Ark adagok kikerültek |
| Kezdéskor 2 fő (Balzaali és a csontváz) | Egyedül kezd, a csontváz a sztoriban csatlakozik (ez egyezik a nyitójelenettel) |
| Az italok Balzaalira nem hatnak (élőholt) | Hatnak |
| Foltosodó arckép fejezetenként | Nincs |
| 9 fejezet, fejezetzáró videó | A sztorimotor tud fejezeteket; videó nincs |
| Helyszínek: falu, boltos, Durnich-i láp (Syriad), Titkos Rend, Voldarion | Temető, kripta és erdő van; falu, láp, Rend még nincs |

A nyitómonológ vázlata (concept/nyito-j1.twee) a doksi szövegét követi.
