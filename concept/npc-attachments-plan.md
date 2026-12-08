# F8 – NPC-csatolmányok (actor attachments) – terv

Állapot: terv, kód még nincs. Előzmény: `concept/billboard-attachments-plan.md` (F0–F7 kész, 8. szakasz: ülőhelyek, a lény mindig NPC).
Cél: egy NPC-típus (beépített vagy megosztott actor) asset-szintű `attachments` listát kap. Minden csatolmány egy kis gyerek-quad az actor saját quadján, ami a sheet aktuális képkockájához (sor × oszlop, tükrözés) igazodik: a goblin övén lógó kulcs, az ogre kezében a lámpás, a holló csőrében a gyűrű. Lehet dísz (`pickup: null`) vagy zsákmány, ami halálkor a roncsba kerül vagy a földre esik, feltételes eséllyel.
Ugyanaz az elv, mint a billboardnál: nincs sütött sheet-variáns, a csatolmány külön kép.

## 0. Döntések (2026-12-08) – ezek felülírják a lenti szakaszok eltérő javaslatait

- **Fókusz: kéz és fej + fegyver/fejfedő.** A v1 lényege, hogy a fegyver (bot, varázsbot, dárda, buzogány, kard) a kézbe, a kalap/korona a fejre kerül, és könnyen cserélhető.
- **Socketek:** `handR`, `handL`, `head` + **egy szabadon elnevezhető opcionális pont** (pl. szimbólum a ruha hátán). Minden socket képkockánként opcionális: egyes pózokban/nézetekben egyáltalán nem látszik (rejtett).
- **Fogáspont:** a tárgy saját metaadatában, egyszer (kard a markolatnál, dárda a nyelén), minden NPC-n ugyanaz.
- **Effekt-pontok:** igen – valódi fény és láng (fáklya, lángoló fegyver) csatolható. A világító szemhez nem kell socket: a meglévő glow map megoldja.
- **Halálkor:** a tárgy a földre esik (`drop`), felvehető tárgyként.
- **Átszínezés (tint):** későbbre halasztva – a jelenlegi NPC-paletták nem alkalmasak rá.
- **Kimarad:** automatikus fejpont (nem kell), ruha-réteg / overlay-sheet (nem biztos, hogy megéri), lopás.

## 1. Jelenlegi architektúra (tények, fájlhivatkozással)

**Actor-renderelés** (`src/render/viewport/actorRendering.ts`, `updateActors`)
- Actoronként egy sima `THREE.Mesh` (`PlaneGeometry(h·cellAspect, h)`), saját klónozott anyaggal (`actorMaterial(type).clone()` – hit-flash, halál-fade, `highlightMaterial`). A kamera felé fordítás **CPU-n**: `mesh.rotation.y = yaw` (perch-en `spot.yaw`). → Egy gyerek-mesh a lokális síkban automatikusan követi; a lokális +z mindig a kamera felé néz.
- Képkocka: `actorView(type, angle)` (`src/game/actorSheets.ts`) → `{ col, mirror }` a 8 nézet-szektorból (`directions` tábla vagy `defaultActorView`: 5 oszlopnál a jobb oldali nézetek a bal oldaliak tükrei). Sor: járás (`walkRows`), hop, repülés (`flightRow`), perch (`idleRow`/`hangRow`/`callRow`), halál (`dieRows` képkockánként `ACTOR_DIE_FRAME_MS`, utána `wreckRow`), `playingDead` → `wreckRow`, `hitRow`, `shootRows`, `watcher` sorok. UV-csere csak `uvKey` (`col,row,mirror,onCeiling`) változásakor; `onCeiling` esetén v megfordítva.
- Képkocka-igazítás: `actorTypeOffsets(type)` (`src/render/actorOffsets.ts`, sheetenként `src/actors/<sheet>.json` vagy megosztott definíció `offsets`) – cellánként `[dx, dy]` sheet-pixelben; a mesh-t tolja (`shift`, tükrözve `-dx`), hogy az alak állva maradjon a járás-ciklusban és fordulásnál.
- Pozíció: cella-slot (`slotOffsets`, `entry.slot`), `hoverOffset` (repülők lebegése), `actorLift`, perch-blend (`perchBlend`, `spotView`), plafon (`type.ceiling`, `onCeiling`), hop-ív. Mind a mesh pozíciójára kerül → a gyerek örökli.
- Láthatóság: `mesh.visible` (látómező-cellák, `inVentUntil`, halál-fade `dead < 1`); `ghost` (szunnyadó NPC a szerkesztőben) 0.4 opacitás.
- Már van **oszloponkénti** adat a sheeten: `CritSpot.zones: Zone[][]` és `glow.zones` (oszloponként zónák, sortól független) – a csatolmány-horgony ugyanerre a mintára épülhet.
- Raycast: `combatAiming.ts` (114, 257) és `pointerInput.ts` (490) a `userData.actorId`-t keresi; `alphaAt` a sheet alfájával enged át lövést.

