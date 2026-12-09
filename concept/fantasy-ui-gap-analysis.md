# Fantasy UI – eltéréslista (koncepció vs. játék), 2026-12-09

Alap: a `fantasy-ui` ág csúcsa (`46bb951`). **Figyelem:** a munkakönyvtárban most interaktív rebase fut
(`0d96b241`-nél áll, 16 lépés hátra), a `src/releaseNotes.ts`-ben feloldatlan ütközésjelek vannak (21–26. sor),
ezért a kódot a `46bb951`-ből olvastam. Jelölés: **kész / részben / hiányzik**.
Forrásrövidítések: P = `fantasy-ui-plan.md`, IP = `fantasy-ui-implementation-plan.md`,
V = `visszajelzesek-2026-12-06.md`, M = `mockup/mockup.js`, PL = `mockup/play.js`.

## A felhasználó kérdései

| # | Funkció | Hol van a koncepcióban | Állapot | Megjegyzés |
|---|---|---|---|---|
| 1 | Kétkezes fegyver egy nagy, összevont kézslotban | M `cards()` 443–444 (`wide`: egy 210 px slot); PL `accepts/move` | hiányzik (kirajzolás) | A logika kész (`inventory.ts` twoHanded, a bal kéz halványan mutatja). A `HandBoxes` mindig két dobozt rajzol, összevonás nincs. Beállításként a koncepció nem említi. |
| 2 | Gyorsslotok (quickslot) | P §1 (0–2 quickslot), §3; M `cards()` 445, karakterlap 464; PL `quick:` utak | hiányzik | Nincs `quick` hely az `Inventory`-ban, a kártyán és a karakterlapon sincs. IP §5 kifejezetten „quickslot rejtve”. |
| 3 | Étel/ital portréra húzva elfogy | PL `drop()` 403–406: portréra húzva a tárgy szabad quick/kéz slotba kerül (felszerelés, nem fogyasztás); `worldDrop.ts`: földről a portréra = fogyasztás | részben | Csak a **3D nézetből** húzott tárgy fogy el portréra (kártya és kis portré). Hátizsákból/kézből húzva a `beginDrag` csak `data-slot`-ot néz, a portré nem célpont. A karakterlap nagy portréján nincs `data-drop-crew`. |
| 4 | Tárgy a 3D nézetből: húzás közben nyíljon meg a hátizsák, oda ejthető | PL 377–382 (földről húzáskor mindkét panel nyitva, `mode="bag"`, utána visszaáll) | hiányzik | A hátizsákba ejtés csak akkor megy, ha a zsák már nyitva van (`data-drop-pack` a Bag panelen). A zsák menügombja sem célpont (a régi `MoveControls`-é igen). |
| 5 | Tárgy-/varázslatinfó pergamen tooltipként, gombok nélkül, kattintásra vagy elmozdulásra eltűnik | P §4c: rövid tooltip (300 ms) + részletes pergamenlap 420×640 **gombokkal**, Esc/támadás/sérülés zárja, rögzíthető, összevethető; M `sheet()` „Bezár” gomb | részben, a kérés eltér a koncepciótól | Rövid tooltip: natív `title` szöveg (nem pergamen, nincs késleltetés). Részletes lap: 560×330 panel a nézet alján, Eldob + Bezár gomb (`FantasyItemSheet.tsx`), nem zár kattintásra máshol, nincs összevetés a kézben lévővel. A „gombok nélkül” kérés új döntés, a tervbe be kell írni. |
| 6 | „Hány darab” ablak apró, a UI alján jelenik meg | IP §1.2: a `QtyPopover` a skálázatlan `FantasyOverlayLayer`-be (portál) kerüljön | hiba / hiányzik | A `QtyPopover` a zoomolt `.fui` belsejében van (`FantasyBook.tsx` 100. sor): a 11 px-es Tailwind doboz a `zoom: s`-sel tovább kicsinyül, a `fixed` koordináta (clientX/Y) is zoomolódik, ezért eltolva, lent jelenik meg. `FantasyOverlayLayer` nincs. |
| 7 | Támadáseffekt: fényvillanás csak varázslatnál | V §1: „kellenek a harci effektek (varázslat, suhintás, nyílvessző)”; PL `SPELL_FX` színes lövedék+robbanás, fegyvernél `style` (vágás/szúrás) | hiba / hiányzik | `combatAiming.ts` `drawStrikes`: közelharcnál `addFlash` (fény), íjnál/lövedéknél nyomvonal + torkolattűz-fény. A varázslat (`castSpell` → `strikeFront`) ugyanezt kapja, saját színe és effektje nincs. Vagyis pont fordítva van, mint kellene. |

