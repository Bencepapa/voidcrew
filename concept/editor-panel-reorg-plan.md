# Szerkesztő jobb panel, Fájl menü és Debug panel átrendezése: terv

Állapot: csak terv, a kódhoz még nem nyúltunk (2026-12-09, `fantasy-ui` ág).
Érintett fájlok: `src/editor/inspector/MapFields.tsx`, `src/components/MapRenderSettings.tsx`, `src/components/DebugPanel.tsx`,
`src/editor/FloatToolbar.tsx`, `src/editor/SharedEditor.tsx`, `src/render/viewport/settings.ts`, `src/game/renderLook.ts`,
`src/components/fantasy/FantasySettings.tsx`, `src/App.tsx`.

---

## 1. Amit a kód olvasása tisztázott

### 1.1 Pályaválasztó a Pályabeállítások > Megjelenés alatt
- Hol van: `MapFields.tsx:68-82`. A `MapList` két forrásból listáz:
  - **helyi pályák**: `MAPS` (a repó `src/maps/<world>/*.json` fájljai és az ebben a munkamenetben készült pályák), `mapIds()` → `mapStore.ts:245`;
  - **megosztott fejek**: `useSharedMapHeads(world)`. Ez csak akkor jelenik meg, ha a Debug „A legfrissebb megosztott tartalom automatikus betöltése” be van kapcsolva (`autoSharedPrefs`, `MapFields.tsx:43`).
- Gombok: Új pálya, Mentés másként, Átnevezés. Mind a `MapDialog`-ot nyitja (`App.tsx:1971-1992`). A „Cím mutatása belépéskor” a `MapFile.showTitle` mező, nem fájlkezelés.
- Miért került ide: a régi „Map” eszköz (méret és deckek) panelje olvadt bele a Pályabeállításokba (lásd a `App.tsx:1883` megjegyzést). Fájlkezelésnek **nem itt a helye**.

### 1.2 „Megosztott pályák” a Fájl menüben
- `FloatToolbar.tsx:110` egy külön blokkba teszi a `p.shared` elemet. Ez a `SharedEditor` gombja (`SharedEditor.tsx:96`), és a `sharedButton` osztályt kapja (`sharedAuth.ts:329`: `px-3 py-2`, alap betűméret). Ezért nagyobb, mint a menü többi eleme (`text-[11px]`).
- A párbeszédablak (`SharedEditor.tsx:97-145`) tartalma: bejelentkezés, „Megosztott pálya mentése” (publikálás), „Mentés új pályaként” (`copy-<uuid>` id), magyarázó szövegek, a „Textúra feltöltése: az Assetekben” link, „Lista és textúrák frissítése”, végül a fejlista helyenként csoportosítva (`MapList`). A listában csak a beépítettnél **újabb** revíziók szerepelnek (`SharedEditor.tsx:70`).
- **„Lista és textúrák frissítése”**: a `refresh()` (`SharedEditor.tsx:61-75`) a fejlistát mindig újratölti. A textúrákat és a képeket viszont `loadOnce` révén oldalbetöltésenként csak egyszer, és csak `autoLoadShared()` mellett. A második kattintástól tehát **csak a pályalista frissül**. Kis frissítés-ikonnak ez elég, a „textúrák” szó félrevezető.
- A Fájl menü „Mentés” pontja csak DEV módban látszik (`FloatToolbar.tsx:106`, lemezre ír: `mapStore.ts:216`). Kiadott oldalon a mentés egyetlen útja a megosztott publikálás.

### 1.3 Megosztott tár: törlés és átnevezés
- A `void_maps` tábla csak hozzáfűzhető: van select és insert, de nincs update és delete (`supabase/shared-editor.sql:16-23`). A `void_map_heads` nézet az (world,id) szerinti legutolsó revíziót adja.
- **Átnevezéshez nem kell DB-változás.** Új revíziót kell menteni ugyanazzal a törzzsel, a törzsben átírt `place`/`name` értékkel és új `title` mezővel („Hely – Név”, `sharedMaps.ts:47`). Az id változatlan marad. Az „áthelyezés másik pálya alá” ugyanez, csak a `place` változik.
- **Törléshez kell DB-változás** (lásd 5.2).

