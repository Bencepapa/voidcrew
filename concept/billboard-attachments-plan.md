# Billboard-csatolmányok (attachments) – terv

Állapot: terv, kód még nincs. Ág: `feature/billboard-attachments`.
Cél: egy billboard prop (fa, bokor, sír, kerítés-sprite, később NPC) asset-szintű `attachments` listát kap. Minden csatolmány egy gyerek-sprite a szülő saját síkjában (anchor UV + képernyő-jobbra/fel eltolás), minden kameraszögből „rátapad”, kicsit a kamera felé tolva (nincs z-fighting), saját találati célpont. Lehet dísz (`pickup: null`) vagy felvehető összetevő (taplógomba a törzsön, ark gyümölcs a bokron, mézharmat), feltételes eséllyel és újranövéssel.
Csak ez a megközelítés: nincs sütött sprite-variáns, nincs külön „rönk” prop.

## 1. Jelenlegi architektúra (tények, fájlhivatkozással)

**Billboard renderelés**
- Típus: `PropType` `kind: "billboard"` (`src/game/props.ts`, pl. `pine1`, `bush1`, `bush2`, `fern1`, `deadtree1`, `fantasy_grave_lantern`). `size` = szélesség, magasság (falmagasságban), mélység; `elevation`, `glow`, `shade`, `normal`.
- Építés: `buildPropTemplate` a `src/render/viewport/propModels.ts`-ben (billboard-ág ~224–268): `PlaneGeometry(length, h)`, `MeshStandardMaterial` (diffuse+normal, `alphaTest .5`, DoubleSide, `useLightGrid`), majd `new PropBillboard(geo, mat)`, `sprite.position.y = h/2 + elevation`, `sprite.configure(billboardView, lift)`, `template.userData.propBillboard = true`, kontakt-árnyék (`propShadows.ts`).
- Kamera felé fordítás **vertex shaderben** történik (`propBillboardShader.ts`): a mesh origója (modelMatrix 3. oszlop) körül, Y-tengely mentén forgatja a `transformed` pozíciót; felülnézetben (`uPropBillboardView.z > 0.5`) lapos ikon: `icon.x` skála + emelés. Az ikon-skálát a `PropBillboard.configure` a **saját** befoglaló dobozából számolja.
- Raycast: `PropBillboard.raycast` CPU-n előállítja ugyanazt a forgatott mátrixot (`facingMatrix`), tehát a találat a látott képen van.
- Elhelyezés: `propScene.ts` (`placeProp`, ~120–160) klónozza a cache-elt sablont (kulcs: `propModelInputs.ts` `propBuildInput` → `${prop}|${texture}…`), `userData.propIndex/propType/propKey`. `spec.rotation`, `spec.scale` a gyökérre kerül; a shader a modelMatrix tengelyeiből ezt kezeli.
- Instancing: `propInstances.ts` (`createGrassInstances` minden statikus prop-gyökérre, `GameViewport.tsx` ~1240). `collect` bejárja a Group-okat; `canInstance` csak gyerek nélküli Mesh/PropBillboard; az instance-olt **mesh**-t rejti el (`model.visible = false`), nem a gyökeret.
- Asset Manager előnézet (`src/editor/AssetManager.tsx` ~1004–1065): billboardnál sima `PlaneGeometry` mesh, CPU-n forgatva (`animate = () => mesh.rotation.y = atan2(...)`), nem a játék `PropBillboard`-ja.

**Asset-metaadat tárolás**
- Megosztott (közös) propok: `src/editor/sharedProps.ts` – `PropDraft { id, world, definition: EditableProp }`, piszkozat localStorage-ban (`voidcrew:prop-drafts`), `readDefinition` **fehérlistás** (ismeretlen mezőt eldob), `publishProp` → `publishDefinition(world, "prop", id, definition)` (JSON-definíció revízióval, `sharedDefinitions.ts`), telepítés `PROP_TYPES[id] = definition`. Shape-ek: `PROP_SHAPES = panel|billboard|cross|prism`. UI: `src/editor/PropAssetFields.tsx`.
- Beépített propok felülírása: `src/game/builtinPropAppearance.ts` (`readPropAppearance`, `applyPropAppearance`, `appearanceKeys`, `propAppearanceTextureIds`), UI `BuiltinPropFields.tsx` + `BuiltinDefinitionActions.tsx`, hivatkozás-gyűjtés `builtinOverrideRefs.ts`.
- Release ZIP: `scripts/pull-shared.ts` (~392: prop `used` textúrák = `texture`, `textureB`), `scripts/releaseClosure.ts`, `scripts/stageRelease.ts` (`propAppearanceTextureIds`). `bundledDefinitions.prop` → `installBundledProps`.

