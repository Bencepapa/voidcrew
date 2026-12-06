# Fantasy játék – új UI terv

Hatókör: a **fantasy** világ **játék** nézete. A sci-fi és a szerkesztő változatlan.
Minták (`concept/ui-review/`):
- `layout-v2-framed.webp` – **az aktuális keretes elrendezés**
- `layout-v2-floating.webp` – opcionális lebegő UI
- a két `Kazamata …png` – korábbi változat (stílusminta)

## 1. Keretes elrendezés (alap)

Három oszlop, külön teljes szélességű alsó sáv nélkül.

```
┌──────────┬────────────────────────┬───────────────┐
│ Cím      │                        │ [1]     [2]   │ első sor
│ Minimap  │       Játéktér         │               │
│ 400      │       920×850          │ [3]     [4]   │ hátsó sor
├──────────┤                        │ 600×700       │
│ Könyv    │                        ├───────────────┤
├──────────┼────────────────────────┤ Irányok       │
│ ◇ ▤ ◒ ⚙  │ Üzenetek               │ 3×2, nagy     │
└──────────┴────────────────────────┴───────────────┘
   1920×1080-ra vetített kiinduló méretek
```

- Gombok balra lent, közvetlenül a könyv alatt, amit váltanak.
- Iránygombok jobbra lent, nagyok (hüvelykujjal elérhetők).
- Log csak a játéktér alatt.
- Kártya (300×350): portré, név, HP/MANA, két kéz slot, 0–2 quickslot.
- Könyv: 3 oszlopos ikonrács, 2 sor; magasabb képernyőn több sor.
- Könyvjelzők a könyv **jobb szélén**, függőlegesen, a játéktérre rálógva;
  hely **6 varázslatszintnek** (I–VI). A rálógó sáv nem takarhat a világban
  kattintható dolgot a középső részen, és a lebegő ablakok fölötte nyílnak.

## 2. Reszponzivitás – egy elrendezés mindenre

A méret a magasságból jön (`skála = min(magasság/1080, szélesség/1920)`),
a többletet a rugalmas részek kapják.

| Képernyő | Viselkedés |
|---|---|
| 16:9 | alapméretek |
| 2:1, 21:9 | oldaloszlopok fixek, játéktér és log szélesedik, díszek jelennek meg |
| 32:9 | játéktér max. kb. 2,4:1, azon túl dísz |
| 16:10, 4:3, tablet | szélesség szerint skáláz; a többletmagasság a játéktéré, a könyvé (több sor) és a díszeké |
| kis kijelző | kompakt keret: vékony szegélyek, kevés dísz, gombok min. 48 CSS px |

- A böngésző nem ad megbízható PPI-t. A CSS px már sűrűség-független, ezért
  a minimum gombméret, az érintés (`pointer: coarse`) és egy **UI méret**
  csúszka dönt.
- Méretellenőrzés: 844×390, 932×430, 1024×768, 1280×800, 1920×1080,
  2560×1080, 3840×1080.
- Álló nézet: „fordítsd el” képernyő.

## 2b. Lebegő UI (opcionális)

A játéktér teljes képernyős, ugyanazok a komponensek lebegve:

- bal fent cím és minimap, jobb oldalt a **2×2** kártyák, alattuk a könyv
  gombbal nyitható (a kártyák helyén);
- bal lent irányvezérlő (a fordulás is rajta), alatta a log;
- jobb lent gombok (pentagramma, könyv, zsák, fogaskerék);
- **UI elrejtése** egy mozdulattal; egy kis gomb vagy érintés hozza vissza.
  Harcban vagy sérüléskor a kártyák visszatűnnek.

A lebegő minta többi eleme helykitöltő (kard és pajzs gomb nincs).

Settings › Felület: UI mód (keretes / lebegő), UI méret, iránygombok ki/be.

## 2c. Automap

A minimap automap: csak a felfedezett terület látszik. Referencia:
`automap-ref-underkeep.png`.

- Jelkulcs a maihoz hasonló (falak, ajtók, jelölők), pergamen stílusban.
- A felfedezett cella teljes; ahol ismeretlen terület folytatódik, a határ
  nyitott: nincs falvonal, a következő cella csak részben, elhalványulva
  rajzolódik (félig felfedezett szoba).