**Actor-definíció és szerkesztők**
- `ActorType` (`src/game/actors.ts` 33–130): `sheet`/`sheetFiles`, `cellAspect`, `height` (`actorHeight` × `actorSize`), `loot?: string` (loot-tábla), `ambient`, `elevation`, `ceiling`, `crawler`.
- Megosztott NPC: `src/game/sharedActorDefinition.ts` `ActorDefinition` (`cols`, `roles`, `directions`, `offsets`, …), `readActorDefinition` (egész definíciót eldob, ha egy mező hibás), `actorDefinitionOf` (publikáláskor **újraépíti** az objektumot – ismeretlen mező elveszik). Piszkozat/publikálás: `src/editor/sharedActors.ts` (`ActorDraft`, `publishActor`, `setActorDraftFields`).
- Beépített felülírás: `src/game/builtinActorAppearance.ts` (`ActorAppearance`, `readActorAppearance`, `applyActorAppearance`, `resizeActorLayout`); UI `src/editor/BuiltinActorFields.tsx`.
- Szerkesztő UI: `src/editor/NpcAssetEditor.tsx` (rács, sor-szerepek, `ActorAlignment` képkocka-igazító sheet-rácson, előnézet-módok walk/turn/fight/die), `NpcSizePanel.tsx`/`NpcSizeField.tsx`, `SheetViewport.tsx`. A billboardhoz készült `UVAnchorPicker` (`AttachmentAnchorPicker.tsx`) általános: kép + jelölők + húzás.

**Zsákmány, roncs**
- Roncs-átkutatás Use-ra (`useGameState.ts` ~2075): `a.diedAt !== null && ACTOR_TYPES[a.type].loot && inReach(a.cell, true)`, `rollLoot(loot, actorKey(map, a.id))`, kulcs `${actorKey} wreck` a `looted` halmazban, `setSpills` repülő ikonok. Loot-jelölők a térképen: `lootMarks` (~2214). `actorKey` (~661) kezeli a spawnolt actorokat is (`|spawn <id>`).
- Billboard-csatolmány futásidő: `propAttachments.ts` (`attachmentChance`, reader-segédek `readAttachmentChance`), `attachmentState.ts` (`initialAttachment`, `pick`), `useAttachments.ts` (betöltéskori sorsolás, `pickUpAttachment` reach-csel), `propAttachmentMeshes.ts` (anyag-recept: sprite vagy pickup-kép, glow, `markSprite`, `useLightGrid`).

## 2. Felhasználási esetek, első verzió hatóköre

| Eset | Példa | F8 v1? |
|---|---|---|
| Látható zsákmány, halálkor a roncsba | goblin övén kulcs, ogre zsákja, kultista amulettje | **igen** (fő eset) |
| Dísz | kalap, lámpás a kézben, sál, kard a háton | **igen** (`pickup: null`) |
| Lény visz valamit | holló csőrében gyűrű, patkány sajttal | **igen** – ugyanaz (a lény NPC, 8. szakasz) |
| Feltételes megjelenés | éjjel lámpás, esőben kapucni, `flag:` után kulcs | **igen**, betöltéskori sorsolással |
| Világító szem | démon szeme | **nem** csatolmány: a meglévő `glow` / `emissive.png` jobb (pixel-pontos) |
| Lopás alvó/szunnyadó NPC-től | kulcs elcsenése az alvó őrtől | **később (F8.7)** – alvó-állapot és lebukás-szabály kell |
| Státusz-jelző | „!” küldetés, zzz alvás, kábulat-csillag | **nem** – HUD/overlay feladat, nem asset-adat |
| Fegyvercsere, megsebzett páncél | | nem (sheet-feladat) |

Respawn **nincs** (az NPC nem „terem” újra; a spawnolt NPC saját kulcsot kap). A hatókört a 2b. pont döntése rögzíti.

## 2b. Irányok és opciók (felhasználói javaslat és döntés, 2026-12-08)

**(A) Ruha-overlay sheetek.** Kalap, korona, bajusz, sebhely, nadrág egy **teljes overlay-sheetként** ugyanarra a rácsra (5 nézet × pózok), ugyanazzal az UV-val, a test quadja elé tett második quadon (`entry.mesh` gyereke, z +0.002, UV az `uvKey` ágban ugyanúgy cserélve; a tükrözés és az igazítás automatikusan egyezik).
- Renderelés: triviális, horgony nem kell, a „mögötte” eset a rajzban van (a háttal álló alak sapkája a pixelekben).
- Költség: **rajz** – minden overlay a sheet összes cellája (pl. 5×8 = 40 kép); NPC-típusonként külön (más test, más rács). Generálásnál/AI-nál a konzisztencia nehéz.
- Szerkesztő: csak „overlay-sheet feltöltése” + rács-egyezés ellenőrzése (`actorGridValid`, azonos méret).
- Jó: testhez simuló dolog (nadrág, sebhely, bajusz, páncél); rossz: cserélhető fegyver.

**(B) Socketek (kéz, fej) + szögfüggetlen tárgyak.** Csak olyan tárgy, ami minden szögből ugyanúgy néz ki (kalap, korona, bot, pálca, lándzsa, buzogány, kard). Az NPC-n a felhasználó jelöli a **socketeket** (jobb kéz, bal kéz, fej) **minden póz/képkockán**; a tárgyon a **fogáspontot** (kard: markolat, lándzsa: a nyél egy pontja) és az alapirányt.
- Képkockánként: pont (u,v), **szög** (a tárgy forgatása a quad síkjában), **előtte/mögötte** jelző; tükrözött oszlopnál automatikus tükrözés (`u → 1−u`, szög → −szög, `flipX`).
- Fegyvercsere olcsó: a tárgy csak a socketre hivatkozik; egy kardkép minden NPC-n működik, akinek van kéz-socketje.
- Költség: **jelölés** (socketenként rácsnyi pont + szög), nem rajz; a gyengéje, hogy a tárgy nem fordul a nézettel (oldalnézetben is „szemből” látszik) – szögfüggetlen tárgyaknál ez elfogadható.

