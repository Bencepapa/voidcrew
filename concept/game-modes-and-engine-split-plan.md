# Játékmódok és a motor szétválasztása: terv

Állapot: javaslat, 2026-12-09. Csak terv, kódot nem módosít. A kilenc játékötlet illeszkedését, a szobás generált pályák világítását, az új játék hozzáadását a két meglévő érintése nélkül, illetve a repó-stratégiát rögzíti.

Jelölés a dokumentumban:

- **[K]**: a kódban ellenőrizve (fájl és függvény megadva).
- **[F]**: feltételezés vagy becslés, nem mértük. Mérés vagy kódolvasás dönti el.
- **ellenőrizendő**: konkrét nyitott pont, amelyet az adott fázis első lépése tisztáz.

Kapcsolódó tervek: [Teljesítmény és bővíthetőség](scalability-and-development-plan.md), [Render-perf dosszié](render-perf-dossier.md), [Fényprobe-ok](light-probes-and-prism-notes.md), [Beépített assetek](builtin-assets-shared-plan.md), [RPG ruleset](rpg-ruleset-integration-plan.md), [Teljesítmény-alapmérés](performance-baseline.md).

## 1. Összefoglaló és ajánlás

| # | Ötlet | Illeszkedés | Ráfordítás | Hol fusson |
| ---: | --- | --- | :---: | --- |
| 1 | Ládatologatós logikai játék (4.) | jó: rács, karok, ajtók, nyomólapok megvannak | S–M | motoron belül, új mód |
| 2 | FPS lövöldözős / feladatmegoldós (1.) | jó: szabad mozgás, valós idejű harc, célzás megvan | S–M | motoron belül |
| 3 | Belső nézetes point and click node-okkal (3.) | jó: a rácsmozgás (cella + irány) maga is node | M | motoron belül, új mód |
| 4 | Rögzített kamerás kaland két szereplővel (2.) | közepes: nincs útkeresés, a csapat egy test | M–L | motoron belül, új mód |
| 5 | Szobás körökre osztott crawler (7.) | közepes: nincs generátor, nincs körrendszer | L | motoron belül, új mód |
| 6 | Valós idejű dual-stick crawler (8.) | közepes: a 7. alapjaira épül | L | motoron belül (a 7. után) |
| 7 | Körökre osztott túlélő (6.) | közepes: a 7. körrendszerére épül | L | motoron belül (a 7. után) |
| 8 | Absztrakt logikai játék (5.) | gyenge: a pályamodellből semmi sem kell | M | külön vékony jelenetfuttató |
| 9 | Végtelen út, konvojvédelem (9.) | gyenge: a véges rács és a sütés ellene dolgozik | L | külön futtatókörnyezet |

Ajánlás: először a **prop-ütközőalak** (kis, minden játéknak jó), utána a **mód-regiszter és a playground világ** egy ládatologatós kísérlettel. Ez kikényszeríti a szükséges általánosításokat (`WorldId`, tartalombetöltés, kamera), de a sci-fi és a fantasy kódútját nem érinti. A szobás crawler (7.) a legnagyobb értékű következő lépés: generátort, olcsó világítási módot, szobakamerát és körrendszert ad, és ezekből a 6. és a 8. is épül.

Az előző elemzéshez képest javítottam: a csapat **egy test** (`src/game/party.ts`, `MAX_PARTY = 4`, közös póz) [K]. Játékbeli undo nincs, csak szerkesztői [K]. Járó útkeresés (A*/BFS) nincs [K]. A gyors első sütés (a „b” változat) **már létezik** [K]. A Supabase `void_maps` tábla SQL-ből zárja a világ értékét [K].

## 2. A motor jelenlegi képességei és korlátai

### 2.1 Ami megvan

| Terület | Mi van | Hol [K] |
| --- | --- | --- |
| Pálya | Rácsos `MapFile`: cellák, padló- és plafonmagasság, ajtók, liftek, létrák, hidak, ablakok, propok, fények, aktorok, kijáratok | `src/game/mapFormat.ts` (`parseMap`), `src/game/types.ts` |
| Mozgás | Rácsmozgás és szabad mozgás körütközéssel, lépcsőfok, esés, létra | `src/game/freeMovement.ts` (`stepFreePose`), `useFreeMovement.ts` |
| Interakció | Karok, gombok, nyomólapok, csapdacellák, nyílrések, glifák; zárak és kódok | `props.ts` (`lever1`, `plate1`, `trapcell1` ...), `operables.ts`, `useOperables.ts`, `useLocks.ts`, `propLocks.ts` |
| Pályák közti átjárás | Kijáratok, lépcső- és liftátmenet sötétítéssel | `mapLinks.ts`, `useGameState.ts` (`MapTransit`, `LiftRide`), `frameLoop.ts` |
| Történet | Twee-alapú történet, párbeszéd, boltok, triggerek | `src/game/story/`, `src/story/`, `dialogue.ts`, `shop.ts` |
| Tárgyak | Készlet, tárgyfelvétel, zsákmány, konténerek, alkimista mozsarak | `inventory.ts`, `items.ts`, `itemsLoot.ts`, `workshop.ts` |
| Csapat | Legfeljebb négy tag, egy testként mozog | `party.ts`, `crew.ts` |
| Harc | Valós idejű, cooldown alapú; célzás testrészre; ébresztés riasztásra (`ActorWake`) | `actors.ts`, `combatAiming.ts`, `types.ts` (`ActorWake`) |
| Véletlen | Seed-alapú pályavariáció (hangulat, esélyek), hajóterv | `variation.ts` (`variantOf`), `shipPlan.ts`, `roll.ts`, `levelRestart.ts` (`levelScope`) |
| Render | Sütött fényrács, 8 dinamikus fényhely, cellás láthatósági culling, utófeldolgozás, színlook | `bakeRuntime.ts`, `lightPool.ts` (`LIGHT_POOL_SIZE = 8` a `lighting.ts`-ben), `sightView.ts`, `postPipeline.ts` |
| Kamera | Belső nézet; felülnézet (szerkesztéshez: magasság, dőlés, irány) | `camera.ts`, `topdownControls.ts`, `sightView.ts` (`TopdownState`) |
| Szobák | A tükröződéshez már van szobafelismerés (2×2-es négyzetek, folyosók leválasztása) | `reflectionRooms.ts` (`reflectionRooms`), `reflectionCorridors.ts` |
| Szerkesztő, tár | Beépített pályaszerkesztő, Supabase közös tár világmappákkal, kiadás ZIP | `src/editor/`, `scripts/pack-world.ts`, `scripts/pull-shared.ts` |

