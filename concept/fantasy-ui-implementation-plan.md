# Fantasy UI – megvalósítási terv (a mockup átültetése a játékba)

Készült 2026-12-08, a felhasználói döntések alapján (lásd `fantasy-ui-plan.md` és a beszélgetés):
műhely csak A (három mozsár); keret: szín; külön hátizsák és tarisznya; iránygombok alapból ki;
Mobil GUI opcionális / auto; panelek alapból mindig nyitva; Settings minden eleme bekötve;
mindig ablakhoz igazodik, díszek nélkül; automap; Debug panel jobbra rányílik; szerkesztőben a régi
panelek + bal fent settings és cím, minimap, napló lent középen.

## 0. Meghatározó tények
- A `npm run smoke` (`scripts/smoke.mjs`, 640×480) fantasy pályán (`tesztsztori`) a régi mobil
  menüt használja („Menü megnyitása” → Hibakeresés → Pálya letöltése → Pályaszerkesztés). F1-ben
  frissíteni kell: Beállítások → „Hibakeresés”.
- A felugrók (`InventoryPanel`, `ShopPanel`, `DialoguePopup`, `StoryDialoguePopup`,
  `InteractionPopup`, `StoryWindow`) `fixed inset-0`. A nézet csomagolójára `contain: layout paint`
  kerül, így a fixed gyerekek a nézethez igazodnak, komponens-átírás nélkül.

## 1. Architektúra
### 1.1 Elágazás
- `App.tsx` végén, a `compact && !editMode` ág előtt: `if (map.world === "fantasy" && !editMode) return <FantasyScreen …/>`
  (844×390-en a `COMPACT_QUERY` igaz, de a fantasy nem kaphatja a régi mobil nézetet).
- A `FantasyScreen` a meglévő JSX-darabokat és akciókat kapja propként (`viewport`, `overlays`,
  `joysticks`, `viewInput`, `use`, `useLabel`, `jumpDown`, mozgás-callbackek, `onUseHand`, `crew`,
  `readyAt`, `aim`, `log`, `map`, `pos`, `dir`, `lootMarks`, `lockedDoors`). Új App-állapot nem kell.
- Szerkesztő: a mai asztali szerkesztő-ág marad; fantasy pályán plusz `FantasyEditorCorner`
  (bal fent fogaskerék + cím → Beállítások).
- Beállítások ablak megállítja a világot (`worldPause` feltétel + `fantasySettingsOpen`). A hátizsák
  nem (állandó bal panel). Fantasy módban `I` a bal panel hátizsák-módját váltja.

### 1.2 Méretezés: tiszta layout-modul + panelenkénti `zoom`
- `src/components/fantasy/fantasyLayout.ts` + teszt: bemenet `{winW, winH, panels, arrows,
  floatArrows, mobileGui, leftOpen, rightOpen, side}`; kimenet `scale`, `stageW/H`, valódi CSS px
  régiók (`view`, `freeView`, `leftCol`, `rightCol`, `log`, `contextBar`, `arrowPad`, `miniCrew`,
  drawerek), `shiftPx`. `s = min(winH/1080, winW/1728)`. A mockup `geometry()`/`render()` átültetése
  gutter, díszek és 2,4:1 korlát nélkül; többletmagasság a nézeté, a könyvé és a naplóé.
- A 3D nézetet CSS-skálázás nem éri: valódi px doboz, `renderer.setSize` valódi méretet kap.
- Oldalpanelek a mockup logikai px-eiben, gyökérelemen `zoom: s` (nem transform: nem hoz létre
  fixed-tartalmazó blokkot, valódi helyet foglal, a slotDrag hit-testje helyes).
- Szabály: pointerhez kötött felugrók (`QtyPopover`, `DragGhost`, tooltip, részletes lap) skálázatlan
  `FantasyOverlayLayer`-be (portál a `document.body`-ba). `DragGhost` a contain-en kívül.
- Háttér kőminta a teljes ablakon; minden HUD-elem `data-hud` (StoryScene rejti).

### 1.3 Bemenet
- `viewInput` a nézet dobozán; `VirtualJoysticks`, `FpsCounter` a nézetben. A könyvjelzők sávja
  `pointer-events: none`, csak a jelek kattinthatók.

