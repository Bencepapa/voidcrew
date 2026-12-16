# Hordozható fényforrások – terv (2026-12-16, frissítve 12-17)

## Játékszabály
- Új „fény" hely az inventoryban, egyszerre egy forrásnak. Ha üres (vagy kiégett), a hordozott fény 0%.
- Használat közben fogy az ereje.
- A fali fáklyák és a pályafények változatlanok.
- Fáklya, gyertya, lidércfény boltban vehető vagy dungeonban található.
- A kezet és a tárgyat sosem látjuk: a különbséget csak a fény színe, ereje és mozgása adja.

| Forrás | Fényerő | Hatótáv | Effekt | Szín | Égési idő (javaslat) |
|---|---|---|---|---|---|
| Fáklya | 100% | 8 | erős pislákolás, a fény picit ugrál | meleg narancs | 5 perc |
| Lámpás + gyertya | 60% | 5 | gyenge lángrezgés, lépéskor imbolygás | sárga | 10 perc |
| Varázsfény (spell) | 80% | 7 | lassú, finom lüktetés, nyugodt lebegés | spell színe | 2 perc |
| Lidércfény | 20% | 3 | alig | kékes | 8 perc |

- Az utolsó 20%-ban a fény fokozatosan gyengül és akadozik.
- A HUD mutatja a hátralévő időt (csík a fény hely alatt).
- Az idő a játékórával fogy: szünetben áll.

## Editor
- Pályánként kapcsoló: „a fényhez fényforrás kell". Alapból ki, így a meglévő pályák és a sci-fi nem változnak.
- A mai fejlámpa-erősség csúszka marad a 100% alapja; a fejlámpa színe ilyen pályán nem számít.
- Éjszakai kültér: ugyanez a kapcsoló.
- Forrásonkénti értékek (fényerő, hatótáv, idő, szín, lüktetés) első körben kódban, később Asset Managerben.

## Technika
- `GameViewport.tsx` `pointLight` + `frameLoop.ts`: intenzitás, szín, hatótáv, lobogás az aktív forrásból.
- Tiszta szabálymodul (`src/game/lightSource.ts`) tesztekkel.
- `inventory.ts`: új slot; a `Slot` kap hátralévő időt (a félig égett fáklya nem olvad össze az újakkal).
- `items.ts`, bolt, pályára lerakható tárgyak; `spells.ts`: fény-spell (ma csak támadó spell van).

## Lidércfény és szalamandra (gyűjthető díszlény)
- Lidérc: kék fénypötty vagy kis lángocska (részecske) saját fényforrással, éjjel a lápon/erdőben cikázik.
- Elkapható: lassú, nem ijedős; a pályán kijelölt ülőhelyen tovább marad (meglévő ülőhely-rendszer: `creatureRuntime.ts`, `perchedCreatures.ts`). Később csalitárgy és üveg.
- Elkapva összetevő a komponensekhez/varázslatokhoz (hozzávaló-zsák), vagy fényforrás üvegben.
- Albínó szalamandra: a farka értékes összetevő, boltban eladható.

## Fázisok
1. Fény hely, fáklya + lámpás/gyertya, fogyás, gyengülés, pislákolás és imbolygás, pálya-kapcsoló, bolt.
2. Varázsfény spell.
3. Lidércfény a pályán, elkapás, összetevő és fényforrás; utána szalamandra.
4. Asset Manager beállítások.

## Nyitott kérdések (javasolt válaszokkal)
1. Egy fény hely az egész partinak.
2. A lámpás megmaradó tárgy, a gyertya fogy benne.
3. A fenti égési idők.
4. L billentyűvel le lehet oltani, hogy spóroljunk.
5. Lidércet üres üveg tárggyal lehet bezárni (3. fázis).