**Tárgyak / felvétel / loot**
- `src/game/items.ts`: `ITEM_TYPES`, megosztott pickup-ID (`isSharedPickupId`), `PickupAppearance` (height, glow), `LOOT_TABLES`, `rollLoot`.
- Laza tárgy renderelése: `itemsLoot.ts` `itemTemplate(id)` (relief kivágat a pickup-képből, `sharedImage(id)?.pickup`), `userData.itemIndex`.
- Kattintás: `pointerInput.ts` ~470 → `onTouch("pickup:<i>")`; Use: `interactionRaycasts.ts` (~80 `kind: "prop"`).
- Állapot: `useGameState.ts` `looted: Set<string>` (futamra, memóriában), kulcs `lootKey` = `${dropScope}|item <i>` ahol `dropScope = levelScope(seed, mapId)` (`levelRestart.ts`); `pickUpClicked` (~1770): `clickPickup` reach-ellenőrzés, `addToHaul`, `setLooted`, `fireEvent({on:"pickup"})`. Szint-újrakezdés `clearLevelKeys(keys, scope)`.
- Esély: `variation.ts` `roll(text)` (FNV determinisztikus), `scaleChance`, hangulat (`moodOf`). Propoknak már van `PropSpec.chance`.

**Időjárás / napszak / biom**
- `Weather { type: "rain"|"snow", wetness, intensity, indoors }` a térképen (`types.ts` 294, `mapFormat.ts` 561) – térképszintű, statikus.
- Napszak: **nincs** modell. Csak az égbolt gradiens preset (`skyGradient.ts` `day|dusk|night`) és `renderLook` (sky light). `gameClock` (`clock.ts`) csak futó ms, nincs napóra.
- Biom, évszak: **nincs** a kódban.

**Mentés**: a térkép csak `PropSpec`-et tárol (prop ID, cella, anchor, `scale`, `chance`…). A csatolmányok az asset definíciójához tartoznak → **térkép-migráció nem kell**. A futam-állapot (looted) nem perzisztens böngésző-újratöltésen át.

## 2. Adatséma, perzisztencia, migráció

Új tiszta modul: `src/game/propAttachments.ts` (React/three nélkül) + `propAttachments.test.ts`.

```ts
export type AttachmentWhen = "night" | "day" | "dusk" | "rain" | "snow"
  | `flag:${string}`;   // biom és évszak szándékosan nincs (döntés: 2026-12-07)
export interface PropAttachment {
  id: string;                 // stabil rövid ID (8 hex), a futam-állapot kulcsa; átrendezés nem rontja el
  sprite?: string;            // textúra-set / mappa ID (dísz-kép); ha nincs: az item képe
  item?: string;              // ITEM_TYPES vagy megosztott pickup ID – csak megjelenéshez
  anchor: { u: number; v: number }; // 0..1, u balról, v ALULRÓL (a sprite kivágott képén)
  offsetZ?: number;           // cella, alap 0.01, 0..0.2
  scale?: number;             // 1 = alapmagasság (item: pickup.height, sprite: 0.2 falmagasság); 0.05..4
  flipX?: boolean;
  pickup: string | null;      // felvett item ID, null = dísz
  count?: number;             // alap 1
  chance?: { base: number; mods?: { when: AttachmentWhen; mul: number }[] }; // nincs: mindig ott
  respawn?: { min: number; max: number }; // játékperc; nincs: nem nő újra
}
```