### 1.4 Rétegek a nézetben
`viewport` → `joysticks` → `overlays` (MapTitle, StoryCaption, AimOverlay, hurt-flash, WipeScreen,
RunSummary, dialógusok, bolt, StoryWindow, StoryScene, GatePrompt, Terminal, Keypad) →
célpontválasztó sáv → lebegő kontextusgombok. `partyDock` fantasy módban `null`.

### 1.5 Kamera-eltolás (csak `compact` módban)
- `src/render/viewport/viewShift.ts` + teszt: `stepShift(cur, target, dtMs)`,
  `camera.setViewOffset(w, h, -shiftPx, 0, w, h)` / `clearViewOffset()`.
- `GameViewport` opcionális `viewShiftRef`; `frameLoop.ts` változáskor alkalmazza,
  `viewportResize.ts` átméretezéskor újra. Picking, AimOverlay vetítés, post-passok a módosított
  projekciót használják; SSR / god rays / sun beams szemmel ellenőrizendő.
- `compact`: `shift = (L − R)/2 · s`; `dock`: a nézet `W − 600` széles, oldalt vált; `full`: 0.

## 2. Assetek
- `scripts/fantasy-ui-assets.mjs` (sharp) a `concept/ui-review/mockup/assets/*.webp`-ből
  `public/fantasy-ui/`-ba beszédes nevekkel + `manifest.json` (keretek s1-xx, kő s2-00, nyilak s3-00…05,
  módgombok s3-06…09, fogaskerék s3-10, gombok s3-11/12, nyíloszlop s4-03, könyvjelzők s5-xx,
  pergamen s6-00, könyvek, zsák/mozsár/összetevő képek, varázslat-ikonok s9-xx). Díszek (s4-00/01/02)
  és `view.webp` nem kerül át. Max. 2× a megjelenített méret, WebP q≈88; 9-slice keretek eredeti
  méretben.
- Portrék: nyitott kérdés (felülírás vagy `public/fantasy-ui/portraits/`).
- Opcionális: `src/game/fantasyItemArt.ts` tárgy → kép leképezés az `ItemIcon`-nak.
- Ellenőrizni: `npm run pack -- --world fantasy`.

## 3. Beállítások tárolása
- `src/game/fantasyUiPrefs.ts` + teszt (minta: `playPrefs.ts`), kulcs `voidcrew-fantasy-ui`, `{v:1}`:
  `arrows=false`, `floatArrows=true`, `panels="full"`, `mobileGui="auto"`; `resolveMobileGui(pref, env)`
  (`pointer: coarse` vagy kis ablak).
- `src/game/playerViewPrefs.ts` + teszt, kulcs `voidcrew-player-view`: csak a játékos által átállított
  `fov`, `gridMovement`, `aimMiniGame`, `bobEnabled`, `decalsEnabled`, `vegetationImpostors`,
  `sunBeams`; a világ- és pályaalapértékek után rátéve (App.tsx kezdeti `useState` és pályaváltós
  `setSettings`). Grafika marad `voidcrew.graphics`, hang `voidcrew-sound` és `voidcrew-map-music`.
- Debug: a Beállítások láblécében „Hibakeresés” gomb → a meglévő `DebugPanel` jobbra rányílik
  (az `editorDebug` csomagolásával), „Bezár ×”.

## 4. Settings menü bekötése
Fülek: Grafika / Hang / Játékmenet + összecsukható „Haladó”. Esc zár, nyitva szünetel a világ.
Lábléc: Alapértékek, Kész, Hibakeresés, Újdonságok.