- Fal csak ott, ahol ténylegesen látott fal van.
- Cellaállapot: ismeretlen / felfedezett; a rálátás (látótér) fed fel.
  A mentés pályánként őrzi.
- A mai `Minimap`-ben felfedezettség-nyilvántartást nem találtam: új, tiszta
  modul (`automap.ts`, teszttel). A szerkesztő térképe mindent mutat.

## 3. Könyv panel (bal alsó) és gombok

| Gomb | A könyv tartalma | Könyvjelzők |
|---|---|---|
| Pentagramma | varázslatok (később sötét / normál) | szintek |
| Könyv | napló, küldetések, „Balzaali emlékezete” | fejezetek |
| Zsák | hátizsák; külön lapon komponensek, főzés | tárgyak / komponens / főzet |
| Fogaskerék | Settings menü | – |

A minta szerint négy gomb; a mozsár a zsák egyik könyvjelzője. Műhelyben a
komponens lap nyílik meg magától.

A könyv adatvezérelt (`oldal = ikonrács + könyvjelzők`). A Use/Open/Search és
a Jump down helyzetfüggő gombként a játéktér alján jelenik meg.

A quickslotba bármilyen eszköz mehet (jellemzően fogyóeszköz).

## 4. Varázslás és műhely

Forrás: „A Balzaali DC VARÁZSLATRENDSZERE” (Drive, 2026-11-27-i állapot).

- A varázslat manát és legtöbbször komponenst fogyaszt (közönséges 1–2.,
  nem gyakori 3–4., ritka 5–6. szint; egyedi külön). Az energiamágia csak mana,
  a tekercs mana nélkül megy. Egyes iskolák alapanyagot is kérnek (tűz: szén,
  illúzió: szemgolyó).
- A varázslat a könyvből a mágus **kéz slotjába** kerül; használat után az ikon
  balról jobbra világosodik vissza. Ez a fegyverek cooldownjának is a jelzése.
- A könyvben a varázslat alatt: manaigény, komponens típusa és hány elsütésre
  elég. Hiány esetén szürke, az ok felugróban.
- **Oldal alja:** minden varázslatoldal alján látszik, hány kész komponens van
  a típusból, amit az oldal szintje használ: I–II. oldal közönséges, III–IV.
  nem gyakori, V–VI. ritka. Csak akkor jelenik meg, ha az oldalon már ismerünk
  legalább egy varázslatot. A varázslat felugrója ugyanebből számolja, hány
  elsütésre elég.
- Összetevő → komponens: 3 / 5 / 10 egység (közönséges / nem gyakori / ritka);
  összetevőnként megadott egységérték (pl. 3 mocsárszirom = 1 egység) és
  begyűjthető mennyiség (pl. fül 10, gomba 20).
- Ritkaság jelölése a slot keretén: 1 / 2 / 3 átlós csík (nem csak szín).

**Műhely nézet** (a teljes bal oszlop, 400×855, a minimap helyén is) – a
műhelyt a mozsár adja, két változat készült, a látványterven a Műhely
vezérlősáv választja (A / B). A könyvjelzők a helyzetet jelzik:

| Könyvjelző | Helyzet |
|---|---|
| Bolt | alkimistánál vagyunk: minden mozsár, adás-vétel, kínálat, műhelydíj |
| I | bronz mozsár nálunk: csak közönséges komponens, bárhol, bolt nélkül |
| II | ezüst mozsár: közönséges és nem gyakori |
| III | arany mozsár: mindhárom |

**A változat (Miki ötlete): három mozsár.** Három oszlop (közönséges / nem
gyakori / ritka): felül a kész komponensek száma és a Készít gomb, alatta a
mozsár saját slotjai (2×2), ide kell gyűjteni az összetevőt. Alatta
„3 / 5 egység”, és hogy mennyi hiányzik még. A hiányzó mozsár oszlopa szürke
és „Nincs ilyen mozsarad”. Lent a tarisznya (6×4) és „Mindent a mozsárba”;
bolt gombok és kínálat csak az alkimistánál.