- `PropType` billboard-ága kap `attachments?: PropAttachment[]` (max 12). Csak `kind: "billboard"`-nál értelmezett (cross/panel később).
- `readPropAttachments(raw): PropAttachment[] | undefined` – határok (`u,v` clamp 0..1, `mul` 0..20, `base` 0..1, `min<=max`, ID regex `/^[a-z0-9_-]+$/i`), hibás sor eldobva, nem az egész lista.
- Példányszintű szorzó: `PropSpec.chanceMul?: number` (0..4, alap 1, az editorban csúszka a lerakott propon). Ezzel lehet pl. a városi bokron ritkább a termés – biom-fogalom nélkül.
- Effektív esély: `attachmentChance(att, ctx, chanceMul) = clamp01(base × chanceMul × Π mul_i ha when_i illik)`. (Alternatíva: `scaleChance` odds-szorzó – nyitott kérdés, 7.)
- Elhelyezés-matek ugyanitt: `attachmentLocal(att, parentW, parentH, art: {w,h}) → {x, y, z, w, h}`; `x = (u-.5)·W`, `y = (v-.5)·H` (a sprite középpontjához, ami a billboard pivotja), `z = offsetZ`.

**Perzisztencia**
- Megosztott prop: `sharedProps.ts` `readDefinition` kiegészül `attachments: readPropAttachments(raw.attachments)`-szal (különben a publikálás eldobná). `publishProp` ellenőrzi: minden `sprite` elérhető (`propTextures(world)` / megosztott textúra), minden `item`/`pickup` létező item (`ITEM_TYPES` vagy betöltött shared pickup) – különben hibaüzenet (`assetManager.attachments.missingRef`).
- Beépített prop: `builtinPropAppearance.ts` `look`/`appearanceKeys` billboardnál + `"attachments"`; `readPropAppearance` a közös readerrel validál. `propAppearanceTextureIds` + `builtinOverrideRefs.ts` hozzáadja a csatolmány-sprite-okat (`texture`) és itemeket (`image`/pickup), hogy a felhasználás-követés és törlési védelem lássa őket.
- Alapértelmezett tartalom közvetlenül a `props.ts`-ben is megadható (pl. `deadtree1` taplógombával).
- Release ZIP: `scripts/pull-shared.ts` (~392 `used`), `scripts/releaseClosure.ts`, `scripts/stageRelease.ts` a csatolmányok textúráit és pickup-képeit is a lezárásba veszi. Hiányzó hivatkozás futásidőben: a csatolmány kimarad (console.warn), nem dől el a prop.
- Supabase: nincs séma-változás (definíció JSON). Régi kliens a mezőt figyelmen kívül hagyja; **kockázat**: régi kliensből újrapublikálva elveszik (lásd 7).
- Migráció: nincs; hiányzó mező = üres lista. Opcionális példány-szintű kikapcsolás később: `PropSpec.attachOff?: string[]` (ID-k), csak ha igény lesz.

## 3. Futásidejű renderelés és picking

**Elv:** a csatolmány egy újabb `PropBillboard` mesh **ugyanazzal a pivottal** (pozíció = szülő sprite pozíciója), a geometriája eltolva `(x, y, z)`-vel. Mivel a shader a mesh origója körül forgat, az eltolt pont a szülő síkjában marad és a lokális +z mindig a kamera felé néz → `offsetZ` mindig a néző felé tol.

- `propBillboard.ts`: új `configureLike(parent: PropBillboard)` – a szülő `uniforms`-át (view, icon skála, lift) veszi át, nem számol saját ikon-skálát (különben felülnézetben elcsúszna). Bounding sphere a szülőé, kibővítve.
- Új modul `src/render/viewport/propAttachmentMeshes.ts`:
  - `buildAttachmentMeshes(type, parentSprite, deps)` – a billboard-ágból hívva (`propModels.ts`, egy sor). Anyag: sprite-nál a billboard-anyaggal azonos recept (`markSprite`, `useLightGrid`, alphaTest .5), itemnél az `itemsLoot` pickup-textúrája (`pickupTexture`, glow). Geometria: `PlaneGeometry(w,h).translate(x,y,z)` (flipX: `scale(-1,1,1)`), cache kulcs a placement-tuple JSON-ja.
  - Mesh: `name = "propAttachment"`, `userData.attachmentId = att.id`, `castShadow = false`, `renderOrder` mint a szülőé, a sablon-gyökér gyereke (testvér, nem a sprite gyereke – `canInstance` gyerektelen mesh-t vár).
