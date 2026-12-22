# VoidCrew teljesítmény-alapmérés

2026-11-27 · VoidCrew `e3c2674` · Windows 10 (19045), Intel Core i5-2400, 4 logikai CPU, 7,9 GiB RAM · Edge 158.0.4370.45 headless, SwiftShader (szoftveres WebGL), 960×640 · Node 24.18.0, Vite fejlesztői szerver. A pálya és a seed rögzített (`20261127`). A mérést Barangoló módban végeztem, megosztott tartalom és service worker nélkül.

## Ismétlés

```sh
npm run dev -- --host 127.0.0.1 --port 3184 --strictPort
# A másik terminálban, a VoidCrew gyökérmappájában
node scripts/performance-baseline.mjs http://127.0.0.1:3184
```

Érdemes megvárni, amíg a szerver fut, és a mérést külön futtatni a buildtől és a tesztektől. Az origin után megadott pályaazonosítókkal szűkíthető a mérés. A szkript JSON-sorokat ír a nyers jelenetadatokkal. A hideg próba új böngészőkontextusban indul, a meleg próba ugyanott egy újratöltés. Mindkét esetben egy indulás történt pályánként. A kész állapot jelét a viewport adja, a képkockaidők a jel után mért 24 egymást követő `requestAnimationFrame`-intervallumból jönnek. A p99 ennél a mintaszámnál a legnagyobb megfigyelt érték.

A `tesztsztori` pálya 2026 decemberében kikerült a játékból. A szkript azóta helyette az első kriptaszintet méri, ezért az új Fantasy-sorok nem hasonlíthatók össze az alábbi táblázatok `tesztsztori` soraival.

## Indulás

Az időadatok ms-ban értendők. A JS-heap mintavétel a képkockák mérése után történt. A hosszú főszálas feladatok a kész állapot előtti, 50 ms feletti Chrome/Edge Long Task bejegyzések.

| Pálya | Böngésző | Kész | Jelenet előtt | Jelenetépítés | Képkocka p50 / p95 / p99 | Hosszú feladatok / max. ms | Draw call / háromszög | JS heap MiB |
| --- | --- | ---: | ---: | ---: | --- | --- | --- | ---: |
| tesztsztori | hideg | 12 762 | 10 829 | 1 934 | 733 / 1 367 / 2 333 | 7 / 784 | 102 / 69 800 | 67 |
| tesztsztori | meleg | 6 081 | 4 376 | 1 705 | 783 / 1 517 / 2 600 | 9 / 823 | 104 / 69 804 | 59 |
| deck1-medical | hideg | 7 283 | 3 683 | 3 601 | 1 050 / 2 067 / 2 133 | 25 / 1 093 | 42 / 50 157 | 74 |
| deck1-medical | meleg | 7 558 | 4 253 | 3 305 | 1 067 / 1 117 / 2 100 | 25 / 625 | 42 / 50 157 | 116 |
| deck2-engineering | hideg | 9 695 | 3 734 | 5 961 | 1 533 / 1 617 / 1 650 | 30 / 1 073 | 45 / 85 211 | 139 |
| deck2-engineering | meleg | 32 157 | 25 208 | 6 949 | 1 533 / 1 750 / 2 950 | 33 / 1 042 | 44 / 85 177 | 243 |

A Fantasy tesztpályán 4 aktor és 5 fény, a Medical pályán 29 fény és 15 prop, az Engineering pályán 34 fény, 10 füstforrás és 11 prop van. A sci-fi pályák sorai a két pálya külön megismételt futásából származnak. Egy korábbi Engineering-újratöltés 23 263 ms volt. A szórás miatt az újratöltés és a böngészőcache hatása több futással vizsgálandó. A Resource Timing lista mindegyik próbán a böngésző 250-es alapkorlátját érte el. A szoftveres WebGL képkockaideje ehhez a helyi összehasonlításhoz használható. A produkciós bundle betöltése és a hardveres WebGL külön mérési kör.

## Térképváltás és edit

- A szerkesztő pályalistájából tíz oda-vissza váltás történt a `tesztsztori` és a `tesztsztori-labirintus` között. A 20 kattintástól a jelenet kész jeléig mért idő p50/p95/p99 értéke **1 287 / 3 146 / 3 564 ms**.
- Az első váltás előtt és a visszaérkezések után a JS heap rendre 81, 111, 75, 119, 60, 74, 91, 123, 123, 67 és 111 MiB volt. A mérést természetes szemétgyűjtéssel végeztem. A minták ingadoznak, az induló és záró érték különbségéből önmagában nem állapítható meg szivárgás.
- A 12×12-es `tesztsztori` pályán a map store szinkron `applyEdit` tranzakciója 40–40 mért módosítás alapján lámpaszínnél **0,3 / 0,4 / 0,5 ms**, propeltolásnál **0,3 / 0,5 / 2,0 ms** p50/p95/p99. Ez a teljes klónozás–újraértékelés–parse útvonalat méri, a React és a renderelés későbbi munkáját külön kell mérni. A próba csak az ideiglenes böngészőkontextust módosítja.

## Nyitott mérések

- A három böngészős pálya kis léptékű minta. A nagy térkép viewportja és a tömeges NPC-, prop-, illetve hangterhelés még nincs mérve. Az aktív hangok számához külön, hangforrásokat tartalmazó pálya kell.
- A GPU-memóriát, CPU-n megtartott assetcache-eket és a valós hálózati/Supabase-indulást külön kell műszerezni. A JS heap ezeket csak részben vagy egyáltalán nem fedi le.
- A hideg/meleg eredményből még nem érdemes százalékos gyorsulási célt kijelölni. Következő összehasonlításhoz ugyanazt a forgatókönyvet több váltakozó futással érdemes felvenni. A Fantasy indulásánál elsőként az alkalmazás jelenetépítés előtti szakaszát, a nagy pályás szerkesztésnél a felületi reakció és a renderfrissítés közti időt érdemes bontani.

## Szerkesztési tranzakciók nagyobb pályákon

2026-11-28 · `2df8cca` · Intel Core i5-2400, Node 24.18.0. A mérés a normál `mapStore.applyEdit` útvonalat futtatja ismétlődő szobákból felépített, memóriában létrehozott pályákon. Futásonként és műveletenként 12 bemelegítő és 60 mért tranzakció volt. A számok két futás tartományai ezredmásodpercben. A parse ideje külön diagnosztikai mérés.

```sh
node scripts/performance-editor-transactions.mjs
```

| Méret | Fény / prop | Lámpaszín p50 / p95 | Propeltolás p50 / p95 | Parse p50 |
| --- | ---: | ---: | ---: | ---: |
| 24×24 | 18 / 45 | 0,71–0,76 / 0,93–0,99 | 0,68 / 0,75–0,79 | 0,49–0,53 |
| 48×48 | 72 / 180 | 2,30 / 2,46–2,50 | 2,37–2,41 / 3,30–3,50 | 1,64–1,66 |
| 96×96 | 288 / 720 | 8,06–8,14 / 8,42–8,97 | 8,09–8,11 / 8,96–9,20 | 5,70–5,77 |

A 96×96-os pályán a propmozgatás p99-e 11,57 és 21,35 ms volt. A következő mérési pont a böngészőben a módosítástól az első friss képkockáig eltelt idő. A map store, a React és a viewport frissítése, illetve a fénybake külön időt kapjon. A lámpaszín és a propmozgatás célzott frissítése jó első jelölt, ha a böngészős mérésben is jelentős marad a teljes pálya újraparszolásának költsége.

## Böngészős szerkesztési mérés

```sh
node scripts/performance-editor-browser.mjs http://127.0.0.1:3184 24 4
```

Az argumentumok a szerver, a pályaméret és az editfajtánkénti mintaszám. Edge headless, SwiftShader, 800×560, rögzített alacsony grafikai beállítások. A böngésző a tranzakciós mérésével azonos, generált pályát kapja, ideiglenes böngészőkörnyezetben. A mérés ugyanazt az App-módosítási útvonalat hívja, amelyet a szerkesztő használ. Az első képkocka jelölése a viewport renderhívásának végén történik. A fény időpontja a rácstextúra beállítását jelzi. A store és a viewport közötti szakasz a böngésző ütemezését és a React-frissítést együtt tartalmazza.

A 24×24-es mintán 18 fény és 45 prop volt. A javítás előtt a lámpaszín és a propeltolás map store-mediánja egyaránt 0,8 ms, a viewport in-place frissítése 0,7 és 0,5 ms volt. Az első friss képkocka mediánja 833 és 1662 ms, a bake indulásáig tartó várakozás 1200 és 3256 ms volt. Ezek az értékek a túlterhelt szoftveres WebGL-környezet helyi adatai.