### 2.2 Ismert korlátok

**Ütközés [K].** A `cellBoxes` (`freeMovement.ts`) a propok lábnyomát a `propBoxes`-tól kapja (`props.ts`). Ez a `placeProp` (`propPlacement.ts`) `reachX/reachZ` értéke: a megjelenítési `size` hossza és mélysége az elforgatással, a `scale`-lel szorozva. Külön ütközőalak nincs. Egy `cross` fa (`tree1`, `size: [1, 1.33, 1]`) így az egész cellát lezárja, egy `billboard` fenyő 0,9 × 0,3-as dobozt kap. A billboard a kamera felé fordul, a doboz viszont nem. `PLAYER_RADIUS = 0.2`. Két szomszédos fa között ezért gyakran nem lehet átmenni. A `propBoxes` minden hívásnál a teljes `map.props` listát szűri. A `propBlocks` már a cellaindexet (`propsAtCell`) használja.

**Fénysütés [K].** Az egész pályát egyben süti egy workerben. A cache csak memóriában él, oldalbetöltésenként nem marad meg. Részletek a 4. szakaszban.

**Körrendszer [K].** Nincs. A harc valós idejű cooldownokkal megy (`attackCooldownMs`, `alertMs` az `actors.ts`-ben). A külső RPG-mag (`rpg_ruleset_editor`) integrációja csak terv, a `package.json`-ban nincs ilyen függőség.

**Hard-kódolt világok [K].** `WorldId = "scifi" | "fantasy"` (`worlds.ts`), a `worldOfMap` alapértéke `"scifi"`. Az `assetWorld` névelőtagok és egy `FANTASY_ASSETS` lista alapján dönt. Az `isSharedPropId` regexe `(scifi|fantasy)_prop_`. A `map.ts` a `VITE_WORLD` szerint választ globot. A `party.ts` `allKnownCrew` a két világot fűzi össze. Az SQL-ben (`supabase/shared-editor.sql`) `check (world in ('scifi','fantasy'))` szerepel. Tesztek és JSON nélkül **82 fájl, 299 sor** hivatkozik `"scifi"`/`"fantasy"`/`WorldId`-ra [K, PowerShell-számolás], tesztekkel és JSON-nal 105 fájl.

**Útkeresés [K].** Az aktorok őrjáratot járnak, illetve látás alapján követnek (`actors.ts`). Kattintásos mozgáshoz útkeresés kell.

**Csapat [K].** A csapat egy póz. Két, egymástól függetlenül álló szereplő (2. ötlet) új állapotmodellt kíván.

**Eager tartalombetöltés [K].** A `map.ts`, a `props.ts` (`src/props/*.json`) és a `commonRepo.ts` (párbeszéd, bolt, történet) `import.meta.glob(..., { eager: true })`-t használ. A tartalom a modul betöltésekor bekerül.

## 3. A kilenc ötlet

| Ötlet | Ami megvan | Ami hiányzik | Méret | Kockázat |
| --- | --- | --- | :---: | --- |
| 1. FPS | szabad mozgás, célzás, valós idejű harc, ajtók, karok | ütközőalak, fegyverkezelés (lőszer, újratöltés), ugrás/guggolás finomítás | S–M | a prop-ütközés javítása régi pályák átjárhatóságát is változtatja |
| 2. Fix kamerás kaland | párbeszéd, tárgyak, mozsaras kombinálás, zárak | kamerarig, kattintásos mozgás útkereséssel, két külön test, tárgy-tárgy kombináció | M–L | a „csapat egy test” mélyen be van építve (`useGameState.ts`) |
| 3. Node-os point and click | rácsmozgás cella + iránnyal, kattintásos interakció (`pointerInput.ts`), átmenetek | node-gráf (engedélyezett cella/irány párok), nyilak, ajtóra kattintás = lépés | M | kevés; a node a mai pozíció részhalmaza |
| 4. Ládatologatás | rács, karok, nyomólapok, ajtók, `levelRestart` | tolható láda állapota, játékbeli undo, felülnézeti játékkamera | S–M | kevés |
| 5. Absztrakt logikai | hang, részecskék, utófeldolgozás | minden játékszabály; a pálya, a sütés, az aktorok fölöslegesek | M | ha a GameViewportba erőltetjük, a teljes jelenetépítést viszi |
| 6. Körös túlélő | aktorok, zsákmány, variáció | körrendszer, lassítás/státusz, menekülés kijáraton, nyomás (idő/hullám) | L | a 7. körrendszerére vár |
| 7. Szobás körös crawler | ajtók, zárak, aktorok, ébresztés, boltok, lépcső | generátor, szobakamera, olcsó világítás, körrendszer, boss-ajtózárás | L | betöltési idő (4. szakasz), sok cella |
| 8. Valós idejű dual-stick | felülnézet, valós idejű harc, követés | lövedékek nagy számban, aktorok szobák közti követése, ikerkaros bemenet | L | aktorszám és lövedékszám perf, a renderelő objektumonkénti CPU-költsége (dosszié) |
| 9. Végtelen út | prop-modellek, anyagok, hang | görgetett talaj, prop-pool, konvoj- és kártyalogika | L | a véges rács, a teljes pályás sütés és a `structureKey` szerinti újraépítés ellene dolgozik |

Röviden ötletenként:

1. **FPS.** A mai motor természetes kiterjesztése. A fő akadály az ütközés (2.2), ez az 1. fázis. A fegyverek a meglévő célzásra (`combatAiming.ts`) és sebzésre épülnek.
2. **Fix kamerás kaland.** A kamera egy szobához rögzített rig, amely a szereplő után fordulhat. Ugyanaz a rig kell, mint a 7. szobakamerájához, ezért a kettőt közösen érdemes építeni. A két szereplőhöz a `useGameState` pózát szereplőnként kell tárolni. Ez a nagyobb munka, nem a kamera.
3. **Node-os point and click.** A rácsmozgás már Dungeon Master-szerű, a „node” egy cella és egy irány. Egy pályánkénti node-lista (engedélyezett nézőpontok és a köztük lévő nyilak) plusz a meglévő átmenet-animáció (`frameLoop.ts`, `easeOutQuad`) elég. Jó, olcsó első „kalandos” mód.
4. **Ládatologatás.** Kicsi, jól lezárható szabályrendszer. Kikényszeríti a mód-regisztert, és kevés motorrészt érint. Ezért ez legyen az első kísérleti játék.
5. **Absztrakt logikai.** A motorból csak a háttérjelenet (egy statikus pálya), a hang (`src/audio/`), a részecskék és a `postPipeline` kell. **Külön vékony jelenetfuttatót** javaslok (renderer + egy kész háttér + saját játékállapot), nem GameViewport-módot. Indok: a GameViewport jelenetépítése (sütés, culling, aktorok, szerkesztő) egy match3-nál csak költség.
6. **Körös túlélő.** A 7. körrendszere és generátora kell hozzá. A „túlerő elől menekülés” a meglévő kijáratokkal és pályaváltással megoldható.
7. **Szobás crawler.** Részletesen a 4. szakaszban.
8. **Dual-stick.** **Nem kell új motor.** A felülnézet, a szabad mozgás, a követés megvan. A kockázat a sok egyszerre mozgó aktor és lövedék. A dosszié szerint a propok objektumonkénti CPU-költsége már most ~6 ms/képkocka. Sok aktorhoz instancing kell [F]. A 7. után, annak szobakamerájával érdemes nekiállni.
9. **Végtelen út.** **Külön futtatókörnyezet** javasolt. Két lehetőség:
   - a kamera halad, és időnként visszaugrik („floating origin”: minden objektumot eltolunk);
   - a kamera áll, a talaj textúrája UV-görgetéssel mozog, a propok poolból jönnek és mennek.

   A második egyszerűbb, és nincs pontossági gond. Float32-ben 10⁴–10⁵ egységnél a shaderek remegése várható [F]. A mai rendszer a véges pályára süt, és a pálya változásakor újraépít, ezért a GameViewporton belül egyik változat sem természetes. A közös rész a prop-modellek (`propModels.ts`), az anyagok és a hang.

## 4. Szobás pályák és a világítás

A felhasználó bemenete az 5–7. (szobás, generált) játékokhoz:

- a pálya 64×64 vagy 128×128 cellás, és minden szobát tartalmaz;
- betöltéskor generáljuk (kincs, lény, fény), és a betöltés legfeljebb 10 s lehet;
- egy képernyőn egy szoba látszik, a szoba a képernyőhöz méretezett, a többi le van takarva vagy sötét;
- a kamera szobáról szobára átsuhan.

### 4.1 Mibe kerül most a sütés, és mitől függ [K]

Útvonal:

- `bakeRuntime.ts` `bake()` → `bakeInputs()` (beállítások és cache-kulcs).
- `new Worker(lightBake.worker.ts)`: minden sütés új workert indít.
- `computeLightBake` (`lightBakeJob.ts`) → `bakeLightGrid` (`lightGrid.ts`), legfeljebb háromszor:
  - fő rács;
  - külön ambient rács, ha a pálya `lightGridAmbient`-et kér;
  - cube módú tükröződési rács, ha a `probeReflections` be van kapcsolva (alapból ki: `settings.ts`).
- `packLightGrid` (half float) → `setLightGrid`.
- Tartalék: ha a worker nem indul vagy hibázik, ugyanez fut a főszálon (`profTask("lightBakeFallback")`).
- A napsugarakat (`sunBeamsOf`) a `bake()` a kérés előtt **a főszálon** számolja, ha van égbolt és égre nyíló lyuk.

Indulás (`start()`): ha a `lightGridQuickDensity` (alapból 1) kisebb a végleges sűrűségnél (alapból 3), a jelenet csak a **durva sütést várja meg** (`track(rough)`). A végleges sütés a háttérben követi, és lecseréli. A gyors-majd-finom stratégia (b) tehát már megvan.

Cache: `bakeCache` (`sceneCache.ts`), legfeljebb 4 elemű LRU, csak memóriában. A kulcs (`bakeCacheKey`, `lightBakeCache.ts`) JSON-string: méret, cellák, magasságok, égmaszk, propok, hidak, közös proptípusok, fények, beállítások, plusz `LIGHT_BAKE_VERSION = 2`. Új oldalbetöltés mindig újrasüt. Nagy pályán a kulcs összefűzése sem ingyenes [F].

Sűrűség (`lightGridDensity.ts`):

- `perCell` minta cellánként vízszintesen;
- `samplesPerHeight = clamp(perCell, 4, 16)` falmagasságonként;
- 12 felett a `gridPerCell` csökkenti a sűrűséget, ha 8 millió mintánál vagy 2048 keresztmintánál több lenne.

A költség tagjai (`bakeLightGrid`):

| Tag | Mitől függ | Megjegyzés |
| --- | --- | --- |
| Érvényes minták | nx·nz·ny | olcsó |
| Égbolt (`createSkyBake`, `skyBake.ts`) | **minden minta** × (1 zenit + ≤4 villám + 1 nap + 12 kupola-irány, gyorsnál 8) × sugármenetelés | csak ha van égbolt és égre nyíló felület; [F] a szabadtéri pályákon ez a fő költség |
| Fények | fényenként (2·range·perCell)² × (2·range/falmagasság·perHeight) minta × `clearLine` menetelés (`MARCH_STEP = 0.12`, `bakeOcclusion.ts`) | directional módban két menet; a villódzó fények (`light.effect`) kimaradnak; alap hatótáv `2.4 + extra·1.2` (`lights.ts`) |
| Visszaverődés (`bounceLight`) | cellánként, `BOUNCE_STEPS = 6` | olcsó |
| Kitöltés a legközelebbi mintából | minden minta | lineáris |
| Csomagolás | minta × lap × 4 half float | lineáris |
| Ambient / tükröződési rács | +1 vagy +2 teljes `bakeLightGrid` | csak ha a pálya vagy a beállítás kéri |

