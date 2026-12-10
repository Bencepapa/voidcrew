# Point and click beépítése az editorral, add-onként

Állapot: **az 1–5. fázis elkészült**, a 6–7. fázis terv. Előzmény: [point-and-click-prototype-plan.md](point-and-click-prototype-plan.md) (ennek a kameraterve továbbra is érvényes).

## Célok

1. Szerkesztés és játék között a Tab helyben vált, újratöltés nélkül, a nem mentett módosításokkal együtt.
2. A motor eseményei, története, párbeszédei és tárgyai point and clickben is működnek.
3. A point and click leválasztható add-on: a release-ből a kódja kihagyható.

## Döntések

| Kérdés | Döntés |
| --- | --- |
| GitHub Pages | egyelőre **benne van**, hogy a létjogosultságát meg lehessen vitatni |
| Világcsomagok / release | add-on nélkül |
| Harc | egyelőre nincs |
| Inventory | kell: batyu gomb, oldalról beúszó panel |
| Beállítások | fogaskerék a sarokban, nagyjából a fő játék beállításaival |
| Figura helye váltáskor | alapból ott marad; szerkesztésből könnyen áthelyezhető (lásd lent) |

## Felépítés

- `src/addons/registry.ts`: az add-onok listája. A `VITE_ADDONS` build-kapcsoló dönti el, mi kerül be; fejlesztői szerveren mindig benne van.
- Az `App.tsx` csak egy általános „játékmód” csatlakozót kap (mozgás, kamera, kattintás, saját felület, mit tiltson le a fő irányításból). A kalandjátékról nem tud semmit.
- A kalandjáték kódja és próbapályája a `src/modes/adventure/` alatt marad.
- A játék állapota (események, történet, inventory, ajtók) a meglévő `useGameState`.
- Add-on nélküli buildben a point and click pálya belső nézetben nyílik.

## A figura áthelyezése szerkesztés közben

Tab oda-vissza: a figura ott marad, ahol volt. Ha a helye közben fal lett, a legközelebbi járható pontra kerül.

Áthelyezésre két mód, mindkettő hasznos teszteléshez:

| Mód | Működés | Mikor |
| --- | --- | --- |
| Megfogás egérrel | szerkesztő módban a figura látszik, és a többi tárgyhoz hasonlóan húzható | pontos elhelyezés |
| „Játék innen” | gomb (és billentyű, pl. Shift+Tab): a figura a szerkesztő kamerája elé, a legközelebbi járható pontra kerül | gyors ugrás a pálya másik részére |

Kamera: a figura új helyét lefedő kamera veszi át a képet; ha egy sem fedi le, a legközelebbi. Amíg csak egy kamera van pályánként, ez a kamera utánafordul.

## Felület point and clickben

- Jobb alsó sarok: **batyu** gomb; a panel oldalról úszik be, nem állítja meg a játékot. Bezárás: újra a gomb, Esc, vagy kattintás a pályára.
- Jobb felső sarok: **fogaskerék**; a fő beállításablak, a belső nézetre vonatkozó tételek (látószög, fejmozgás, rácsmozgás, egérnézés) nélkül.
- Párbeszéd- és történetablakok: a meglévők.
- Nincs csapatpanel, harc, minimap.
- Nyitott: tárgy használata a pályán (batyuból kiválaszt, majd kattint) kell-e már az első körben.

## Fázisok

Mindegyik külön kiadható; a végén `npm run check` és füstteszt a fantasy és sci-fi játékon.

| # | Tartalom | Elfogadás |
| --- | --- | --- |
| 1 | Add-on regiszter, build-kapcsoló, a próbapálya átköltöztetése, ellenőrző script | add-on nélküli buildben nincs adventure chunk; Pages buildben van; a működés nem változik |
| 2 | Játékmód csatlakozó; a kalandmód az `App`-ban fut; Tab helyben vált | mentetlen fal megállítja a figurát; belépési esemény elsül; nincs újratöltés |
| 3 | Kattintás → odasétál → cselekszik (párbeszéd, tárgyfelvétel, ajtó, használat) | NPC-nél történet-párbeszéd indul; a felvett tárgy az inventoryba kerül; elérhetetlen célnál szól |
| 4 | Batyu panel és fogaskerék | telefonon és asztali gépen is nyílik, zárul, nem takarja el a párbeszédet |
| 5 | Figura megfogása és „Játék innen” | mindkét módon áthelyezhető, a kamera követi |
| 6 | Pályánkénti nézet-beállítás (`playMode`) a pályabeállításokban | mentés és visszatöltés megőrzi; `?mode=` nem szükséges |
| 7 | Később: több kamera pályánként, takarás | a prototípus-terv szerint |

## Kockázatok

- A kattintás és a „használat” ma a kamerától mért kis távolságra épül; külső kameránál a 3. fázisban cserélni kell.
- A `GameViewport` a külső nézetet csak a jelenet felépítésekor csatolja be; a helyben váltáshoz ezt módosítani kell.
- A rácsmozgás beállítás kikerülné a kalandmód mozgását; a módnak felül kell írnia.
- A meglévő HUD-részek belső nézetet feltételezhetnek.