A mérés közben kiderült, hogy az aktuális pálya objektumazonosságát használta a fénybake a szerkezeti előnézet felismerésére. Élő lámpa- és propedit után az objektum új, miközben a geometria azonos. A felismerés ezért most a pályaszerkezet kulcsát hasonlítja össze. A böngészős mérés ellenőrzi, hogy egy lámpaszín- és egy árnyékot vető propedit után a gyors előnézetet követi a tényleges, 3 mintás sütés.

A javítás után, négy mért módosítás alapján műveletenként, a következő értékek adódtak. Az adatok p50 / p95 értékek ms-ban. Négy mintánál a p95 a leglassabb minta.

| Szakasz | Lámpaszín | Árnyékot vető prop eltolása |
| --- | ---: | ---: |
| Map store | 0,9 / 1,4 | 0,9 / 0,9 |
| Store után a viewport-frissítésig | 356 / 756 | 411 / 764 |
| Viewport in-place frissítés | 0,9 / 1,8 | 0,5 / 0,6 |
| Első friss képkocka a módosítástól | 653 / 1699 | 1471 / 1846 |
| Bake indítására várakozás | 877 / 1382 | 3131 / 3320 |
| Gyors fényminta alkalmazása a módosítástól | 3655 / 11458 | 5808 / 7770 |
| Teljes fényrács alkalmazása a módosítástól | 7420 / 17040 | 9733 / 12631 |

A javítás utáni futásban a teljes bake ténylegesen nagyobb felbontású, ezért az ideje és a korábbi durva bake ideje eltérő munkát mér. Ezen a pályán a map store és a viewport in-place frissítése rövid. Az első képkockáig tartó várakozást és a fénybake ütemezését kell tovább bontani hardveres WebGL-en, mielőtt a teljes tranzakciós útvonalat átalakítjuk.

## Hardveres Chrome-mérés

> **Mérési feltételek (2026-12-07):**
> - Feloldott, nem zárolt Windows alatt mérj, a Chrome-ablak legyen látható és előtérben. Zárolt képernyőn vagy háttérben a böngésző visszafogja a `requestAnimationFrame`-et és a GPU-t, az eredmény értelmetlen.
> - Az FPS a monitor frissítéséhez (vsync, itt 60 Hz) van kötve: 55–60 FPS fölött nem tudunk különbséget mérni. Ilyenkor a háromszögszám, a draw call, a GPU-idő vagy egy nehezebb nézet (gyengébb profil helyett Ultra, több objektum a képben) mondja meg, melyik a jobb.
> - A–B–B–A sorrendben mérj, és az első mintát a bemelegedés miatt kezeld fenntartással.

### Kerítés-LOD A–B–B–A (2026-12-07)

Chrome, Radeon RX 580, ANGLE/D3D11, „Temető és erdő” kezdő nézet, Magas profil, mintánként 4 s; A = régi (`__voidcrewOldFenceLod = true`), B = új (sík távoli szint, profilfüggő távolság: Magas ~7, Ultra ~21 cella).

| | Háromszög | Draw call | FPS | p95 |
|---|---|---|---|---|
| A | 229 964 | 295 | 39,6 (bemelegedés) | 83 ms |
| B | 107 564 | 271 | 55,5 | 16,9 ms |
| B | 107 564 | 271 | 57,7 | 16,9 ms |
| A | 229 964 | 295 | 57,0 | 16,9 ms |

−53% háromszög, −8% draw call; az FPS a vsync miatt nem tér el.

2026-11-28 · Chrome 158.0.8127.37, Radeon RX 580, ANGLE/D3D11. A 800×560-as ablakban az alacsony grafikai profil szerkesztői WebGL vászna 176×241 képpont. Mindkét teszt Vite fejlesztői futás, React StrictMode-dal. A 24×24-es kör műveletenként nyolc, a 48×48-as hat mért mintát tartalmaz. A rajzolási CPU-idő a renderhívást, a GPU-idő a végső viewport passz GPU-időzítőjét jelenti. A képkocka-előkészítés tartalmazhat szoba-cubemap felvételt. A mérés nem tartalmazza a képernyőn történő prezentálást.

```sh
node scripts/performance-editor-browser.mjs http://127.0.0.1:3184 24 8 chrome
node scripts/performance-editor-browser.mjs http://127.0.0.1:3184 48 6 chrome
```

| Szakasz, p50 / p95 ms | 24×24 lámpa | 24×24 prop | 48×48 lámpa | 48×48 prop |
| --- | ---: | ---: | ---: | ---: |
| Map store | 0,8 / 1,1 | 0,9 / 1,0 | 2,2 / 2,6 | 2,1 / 2,5 |
| Store utántól a viewport-frissítésig | 109 / 114 | 156 / 176 | 166 / 177 | 239 / 347 |
| Ebből React Profiler renderideje | — | — | 122 / 129 | 188 / 282 |
| Első képkockáig tartó várakozás a viewport-frissítés után | 1,9 / 100 | 2,8 / 102 | 1,8 / 2,0 | 2,2 / 2,6 |
| Képkocka CPU-előkészítése | 2,1 / 2,2 | 1,5 / 2,2 | 5,5 / 7,4 | 4,1 / 5,1 |
| Rajzolás CPU-hívása | 3,2 / 3,3 | 3,0 / 3,8 | 7,7 / 9,0 | 7,3 / 8,2 |
| Végső viewport passz a GPU-n | 1,3 / 1,3 | 1,3 / 1,3 | 1,3 / 1,4 | 1,3 / 1,4 |
| Módosítástól az első friss képkockáig | 120 / 217 | 167 / 263 | 185 / 197 | 258 / 365 |
| Bake indítására várakozás | 560 / 644 | 3012 / 3016 | 507 / 704 | 3004 / 3013 |
| Teljes fényrács alkalmazása a módosítástól | 1216 / 1337 | 3676 / 3726 | 1610 / 1705 | 4040 / 4196 |

Az első friss képkocka késésének nagy része a React-frissítés idején keletkezik. A prop utáni fényrács késésének döntő része a három másodperces szerkesztési várakozás. Az utóbbi külön vizsgálandó a szerkesztési reakciótól. A 24×24-es kör egyes képkockáinál közel 100 ms-os várakozás jelentkezett, amely a 48×48-as körben nem ismétlődött meg. A kis elemszám miatt a p95 mindkét körben a leglassabb minta.

A külön, rövid Chrome CPU-profilban az elérhetőségi ellenőrzés, az assetfa és a minitérkép ismétlődően megjelent. Néhány mintában az edit alatt futó szoba-cubemap felvétel is száz ms körüli főszálas terhelést mutatott. Az elérhetőségi ellenőrzés először cellánkénti propindexet kapott, mert addig minden meglátogatott cellában a teljes listát ellenőrizte. A normál mozgás ugyanazt a blokkolási feltételt használja az indexelt listán.

Külön Vite/Node próba, újonnan parse-olt pálya minden mintához, műveletenként 6 bemelegítő és 12 mért ellenőrzés. A parse a mért szakasz előtt történt. Az értékek a teljes `validateMap` mediánjai.

| Pálya | Propok | Cellaindex előtt | Cellaindex után |
| --- | ---: | ---: | ---: |
| 24×24 | 45 | 4,31 ms | 4,21 ms |
| 48×48 | 180 | 19,37 ms | 14,54 ms |
| 96×96 | 720 | 163,92 ms | 61,65 ms |

A 48×48-as Chrome-körben az első friss képkocka p50/p95 a lámpaszínnél 185/197 ms-ról 164/180 ms-ra, a propeltolásnál 258/365 ms-ról 278/292 ms-ra változott. Mindkét körben műveletenként hat mintát mértünk. A teljes útvonal változása vegyes. Az assetfa és a minitérkép frissítését érdemes külön profilozni azon a gesztuson, amely az adataikat módosítja. A ritka, nagy cubemap-terhelés külön ütemezési vizsgálatot igényel.

### Assetfa és minitérkép

Az assetfa a megjelenítéshez szükséges értékeket kapja, a műveletei az aktuális szerkesztői állapotot használják. A minitérkép alaprajza és a mozgó jelölők külön frissülnek. Az előző 48×48-as Chrome-körrel azonos beállításokkal 6–6 szerkesztést mértünk. Mindegyik minta első friss képkockájáig 0 assetfa-újrarenderelés és 0 alaprajz-újraépítés történt.

| Szakasz, p50 / p95 ms | Lámpaszín előtte → utána | Propeltolás előtte → utána |
| --- | ---: | ---: |
| React render | 107 / 114 → 59 / 64 | 202 / 221 → 112 / 118 |
| Első friss képkocka | 164 / 180 → 114 / 123 | 278 / 292 → 171 / 184 |