### 1.4 Debug panel tételek
| Tétel | Mi ez valójában | Hivatkozás |
|---|---|---|
| Fényminták mezőnként | `settings.lightGridDensity`, a megjelenítő tartaléka. A pálya saját értéke már megvan: `MapFile.lightGridDensity` („Előszámított fény”, `MapFields.tsx:96`). **Duplikátum.** | DebugPanel.tsx:372 |
| Égbolt szórt fénye | `skyDomeIntensity`, render-kulcs (a pályával mentődik). **Kétszer szerepel:** MapRenderSettings.tsx:261 és DebugPanel.tsx:375 | renderLook.ts:27 |
| Fényvisszaverődés | `lightBounce`, render-kulcs (mentődik) | DebugPanel.tsx:374 |
| Hatirányú fényprobe-csillogás | `probeReflections`, nem mentődik. Csak `lightGridMode === "directional"` és bekapcsolt `bakedLights` mellett működik. | GameViewport.tsx:515, bakeInputs.ts:55 |
| Hajófestés | `shipAccent` és `accentMinSat` (sci-fi festés). Fantasyban is fut: `accentOf(seed)` | App.tsx:3024, frameLoop.ts:571-582 |
| Alaptextúrák | A `MapFile.textures` egy második felülete. A Megjelenés már tartalmazza (`MapFields.tsx:111-118`), **kivéve** az `accent` textúrát és az `accentRatio` csúszkát (az `accentRatio` render-kulcs) | DebugPanel.tsx:409-447 |
| Színvilág (debug) | `postLookOff`, ugyanaz a kapcsoló, mint a LookFields „Színvilág ki (csak megjelenítés)” (`MapFields.tsx:121`). **Duplikátum.** Nem LUT, hanem paraméteres színkorrekció (`render/colorGrade.ts`) | DebugPanel.tsx:449-455 |
| Fejlámpa erőssége | `pointLightIntensity`. **Nem a Debugban van**, hanem a Pályabeállítások > Fény alatt (`MapRenderSettings.tsx:36`). **Nincs** a `RENDER_NUMBER_KEYS`-ben, ezért a „Mentés a pályába” **nem menti**. Ez hiba. | renderLook.ts:7-45 |
| Megosztott fájlok gyorsítótára | A service worker gyorsítótárának állapota és ürítése (`editor/sharedServiceWorker`). Hasznos, marad. | DebugPanel.tsx:782 |
| Kísérleti | 6 kapcsoló (`renderExperiments.ts`) és az FPS-számláló. Az FPS-számláló már a Beállításokban is megvan (`FantasySettings.tsx:152`). | RenderExperimentControls.tsx |
| Tárgyfelvétel (debug) | A játékos tárolt választása (`playPrefs`), ugyanaz, mint a Beállítások > Játékmenet (`FantasySettings.tsx:163`). **Duplikátum.** A pályáé (`MapFile.pickup`) a Megjelenés alatt van. | DebugPanel.tsx:765-778 |
| Hangpróba | Howler próbahangok és a HRTF kapcsoló. A HRTF nincs tárolva (`audio/engine.ts:237`). | AudioProbeSection.tsx |

### 1.5 A két mentési modell (fontos!)
- A `MapFields` mezői (`mapLook`) **azonnal a pályafájlba** kerülnek, visszavonhatóan (`changeMapLook`, `App.tsx:1948`).
- A `MapRenderSettings` mezői csak a **munkamenet** `settings` állapotát írják. A pályába a „Mentés a pályába” gomb viszi őket (`saveRender`, `App.tsx:1900-1925`, `pickRender`). Ez nincs visszavonásban, és nem jelzi a mentetlen állapotot.
- Az átrendezés után egy csoportban mindkét fajta mező lesz, ezért a modellt egységesíteni kell (2. fázis).

### 1.6 Precedencia jelenleg
`App.tsx:319-336`: `DEFAULT_SETTINGS` → `worldDefaults` → `map.render` → `loadPlayerView()`. A grafikai értékek a `DEFAULT_SETTINGS`-ben vannak (`...DEVICE_GRAPHICS`).
- A tükröződésnél **már jó** az ÉS-logika: `effectiveReflectionModes` (`reflectionMode.ts:22-37`) a `map.surfaceSsr && graphics.surfaceSsr` alakot használja.
- **Szabálysértés:** a `sunBeams` és a `bobEnabled` egyszerre render-kulcs (pálya) és játékos-kulcs (`playerViewPrefs.ts:7`). A játékos értéke **felülírja** a pályáét, így a játékos bekapcsolhatja azt, amit a pálya kikapcsolt.
- A sci-fi világnak **nincs Beállítások ablaka** (`FantasySettings` csak fantasyban, `App.tsx:293`, `FantasyScreen.tsx:208`). Ott a grafikát jelenleg csak a Debug „Grafika” csoportjában lehet állítani.

---

## 2. Javasolt végső panelfa

### 2.1 Fájl menü (`FloatToolbar.tsx:103-112`)
```
Fájl
├─ Új pálya…
├─ Pályák…            (térképkezelő ablak, Ctrl+O)
├─ Mentés             (Ctrl+S; DEV: lemezre ÉS/VAGY megosztott; kiadott oldalon: megosztott)
├─ Mentés másként…
├─ Letöltés (JSON)
├─ Pálya tulajdonságai
└─ Kilépés a szerkesztőből
```
A „Megosztott pályák” blokk és a nagy gomb megszűnik. A bejelentkezés állapota a térképkezelő fejlécébe kerül.

### 2.2 Térképkezelő ablak (új: `src/editor/MapManager.tsx`, a `SharedEditor` helyett)
- Fejléc: világ neve, bejelentkezés állapota (név / Bejelentkezés / Kijelentkezés), **↻ ikon** (csak a fejlista frissítése), szűrőmező.
- Opcionális sáv („banner”): a hálózatról jövő üzenet, például „Újabb verzió érhető el: v37”. Lásd a 7. kérdést.
- Táblázat helyenként csoportosítva, összecsukható csoportokkal (a `MapList` csoportosítását tovább lehet használni):