- `propInstances.ts` `collect`: `userData.attachmentId` mesh-t kihagy (marad egyedi draw, ki-be kapcsolható). A szülő sprite továbbra is instance-olható.
- Model-cache: `onSharedPropsChanged` már újraépíti a változott ID-jű propokat; ellenőrizni, hogy a `propBuildInput` kulcs is érvénytelenül-e (ha nem: `attachmentsKey(type)` hash a kulcsba).
- Láthatóság: `propScene.ts` új `setAttachmentPresence(present: ReadonlySet<string>)` – minden prop-gyökérben a `propAttachment` mesh-eket `visible = present.has(key)`; kulcs `${propIndex}:${attId}`. Szerkesztő módban (variation === null) mind látszik.
- Felülnézet/minimap: a lapos ikon-mód automatikusan működik a közös uniformmal; minimapra nem kerül.
- Árnyék: csatolmány nem vet árnyékot (kicsi, és a depth-anyag másolása felesleges); a kontakt-árnyék a szülőé.
- Picking: `pointerInput.ts` szülő-bejáró ciklusa **előbb** nézi az `attachmentId`-t (a propIndex előtt): ha felvehető és jelen van → `onTouch("attach:<propIndex>:<attId>")`; dísznél nem nyel le kattintást (továbbmegy a propra). `interactionRaycasts.ts` Use: új `{ kind: "attachment", index, id }` cél, hover-szöveg az item nevével. Felvétel-animáció: az `itemsLoot` flyer-mechanizmusa (`spill`/flyers) újrahasznosítva a csatolmány világpozíciójából (opcionális, 4. fázis).

## 4. Asset Manager UI

Új komponensek (külön fájlok, `AssetManager.tsx`-ben csak bekötés):
- `src/editor/PropAttachmentFields.tsx` – a `PropAssetFields` és a `BuiltinPropFields` billboard-nézetében jelenik meg. Lista: hozzáadás (Dísz / Felvehető), duplikálás, törlés, sorrend; soronként: kép-választó (`propTextures` vagy item-lista), `pickup` item-választó, `count`, `scale`, `offsetZ`, `flipX`, esély (`base` csúszka %), módosítók (`when` legördülő: éjjel/nappal/alkony/eső/hó/flag:…, `mul` szám), újranövés (`min`–`max` játékperc, „nem nő újra” jelölő).
- `src/editor/AttachmentAnchorPicker.tsx` – a szülő diffuse képe (2D, checker háttér) nagyítva; a csatolmányok jelölői rajta (kis kép + kereszt). „Horgony” gomb → kattintás a képen beállítja `u,v`-t (kép-koordinátából, v alulról); a jelölő húzható; nyílbillentyű finomhangol. Ugyanaz a `attachmentLocal` matek mint a játékban.
- 3D próbaszoba: a billboard-előnézet mesh-éhez gyerekként a csatolmány-mesh-ek (ott CPU-forgatás van, így a gyerek követi). Kapcsolók: **Nappal / Éjjel / Eső / Hó** és **Mind / Dobás**: „Mind” mindent mutat, „Dobás” véletlen maggal a kiválasztott feltételek szerint sorsol (az `attachmentChance` hívásával); minden sor mellett az effektív esély („35% → éjjel+eső 84%”).
- i18n: `src/i18n/en/assetManager.ts` + `hu/assetManager.ts` (`assetManager.attachments.*`). Keresési horgonyok (`searchAnchor`) a fő mezőkre.

## 5. Esély- és újranövés-modell, mentett állapot