**További opciók (mindegyik B-re épül, külön kapcsolható):**
- **Automatikus fej-socket:** a képkocka alfa-befoglaló dobozának teteje (vízszintesen a felső sor átlátszatlan pixeleinek közepe) – a kalap/korona kattintás nélkül a helyén; kézi felülírás lehetséges. A kézre nem működik megbízhatóan.
- **Effekt-socketek:** ugyanaz a socket-pont, de kép helyett effekt – világító szem (pont-fény / emisszív pötty), fáklya lángja (meglévő láng/fény), pipafüst (részecskék). A `glow`/`emissive.png` marad a pixel-pontos világításra; ez a mozgó fényforrásokra való.
- **Paletta-/tint-régiók:** változatosság rajz nélkül – a sheet egy színtartományát (pl. ruha piros) példányonként más árnyalatra cseréljük shaderben (régió-maszk vagy színkulcs). Nem csatolmány, de ugyanazt a „változatos NPC” célt szolgálja.
- **B-hibrid 2–3 nézet-variánssal:** a tárgynak 2–3 képe lehet (szemből / oldalról / hátulról), a nézet-szektor választja; a fogáspont variánsonként. Így a nem szögfüggetlen tárgy (pajzs, hátizsák) is mehet, a rajzköltség töredéke az A-nak.

| | A overlay | B socket | B + auto-fej | B-hibrid |
|---|---|---|---|---|
| Rajzköltség | magas (sheetnyi / tárgy / NPC) | alacsony (1 kép / tárgy) | alacsony | közepes (2–3 kép) |
| Jelölési költség | nincs | közepes–magas (minden képkocka) | fejre nincs | mint B |
| Render | triviális | egyszerű + szög | mint B | + variáns-választás |
| Cserélhetőség NPC-k közt | nem | igen | igen | igen |
| Testhez simuló (nadrág, heg) | igen | nem | nem | nem |

**Döntés (2026-12-08) – első hatókör:**
- **(B) socket-csatolmányok:** kéz/fej pontok képkockánként szöggel és előtte/mögötte jelzővel, fogáspont a tárgyon, cserélhető fegyverek/kalapok.
- **Effekt-socketek:** fény/részecske a socketen – világító szem, fáklyaláng, pipafüst (3b.).
- **Tint-/átszínező régiók** (maszk) a változatosságért (3c.).
- **Automatikus fej-pont:** opcionális, alacsony prioritás (kényelmi kezdőérték, nem a v1 feltétele).
- **(A) teljes overlay-sheetek:** későbbi fázis. A B-hibrid (2–3 nézet-variáns) szintén később, igény szerint.

A 3. szakasz horgonymodellje e szerint **socket-modellként** olvasandó: a `cols`/`frames` tábla egy socket képkocka-táblája, a csatolmány (kép vagy effekt) `socket`-re hivatkozik.

## 3. Horgonymodell a képkockákon át

Új tiszta modul: `src/game/actorAttachments.ts` (+ test), React/three nélkül. A `PropAttachment` mezőit újrahasznosítja (`sprite`, `item`, `scale`, `flipX`, `pickup`, `count`, `chance`), az `anchor` helyett táblát kap.

```ts
export type AnchorLayer = "front" | "behind" | "hidden";
// cella-UV, v ALULRÓL, mint a billboardnál; angle fokban a quad síkjában (B irány)
export interface ActorAnchor { u: number; v: number; angle?: number; layer?: AnchorLayer }
// az NPC-n: hová lehet tenni (B irány); "head" auto-kitöltéssel az alfa-dobozból
export interface ActorSocket {
  id: "handR" | "handL" | "head" | string;
  cols: (ActorAnchor | null)[];          // sheet-oszloponként (= nézet); null: nincs megadva → feloldás
  frames?: Record<string, ActorAnchor>;  // "row:col" felülírás (támadó kar, halál-sorok, hang)
  auto?: "alphaTop";                     // fej: kezdőérték a képkocka alfa-befoglalójának tetejéből
}
// a tárgyon (item / sprite metaadat): fogáspont és alapirány – egyszer, minden NPC-hez
export interface AttachmentGrip { u: number; v: number; angle?: number }
export interface ActorAttachment extends Omit<PropAttachment, "anchor" | "offsetZ" | "respawn"> {
  socket: string;                        // ActorSocket.id
  grip?: AttachmentGrip;                 // felülírja a tárgy saját fogáspontját
  onDeath?: "wreck" | "drop" | "vanish"; // alap: pickup → "wreck", dísz → "vanish"
  scaleWithActor?: boolean;              // alap true: az actorSize/átméretezés követi
}
```
A tárgy elhelyezése: a quad úgy kerül a socket-pontra, hogy a fogáspontja essen rá, és `socket.angle − grip.angle` szöggel forogjon a quad síkjában (`child.rotation.z`). A-irányú overlay esetén nincs socket: `{ overlay: sheetId }` csatolmány, ugyanazzal az UV-val, mint a test.

