# Terv: a beépített assetek ugyanúgy szerkeszthetők, mint a közösek

Állapot: **jóváhagyásra vár**, még semmi nem készült el belőle.

## Cél

Minden beépített asset az Eszközkezelőben ugyanúgy módosítható és közzétehető legyen, mint egy közös. A módosítás a Supabase-be kerül, és mindenkinél látszik, programkiadás és „Mentés a projektbe” nélkül.

## Alapötlet: felülírás (overlay), nem átköltöztetés

- A beépített asset **azonosítója nem változik** (pl. `fantasyfloor1`), a pályákat nem kell átírni.
- A repóban lévő változat marad az **alap**. A Supabase-be csak a **változás** kerül: a módosított mezők és az újonnan feltöltött fájlok. A teljes asset nem.
- Betöltéskor: alap + közzétett felülírás + helyi piszkozat.
- Ha a Supabase nem elérhető, az alap működik.
- Amit a felülírás nem érint, azt a kód későbbi frissítése továbbra is javíthatja.

Az átköltöztetést (minden beépített feltöltése új közös azonosítóval) nem javaslom: át kellene írni a pályákat és a kódban lévő hivatkozásokat, és a ~140 MB beépített tartalom a Supabase forgalmát terhelné.

## Tárolás

```
void-textures/builtin/index/r<n>.json                       az összes felülírás jegyzéke
void-textures/builtin/<fajta>/<id>/r<rev>/<fájl>            csak a lecserélt fájlok
```

- Egy jegyzék: a játéknak egy listázás és egy letöltés elég, assetenkénti lekérdezés nélkül (Supabase forgalom).
- Minden fájl változtathatatlan, a service worker gyorsítótárazza.
- Két szerkesztő ütközése: a már létező `r<n>` feltöltése elutasításra kerül, a szerkesztő újraolvas, összefésül (assetenként), és rákérdez, ha ugyanazt az assetet módosították.
- Várhatóan nem kell új SQL: feltölteni a szerkesztők már tudnak, törlés nincs. Az első fázisban ellenőrizendő.

## Működés a felületen

- A lakat helyett jelzés: **Beépített**, illetve **Beépített · módosítva (r3)**.
- Módosítás → helyi piszkozat → **Közzététel** (a mai sárga sáv), pont mint a közös asseteknél. Nincs automatikus feltöltés minden csúszkahúzásra.
- **Alapértékre visszaállítás**: új jegyzék-változat a felülírás nélkül. A beépített asset nem törölhető.
- A „Mentés a projektbe” és a „Letöltés” gomb megszűnik. A `textureTuning.json` és az `actorSizes.json` mai értékei az alap részei maradnak.

## Fázisok

| # | Tartalom | Méret |
|---|---|---|
| 1 | Alapréteg (jegyzék, betöltés, vendégek, piszkozat, ütközés, visszaállítás) és a **textúrák**: hangolás, lépéshang, név, térképek cseréje | nagy |
| 2 | **Képek** (matrica, felvehető tárgy, portré, töltőkép, égbolt) és **hangok** | közepes |
| 3 | **Propok, ajtótípusok, NPC-k** (méret is) | nagy |
| 4 | **Párbeszédek, boltok**: ellenőrizni, mi írható felül ma azonosító alapján, és egységes felületre hozni | kicsi |
| 5 | **Kiadás**: a `pull:shared` és a ZIP a felülírt változatot csomagolja; törlési és hivatkozás-kereső, hiánylista | közepes |

Minden fázis külön beolvasztható és kipróbálható. A pályazene, a lépéshang és a törlés meglévő útjait használja.

## Kockázatok

- **Mindenkire hat azonnal:** egy beépített textúra elrontása minden pályán látszik. Védelem: közzététel előtt a használó pályák listája, és egy kattintásos visszaállítás.
- **Kódban rögzített viselkedés:** egyes beépített propoknak és NPC-knek olyan tulajdonságaik vannak, amelyeket a mai közös szerkesztő nem tud (pl. működtethető elemek, tetők, harci viselkedés). Ezeknél a 3. fázis előtt fajtánként el kell dönteni, mely mezők szerkeszthetők.
- **Nem asset, kimarad:** tárgyak játékszabály-adatai (`ITEM_TYPES`) és a generált (szintetizált) hangok.
- **A repó és a tár eltávolodhat:** a felülírások a 5. fázisban visszaírhatók a repóba egy paranccsal, ha ezt kéred.

## Döntések, amelyek rád várnak

1. Felülírás (javasolt) vagy teljes átköltöztetés?
2. Közzététel gombbal (javasolt) vagy azonnali automatikus feltöltés?
3. Kell-e a beépített assetet elrejteni a palettáról (törlés helyett)?
4. Kell-e a felülírások visszaírása a repóba?
