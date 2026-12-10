# Point and click kalandjáték: tesztverzió terve

Cél: egy pályás, gyorsan összerakott próba, új assetekkel, a fantasy és sci-fi játék érintése nélkül.
Kapcsolódó: [Játékmódok és motorszétválasztás](game-modes-and-engine-split-plan.md).

## Mit tud a tesztverzió

- Egy szereplő, külső kamerából látszik; a hangokat az ő helyéről halljuk.
- Kattintás a talajra: útvonalkereséssel odamegy.
- Kattintás tárgyra: odamegy és felveszi. Ha nem érhető el, a legközelebbi pontig megy, és szól.
- Kattintás NPC-re: odamegy és beszélgetés indul.
- Fák, dobozok csak a tényleges törzsükkel/testükkel ütköznek.
- Láthatatlan fal: egész cellás és szabadon elhelyezhető, forgatható.

Nincs benne: tárgykombinálás, két szereplő, kontroller, mentés, megosztott tár.

## Elkülönítés

- Új világ: `adventure` (`?world=adventure`), a mód kódja `src/modes/adventure/` alatt, dinamikus `import()`-tal.
- Új assetek: `public/adventure/`, azonosítóik `adv_` előtaggal. Az `assetWorld()` kap egy sort, hogy az `adv_` ne essen az alapértelmezett `scifi`-be.
- Tartalom csak a repóból (`src/maps/adventure/`); a teszt `?shared=none`-nal fut, így a Supabase-hez (és a `scifi`/`fantasy` SQL-megkötéshez) nem kell nyúlni.
- Fejlesztés külön ágon (`feature/adventure`); `main`-be csak akkor, ha a két meglévő játék változatlan (`npm run check` + füstteszt).

## Munkacsomagok

| # | Csomag | Ma | Teendő | Méret |
| --- | --- | --- | --- | --- |
| 1 | `adventure` világ és mód-váz | `WorldId` zárt: `scifi`/`fantasy` | típus bővítése, `?world=adventure`, mód-belépési pont, HUD nélkül | S–M |
| 2 | Külső kamera | felülnézet van, de csak szerkesztő módban (`frameLoop.ts`: `overhead && !editMode` kikapcsolja) | pályánként rögzített pozíció, a szereplő felé forduló célpont, billboardok és culling a kamerához | M |
| 3 | Látható szereplő | a játékos csak nézőpont | 8 irányú sprite sheet (`actorSheets.ts` formátum), állás + járás sor | M |
| 4 | Hang a szereplőtől | `soundSystem.frame(listener)` | pozíció = szereplő, irány = **kamera** iránya (ami a képen balra van, balról szóljon) | S |
| 5 | Útvonalkeresés | nincs | A* finom rácson (cellánként 4×4), a szabad mozgás ütközésdobozaival; útsimítás | M |
| 6 | Kattintás-kezelés | pick/talk raycast van | talaj, tárgy, NPC célpont; „odamegy, majd csinálja” sor; új kattintás megszakítja | M |
| 7 | Ütközőalak | a lábnyom a megjelenítési `size`-ból jön (`propBoxes`) | opcionális `collider` a prop-típuson; csak az új `adv_` propok adják meg | S |
| 8 | Láthatatlan fal | `blocker1` egész cellás | lásd lent | S–M |

## Részletek

### Útvonal és „nem érem el”

- A rács bejárhatósága ugyanabból a függvényből jöjjön, amit a mozgás használ (`freeMovement.ts` `cellBoxes`, sugár 0,2), különben az útkereső olyan helyre küld, ahová nem lehet eljutni.
- A követés a meglévő szabad mozgást hajtja (a rácsállapot, ajtók, eseménycellák így működnek).
- Elérhetetlen cél: a bejárt csomópontok közül a célhoz légvonalban legközelebbi. Odaér, majd „Nem érem el.”
- Tárgy/NPC elérési távolsága kb. 0,7 cella, rálátással (falon át nem vehet fel).
- Zárt ajtó az útban: a teszthez falnak számít.

### Láthatatlan fal

- **Fontos:** a szabad mozgás a `blocker1`-et ma nem látja (a `propBoxes` kiszűri, a `cellBoxes` pedig nem nézi a `propBlocks`-ot). A kódolvasás alapján szabad mozgásban át lehet rajta menni; ezt első lépésként ellenőrizni kell.
- Az `adventure` módban a `blocker1` egész cellás dobozként számítson.
- Új `adv_wall`: pozíció (cellán belül), hossz, vastagság, forgásszög. Forgatott doboz ütközése: a pontot a fal saját koordinátáiba forgatjuk, utána a meglévő kör–doboz teszt.
- Szerkesztő: a teszthez elég JSON-ban megadni és szerkesztő módban piros dobozként mutatni; húzogatós eszköz később.

### Kamera

- Ferde, alacsony nézet: a szemmagasságnál kicsit magasabb, kameránként állítható. Távoli sprite-nál a magasabb nézet is jó.
- A billboard csak függőleges tengely körül forduljon a kamera felé. A prop-billboard shader (`propBillboardShader.ts`) alapból így működik; a külső kamera ne kapcsolja be a felülnézet döntött módját (`billboardView.z`). A szereplő-sprite-ok tájolását ellenőrizni kell.
- Helyszín: kastélytermek (meglévő textúra, boltív, fáklya). A kamera a termen belül áll, így a saját fala nem takar.