| Pálya (hely) | Pályarész | Forrás | v | Mentette | Mikor | ✎ | 🗑 |
|---|---|---|---|---|---|---|---|

  - Forrás: *beépített* (`src/maps`), *megosztott* (újabb fej), *helyi, mentetlen* (ebben a munkamenetben készült). Az azonos id-jű beépített és megosztott pálya egy sor (a nagyobb revízió).
  - Sorra kattintás: megnyitás. A mentetlen szerkesztésekre figyelmeztet (`hasUnsavedEdits`).
  - ✎: soron belüli átnevezés (hely + név, hely-javaslatok a `placesOf()` alapján).
  - 🗑: törlés megerősítéssel (5.2).
- Lábléc: kis gombok, magyarázó szöveg nélkül (a szöveg `title` tooltipbe kerül): **Mentés**, **Mentés másként**. A publikálási hibák (`blocked`, `SharedEditor.tsx:119-129`) és az ütközési kérdés (`publishConflict`) maradnak.
- Kikerül: „Textúra feltöltése: az Assetekben” (`SharedEditor.tsx:131`), `publishHint`, `copyHint`, `refreshHint`.
- A `SharedEditor.tsx:43-56` logikája (újabb verzió felajánlása) marad, csak a ablakon kívül fut.

### 2.3 Eszközbeállítások > Pályabeállítások
(⊕ = új vagy áthelyezett, ⚙ = a „Haladó” részben, ✱ = most kerül a pályába mentésre)
```
Pályabeállítások
├─ Elhelyezés            méret ±N/S/W/E                                  (változatlan)
├─ Megjelenés            betöltőkép, kiemelés (hue, ±), alaptextúrák (fal, ⊕kiemelő fal + arány,
│                        padló, plafon, ajtó, keret, liftajtó, ablak), égbolt kép
│                        ⚙ Falak: faltípus, dombormű módja, falmagasság, dombormű mélység (MapFile.reliefDepth),
│                          dombormű/AO csúszkák, ferde él, elmozdítás, varratsimítás (ReliefSeamFields)
│                        ⚙ Padló: padló dombormű, padló normál
│                        ⚙ Anyag: érdesség, fémesség, normál erősség
├─ Színvilág ⊕           LookFields (preset, erősség, Haladó, másolás/beillesztés, „ki (csak megjelenítés)”)
├─ Fények                pályafények, környezeti fény, köd színe / kezdete / vége
│                        ⊕ Fejlámpa: bekapcsolva induláskor, szín, ✱erősség (pointLightIntensity)
│                        ⊕ Izzás (bloom) [kapcsoló ✱bloom] → erősség, küszöb (csak bekapcsolva látszik)
│                        ⚙ fényminták/mező (MapFile.lightGridDensity), ambient rács (lightGridAmbient),
│                          fényvisszaverődés (lightBounce), égbolt szórt fénye (skyDomeIntensity: EGYETLEN példány)
├─ Napszak és égbolt     ⊕ Napszak (logikai: nappal/alkony/éjjel; volt „Csatolmányok napszaka”) + Tipp
│                        fény-preset (beállítja a lenti értékeket), nap erőssége, iránya, magassága, színe,
│                        napnyalábok [kapcsoló] → gomolygás, erősség, por…, fénysugarak a nap felől (godRays)
├─ Időjárás ⊕            WeatherFields, LightningFields, ⊕„Villámcsapás” tesztgomb (volt Debug > Fények)
├─ Tükröződés ⊕          szobatükröződés (MapFile.roomReflections), felületi SSR (MapFile.surfaceSsr),
│                        ✱hatirányú probe-csillogás [kapcsoló] → erősség, minták/cella
│                        (mindegyik mellett szürke jelzés: „a Grafika beállítás kikapcsolta”)
├─ Kamera ⊕              ✱látószög, ✱halszem, ✱lépésidő, ✱szemmagasság, ✱kamera hátrahúzása, fej billegés
├─ Füst ⊕                ✱gomolyagok stílusa, ✱ütközés fallal / tárgyakkal, ✱„Az NPC-k félretolják a füstöt”
├─ Lények megjelenése    CreatureSpawnFields                                     (változatlan)
├─ Hang                  ⊕✱hátsó tompítás, ⊕✱terem-visszhang mértéke; akusztikai zónák (AcousticsFields)
├─ Zene ⊕                MapMusicFields
└─ Játék                 tárgyfelvétel (MapFile.pickup), cím mutatása belépéskor (showTitle)
```
A „Mentés a pályába / Törlés” gombsor (`MapRenderSettings.tsx:295-302`) megszűnik, ha a 2. fázis elkészül.