**Képkockánkénti jelölés, de örökléssel:** a felhasználó (B irány) minden póz/képkockán jelölhet; hogy ez ne 40+ kattintás legyen kötelezően, a nem jelölt képkocka örököl. az alak a cellán belül a képkocka-igazítás (`offsets`) után áll egy helyben; a horgonyt **igazított térben** tároljuk (az oszlop `idleRow` képkockáján megjelölve). Más sor képkockáján a lokális pozíció = horgony + (offset(idle,col) − offset(row,col)) – a járás-ciklus apró elmozdulását az igazítási adat már tudja. Így egy 8×6-os sheeten 5 kattintással már minden képkocka kap értéket, és a felhasználó képkockánként felülírja, ahol a kéz valóban máshol van (járás-lendítés, támadás, halál, lógás). Fej-socketnél később (F8.8, alacsony prioritás) az `auto: "alphaTop"` adhat kezdőértéket minden képkockára.

**Feloldás (`resolveSocket(socket, layout, offsets, col, row, mirror, onCeiling)` → `{ x, y, z, angle, visible, flip }`)**, sorrendben:
1. `frames["row:col"]`, ha van (nyers cella-térben, offset-korrekció nélkül);
2. halál-/roncs-sor (`dieRows`, `wreckRow`) felülírás nélkül → `hidden` (nem lebeg a levegőben a fekvő test fölött); `onDeath: "wreck"` esetén a roncson csak akkor látszik, ha a `wreckRow` kapott horgonyt;
3. `cols[col]` + offset-különbség;
4. a tükör-párja: ha `cols[col]` üres, a `directions` táblából az a szektor, amelyik ugyanezt az oszlopot `mirror`-ral használja, vagy a `8 − szektor` oszlopa, `u → 1 − u`;
5. az első megadott oszlop (alap-horgony) – figyelmeztetéssel a szerkesztőben;
6. semmi → rejtett.
- **Tükrözés futáskor:** tükrözött nézetnél (`mirror`) `x → −x`, `angle → −angle`, és a csatolmány UV-ja is tükröződik (az offset `dx` már tükrözött); `flipX` ezen felül. Tükrözött oszlopnál a jobb kéz a bal kéz képi helyére kerül – ezt a jelölés (melyik socket látszik) a tükrözött testtel konzisztensen kezeli; nyitott kérdés, hogy cseréljük-e `handR` ↔ `handL`-t.
- **Réteg:** `front` → z = +0.01 (a kamera felé), `behind` → z = −0.01 (a test alfája takarja, pl. hátizsák elölnézetből, lámpás a túlsó kézben), `hidden` → nem rajzolt (háttal álló NPC arcán a maszk). Oszloponként/képkockánként állítható, így a „mögötte vs. előtte” irányfüggő.
- **Plafon/fejjel lefelé** (`onCeiling`, `hangRow`): y → −y és v-flip, ha nincs saját `frames` felülírás.
- Határok a readerben: `cols.length ≤ MAX_ACTOR_COLUMNS`, `u,v` clamp 0..1, max 6 csatolmány típusonként, `frames` max `cols × rows` kulcs, hibás sor eldobva (a definíció többi része marad – lásd 7.).

**Szerkesztés hatékonyan** (`src/editor/ActorAttachmentFields.tsx` + `ActorAnchorGrid.tsx`)
- A sheet-rács (`SheetViewport`, `ActorAlignment` `drawFrame`-je újrahasznosítva) az igazított képkockákkal; a kiválasztott cella nagyítva a `UVAnchorPicker`-ben, rajta a csatolmány képe élőben.
- Socket-választó (jobb kéz / bal kéz / fej / saját). Kattintás az `idleRow` egy cellájára → oszlop-érték; más sor cellájára → kérdés nélkül `frames` felülírás (jelölve a rácson pöttyel); „Felülírás törlése” gomb.
- Gombok: **Tükör-kitöltés** (üres oszlopok a tükör-párból, `u → 1 − u`), **Sorra másol** (a kijelölt képkocka horgonya az egész sor minden oszlopára, eltolással), **Réteg** (Előtte/Mögötte/Rejtett) a kijelölt oszlopra/képkockára, **szög** húzással (a jelölőből kiálló fogantyú) vagy számmal, nyílbillentyű finomhangol, **Következő képkocka** (Tab) a gyors végigjelöléshez; később (F8.8) **Fej automatikusan** gomb.
- Fogáspont-szerkesztő a tárgyon (`AttachmentGripPicker.tsx`, a `UVAnchorPicker`-rel): pont + alapirány-vonal (kard: markolattól a hegy felé); az item/sprite metaadatában tárolva, csatolmányonként felülírható.
- Rács-jelölés: zöld = saját, szürke = örökölt (melyik szabályból), piros = rejtett. Előnézet: a meglévő walk/turn/fight/die animáció a csatolmánnyal együtt („körbejárás” módban minden szektor).

## 3b. Effekt-socketek (fény, láng, füst)