**Új kamera objektum** a pálya JSON-jában (javasolt, ma nincs ilyen):

```json
"cameras": [{
  "id": "hall",
  "area": [[2,2,9,7]],
  "views": [{ "id": "main", "pos": [2.2, 0.85, 7.5], "lookAt": [6, 0.4, 4], "fov": 50 }],
  "follow": { "mode": "yaw", "deadZoneX": 0.6 }
}]
```

| Viselkedés | Működés | Fázis |
| --- | --- | --- |
| Fix kép | `follow` nincs | 1 |
| Utánafordulás tűréssel | a szereplő képernyő-X helye -1…1; amíg `|x| < deadZoneX`, a kamera áll, fölötte simán fordul, míg a szereplő visszaér a sáv szélére | 1 |
| Pannolás 1–2 fix nézet között | a `views` egy elemére a `viewZones` (cellaterület → nézet) vált, pozíció és célpont átúsztatva | 2 |
| Kameraváltás | másik kamera `area`-jába lépve vagy ajtón átmenve vágás | 2 |

- Váltásnál hiszterézis kell (1 cella átfedés), különben a határon ugrál a kép.
- Triggerek: a meglévő `Trigger` (`on: "enter" | "open" | ...`, `do: [...]`) használható egyedi eseményre egy új `camera:<id>` utasítással. Egy cellára szól, ezért a rendes váltást a kamera `area`-ja adja.
- Kattintásos vezérlésnél a kép váltása nem törli a futó útvonalat.
- Szerkesztő: a teszthez JSON; később kamera lehelyezése, a szerkesztő nézetéből „kamera ide” gombbal és területfestéssel.

### Két megjelenítési stílus

Pályánkénti `style: "pbr" | "toon"`, ugyanazon a pályán váltható az összevetéshez.

| Stílus | Mi kell | Méret |
| --- | --- | --- |
| `pbr` | a mostani depth + normal map-es kép | – |
| `toon` | relief és normal map kikapcsolva, lépcsőzetes árnyalás, körvonal, kevesebb szín (utófeldolgozás) | M |

A mostani textúrák fotószerűek, ezért a `toon` csak szűréssel még nem lesz igazi rajzfilmes. A próba után dől el, kellenek-e saját textúrák.

### Takarás (későbbi feladat)

Az első tesztben egy jól elhelyezett fix kamerával elkerüljük. Később:

- Takarás a szereplő körül: a nála közelebbi pixelek egy képernyő-körben raszteres (dithered) átlátszóságot kapnak a shaderben. Ez olcsóbb és kevesebb rendezési hibát ad, mint a valódi alfa.
- Egész tárgy vagy fal halványítása, ha a szereplő mögötte van (bódé, hirdetőtábla).
- Beállítás: pályánként alapérték, prop-típuson `occlusion: "none" | "cutout" | "fade"`.
- Kamera közeli tisztás: a kamera kis sugarában lévő falak és propok nem rajzolódnak.
### Assetek (minimum)

| Asset | Db | Megjegyzés |
| --- | ---: | --- |
| Szereplő sprite sheet | 1 | álló + járó, legalább 5 irány (a többi tükrözhető) |
| NPC | 1 | álló elég |
| Felvehető tárgy | 2 | az egyik elérhetetlen helyen |
| Prop (fa, láda, szikla) | 3–4 | saját `collider`-rel |
| Talaj, fal textúra | 2–3 | meglévő beépített is használható |
| Párbeszéd | 1 | a meglévő párbeszéd-formátumban |

Az első teszt a meglévő asseteket használja (NPC sheet a szereplőnek is); a táblázat a későbbi sajátokat sorolja.

## Sorrend

1. **Séta:** 1 + 2 (egy fix kamera, tűréses utánafordulás) + 3 (meglévő sprite) + 5 + 6 talajra. Elfogadás: kattintásra körbemegy egy kastélyteremben; a kép csak a sáv szélén indul utána.
2. **Ütközés:** 7 + 8. Elfogadás: két prop között átfér; a forgatott láthatatlan fal megállítja.
3. **Kamerák:** pannolás nézetek között, váltás terület és ajtó alapján. Elfogadás: két terem, három nézet, oda-vissza ugrálás nélkül.
4. **Interakció:** tárgyfelvétel, „nem érem el”, beszélgetés, 4-es csomag. Elfogadás: mindhárom végigjátszható; a hang a szereplőtől mérve halkul.
5. **Toon stílus** a `pbr` mellé. Elfogadás: ugyanaz a terem mindkét stílusban, képernyőképpel.
6. **Később:** takarás, kamera közeli tisztás, kameraszerkesztő, saját assetek.

Minden fázis végén: `npm run check`, és a fantasy, sci-fi indulás ellenőrzése böngészőben.

## Döntések

| Kérdés | Döntés |
| --- | --- |
| Kamera | alacsony, ferde, kameránként állítható |
| Szereplő | sprite |
| Helyszín | kastélytermek |
| Assetek | egyelőre a meglévők |
| Stílus | `pbr` és `toon` kipróbálása |