### 2.4 Debug panel (végállapot)
```
Debug
├─ nyelv, kiadási jegyzetek, világ, szerkesztés / letöltés          (változatlan)
├─ Fények (diagnosztika)  előszámított világítás ki/be, fényprobe-ok mutatása, rács mód (irányított/kocka),
│                         gyors előszámítás minta/mező, tesztgömb cubemap, szoba-cubemap felületeken,
│                         szoba felvételi kockájának mutatása
│                         [Hajófestés + kiemelés min. telítettség: csak sci-fi]
├─ Sötét fantasy hangulat (változatlan)
├─ Grafika               marad, amíg a sci-fi-nek nincs Beállítások ablaka (lásd 4.)
├─ Játék és tesztelés    automatikus megosztott betöltés, rácsmozgás, célzós minijáték, halhatatlanság, noclip,
│                         fekete háttér, háttér vizsgálata, szkenner, inaktív ellenfelek, NPC-k visszaállítása,
│                         (fantasy) mozsarak, pálya újraindítása          — tárgyfelvétel KIKERÜL
├─ Megosztott fájlok gyorsítótára   (marad)
├─ Hang                  gyorsbeállítások (változatlan) + ⊕HRTF kapcsoló (a Hangpróbából)
├─ Történet              (marad)
├─ Változat és hangulat  (marad)
└─ Statisztika           ⊕FPS-számláló kapcsoló a tetején; a statisztika változatlan
```
Kikerül: Alaptextúrák, Színvilág, Nézet és kamera, Füst, Hangpróba, Kísérleti.

---

## 3. Beállításonkénti tábla

Jelölések: **ÁT** = áthelyezés, **TÖR** = törlés, **MARAD**. A „Mentés” oszlop: P = pályafájl, J = játékos (böngésző), E = eszköz (graphics), — = munkamenet.

| Beállítás (kulcs) | Most | Lesz | Művelet | Mentés most → lesz |
|---|---|---|---|---|
| Pályaválasztó, Új/Mentés másként/Átnevezés | MapFields:68-79 | Fájl menü + Térképkezelő | ÁT | — |
| Cím mutatása belépéskor (showTitle) | MapFields:80 | Játék | ÁT | P |
| Tárgyfelvétel – pálya (pickup) | MapFields:83 | Játék | ÁT | P |
| Időjárás, villám | MapFields:91-92 | Időjárás | ÁT | P |
| Zene | MapFields:93 | Zene | ÁT | P |
| Szobatükröződés, felületi SSR | MapFields:94 (MapReflectionFields) | Tükröződés | ÁT | P |
| Csatolmányok napszaka (timeOfDay) | MapFields:95 | Napszak és égbolt („Napszak”) | ÁT + átnevezés | P |
| Előszámított fény, ambient | MapFields:96-97 | Fények ⚙ | ÁT | P |
| Dombormű mélység (MapFile.reliefDepth) | MapFields:119 | Megjelenés ⚙ Falak | ÁT | P |
| reliefDepth (megjelenítő tartalék) | MapRenderSettings:47 | — | TÖR (a MapFile-é az egyetlen) | — |
| Varratsimítás | MapFields:120 | Megjelenés ⚙ Falak | ÁT | P |
| Színvilág (LookFields) | MapFields:121 | Színvilág csoport | ÁT | P |
| Falak / Padló / Anyag csoportok | MapRenderSettings:180-219 | Megjelenés ⚙ | ÁT | P (render) |
| Fejlámpa be (headlamp), szín | MapRenderSettings:282-291 (Játék) | Fények > Fejlámpa | ÁT | P |
| Fejlámpa erőssége (pointLightIntensity) | MapRenderSettings:36 (Fény) | Fények > Fejlámpa | ÁT + render-kulcs | — → P |
| Fej billegés (bobEnabled) | MapRenderSettings:292 | Kamera | ÁT | P ÉS J (lásd 4.) |
| glowStrength / glowThreshold | MapRenderSettings:83-84 | Fények > Izzás | ÁT + új `bloom` kapcsoló | P |
| godRays | MapRenderSettings:85 | Napszak és égbolt | ÁT | P |
| skyDomeIntensity | MapRenderSettings:261 **és** Debug:375 | Fények ⚙ (egy példány) | ÁT, a Debug példánya TÖR | P |
| lightBounce | Debug:374 | Fények ⚙ | ÁT | P |
| lightGridDensity (megjelenítő) | Debug:372 | — | TÖR (a MapFile.lightGridDensity marad) | — |
| lightGridQuickDensity, lightGridMode, bakedLights, showLightProbes | Debug:356-373 | Debug > Fények | MARAD | — |
| Villámcsapás gomb | Debug:376 | Időjárás | ÁT | — |
| probeReflections + strength + density | Debug:379-381 | Tükröződés | ÁT + render-kulcsok | — → P |
| reflectionTestCubemap, showRoomReflectionCube | Debug:382,384 | Debug > Fények | MARAD | — |
| roomMaterialReflections | Debug:383 | Debug > Fények | MARAD (kérdés: 4.) | — |
| Hajófestés (shipAccent), accentMinSat | Debug:385-405 | Debug, csak sci-fi | elrejtés fantasyban + `shipAccent=null` fantasyban (App.tsx:3024) | — |
| Alaptextúrák (wall…window, sky) | Debug:409-447 | — | TÖR (megvan a Megjelenésben) | P |
| Kiemelő textúra (textures.accent) + accentRatio | Debug:416-417 | Megjelenés (textúrák) | ÁT | P |
| Színvilág ki (postLookOff) – debug | Debug:449-455 | — | TÖR (megvan a LookFields-ben) | — |
| Sötét fantasy hangulat (postDark…) | Debug:457-529 | Debug | MARAD | J |
| Grafika csoport | Debug:531-675 | Debug (egyelőre) | MARAD, lásd 4. | E |
| fov, fisheye, moveDurationMs, eyeHeight, cameraPullback | Debug:79-94 | Kamera | ÁT + render-kulcsok | J/világ → P (alap), a J felülírja |
| decalsEnabled, vegetationImpostors (+táv) | Debug:682-684 | — | TÖR (a Beállításokban megvan; a táv a presetből jön) | J/E |
| geometryView | Debug:685-699 | — | TÖR (a szerkesztő lebegő sávjában megvan: FloatToolbar:77-85) | — |
| showNormals/showMetal/showGlow/showAO | Debug:700-703 | — | TÖR, a kóddal együtt (mindig igaz) | — |
| smokeStyle, smokeWalls/Props/Actors | Debug:707-731 | Füst | ÁT + render-kulcsok; „robotok” → „NPC-k” | — → P |
| Tárgyfelvétel – játékos | Debug:765-778 | — | TÖR (Beállítások > Játékmenet) | J |
| autoShared, gridMovement, aimMiniGame, immortal, noclip, backing×2, scanner, enemiesInactive, resetEditorActors, mortars, restart | Debug:736-764 | Debug | MARAD | — / J |
| Megosztott fájlok gyorsítótára | Debug:782 | Debug | MARAD | — |
| Hang (volume, mute, zene, rear, reverb) | Debug:784 | Debug | MARAD (gyors) | J |
| rearStrength, reverbAmount – pályaszint | — | Pálya > Hang | ÚJ | → P |
| Hangpróba gombok | Debug:786 | — | TÖR (AudioProbeSection + audioProbe.ts) | — |
| HRTF | AudioProbeSection:39-42 | Debug > Hang (+ Beállítások > Hang ⚙?) | ÁT | — → J |
| Kísérleti 6 kapcsoló | Debug:823 | — | TÖR a kóddal együtt (lásd 6.) | — |
| FPS-számláló | Debug > Kísérleti | Debug > Statisztika + Beállítások (már ott van) | ÁT | — |