A következő jelölt a pályavalidáció további leválasztása az első képkockáról és a cubemap-felvételek ütemezése. A mérés alacsony grafikai terhelésű fejlesztői Chrome-futás.

### Halasztott pályavalidáció

A Problémák panel a szerkesztések után 120 ms szünetet vár, majd két animációs képkocka-visszahívás között kirajzolási lehetőséget ad a nézetnek. Új módosítás vagy pályaváltás törli a várakozó ellenőrzést. A mérőszkript a validáció kezdetét és végét is rögzíti.

48×48-as pályán, hardveres Chrome-ban (RX 580, 176×241-es WebGL-vászon, Cubemap) a 12 mért szerkesztésből egyiknél sem indult validáció az első friss képkocka előtt.

| Szakasz, p50 / p95 ms | Lámpaszín | Propeltolás |
| --- | ---: | ---: |
| Első friss képkocka | 104 / 160 | 171 / 192 |
| Validáció futásideje | 11 / 18 | 10 / 15 |
| Módosítástól a validáció végéig | 259 / 334 | 339 / 369 |

A korábbi 48×48-as körhöz képest a képkockaidő változása vegyes. Ez a futás a validáció időzítését igazolja. A cubemap-felvételek ütemezését külön érdemes mérni és módosítani.

### Szoba-cubemap ütemezése szerkesztéskor

Azonos 48×48-as pálya és grafikai beállítások az RX 580-as Chrome-ban. A `node scripts/performance-editor-browser.mjs http://127.0.0.1:3199 48 3 chrome captures` műveletenként három mért szerkesztést követett az első teljes fénybake utáni szobafelvétel végéig. A táblázat a renderelő szálon mért időt mutatja.

| Szakasz | Lámpaszín előtte → utána | Propeltolás előtte → utána |
| --- | ---: | ---: |
| Teljes bake előtti felvételek szerkesztésenként | 2 → 0 | 1–2 → 0 |
| Felvételek összesített idejének mediánja a mérési ablakban | 340 → 103 ms | 203 → 102 ms |
| Leghosszabb egyedi felvétel a mért mintákban | 144 → 103 ms | 118 → 104 ms |

Az új ütemezés a meglévő cubemapot használja a várakozás alatt. A mérés a felesleges korai felvételek elmaradását mutatja. A megmaradt, hatoldalas felvétel továbbra is okozhat képkockatüskét. A táblázat kihagyja a bemelegítő szerkesztéseket. Az utána futás első bemelegítő felvétele külön kiugrás volt (4,32 s), így ez a kör a hideg első felvételre nem ad összehasonlítható eredményt.

### Hideg szobafelvétel és a szűrő újrahasználata

A `node scripts/performance-room-capture.mjs http://127.0.0.1:3199 3` három külön Chrome-folyamatban mérte a `reflectiontest-room1` első 64×64-es szobafelvételét a pálya helyi, öt tócsás változatán. RX 580, 480×470-es WebGL vászon. Az első felvétel mediánja 4 055 ms volt. Ebből 3 038 ms a hat nézet kirajzolása, 1 017 ms a PMREM-szűrés. A három teljes mérés 3 901 és 4 074 ms közé esett. Ezek a renderelő szálon mért eltelt idők, így a driverre várás is beleszámíthat.

A nézet élettartamán belül a szobafelvételek közös PMREM-szűrőt kaptak. A szobák megtartják saját eredménytextúrájukat. A 48×48-as szerkesztői teszten három-három bemelegített módosítás mediánja:

| Művelet | Szűrés előtte → utána | Teljes felvétel előtte → utána |
| --- | ---: | ---: |
| Lámpaszín | 9,4 → 0,7 ms | 100,2 → 96,4 ms |
| Propeltolás | 9,0 → 0,8 ms | 100,4 → 94,9 ms |

Az újrahasználat az ismételt szűrést gyorsítja. Az utána futás első bemelegítő felvétele továbbra is több másodperces volt. A következő mérés a hat nézet idejét bontsa oldalanként, és különítse el az első anyagprogramok előkészítését a bemelegített rendereléstől.

### Szobafelvétel hét képkockára bontva

A szobacubemap képkockánként egy oldalt rajzol, majd külön képkockán szűr. A fogyasztók a szűrés után kapják meg az új textúrát. Pálya-, fényrács- vagy érintett ajtóváltozás elveti a folyamatban lévő részfelvételt. A távolabbi ajtók az első oldalon rögzített állapotban maradnak a kocka összes oldalán. A részfelvétel induláskor is megvárja a végleges fénybake-et, így a gyors bake képeire nem fordít hat külön képkockát.

Három hideg Chrome-indítás az RX 580-on, a helyi `reflectiontest-room1` pályán, 64×64-es oldalmérettel. Az első, +X oldal 2 836–3 008 ms-ig tartott, és ekkor mindhárom futásban kilenc új WebGL-program jelent meg. Az öt későbbi oldal egyenként 1,5–5,3 ms volt, új program nélkül. A szűrés külön képkockán 1 010–1 071 ms-ig tartott. A teljes felvételi folyamat mediánja 4 138 ms lett, a leghosszabb megszakításé 2 937 ms. A megjelenített pálya elkészülte és a felvétel indítása között 2 688 ms telt el mediánban, az előző mérésben ez 1 751 ms volt. A programok száma a shader-előkészítés nyoma, a driver munkájának külön időmérését még nem adja meg.

A korábbi és az új 48×48-as, bemelegített szerkesztői mérés műveletenként három mintából. Az új futásban egyik szerkesztési felvételnél sem jelent meg új WebGL-program.

| Mért idő, medián | Lámpaszín előtte → utána | Propeltolás előtte → utána |
| --- | ---: | ---: |
| Leghosszabb felvételi munkaszakasz képkockánként | 96,4 → 30,0 ms | 94,9 → 30,2 ms |
| Felvételi munka összesített ideje | 96,4 → 114,7 ms | 94,9 → 117,2 ms |
| Indítástól az új textúráig | 96,4 → 170,9 ms | 94,9 → 207,3 ms |

A bontás csökkentette a folyamatos megakadást, az új textúra később érkezik. A hideg shader-előkészítés és a hideg szűrés külön optimalizálási pont maradt.

### Aszinkron előkészítés az első szobafelvételhez

`node scripts/performance-room-capture.mjs http://127.0.0.1:3199 4 ab` két-két váltakozó, külön Chrome-folyamatban indított próba az RX 580-on, a helyi `reflectiontest-room1` pályán. Az előkészítés a kész jelenet után, az első cubemap-felvétel indításakor fut. Fejlesztői buildben a `roomCapturePrecompile=1` URL-paraméter kapcsolja be. A kísérlethez `KHR_parallel_shader_compile` kell.

| Mért idő | Alap | Aszinkron előkészítéssel |
| --- | ---: | ---: |
| Jelenet kész a navigációtól | 4,71–5,97 s | 4,76–4,89 s |
| Első cubemap-oldal | 3 059–3 079 ms | 13,7–14,0 ms |
| Új tükröződéssel rajzolt első képkocka vége a navigációtól | 13,90–15,10 s | 12,56–12,68 s |
| Leghosszabb mért képkockaköz a kész jelenet után | 3,19–3,24 s | 3,19–3,26 s |

Az előkészítő kérés 24 ms körüli idő alatt indította mind a kilenc felvételi shader fordítását. A böngésző 1,47–1,49 másodperc múlva jelezte késznek őket. Az első oldal rajzolásakor már nem jelent meg új program. Egy korábbi, három-három mintás kör ugyanezt a mintát adta.

A legnagyobb megakadás a felvétel végén maradt. A PMREM-szűrés 1,07–1,08 másodperc, utána ugyanazon a képkockán a főnézet rajzolása 2,12–2,20 másodperc volt. Mind a négy futásban három új program jelent meg a főnézetben. A játék alapbeállítása változatlan. A következő kísérletben a kész cubemapot addig érdemes visszatartani, amíg a főnézet tükröződő anyagainak programjai is elkészülnek.

A PMREM-szűrés és az új cubemap alkalmazása külön képkockára került. A
`node scripts/performance-room-capture.mjs http://127.0.0.1:3199 4 publish-ab`
váltakozó, hideg Chrome-futásai során az RX 580-on mindkét változatban aktív
volt a kísérleti shader-előkészítés. A leghosszabb mért képkockaköz
3,31–3,35 s-ról 2,17–2,19 s-ra csökkent. Az új cubemap első használatakor
továbbra is három új főnézeti shaderprogram jelent meg. Az első kirajzolás
így még 2,16–2,17 s-ot vett igénybe.