## Képernyők és interakciók

| Funkció | Hol | Állapot | Megjegyzés |
|---|---|---|---|
| Keretes 3 oszlopos elrendezés, skálázás, valódi px nézet | P §1–2, IP §1.2 | kész | `fantasyLayout.ts` + teszt |
| Becsukható panelek (dock / compact), kameraeltolás | P §11, IP F7 | kész | `fantasyPanels.ts`, `viewShift` |
| Lebegő UI mód + „UI elrejtése”, harcban visszatűnő kártyák | P §2b, §7 | hiányzik | IP §5 halasztotta |
| Mobil GUI, 48 px, „fordítsd el” | P §7, IP F8 | kész | `resolveMobileGui`, `.fui-rotate` |
| Díszek (sárkányok) széles képernyőn | P §11 | hiányzik | IP: „díszek nélkül” – szándékos |
| Csapatkártya: portré, név, sor, HP/MANA, két kéz, cooldown | P §1, M `cards()` | kész | |
| Osztályikon a kártyán | M `cards()` 437 (`c.icon`) | hiányzik | |
| Állapothatás-ikonok a portrékon (kártya, kis portré, karakterlap) | P §11, M `statusIcons` | hiányzik | a karakterlapon fix „Nincs aktív hatás” |
| Portré-hover rövid adatlap | P §11, M `shortSheet` | részben | csak natív `title` |
| Csapatsorrend húzással, üres hely | P §4f | kész | `partySlots` |
| Felvesz (jelölt felvétele) gomb | P §4f, M `contextBar` | hiányzik (UI) | IP §8b: a meglévő felvételt „be kell kötni”; most csak a történet vesz fel |
| Kirúgás kétlépéses | P §4f | kész | |
| Karakterlap: felszerelés-helyek (Fej, Nyak, Test, Öv, Gyűrű, Láb) | P §11, M `characterSheet` | hiányzik | helykitöltő, „még nincs” |
| Karakterlap: statok (Erő, Ügyesség, Értelem, Védelem), leírás | M `characterSheet` | hiányzik | helyette harci sorok |
| Karakterlap „Hátizsák” gomb | P §11 | kész | |
| Varázskönyv I–VI, ikonrács, könyvjelzők, oldalalji komponensszám | P §4 | kész | |
| Varázslás a könyvből, de csak **kézben tartott könyvvel** | V §1 (D) | hiányzik | `castProblem` nem nézi a kezet |
| Célpontot kérő varázslat („Válassz célpontot”, portréra kattintás) | P §11, PL `aim` | hiányzik | |
| Komponens-badge a varázslat ikonján | P §11 | részben | csak a mana látszik |
| Varázslat-adatlap jobb klikk / hosszú nyomás | P §11 | kész | `usePressInfo` |
| Napló kategóriák (Tudás, Küldetés, Lények, Helyek) | P §11 | részben | Küldetések / Lezárt / Emlékezet |
| Nagy napló a nézet fölött | P §11 | kész | ▴ gomb |
| Hátizsák 24 hely, „16 / 24”, szűrő-könyvjelzők halványítással, Rendez | P §4b, §4g | kész | |
| Külön küldetéstárgy-, élelem-tár | P §4b, V §3 | hiányzik | V: még nyitott |
| Tárgykeret típus szerint (szín) | P §4d-2 | kész | `itemFrameKind.ts`; sarokdísz nincs (döntés: szín) |
| Ritkasági csíkok (1–3) a sloton | P §4, §4d-2 | hiányzik | |
| Tarisznya 24 hely, Rendez 3 módban | P §4d | kész | |
| Műhely A (három mozsár, Készít, Mindent) | P §4d, IP F10 | kész | B változat szándékosan elmaradt |
| Elad/Vesz ±5 a műhelyben, kínálat | P §4d 6–7 | részben | a boltablakon át (`ShopPanel` alkimista mozsarakkal) |
| Főzés lap, gyűjtőrács | P §4 | hiányzik | halasztva |
| Bolt a hátizsák mellett a játéktéren | IP §8b | kész | `fui-shophost` |
| Kontextusgombok: Használ, Pihenés, Leugrik | IP §8b | kész | Összeszed-mindet nincs |
| Iránygombok opcionálisak, alapból ki | P §4e, IP §3 | kész | a „lebegő iránygombok” kapcsoló nincs a Beállításokban |
| Automap (felfedezett cellák, félig látott határ) | P §2c, IP F6 | kész | `automap.ts`, `useAutomap` |
| Nagy térkép teljes képernyőn (pergamen, jelkulcs) | P §11, M `bigMap` | hiányzik | |
| Töltőképernyő: pergamen 9-slice + festmény + tipp | P §5, PL `curtain("loading")` | hiányzik | a régi zöld sci-fi `LoadingScreen` fut |
| „MEGHALTÁL” képernyő | PL `curtain("death")` | hiányzik (fantasy stílusban) | |
| Beállítások: Grafika / Hang / Játékmenet, Haladó, Alapértékek, Esc, szünet | IP §4 | kész | |
| Beállítások: nyelv (HU/EN) | P §6, IP §4 | kész | |
| Beállítások: FPS-számláló ki/be | IP §4 („új jelölt”) | hiányzik | |
| Beállítások: UI méret csúszka | P §2, §2b | hiányzik | |
| Stáblista fül; mentés/betöltés/kilépés | P §6 | hiányzik | IP-ből kimaradt |
| Debug a Beállításokból, szerkesztő sarka | IP §3, F1 | kész | |
| Lebegő harci számok (−12 HP, MISS, STUNNED) | PL `float` | hiányzik | |
| Release note | memória-szabály | részben | egy bejegyzés, de a munkafában ütközés van |