### Grafika: Debug ↔ Beállítások (`FantasySettings.tsx:83-126`)
- **Csak a Debugban** van: `particleEvery` (részecskefrissítés), `doorDetail` (nem `Graphics`-kulcs, nem mentődik), `sunBeamMode`, `vegetationImpostorDistance`.
- **Csak a Beállításokban** van: fényerő, AO-erősség, teljes képernyő, napnyalábok (játékos), FOV, halszem, billegés.
- Javaslat: a `particleEvery` és a `sunBeamMode` kerüljön a Beállítások ⚙ részébe. A `doorDetail` maradjon a Debugban (diagnosztika). A Debug „Grafika” csoport **maradjon**, amíg a sci-fi világ nem kap Beállítások ablakot, utána törölhető (lásd a kérdéseket).

---

## 4. Precedencia: hatásos érték (új: `src/render/effectiveSettings.ts` + teszt)

**Szabály:** a pálya soha nem kapcsolhat be olyan funkciót, amit a globális (eszköz vagy játékos) beállítás tilt. A pálya csak azt dönti el, van-e értelme a funkciónak az adott pályán.

Rétegek: kód alapérték → világ (`worldDefaults`) → pálya (`map.render`, MapFile mezők) → játékos (`playerViewPrefs`, `lens`) → eszköz (`graphics.ts`).

| Fajta | Képlet | Példák |
|---|---|---|
| Funkciókapcsoló | `eff = eszközEngedi && pályaAkarja && (játékosAkarja ?? true)` | surfaceSsr, roomReflections, probeReflections, sunBeams, bloom, bob |
| Minőségi plafon | `eff = min(pálya/játékos érték, eszköz plafon)` | viewDistance (`effectiveViewDistance` már így működik) |
| Kényelmi érték | `eff = játékos ?? pálya ?? világ` | fov, moveDurationMs, fisheye |
| Pálya-tartalom | `eff = pálya ?? világ` | köd, fények, napszak, füst, fejlámpa |
| Hang | `eff = pálya érték × játékos szorzó (alap 100%)`, `reverbOn=false` → 0 | rear, reverb |

Konkrét lépések:
1. A pálya és a játékos kulcsait szét kell választani ott, ahol most ütköznek. A `sunBeams` és a `bobEnabled` játékos oldali tárolása legyen külön mező (`playerSunBeams`, `playerBob`) vagy külön objektum. Az `App.tsx:319-336` ne a `...loadPlayerView()` szórással írja felül őket, hanem a `resolveViewSettings(base, mapRender, player, graphics)` hívással.
2. `effectiveReflectionModes` (`reflectionMode.ts:22`) bővítése: `probe: graphics.reflectionMode !== "off" && map.probeReflections && bakedLights && lightGridMode === "directional"`. A `GameViewport.tsx:515` és a `bakeInputs.ts:55` ezt használja.
3. Bloom: nincs rá eszköz-kulcs. Javaslat: új `Graphics.bloom` (a Low preset ki, a többi be). Lásd a kérdéseket.
4. A szerkesztő ugyanazt a függvényt hívja, és a tiltott funkció mellé szürke megjegyzést ír: „Ki: a Grafika beállítás tiltja”. A pálya jelölőnégyzete szerkeszthető marad, mert a pálya szándékát menti.