Grafika: Részletesség → `GRAPHICS_PRESETS` (+Egyéni); Látótávolság → `viewDistance`;
Tükröződések → `reflectionMode` + `surfaceSsr`; Árnyékok → nincs ilyen (javaslat: AO = `showAO`);
Fényerő → nincs (javaslat: új post-szorzó); Teljes képernyő → Fullscreen API; Mobil GUI → pref;
Képarány elmarad.
Haladó: `pixelRatioCap`, `antialias`, `lightPool`, `normalMaps`, `wallDetail`, `doorDetail`,
`lodScale`, `viewDistanceCap`, `particleQuality`, `particleEvery`, `ambientCreatures`,
`vegetationImpostors(+Distance)`, `decalsEnabled`, `fov`, `fisheye`, `bobEnabled`, `sunBeams`,
`postLookOff`. Új jelöltek: fényerő, FPS-számláló ki/be, fejlámpa színe.
Hang: Effektek → engine volume; Zene → mapMusic volume; Némítás; Fő hangerő nincs (később közös
szorzó); Beszéd és háttér-némítás elmarad. Haladó: visszhang, mértéke, hátsó hang tompítása.
Játékmenet: Iránygombok, Lebegő iránygombok, Panelek, Nyelv (`LangSwitch`), Rácsos/szabad mozgás,
Célzó minijáték, Tárgyfelvétel (`setStoredPickupMode`), Lépés ideje (`moveDurationMs`).

## 5. Ami a játékban még nincs
Valós: HP/MANA (`hp`, `en`), kezek + cooldown (`HandBoxes`, `readyAtOf`), hátizsák (24 slot,
`sortPack` új), napló, minimap + automap, mozgás (`ArrowPad`), Kinyit/Átkutat/Használ (`use`,
`useLabel`), Leugrik, bolt (`ShopPanel`, arany felirat).
Üres állapot: varázskönyv I–VI, napló kategóriák (Tudás/Küldetés/Lények/Helyek), üres csapathelyek,
karakterlap statjai/felszerelése/hatásai, quickslot rejtve.
Halasztva: varázslás és mana-fogyasztás, első/hátsó sor harci hatása, csapat-átrendezés, Felvesz /
Kirúgás, Pihenés, Összeszed-mindet, állapothatások, lebegő UI, teljes képernyős töltőképernyő,
B műhely, főzés, gyűjtőrács.
Megvalósítandó: tarisznya (F9), műhely A változat (F10).

## 6. Fázisok
Minden fázis: `npm run check`; nézetet érintőnél `npm run smoke`; release note + checklist tétel.

- **F0 Assetek** (kicsi, delegálható): script, `public/fantasy-ui/*`, manifest, kontaktlapos ellenőrzés.
- **F1 Váz** (közepes, gondos): `fantasyLayout.ts`+teszt, `fantasyUiPrefs.ts`+teszt, `FantasyScreen`,
  `FantasyOverlayLayer`, `fantasy.css`, `FantasyEditorCorner`, i18n `fantasyUi`, App-ág, smoke
  frissítés; ideiglenesen a régi Minimap / PartyPanel / LogPanel. Elfogadás: sci-fi változatlan,
  5 méreten kitölt, vászon nincs skálázva, felugrók a nézetben, szerkesztő a régi panelekkel.
- **F2 Beállítások** (közepes): `SettingsMenu` + fülek, `playerViewPrefs`. Minden vezérlő hat és
  megmarad, Alapértékek, szünet, Esc.
- **F3 Kártyák, karakterlap, kis portrék** (közepes, delegálható): `CrewCard(s)`, `CharacterSheet`,
  `MiniCrew`, `FantasyAvatar`, `FantasySlot` (`SlotBox` bővítés: `className`, `size="fill"`,
  `frameKind`), `itemFrameKind.ts`+teszt, színes keret.
- **F4 Bal oszlop** (közepes, delegálható): `LeftColumn`, `ModeButtons`, `Bookmarks`, `BagPanel`
  (16/24, Rendez, szűrő-könyvjelzők halványítással), `SpellBook`, `JournalBook` üresen, `sortPack`.
- **F5 Napló, kontextusgombok, iránygombok, tárgylap** (delegálható): `FantasyLog` (+nagy napló),
  `ContextBar`, `ArrowPad`, `ItemSheet`.
- **F6 Automap** (logika gondos): `src/game/automap.ts`+teszt (`revealCells`, `frontierCells`,
  bitset kódolás), `visibleCells` sugár 7, mentés `Meta.automap`, `Minimap` `explored` prop SVG
  maszkkal (terep-cache érintetlen), `BigMap`.
- **F7 Csúszó panelek** (gondos): `viewShift.ts`, `fantasyPanels.ts` állapotgép+teszt, drawerek,
  dock/compact.
