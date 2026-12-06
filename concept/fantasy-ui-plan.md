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

## 4d. Műhely (mozsár)

- Három komponens (közönséges / nem gyakori / ritka), 3 / 5 / 10 egység.
- Az összetevőnként megadott egységérték dönt (3 mocsárszirom, 2 ark gyümölcs,
  1 goblinfül = 1 egység).
- Két változat a látványterven (A: három mozsár saját slotokkal, B: egy mozsár
  egységsávval); a döntés nyitott, lásd a 4. fejezet műhely nézetét.
- Alkimistánál arany mozsár / minden mozsár van, bolt, kínálat (6–8 szabad
  hely a látványterven 6) és műhelyhasználati díj (pl. 10 arany). Úton csak a
  nálunk lévő mozsár működik, bolt nélkül.
- Egyedi komponens: nem itt készül (nincs leírva).
- Elfér a bal oszlopban; nagy készítő lap nem kell.
- Főzet / tekercs: a leírás nem tartalmaz készítést; ha lesz, ismert
  receptekkel, a műhely új lapjaként.
- Nyitott: a három mozsár szintje (bronz / ezüst / arany) honnan szerezhető;
  mennyi hely van egy mozsárban; mi történik a mozsárban lévő összetevővel, ha
  a játékos elhagyja.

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