**B változat: egy mozsár** (bronz / ezüst / arany = 1 / 2 / 3 szint; az alkimistánál
mindig arany). A kész komponensek és a Készít gombok felül, alattuk a mozsár
egyetlen sora (6 slot), alatta egy sáv, ami az összetevők egységben mért
összértékét mutatja, rajta az I. (3), II. (5) és III. (10 egység) jelzéssel.
Ahogy a sáv telik, sorra aktiválódnak a Készít gombok; a mozsár szintje feletti
gombok zároltak. A készítés a hozzá tartozó egységet vonja le a sávból.
Praktikusabb: egy hely, egy folyamatjelző; az A változat a Miki-féle
külön-gyűjtés.

A játéktér és a karakterek látszanak. Úton (mozsár nélkül) a komponens lap
csak mutatja a készletet. A főzetkészítés ugyanez a nézet, külön
könyvjelzőn; a receptjei még nincsenek leírva.

**Gyűjtés:** a leírás szerint egyes helyszínképekhez „termő rács” (A–E × 4)
tartozik, az összetevő a rácsmező közepén jelenik meg, kb. 5 perc alatt terem
újra. Külön feladat, a helyszínképekkel együtt.

## 4b. Inventory – véges hely

Javaslat (egyeztetendő a számok):

| Tároló | Hely | Megjegyzés |
|---|---|---|
| Hátizsák | 24 slot, közös | fegyver, páncél, fogyó, egyéb |
| Küldetéstárgyak | külön, nincs korlát | nem dobhatók el |
| Összetevő tarisznya | 24 slot | összetevőnként begyűjthető mennyiség (fül 10, gomba 20) |
| Kész komponensek | típusonként számláló, felső korláttal | pl. 50 / 30 / 10 |
| Műhely tároló | nagyobb, helyhez kötött | |

A könyv jobb szélén a könyvjelzők itt kategóriák (Mind, Fegyver, Páncél, Fogyó,
Küldetés, Tarisznya). A „Küldetés” könyvjelző a küldetéstárgyaké; a tesztelő
szerint összekeveredik a küldetésekkel, tisztázandó, mire gondolt (maradhat,
vagy „Kulcstárgy” / „Küldetéstárgy”). A hátizsák-kategória **szűrő**: a tárgyak a helyükön
maradnak, a nem egyezők elhalványulnak (döntés). Súlyhatár nincs. A fejlécben foglaltság (17 / 24).
Tele zsáknál a felvétel elutasítva, naplóüzenettel.

## 4c. Tooltip – két szint

- **Rövid:** a tárgy mellett lebeg, név és 1–2 fő adat; 300 ms rámutatás.
- **Részletes lap** (pergamen 420×640): kattintás / hosszabb rámutatás /
  érintésen hosszú nyomás. Nagy kép, név, ritkaság, adatok a kézben lévővel
  összevetve, leírás, gombok.
- A részletes lap a játéktér forráshoz közelebbi szélén, rögzített helyen
  nyílik; rögzíthető, két lap összevethető. Esc, támadás vagy sérülés zárja.
- Közös komponens tárgyra, varázslatra, összetevőre.
- Összetevő szövegei: rövid: „Begyűjtve 6/20”; részletes: Begyűjtve, Max.,
  Egység (pl. „3 db = 1”). A „verem” szó kikerül, a „begyűjtve” egyelőre
  munkaszó (lehet „összegyűjtve” / „összeszedve”), mert az összetevőt ágakról,
  bokrokról, ellenségektől gyűjtjük.

## 4d. Műhely (mozsár) – a mechanika pontosan

A mockup (`concept/ui-review/mockup/mockup.js`, „workshop mechanics” blokk) a
referencia: a játékba átültetve ugyanezt a viselkedést kell adnia. A számok
próbaértékek, de a szabályok véglegesek, amíg a tesztelők mást nem mondanak.

**Adatmodell** (a mockup nevei a zárójelben)
- Összetevő-katalógus (`INGREDIENTS`): `[ikon, név, begyűjtve, ritkaság 1–3,
  darab/egység (per), max begyűjthető]`. Egység = `floor(darab / per)`.