- **F8 Mobil GUI** (delegálható): `mobile` osztály, álló nézetben „Fordítsd el”, 48 px gombok.
- **F9 Tarisznya** (gondos): `Inventory.pouch`, `Loc` `pouch`, `isIngredient`, mentés
  visszafelé kompatibilisen, `ingredients.ts` katalógus.
- **F10 Műhely A** (logika gondos, UI delegálható): `workshop.ts`+teszt, `Meta.components`,
  `Workshop.tsx`, mozsár-tárgyak `mortar_1..3`.

Sorrend: F0 → F1 → (F2 ∥ F3 ∥ F4 ∥ F5) → F6 → F7 → F8 → F9 → F10.

## 7. Kockázatok
`zoom` + fixed/portál; `contain` levágja a túllógó felugrókat; `setViewOffset` és képtér-effektek;
olvashatóság 0,36-os skálán; `playerViewPrefs` vs. pálya `render` blokk sorrendje; App.tsx mérete
(vékony ág); a tarisznya a mentést és a boltot is érinti.

## 8. Nyitott kérdések
1. Fényerő és Árnyékok sor: új expozíció-beállítás? Árnyékok = AO? Vagy elmaradnak?
2. Nyitott hátizsák megállítsa-e a világot? (javaslat: nem)
3. Kis képernyőn mentett választás nélkül induljon-e „dock” módban?
4. Portrék: mockup-képekre cserélni? Simon = `skeleton`? Közös vagy külön fantasy mappa?
5. Honnan szerez mozsarat a játékos; alkimista = bolt flaggel vagy új interakció?
6. Maradjon-e a belépéskori `MapTitle` felirat a plakett mellett?

## 8b. Döntések a nyitott kérdésekre (2026-12-08)
- **Inventory:** a concept-UI verzió (bal panel hátizsák + tarisznya); a régi felugró `InventoryPanel`
  fantasy módban megszűnik. A bolt a játéktérre nyílik a hátizsák mellé (nem teljes ablakos felugró).
- **Világ megállítása:** csak egyes dialógusok és a Beállítások ablak; semmi más (hátizsák, bolt sem).
- **Mozsár:** most nem kap a játékos. Alkimistánál és a saját laborban érhető el a legnagyobb
  fokozatban; alkimistánál vásárolni is lehet. A saját laborban nincs vétel, de lesz egy láda a
  cuccainkkal (ingyenes adás/vétel). A ház „boltja” és a falu később készül. A Debug menüben
  kapcsolható legyen a mozsarak bolt nélküli használata (mozsárszint választó).
- **Haladó grafika** kötelező elemei: max. látótávolság (`viewDistanceCap`), cubemap tükröződés,
  SSR tükröződés tócsán, tükröződés minden fényes felületen (fantasyban most nincs ilyen, később pl.
  márványcsarnok) – ezek a meglévő reflection beállításokra kötve.
- **Fényerő:** csak ha shader nélkül megy: egy szorzó a pályafényekre, a fejlámpára és a környezeti
  fényekre. **Árnyékok** sor helyett: AO erősség. Ha egyik sem megy egyszerűen, a sor elmarad.
- **Csapat:** a felvétel / kirúgás már van a játékban, azt kell bekötni; a mockup többi része
  (karakterlap stb.) átvehető.
- **Kontextusgombok:** a mockup alsó helykitöltő gombjai közül egyelőre csak **Használ** és
  **Pihenés** marad (Pihenés: HP/mana vissza – a szabálya egyeztetendő).
- **Címfelirat** (belépéskor): marad.
- 3. kérdés (kis képernyőn „egy panel mindig” alapból): nyitva marad, alapértelmezés „mindig nyitva”.

## 9. Ellenőrzés
Képernyőképek `?world=fantasy&map=tesztsztori`-val 1920×1080, 2560×1080, 1280×800, 1024×768,
844×390-en: alap, iránygombokkal, hátizsák, Beállítások, Hibakeresés, nagy térkép, bolt/dialógus;
F7-től dock és compact is. Kézzel: sci-fi változatlan, Tab → szerkesztő, `@scene` alatt rejtett HUD.