---

## 5. Mentett pályák: migráció

### 5.1 Új render- és pályamezők
- A `RENDER_NUMBER_KEYS` (`renderLook.ts:7`) bővül ezekkel: `pointLightIntensity`, `probeReflectionStrength`, `probeReflectionDensity`, `fov`, `fisheye`(?), `moveDurationMs`, `eyeHeight`, `cameraPullback`.
- A logikai és szöveges mezők bővülnek (`RenderLook`, `cleanRenderLook`, `pickRender`, `renderDefaults` – a kulcslista **háromszor** szerepel, egyetlen konstansba kell vonni): `bloom`, `probeReflections`, `smokeStyle`, `smokeWalls`, `smokeProps`, `smokeActors`.
- Új MapFile mező: `audio?: { rear?: number; reverb?: number }` (`mapFormat.ts`, a `timeOfDay` mintájára, `mapFormat.ts:592`).
- **Visszafelé kompatibilitás:** a mező hiánya a megjelenítő alapértékét jelenti, a régi pályák tehát változatlanul néznek ki. Ez alól csak a bloom kivétel. Az új `bloom` kapcsoló hiányában a betöltés így számol: `bloom = (glowStrength ?? 0) > 0`. Mivel a `glowStrength` alapértéke 0 (`settings.ts:236`), a régi pályák viselkedése nem változik. A src/maps 27 fájljából 1-ben van `glowStrength`/`godRays`.
- **Régi kliens és új pálya:** a `cleanRenderLook` eldobja az ismeretlen kulcsokat. Ha egy régi (gyorsítótárazott) kliens újramenti a pályát, az új mezők elvesznek. Ez kockázat, ezért a kiadás egyszerre menjen ki minden szerkesztőnek.
- A `fov`, `moveDurationMs`, `eyeHeight` és `cameraPullback` most világszintű érték (`worldRenderDefaults.ts:7`). Ha a pálya menti őket, felülírják a világét. A `pickRender` csak az alapértéktől eltérőt menti, ezért a meglévő pályák nem kapnak értéket.

### 5.2 Megosztott pálya törlése (tombstone)
- Új SQL (`supabase/shared-map-delete.sql`): `alter table void_maps add column deleted boolean not null default false`.
- A `void_map_heads` nézet így változik: `select * from (distinct on …) h where not h.deleted`. Így a régi kliensek sem látják a törölt pályát.
- Új nézet: `void_map_tombstones (world,id,revision)` a `pull:shared` számára.
- Törlés = új revízió `deleted=true` értékkel és az előző törzzsel (a `body not null` miatt). Visszaállítás = új, nem törölt revízió.
- `scripts/pull-shared.ts:494-517`: tombstone esetén törli a `src/maps/<world>/<id>.json` fájlt és a katalógus bejegyzését. Ehhez kell egy `retiredMaps` lista is, az assetek `retiredAssets` mintájára (`sharedBuiltins.ts:36`).
- Helyi (DEV) beépített pálya törlése: új `DELETE __voidcrew/map?id=` végpont a dev szerveren (a `saveMap` POST mellé, `mapStore.ts:222`), plusz `MAPS`/`entries` takarítás és `forgetSharedOrigin`.
- **Szükséges ellenőrzés:** az RLS insert policy (`append_maps`) engedi-e az új oszlopot. Igen, mert `with check (exists editor)`, és az oszlopot nem korlátozza.

### 5.3 Rendrakás a meglévő pályák között (kézi feladat a kész kezelővel)
Duplikátum-jelöltek a `src/maps/fantasy` alatt („hely – név” szerint):
- „Megosztott – South part”: `copy-dbb48c52…` (r36) és `elso-falu-falu-01` (r3)
- „Megosztott – Robi Dungeon Test”: `copy-aac11bf5…` (r5) és `megosztott-dungeon-of-robi` (r61)
- „Megosztott – Temető és erdő”: `copy-d3379587…` (r37) és `megosztott-temeto-es-erdo` (r44)
- „Megosztott – Falu”: `megosztott-falu-2` (r7) és `megosztott-first-fores` (r3)
- „– dungeon”: `fantasy` (r7), `copy-995ecb69…` (r3), `shared-92d323fd…` (nincs a katalógusban)
- sci-fi: „reflectiontest – room1”: `copy-6585033b…` (r2) és `reflectiontest-room1`

A „Megosztott” hely régi, hely nélküli mentésekből jön (`sharedMaps.ts:94-98`). Ezeket át kell nevezni valódi helyre.

---