Új tiszta modul `src/game/attachmentState.ts` (+ test):
- Kontextus: `AttachmentContext { time: "day"|"dusk"|"night"; rain: boolean; snow: boolean; flags: ReadonlySet<string> }`. Forrás: `src/game/mapEnvironment.ts` – `rain/snow` a `map.weather` (`!indoors`) alapján; `flag:` a story flagekből (`raiseFlag`).
- **Napszak (döntés):** a fény színe/erőssége/két szöge alapján nem dönthető el, hogy nap, hold vagy alapérték, ezért új, **explicit** `MapFile.timeOfDay?: "day"|"dusk"|"night"`, a térkép fénybeállításai mellett legördülő az editorban. `dayPhase(map)` = a mező értéke, ha hiányzik: `"day"`; az ég-presetből nem következtetünk. Védelem: a hiányzó mezőt az editor jelölten mutatja, és az éjszakai térképek átállítása az ellenőrzőlista tétele. Az editorban opcionális „Tipp” gomb a fény szögéből/színéből javasol értéket (csak javaslat). Később mozgó nap/hold ciklus futásidőben ezt a mezőt írja felül; a csatolmány-logika nem változik.
- Biom, évszak: kimarad. Évszak csak akkor, ha lesz évszak-modell.
- Kulcs: `${levelScope(seed, mapId)}|att ${fullPropIndex}:${attId}` – a meglévő `lootKey` mintára, így `clearLevelKeys` a szint-újrakezdésnél ezt is törli.
- Állapot rekord: `{ present: boolean; cycle: number; pickedAt?: number; nextAt?: number }` (`Map<key, …>`).
- Betöltéskor: `present = roll(key + "#0") < attachmentChance(att, ctx)`; prop `chance` szerint hiányzó propnál nincs rekord. Dísz (`pickup: null`) csak betöltéskor sorsol, nem változik.
- Felvételkor: `present=false`, `pickedAt = gameClock.now()`, `nextAt = pickedAt + lerp(min,max, roll(key+"#t"+cycle))·60000`.
- **Csak pályabetöltéskor (döntés, 2026-12-07):** semmi ne teremjen újra a játékos mellett vagy a szeme láttára. A `tickAttachments` játék közben nem fut, csak a szint (újra)betöltésekor; ott korlátozott ciklusban (max. 50 lépés) addig hívjuk, amíg változik. A pályán töltött idő alatt a felvett csatolmány nem jön vissza.
- Újranövés: `tickAttachments(state, now, ctx)` (betöltéskor): ha `now >= nextAt` → `cycle++`, új sorsolás az **aktuális** kontextussal; ha nem jött ki, újabb `nextAt` (tehát éjjel nagyobb eséllyel „terem”). Betöltéskor hiányzó, de `respawn`-nal bíró csatolmány is kap `nextAt`-ot.
- Más szinten töltött idő: a `gameClock` fut, visszatéréskor a `tick` egyszerre bepótolja (legfeljebb egy ciklus lépésenként, végtelen ciklus nélkül).
- Mentés: a futam-állapot jelenleg memóriában él (mint a `looted`) → ugyanígy; ha a futam-mentés megjelenik, ez a `Map` szerializálható (`[key, rec][]`).
- Hook: `src/game/useAttachments.ts` (mint `useLocks.ts`) – a `useGameState`-ben néhány sor: létrehozás, `present` halmaz átadása a viewportnak (`lootRef`-hez hasonló ref), `pickUpAttachment(propIndex, attId)` reach-ellenőrzéssel (`inPickupReach`, elevációval: a csatolmány magassága), `addToHaul`, napló, `fireEvent({ on: "pickup", item })`, auto-pickup **nem** szedi (csak kattintás/Use).

## 6. Megvalósítási fázisok

Jelölés: **[SZ]** szekvenciális, **[P]** párhuzamosítható. Modell: **Erős** (Opus/Sol – tervezés, shader/instancing, kényes bekötés), **Codex/Go** (mechanikus, kész specifikáció szerint). Minden fázis végén `npm run check`; viewport-fázisoknál `npm run smoke`.

**F0 – Séma és tiszta logika [SZ, elsőként] – Codex/Go, Erős review**
Fájlok: új `src/game/propAttachments.ts`, `src/game/attachmentState.ts`, `src/game/mapEnvironment.ts` + `.test.ts`-ek; `props.ts` (típusbővítés, 1 sor).
Elfogadás: reader határesetek (hibás sor kiesik, clamp), `attachmentChance` szorzás + clamp, `attachmentLocal` négy sarokra, determinisztikus sorsolás azonos kulcsra, respawn-ciklus és bepótlás tesztelve.

