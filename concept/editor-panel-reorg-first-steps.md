# Panelátrendezés: az első lépések

2026-12-09, `main` @ 3a45987. Alap: `editor-panel-reorg-plan.md` (a "Döntések" és "Lezárt döntések" részek felülírják a korábbi táblákat). Ez csak terv, a `src` nem változott.

**Ahol a terv törzse elavult** (a döntés érvényes): a lépésidő játékos-beállítás (0–2 s), nem pálya-mező a Kamera csoportban; a "kocka" rács mód törlendő (a 3. fejezet táblája még MARAD-nak írja); a `roomMaterialReflections` a pálya Tükröződés csoportjába kerül.

## 1. Sorrend, fájlok, "kész" feltétel

### 0. Előkészítés (S)
- `git merge main` az ágba; `npm run check` alapállapot (a már most piros teszteket felírni). A worktree-ben nincs saját `node_modules`; ha a szülő mappából nem oldódik fel, `npm install`.
- Kész: zöld (vagy dokumentált) alapállapot.

### 1. Debug takarítás: 5 commit, ebben a sorrendben
| # | Mit | Fő fájlok | Kész, ha |
|---|---|---|---|
| 1a | Kiemelő textúra + `accentRatio` átkerül a Megjelenésbe | `MapFields.tsx`, `DebugPanel.tsx:409-447`, `search/*Targets.ts`, i18n | a pályába mentődik, visszavonható, a kereső megtalálja |
| 1b | Duplikátumok törlése: Alaptextúrák, Színvilág (debug), tárgyfelvétel (játékos), `lightGridDensity`, `skyDomeIntensity` debug példánya, `geometryView` és decals/impostor kapcsolók (csak a Debug UI; a `geometryView` beállítás marad, a `FloatToolbar` használja) | `DebugPanel.tsx`, `debugTargets.ts`, i18n | egy beállítás egy helyen |
| 1c | `showNormals/Metal/Glow/AO` törlése kóddal; "kocka" rács mód törlése | `settings.ts`, `frameLoop.ts`, `postPipeline.ts`, `puddleMaterial.ts`, `materials.ts`, `roomMetal.ts`, `surfaceSsr.ts`, `lightGrid.ts`, `bakeInputs.ts(+test)`, `GameViewport.tsx` | tsc + tesztek zöldek, a render képernyőképen változatlan; előtte ellenőrizni, tárolódik-e valahol a `lightGridMode` |
| 1d | Hangpróba törlése, HRTF a Debug > Hang alá; Kísérleti **UI** törlése, FPS a Statisztikába, `fpsCounter.ts` + `FpsCounter.tsx` | `AudioProbeSection.tsx`, `audio/audioProbe.ts`, `RenderExperimentControls.tsx`, `renderExperiments.ts`, `App.tsx:128`, `FantasySettings.tsx:15`, i18n | nincs Kísérleti blokk; a DEV URL-paraméterek még működnek (a méréshez) |
| 1e | Hajófestés fantasyban rejtve, `shipAccent=null` | `DebugPanel.tsx:385-405`, `App.tsx:~3024` | fantasyban nem fest, sci-fiben változatlan |

A HRTF Beállításokba tétele (tárolással, tooltippel) a Beállítások-körbe kerül, nem ide.

### M. Mérés (lásd 2.). Az 1d után, a kísérleti kód törlése előtt.
### 1f. Kísérleti kód törlése a mérés eredménye szerint (plan 6. fejezet)
`smoke.ts`, `weather.ts`, `propModels.ts` LOD-ágai mérés nélkül törölhetők. Az instancing a döntés szerint. A `propShadowBatch`/`propShadowInstances` **nem kísérlet, marad**. Törléskor a `scripts/performance-viewport-ab.mjs` `--crates/--grass/--combined*` módjai is mennek.

### 2. Egy mentési modell (M, 2 commit)
- 2a: a `RENDER_NUMBER_KEYS` és társai egy konstansba (`renderLook.ts`), viselkedés változatlan, tesztekkel.
- 2b: a `MapRenderSettings` `applyEdit`-tel ír a `file.render`-be; "Mentés a pályába" megszűnik (`App.tsx:1900-1950`, `MapRenderSettings.tsx:295-302`).
- Kész: csúszka → mentetlen jelzés; Ctrl+Z a nézetet is visszaállítja; egy húzás egy visszavonási lépés; mentés és újratöltés után megmarad; világ- és pályaváltás nem visz át értéket.