### A főnézeti tükröződés shadereinek előfordítása

A szobafelvétel első alkalmazása előtt a renderer előfordítja az érintett
anyagokat, ha elérhető a `KHR_parallel_shader_compile`. A kész cubemap addig
nem kerül a főnézetbe, amíg a fordítás be nem fejeződik vagy le nem jár az
öt másodperces várakozás.

A `node scripts/performance-room-capture.mjs http://127.0.0.1:3199 4 presentation-ab`
négy hideg Chrome-futást váltogatott az RX 580-on, Közepes grafikai profillal.
A szűrés és az első kirajzolás mindkét változatban külön képkockára került,
és a felvételi shaderek kísérleti előfordítása is aktív volt.

| Mérés | Előfordítás nélkül | Előfordítással |
| --- | ---: | ---: |
| Első tükröződő képkocka rajzolása | 2 293–2 373 ms | 7,7–8,3 ms |
| Új program az első tükröződő képkockán | 3 | 0 |
| Leghosszabb képkockaköz a felvétel indulásától | 2 283–2 381 ms | 1 052–1 060 ms |

A három főnézeti program fordítását 12–15 ms alatt adta át a renderer a
böngészőnek. A PMREM-szűrés továbbra is körülbelül 1,05–1,09 másodpercbe telt.

### A PMREM-szűrő előfordítása

A szűrés előtt a cubemap-konverzió és a GGX-szűrés két programját a renderer
aszinkron fordításra küldi, ha a böngésző támogatja. A szoba hat oldalának
felvétele közben a fordítás haladhat. A szűrő előkészítése a Three.js 0.186
méretfüggő belső anyagait használja, és a normál szűrési útvonalra hagyatkozik,
ha ezek a belépési pontok nem elérhetők.

A `node scripts/performance-room-capture.mjs http://127.0.0.1:3199 4 filter-ab`
négy váltakozó, hideg Chrome-futásban mérte az RX 580-at, Közepes profillal.
Mindkét oldalon futott a felvételi és a főnézeti shaderek előfordítása.

| Mérés | Hideg szűrő | Előfordított szűrő |
| --- | ---: | ---: |
| Első PMREM-szűrés | 1 004–1 051 ms | 18–27 ms |
| Leghosszabb képkockaköz a felvétel indulásától | 992–1 054 ms | 105–124 ms |

A szűrő két shaderének előfordítása 3 ms alatt indult el. Az indulás közben,
a felvétel kezdete előtt továbbra is jelentkezett egy 1,7–1,8 másodperces
képkockaköz. A felvételi shaderek korábban külön kapcsolható előfordítása
alapból aktív az ezt támogató böngészőkben.

## Szerkesztési alapmérés kikapcsolt tükröződésekkel

A `node scripts/performance-editor-browser.mjs http://127.0.0.1:3199 48 6 chrome no-reflections`
48×48-as pályát, 180 propot és 72 lámpát használt az RX 580-on. Műveletenként
hat mért minta készült, a Vite fejlesztői buildben. Az értékek p50 / p95
ezredmásodpercben.

| Mérés | Lámpaszín | Propmozgatás |
| --- | ---: | ---: |
| Szerkesztési tranzakció | 2,2 / 2,4 | 2,2 / 2,6 |
| React-frissítéstől a viewportig | 78,6 / 86,7 | 146,5 / 150,1 |
| Első friss képkocka | 101,7 / 111,7 | 166,0 / 167,3 |
| GPU-rajzolás | 0,5 / 0,7 | 0,5 / 0,5 |

A következő profil a propmozgatás React-frissítéseit bontsa komponensenként.
Ebben a mérésben sem az assetfa, sem a terep újraépítése nem futott a mért
módosítások alatt.

### Minimapjelölők propmozgatáskor

A Chrome CPU-profilban a minimap SVG-jelölőinek létrehozása volt a legnagyobb
mintázott React-költség. A jelölők memoizált komponensek lettek, így a változatlan
helyzetű jelölők SVG-je újrahasznosul. Ugyanazon a 48×48-as beállításon, hat
minta alapján, az első képkocka propmozgatáskor 166,0 / 167,3 ms-ról
133,7 / 141,3 ms-ra, a React renderideje 96,5 / 101,3 ms-ról 64,5 / 74,5 ms-ra
csökkent (p50 / p95). A lámpaszín első képkockájának mediánja 101,7 → 104,0 ms
volt.

### Rejtett objektumok kiszűrése a metszésvizsgálatból

A minimap javítása utáni Chrome-profilban a viewport rajzolása volt a
legnagyobb tétel. A kurzor alatti metszésvizsgálat most a rejtett ágakat már
a geometriai teszt előtt kiszűri. A közvetlen Node-mérés 48×48 dobozt
használt soronként csoportosítva, nyolc látható sorral. Hat váltakozó
ismétlésben ezer keresés 460–589 ms helyett 56–112 ms-ot vett igénybe.
A két változat ugyanazokat a találatokat adta ugyanabban a sorrendben.
Ez a keresés izolált mérése, a teljes böngészős képkockaidőre külön mérés kell.

### Statikus felületek transzformációja

A fal-, padló- és mennyezeti felületek, illetve LOD-mesheik lokális
mátrixát a viewport egyszer, elhelyezéskor számítja ki. A Three.js továbbra
is frissítheti a világmátrixot a szülő alapján.

Az RX 580-as Chrome-mérés a 48×48-as pályán 14 382 felületi objektumot
kapcsolt váltakozva automatikus és rögzített lokális mátrixra. Hat, egyenként
300 frissítéses ismétlésben a `group.updateMatrixWorld(true)` hívás átlagos
idejének mediánja 7,34 ms-ról 5,94 ms-ra csökkent. A mérés kizárólag a
jelenet mátrixfrissítését fedi le.

### Teljes viewport A/B a minimap-, raycast- és mátrixjavítás után

A `node scripts/performance-viewport-ab.mjs 60141d3` a három javítás előtti
forrásfájlokat Vite-on keresztül helyettesíti, majd a változatokat ABBA
sorrendben futtatja. A két változat ugyanazt a 48×48-as pályát kapja 180
proppal és 72 lámpával. A tükröződés ki van kapcsolva. Mozgáskor ugyanazt a
billentyűsort játssza le, szerkesztéskor futásonként és műveletenként négy
mért mintát vesz. A hardveres Chrome-mérés RX 580-on készült. A vászon
mozgáskor 160×195, szerkesztéskor 176×241 képpont volt.

| Mérés | Előtte p50 | Utána p50 | Előtte p95 | Utána p95 |
| --- | ---: | ---: | ---: | ---: |
| Propmozgatás, első friss kép | 145,8–148,3 | 97,3–98,4 | 159,3–166,4 | 101,0–102,5 |
| Lámpaszín, első friss kép | 89,7–91,3 | 74,3–75,5 | 100,0–106,0 | 77,1–86,9 |
| Mozgás, képkockaköz | 17,5–18,1 | 17,6–17,7 | 71,4–88,5 | 70,3–70,5 |
| Mozgás, renderciklus CPU | 8,3–8,4 | 7,1–7,6 | 10,3–10,8 | 9,3–9,8 |
| Mozgás, renderciklus GPU | 0,72–0,74 | 0,71–0,72 | 1,29–1,30 | 1,28–1,29 |

Az idők ezredmásodpercben értendők, a tartományok a két futás
kvantiliseiből adódnak. A szerkesztői p95 négy mintánál a leglassabb eset.
A mozgás CPU-időzítése a viewport renderciklusára vonatkozik, a React és
az egyéb főszálas munka hatása a képkockaközben látszik. A mozgás
képkockaközének mediánja gyakorlatilag azonos. A p95 irányából a szórás és
a két ismétlés miatt csak előzetes következtetés vonható le.

Az instancing-próbához érdemes nagy, ismétlődő propokat tartalmazó jelenetet
mérni draw call számmal és CPU-idővel. Ebből a futásból a renderciklus CPU-
és GPU-költsége külön látható, a propok draw calljainak önálló költsége még
nem ismert.

### Láda-instancing a raktárpályán

A `node scripts/performance-viewport-ab.mjs --crates` a 425 ládás
`instancing-test` pályát futtatja ABBA sorrendben. Hardveres Chrome, RX 580,
160×195 pixeles vászon, kikapcsolt tükröződés és 14 előrelépés. A kísérleti
`crateInstances=1` mód a ládák épp látható, azonos geometriájú és anyagú
mesheit csoportosítja a főnézethez. A ládák eredeti objektumain marad a
kijelölés és a szerkesztés.