Durva becslés [F]: egy 2,4-es hatótávú fény ~17×17×13 mintát érint, mintánként legfeljebb ~20 lépéssel, két menetben. Ez ~10⁵ lépés fényenként, 300 fény ~3·10⁷ lépés. Ez a workerben inkább 1 s alatti, mint fölötti. A naplókban látott ~6 s (6,5 s-ból) forrását ezért **ellenőrizni kell**. A `tick()` fázisai elválasztják: „light worker startup and request”, „light grid computation”, „light grid packing”, „light grid texture setup”. A gyanú [F]: szabadtéri pályán az égbolt-sütés, és/vagy a durva sütés mellett a pályaépítés más része.

### 4.2 Belefér-e a 64×64 / 128×128 a 10 s-ba?

Feltevések: egy falmagasság (padló 0, plafon 1), `perCell = 3`, így `roomLayers = 1·4 + 1 = 5`.

| | 64×64 | 128×128 |
| --- | ---: | ---: |
| Minták (3/cella) | 192·192·5 ≈ 184 ezer | 384·384·5 ≈ 737 ezer |
| Minták durva sütésnél (1/cella; az y legalább 4/falmagasság) | 64·64·5 ≈ 20 ezer | 128·128·5 ≈ 82 ezer |
| Sütés közbeni Float32 adat (3 lap) [F] | ~6,6 MB | ~26,5 MB |
| GPU-rács (3 RGBA half textúra) [F] | ~4,4 MB | ~17,7 MB |
| Fények (szobánként ~3, szobaszám ~25 / ~100) [F] | ~75 | ~300 |
| Égbolt nélküli durva sütés [F] | < 0,5 s | ~0,5–1 s |
| Égbolt nélküli végleges sütés [F] | ~0,5–1 s | ~1–3 s |
| Égbolttal (szabadtéri) [F] | több s | könnyen tíz s fölött, „tens of seconds on a big map” (`lightBakeCache.ts` megjegyzése) |

Következtetés [F]: **zárt (égbolt nélküli) dungeonnál** a mai sütés a durva-előbb stratégiával valószínűleg belefér a 10 s-ba 128×128-on is. **Égbolttal nem.** A nagyobb ismeretlen a jelenetépítés: cellánként padló, plafon és falfelületek, 128×128-on nagyságrendileg 20–40 ezer objektum [F]. A dosszié szerint a renderelés költségét az objektumszám viszi. Ezt a 3. fázis első mérésének kell eldöntenie. **64×64-gyel érdemes kezdeni**, a 128×128 csak mérés után jöjjön.

### 4.3 A négy világítási változat

| Változat | Betöltési hatás | Minőség | Kockázat | Módosítandó kód |
| --- | --- | --- | --- | --- |
| (a) Szobánkénti, lusta sütés (belépett + szomszédos szobák) | csak a kezdőszoba sütése vár, ~0,1–0,3 s [F] | teljes | közepes: varratok a szobahatáron, nyitott ajtón átszűrődő fény, visszaverődés a szobák között | `bakeLightGrid`: régió-paraméter (cellatéglalap), a fénylista szűrése a régióra + hatótávra; a magasság-tartomány (`lo/hi`) globális marad; `setLightGrid`: részleges feltöltés (a three.js `Data3DTexture` részfrissítése **ellenőrizendő** a használt verzióban, különben teljes újrafeltöltés); a cache-kulcs szobánként |
| (b) Durva előbb, finom a háttérben | már működik (`start()`, `shouldBakeQuickFirst`) | átmenetileg durva | alacsony; az égbolt költségét nem oldja meg | semmi; legfeljebb módonként `lightGridQuickDensity` és égbolt-tiltás |
| (c) Sütés nélküli, olcsó világítás | nulla sütés | laposabb, nincs szórt fény | alacsony; a 8 fényhely (`LIGHT_POOL_SIZE`) szobánként elég [F] | mód- vagy pályaszintű `lighting: "dynamic"` kapcsoló: a `bakeRuntime.start` kihagyása (ma feltétel nélkül fut, `GameViewport.tsx`); `lightGrid.scale = 0` (mint `bakedLights: false`, `frameLoop.ts`); ambient alapszín; a pályafények a fénypool forrásai lesznek (`poolSources`) |
| (d) Előre sütött sablonszobák | nulla sütés betöltéskor | teljes (sablonon belül) | közepes–magas: sablon-eszközök, forgatás, verziózás | a sablon rácsadata egész cellás eltolással másolható a globális rácsba, ha (1) azonos a `perCell`, (2) azonos a padló/plafon tartomány, (3) forgatásnál a directional irányvektor, cube módnál a lapok permutálódnak; a fény csak a sablonon belül számít; tárolás asset-ként a `builtinLedger`-rel együtt verziózva |

Ajánlás:

1. A prototípusokhoz **(c) + (b)**. (c) azonnal megoldja a betöltési időt, és a „csak egy szoba látszik” elrendezésben a 8 dinamikus fény elég.
2. Ha a minőség kell, **(a)**. A régiós sütés API-ja a későbbi (d) alapja is: egy sablon sütése = egy régió sütése egy üres keretben.
3. **(d)** csak akkor, ha a generátor eleve kézzel rajzolt sablonszobákból dolgozik. Ez játéktervezésileg is jó lehet: a szobák a szerkesztőben készülnek.

Szobánkénti méret (d)-nél: 12×12 cellás szoba, 3/cella, 5 réteg ≈ 6500 minta × 3 lap × 8 bájt ≈ 155 KB [F].

### 4.4 A szoba letakarása