**F1 – Perzisztencia és release [P, F0 után] – Codex/Go**
Fájlok: `sharedProps.ts` (`readDefinition`, `publishProp` ellenőrzés), `builtinPropAppearance.ts`, `builtinOverrideRefs.ts`, `scripts/pull-shared.ts`, `scripts/releaseClosure.ts`, `scripts/stageRelease.ts`, i18n hibaüzenet.
Elfogadás: piszkozat → publikálás → másik böngészőben betöltve a mező megvan; beépített `bush2` felülírás csatolmánnyal round-trip; `npm run pack -- --offline` lezárás tartalmazza a csatolmány-textúrát; meglévő tesztek zöldek.

**F2 – Renderelés [P, F0 után] – Erős**
Fájlok: `propBillboard.ts` (`configureLike`), új `propAttachmentMeshes.ts`, `propModels.ts` (1 hívás + dispose), `propInstances.ts` (`collect` kihagyás), `propScene.ts` (`setAttachmentPresence`), szükség esetén `propModelInputs.ts` kulcs.
Elfogadás (böngésző, képernyőkép): fán a gomba minden körbejárási szögből a törzsön marad, nincs z-fighting súroló szögben sem; felülnézetben a helyén van; `spec.scale`/`rotation` mellett is; instancing be/ki azonos kép; draw-call növekedés mérve (`frameDebug`).

**F3 – Futásidejű állapot [P, F0 után; F2-vel párhuzamos] – Erős (useGameState bekötés), Codex a hookra**
Fájlok: új `useAttachments.ts`, `useGameState.ts` (kis bekötés), `levelRestart` használat, `mapFormat.ts`/`types.ts` `timeOfDay` mező reader + `PropSpec.chanceMul`.
Elfogadás: azonos seed → azonos jelenlét; felvétel után eltűnik, `respawn` letelte után (gyorsított teszt-értékkel) újra sorsol; szint-újrakezdés visszaállítja.

**F4 – Picking és felvétel [SZ, F2+F3 után] – Codex/Go**
Fájlok: `pointerInput.ts` (`attach:` touch), `interactionRaycasts.ts` (Use cél, hover-név), `App.tsx`/touch-elosztó (1–2 sor), opcionálisan `itemsLoot.ts` flyer újrahasznosítás.
Elfogadás: kattintás a gombára közelről → inventoryba kerül, naplóbejegyzés; messziről „túl messze”; dísz kattintása a propra megy tovább; Use a legközelebbi csatolmányt is felveszi.

**F5 – Asset Manager UI [P, F0+F1 után; F2–F4-gyel párhuzamos] – Codex/Go az űrlapra, Erős UX-review**
Fájlok: új `PropAttachmentFields.tsx`, `AttachmentAnchorPicker.tsx`, `PropAssetFields.tsx` és `BuiltinPropFields.tsx` (beillesztés), `AssetManager.tsx` (előnézeti gyerek-mesh + feltétel-kapcsolók, kis blokk), i18n en/hu.
Elfogadás: horgony kattintással beáll, húzható; esély/mod szerkesztés azonnal frissíti az effektív %-ot; Éjjel/Eső kapcsoló + Dobás változatos eredményt ad; csak olvasható módban szerkesztés tiltva.

**F6 – Térkép-környezet mezők [P, F3-mal együtt is] – Codex/Go**
Fájlok: `mapFormat.ts` (reader hívás), `types.ts`, `src/editor/inspector/MapFields.tsx` (napszak legördülő + „Tipp” gomb), prop-inspector (`chanceMul` csúszka), i18n.
Elfogadás: régi térkép változatlanul tölt (napszak hiányzik → „nappal”, jelölve); mező mentés/újratöltés; `structureKey` nem változik tőle (nem kell újraépítés).