| Mérés | Alap | Instancing |
| --- | ---: | ---: |
| Draw call az útvonal végén | 259 | 159 |
| Háromszög az útvonal végén | 400 074 | 400 074 |
| Renderciklus CPU-medián | 5,5–6,1 ms | 6,0–6,1 ms |
| Képkockaköz mediánja | 17,9–18,1 ms | 18,1 ms |

A draw call 39%-kal csökkent, a teljesítménymérés ebben a változatban nem
igazolt CPU- vagy képkockaidő-nyereséget. Az előkészítés minden képkockán
bejárja a ládákat és frissíti a példánymátrixokat. A mód egy fejlesztői
kapcsoló mögött marad. A LOD-váltást és a transzformációt automatizált
teszt, a minimapból való kijelölést és egy láda szerkesztését Chrome
ellenőrizte.

#### Változatlan példánymátrixok újrahasznosítása

A `node scripts/performance-viewport-ab.mjs --crate-matrices` mindkét
változatban bekapcsolja az instancinget. ABBA sorrendben hasonlítja össze
az állandó feltöltést azzal, amely csak a változó mátrixhelyeket írja át,
és teljesen kihagyja a feltöltést, ha a köteg változatlan.

Az útvonal végén mindkét módban 159 draw call és 400 074 háromszög volt.
A viewport CPU-mediánja állandó feltöltéssel 5,6–6,2 ms, újrahasznosítással
6,2 ms volt. A képkockaköz mediánja 18,0–18,1 ms, illetve 18,1 ms.
A per-frame láthatósági bejárás és a kötegek összeállítása mindkét módban fut.
A következő statikus növényzetpróbában a térbeli kötegek megtartásával
lehet ezt az előkészítést kihagyni a legtöbb képkockán.

### Tartós instancing-kötegek fűhöz

A `node scripts/performance-viewport-ab.mjs --grass` a 32×24-es
`grass-instancing-test` pályán 425 fűfolttal ismétli meg a mozgási mérést.
ABBA sorrend, RX 580, 160×172 pixeles vászon, kikapcsolt tükröződés. A
`grassInstances=1` fejlesztői próba 4×4 cellás kötegekben tárolja az azonos
geometriájú fűpéldányokat és LOD-jaikat. Vegyes láthatóság vagy LOD esetén
a köteg visszavált az egyedi rajzolásra.

| Mérés | Egyedi fű | Tartós kötegek |
| --- | ---: | ---: |
| Draw call a kezdőnézetben | 110 | 110 |
| Háromszög a kezdőnézetben | 269 124 | 345 224 |
| Draw call az útvonal végén | 135–147 | 133–135 |
| Renderciklus CPU-medián | 4,1–4,3 ms | 4,4–4,5 ms |
| Képkockaköz mediánja | 18,1 ms | 18,1 ms |

A köteg közös befoglaló gömbje miatt egyes, képen kívüli tagok is
kirajzolhatók. A változatok és a külön LOD-ok szétaprózzák a kötegeket.
Ebben a formában a tartós kötegelés teljesítményelőnyét a próba nem igazolta.

### Korábbi fű-LOD

A `node scripts/performance-viewport-ab.mjs --grass-lod` a raktárpálya
425 fűfoltját nyitott ég alatt, a fű melletti folyosón méri. Az A/B futások
sorrendje ABBA, RX 580, 320×345 pixeles vászon és kikapcsolt tükröződés.
Az `earlyGrassLod=1` fejlesztői opció a fű első LOD-váltását ebben a
beállításban 2,20-ról 1,43 cellára hozza előre. A meglévő geometriát használja.

| Mérés | Eredeti LOD | Korábbi LOD |
| --- | ---: | ---: |
| Háromszög a kezdőnézetben | 133 096 | 114 804 |
| Háromszög az útvonal végén | 147 520 | 129 196 |
| Draw call a kezdő- és végnézetben | 66 / 82 | 66 / 82 |
| GPU-idő mediánja | 0,60–0,65 ms | 0,61 ms |
| Képkockaköz mediánja | 16,7 ms | 16,7 ms |

Az állóképeken a fűfoltok körvonala és sűrűsége hasonló. A jelenet kevés
fénye miatt ebből a próbakörből a LOD-váltás láthatósága mozgás közben nem
ítélhető meg megbízhatóan. A kisebb háromszögszám ebben a jelenetben nem
hozott kimutatható képkockaidő-nyereséget.

### Távoli füst sűrűségének csökkentése

A `node scripts/performance-viewport-ab.mjs --smoke` az Engineering
folyosóján, a (3, 1) cellából öt előre- és öt hátralépést futtat ABBA
sorrendben. A pályavariáció és a véletlenszám-generátor seedje 12531, a
füstforrások aktívak, a tükröződés ki van kapcsolva. A mérés RX 580-on,
800×630 pixeles vásznon, teljes részecskesűrűséggel készült.

| Mérés | Eredeti | Távoli ritkítás |
| --- | ---: | ---: |
| Füstpamacs a kezdő- és végnézetben | 136 | 118 |
| Viewport GPU-medián | 1,76–1,77 ms | 1,61 ms |
| Viewport GPU p95 | 2,66–5,78 ms | 2,82–3,05 ms |
| Képkockaköz mediánja | 16,7 ms | 16,7 ms |
| Képkockaköz p95 | 66,7 ms | 66,6–66,7 ms |

A `smokeDistanceLod=1` fejlesztői opció három és öt cella között
fokozatosan halványítja a pamacsok felét, majd kihagyja őket a
rajzolásból. A másik felének opacitása enyhén nő. A GPU-medián körülbelül
9%-kal csökkent, a teljes képkockaköz stabil maradt. Az összehasonlító
állóképen a ritkított füst valamivel kevésbé tömör. A GPU p95 két
ismétléssel zajos, az opció fejlesztői próbában marad.

### Távoli havazás ritkítása

A `node scripts/performance-viewport-ab.mjs --snow` a nyitott Fantasy
tesztpályán teljes hóintenzitással és rögzített seed mellett fut. Az ABBA
mérés RX 580-on, 800×630 pixeles vásznon, kikapcsolt tükröződéssel készült.
A `snowDistanceLod=1` négy és hat cella között elhalványítja a távoli
pelyhek megközelítőleg felét. A teljesen átlátszó pelyhek lapjai összecsukódnak,
így nem fednek pixeleket, miközben az instanced vertexmunka megmarad.

| Mérés | Teljes sűrűség | Távoli ritkítás |
| --- | ---: | ---: |
| Viewport GPU-medián | 1,20–1,27 ms | 1,23–1,24 ms |
| Viewport GPU p95 | 9,77–26,53 ms | 12,00–16,89 ms |
| Képkockaköz mediánja | 16,7 ms | 16,7 ms |
| Képkockaköz p95 | 150,0–150,2 ms | 116,7–133,2 ms |

A távoli hó ritkább, a közeli havazás megmarad. A GPU-mediánok átfedik
egymást, a p95 két ismétlésben erősen ingadozott. A próba fejlesztői
kapcsoló mögött marad.

### A lángok kirajzolásának költsége

A `720114a` commitban lévő `node scripts/performance-viewport-ab.mjs --fire` a nyitott Fantasy
tesztpályán 12 tűzforrást használ, rögzített seeddel. Azonos, 14 lépéses
útvonal, ABBA sorrend, hardveres Chrome, RX 580 és 800×630 pixeles vászon.
A benchmark a tűzből képződő füstöt mindkét ágban kikapcsolja. A kontrollban
a lángok láthatósága ki van kapcsolva, a fények és a részecskeszimuláció futnak.

| Mérés | Lángokkal | Lángok nélkül |
| --- | ---: | ---: |
| Viewport GPU-medián | 0,80–0,81 ms | 0,69 ms |
| Viewport GPU p95 | 0,91 ms | 0,82 ms |
| Képkockaköz mediánja | 16,7 ms | 16,7 ms |
| Képkockaköz p95 | 50,1 ms | 50,0 ms |

A lángok egy draw callt és a rögzített nézetekben 784–832 háromszöget
adtak hozzá. A 0,11–0,12 ms-os GPU-többlet ezen a jeleneten nem indokol
látható sűrűségcsökkentést.

### Teljes tűzeffekt egy sűrű jelenetben

A jelenlegi `node scripts/performance-viewport-ab.mjs --fire` egy 10×10-es
bejárható Fantasy terület minden cellájába tűzforrást helyez. Forrásonként
hat lángpamacs tölti meg egyenletesen a meglévő 600-as keretet. A tűz
összesen 300 füstpamacsot is előállít. Azonos seeddel, ABBA sorrendben,
nyolc előre- és hat hátralépéssel mértünk RX 580-on, 800×630-as vásznon.
A kontrollágban mindkét részecskeréteg láthatatlanná válik. A szimuláció
és a tűz fénye mindkét ágban fut.

