# Az önálló RPG-mag integrációs auditja

2026-11-27 · `rpg_ruleset_editor` `174d277`, a motor forrása a `6cfb205` állapotában. Helyi Node 24.18.0, npm-mel telepített repófüggőségek. A fókusz a publikus API, a csomaghatár, a mentés és a tesztelhetőség. A varázslási követelményeket, a hibák részleteit és a próbalabort a [Balzaali próbaterv](rpg/BALZAALI_REVIEW_AND_TRIAL_PLAN.hu.md) írja le.

## Mit igazoltunk

| Próba | Eredmény |
| --- | --- |
| `npm run lint`, `npm run build` | Mindkettő sikeres. A build a teljes alkalmazást állítja elő. A fő JS 480,42 kB, gzipelve 137,97 kB. |
| A README három tesztfájlja `tsx --test` alatt | 11/11 sikeres. Lefedett a kocka, a THAC0, a mentett varázslatok egy része, a morál, a központi fordítás és a batch-szimuláció. |
| Balzaali `rpg-review-repro.cjs` | R01–R03 újra reprodukálható. A vizsgálat a jelenlegi hibás viselkedést rögzíti. |
| `validateRuleset({})` | R05 reprodukálható. A sémahiba után a hiányzó tömb elérése `TypeError`-t dob. R04 továbbra is kódolvasási megállapítás. |
| Két runtime, azonos fixture és `() => .5` | Az encounter és a varázslat eredménye egyezett. A jelenlegi formátumú snapshot oda-vissza betölthető. |
| Mentés és állapottulajdonlás | A `getActiveParty()` eredményének közvetlen módosítása megjelent a mentésben értesítés nélkül. A `hydrateState('{"party":[{}]}')` elfogadta a hibás struktúrát. |

## Csomaghatár és API

- A `package.json` privát alkalmazást ír le `react-example@0.0.0` néven. A build Vite-oldalt ad, publikus `exports`, önálló core build és deklarációs kimenet nélkül. A README mappamásolásos beágyazása jelenleg a forrásfájlokra támaszkodik.
- Az esbuild összesített importgráfjában az önálló `RpgRuntime.ts` belépési pont 3 forrásmodult és 34 543 bájt minifikálatlan ESM kódot adott külső runtime import nélkül. Az `index.ts` 25 modult és 274 315 bájtot adott, a React, Zustand, Lucide és Zod külső csomagként maradt. A méretek nyers esbuild kimenetek, a produkciós alkalmazásméret külön mérés.
- A jelenlegi `getDefaultRulesetBundle` az editor Zustand store-jából jön. A default ruleset betöltése önálló adat- vagy validáló belépési pontot igényel. A Zod maradhat a validáló felület függősége.
- A `subscribe` visszahívása változásjelzés payload nélkül. A `performAttack`, a `castSpell` és a `useItem` visszatérő `ActionOutcome.events` listája használható megjelenítéshez. A host a mutációt egyszer alkalmazza, az eseményekből a naplót és animációt frissíti.
- A runtime külső véletlenforrást elfogad. A mentés party, encounter és azonosított tárgyak adatát tartalmazza. A séma-, ruleset- és RNG-verzió, az óraállapot és a validált migráció még hiányzik. Az encounter azonosítója a spawn-lista indexéből képződik, ezért tartós VoidCrew-hivatkozáshoz külön kapcsolat kell a host példányazonosítójával.

## Mit kell lezárni az adapter előtt

1. Az önálló repóban kapjon regressziós tesztet az akcióengedélyezés, a célpontok ellenőrzése és a hibás ruleset import (R01–R03, R05). Az elutasított akció hagyja érintetlenül az állapotot és az RNG-t.
2. Készüljön külön, deklarációkkal kiadható core belépési pont és külön editor belépési pont. A kiadott csomagot egy Node fogyasztó importálja, hozzon létre runtime-ot és futtasson akciót React, Zustand és böngészős globálisok nélkül.
3. Legyen dokumentált, verziózott snapshot és mentésvalidálás, injektálható RNG és szimulációs óra, valamint külső entity ID-khoz illeszthető runtime azonosítás. A getter adjon olvasható snapshotot, a módosítás értesített műveleten keresztül történjen.
4. A VoidCrew meglévő `rpg:manifest` kimenetére kerüljön assethivatkozás-ellenőrzés. Ezután próbálható ki egy fantasy ellenféllel, fegyverrel, varázslattal, státusszal, loottal és mentéssel a [teljesítmény- és bővíthetőségi terv](scalability-and-development-plan.md) C szakasza. A közös engine és a sci-fi ruleset kompatibilitása külön elfogadási próba marad.