- Tarisznya (`pouch`): 24 slot, mindegyik `null` vagy egy összetevő-példány
  (név, darabszám). A sorrend a játékosé; a darabszám felső korlátja a `max`.
- Kész komponensek (`COMPONENTS[1..3]`): típusonként egy számláló.
- Mozsár-tartalom (`LOADS`): `[név, darab]` párok listája. A kulcs az A
  változatban a mozsár típusa (1–3), a B változatban 0 (egyetlen mozsár).
  Slotszám: A 4 / mozsár, B 6.
- Költségek (`NEED`): közönséges 3, nem gyakori 5, ritka 10 egység.
- Arany (`state.gold`, induló 120), ár (`PRICE`) 5 arany / db vételkor és
  eladáskor is (átmeneti; később összetevőnként).
- Mozsárszint (`state.mortar`): 0 = alkimistánál (minden mozsár + bolt), 1–3 =
  bronz / ezüst / arany a nálunk lévő mozsár.

**Szabályok**
1. *Kijelölés.* Tarisznya-slotra kattintás kijelöli a tételt (arany keret);
   újra kattintva törlődik. Kijelölt tétel + másik slot (üres vagy foglalt) =
   áthelyezés / csere. A bolt kínálatából is választható egy tétel.
2. *Rendez.* Egy gomb, a tarisznyát a kezdetre tömöríti; minden kattintás a
   következő sorrendre vált: ritkaság → név (magyar ABC) → darabszám
   (csökkenő). A naplóba kerül, melyik sorrend lett.
3. *Mozsárba.* A kijelölt tételből egy egységnyi darab (`per`) megy a mozsárba;
   a *Mindent* az egész tarisznyát átteszi (amit a szabályok engednek).
   - A változat: a tétel a saját ritkaságú mozsárba kerül. Ha nincs ilyen
     mozsarunk (típus > szint): naplóüzenet („ehhez nincs mozsarad”), nem megy.
   - B változat: minden a közös mozsárba kerül, a sáv a teljes egységet mutatja.
   - Azonos nevű tétel egy slotban halmozódik; új név új slotot kér. Ha nincs
     szabad slot: „Tele a mozsár.”
4. *Kivétel.* A mozsár slotjára kattintva a teljes halom visszamegy a
   tarisznyába (a `max` korlát itt nem vág). Tele tarisznya: „Tele a tarisznya.”
5. *Készít.* Csak akkor aktív, ha a mozsárban (A: a saját típusúban, B: a
   közösben) legalább `NEED[típus]` egység van és a mozsár szintje elég.
   Levonja pontosan `NEED` egységet (darabban `egység × per`), a maradék
   töredék a mozsárban marad, az üres slotok megszűnnek, a komponensszámláló
   nő, naplóüzenet: „Elkészült: 1 közönséges komponens (3 egység).”
6. *Elad* (csak az alkimistánál, kijelölt tarisznya-tételre): 1 db = +5 arany;
   0 darabnál a slot kiürül.
7. *Vesz* (csak az alkimistánál, kijelölt tarisznya-tétel vagy kínálati tétel):
   1 db = −5 arany. Elutasítva és naplóval, ha kevés az arany („Nincs elég
   aranyad.”) vagy nem fér a tarisznyába (a `max` elérve vagy nincs szabad
   slot). Úton nincs bolt: az Elad / Vesz gombok nem jelennek meg.
8. A komponensszámláló a varázskönyv oldalaljában és a varázslatok
   felugróiban ugyanaz a szám – egyetlen forrásból olvassák.
9. Műhelydíj (alkimistánál, pl. 10 arany) egyelőre nincs beépítve; ha lesz, a
   *Készít* vonja le. A mozsárból kivett tétel nem vész el.

**Képernyő**
- A bal oszlop (400×855): felül a három kész komponens + Készít, alatta A
  változatban három mozsár saját slotokkal és „N / NEED egység” felirattal,
  B változatban egy sor slot és egy egységsáv I. / II. / III. jelzéssel;
  alul a tarisznya (6×4), a gombsor (*Mozsárba · Mindent · Rendez*), az
  alkimistánál még *Elad +5 · Vesz −5* és a kínálat (6 tétel).