## A 10 legértékesebb hiányzó dolog (javasolt sorrend)

1. **Mennyiségválasztó javítása** – `QtyPopover` portálba a zoomon kívül, fantasy-stílusban, nagyobb gombokkal. (S)
2. **Támadáseffektek** – a közelharc és az íj ne villanjon fénnyel; a varázslat kapjon színes lövedéket/robbanást (`SPELL_FX`), a fegyverek suhintás/nyíl effektet. (M)
3. **Tárgy a 3D nézetből** – húzás közben nyíljon a hátizsák (és a csapat), engedés után álljon vissza; a zsák menügombja is legyen célpont. (S)
4. **Fogyasztás portréra húzva hátizsákból/kézből** – `beginDrag` ismerje a `data-drop-crew`-t, a `worldDrop` „use” ágát használva; a karakterlap portréja is célpont. (S)
5. **Gyorsslotok** – `Inventory` bővítés (mentés verziózva), 2 slot a kártyán és a lapon, kattintásra használat. (M)
6. **Pergamen tooltip/adatlap** – rövid pergamen-tooltip késleltetéssel; részletes lap gombok nélkül, kattintás bárhol / elmozdulás zárja, eldobás húzással; a tervben rögzíteni. (M)
7. **Kétkezes fegyver egy összevont kézslotban** – `HandBoxes` „wide” mód a fantasy kártyán (esetleg beállítás). (S)
8. **Állapothatások** – a csapattagok hatásai (méreg, kábulat, pajzs) modellben, ikonként a portrékon, szövegként a lapon. (M–L)
9. **Nagy térkép + fantasy töltőképernyő** – a minimap automap adatából teljes képernyős pergamen térkép; a töltőképernyő pergamen + festmény. (M)
10. **Felszerelés-helyek és osztályikon** – Fej/Nyak/Test/Öv/Gyűrű/Láb valódi helyekként (védelem), osztályikon a kártyán; utána a „könyv a kézben” varázslási szabály. (L)

Kisebbek, ha marad idő: FPS és lebegő iránygomb kapcsoló a Beállításokban (S), ritkasági csíkok (S),
Felvesz gomb (S), napló kategóriák a terv szerint (S), lebegő UI mód (L).