| Mérés | Tűz és füst | Részecskerajzolás kikapcsolva |
| --- | ---: | ---: |
| Viewport GPU-medián | 2,50–2,71 ms | 0,77–0,79 ms |
| Viewport GPU p95 | 3,22–3,32 ms | 0,82–0,83 ms |
| Képkockaköz mediánja | 16,7 ms | 16,7 ms |
| Képkockaköz p95 | 50,1 ms | 50,0 ms |

A teljes effekt GPU-többlete a két mérési párban 1,73 és 1,92 ms volt.
Az útvonal végén 900 részecske két draw callban rajzolódott ki. A korábbi,
12 forrásos próba a lángokat önmagukban vizsgálta. A két jelenet eltérő
sűrűsége miatt az eredményekből nem számítható ki külön a füst költsége.

#### Láng és füst külön, ugyanazon a pályán

A `node scripts/performance-viewport-ab.mjs --fire-split` ugyanazon az
útvonalon ABBA sorrendben váltja a csak láng és csak füst rajzolását.
A lángos GPU-p95 1,12–1,18 ms, a füstös 2,98–3,04 ms volt. A mozgó
füstös GPU-medián 0,57 és 2,48 ms között ingadozott, ezért a rétegek
költségét külön, álló kamerával is ellenőriztük.

A `--fire-fixed` az útvonal végén egy Chrome-folyamaton belül váltogatja
a rétegeket, oda-vissza sorrendben, változatlan kamerával és futó
szimulációval. A mérés ablakonként 55–56 érvényes GPU-mintát gyűjtött.

| Réteg | GPU-medián | GPU p95 |
| --- | ---: | ---: |
| Részecskerajzolás nélkül | 0,81 ms | 0,82 ms |
| Csak láng | 1,10 ms | 1,17–1,19 ms |
| Csak füst | 2,89–2,95 ms | 2,93–3,10 ms |
| Láng és füst | 3,19–3,30 ms | 3,33–3,37 ms |

A rögzített nézetben a láng önálló GPU-többlete 0,29 ms, a füsté
2,08–2,14 ms. Ez az eredmény a sűrű jelenet végpontjára vonatkozik.

#### Távolsági ritkítás a tűzből keletkező füstnél

A `node scripts/performance-viewport-ab.mjs --fire-smoke-lod` ugyanazon
a száz tűzforrásos pályán, ABBA sorrendben méri a ritkítást. Mindkét
változatban látszanak a lángok és a füst, a fények is aktívak. A
`fireSmokeDistanceLod=1` kapcsoló három és öt cella között fokozatosan
ritkítja a tűzből származó füstpamacsokat, öt cellán túl minden második
pamacsot kihagy a rajzolásból. Az önálló füst megtartja a saját
beállítását. A bejárás végén két álló kamerás ablak egyenként legalább
45 érvényes GPU-mintát gyűjt.

Hardveres Chrome, Radeon RX 580, 800 × 630. A GPU-idők a teljes
jelenet kirajzolására vonatkoznak.

| Mérőszám | Alap | Csak a tűz füstje ritkítva |
| --- | ---: | ---: |
| Bejárás, GPU-medián | 2,68–2,73 ms | 2,54–2,55 ms |
| Bejárás, GPU p95 | 3,26–3,41 ms | 3,03–3,17 ms |
| Álló kamera, GPU-medián | 3,08–3,34 ms | 2,99–3,11 ms |
| Álló kamera, GPU p95 | 3,17–3,40 ms | 3,06–3,15 ms |
| Kirajzolt füstpamacsok a bejárás elején / végén | 297 / 300 | 206 / 234 |

A bejárás GPU-mediánja 0,13–0,19 ms-ot javult. A teljes
képkockaidő p95-ében nem volt következetes javulás. A végponti képeken
mindkét módban látszanak a közeli füstpamacsok és a távoli lángok. A
részecskeanimáció eltérő fázisban volt, ezért a képek vizuális
tájékozódásra alkalmasak. A ritkítás kísérleti fejlesztői kapcsoló marad.

### Álló és járőröző NPC-k Fantasy világban

A `node scripts/performance-viewport-ab.mjs --npc` egy nyílt, 36×24-es
Fantasy tesztpályát tölt be 8, majd 80 goblinnal. Mindkét létszámnál
ABBA sorrendben fut az álló és a járőröző változat, azonos NPC-kkel és
kezdőpontokkal. A teszt játék módban fut rögzített seeddel,
halhatatlansággal, noclippel és kikapcsolt tükröződéssel. Az alapváltozat
látható, alvó NPC-ket használ, ugyanabban a futásidejű állapotban,
amelyben a kikapcsolt robotok várnak. A másik változatban járőröznek,
és normálisan reagálnak a játékosra.

A mérés külön rögzíti a négy másodperces álló kamerát és a nyolc
előre-, majd hat hátralépésből álló bejárást. Az AI-tick tartalmazza
a mozgási döntéseket, az érzékelést és a támadási döntéseket. Külön
számoljuk a szomszédos cellába lépés vizsgálatait. A sprite-frissítésben
az interpoláció, a pózválasztás és a mesh frissítése együtt szerepel.
A GPU-idő a teljes jelenethez tartozik. A pályát és a mérőpontokat
kizárólag a teljesítménymérő szkript tölti be.

Hardveres Chrome, Radeon RX 580, 800 × 630. Mind a nyolc futásban
azonos cellában végződött a bejárás. A járőröző futásokban minden
NPC megmozdult, az alvó futásokban egyik sem.

| Mérőszám | 8 alvó | 8 járőröző | 80 alvó | 80 járőröző |
| --- | ---: | ---: | ---: | ---: |
| Álló kamera, AI-tick p95 | 0,1 ms | 0,1–0,2 ms | 0,1 ms | 1,5–2,0 ms |
| Bejárás, AI-tick p95 | 0,1 ms | 0,3 ms | 0,1 ms | 0,5–0,7 ms |
| Bejárás, sprite-frissítés mediánja | 0,1 ms | 0,1 ms | 0,4 ms | 0,4 ms |
| Bejárás, szomszédos cella vizsgálatai | 0 | 50 | 0 | 375–379 |
| Bejárás, GPU-medián | 2,51 ms | 2,50–2,53 ms | 2,61 ms | 2,65–2,69 ms |
| Álló kamera, teljes képkockaidő p95 | 18,3 ms | 35,3–35,5 ms | 18,3 ms | 53,4–53,9 ms |
| Bejárás, teljes képkockaidő p95 | 53,0–54,0 ms | 53,7–53,8 ms | 53,1–53,2 ms | 53,6–54,6 ms |

A 80 járőröző NPC-nél az álló kamerás AI-tick p95-je megugrott,
miközben a bejárás alatti sprite-frissítés mediánja változatlan volt.
A jelenlegi mozgás helyi lépésválasztás, ezért ez a nyílt pályás próba
nem ad mérést összetett útvonalakra. Az álló kamerás képkockatüskék
nagyobbak a mért AI- és GPU-különbségnél. A következő profilban a
szimulációs tick utáni React-frissítést és a képkockák ütemezését
érdemes időben egymás mellé tenni, majd bontani az AI-ticken belül a
közeli NPC-k keresését és a látóvonal-vizsgálatokat.

#### NPC-tick, React és képkockák közös idővonala

A `node scripts/performance-viewport-ab.mjs --npc-timeline` csak a
80 goblinos ABBA kört futtatja, nyolc másodperces álló kamerás ablakkal.
A futás időbélyeget rögzít az AI-tick elejére és végére, az NPC-állapot
Reactnek átadására, a React commitra, illetve a viewport képkocka
elejére és végére. A 40 ms-os vagy hosszabb képkockaközöknél külön
jelzi, hány közbe esett tick, állapotátadás vagy commit. A React Profiler renderideje
az effektek és a böngésző megjelenítési munkája nélkül értendő.

| Nyolc másodperc, álló kamera | Alvó NPC-k | Aktív NPC-k |
| --- | ---: | ---: |
| Képkockaköz p95 | 18,3 ms | 53,3 ms |
| GPU-idő p95 | 2,56–2,57 ms | 2,92 ms |
| React-commit | 33–34 | 86–88 |
| Reactnek átadott NPC-állapot | 0 | 68 |
| Legalább 40 ms-os képkockaköz | 14 | 34–36 |
| Ebből NPC-állapot átadásával | 0 | 16–17 |
| Ebből React-committal | 0–2 | 3–4 |