| Módszer | Hogyan | Hol [K] | Megjegyzés |
| --- | --- | --- | --- |
| Láthatósági felülírás | a `updateSight` a `visibleCells` helyett a jelenlegi szoba celláit adja (plusz ajtócellák és a falgyűrű) | `sightView.ts` `updateSight`; a culling (`applySight`) cellánként rejti az objektumokat | a legolcsóbb, a meglévő culling végzi; a `CULL_MAX_SIZE`-nál (1,3) nagyobb objektumok mindig látszanak, ezt a szobamódban szűkíteni kell |
| Fények | a fénypool csak látott cellák közelében választ (`litNear(l.cell, sightCells)`) | `lightPool.ts` | a felülírt látással a szobán kívüli fények maguktól kiesnek; a rangsor a kamera előre-irányát használja, felülnézetnél ezt át kell állítani [F] |
| Próbák nullázása | 2D szobamaszk-textúra (mint a `createLightReach`), amely a rács fényét a szobán kívül 0-ra szorozza | `lightGrid.ts` `useLightGrid` shader | csak akkor kell, ha a szomszéd szoba geometriája látszik (ajtónyílás); egyébként a culling miatt nincs mit sötétíteni |
| Fekete háttér, köd | `scene.background` fekete, a köd (`fog.ts`) a szobahatárra hangolva | `fog.ts` | ajtónyílásban „fekete függöny” helyett |
| Kamera-kivágás | a kamera a szoba határaira illesztve (`verticalFov` segít), szükség esetén scissor | `camera.ts` | a nem téglalap alakú szobáknál maszk is kell |
| Átmenet | a meglévő sötétítő lap (`fadeLevelRef`, `TRANSIT_FADE_IN_S`) | `frameLoop.ts` | szobaváltáskor rövid sötétítés is lehet, nem csak suhanás |

A szobahatárokat a generátor adja meg, mert tudja, melyik cella melyik szobáé. Kézi pályán a `reflectionRooms` felismerése használható [K].

### 4.5 A kamera átsuhanása

Ma a belső nézet kamerája a `frameLoop.ts`-ben lépésenként `easeOutQuad`-dal interpolál a `CamTarget`-ek (`camera.ts`) között. A felülnézetnek saját állapota van (`TopdownState`: x, z, h, dőlés, irány).

Javaslat: új `roomCamera.ts`. A rig: a szoba középpontja, a magasság a szoba befoglaló téglalapjából és a látószögből, fix dőlés. A `frameLoop` szobamódban ezt használja a belső nézet helyett. Szobaváltáskor 0,4–0,6 s `smoothstep` a két rig között. Az átmenet alatt a láthatósági halmaz a két szoba uniója, a végén csak az újé. A 2. ötlet (fix kamera, utánafordulás) ugyanez a rig, egy plusz irányszabállyal.

### 4.6 A pálya generálása

A generátor **`MapFile`-t állít elő**. A `parseMap` és minden további lépés ugyanaz, mint kézi pályánál, így a szerkesztő meg tudja nyitni, és a validátor ellenőrizni tudja.

1. **Seed:** a meglévő `roll(string)` (`roll.ts`) mintájára determinisztikus. A seed már az URL része lehet (`?seed`, a `switchWorld` törli), a `useGameState` megkapja [K].
2. **Szobarács:** 64×64-on 5×5 hely 12×12-es cellákkal (falakkal együtt), 128×128-on kb. 10×10. A szoba mérete a helyen belül véletlen, a képarányhoz igazítva (pl. 10×6 a 16:9-hez).
3. **Összeköttetés:** feszítőfa (véletlen DFS) plusz néhány extra él a hurkokhoz. Minden szobának legfeljebb 4 kijárata van, az oldalfelezőn egy ajtócellával (`doorFits`, `map.ts`).
4. **Kijárat-állapotok:** nyitott; fal (nincs él); rejtett (falnak látszik, kar vagy glifa nyitja; a meglévő operable-ök); zárt kulccsal (`useLocks`, `propLocks`); boss után nyíló (történeti flag vagy trigger).
5. **Tartalom:** a szobatípus a kezdőtől mért mélység szerinti súlyokkal (kincs, csapda, gyógyítás, bolt, ellenség). A boss a legtávolabbi zsákutcában áll, a lefelé vezető lépcső mögötte vagy zárt ajtó mögött.
6. **Fények:** szobánként 1–4 falifáklya (fantasy) vagy panel (sci-fi), a választott világítási mód szerint.
7. **Validáció:** elérhetőségi BFS kulcs–zár sorrenddel (a kulcs a zár előtt elérhető), a lépcső elérhető, nincs elzárt szoba. Utána a meglévő `validateMap` (`src/editor/validate.ts`); 96×96-on ~62 ms [K, `performance-baseline.md`]. Hibánál új seed-ág (seed + próbaszám).
8. **Reprodukálhatóság:** azonos seed és generátorverzió azonos `MapFile`-t ad. Ezt teszt rögzíti (hash).

A generálás és a parse a mérésekből ítélve 64×64-en tíz ms nagyságrendű [F]. A betöltési időt a jelenetépítés és a sütés viszi.

### 4.7 Alvó lények és a körökre osztott harc

Ma az `ActorWake` (`types.ts`, `actorWake` az `actors.ts`-ben) riasztásig várakoztat (pl. kikapcsolt robotok) [K]. Az „alvó” állapot erre ráépíthető: a lény addig nem cselekszik, amíg meg nem támadják, vagy zajt nem hall.

Javasolt állapotgép (új modul, pl. `src/game/turns/combatTurns.ts`):

| Állapot | Belépés | Kilépés |
| --- | --- | --- |
| `explore` | alap, valós idejű mozgás | alvó lény megtámadása, boss-ajtó átlépése, ébren lévő ellenség észrevesz |
| `encounterStart` | a résztvevők összegyűjtése (a szoba lényei), boss esetén az ajtók bezárulnak (operable vagy ajtóállapot) | kezdeményezés dobva |
| `playerTurn` | akciópontok: lépés, támadás, varázslat, tárgy | akciók elfogytak vagy kör vége |
| `enemyTurn` | lényenként AI, sorban, animációval | minden lény lépett |
| `resolve` | státuszhatások, halál, zsákmány | `playerTurn` vagy `encounterEnd` |
| `encounterEnd` | ajtók kinyílnak, valós idő vissza | `explore` vagy `gameOver` |

