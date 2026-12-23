# Nyitó jelenet (Balzaali): hiánylista és terv

2026-12-04. Forrás: a „Nyitó jelenet Miki txt-ből” Drive-dokumentum (az olvasáskor érvényes állapot).
Csak terv, kód nem készült. A [STORY.md](../STORY.md) (2026-11-12) „nothing built” állapota elavult: a Twee
sztori-motor azóta elkészült (`src/game/story/`, [src/story/README.md](../src/story/README.md)).

Méretek: **S** kb. fél ügynök-kör, **M** 1 kör, **L** 2–3 kör.

## 1. A sztori jelenetekre bontva

| # | Jelenet | Mit kíván |
|---|---|---|
| J1 | Fekete képernyő, belső monológ (4–5 sor), közben ásás/lapátolás hang, szusszanás | időzített sorok, hangok, fekete takarás, nincs HUD, nincs mozgás |
| J2 | A feketeségen lapátkarmolás-sáv, mögötte sötétkék ég; egyre nagyobb rés | lépésenként táguló „kiásás” maszk |
| J3 | Alulról nézve látszik az ásó: ősz hajú, kék csuklyás köpenyes nekromanta | alacsony, felfelé néző kamera, ásó alak (póz/animáció vagy rajz) |
| J4 | A gödör széle, csillagos ég, kápolna, sírok | éjszakai temető díszlet |
| J5 | Párbeszéd Balzaali és a csontváz között | beszélőnév, portré, kattintásra léptetés, a játékos Balzaali, a „kamera” a csontváz |
| J6 | A/B választás: a csontváz neve Simon vagy Hugo | választás, ami átnevezi a csapattagot |
| J7 | Átmenet a játékba | nézőpontváltás (csontváz szeme → a csapat), HUD vissza, 2 fős csapat |
| J8 | Kezdőállapot | Balzaali + csontváz, Mágikus lövedék, felszerelés, 13 arany, Varázskönyv, gyűrű (+1 VÉ, +1 MVÉ) |
| J9 | Hosszú távú (nem a nyitóhoz) | grimoárok, új varázslatok, zombi/ghoul, Lich-cél, bomló portré, faluban küldetések |

## 2. Ami már megvan

| Terület | Állapot |
|---|---|
| Sztori-motor | Twee/Harlowe, változók, `@if`, quest, fejezetek, `@party join/leave`, `@stat`, `@roll`, `@give/@take/@reward`, események (`map_entered`, `chapter_start` stb.), `@window`, mentés |
| Szerkesztő | Dialogues panel: feltöltés, ellenőrzés, próba (`StoryPreview`), közzététel; NPC-hez `@npc` kötés |
| Párbeszéd UI | `StoryDialoguePopup` (NPC, portré), `StoryWindow` (eseményablak, portré és beszélő nélkül), választások billentyűvel és egérrel |
| Világ | pálya-triggerek, terminálok, zárak (`game/story.ts`); cellamagasságok; éjszakai égbolt (`public/skies/ejszaka.png`); lámpák, köd, időjárás, színvilág |
| Csapat | max 4 hely, tag kivétele/felvétele, kéz + hátizsák, HP/EN, portré `public/portraits/<id>.webp` |
| Harc/tárgy | `arcane_staff` (lövés típusú), `potion_red`, `potion_blue`, kreditek; `skeleton1`, `necromancer1`, `mage1` sprite-lapok |
| Egyéb | szerkeszthető hangok, zene; `STORY.md` jelenet-futtató terve |

## 3. Hiánylista

### Motor