**F7 – Tartalom, dokumentáció, ellenőrzés [SZ, utolsó] – Erős**
`deadtree1` taplógomba (éjjel ×2, eső ×1.5, respawn 20–40 perc), `bush2` ark gyümölcs, egy sír-kereszt dísz; `ASSET-MANAGER.md`/`EDITOR.md` rövid szakasz, `CODEMAP.md` új modulok; egy magyar tétel a `releaseNotes.ts` legfelső kiadásában; `- [ ]` ellenőrző pont a `concept/verification-checklist.md`-ben; smoke.

**F8 (később, külön döntés) – NPC-csatolmányok.** Az actorok sheet-alapú, irányfüggő képkockákkal mennek (`actorRendering.ts`); a horgony képkockánként/irányonként más → külön terv.

## 8. Ülő- és lógóhelyek, pihenő lények (döntés: 2026-12-07)

**Elv:** az asset adja a *helyet*, a térkép adja a *lakót*.

**Ülőhely (perch), egységesen az Asset Managerben**
- Bármely asseten megjelölhető, egy felületen, ugyanazzal a listával: billboard prop (fa, bokor, kerítés-sprite, sír), 3D prop (csontváz-halott, hídpillér, kripta), fal-/padló-/mennyezet-textúra (eresz, tartógerenda, búzamező talaja).
- Mezők: `id`, `pose: "sit" | "hang"`, `tags: string[]` (élőhely-címkék, pl. `grave`, `field`, `pier`, `tree`), `facing?` (merre néz a leszálló), `capacity` (alap 1).
- Pozíció forrás szerint (belül más, kívül egységes):
  - billboard: UV-horgony a sprite-on, a csatolmány-matekkal (`attachmentLocal`), a lény billboardként a szülő síkjában marad;
  - 3D prop: pont a modell lokális terében (a próbaszobában kattintással a felületre);
  - textúra: a textúra UV-jén pont(ok) vagy **terület + sűrűség** (pl. búzamező: cellánként 0–2 véletlen pont a padlón), a térképen minden olyan felületen, ahol a textúra szerepel.
- Tárolás az asset definíciójában (`perches?: PerchSpec[]`), mint az `attachments` – térkép-migráció nem kell.

**Lakók: a térkép spawn-táblája**
- `MapFile.creatures?: { actor: string; tags?: string[]; chance: { base; mods } ; max: number; respawn? }[]` – milyen lény, mely címkéjű helyekre, milyen eséllyel, legfeljebb hány.
- Ugyanaz az esélymodell, mint a csatolmányoknál: `base × chanceMul × mods` (`night`, `dusk`, `day`, `rain`, `snow`, `flag:`), a sorsolás pályabetöltéskor.
- Ugyanaz az asset más lakót kap térképenként: falusi sír → pillangó, temetői sír a kripta mellett → holló; kazamata csontváza → holló; búzamező → seregély; hídpillér → sirály.
- A lény illik a helyre, ha a `pose` egyezik a lény képességével (denevér: `hang`, madár/rovar: `sit`) és a címkék metszik egymást.

**Viselkedés: a lény mindig NPC (döntés: 2026-12-07)**
- A pihenés az NPC egyik állapota, nem csatolmány: ugyanaz a példány ül, felriad, repül, ugyanazzal az életerővel és provokáltsággal. Az ülőhely csak pozíció.
- Állapotok: `perched` → `startled` (felrepül, eltávolodik) → `flying` (kering, `calmMs` után új szabad helyet keres) → `perched`.
- Felriasztja: hang/zaj (lövés, harc, ajtó, robbanás – hangforrás-sugár), eldobott tárgy a közelben, a csapat X cellán belül, egy NPC a közelben, találat.
- Lényenként a meglévő kapcsolók: denevér `neutral` (találattól ellenséges, riasztástól csak elrepül); holló, sirály `neutral` vagy `passive`; seregély `passive`. Új kapcsoló: `ambient` (díszlény: nem célozható, nem blokkol, nem harcol) – pl. pillangó; jelölőnégyzet az NPC-szerkesztőkben.
- A pihenő lény nem foglal földi/légi cellahelyet; repülés közben a légi réteg szabályai érvényesek.
- Rajzolás: billboard-ülőhelyen a szülő síkjában (csatolmány-matek), máshol a világponton. A `hang` póz sprite-sort kér (lógás); ha a lapon nincs, a lény csak `sit` helyekre mehet.