- Fejléc: „Tarisznya N / 24 · X arany”. A könyvjelzők: Bolt / I / II / III.
- Visszajelzés: minden művelet egy naplósort ír (a játék naplója).
- Egyedi komponens itt nem készül. Főzet / tekercs: a leírás nem tartalmaz
  készítést; ha lesz, új lapként.

**Nyitott:** honnan szerezhető a bronz / ezüst / arany mozsár; mennyi hely
van egy mozsárban (a mockupban 4 / 6 slot, korlátlan halom); mi történik a
mozsárban hagyott összetevővel, ha a játékos elhagyja a műhelyt (a mockupban
marad). A kínálat és az ár összetevőnként még nincs kitalálva.

## 4d-2. Tárgykeretek – típus egy kerettel

Tesztelői észrevétel: a keretben keret (négyzetben kör) kicsinyít, ezért
**egyetlen keret** kell, a típust a keret színe és / vagy sarokdísze jelzi.
A mockupban a *Keret* választó (`?frame=off|colour|corner|mixed`) mutatja a
változatokat; a hátizsák tárgyain jól összevethetők.

| Típus | Szín | Sarokdísz |
|---|---|---|
| Fegyver (kategória 1) | sötétvörös | karom |
| Páncél, pajzs (2) | ezüst | befelé hegyes csúcs |
| Fogyó (3) | méregzöld | virág |
| Küldetéstárgy (4) | arany | golyó |
| Összetevő (tarisznya) | lila | levél |

- *Színek:* csak a keret tónusa. *Sarokdíszek:* aranyszínű dísz a négy
  sarokban. *Vegyes:* a kettő együtt (a díszek a típus színében). A hátizsákban
  a vegyes olvasható a legjobban, ezt javasoljuk alapnak; a döntés a
  tesztelőké.
- Megvalósítás a mockupban: a keret a meglévő 9-slice kép (`s1-02`), a szín
  egy `filter`-es rávetítés (`.slot::after`), a díszek négy SVG sarokdarab
  (`.slot::before`, `FRAMES` tábla `mockup.js`-ben). Az osztály a tárgy
  kategóriájából jön (`fk-1`…`fk-5`), üres slotnak nincs.
- A ritkaság jelzése (1–3 átlós csík) marad, külön a kerettől.
- A színek mellett a sarokdísz az akadálymentesség miatt kell: ne csak a szín
  hordozza a típust.
- Nyitott: a végleges keretgrafika (arany / ezüst / vörös / zöld kézzel rajzolt
  keret) a grafikus dolga; a CSS-tónus csak próba.

## 4f. Csapat: sorrend, felvétel, kirúgás

- **Hely**: 4 hely (2×2). Felső sor = első sor (0, 1), alsó = hátsó sor (2, 3). Induláskor 3 tag (Balzaali, Bolondos, Simon), a negyedik hely üres.
- **Rendezés**: a csapattag portréját megfogva (8 px elmozdulás után indul a húzás) másik helyre húzni. Üres helyre: odaáll. Másik tagra: helyet cserélnek. Működik a nyitott kártyákon és a csukott panel kis portréin is.
- **Ogre**: közelharci támadása csak az első sort éri. Ha az első sor elesett, a hátsó is célpont. Területi támadása (földbe csap, ~25%) mindenkit egyszerre ér.
- **Felvesz** gomb (a régi Átkutat helyén): a sor elején álló jelöltet felveszi az alapfelszerelésével az első szabad helyre. Induláskor Ilona vár. Ha nincs hely vagy jelölt, naplóüzenet. A tárgyfelvétel gombja ezért **Összeszed** lett.
- **Kirúgás**: a karakterlap alján, kétlépéses ("Kirúgás" → "Biztosan?"). Az utolsó tag nem küldhető el. A felszerelése a hátizsákba kerül (ha nincs hely, a földre), a tag a jelöltek sorának végére áll, és újra felvehető (új alapfelszereléssel).
- **Műhely húzás**: tarisznya → tarisznya (áthelyez, cserél, azonos összetevőt összevon), tarisznya → mozsár (a teljes köteg; A változatban csak a saját ritkaságú mozsárba, különben üzenet), mozsár → tarisznya. A gombok és a kattintás megmaradnak (érintőképernyőre).
- **Környezeti gombok**: egyformán barna alapúak, csak az egér fölött lesz sárga a háttér és fekete a szöveg.