| Kód | Hiány | Miért kell | Méret |
|---|---|---|---|
| M1 | **Jelenet-futtató**: lépéssorozat (sor, várakozás, hang, takarás, választás), kattintásra léptetés, kihagyás, hiba esetén is visszaadja a vezérlést | J1–J7. Ma a „cutscene” csak mentést tiltó jelző (lift, átmenet) | L |
| M2 | **Teljes zár**: nincs mozgás, nézelődés, harc, billentyű, HUD; a világ áll. A `worldPause.ts` bővítése | a játékos nem mozoghat magától | S |
| M3 | Fekete képernyő, elsötétítés/kivilágosodás, monológ-felirat | J1, J7 | S |
| M4 | **Kiásás-maszk**: fekete réteg, amelyen lapátnyomonként nyílik a rés (kézzel rajzolt maszk-lépések) | J2–J4 | M |
| M5 | **Jelenet-kamera**: megadott pont, magasság, irány, dőlés, látószög; lassú mozgás. Ma dőlés (pitch) csak a szerkesztőben van | J3–J4, J7 (csak a 3D változatnál) | M |
| M6 | Jelenet-szereplők: aktor póz/ásás ciklus, nem ébred, nem harcol, jelenet után eltűnik | J3 (csak 3D) | M |
| M7 | Hang parancs jelenetből: egyszeri effekt, háttérloop, késleltetés | J1–J4 | S |
| M8 | **Beszélő és portré** soronként a jelenetben/párbeszédben (nem NPC-hez kötve); a játékos karakterének sora is | J5 | M |
| M9 | **Karakter átnevezése** (`@name skeleton Hugo`), mentve; név behelyettesítése a szövegben | J6 | S–M |
| M10 | **Balzaali és csontváz mint csapattag**: új crew-bejegyzés, induló csapat beállítható (ma a fantasy fix négyes: aldra, borin, merlen, elara), 2 kártyás HUD ellenőrzése | J7–J8 | M |
| M11 | **Új játék indítása**: kezdő pálya, kezdő csapat, felszerelés, arany, a nyitó egyszer fut le; „reset save” után újra | J1, J8 | M |
| M12 | Mágikus lövedék manáért: fegyver-szerű akció EN-költséggel (a `weapons.ts`-ben nincs EN-költség) | J8 | S–M |
| M13 | Varázskönyv gomb a felszerelés mellett, varázslatlista (helyet nem foglal) | a dokumentum megjegyzése; illeszkedik a `fantasy-ui-plan.md` könyv paneljéhez | M |
| M14 | Gyűrű/homlokpánt helyek és VÉ/MVÉ | J8; az RPG-magtól függ (`rpg-ruleset-integration-plan.md`) | L, **halasztható** |

### Szerkesztő

| Kód | Hiány | Méret |
|---|---|---|
| E1 | A Dialogues próba játssza le a jelenet-parancsokat is (lista, ill. „lejátszás a pályán”) és ellenőrizze őket (ismeretlen hang, beszélő, jelölő) | M |
| E2 | Jelölő eszköz a pályán: kamera- és szereplőpontok, „nézet megmutatása” (3D változat) | M |
| E3 | Induló csapat / új játék beállítás (elsőre elég JSON/Twee fájlban) | S (fájl), M (űrlap) |
| E4 | Vizuális lépéslista jelenetekhez (`STORY.md` 9. lépés) | L, **nem kell a nyitóhoz** |

### Tartalom

| Kód | Tartalom | Megjegyzés | Méret |
|---|---|---|---|
| T1 | Nyitó `.twee` (sorok, jelenet-parancsok, A/B) | a szöveg kész, tördelni kell | S |
| T2 | Portrék: Balzaali, csontváz | a bomló változatok később | S |
| T3 | Hangok: ásás/lapátolás (több változat), szusszanás, éjszakai ambient, esetleg zene | ma nincs ilyen a `public/sounds`-ban | S |
| T4 | Temető pálya: sírgödör, éjszakai ég, sírok | | M |
| T5 | Propok: sírkő(k), fejfa, kápolna, földkupac, ásó | nem találtam ilyet a beépített propok között; a megosztott tárat nem néztem | M |
| T6 | J2–J3 rajzok/maszkok, ásó Balzaali (illusztráció vagy sprite) | lásd 4. döntés | M |
| T7 | Balzaali csapattag-grafika/portré; csontváz csapattag-portré | a `necromancer1` lap megfelelőségét ellenőrizni kell | S–M |
| T8 | Tárgyak: gyógyital/mana (megvan), Varázskönyv, varázstoll, üres pergamen, ásó, homlokpánt, gyűrű, kés, alma (ikon + leírás) | elsőre „díszítő” tárgyként | S–M |

## 4. Fő döntés: hogyan legyen a kiásás (J2–J4)

| | A: rajzolt (2D rétegek) | B: élő 3D | C: vegyes (javasolt) |
|---|---|---|---|
| Mi | 3–5 illusztráció + maszk | temető pályán kamera és ásó aktor | J1–J4 rajzolt képek maszkkal, J5-től a 3D temető |
| Kell | M1–M4, M7, T6 | M1–M7, E2, T4, T5, animáció | M1–M4, M7, T4, T6 |
| Előny | a leírt kép pontosan, gyors, telefonon olcsó | egységes a játékkal | hangulatos nyitás, a játék rögtön a temetőben indul |
| Hátrány | stílustörés a játék felé | alulnézet, gödör, sprite-ásás a legkockázatosabb | a váltásnál egyeztetni kell a képet a 3D díszlettel |

## 5. Lépések

