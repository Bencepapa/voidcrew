# NPC-szerkesztő: 4 irány, framek, kiegészítők, takaró maszk (terv, 2026-12-11)

Még semmi nincs megvalósítva ebből.

## 1. 4 irányú sprite (3 oszlop: szemből, oldalról, hátulról)

A kód alapján már működik:
- 3 oszlopnál az alapkiosztás: elöl = 1. oszlop, oldal és ferdén elöl = 2. (a másik oldalon tükrözve), hátul és ferdén hátul = 3. Csak a középső tükröződik.
- A járás, támadás és halál több soros lehet, a találat, az állás és a roncs egy-egy soros.

Teendő: kipróbálni a szerkesztőben és játékban egy valódi 3 oszlopos képpel. Ha az oldalnézet a másik irányba néz, a „Nézetek oszlopai” alatt a tükrözés átállítható.

## 2. Eltérő számú animációs frame

NPC-nként már eltérhet: ahány sort adsz egy mozdulathoz, annyi frame. A járás egy lépés alatt végigmegy az összesen. Ami hiányzik:

| Hiány | Most | Javaslat |
|---|---|---|
| Álló animáció | egy sor | több „állás” sor, lassú váltással |
| Találat | egy sor | több sor, a 320 ms-os póz alatt végigjátszva |
| Hosszú támadás | 350 ms, 70 ms/frame: 5 frame fér bele | a póz hossza a framek számát kövesse |
| Sorrend (pl. 1-0-2-0) | csak a beépítetteknél | sorrend-mező a feltöltött NPC-nél is |

## 3. Kiegészítők rápróbálása

Már megvan: fogáspontok (jobb kéz, bal kéz, fej, +1 egyéni), oszloponként és framenként beállítható helyzet, szög és előtte/mögötte; a kiegészítő markolatpontja a fogáspontra illeszkedik; előnézet.

Új: „Próbafülke” az előnézet mellett, fogáspontonként egy dropdown (pl. jobb kéz: kard, bal kéz: lámpás, fej: kalap). Csak előnézet, a mentett NPC-t nem módosítja.

Fontos: a markolatpont a **tárgyhoz** tartozzon (egyszer beállítva minden figurán jó), a fogáspont a **figurához**.

## 4. Takaró maszk

- Framenként festhető: kerek vagy szögletes ecset, állítható méret, radír, visszavonás; színes, kikapcsolható réteg.
- Eldöntve (2026-12-11): fogáspontonként külön szín (piros = jobb kéz, zöld = bal kéz, kék = fej), így a bal kéz maszkja nem takarja a jobb kézben lévő tárgyat.
- Tárolás: egy `mask.png` a sheet mellett, azonos méretben. A régi NPC-k változatlanok.
- Rajzolás: figura, rá a tárgy, majd a figura maszkolt pixelei még egyszer.
- A rács igazításakor (átrakás) a maszk is együtt mozog a képpel.

## 5. Első lépés (MVP)

Próbafülke + maszk: egy kiegészítőt váltogatva minden figurán jól jelenjen meg, az előnézetben és játékban is. Framenkénti, kiegészítőnkénti finomigazítás nincs benne.

## 6. Később

- **Szett:** a felszerelés néven mentve az NPC definíciójában (pl. „útonálló két rövidkarddal”, „tyúkos”).
- **Pályaszerkesztő:** az elhelyezett NPC-nél szett választható (új mező a pályafájlban).
- **Bake betöltéskor:** csak ha a mérés szerint a plusz rajzolás lassít; addig futás közbeni rétegezés.

## Sorrend

1. (1) kipróbálása. 2. Próbafülke. 3. Maszk. 4. Hiányzó animációk (2). 5. Szett és pályaszerkesztő.

## Nyitott kérdések

1. A frame-hiányokból melyik kell tényleg?
2. A szett az NPC-hez tartozzon, vagy legyen közös, több NPC-re alkalmazható?