**Fázisok**
- **F9 – Ülőhely-séma és Asset Manager UI [SZ, F5 mintájára]** – Codex: `PerchSpec` reader + tesztek; egységes „Ülőhelyek” panel billboardhoz (UV), 3D prophoz (pont a modellen), textúrához (pont / terület + sűrűség). Erős review a UX-re.
- **F10 – Pozíció-feloldás [P, F9 után]** – Erős: minden térképen a perch-ek világpozíciója (billboard-sík, prop-mátrix, textúrás felületek), cellánkénti index.
- **F11 – Térkép spawn-tábla + szerkesztő [P, F9 után]** – Codex: `MapFile.creatures` reader, térkép-panel (lény, címkék, esély+mods, max).
- **F12 – Pihenő/felriasztás AI és rajzolás [SZ, F10+F11 után]** – Erős: állapotgép, riasztó-források (hang, eldobott tárgy, csapat, NPC, találat), leszállás/felszállás animáció.
- **F13 – Tartalom [SZ, utolsó]** – holló, pillangó, seregély, sirály sprite-ok; denevér lógó sora; mintatérképek (falu, temető, kazamata, mező, híd).

## 7. Kockázatok, nyitott kérdések

- **Régi kliens törli a mezőt:** a `readDefinition` fehérlistás; egy régebbi build-ből újrapublikált prop elveszíti a csatolmányokat. → Kód előbb élesbe, tartalom utána; a publikálás figyelmeztet, ha a szerver-revízió több mezőt tartalmaz, mint amit ismer (opcionális).
- **Retexture / trim:** a `PropSpec.texture` másik képre cserélheti a billboardot, és a `texture:process --trim` megváltoztatja a kép kivágását → a horgonyok elcsúsznak. Javaslat: más textúrával felülírt példányon a csatolmányok kikapcsolva, vagy a horgonyt a textúra mellé kötni (kérdés).
- **Instancing:** a csatolmányok nem instance-oltak; sok fa × sok csatolmány draw-call. Mérés F2-ben; ha kell, csatolmány-szintű `InstancedMesh` (azonos geometria-kulcs szerint) vagy távolsági elrejtés.
- **Felülnézeti ikon-mód:** a szülő uniformjainak megosztása kritikus (`configureLike`); tesztelendő.
- **Mul vs odds:** a `base × mul` 1 fölé szaladhat és clampel; az `odds` (`scaleChance`) simább és a hangulattal is konzisztens. Döntés kell (javaslat: `mul` a felületen, belül odds).
- **Napszak (eldöntve):** explicit `MapFile.timeOfDay`, nincs következtetés a fényből. Nyitott: kell-e futás közbeni napszak-váltás (akkor a `tick` újraszámol)? Biom/évszak kimarad.
- **Eső beltéren:** a `weather.indoors` térképszintű; fedett cellában álló bokornál is „eső” lesz. Elfogadható-e?
- **Auto-pickup mód:** javaslat, hogy csatolmányt csak kattintás/Use vegyen fel (lépés nem); megerősítendő.
- **Kulcs stabilitása:** a `fullPropIndex` a térkép szerkesztésekor eltolódik (mint a loot-nál) – futam közben nem gond.
- **Prop `chance` és csatolmány:** hiányzó propon nincs csatolmány; a hangulat (`clutter`) hasson-e a csatolmányokra is? (Javaslat: nem.)
- **Cross/panel billboardok**, kerítés (`kind: "fence"`): most csak `billboard`; bővítés később.

**Kapcsolódó, de nem része a tervnek:** a talajon álló véletlen összetevők (mocsárszirom, tőzeggomba, galóca, szén) a meglévő `MapItem` + `chance` / variációs mechanizmusra épülnének (esetleg ugyanazzal a `chance.mods` + `respawn` modellel, a `attachmentState` sorsolóját újrahasznosítva), az ellenséges zsákmány (denevérszárny, goblinfül, szemgolyó) pedig az actor-roncs loot-táblákon (`LOOT_TABLES`, `rollLoot`) keresztül jön. A komponens-zsákok (zsák1–3) sima loot-tárgyak, nem konténerek.