Feltételek:

- harc közben az aktorok valós idejű frissítése áll (`actors.ts` update);
- a szabályokat (dobás, sebzés) a tervezett RPG-adapter adja (`rpg-ruleset-integration-plan.md`);
- a véletlen seedelt, így a harc reprodukálható;
- a 8. ötlet ugyanezt a szobalogikát használja körök nélkül;
- a 6. ugyanezt a körrendszert használja szoba nélkül.

### 4.8 A pályaméret hatása

| | 64×64 | 128×128 | Forrás |
| --- | ---: | ---: | --- |
| Cellák | 4 096 | 16 384 | |
| Nyitott cellák (~40%) [F] | ~1 600 | ~6 500 | |
| Szerkezeti objektumok (padló, plafon, falfelület) [F] | ~5–10 ezer | ~20–40 ezer | ellenőrizendő: a `structuralTiles.ts`/`structuralWalls.ts` mennyit von össze |
| `validateMap` | ~15–60 ms | ~100+ ms [F] | 48×48: 14,5 ms, 96×96: 61,7 ms [K] |
| Fényrács GPU | ~4 MB | ~18 MB | 4.2 |
| Láthatóság | szobamódban csak a szoba cellái | ugyanaz | `sightView.ts` |

A culling a rajzolást szobára szűkíti, a jelenetfa bejárása és a matrixfrissítés viszont az összes objektumot érinti. A dosszié szerint a `renderer.render` objektumonkénti CPU-költsége a fő tétel. 128×128-on ezért a szobánkénti csoportosítás (egy `Group` szobánként, a nem látott csoport `visible = false`) várhatóan sokat hoz [F].

## 5. Új játék a meglévők érintése nélkül

### 5.1 Mód-regiszter

Javasolt új típusok (javaslat, ma nem léteznek):

```ts
// src/modes/types.ts
export interface GameModeDef {
  id: string;                    // "dungeon" (a mai), "sokoban", "rooms" ...
  world: WorldId;                // melyik világ tartalmát használja
  load: () => Promise<GameModeModule>; // dinamikus import()
}
export interface GameModeModule {
  camera: "firstPerson" | "room" | "topdown";
  movement: "grid" | "free" | "push";
  lighting: "baked" | "dynamic";  // 4.3 (c)
  createRules(host: ModeHost): ModeRules; // akciók, tick, győzelem/vereség
  generateMap?(seed: number): MapFile;    // 4.6
  Hud?: React.LazyExoticComponent<React.ComponentType>;
}
```

- A mai játék a `dungeon` mód. Viselkedése nem változik, csak a regiszteren át indul.
- Build-kapcsoló: `VITE_MODE`, a `VITE_WORLD` mintájára (`LOCKED_WORLD`). A módmodul dinamikus `import()` mögött van, így egy sci-fi vagy fantasy build a kísérleti módok kódját nem tölti be. Vite ezt külön chunkba teszi, és egy literális feltétel mögött ki is hagyhatja.
- A `ModeHost` vékony felület a `useGameState` fölött (póz, ajtók, operable-ök, aktorok, készlet, napló). Nem a hook belsejét adja ki. Az első változata csak azt nyújtsa, amit a ládatologatás kér.

### 5.2 A világ általánosítása

| Ma [K] | Javaslat |
| --- | --- |
| `WorldId = "scifi" \| "fantasy"` | `WorldId = string`, a `WORLDS` regiszter `registerWorld(def)`-fel bővül; az `isWorldId` a regiszterből dolgozik |
| `worldOfMap` alapértéke `"scifi"` | ismeretlen pálya: hiba vagy az aktív világ |
| `assetWorld` előtag + `FANTASY_ASSETS` | a `WorldDef` kapja: `assetPrefixes`, `assets` lista; a `SHARED_ASSETS` közös marad |
| `isSharedPropId` regex `(scifi\|fantasy)` | a regex a regiszter világaiból épül |
| `map.ts` glob a `VITE_WORLD` szerint | a világ csomagja regisztrálja a pályáit (`registerMaps(world, files)`) |
| `party.ts` `allKnownCrew` két világ | a regiszter összes világa |
| SQL: `check (world in ('scifi','fantasy'))` | migráció új értékkel, vagy a playground egyelőre nem publikál (5.3) |
| `scripts/pack-world.ts` `isWorldId` + `WORLD_TITLES` | a regiszterből |

### 5.3 Playground világ

Cél: kísérleti játékok olyan helyen, ahol az új entitások (propok, aktorok, textúrák) nem kerülnek a sci-fi és fantasy asset-parkba.

- Világazonosító: `playground`, saját pályamappa (`src/maps/playground/`), saját `WorldDef`.
- **Beépített assetek** (a `public/` alatt, ~265 MB [K, PowerShell]; a korábbi 191 MB-os szám valószínűleg csak a textúrákra vonatkozott): csak olvasásra, mindkét világéból. Az `assetInWorld` playgroundban mindent kínál, de a playground nem írhatja felül őket („Közzététel” tiltva).
- **Megosztott tár:** a Supabase-ben az asset-útvonalak világmappásak (`${world}/...`, `assetDeletionLogic.ts`, `sharedDefinitions.ts`) [K]. A playground saját `playground/` mappát kapna, a `void_maps`-hoz viszont SQL-migráció kell. Első lépésnek javaslom, hogy a playground **csak helyben** tároljon (a `?shared=none` viselkedése a playground világban alapértelmezett, `autoSharedPolicy.ts`), és csak a második körben kapjon közös tárat.
- **Kódban élő entitások** (pl. egy tolható láda proptípusa): a playground csomagjában, a saját regisztrációjával. A `PROP_TYPES`-ba futásidőben, csak playground módban kerülnek be.

### 5.4 Az assetek szétválasztása