Aktív NPC-knél a hosszú képkockaközökbe eső AI-idő legfeljebb 3,7–5,0 ms,
az őket megelőző viewport-callback ideje legfeljebb 7,1–13,3 ms volt.
A React időben széthúzhatja a renderelést, ezért a commit időpontja
önmagában nem mutatja, melyik képkockák között futott a render munkája.
Az együttjárás ellenőrzéséhez külön próba kell, amelyben a viewport a
futó NPC-szimuláció adatait közvetlenül kapja meg, a teljes App pedig
külön ütemben kapja az NPC-értesítést. A sprite-mozgás és a játékállapot
azonosságát ebben a próbában is ellenőrizni kell.

### Vegyes kerítések mobil méretű nézetben

A `node scripts/performance-viewport-ab.mjs --fences` 64×64-es, nyitott
Fantasy pályát állít elő 1 140 elemmel. Van benne kerítésblokk,
középső és szélső kerítés, oszlopos szakasz, ötrétegű növényzet és
átlósan keresztezett növény. Az ABBA kör azonos pályán a kerítésjelölők
és a prop-szerkesztő segédkeretek teljes listabejárását elhagyó
`770be00` változtatást méri. Az A változatban csak az érintett két
renderelési fájl töltődik be a javítás előtti revízióból.

A hardveres asztali Chrome mobil nézetet emulál (360×800, eszköz
pixelaránya 2, a grafika által korlátozott renderfelbontás 360×800).
A három ötmásodperces ablak a jelenet elkészülte után indul, majd a
szintetikus pályán bejárás következik. Az opcionális JSON-argumentum
egy exportált Fantasy pályát ad a szintetikus helyett, és az álló
kamerás szakaszt méri. Ebben a módban a konfigurált shared tárból
érkezhetnek a pálya által hivatkozott assetek.

| Szintetikus pálya, Radeon RX 580 | Javítás előtt | Javítás után |
| --- | ---: | ---: |
| Jelenet felépítése | 2,69–2,91 s | 2,48–2,54 s |
| Első 5 s, képkockaköz p95 | 213,8–216,6 ms | 214,8–226,4 ms |
| 5–15 s, képkockaköz p95 | 18,2 ms | 18,2 ms |
| 5–15 s, viewport CPU-medián | 7,6–7,8 ms | 8,1–8,2 ms |

Mind az 1 140 prop felépült mind a négy futásban. A jelenet hamarabb
készült el, a betöltés utáni hosszú képkockaközök mindkét változatban
megmaradtak. Öt másodperc után a képkockaköz stabilizálódott.
WebGL-környezetvesztést egyik futásban sem észleltünk. A próba az
asztali kártyán a telefon 0 FPS-es állapotát nem idézte elő.

A Supabase-ban a telefonon látott helyi azonosítóhoz nem volt
közzétett egyezés. A sűrűbb „Temető és erdő” változat
(`copy-d3379587-aa50-40a2-8e2e-5a4d47ee83d5`, r19) külön ABBA kört
kapott. A 32×32-es pályán 4 903 propból 594 kerítés, ebből 131
rétegelt vagy keresztezett növény. A pályafájl egy lámpát tartalmaz.

| Megosztott pálya, álló kamera | Javítás előtt | Javítás után |
| --- | ---: | ---: |
| Első jelentett jelenet felépítése | 5,88–7,01 s | 2,37–3,56 s |
| Első 5 s, medián képkockaköz | 35,7–107,6 ms | 36,4–196,5 ms |
| 5–10 s, medián képkockaköz | 36,3–231,5 ms | 161,2–165,4 ms |
| 10–15 s, medián képkockaköz | 35,1–159,8 ms | 35,2–35,3 ms |

Az akadás asztali Chrome-ban is jelentkezett, a javítás után is.
A kezdő és a végső nézetben 109 cella látszott, a végén 174 draw
call és kb. 67 ezer háromszög szerepelt. Az egyik alapfutásban
4 903 → 4 387 → 4 903 propgyökér, illetve 238 → 83 → 244
egyedi propgeometria volt az egymást követő mintákban. Ez
jelenet-újraépítésre utal. A mintázott WebGL-környezet élő maradt,
a böngésző JavaScript-heapbecslése 203–465 MiB között szórt.
A shared assetek betöltését, a viewport újraépítéseinek okát és
a böngésző hosszú feladatait egy idővonalon kell ellenőrizni.

#### A megosztott pálya akadásainak idővonala

A `node scripts/performance-viewport-ab.mjs --shared-timeline <pálya.json>`
ugyanazt a mobil méretű, Alacsony beállítású Chrome-nézetet használja.
Az első jelenet elkészülte után 15 másodpercet mér a kezdőhelyen, majd
8 másodperc későbbi álló nézetet és egy rögzített billentyűs bejárást.
A viewport képkockái közti legalább 50 ms-os szüneteket, a böngésző
hosszú feladatait, a shared hálózati erőforrásokat és a jelenet
újraépítését ugyanazon az oldali órán jegyzi fel. A prop- és
textúraeseményeket darabszámmal naplózza, az assetcímeket kihagyja.

A mód a JSON után adható meg (`off`, `cubemap` vagy `hybrid`).
Bekapcsolt tükröződésnél a próba a meglévő `roomCaptureHeight=eye`
URL-beállítást használja. A „Temető és erdő” r19 pálya két külön
futásának eredménye Radeon RX 580-on:

| Mérőszám | Tükröződés ki | Félblokkos cubemap |
| --- | ---: | ---: |
| Az első kész jelenet után indult újraépítések | 6 | 3 |
| Az első ablak képkockaközének p95-e | 1 325 ms | 1 146 ms |
| Későbbi álló ablak képkockaközének p95-e | 966 ms | 1 647 ms |
| Bejárás képkockaközének p95-e | 882 ms | 190 ms |
| Leghosszabb képkockaköz | 2 580 ms | 3 235 ms |

Az első kész jelenetet követő újraépítések előtt a viewport használt
megosztott textúrát érintő eseményt kapott és nőtt a textúraverzió.
Az újraépítés és az akadás hálózati kérések nélküli ablakban is
megjelent. A jelenlegi textúrabetöltő az elkészült automatikus térképeket
egyenként teszi közzé, a viewport ezekre 800 ms-os késleltetéssel teljes
jelenetfrissítést kér. A következő kontroll az egy betöltési hullámhoz
tartozó textúraesemények közös közzétételét mérheti. Módonként egy
futás készült, és a bejárás a pálya kezdőpontja körül zajlott.
A táblázatból ezért a tócsánál jelentkező tükröződési költség és a
mobilos összeomlás oka külön nem állapítható meg.

#### Automatikus textúratérképek kötegelt közzététele

Az átfedésben futó feladatok a kész térképeket együtt teszik közzé.
Az egyik letöltés hibája mellett a többi eredménye közzétehető, és amíg
a köteg készül, a pálya a már elérhető textúrákkal fut.

Azonos r19-es pályán, útvonalon és kikapcsolt tükröződéssel:

| Mérőszám | Egyedi közzététel | Kötegelt közzététel |
| --- | ---: | ---: |
| Első elkészülés utáni újraépítések | 6 | 1 |
| Első ablak képkockaközének p95-e | 1 325 ms | 104 ms |
| Későbbi álló ablak képkockaközének p95-e | 966 ms | 22 ms |
| Bejárás képkockaközének p95-e | 882 ms | 70 ms |

A kötegelt futásban hét textúra érkezett a közös frissítésben. A
későbbi álló ablakban egyetlen 50 ms-os képkockaköz sem volt, mozgáskor
22 ilyen szünet maradt. Változatonként egy hardveres asztali Chrome-futás
készült mobil méretű nézetben. A telefonos ellenőrzés külön lépés.

## Az optimalizálási kör visszamérése

### Együttes fejlesztői kapcsolók

Indulhat a visszamérés a már elkészült javításokkal és a kísérleti
kapcsolókkal. Két összevetés kell ugyanazon a beállításon és útvonalon:

1. Rögzített korábbi commit → jelenlegi commit, minden kísérleti kapcsoló
   kikapcsolva. A pályaadatokat és a megosztott assetek revízióit rögzítsük.
   A korábbi viewport-összevetés hivatkozási pontja `60141d3`.
2. Jelenlegi commit, kapcsolók kikapcsolva → ugyanaz a commit, kapcsolók
   bekapcsolva. Ez adja a fejlesztői kísérletek együttes hatását.

Az együttes próba kapcsolói:

```text
crateInstances=1&grassInstances=1&earlyGrassLod=1&smokeDistanceLod=1&fireSmokeDistanceLod=1&snowDistanceLod=1
```