## 6. Kísérleti funkciók eltávolítása (kód)
- `render/renderExperiments.ts`: csak az FPS-tároló marad. Új neve `render/fpsCounter.ts` legyen: `fpsCounterEnabled`, `setFpsCounter`, `subscribe`.
- `components/RenderExperimentControls.tsx`: törlés. A `FpsCounter` átkerül a `components/FpsCounter.tsx` fájlba. Importálók: `App.tsx:128`, `FantasySettings.tsx:15`.
- `smoke.ts:303-304` (distance LOD ágak), `weather.ts:76,90,102,114` (`uSnowDistanceLod` uniform és shader-ág), `propModels.ts:90,129` (`earlyGrassLod`): az ág és a kapcsoló törlése.
- `GameViewport.tsx:14-15,36,218,1367-1371`: a `crateInstances`/`grassInstances` kiválasztás törlése.
- **Ütközés:** a `concept/render-perf-next-steps.md:121` (O3) újra akarja mérni a `propInstances` és a `crateInstances` kísérletet. Ha a kód is megy, vele mennek ezek a fájlok és tesztjeik: `crateInstances.ts`, `grassInstances.ts`, `propInstances.ts`, `propInstanceBatch.ts`. A `frameLoop.ts:106,147,711-735,763` ágai, a `contracts.ts:123` `instancedDrawCalls` mezője és a Debug „propInstanceStats” sora (`DebugPanel.tsx:831,853`) is törlendő. → Lásd az 1. kérdést.
- i18n: a `debug.experiment.*`, `debug.experiments`, `debug.experimentHint` és `debug.audio*` kulcsok törlése (hu és en). A `search/debugTargets.ts` és a `searchAnchorCoverage.test.ts` frissítése.

---

## 7. Fázisok (méret: S ≤ ½ nap, M ≈ 1 nap, L 2+ nap)

| # | Tartalom | Méret | Függ |
|---|---|---|---|
| 1 | **Debug takarítás:** Kísérleti (6.), Hangpróba törlése, a HRTF átkerül a Hang alá, FPS a Statisztika alá. Duplikátumok törlése: debug tárgyfelvétel, Színvilág, Alaptextúrák (előtte a kiemelő textúra és az arány átkerül a Megjelenésbe), lightGridDensity és skyDome. Törlés: geometryView és show* (kóddal), decals és impostor kapcsolók. Hajófestés elrejtése fantasyban és `shipAccent=null` beállítása. | M | – |
| 2 | **Egy mentési modell:** a `MapRenderSettings` is `applyEdit`-tel írjon a `file.render`-be (visszavonható, mentetlen jelzés). A „Mentés a pályába” gomb megszűnik. A kulcslista egy konstansba kerül (`renderLook.ts:101,110`). | M | – |
| 3 | **Panelfa átrendezése (2.3):** új csoportok (Színvilág, Időjárás, Tükröződés, Kamera, Füst, Zene), ⚙ Haladó rész a Megjelenésben, bloom-kapcsoló, a Napszak összevonása. `Section` típusbővítés (`parts.tsx:22`, `SECTION_LOOK`), i18n, keresési horgonyok (`search/mapRenderTargets.ts`, `targets.ts`). | L | 2 |
| 4 | **Új pályamezők (5.1):** fejlámpa erőssége, probe, kamera, füst, bloom, `audio`. Migráció és tesztek (`renderLook`, `mapFormat`). | M | 2 |
| 5 | **Precedencia (4.):** `effectiveSettings.ts` és teszt, a `sunBeams`/`bob` szétválasztása, `effectiveReflectionModes` bővítése, „tiltja a Grafika” jelzés. A hang pálya × játékos szorzó (`audio/engine.ts:179,477`). | M | 4 |
| 6 | **Fájl menü és Térképkezelő (2.1-2.2):** `MapManager.tsx` (a `SharedEditor` helyett), Mentés/Mentés másként a menüben, ↻ ikon, átnevezés megosztott pályán (új revízió). A pályaválasztó kikerül a `MapFields`-ből. | L | – |
| 7 | **Törlés (5.2):** SQL, tombstone, `pull-shared` takarítás, DEV DELETE végpont. | M | 6 |
| 8 | **Rendrakás (5.3):** a felhasználó végzi a kezelőben, utána `npm run pull:shared`. | S | 7 |
| 9 | Opcionális: `particleEvery` és `sunBeamMode` a Beállításokba; Beállítások ablak a sci-fi számára, utána a Debug Grafika törlése. | M | 5 |

Az 1. és a 6. fázis független, párhuzamosan mehet. Mindegyik fázis után: `releaseNotes.ts` (bejegyzés funkciónként), típusellenőrzés, tesztek, böngészős ellenőrzés.

---