### Mellékág (bármikor, független)
- Assetfa egyes számban, "Felvehető" → "Felszedhető" (i18n, S).
- Minimap: mini állapot zoom, gombok/feliratok elrejtése, görgős zoom nagyítva, kereséskor összecsukás, fogaskerék a Fájl menübe (M).

## 2. Mérés

**Kell-e az első lépésekhez?** Csak az instancing törléséhez. Az 1a–1e és a 2. nem vár rá.

**Mit mérünk** (a kód szerint a `grassInstances=1` **minden statikus propot** példányosít, a `crateInstances=1` csak a `crate1`-et; ha mindkettő be van kapcsolva, a grass nyer):
1. `grassInstances` valódi, sűrű pályán: "Temető és erdő" (`copy-d3379587…`, kb. 4900 prop). **Ez dönt.**
2. `grassInstances` a `grass-instancing-test`-en (ellenőrzés).
3. `crateInstances` az `instancing-test`-en (425 láda). A valódi pályákon 3–5 láda van, ezért ez várhatóan törlés; elég egy rövid kör.

**Környezet.** A felhasználó Chrome-ja (RX 580), Claude in Chrome-mal. Minden Chrome-ablak bezárva, majd:

```powershell
Start-Process chrome -ArgumentList '--disable-gpu-vsync','--disable-frame-rate-limit'
```

- Ellenőrzés: üres jelenetben az FPS jóval 60 fölött van. Ha nem, a mérés érvénytelen.
- Dev szerver (a kapcsolók csak DEV-ben élnek, éles build nem mérhető), 1920×1080, dpr 1, High, tükröződés ki, ablak előtérben.
- Mérés előtt és után `concept/cpu-check.ps1` (15% alatt; a szkript nincs verziókezelve, a fő checkoutból kell). Közben nem fut agent, build vagy másik fül.
- Mérőkód: `render-perf-next-steps.md` 1. pont (`__perfRun`: teleport, 4 irány, 6 s). Kisebb pályán a közép a `__voidcrewTeleport(-1)` adataiból jön, nem fix (16,16).

**Módszer.** A kapcsoló újraépíti a jelenetet, ezért oldalbetöltésenként váltunk URL-paraméterrel: előbb A-A (zaj), majd A-B-B-A-A-B-B-A (variánsonként 4 betöltés × 4 irány). Betöltés után 38 s várakozás. Fő metrika: JS-medián és `mainRender`; FPS megerősítés; draw call és háromszög is feljegyezve.

**Küszöb.**
| Eredmény a valódi pályán | Döntés |
|---|---|
| ≥ 3 irányban azonos előjel, > 2× A-A szórás, **és** JS ≥ 0,4 ms vagy FPS ≥ +4% | **Megtartás** DEV URL-paraméterként; élesítés külön feladat (picking/edit/capture ellenőrzés) |
| zajon belül, vagy rosszabb | **Törlés** |
| csak a szintetikus pályán nyer | Törlés |
| FPS nő, de a háromszögszám/GPU-idő jelentősen romlik (korábban fűnél +28% háromszög) | Egy ismétlés gyengébb profillal, utána a felhasználó dönt |

Az eredmény a `performance-baseline.md` végére kerül.

## 3. Módszertan
- **Commit:** a fenti soronként egy, önmagában zöld. Törlés és viselkedésváltozás nem egy commitban. A hu és en i18n együtt.
- **Ellenőrzés commitonként:** `npm run typecheck`, célzott `npm test -- <szűrő>`; lépés végén `npm run check`. Törlés után `grep` az árva i18n-kulcsokra és keresési horgonyokra (`searchAnchorCoverage.test.ts`).
- **UI böngészőben:** dev szerver a Browser pane-ben, fantasy **és** sci-fi pályán; előtte/utána képernyőkép; konzolhiba nincs; a kereső (debug- és pályacélok) odatalál. A végén a fület bezárni.
- **Mentett pályák:** az 1–2. lépés nem változtat formátumot. A 4. fázistól: hiányzó mező = régi viselkedés (kivétel a bloom: `glowStrength > 0`), régi fixture-ös teszt, egy meglévő pálya betöltés→mentés diffje üres. A régi, gyorsítótárazott kliens eldobja az új mezőket, ezért egyszerre kell kiadni.
- **Merge main-be:** `git branch --show-current`, cél kimondva; előbb main az ágba, `npm run check`, utána ág a mainbe. Funkciónként egy `releaseNotes.ts` bejegyzés (most v38), merge előtt írva; ütközésnél mindkettő marad, a verziót újraszámozzuk. Push csak kérésre.