## 4g. Könyvek és hátizsák

- **Napló**: fűzött könyv: a lapok bal oldalon 5 helyen madzaggal vannak a borítóhoz kötve, az alja egyenes lapszél (nincs alsó kötés vagy díszítés). A borító a régi, visszahajtott.
- **Varázskönyv**: sötét grimoár (fekete kötés, sötét lapok, halvány lila pentagramma vízjel), világos írással. Ugyanaz a fűzés.
- **Hátizsák**: nem könyv, hanem a műhelyhez hasonló panel (a térkép marad felette). Felirat nélkül, csak a mennyiség ("16 / 24"), alul Rendez gomb (típus, majd név szerint). A panel később nagyobb lehet.
- Kép: `concept/book-art/` (Codex), kulcsolt WebP a `assets/book-*.webp`.

## 4e. Iránygombok nélkül

Az iránygombok opcionálisak, a designer szerint lehet, hogy elmaradnak.
Nélkülük a **log a jobb alsó sarokba** kerül (600×380, kb. 10 sor), a játéktér
**teljes magasságú** (920×1080), a Use/Open gomb csak lehetőség esetén jelenik
meg a játéktér alján. Érintőn ekkor a mozgás gesztussal vagy a lebegő
irányítóval megy, ezért a gombok beállításként megmaradnak.

Drótvázak: `layout-v4-main.png`, `layout-v4-inventory.png`,
`layout-v4-workshop.png`, `layout-v4-no-arrows.png`
(`scripts/draw-ui-wireframes.py` rajzolja).

## 5. Töltőképernyő

A `first_forest.webp` mintájára teljes képernyős: két réteg.
1. Pergamen háttér (`empty-paper.webp`): szélesebb képernyőn a sarkok és
   szélek aránytartók maradnak, csak a közép nyúlik (9-slice).
2. Középre illesztett festmény átlátszóba olvadó széllel, torzítás nélkül,
   magasságra méretezve. A képek később készülnek.

Alul betöltésjelző és opcionális tipp-szöveg.

## 6. Settings menü (egyelőre csak terv)

A játékot nagyrészt takaró pergamen ablak, nyitva szünetel a világ, Esc zárja.

| Fül | Tartalom |
|---|---|
| Játék | folytatás, mentés, betöltés, kilépés a főmenübe |
| Grafika | minőség preset, felbontás, fények, tükröződés, FOV |
| Hang | fő, zene, effekt hangerő |
| Felület | iránygombok ki/be, nyelv (HU/EN), UI méret |
| Stáblista | görgethető lista |
| Debug (rejtett) | a mai teljes `DebugPanel`; verziószámra 5 kattintás |

## 7. Mobil

A **keretes elrendezés az alap mobilon is**, vékonyabb panelszegélyekkel és
kevesebb díszítéssel („kompakt keret”), 48 CSS px minimum gombokkal. A lebegő
mód választható. A kártyák mindenhol 2×2-ben maradnak. Álló nézet: „fordítsd el”.

## 8. Technika

- `src/components/fantasy/`: `FantasyLayout`, `CrewCard`, `Book`, `Workshop`,
  `ParchmentMap`, `ActionButtons`, `FloatingLayout`, `LoadingScreen`, `SettingsMenu`; az `App.tsx`-ben
  egy elágazás. Tiszta logika (méretek, crafting) külön modulban, teszttel.
