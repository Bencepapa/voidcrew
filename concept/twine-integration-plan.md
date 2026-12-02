# Twine-integráció: terv (2026-12-02)

## Kiindulás

A szerző a Twine-ban (Harlowe) és sima szövegfájlban dolgozik, a fájlt elküldi; az alkalmazást egyelőre nem használja.

## Ami már megvan

| Rész | Hol | Korlát |
|---|---|---|
| Twee feltöltés, próba, közzététel | Eszközkezelő, párbeszédek (`DialoguesPanel`) | csak az egyszerű párbeszédtár: linkek, `@shop`, `@end` |
| NPC kötése `Start` passzushoz | NPC beállításai | ugyanaz |
| Sztori-motor: változók, `@if`, quest, tárgy, csapat-lekérdezés, események | `src/game/story/` | csak a repóba tett `src/story/*.twee` fájlokból tölt |
| Mentés | sztoriállapot a mentésben, párbeszéd alatt nincs mentés | - |

**A fő rés: a feltöltött fájlok nem érik el a sztori-motort.** A két utat egyesíteni kell.

## Döntések (a felhasználótól)

- A logika nagy része Harlowe-ban íródik, hogy Twine-ban kipróbálható legyen. A saját `@` parancsokat a Twine csak kiírja.
- Közös stat parancs: `@stat <karakter> HP +5`, `@stat <karakter> MP -5`.
- Kell `@party join/leave` és `@roll`.
- A mentés a motor változóit és statjait tárolja; ennél többet most nem tervezünk.

## Parancsok

```
@stat mira HP +5
@stat rook ATK -2 [10m]        // opcionális időtartam
@party join lana
@party leave rook
@roll mira AGI 12 -> Sikerült | Nem sikerült
```

- `<karakter>`: azonosító, vagy `active` / `all`.
- A statnevek és a próbák az RPG ruleset core-ból jönnek (`docs`: `rpg-ruleset-integration-plan.md`); előtte egyeztetni kell, mely próbák elérhetők a játékban.
- `@roll` két passzusra ágazik. Javasolt alap: a játékos egy rövid sort lát („Ügyesség-próba: 14 / 12 – siker”), pályánként vagy beállításban „csak siker/kudarc” módra váltható.
- Feltételben: `stat(mira, HP) < 10`, `party(lana)`.

## Események

Meglévő: `enemy_dead`, `item_picked`, `map_entered`, `level_exit`.

Új javaslat: `area_entered <pálya:zóna>`, `door_opened <id>`, `terminal_used <id>`, `member_down <ki>`, `hp_low <ki>`, `rest`, `time <perc>`.

Eseményre nyíló párbeszédablak: `[on]` passzus `@window` fejléccel (ma a szöveg csak a naplóba kerül). Harc közben a következő nyugodt pillanatig vár.

## Harlowe-átalakító (részhalmaz)

| Harlowe | Nálunk |
|---|---|
| `(set: $wolves to 0)`, `(set: $wolves to it + 1)` | `@var`, `@set` |
| `(if: $x > 3)[…]`, `(else-if:)`, `(else:)` | `@if / @else` |
| `(link-goto:)`, `[[A->B]]` | link |
| `(print: $x)`, `$x` a szövegben | változó kiírása (új) |
| `@…` kezdetű sor | változatlanul a mi parancsunk |
| minden más makró | hibalista: fájl, passzus, sor |

Teszt-előbeállítás: a Twine „Test” módjában futó `debug-startup` tagű passzus (`(set: $wolf_count to 10)`, `(set: $has_potion to true)`). Az átalakító a `debug-*` passzusokat kihagyja.

Nyitott: a játék adatait kérdező feltételek (`has()`, `party()`) Harlowe-ban nincsenek. Javaslat: a szerző `$has_potion` változót használ, és egy sorban deklarálja a kötést: `@bind $has_potion = has(potion)`.

## Saját szerkesztő: ráfordítás

| Szint | Tartalom | Méret |
|---|---|---|
| 1 | szövegszerkesztő az Eszközkezelőben: szintaxiskiemelés, `@` és azonosító-kiegészítés, élő hibalista, próba tetszőleges passzustól, változók kézi beállítása | közepes (kb. 2–3 Codex-kör) |
| 2 | passzus-gráf nézet, átnevezés linkfrissítéssel | nagy (további 3–4 kör) |
| 3 | teljes vizuális szerkesztő | nem javasolt, a Twine ezt tudja |

Javaslat: 1. szint, de csak az átalakító után. A szerző marad a Twine-ban.

## Mentés és utólagos szerzői módosítás

Ötletek a beragadás ellen, olcsótól drágáig:
1. Közzétételkor összevetés az előző verzióval: eltűnt vagy átnevezett passzus, változó, quest → figyelmeztetés.
2. Statikus ellenőrzés: olyan tárgy vagy változó, amelyet feltétel kér, de semmi nem ad.
3. `[migrate]` passzus verziószámmal: régi mentés betöltésekor egyszer lefut (pl. pótolja a hiányzó kulcsot).
4. Az utolsó néhány automatikus mentés megtartása, hogy vissza lehessen lépni.

## Sorrend

1. Feltöltött fájlok a sztori-motorba (egy feltöltés, próba, közzététel); 1–2. ellenőrzés.
2. `@stat`, `@party`, `@roll`; új események; `@window`.
3. Harlowe-átalakító `debug-startup` kihagyással.
4. Saját szerkesztő 1. szint.

## Kérdések

- Mely képességpróbák legyenek először, és látsszanak-e a számok?
- Kik csatlakozhatnak a csapathoz, és hány hely van?