| Réteg | Hol él | Ki írja | Playground látja? |
| --- | --- | --- | --- |
| Beépített (repó) | `public/`, `PROP_TYPES`, `builtinLedger.json` | fejlesztő, `npm run pull:shared` | igen, csak olvasásra |
| Beépített felülírás (közös) | Supabase `builtin/index`, `builtin/<fajta>/<id>/r<n>` | szerkesztő, Közzététel | igen, csak olvasásra |
| Megosztott (világonként) | Supabase `<world>/...`, `void_maps` | szerkesztő | csak a saját világáét; a többit olvasásra, ha kérjük |
| Playground | helyi tár, később `playground/` | bárki a playgroundban | igen |

## 6. Repó-stratégia

| Lépés | Mi | Előny | Hátrány |
| --- | --- | --- | --- |
| A. Egy repó, mód-regiszter | 5. szakasz | gyors, egy CI, egy kiadás | a határokat csak fegyelem védi |
| B. Monorepo (npm workspaces) | `packages/engine` (render, game core, audio, szerkesztő), `packages/world-scifi`, `packages/world-fantasy`, `packages/world-playground`, `apps/voidcrew` (App héj) | a függőség irányát a csomaghatár kényszeríti; a világ csak adat + szabály | sok import átírása, Vite/TS konfiguráció |
| C. Külön repó az engine-re építve | az új repó az engine-t csomagként használja | a sci-fi/fantasy nem tud róla | verziózás, kétirányú frissítés terhe |

A frissítések átvitele a C. lépésnél:

| Mód | Előny | Hátrány |
| --- | --- | --- |
| git submodule | pontos verzió, egyszerű | kényelmetlen munkafolyamat, könnyű elfelejteni frissíteni |
| git subtree | a forrás az új repóban van, visszaküldhető | a történet összekeveredik, ütközések |
| npm csomag (git tag vagy GitHub Packages) | tiszta szemver, `npm update` | kell lib build és `exports`; a `public/` assetek külön kérdés |

Ajánlás: A → B → (szükség esetén) C npm csomaggal. A B-t csak az után érdemes megcsinálni, hogy az A-ban a ládatologatás és egy szobás prototípus már a regiszteren keresztül fut.

**Mit kell előbb refaktorálni:**

1. **Tartalom-regisztráció** az eager globok helyett. Ezek: `map.ts` (pályák), `props.ts` (`src/props/*.json`), `commonRepo.ts` (párbeszéd, bolt, történet), `story/load.ts`, a beépített textúra- és médiaindexek (`builtinTextureIndex.ts`, `builtinMediaIndex.ts`). A `registerMapWorld` már ilyen minta. A világcsomag regisztrál, az engine csak fogad.
2. Nyitott `WorldId` (5.2).
3. Az `App.tsx` (3420 sor) héjának szétválasztása: engine-komponensek és világspecifikus panelek (pl. a fantasy UI).
4. Az i18n világ szerinti bontása: a `src/i18n/en|hu` feature-párok egy része világspecifikus.

**Az assetek a szétválasztás után:**

- A `public/` alatt ~265 MB van. Az engine csomag ne hordozza. Legyen külön `engine-assets` csomag vagy könyvtár, amelyet a build bemásol, vagy egy közös statikus forrás (GitHub Pages vagy a Supabase `builtin/`), verzióval.
- A `builtinLedger.json` kulcsai repóútvonalak (`commonLedgerKey`). Szétválasztás után a ledger ahhoz a csomaghoz tartozik, amelyik az assetet birtokolja. Az `npm run check` ledger-ellenőrzése csomagonként fut.
- A `pull:shared` ma a repó `public/` könyvtárába és a beépített csomagba ír. Szétválasztás után célcsomagot kell kapnia (`--package`), különben rossz helyre szinkronizál.
- A `pack` (`pack-world.ts`) `VITE_WORLD`-del buildel, és a világ közös tartalmát tölti le (`--world`). A világlistát a regiszterből kell vennie.

**Mi törhet el:**

- a Supabase-útvonalak és az RLS/`check`;
- a `localStorage` kulcsok (`voidcrew.world`) és a mentések;
- a service worker cache-e (`public/sw.js`);
- a kiadási ZIP;
- a két világot együtt importáló tesztek (`party.test.ts`, `pickupMode.test.ts`, `footsteps.test.ts` stb.);
- a `tesztsztori` különkezelése az `assetWorld`-ben.

## 7. Ütemterv

### F1. Prop-ütközőalak (S)

- **Cél:** a propok ütközése független legyen a megjelenítési mérettől.
- **Érintett:** `props.ts` (új opcionális `PropType` mező, pl. `collide?: { w: number; d: number } | "none"`; a `propBoxes` használja, alapértékek fajtánként, pl. `cross`/`billboard` fánál csak a törzs); `propPlacement.ts`; `freeMovement.ts`; a `propBoxes` cellaindexre állítása (`propsAtCell`); Asset Manager mező a közös propokhoz (`sharedProps.ts`, `AssetManager.tsx`); tesztek.
- **Elfogadás:**
  - két szomszédos `tree1` között, illetve fa és fal között a játékos szabad mozgással átfér, ha a törzsek között ≥ 0,45 cella szabad;
  - a rácsmozgás (`propBlocks`) változatlan;
  - a meglévő pályák validálása (`scripts/validate-maps.ts`) nem ad új elérhetetlen cellát, illetve az eltérések listáját átnéztük;
  - `npm run check` zöld;
  - böngészős próba a „Temető és erdő” pályán.
- **Függés:** nincs.

### F2. Mód-regiszter, playground világ, ládatologatás (M–L)

- **Cél:** egy új játék fut anélkül, hogy a sci-fi és a fantasy kódútja változna.
- **Érintett:**
  - `worlds.ts` (nyitott `WorldId`, `registerWorld`);
  - `map.ts` (playground glob vagy regisztráció);
  - `main.tsx`/`App.tsx` (mód kiválasztása, `VITE_MODE`);
  - új `src/modes/` (`types.ts`, `dungeon/`, `sokoban/`);
  - `src/maps/playground/`;
  - `autoSharedPolicy.ts` (a playground helyben tárol);
  - a ládatologatáshoz: láda-állapot (cella szerint), tolási szabály, játékbeli undo verem, újrakezdés a `levelRestart` mintájára, felülnézeti játékkamera a `TopdownState` alapján;
  - i18n párok.