## 4. Ki mit csináljon
| Feladat | Ki | Miért |
|---|---|---|
| Assetfa átnevezés | OpenCode Zen | néhány i18n-sor, könnyű ellenőrizni |
| 1b duplikátumok, 1e hajófestés | OpenCode Go | világos lista, pár fájl; Zen-nek a 894 soros `DebugPanel` kockázatos |
| 1d, 1f törlések | OpenCode Go | mechanikus, de több fájl; tsc fogja |
| 1a kiemelő textúra áthelyezés | Sonnet, medium | mentési út és kereső |
| 1c show*/kocka törlés | Codex Sol (medium) vagy Sonnet high | render- és shader-ágak, csendes regresszió lehet |
| 2a kulcslisták | Sonnet, low | kicsi, tesztelt |
| 2b mentési modell | Codex Sol (hard) vagy Sonnet high | undo, React-állapot, világváltás |
| Minimap | Sonnet, medium | vizuális, böngészős iteráció |
| Mérés | Sonnet, medium (egyedül) | a protokoll adott, böngésző kell |
| Térképkezelő (6. fázis) | Sonnet high / Codex Sol | új ablak, megosztott tár |

Minden külső agent után: `git diff` átnézése **duplikált blokkokra** (Codexnél kötelezően), `npm run check`, és a UI ellenőrzését mi végezzük.

## 5. Párhuzamosság

```
0 → 1a → 1b → 1c → 1d → 1e → M (egyedül) → 1f → 2a → 2b → 3…
0 → assetfa
0 → minimap (a fogaskerék a Fájl menübe: FloatToolbar)
0 → 6. fázis: MapManager.tsx → bekötés (1a és minimap után)
```

- **Az 1. lépésen belül soros:** mind a `DebugPanel.tsx`-et és a debug i18n-t írja.
- **Párhuzamos:** 1.x ‖ assetfa ‖ minimap ‖ az új `MapManager.tsx` megírása.
- **Ütközési pontok:** `App.tsx` (1d, 1e, 2b, 6, minimap), `MapFields.tsx` (1a, 2, 6), `FloatToolbar.tsx` (minimap, 6), `GameViewport.tsx` (1c, 1f), i18n, `releaseNotes.ts`. A 6. fázis bekötése és a 2b ne fusson egyszerre.
- **Mérés kizárólagos:** közben semmi más nem fut a gépen.
- Párhuzamos író mindig saját worktree-ben.

Javasolt ütem: (1) 0 + 1a–1b, mellette assetfa; (2) 1c–1e, mellette minimap; (3) mérés, 1f; (4) 2a–2b, mellette a MapManager váza.

## Döntés a mérés után (2026-12-09)
- **A példányosítás megmarad** (mérés: `performance-baseline.md` vége). Egyelőre DEV URL-paraméter mögött.
- Élesítése külön lépés: kijelölés, szerkesztés, mozgó propok, ajtók/látás-culling és látvány ellenőrzése, fantasy és
  sci-fi pályán; ellenőrizni, hogy az általános statikus példányosítás lefedi-e a ládákat (akkor a `crateInstances` törölhető).
- Az 1f lépésből ezért az instancing törlése kimarad; a hó/füst/fű LOD-kísérletek sorsa még nyitott.

## Követelmény minden további lépéshez
Minden csúszka, kapcsoló és gomb, amely átkerül vagy új helyre kerül, **elérhető marad a globális keresőből**: a vezérlőn
`searchAnchor("id")` (szó szerinti string), a célpont a `src/search/*Targets.ts`-ben, és a találat kinyitja a megfelelő
panelt/ablakot/csoportot. Ellenőrzés: `src/search/targets.test.ts`, `searchAnchorCoverage.test.ts` és böngészőben.