A terhelést legalább két rögzített jelenet adja. A raktárban az ismételt
ládák az instancinget terhelik. A Fantasy jelenetben egyszerre legyen
sűrű fű, havazás, önálló füst és füstölő tűz. A láng mindkét változatban
maradjon látható. Az önálló füst ritkítása a tűz füstjét is lefedi, ezért
a külön tűzfüstkapcsoló hatását csak elkülönített futásból lehet kiolvasni.
A füves és ládás instancinghez a tükröződést ki kell kapcsolni.

Az indulást, a bemelegedett álló nézetet és a bejárást külön mérjük.
Jelenetenként váltakozó ABBA sorrend, azonos Chrome, GPU, seed, felbontás
és bejárás. Rögzítendő a képkockaköz p50/p95, az 50 ms fölötti szünetek
száma, a viewport CPU- és GPU-ideje, a draw call és a háromszögszám.
A fű LOD-váltását és a részecskék láthatóságát mozgás közben is
ellenőrizzük. A kiadási alapbeállítás döntéséhez a mobilos eredmény is kell.

### Ház melletti tócsa a „Temető és erdő” pályán

Rögzített nézőpontból és rövid, azonos útvonalon mérjük a **Ki**,
**Cubemap** és **Cubemap + SSR** módot. Az első felvétel és szűrés
tüskéit külön jegyezzük fel a már kész cubemap mellett futó képkockáktól.
Számoljuk az újrafelvételeket, és külön mérjük az SSR szín- és
mélység-előmenetét. Mobilon a képkockaköz mellett a WebGL-környezet
elvesztését is jegyezzük fel.

A meglévő `roomCaptureHeight=eye` félblokkos magasság legyen az első
vizuális összevetés. Ha a vízszintes távolság miatt továbbra is pontatlan
a tükörkép, nyílt terepen próbáljunk egy félblokkos felvételi pontot
a tócsa közelében, közös cubemappel az egymáshoz közeli tócsákhoz.
Mérjük meg, változik-e a felvételek száma és a képkockaidő.

### Későbbi célzott vizsgálatok

Az NPC-próba nyitott kérdése, hogy mennyit tesz hozzá a teljes App
frissítése az aktív NPC-k okozta tüskékhez. A szimuláció változatlan
futtatása mellett külön mérhető a React-értesítés ritkítása. A közeli
NPC-k térbeli indexét és a relief előállításának leválasztását akkor
vegyük elő, ha az új visszamérés ezeken az útvonalakon mutat számottevő
költséget.

### Lezáró alapmérés fejlesztői kapcsolók nélkül

A `node scripts/performance-viewport-ab.mjs 60141d3` ABBA kör a
`7878a09` állapottal ismét lefutott hardveres Chrome-ban, RX 580-on.
A mérőszkript a korábbi render- és alkalmazásfájlokat helyettesíti;
a 48×48-as tesztpálya és az erőforrások közösek.

| Mutató | Korábbi | Jelenlegi |
| --- | ---: | ---: |
| Propmozgatás, első friss kép p50 | 147,0–149,6 ms | 98,7–99,5 ms |
| Lámpaszín, első friss kép p50 | 89,2–92,0 ms | 74,5–76,6 ms |
| Bejárás, viewport CPU p50 | 8,1–8,9 ms | 7,5 ms |
| Bejárás, képkockaköz p95 | 70,2–71,4 ms | 70,4–70,6 ms |

A próbában a szerkesztési visszajelzés ideje csökkent. A bejárás
képkockaközének p95-e hasonló maradt. A mérés tükröződés nélküli,
asztali környezetben készült.

### Fejlesztői kapcsolók együtt

A `--combined-crates` és `--combined-fantasy` mód ABBA
sorrendben futtatja a raktárat és a füves pályát havazással,
24 tűz- és 24 önálló füstforrással. Hardveres Chrome, RX 580,
800×630, kikapcsolt tükröződés, azonos billentyűs bejárás.

| Mutató | Kapcsolók ki | Kapcsolók be |
| --- | ---: | ---: |
| Raktár, draw call az útvonal végén | 394–398 | 222 |
| Raktár, viewport CPU p50 | 8,6–8,7 ms | 7,7–8,1 ms |
| Raktár, képkockaköz p95 | 88,2–88,4 ms | 72,5–88,8 ms |
| Fantasy, füstpamacs az útvonal végén | 123 | 83–84 |
| Fantasy, háromszög az útvonal végén | 209 924 | 260 994–260 998 |
| Fantasy, GPU-idő p95 | 29,35–30,09 ms | 26,97–27,05 ms |
| Fantasy, képkockaköz p95 | 141,4–157,9 ms | 159,1–161,5 ms |

A képkockaköz mediánja mind a nyolc futásban 18,0–18,1 ms.
A raktárban csökkent a CPU-idő, de a képkockaköz p95 nyeresége
nem ismétlődött meg. Fantasyban csökkent a GPU p95 és nőtt a teljes
képkockaköz p95. A mért csomag egyelőre fejlesztői kapcsolókon marad.
Ez a kör a bejárást mérte. Mozgás közbeni vizuális és telefonos
ellenőrzés külön szükséges az alapbeállítás módosításához.

## Példányosítás újramérése nem frame-limitált Chrome-ban (2026-12-09)

`panel-reorg` ág, Vite dev, Chrome `--disable-gpu-vsync --disable-frame-rate-limit`, RX 580, 1920×1080, dpr 1, High,
tükröződés ki, `play=off`, a fantasy felület elrejtve. Betöltésenként új böngésző, 38 s várakozás, pályánként négy
álló nézőpont (3,5 s várakozás, 6 s minta). A = alap, B = `grassInstances=1` (minden statikus prop) vagy
`crateInstances=1` (csak láda). Az értékek a JS-idő mediánja (ms) / FPS, irányonként a futások átlaga.

| Pálya, sorrend | Irány | A | B | Draw call A → B |
|---|---|---|---|---|
| Temető és erdő (32×32), A-A + ABBAABBA | N | 6,95 / 133 | 5,95 / 153 | 578 → 172 |
| | E | 6,48 / 141 | 5,52 / 163 | 530 → 171 |
| | S | 7,40 / 125 | 5,90 / 154 | 631 → 185 |
| | W | 6,42 / 142 | 5,27 / 173 | 517 → 169 |
| grass-instancing-test, ABBA | N | 4,65 / 194 | 3,85 / 235 | 506 → 406 |
| | E | 4,85 / 187 | 4,05 / 225 | 508 → 412 |
| | S | 4,45 / 206 | 3,65 / 247 | 474 → 376 |
| | W | 5,10 / 179 | 4,45 / 208 | 503 → 407 |
| instancing-test (425 láda), ABBA | N | 8,15 / 117 | 4,80 / 192 | 1098 → 457 |
| | E | 8,35 / 114 | 5,45 / 170 | 1100 → 448 |
| | S | 7,30 / 130 | 4,15 / 222 | 1065 → 424 |
| | W | 8,55 / 112 | 5,60 / 167 | 1093 → 449 |

A háromszögszám a két változatban lényegében azonos. A Temetőn minden B-futás gyorsabb volt minden A-futásnál mind a
négy irányban. Az A-A pár első, hideg betöltése kiugrott (7,70 ms, a második 6,60), ezért a „2× A-A szórás” szabály
ezzel az első mintával nem teljesülne; a többi A-futás 6,2–6,8 ms (E) körüli szűk sávban volt.
A korábbi „nincs nyereség” eredmény vsync-kötött mérésből jött. A példányosítás működését (kijelölés, szerkesztés,
mozgó propok, látvány) ez a mérés nem ellenőrizte.

### Ritkítási / LOD kísérletek nem frame-limitált Chrome-ban (2026-12-09)

`scripts/performance-viewport-ab.mjs` `--snow`, `--smoke`, `--fire-smoke-lod`, `--grass-lod`, a két limit nélküli
Chrome-kapcsolóval, ABBA, RX 580. Értékek: ms, medián / p95, a két-két futás átlaga.

| Kísérlet | Képkocka alap → próba | GPU alap → próba |
|---|---|---|
| `snowDistanceLod` | 3,20/9,0 → 3,20/9,85 | 0,60/0,73 → 0,61/0,73 |
| `smokeDistanceLod` | 3,45/58,8 → 3,80/64,9 | 1,31/2,57 → 1,32/3,08 |
| `fireSmokeDistanceLod` | 3,55/7,15 → 3,55/7,10 | 0,75/1,15 → 0,73/1,09 |
| `earlyGrassLod` | 2,50/6,45 → 2,50/5,55 | 0,31/0,61 → 0,28/0,52 |

Egyik sem ad érdemi nyereséget. A fűpróba nézete sötét és kevés füvet mutat, az eredménye ezért gyenge bizonyíték.