- **Elfogadás:**
  - a `VITE_WORLD=fantasy` és `VITE_WORLD=scifi` build mérete legfeljebb ±1%-kal változik, és a `dist`-ben nincs sokoban/playground szöveg (keresés);
  - a sci-fi és a fantasy smoke és a meglévő tesztek zöldek;
  - egy kézi playground-pálya megoldható, az undo és a restart működik;
  - a playground nem ír a Supabase-be.
- **Függés:** F1 ajánlott, nem kötelező.

### F3. Szobamód: kamera, letakarás, dinamikus világítás (M)

- **Cél:** egy kézzel rajzolt, többszobás pálya szobánként látszik, a kamera átsuhan, nincs sütés.
- **Érintett:** új `roomCamera.ts`; `frameLoop.ts` (rigválasztás); `sightView.ts` (láthatósági felülírás); `lightPool.ts` (rangsor felülnézetből); `GameViewport.tsx` (a `bakeRuntime.start` kihagyása `lighting: "dynamic"` esetén); `reflectionRooms.ts` (szobák kézi pályán).
- **Elfogadás:**
  - 64×64-es, 25 szobás tesztpályán a betöltés < 3 s (RX 580, Chrome, a `tick` napló szerint);
  - szobaváltáskor nincs 50 ms-nál hosszabb képkocka;
  - a szomszéd szoba nem látszik;
  - nincs fényszivárgás a falon át;
  - az első mérés rögzíti a 64×64 és 128×128 objektumszámát és jelenetépítési idejét.
- **Függés:** F2.

### F4. Generátor (M–L)

- **Cél:** seedből `MapFile`, 4 kijáratos szobák, zárt/rejtett/boss-ajtók, tartalom, lépcső.
- **Érintett:** új `src/modes/rooms/generate.ts`, `validateGenerated.ts`; `validate.ts` (újrahasznosítás); a seed az URL-ből.
- **Elfogadás:**
  - 1000 seedre minden pálya validálható és bejárható (kulcs a zár előtt);
  - azonos seed azonos hash;
  - a generálás 64×64-en < 200 ms;
  - a generált pálya megnyitható a szerkesztőben.
- **Függés:** F3.

### F5. Körrendszer és alvó lények (L)

- **Cél:** a 4.7 állapotgépe, boss-ajtózárással.
- **Érintett:** új `src/game/turns/`; `actors.ts` (alvás, a frissítés felfüggesztése); `useGameState.ts` (kis kapcsolódási pont); RPG-adapter (az RPG-terv 1–3. lépése).
- **Elfogadás:**
  - seedelt harc ismételhető;
  - nincs dupla sebzés;
  - a boss-ajtó csak a harc végén nyílik;
  - a valós idejű sci-fi/fantasy harc változatlan.
- **Függés:** F4; az RPG-mag audit (`scalability-and-development-plan.md`, A).

### F6. Szobánkénti sütés, utána a sablonok (L)

- **Cél:** a 4.3 (a), később (d).
- **Érintett:** `lightGrid.ts` (`bakeLightGrid` régióval), `lightBakeJob.ts`, `bakeRuntime.ts` (szobasor, prioritás: belépett, majd szomszéd), `bakeInputs.ts`/`lightBakeCache.ts` (szobakulcs), `setLightGrid` (részfeltöltés, ellenőrizendő).
- **Elfogadás:**
  - a régiós és a teljes sütés eredménye a szobák belsejében egyezik (toleranciával, teszt);
  - a kezdőszoba sütése < 0,5 s;
  - nincs látható varrat ajtónál (képernyőkép).
- **Függés:** F3.

### F7. Tartalom-regisztráció, majd monorepo (L, majd M)

- **Cél:** a 6. szakasz B lépése.
- **Érintett:** `map.ts`, `props.ts`, `commonRepo.ts`, `story/load.ts`, a beépített indexek, `App.tsx` héj, `pack-world.ts`, `pull-shared.ts`, `builtinLedger.ts`, `package.json` workspaces.
- **Elfogadás:**
  - a fantasy és a sci-fi ZIP (`npm run pack`) bájtra azonos tartalmú pályákat és asseteket hoz a refaktor előttivel (lista-diff);
  - az `npm run check` minden csomagban zöld;
  - az engine csomag nem importál világcsomagból (lint-szabály).
- **Függés:** F2, és legalább egy működő kísérleti mód.

### F8. Külön repó (M, opcionális)

- **Cél:** az új játék repója az engine-t npm csomagként használja.
- **Elfogadás:** az engine új verziója `npm update`-tel átvehető; a beépített assetek verzió szerint elérhetők; a sci-fi/fantasy repó nem hivatkozik az új repóra.
- **Függés:** F7.

Párhuzamosan, a fentiektől függetlenül: a node-os point and click (3.) az F2 után S–M méretben elkészíthető, az FPS-fegyverek (1.) az F1 után.

## 8. Nyitott kérdések

1. A szobás játékok **zárt dungeonok** legyenek (égbolt nélkül), vagy kell szabadtér is? Égbolttal a 128×128-as sütés nem fér a 10 s-ba.
2. Kezdetnek elfogadható-e a **sütés nélküli világítás** (4.3 c) a szobás prototípusokhoz, vagy a fényminőség az első verziótól fontos?
3. A generátor **szabad szobákat** rajzoljon, vagy **kézzel készített sablonszobákat** rakjon össze? Ez dönti el, érdemes-e a (d) változat.
4. A 2. ötlet két szereplője **egyszerre** legyen a pályán (külön pozícióval), vagy elég a váltás egy testen belül?
5. A playground **publikálhasson** a közös tárba (SQL-migráció kell), vagy maradjon helyi?
6. A körrendszer szabályait a külső **RPG-mag** adja (az integráció előfeltétel), vagy kell egy egyszerű saját kör-szabály az első prototípushoz?
7. Az 5. (match3) és a 9. (végtelen út) ötlet **ebben a repóban** készüljön külön futtatóval, vagy eleve külön repóban?
8. Melyik a cél **minimális gép** a 10 s-os betöltéshez? Az RX 580 csak az egyik mérőpont.