| Lépés | Tartalom | Függ | Méret | Eredmény |
|---|---|---|---|---|
| 0 | Döntések (6. fejezet) | – | – | |
| 1 | Jelenet-parancsok a Twee dialektusban és futtatásuk: M1, M2, M3, M7 | 0 | L | fekete képernyős monológ hanggal, kihagyható |
| 2 | M8, M9 | 1 | M | párbeszéd portréval, A/B névválasztás |
| 3 | M10, M11, E3 | 0 (2-vel párhuzamosan mehet, de közös fájlok: crew, meta) | M–L | új játék 2 fővel |
| 4 | M4 + T6 (C változat) | 1 | M | kiásás-effekt |
| 5 | T4, T5 temető pálya (a 3. lépés kezdő pályája) | 0; független a motortól | M | |
| 6 | T1, T2, T3 összeillesztés, E1; végigjátszás asztalon és telefonon | 1–5 | M | **a nyitó kész** |
| 7 | M12, M13, T8 | 3 | M–L | Mágikus lövedék, Varázskönyv |
| 8 | Csak 3D igény esetén: M5, M6, E2 | 1 | L | élő kamerás jelenet |
| 9 | Később: M14, bomlás-portrék, grimoárok, feltámasztások, falu | RPG-mag | L+ | |

A nyitó (1–6) nagyságrendje: kb. 7–9 ügynök-kör, plusz a grafika és a hang.

### Javasolt parancsforma (egyeztetendő)

A meglévő `@` dialektus bővítése, hogy a szerző Twine-ban maradhasson (nem ink, nem új formátum):

```
:: Nyito [on]
@on chapter_start
@scene full
@black on
- Ezt nem hiszem el!
@sfx shovel
@wait 1.5
@reveal 1
@speaker balzaali
Morten szakállára, elegem van ebből! Most már mássz ki onnan!
[[Igen, akkor is! Már nem élsz. Most már Simon vagy és kész.->NevSimon]]
[[Mit bánom én! Akkor legyél Hugo!->NevHugo]]
```

Ma egy passzus egyszerre fut le (szöveg összegyűjtve, majd választások), ezért a jelenet-passzusnál a motornak
**sorrendben, lépésenként** kell kiadnia a sorokat és parancsokat. Ez az 1. lépés lényegi motormódosítása;
a meglévő párbeszédek viselkedése maradjon változatlan. A `@speaker` ma fejléc (banterhez), soronkénti
beszélőhöz új jelentés vagy új jelölés kell (pl. `BALZAALI: szöveg`). A Harlowe-átalakítónak az új sorokat
változatlanul kell átengednie.

## 6. Döntések és nyitott kérdések (2026-12-04)

Eldöntve:
- A Balzaali-történet a **fő kampány**, lecseréli a mostani négyfős fantasy csapatot; az eddigiek csak próbák voltak.
- **Az EN a mana.**
- Egyelőre **csak magyar**; később automatikus fordítás lektorált javítással. Szinkron nem lesz.
- Kell **mentés és betöltés**.
- Pályából egyelőre a **temető** és Balzaali **otthona** van meg.

Nyitott:
1. Kiásás: rajzolt, 3D vagy vegyes (4. fejezet)?
2. Mi történik, ha Balzaali meghal?
3. ~~Mentés/betöltés formája~~: mindkettő (2026-12-22): automatikus mentés és tetszőleges számú kézi mentés, `src/game/save/`.
4. A lövedék mana-költsége, cooldownja, Balzaali induló HP-ja.
5. VÉ/MVÉ gyűrű: elég most leírásként?

## 8. Állapot (`agent/balzaali-opening` ág)

- Kész: M1, M2, M3, M7 (egyszeri hang; háttérhurok még nincs), M8, M9; a nyitó vázlata: `src/game/story/fixtures/opening-1.twee`.
- Hátra a motorból: M10–M12 (csapat, új játék, mentés/betöltés, mana-lövedék), M4 (kiásás-maszk, 1. döntés után).
- Böngészőben még nem ellenőrzött (`concept/verification-checklist.md`).
- Ásás- és szusszanás-hang nincs; a vázlat a `hammer` mintát használja helyette.
- A meglévő, nem jelenet párbeszédek a `@name`-et csak a `{name:…}` behelyettesítésben mutatják; a napló még a régi nevet írhatja.

2026-12-22: a harmadik vázlat (`opening-3.twee`) az Ingame Temetőbe került, `src/story/published/fantasy/nekromanta-1-1-temeto.twee` néven, a fejezetlánc első
szakaszaként (`nekromanta-kampany.twee`). A pálya díszletét a `scripts/dress-opening.ts` teszi rá a megosztott pálya legfrissebb fájljára.

## 7. Kockázatok

- A telefonos hang csak érintés után indulhat: a fekete képernyő elé kell egy „Koppints a kezdéshez”.
- Jelenet közben nincs mentés: bezárás után a nyitó elölről indul (rövid, elfogadható), a névválasztás csak a végén mentődik.
- A `@window` ablak ma harc/átmenet utáni nyugalomra vár, és Esc-re bezárható: a nyitó nem épülhet rá módosítás nélkül.
- A csapat-azonosítókat több hely fixen ismeri (`crew.ts`, `meta.ts` induló fegyverek, portrék, mentések): régi fantasy mentéseket ellenőrizni kell.