Ugyanaz a socket és feloldás (pont, réteg, tükrözés, halál-sor rejtés), de kép helyett effekt. Séma: `ActorEffect { id; socket; kind: "light" | "flame" | "smoke"; color?; intensity?; range?; flicker?; offset?: {u,v}; chance?; layer?: "front"|"behind" }` az `ActorType.effects?` listában (max 4/típus), ugyanazzal az esély-modellel (`attachmentChance`).
- **Fény / világító szem:** pont-fény a `lightPool.ts`-be (már kapja a `getActorMeshes()`-t a kamera-lámpákhoz – az effekt-fény ugyanezen az úton megy), + kis emisszív „pötty” quad (additív, mélység-tesztelt) a sockethez, hogy kis fényerőnél is látsszon. Szemnél a `hidden` réteg háttal automatikusan kioltja. A `glow`/`emissive.png` marad a pixel-pontos sheet-világításra.
- **Fáklyaláng:** a `smokeFire.ts` `fireEmitters` láng-emitterének mozgó változata (pozíció képkockánként a socketből) + `FIRE_LIGHT_*` fény (`lighting.ts`, `fireFlicker`).
- **Pipafüst:** a `smoke.ts` részecskéi kis, ritka emitterrel; a részecskék világ-térben maradnak (nem követik az actort), csak a forrás mozog.
- Szabály: csak látható actoron fut; halálkor a fény kialszik (`diedAt`), a láng `onDeath: "drop"` mellett a földön ég tovább rövid ideig (opcionális). Teljesítmény: a fénykészlet (`LIGHT_POOL_SIZE`) közös – az actor-fények prioritása alacsonyabb a pálya fényeinél.
- Szerkesztő: az effekt az `ActorAttachmentFields` listájában „Effekt” típusú sor (fajta, szín, erősség, hatótáv, villódzás), előnézetben a próbaszobában fénnyel.

## 3c. Tint-/átszínező régiók (változatosság)

Nem csatolmány, de ugyanabban az NPC-szerkesztőben és ugyanazzal a példány-sorsolással.
- **Maszk:** a sheettel azonos rácsú, opcionális `regions.png` (R/G/B/A csatorna = legfeljebb 4 régió: pl. ruha, haj, bőr, fém), a `sheetFiles` mellett (`diffuse`, `normal`, `emissive` mintájára). Rajzolás nélküli alternatíva: **színkulcs** (régiónként egy forrás-színtartomány HSV-tűréssel), amit a szerkesztő maszkká süt.
- **Paletta:** régiónként lista (`tints: { region: 0..3; palette: string[]; mode: "hue" | "multiply" }`), példányonként determinisztikusan sorsolva (`roll(actorKey + "|tint r")`), vagy a térképen az `ActorSpec.tint?` rögzíti (story-NPC).
- **Shader:** a `highlightMaterial` (`src/render/viewport/actors.ts`) `onBeforeCompile`-jába egy régió-minta + színcsere (hue-eltolás a luminancia megtartásával, vagy szorzás); uniform példányonként (az actor anyaga már példányonként klónozott, így nincs új draw call). A `customProgramCacheKey` kiegészül, ha van maszk.
- A csatolmány-tárgyak (kard, kalap) is kaphatnak egyszerű tint-et (`tint?: string[]` → `material.color`), hogy a kalap is változzon.

## 4. Renderelés

Új modul `src/render/viewport/actorAttachmentMeshes.ts`, `actorRendering.ts`-ben csak bekötés (~20 sor):
- **Gyerek-quad** az actor mesh-én (`entry.mesh.add(child)`): örökli a `rotation.y` (yaw) fordulást, a slot-, hover-, perch-, hop-, plafon- és igazítási eltolást – nincs külön pozíció-számítás. A geometria origón, `PlaneGeometry(w,h)`; a képkockánkénti horgony a `child.position`-be megy (nem geometria-újraépítés).
- **Frissítés:** az `uvKey` ágban (csak képkocka-váltáskor) `resolveSocket` → a fogáspont-eltolással `position.set(...)`, `rotation.z = angle`, `visible`, UV-tükör. Az eredmény actor-típus × képkocka szerint cache-elve (`Map<"col,row,mirror,ceiling", Resolved[]>`).
- **Méret:** `scaleWithActor` → a csatolmány magassága × `actorHeight(type)/type.height` (az Asset Manager méret-faktora); a horgony UV × `h·cellAspect`, `h` – a már ismert méretek. Méretváltáskor (`entry.h` változik) a gyerekek is újraépülnek.
- **Anyag:** a `propAttachmentMeshes.ts` receptje (sprite-mappa vagy pickup-kép, glow, `markSprite`, `useLightGrid`, alphaTest .5) közös függvénybe kiemelve (`attachmentMaterial()`), típus×csatolmány szerint megosztva. Fade/ghost: ha az actor anyaga átlátszó (`dead > 0`, `ghost`), a gyerek rejtve (v1) – külön klón csak, ha zavaró.
- **Hit-flash, kiemelés, enemy-scanner körvonal:** a csatolmány nem villan és nem kap körvonalat (v1).
- **Halál:** a 3. feloldási szabály szerint a `dieRows` alatt rejtett; `onDeath: "drop"` esetén a halál pillanatában a földre eső tárgy a meglévő spill/flyer mechanizmussal (`setSpills`), a világpozícióból indulva.
- **Raycast:** a gyerek `raycast = () => {}` lövésre/célzásra (nem fedezék, nem találati felület, `alphaAt` nem érinti); a felvehető roncs-csatolmány kattintása a roncs Use-útján megy (5.). Árnyékot nem vet.
- **Teljesítmény:** actorból kevés van (tipikusan < 30 látható), csatolmányonként +1 draw call; a frissítés csak képkocka-váltáskor fut. Mérés `frameDebug`-gal az F8.2-ben; korlát 6 csatolmány/típus.

## 5. Állapot és játékmenet