- **Átültetés a mockupból** (az ügynök számára): a `mockup.js` render-függvényei
  és a 4d fejezet szabályai a referencia. Javasolt bontás:
  - `src/game/workshop.ts`: tiszta, állapotmentes függvények a 4d szabályokhoz
    (`toMortar`, `fromMortar`, `craft`, `sellOne`, `buyOne`, `sortPouch`,
    `swapSlots`, `unitsOf`, `totalUnits`) és a típusok (`Ingredient`, `Pouch`,
    `Loads`). Minden függvény új állapotot ad vissza + egy naplóüzenetet; a
    mockup `workshopAct` / `craft` / `pickSlot` ennek a mintája.
  - `src/game/workshop.test.ts`: egy teszt szabályonként (készítés levonása és
    töredék, zárolt mozsár, tele mozsár, kevés arany, tele tarisznya, rendezés
    három módja, csere).
  - `src/components/fantasy/Workshop.tsx`: csak megjelenítés + események; az
    A / B változat egy beállítás (`workshopVariant`), mindkettő ugyanazt a
    modellt használja.
  - A kész komponensek számlálója legyen a játékállapot (`Meta`) része, és a
    varázskönyv, a felugrók és a műhely ugyanazt olvassa.
  - A tarisznya és a komponensek mentése a meglévő mentésbe (verziózva), a
    régi mentés betöltése ne törjön.
  - Tárgykeret: egy `ItemFrame` komponens vagy CSS-osztály a típus alapján
    (4d-2); a slotok mind ezt használják, ne legyen keret a keretben.
- **Elfogadási lista** átültetés után: (1) az A és B változat ugyanazt a
  komponensszámot adja ugyanabból az alapanyagból; (2) alkimistánál vétel és
  eladás +/−5 arannyal, úton a gombok nincsenek; (3) a zárolt mozsárba nem
  megy összetevő; (4) a rendezés mindhárom módja stabil; (5) a komponens
  száma a könyv alján és a felugróban frissül; (6) minden művelet naplót ír;
  (7) a mobil elrendezésben is elférnek a gombok (48 px).
- A slot, cooldown, drag&drop és log logika a mai komponensekből.
- Grafika: lásd [fantasy-ui-prompts.md](fantasy-ui-prompts.md).

## 9. Sorrend

1. Váz és skálázás ideiglenes keretekkel; Settings menü, benne a Debug.
2. Karakterkártyák.
3. Log, gombok, iránygombok; reszponzív méretezés.
4. Automap pergamenen, töltőképernyő.
5. Könyv: hátizsák, majd varázslat-felület.
6. Végleges grafika és díszek.
7. Kompakt keret kis kijelzőn, majd lebegő mód.
8. Mechanika: mana és komponensek, műhely, első/hátsó sor, öv, gyűjtés.

## 10. Döntések

- Hátsó sor: közelharc csak akkor, ha az előtte álló eszméletlen.
- A könyv Balzaalié, a nekromanta főszereplőé. A minták nevei és részletei
  helykitöltők, nem pixelpontosak.
- Legfeljebb 6 varázslatszint.
- Az iránygombok alapból látszanak, beállításban elrejthetők.

## 11. HTML látványterv

`concept/ui-review/mockup/index.html` (a képeket `cut-assets.py` vágja a
`generated/` lapokból). Dev szerveren:
`http://localhost:3000/voidcrew/concept/ui-review/mockup/index.html`.

Döntések a drótvázak után (a fenti pontokkal szemben ez érvényes):
- A sárkányok nem a log mellé, hanem a képernyő alsó sarkaiba kerülnek, csak
  ha sok a fölös szélesség.
- A varázslat leírása nincs a könyvben, csak lebegő tooltipben / adatlapon.
- Iránygombok nélkül a log jobbra lent, a régi helyén kontextusgombok.
- Állapothatások a portrékon.

Második kör (a mockupban elkészült):
- Az alsó 4 gomb: varázskönyv, napló, hátizsák, műhely. A settings kisebb gomb
  bal fent.
- Nagy térkép teljes képernyőn, nagy üzenetnapló középen a 3D nézet fölött.
- Karakterlap: portrén hover = rövid adatlap, kattintás = a jobb panel helyén
  egy karakter teljes lapja (kezek, quickslot, felszerelés, HP/MP, statok,
  leírás, hatások).
- Varázslatok az I–IV. lapon, az V–VI. üres. Komponenst vagy tárgyat igénylő
  varázslat badge-et kap az ikon alján.