## 8. Nyitott kérdések
1. **Instancing kód:** a Kísérleti panellel a `propInstances`/`crateInstances`/`grassInstances` kód is menjen (ütközik a render-perf O3 újramérési tervével), vagy maradjon csak DEV URL-paraméterrel?
2. **Grafika csoport a Debugban:** a sci-finek nincs Beállítások ablaka. Kapjon (a `FantasySettings` általánosítása), és utána törölhető a Debug Grafika, vagy addig maradjon?
3. **Bloom tiltása globálisan:** legyen új `Graphics.bloom` eszközkulcs (a Low presetnél ki)?
4. **Halszem a pályán:** a fisheye most tisztán játékosi érték (`lens.ts`). A pálya adhat-e alapértéket, vagy a Kamera csoportba csak a többi 4 csúszka kerüljön?
5. **Hang precedencia:** a pálya rear/reverb értéke legyen az alap, és a játékos csúszkája szorzó (javaslat), vagy a játékos értéke írja felül a pályáét?
6. **HRTF a Beállításokba** is bekerüljön (akkor tárolni kell, most nincs tárolva)?
7. **„Banner a hálózatról”** a térképkezelőben: mit jelentsen? Hírsáv vagy üzenet a szerverről, „újabb verzió érhető el” értesítés, vagy a pálya betöltőképe miniatűrként a sorban?
8. **Törlés jogosultsága:** bármelyik szerkesztő törölhet bármely pályát, vagy csak a sajátját (`saved_by`)? Kell visszaállítás („Törölt pályák” nézet)?
9. **roomMaterialReflections** (szoba-cubemap a felületeken) pályaszintű kapcsoló legyen a Tükröződésben, vagy maradjon diagnosztika?
10. **lightGridMode „kocka”:** használja még valami? Ha nem, a probe feltétele miatt törölhető lenne.
11. A Kamera **lépésidő** (moveDurationMs) a Beállítások ⚙ részében is szerepel játékos-értékként. Rendben van, hogy a pálya alapértéket ad, a játékos pedig felülírja?


## Kiegészítés (2026-12-09): minimap és assetfa

**Minimap (bal oldali panel)**
- Összecsukott (mini) állapotban nem a teljes térképet mutatja, hanem a jelenlegi nézetnél kb. 2x kijjebb zoomolt részt.
- Mini állapotban nincsenek rajta gombok.
- A fogaskerék (beállítások) eltűnik innen, szerkesztéskor a File menübe kerül.
- A képen áthúzott elemek törlendők: a pályanév a tetején, a „Kattintás: szerkesztés: PADLÓ" sor és a rétegváltó gombok (Padló / Plafon / Látható / Zónák), valamint az alsó „Dungeon / Void Fantasy" felirat. (Ellenőrizendő: a rétegváltó gombok máshova költözzenek-e.)
- Asset keresés közben a minimap automatikusan, gyors animációval összecsukódik, amint a user gépelni kezd, hogy követhető legyen, miért tolódik el a beviteli mező.

**Assetfa rövidítések** (nincs többes szám sehol, hogy kiférjen):
- Kerítések és blokkok -> Kerítés
- Felszedhető tárgyak -> Tárgyak (ütközik a meglévő „Tárgyak" csoporttal, tisztázni)
- NPC-k -> NPC
- Részecskék -> Részecske
- A többi is egyes számba: Textúra, Matrica, Fény, Hang, Esemény.

## Döntések (2026-12-09, user válaszai)

- **Példányosító kód (propInstances/crateInstances/grassInstances):** előbb újramérés nem frame-limitált Chrome-ban (lásd concept/performance-baseline.md mérési jegyzetek), csak utána döntünk a törlésről.
- **Megosztott pálya törlése:** bárki törölhet. Supabase-en „törölt" jelölés, a pálya továbbra is elérhető (visszaállítható), nem fizikai törlés.
- **Hang:** a pálya adja az alapot (hátsó tompítás, terem visszhang, effekt/zene hangerő; szkriptből is állítható), a játékos szorzót kap (csúszka, 100% = a pálya értéke, 2x-ig húzható). Visszhang és tompítás játékos-szorzója csak a Haladó beállításokban. Effekt- és zenehangerőnek is külön játékos-szorzó.
- **Bloom:** globális grafikai kapcsoló + csúszka (alapérték = a pálya értéke, túlhúzható), Low-n ki.
- **Sci-fi:** kapjon Beállítások ablakot; a Debug Grafika csoport onnan kiváltható. A debugban lévők közül a haladó grafikában sem szükségeseket nem visszük át.
- **Halszem:** a pályaszerkesztő definiálja, a pályával mentődik. Játékos a grafikai beállításban hozzáadhat (alap 0% = a pálya értéke, max 100% ≈ 1x vagy 2x halszem, az alap később változhat).
- **HRTF:** Beállításokba, tooltippel; tooltip minden haladó vagy nem érthető beállításra.
- **roomMaterialReflections / SzobaCubemap:** a térképi beállítások (Tükröződés) kapcsolják.
- **lightGridMode „kocka":** törölni (sosem működött jól), csak a „directional" marad.
- **Kamera lépésidő:** Játékmenet beállítás, játékos állítja; alap = jelenlegi, tartomány 0 ms (azonnali) .. max 1-3 s (döntendő).
- **Headbob:** játékos csúszka (játékmenet vagy grafika), a pálya értéke az alap.
- **Assetfa:** „Felszedhető tárgyak" -> „Felszedhető".
- **Minimap:** a réteg/mód gombok csak a mini állapotban rejtettek, kinagyítva maradnak. Kinagyított minimapra egérgörgős zoom kell (32x32-es pályán már nehezen kezelhető).

## Lezárt döntések (2026-12-09)
- Kamera lépésidő: 0 ms .. 2 s, alap = jelenlegi.
- Pályakezelő: csak az "újabb verzió elérhető" jelzés a sorokban. Hírsáv, bélyegkép és pályamegjegyzés NEM kell.
- A hozzájuk tervezett DB-oszlop (megjegyzés) kimarad, csak a "törölt" jelölés kell.