- **Esély:** `attachmentChance(att, ctx)` újrahasznosítva (`base × Π mul`, `night/day/dusk/rain/snow/flag:`), a kontextus `attachmentContext(map, flags)` (`mapEnvironment.ts`). Sorsolás betöltéskor, kulcs `${actorKey(map, a.id)}|att ${attId}`, determinisztikus `roll(key + "#0")`; spawnolt NPC a saját spawn-kulcsával, első megjelenéskor. `clearLevelKeys` a szint-újrakezdésnél törli (a `levelScope` előtag miatt).
- **Hook:** `src/game/useActorAttachments.ts` (a `useAttachments.ts` mintájára, kisebb): `presentRef: ReadonlyMap<actorId, Set<attId>>` a viewportnak, `takenRef` a roncsból kivett csatolmányoknak. Respawn nincs; a `pick` helyett egyszerű halmaz.
- **Halál, `onDeath`:**
  - `"wreck"` (alap zsákmánynál): a roncs-átkutatás (`useGameState.ts` ~2075) a `rollLoot` eredményéhez hozzáadja a jelen lévő csatolmányok `pickup × count`-ját; a feltétel kibővül: roncs akkor is átkutatható, ha nincs `loot` táblája, de van jelen lévő zsákmány-csatolmánya. A `lootMarks` ugyanígy. A roncson a `wreckRow`-horgonnyal látszik, amíg nincs átkutatva.
  - `"drop"`: halálkor `MapItem`-ként a földre (a meglévő `dropped` / `dropLootKey` útvonal), külön felvehető – repülő lénynél a lezuhanás helyén.
  - `"vanish"` (alap dísznél): eltűnik.
- **Reach:** ugyanaz, mint a roncsnál (`inReach(a.cell, true)`); élő NPC-ről v1-ben semmit nem lehet elvenni.
- **Példányszint (opcionális F8.3-ban):** `ActorSpec.attachOff?: string[]` a térképen lerakott NPC-n (pl. a küldetés-goblin mindig viszi a kulcsot: `chance` nélkül, a többin kikapcsolva). A „kötelező” story-tárgyat inkább a térkép adja, nem az esély.
- **Perzisztencia (F1 analógiájára):**
  - Megosztott NPC: `ActorDefinition.attachments?` (`sharedActorDefinition.ts`), **külön readerrel** (`readActorAttachments`), ami a hibás sort dobja, nem az egész definíciót; `actorDefinitionOf` átviszi a mezőt (különben a publikálás eldobja); `ActorDraft` + `setActorDraftFields` bővítés (`sharedActors.ts`); `publishActor` ellenőrzi a `sprite`/`item`/`pickup` hivatkozásokat.
  - Beépített: `ActorAppearance.attachments` (`builtinActorAppearance.ts` read/apply/`actorAppearance`), `ActorType.attachments?` (`actors.ts`), hivatkozás-gyűjtés `builtinOverrideRefs.ts`.
  - Rács-változás: `resizeGrid` (`NpcAssetEditor.tsx`) és `resizeActorLayout` a `cols`/`frames` táblát vágja/átszámolja; új sheet importja (`offsets: []` reset) után figyelmeztetés, hogy az igazított horgonyok elcsúszhatnak.
  - Release: `scripts/pull-shared.ts`, `scripts/releaseClosure.ts`, `scripts/stageRelease.ts` a csatolmány-textúrákat és pickup-képeket a lezárásba veszi (mint F1-ben a propnál). Supabase-séma nem változik.

## 6. Megvalósítási fázisok

Jelölés: **[SZ]** szekvenciális, **[P]** párhuzamosítható. Modell: **Erős** (Opus/Sol), **Codex/Go** (mechanikus, kész specifikáció szerint). Minden fázis végén `npm run check`; viewport-fázisnál `npm run smoke` + böngészős képernyőkép (lebegés, átlógás, regresszió ellenőrzése).

**v1 – B socketek + effekt-socketek + tint-régiók**

**F8.0 – Séma és feloldás [SZ, elsőként] – Codex/Go, Erős review**
Fájlok: új `src/game/actorAttachments.ts` + `.test.ts` (`ActorSocket`, `ActorAttachment`, `ActorEffect`, `AttachmentGrip`, `ActorTint`, readerek, `resolveSocket`, `placeOnSocket` fogáspont+szög); `actors.ts` (`sockets?`, `attachments?`, `effects?`, `tints?`); közös reader-részek a `propAttachments.ts`-ből.
Elfogadás: reader határesetek (hibás sor kiesik, clamp, darabszám-korlát); `resolveSocket` mind a 6 szabályra (felülírás, halál-sor, oszlop+offset-különbség, tükör-pár `u→1−u`, alap, rejtett), szög-tükrözés, `onCeiling` flip, `mirror` `x→−x`; fogáspont-transzformáció (markolat a kézben 0°/90°/tükrözve); tint-sorsolás determinisztikus.

**F8.1 – Perzisztencia és release [P, F8.0 után] – Codex/Go**
Fájlok: `sharedActorDefinition.ts`, `sharedActors.ts`, `builtinActorAppearance.ts`, `builtinOverrideRefs.ts`, `resizeActorLayout`; fogáspont az item-/sprite-metaadatban (`items.ts` `PickupAppearance.grip?`, textúra-tuning vagy megosztott kép metaadat); `regions.png` a `sheetFiles`-ban és `actorFiles()` (`sharedContent`); `scripts/pull-shared.ts`, `releaseClosure.ts`, `stageRelease.ts`; i18n hibaüzenet.
Elfogadás: piszkozat → publikálás → másik böngészőben megvan; hibás sor nem dobja el az NPC-t; beépített `goblin` felülírás round-trip; rács-átméretezés után a táblák érvényesek; `npm run pack -- --offline` lezárás tartalmazza a csatolmány-képet és a `regions.png`-t.

