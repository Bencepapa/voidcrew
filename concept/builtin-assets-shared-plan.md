# Terv: a beépített assetek ugyanúgy szerkeszthetők, mint a közösek

Állapot: **az 1–3. fázis elkészült** (2026-12-03), a 4–5. fázis még nem. A 3. fázisban csak a kinézet szerkeszthető; a statok máshol lesznek tárolva.

## Cél

Minden beépített asset az Eszközkezelőben ugyanúgy módosítható és közzétehető legyen, mint egy közös. A módosítás a Supabase-be kerül, és mindenkinél látszik, programkiadás és „Mentés a projektbe” nélkül.

## Eldöntött alapelvek

1. **Felülírás, nem átköltöztetés.** A beépített asset azonosítója nem változik (pl. `fantasyfloor1`), a pályákat nem kell átírni.
2. **Közzététel gombbal**, mint a közös asseteknél. A módosítás először helyi piszkozat, szabadon lehet kísérletezni, csak a Közzététel tölt fel.
3. **Egy asset, a legfrissebb állapot.** Mindenhol egyetlen bejegyzés látszik. Ha a repóban lévő változat az újabb, az látszik; ha a feltöltött, akkor az.
4. **Szinkron a repóba.** A legfrissebb látható állapot visszaírható a repóba. Utána az a beépített, és a játék csak akkor tölt a Supabase-ből, ha a szinkron óta újabb változat került fel.

## „A legfrissebb nyer”

- A verseny **egész assetre** szól, nem mezőnként. Ezért a közzétett változat teljes leírás: az első közzététel az asset minden fájlját feltölti, a későbbiek csak a megváltozottakat, a többire a korábbi változat mappájából hivatkoznak.
- A feltöltött változat ideje a közzététel ideje.
- A repó változatának idejét egy nyilvántartás őrzi (assetenként tartalom-hash és módosítási idő). Egy parancs frissíti; a `npm run check` hibát ad, ha egy beépített asset változott, de a nyilvántartás nem.
- A feltöltött változat csak akkor érvényes, ha újabb a repó változatánál.
- Ha a Supabase nem elérhető, a repó változata működik.

## Tárolás

```
void-textures/builtin/index/r<n>.json                       az összes közzétett változat jegyzéke
void-textures/builtin/<fajta>/<id>/r<rev>/<fájl>            az új vagy megváltozott fájlok
```

- Egy jegyzék: a játéknak egy listázás és legfeljebb egy letöltés elég, assetenkénti lekérdezés nélkül (Supabase forgalom).
- Minden fájl változtathatatlan, a service worker gyorsítótárazza.
- Két szerkesztő ütközése: a már létező `r<n>` feltöltése elutasításra kerül, a szerkesztő újraolvas, assetenként összefésül, és rákérdez, ha ugyanazt az assetet módosították.
- Várhatóan nem kell új SQL: feltölteni a szerkesztők már tudnak, törlés nincs. Az első fázisban ellenőrizendő.

## Szinkron a repóba (`npm run pull:shared`)

- A felülírásnál újabb állapotot beírja a repóba: leírás a beépített csomagba, fájlok a `public/` alá. A kódban lévő definíciókat nem írja át.
- A nyilvántartásban a repó változata megkapja a feltöltött változat idejét, és eltárolja a jegyzék sorszámát.
- Ezután a játék csak a jegyzéket nézi meg, és csak a szinkron óta közzétett assetek fájljait tölti le.
- Ha utána valaki a kódban módosítja ugyanazt az assetet, az lesz az újabb, és az látszik.
- A Supabase-ből semmit nem töröl.

## Működés a felületen

- A lakat helyett jelzés: **Beépített**, illetve **Beépített · feltöltött változat (r3)**.
- Módosítás → helyi piszkozat → **Közzététel** (a mai sárga sáv). Nincs automatikus feltöltés.
- **Visszaállítás a repó változatára**: ez is közzététel (új jegyzék-változat felülírás nélkül). Beépített asset nem törölhető.
- A „Mentés a projektbe” és a „Letöltés” gomb megszűnik. A `textureTuning.json` és az `actorSizes.json` mai értékei a repó változatának részei maradnak.

## Fázisok

| # | Tartalom | Méret |
|---|---|---|
| 1 | Alapréteg (jegyzék, nyilvántartás, betöltés, vendégek, piszkozat, ütközés, visszaállítás), a **textúrák** (hangolás, lépéshang, név, térképek cseréje) és a textúrák **repó-szinkronja** | nagy |
| 2 | **Képek** (matrica, felvehető tárgy, portré, töltőkép, égbolt) és **hangok**, szinkronnal | közepes |
| 3 | **Propok, ajtótípusok, NPC-k** (méret is), szinkronnal | nagy |
| 4 | **Párbeszédek, boltok**: ellenőrizni, mi írható felül ma azonosító alapján, és egységes felületre hozni | kicsi |
| 5 | **Kiadás**: a ZIP a látható változatot csomagolja; törlési és hivatkozás-kereső, hiánylista | közepes |

Minden fázis külön beolvasztható és kipróbálható.

## Kockázatok

- **Mindenkire hat azonnal:** egy elrontott beépített textúra minden pályán látszik. Védelem: közzététel előtt a használó pályák listája, és egy kattintásos visszaállítás.
- **Kódban rögzített viselkedés:** egyes beépített propoknak és NPC-knek olyan tulajdonságaik vannak, amelyeket a mai közös szerkesztő nem tud (pl. működtethető elemek, tetők, harci viselkedés). A 3. fázis előtt fajtánként el kell dönteni, mely mezők szerkeszthetők.
- **Régi piszkozat, újabb repó:** ha a repó változata közben frissül, a közzététel előtt a szerkesztő figyelmeztet.
- **Nem asset, kimarad:** tárgyak játékszabály-adatai (`ITEM_TYPES`) és a generált (szintetizált) hangok.

## Nem része a tervnek

- Beépített asset elrejtése a palettáról (törlés helyett). Később külön kérhető.