- Napló kategóriák: Tudás, Küldetés, Lények, Helyek.
- Settings: Grafika, Audio, Játékmenet. Képarány, iránygombok, panelek, sáv
  elrejtése, teljes képernyő és Mobil GUI működik, a többi dummy.
- Mobil GUI: nagyobb feliratok és könyvjelzők. A játéktér kicsinyítése nincs
  megcsinálva.
- Becsukható panelek (mobil), „Panelváltás” gomb nélkül:
  - A 3D nézet mérete sosem változik, a panelek rácsúsznak; csak a kép tolódik
    a szabad terület felé (a játékban kamera-eltolás). A log a szabad helyre
    igazodik.
  - Csukott bal oldal: kis térkép, settings, a 4 menügomb egymás alatt. A gomb
    nyitja a menüt, ugyanaz újra bezárja. Lebegő varázslatok nincsenek.
  - Csukott jobb oldal: kis portrék HP/MP csíkkal és hatásikonokkal, teljes
    méretű nyilak jobb lent. Portréra kattintva nyílik a panel.
  - Egyszerre egy oldal van nyitva. Kivétel: hátizsák + karakterek/karakterlap,
    és a célpontot kérő varázslat (Gyógyítás, Pajzs): „Válassz célpontot” sáv,
    portréra kattintás.
  - A 3D nézetre kattintás (vagy Esc) mindent becsuk.

Harmadik kör (`play.js`, csak látvány és próba):
- „Egy panel mindig” mobil nézet (`?layout=dock`): alapból a jobb panel van
  nyitva, a játéktér a nagyobb panel szélességével keskenyebb, és oldalt vált.
  Bal oldal nyitva: a kis portrék a jobb szélső sávban.
- Tárgy felvétele a szobából: húzás közben mindkét panel nyitva, a játéktér nem
  mozdul. Drag and drop: hátizsák, kezek, quickslot, testfelszerelés, padló.
- Karakterlapról „Hátizsák” gomb nyitja mellé az inventoryt.
- Támadás kézslotra kattintva, varázslás a varázslatra kattintva (adatlap: jobb
  klikk / hosszú nyomás). Az ogrére kattintva ő támad. Elesett társ: Holtak
  támasztása. „Újrakezdés” a vezérlősávban. A számok nem játékszabályok.

Negyedik kör (a mockupban elkészült, `mockup.js` + `play.js`):
- Műhely: élő arany, vétel / eladás (±5), tarisznya-rendezés és -csere,
  mozsárba tevés és kivétel, komponenskészítés, naplósorok; a szabályok a 4d
  fejezetben. Kipróbálni: `?mode=workshop`, `&variant=b`, `&mortar=0..3`.
- Tárgykeretek: *Keret* választó (`?frame=colour|corner|mixed`), lásd 4d-2.
- A mockup állapota a lap újratöltéséig él, nincs mentés.

Környezeti műveletek (iránygombok nélkül; ez az alap): Kinyit (elsötétedés,
töltőképernyő, kattintásra Erdő – északi rész, újra vissza), Átkutat, Felvesz
(a tárgyak berepülnek a hátizsákba), Pihenés (HP/mana max), Leugrik
(elszürkülés, „MEGHALTÁL”, kattintásra újrakezdés). Erdei 3D nézet nincs.

Tooltip-értékek: a Drive „Táblázatok.xlsx” (Fegyverek, Varázslatok lapok).
A mockupban: Rövidkard, Rövid íj, Tőr, Alabárd, Mágikus lövedék, Páncélvarázs,
Tüzes érintés, Félelem varázs; a többi helykitöltő. A mana ára nincs a
táblázatban, az kitalált.

Hiányzó grafika: fegyver- és páncélképek (a mintában osztályikonok), negyedik
portré, küldetéstárgyak, állapothatás-ikonok, valódi játéktérkép.

## 12. Nyitott

1. Összetevő ritkaság: a ritka komponenshez ritka összetevő kell, vagy bármely
   összetevő egysége számít? (A példa bármelyiket keveri, a csíkozás és a
   „saját típusuk szerinti hely” ritkaságot sejtet.)
2. Iránygombok: végleg elmaradnak vagy beállítás?