**F8.2 – Socket-csatolmány renderelés [P, F8.0 után] – Erős**
Fájlok: új `actorAttachmentMeshes.ts`, `propAttachmentMeshes.ts` (anyag-recept kiemelése), `actorRendering.ts` (bekötés, dispose, `entry.h`-váltás).
Elfogadás (böngésző, képernyőkép): a kard körbejárva minden szektorból a kézben marad a markolatnál, tükrözött nézetben a jó oldalon és szöggel; járás/támadás közben követi a kezet; háttal `behind`/`hidden` helyes; repülő, perch-en ülő, plafonon lógó, hop-oló NPC-n is a helyén; halál-soron eltűnik; draw-call növekedés mérve.

**F8.3 – Állapot, halál, roncs [P, F8.0 után; F8.2-vel párhuzamos] – Erős (useGameState), Codex a hookra**
Fájlok: új `useActorAttachments.ts`, `useGameState.ts` (roncs-átkutatás, `lootMarks`, halálkori drop), opcionálisan `types.ts`/`mapFormat.ts` `ActorSpec.attachOff` / `ActorSpec.tint`.
Elfogadás: azonos seed → azonos jelenlét és szín; `"wreck"` a roncsból egyszer jön ki, loot-tábla nélküli NPC roncsa is átkutatható; `"drop"` a földre esik és felvehető; szint-újrakezdés visszaállítja; spawnolt NPC saját sorsolást kap.

**F8.4 – Socket- és fogáspont-szerkesztő [P, F8.0+F8.1 után; F8.2–F8.3-mal párhuzamos] – Codex/Go az űrlapra, Erős UX-review**
Fájlok: új `ActorAttachmentFields.tsx`, `ActorAnchorGrid.tsx` (socket-jelölés képkockánként, szög-fogantyú, réteg, Tükör-kitöltés, Sorra másol, Tab = következő képkocka), `AttachmentGripPicker.tsx` (fogáspont + alapirány a tárgyon); `NpcAssetEditor.tsx`, `BuiltinActorFields.tsx`, `ActorAlignment.tsx` (`drawFrame` újrahasznosítás); i18n en/hu (`assetManager.npcAttachments.*`).
Elfogadás: 5 oszlopos sheeten egy kéz-socket idle-sorral + Tükör-kitöltéssel minden nézetben értéket kap; a támadó sor képkockánként felülírható és jelölt; a kard egy fogáspont-beállítással két különböző NPC kezében is jól áll; előnézet walk/turn/fight/die módban; csak olvasható módban tiltva.

**F8.5 – Effekt-socketek [P, F8.2 után] – Erős**
Fájlok: új `actorEffects.ts` (viewport), `lightPool.ts` (actor-effekt fények, alacsony prioritás), `smokeFire.ts`/`smoke.ts` (mozgó forrású láng- és füst-emitter), `lighting.ts` (`fireFlicker` újrahasznosítás); szerkesztő-sor az `ActorAttachmentFields`-ben.
Elfogadás (böngésző): világító szem elölről látszik, háttal kialszik; fáklyaláng a kézben járás közben követi, a környezetet megvilágítja és villódzik; pipafüst világ-térben száll; halálkor kialszik; fény-készlet túlcsordulásnál a pálya fényei nyernek; FPS mérve 10 fáklyás NPC-vel.

**F8.6 – Tint-régiók [P, F8.0+F8.1 után; F8.2–F8.5-tel párhuzamos] – Erős a shaderre, Codex a szerkesztőre**
Fájlok: `src/render/viewport/actors.ts` (`highlightMaterial` régió-minta + színcsere, cache-kulcs), `actorRendering.ts` (példány-uniform), új `ActorTintFields.tsx` (maszk feltöltés vagy színkulcs → maszk sütés, palettánként színválasztó, előnézet „Dobás” gombbal), `actorSheetFiles.ts` (`regions`).
Elfogadás: ugyanaz a goblin-típus 3 példánya 3 ruhaszínnel; a bőr/fém régió érintetlen; találati villanás, célzó-kiemelés, glow változatlan; maszk nélkül nincs shader-változás (cache-kulcs).

**F8.7 – Picking, hover, tartalom, dokumentáció [SZ, utolsó] – Codex/Go + Erős a tartalomra**
Fájlok: `combatAiming.ts` (a gyerek nem célpont, nem takar), `interactionRaycasts.ts` (roncs-hover a csatolmány nevével); tartalom: goblin kard/buzogány-variáns + övkulcs (`"wreck"`), ogre fáklya (effekt + kép), démon világító szem, kultista pipa, 2 NPC tint-maszkkal; `ASSET-MANAGER.md`, `CODEMAP.md`; **egy** magyar tétel a `releaseNotes.ts` legfelső kiadásában; `- [ ]` pont a `concept/verification-checklist.md`-ben.
Elfogadás: lövés átmegy a csatolmányon; célzó-kiemelés változatlan; képernyőképek a tartalomról regresszió nélkül.

**Később (külön döntés)**
- **F8.8 – Automatikus fej-pont** (alacsony prioritás): `auto: "alphaTop"` – a képkocka alfa-befoglalójának teteje mint kezdőérték, „Fej automatikusan” gomb az F8.4-es rácson. Codex/Go.
- **F8.9 – (A) overlay-sheetek:** gyerek-quad a test UV-jával (`uvKey` ágban), feltöltés + rács-egyezés ellenőrzés; a fő költség a rajz. Erős a renderre, Codex a feltöltőre.
- **F8.10 – B-hibrid 2–3 nézet-variánssal** (pajzs, hátizsák): tárgyanként variáns-képek, nézet-szektor szerinti választás.
- **F8.11 – Elvétel élő NPC-ről** (alvó, szunnyadó `wake: dormant`, `playingDead`, perch-en ülő): `steal` szabály, csak ha az alvás-állapot megvan.

## 7. Kockázatok, nyitott kérdések

**Kockázatok**
- **Igazítás-függés:** a horgony igazított térben él; ha a felhasználó újra-igazítja a képkockákat (`alignActorFrames`, kézi `offsets`), az oszlop-horgonyok helyesek maradnak, de a `frames` felülírások nem – ezeket nyers cella-térben kell tárolni (a resolver ennek megfelelően kezeli). Új sheet importja után figyelmeztetés.
- **`readActorDefinition` szigorú:** egy hibás mező az egész NPC-t eldobja → a csatolmányok külön, toleráns readert kapnak; a régi kliens `actorDefinitionOf`-ja újrapublikáláskor eldobja a mezőt (mint a billboardnál) → kód előbb élesbe, tartalom utána.
- **Pózváltó sorok** (támadás, ütés, hop) felülírás nélkül az oszlop-horgonyt kapják: ha a kéz elmozdul, a lámpás a levegőben marad → a szerkesztő jelezze a „nem ellenőrzött” sorokat.
- **Tükrözött nézet aszimmetrikus tárgynál** (kard a bal kézben): tükrözéskor a másik kézbe kerül – ugyanez igaz a sheet tükrözött testére, tehát konzisztens, de a felhasználó meglepődhet.
- **Draw call:** csatolmányonként +1 actoronként; tömeges NPC-jelenetnél mérni.

- **Effekt-fények és a fénykészlet:** sok fáklyás NPC kiszoríthatja a pálya fényeit, vagy villódzást okozhat a készlet-cserénél → alacsony prioritás, fade (`LIGHT_SLOT_FADE`).
- **Tint és normal/glow:** a színcsere csak a diffúzt érinti; erősen telített forrásszínnél a hue-eltolás csíkozhat → `multiply` mód alternatívának.

**Döntést kérő kérdések**
*Eldöntve (2026-12-08):* v1 = B socketek + effekt-socketek + tint-régiók; auto fej-pont alacsony prioritás; A overlay később.

0c. **Socket-készlet:** fix `handR`/`handL`/`head`, vagy szabad nevű socketek (öv, hát, váll)? Tükrözött nézetnél cserélődjön-e a jobb és bal kéz?
0d. **Fogáspont helye:** az item/sprite metaadatában (egyszer, minden NPC-hez – javasolt), vagy csatolmányonként?
1. **Hatókör:** elfogadható-e a v1 = dísz + roncsba/földre kerülő zsákmány, élő NPC-ről elvétel (lopás) nélkül?
2. **Jelölési modell:** oszlop-érték + képkocka-felülírás örökléssel (javasolt), vagy kötelező képkockánkénti jelölés öröklés nélkül?
3. **Halálkor alapértelmezés:** zsákmány → `"wreck"` (a roncs-átkutatással jön), vagy `"drop"` (külön tárgy a földön, látványosabb)? Kell-e mindkettő a v1-ben?
4. **Loot-tábla nélküli NPC roncsa** átkutatható legyen-e, ha csatolmány-zsákmánya van (javaslat: igen)?
5. **Dísz a roncson:** a `wreckRow`-ra tehető-e dísz (kalap a fekvő goblin mellett), vagy halálkor minden dísz eltűnik?
6. **Példány-szintű kikapcsolás** (`ActorSpec.attachOff`) kell-e már a v1-ben a story-NPC-khez, vagy a kötelező tárgyat a térkép adja?
7. **Fade/flash:** elég-e, hogy a csatolmány halál-fade és szunnyadó (ghost) állapotban egyszerűen rejtett, és nem villan találatkor?
8. **Méretezés:** a csatolmány kövesse-e alapból az NPC méret-faktorát (`scaleWithActor: true`)?
9. **Státusz-jelzők** (alvás „zzz”, küldetés „!”): külön HUD-feladatként kezeljük (javaslat), vagy kerüljenek ebbe a rendszerbe `flag:` feltétellel és futás közbeni frissítéssel?
10. **Lopás (F8.11):** kell-e egyáltalán, és ha igen, mi riasztja fel az NPC-t (esély, zaj, csapat-képesség)?
11. **Tint-maszk forrása:** külön `regions.png` (pontos, rajzolni kell), színkulcs (rajz nélkül, pontatlanabb), vagy mindkettő? Hány régió (javaslat: max 4)?
12. **Tint rögzítése:** csak véletlen sorsolás, vagy a térképen lerakott NPC-n kézzel is (`ActorSpec.tint`)?
13. **Effekt-socket részletek:** világító szemnél elég a kis emisszív pötty, vagy valódi fény is kell (fénykészlet-költség)? Fáklyaláng a halál után égjen-e tovább a földön?
14. **Fegyvercsere a játékban:** v1-ben csak asset-szintű (a típus visz egy fegyvert, esetleg esély-variánsok), vagy példányonként/térképen is választható?
