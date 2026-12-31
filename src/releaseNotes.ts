// Release notes (Hungarian only). Newest entry first. Adding an entry IS the version bump: the app's version is the
// highest `version` here, and a user who last saw a lower one gets the newer entries once (see components/ReleaseNotes).
// To release: add a new object on top with `version` = previous + 1, one line title and one sentence per item.

export interface ReleaseItem {
  title: string;
  text: string;
}

export interface Release {
  version: number;
  date: string;
  items: ReleaseItem[];
}

export const RELEASES: Release[] = [
  {
    version: 58,
    date: "2026-12-31",
    items: [
      { title: "Gyorsabb indulás", text: "Az új játék szinte azonnal indul, mert a pálya már a főmenü alatt betöltődik, és a már bejárt pályákra is gyorsabban térsz vissza." },
    ],
  },
  {
    version: 57,
    date: "2026-12-28",
    items: [
      { title: "Mozgás-segéd az első lépéshez", text: "A nyitójelenet után a játék megmutatja, hogyan indulj el: telefonon az ujjad mozdulatát, gépen a gombokat." },
    ],
  },
  {
    version: 56,
    date: "2026-12-28",
    items: [
      { title: "Új párbeszédek a nyitójelenetben", text: "Simon és Hugo másképp felel a nevére, és a temetőben sírföldet is gyűjthetsz a varázslatokhoz." },
    ],
  },
  {
    version: 55,
    date: "2026-12-28",
    items: [
      { title: "Komponensek", text: "Műhely nélkül egyetlen olvasható sor mondja meg, hol találsz mozsarat, nem három egymásra csúszó felirat." },
    ],
  },
  {
    version: 54,
    date: "2026-12-28",
    items: [
      { title: "Oldalazás érintéssel", text: "A kép bal felén oldalra húzva oldalra lépsz, a jobb felén húzva továbbra is fordulsz." },
    ],
  },
  {
    version: 53,
    date: "2026-12-24",
    items: [
      { title: "Közelharc", text: "A pókok és útonállók csak az elöl állókat érik el, amíg van valaki elöl." },
      { title: "Halvány kék derengés", text: "Fényforrás nélkül már csak a közvetlen környezet dereng; a kézben lévő fáklya vagy lámpás ezt felváltja." },
      { title: "Sírásó", text: "A sírásóval beszélgetni is lehet." },
      { title: "Kripta", text: "A koponyás ajtót csak a nyomólap nyitja, és a lap újra kerek." },
      { title: "Telefon", text: "Fekvő telefonon kisebbek a párbeszédablakok." },
    ],
  },
  {
    version: 52,
    date: "2026-12-24",
    items: [
      { title: "A sírásó elmegy", text: "A beszélgetés végén a sírásó elsétál, nem áll tovább az utadban." },
      { title: "Kripta tárgyai", text: "A régi próbasztori tárgyai helyén rendes tárgyak vannak: aranyérmék és zöld drágakő." },
      { title: "Nyitójelenet", text: "A sírnál álló alak már nem lóg bele a lámpásba." },
    ],
  },
  {
    version: 51,
    date: "2026-12-23",
    items: [
      { title: "Új zenék", text: "Új zene szól a címképernyőn és a temetőben, a kripta első szintjén pedig sötét hangulatzene." },
      { title: "A sírásó odajön", text: "A temetőben a sírásó besétál eléd, amikor beszélni kezd veled." },
    ],
  },
  {
    version: 50,
    date: "2026-12-23",
    items: [
      { title: "Hiányzó felületek az űrhajón", text: "Egyes sci-fi pályákon a domborított, világító falfelületek nem jelentek meg; most kirajzolódnak." },
    ],
  },
  {
    version: 49,
    date: "2026-12-22",
    items: [
      { title: "Címképernyő", text: "A fantasy világ festett címképernyővel nyit, a főmenü érintésre vagy kattintásra jelenik meg fölötte." },
      { title: "Beállítások a főmenüben", text: "A grafika, a hang és a játékmenet beállításai a főmenüből is elérhetők, már a játék indítása előtt." },
    ],
  },
  {
    version: 48,
    date: "2026-12-22",
    items: [
      { title: "Főmenü", text: "A játék főmenüvel indul: folytatás, új játék, mentés, betöltés és stáblista. Játék közben az Esc vagy a Beállítások Főmenü gombja nyitja meg." },
      { title: "Panorámaég illesztése", text: "Eltűnt a vékony függőleges vonal, amely a panorámaég két szélének találkozásánál látszott." },
      { title: "Mentések átszerkesztett pályán", text: "Az NPC-k, tárgyak és berendezések állandó azonosítót kaptak, így egy régi mentés akkor is a megfelelő ellenfelet és ládát ismeri fel, ha a pályát azóta átszerkesztették." },
    ],
  },
  {
    version: 47,
    date: "2026-12-22",
    items: [
      { title: "Mentés és betöltés", text: "A Beállítások új Mentések fülén elmentheted, betöltheted, felülírhatod és törölheted a játékállásokat; játék közben a játék magától is ment, és induláskor vagy a csapat eleste után felajánlja a folytatást." },
    ],
  },
  {
    version: 46,
    date: "2026-12-22",
    items: [
      { title: "Ajtók módosítása a pályán", text: "Egy már közzétett ajtótípus piszkozata közzététel előtt is látszik a pályán ezen az eszközön. A típus, illetve egy lerakott ajtó típusának, képeinek, feliratának és helyének módosítása csak az érintett ajtót cseréli, a jelenet nem épül újra." },
      { title: "NPC-viselkedés és harci értékek", text: "Az Eszközkezelőben az NPC-knek viselkedés-sablon, életerő, sebzés, hatótáv és egyéb harci értékek, frakció, „mindent megtámad” kapcsoló és zsákmány állítható be." },
    ],
  },
  {
    version: 45,
    date: "2026-12-22",
    items: [
      { title: "Kevesebb újraépülés", text: "A pálya megvárja a megosztott textúrák automatikus térképeit és a helyi piszkozatokat, így betöltéskor nem épül fel többször; későbbi változáskor csak a módosult textúra töltődik újra." },
      { title: "Egységesebb térképkezelés", text: "Az Eszközkezelőben a matricák, tárgyak és propok térképei is elrejthetők az előnézetben, a propoknak fényesség- és fémességtérkép adható, a matrica és a tárgy új alapszínnél megtartja a térképeit, az NPC új normáltérképe pedig közzététel előtt is látszik." },
      { title: "Piszkozatok a pályán", text: "A matricák, tárgyképek, égboltok és a már közzétett NPC-k módosításai közzététel előtt is látszanak a pályán ezen az eszközön; a több képből álló beépített propok (ágy, konyha, polc, asztal, zuhany) minden oldala külön szerkeszthető." },
      { title: "Módosítás újraépülés nélkül", text: "Egy prop, NPC, tárgykép vagy proptextúra módosítása helyben jelenik meg a pályán, a jelenet nem épül újra; falnál, padlónál és mennyezetnél az alapszín és a normáltérkép cseréje is ilyen, a mélység változása továbbra is újraépít." },
      { title: "Érthetőbb ajtókészítés", text: "Az ajtótípus szerkesztője öt lépésben vezet végig a néven, a kereten, az ajtólapon, a nyitáson és a lerakáson. A 3D keret nyílását és irányát a program megméri, és szól, ha a modellben nincs átjáró; 3D tárgyból egy gombbal készül ajtókeret." },
      { title: "Ajtó kijelölése", text: "A meglévő ajtók a Kijelölés eszközzel is kijelölhetők, mozgathatók és törölhetők; nem kell előtte ajtót választani az assetfában. Shift+kattintással a takarásban lévő elem jelölhető ki, újabb kattintással az eggyel hátrébb lévő; a tulajdonságpanel kiírja, hány elem van még azon a ponton, és a tárgyak, matricák azonosítója helyett a nevüket mutatja. Egy alig látható pókháló már nem fogja el a mögötte lévő elemre szánt kattintást." },
      { title: "Frissülések mutatása", text: "A Debug panelen bekapcsolható, hogy a pályán zölden felvillanjon, ami helyben frissült, és látszódjon, mi okozott teljes újraépítést. Változatlan mélységtérképnél a faltextúra első szerkesztése sem épít újra." },
    ],
  },
  {
    version: 44,
    date: "2026-12-19",
    items: [
      { title: "3D ajtókeret", text: "Az ajtótípushoz saját GLB keretmodell tölthető fel az Eszközkezelőben, a nyílás méretét két mezőben lehet megadni; az ajtó előnézete újra látszik." },
    ],
  },
  {
    version: 43,
    date: "2026-12-19",
    items: [
      { title: "Beépített tartalom", text: "Az assetek és az Ingame, sci-fi és point and click pályák a játékkal együtt töltődnek; a fantasy játék az Ingame Temetőben indul, a Megosztott hely neve Felszín lett." },
    ],
  },
  {
    version: 42,
    date: "2026-12-19",
    items: [
      { title: "Karbantartás mód", text: "Karbantartás idején a szerkesztő sárga sávban jelzi, hogy a közzététel le van tiltva; a módosítások a böngészőben megmaradnak." },
      { title: "Csendes szerkesztő", text: "A pálya zenéje szerkesztés közben nem szól, a játékba visszalépve indul újra." },
      { title: "Gyorsabb Eszközkezelő", text: "Amíg az Eszközkezelő nyitva van, a mögötte lévő játék nem rajzolódik, így nem akadoztatja." },
    ],
  },
  {
    version: 41,
    date: "2026-12-19",
    items: [
      { title: "3D modell mint prop", text: "Az Eszközkezelőben a prop formájának 3D modell is választható: textúrázott GLB fájl tölthető fel (legfeljebb 2 MB, 10 000 háromszög), mérethez igazítva és elforgatva." },
      { title: "Tulajdonságok a karakterlapon", text: "A fantasy karakterek lapján látszik a hat tulajdonság (Erő, Ügyesség, Intelligencia, Bölcsesség, Egészség, Karizma); az értékre mutatva a tervtáblázat bónuszai is." },
      { title: "Három új varázslat", text: "A varázskönyvben ott a Páncélvarázs, a Tüzes érintés és a Félelem varázs." },
      { title: "Kezdőfelszerelés", text: "A fantasy futam a történet szerinti holmival indul: egy gyógyital, két mana ital, 13 arany, pergamen, ásó és grimoár, Balzaalin pedig homlokpánt és védőgyűrű van." },
      { title: "Külön hátizsák-kép", text: "Az Eszközkezelőben a felvehető tárgynak a 3D-s képétől eltérő hátizsák-kép adható." },
      { title: "Új hozzávalók", text: "A tervtáblázat 24 új növénye, gombája, ásványa és állati része lerakható a pályákra; a növényeknek a pályán más a képük, mint a hátizsákban." },
      { title: "Nap a falon át", text: "A napkorong és a holdkorong már nem üt át a ködös falakon." },
      { title: "Páncélok és pajzsok", text: "A tervtáblázat 51 páncélja, sisakja, kesztyűje, csizmája és pajzsa elhelyezhető és viselhető, saját képpel; a fáklya, lámpás, gyertya, az üvegek, az oxigénpalack és a lidércfény is új, rajzolt képet kapott." },
      { title: "Térképváltás a történetből", text: "A Twine @map pálya-azonosító parancsa a párbeszéd vagy jelenet végén átviszi a csapatot a megadott pálya kezdőpontjára." },
      { title: "Pályaújraindítás a szerkesztőben", text: "A jobb felső lebegő gombok közül a visszaforduló nyíl újraindítja a pályát, a harc bekapcsolója pedig kardos ikont kapott." },
      { title: "Eldobás egyesével", text: "Halomból egyszerre egy darab kerül a földre (Shifttel választható a mennyiség), és a saját kép nélküli tárgyak is látszanak, ha eldobod őket." },
      { title: "NPC-útvonalpontok", text: "A kijelölt NPC útvonalpontjait kék, számozott jelölők mutatják a padlón, az adatlap pedig jelzi a hozzáadás és a törlés módját." },
      { title: "Hordozható fényforrások", text: "A hátizsák közös fény helyére fáklya vagy lámpás tehető: a fáklya öt percig, a lámpás gyertyával tíz percig világít, az utolsó ötödben gyengül és akadozik, az L kioltja, a pályabeállításokban pedig kapcsolható, hogy a fényhez fényforrás kelljen. Balzaali Varázsfény varázslata két percig fáklya és lámpás nélkül is világít, és közben egyikük sem ég. A lidércfény üres üvegbe fogható (a varázsló boltjában kapható üveg lesz belőle lidércfényes üveg, amely nyolc percig halványkék, alig lüktető, 20%-os fénnyel világít, utána üres üveg marad); üveg nélkül lidércszikra kerül a hozzávaló-zsákba." },
      { title: "Fényforrások beállítása", text: "Az Eszközkezelőben a fáklya, a lámpás, a varázsfény és a lidércfény fényereje, hatótávja, színe, égési ideje és pislákolása állítható, forrásonként visszaállítható az alapértékre, és közzétéve más játékosokhoz is eljut." },
      { title: "Albínó szalamandra", text: "A fantasy pályákon az NPC eszközzel lerakható albínó szalamandra rövid futásokkal és hosszú szünetekkel mászik a földön; kattintva vagy Használattal elkapható, ilyenkor leveti a farkát, amely értékes tárgyként a hátizsákba kerül és a varázsló boltjában eladható." },
      { title: "Ajtó kulcslistája", text: "Az ajtó „Kulcsként használt tárgy” listája csak a pályán kulcsnak jelölt tárgyakat kínálja fel." },
      { title: "Megosztott pályaelemek betöltése", text: "A pálya első felépítése rövid ideig megvárja a megosztott elemeket, így azok időben megérkezve már az első nézetben látszanak." },
      { title: "Közzétett ajtótípus szerkesztése", text: "Az Eszközkezelőből helyi piszkozat nyitható az ajtó nyitásmódjának, textúráinak és hangjainak módosításához." },
      { title: "Egysoros NPC-animációk", text: "Az NPC-szerkesztőben az elülső, oldalsó és hátsó nézet animációi külön képkockalistát kaphatnak." },
      { title: "Horizontsáv", text: "Az égbolt elé tájolható panoráma vagy ismétlődő kép tehető, állítható magassággal és átlátszó részletekkel." },
      { title: "Légnyomás és vákuum", text: "A vákuum megjelölhető a szerkesztőben, a betört ablak kiszellőzteti a helyiséget, a repedt üveg még megtartja a levegőt, a zárt ajtók megtartják a levegőt, a szkafanderek oxigénje pedig palackból tölthető." },
      { title: "Üvegezett nyílások", text: "Az égboltra nyíló textúrákhoz átlátszó, dróthálós, repedt vagy kitört üveg választható, a hajóablakok pedig padlócsapdával vagy Twine-paranccsal működtethetők, és a pályán beállítható, hogy lövéssel is betörhetők legyenek." },
      { title: "Tárgyak takarják a fénysugarakat", text: "A függöny kitakarja az ablakon bejutó fénynyaláb és a benne lebegő por takart részét, a távolabbi bútorok pedig lerövidítik a nyalábot." },
      { title: "Kulcsos ajtózár", text: "Az ajtóhoz kulcsként használható tárgy választható, és a zár feltörése is engedélyezhető." },
      { title: "Csak mechanizmussal nyitható ajtó", text: "A kézi nyitás letiltható, miközben a kapcsolók és a történet továbbra is nyithatják az ajtót." },
      { title: "Zár megkerülése", text: "A karok és nyomólapok az ajtó zárjának eltávolítása nélkül is nyithatják az ajtót." },
      { title: "Mozgó nyomólapok", text: "A kör vagy négyzet alakú, süllyesztett vagy kiemelt nyomólap lenyomásakor a kamera és a rajta lévő tárgyak a lappal együtt mozognak." },
      { title: "Tisztább keret a 3D nézet körül", text: "A fantasy felületen a nézet kerete nem takar le barna sávot a játéktérből, és nincs mellette átlátszó rés." },
      { title: "Pályánkénti játéknézet", text: "A pályabeállításokban mentett játéknézet megnyitáskor és kapun vagy lépcsőn érkezve is automatikusan érvényesül." },
      { title: "Takarásban is látszó kalandfigura", text: "A bokor, boltív vagy fal mögé került figura halvány sziluettként átsejlik, így játék közben nem lehet elveszíteni." },
      { title: "A kalandfigura áthelyezése", text: "A pályaszerkesztőben a figura egérrel arrébb húzható, a „Játék innen” gomb (Shift+Tab) pedig a kamera elé teszi, és onnan indítja a játékot." },
      { title: "Kattintásra cselekvés a kalandmódban", text: "A szereplő odasétál a kiválasztott NPC-hez, ajtóhoz, tárgyhoz vagy kapcsolóhoz, és ott beszélget, nyit, felvesz vagy használ; a Szóköz a keze ügyében lévő dologra hat." },
      { title: "Kalandmód batyu és beállítások", text: "A kalandmód sarkaiból megnyithatod a játék közben használható batyut és a kalandnézethez igazított beállításokat." },
      { title: "Rugalmasabb NPC-szerkesztő", text: "Az egyenetlen sheet sorai és oszlopai fogókkal igazíthatók, minden animáció a sorszámok listája (pl. járás: 2,1,3,1), a körbefordulás animálva látszik, a próbafülkében tárgyak próbálhatók a figurára festett takaró maszkkal, és a beépített NPC-knek is generálható AI-normáltérkép." },
      { title: "Kapu közzétett pályára", text: "A kapu és a lépcső célpályájának a még meg nem nyitott közzétett pályák is választhatók, és a játék is eljut oda." },
      { title: "Kalandmód helyben", text: "Tabbal újratöltés nélkül, azonnal válthatsz játék és szerkesztés között (a fantasy pályák sem építik újra a 3D nézetet), a mentetlen pályamódosítások pedig azonnal kipróbálhatók a kalandmódban." },
      { title: "Gyorsabb propok", text: "Az azonos, álló propokat a játék most egyszerre rajzolja ki, ezért a sűrű pályák gyorsabban futnak." },
      { title: "Égbolt a horizonton", text: "Nyitott ég alatt a távoli terep alapból az égboltba olvad, a pályaszerkesztőben pedig külön választható az égbolt vagy a ködszín." },
      { title: "Naplemente a történetből", text: "A Twine-történet az @sun paranccsal állíthatja a naplemente mértékét és az átmenet idejét a játékban és a kalandmódban." },
      { title: "Kameranézetek a kalandprototípusban", text: "A kastély két terme között átsétálva a kép kamerát vált, a termen belül pedig a kijelölt helyeken finoman átúszik a következő nézetbe. A szereplő lépései a talaj hangján szólnak, a kamera felől hallva: oldalról és a távolsággal halkulva." },
      { title: "Égbolt a ködben", text: "A köd már nem rajzol függőleges csíkokat az égbolt képéből a horizont alatt." },
    ],
  },
  {
    version: 40,
    date: "2026-12-10",
    items: [
      { title: "Áttekinthető közzé nem tett módosítások", text: "Az Eszközkezelő sárga sávjára kattintva listát látsz minden közzé nem tett módosításról (NPC-k, hangok és beépített elemek is), mindegyiknél Odaugrás, Közzététel és Elvetés gombbal, a „Közzététel mind” pedig mindet közzéteszi; a közzétett párbeszéd és bolt piszkozata eltűnik, a közzétettel egyező piszkozat pedig nem számít változásnak." },
      { title: "NPC közzététele az Eszközkezelőből", text: "A módosított feltöltött NPC a tulajdonságpanelről is közzétehető vagy elvethető, és a normál térképe ugyanott feltölthető vagy kikapcsolható, az NPC-szerkesztő megnyitása nélkül." },
      { title: "Decalok és tárgyképek normál- és mélységtérképe", text: "A textúrákhoz hasonlóan a decaloknál, tárgyaknál és képeknél is választható a Saját, Auto vagy Nincs (törlés, saját feltöltés, AI-mélység, normál a mélységből), a közzétett elemen közvetlenül is, és a választás a játékban is érvényes." },
    ],
  },
  {
    version: 39,
    date: "2026-12-09",
    items: [
      { title: "Beállítások a sci-fi világban", text: "A fogaskerékkel nyíló Beállítások ablakban megadhatod a grafika, a kamera, a mozgás és a hang (köztük a HRTF) játékosbeállításait, amelyeket a szerkesztő keresője is megtalál." },
      { title: "Cubemap felvételi magassága pályánként", text: "A Tükröződés beállításai között a szabad ég alatt vagy mindenhol a padlóhoz közelebb vihető a felvétel, így a tócsák a környezetet is tükrözhetik." },
      { title: "Pályánkénti effekt- és zenehangerő", text: "A pálya külön hangerőalapot ad az effekteknek és a zenének, amelyet a játékos 0 és 200% között szorozhat." },
      { title: "Halszem százalékban", text: "A játékos 0 és 100% között adhat torzítást a pálya halszeméhez, és a régi beállítása automatikusan átáll az új skálára." },
      { title: "Pályánkénti kamera, füst, tükröződés és hang a szerkesztőben", text: "A Pályabeállításokban állítható a fényprobe-csillogás, a látószög, a halszem, a szemmagasság, a kamera hátrahúzása, a füst, az izzás, a hátsó tompítás és a terem-visszhang; a játékos és a Grafika beállítás ezt csak szűkítheti vagy szorozhatja (új: izzás kapcsoló és erősség, fejbillegés-csúszka, 0–2 mp lépésidő)." },
      { title: "Rendezettebb pályabeállítások", text: "A Pályabeállítások témák szerint tagolódik (Megjelenés, Színvilág, Fények, Napszak és égbolt, Időjárás, Tükröződés, Kamera, Hang, Zene, Játék), a ritkábban használt értékek a Haladó részekbe kerültek, a fényvisszaverődés csúszka pedig a Hibakeresésből a Fények alá költözött." },
      { title: "Pályánkénti megjelenítés és hang", text: "A játék a pályafájlból is átveszi a fényprobe-csillogás, a kamera, a füst, az izzás, a hátsó tompítás és a teremvisszhang beállításait." },
      { title: "Pályák törlése és visszaállítása", text: "A Pályakezelőben bejelentkezve a megosztott és a beépített pályákat is törölheted és visszaállíthatod." },
      { title: "Pályafájlok eltávolítása jóváhagyással", text: "A pull:shared pályánként jóváhagyást kér a törölt pályák fájljainak eltávolítása előtt." },
      { title: "Átdolgozott kis térkép", text: "A szerkesztőben a kis térkép a csapat környékét mutatja gombok és feliratok nélkül (a nagyítás gombja a fejlécébe került), a nagy térkép egérgörgővel nagyítható, asset keresésekor a kis térkép összecsukódik, a beállítások pedig a Fájl menüből nyithatók; a fantasy játékfelületen a kis térkép kitölti a panelje szélességét." },
      { title: "Fájl menü és Pályakezelő", text: "A Fájl menüben menthetsz, a Ctrl+O-val nyíló Pályakezelőben pedig hely szerint böngészheted, szűrheted és átnevezheted a pályákat, és láthatod, ha újabb megosztott verzió érhető el." },
      { title: "Egyszerűbb mentés a pályabeállításokban", text: "A Pályabeállítások megjelenítési csúszkái közvetlenül a pályát módosítják: visszavonhatók, mentetlen változásként jelennek meg, és a Ctrl+S menti őket (a fejlámpa erőssége is), ezért a „Mentés a pályába” gomb megszűnt." },
      { title: "HRTF a játék beállításaiban", text: "A fantasy Beállítások Hang fül Haladó részében is bekapcsolható a HRTF (3D hang fejhallgatóhoz), ugyanaz a kapcsoló, mint a Hibakeresés Hang részében; a választás újratöltés után is megmarad." },
      { title: "Átláthatóbb szerkesztő panelek", text: "A kiemelő faltextúra és aránya a Pályabeállítások Megjelenés részébe került, a hibakereső panelből eltűntek a máshol is elérhető beállítások, az assetfa csoportnevei rövidebbek lettek. Kikerült a hangpróba és a kísérleti kapcsolók blokkja (a HRTF a Hang alá, az FPS-számláló a Statisztika alá költözött), a hajófestés pedig a fantasy világban már nem érvényesül." },
    ],
  },
  {
    version: 38,
    date: "2026-12-06",
    items: [
      { title: "NPC-csatolmányok", text: "Hat új fantasy tárgyképet használhatsz az NPC-k kéz- és fejpontjain, ahol a tárgyak és az effektek követik az animációt, a tárgyak pedig halálkor a földre eshetnek." },
      { title: "Napnyalábok sugárkövetéssel", text: "A grafikai beállításokban a napnyalábok kirajzolása választható: az eddigi egymásra rétegelt szeletek helyett a nyaláb egyetlen dobozán át követett sugarak, így oldalról nézve sincsenek látható rétegek (alapértelmezett a sugármenet; a régi rétegezett kirajzolás a grafikai beállításban vagy a ?sunBeams=slices címparaméterrel visszaváltható)." },
      { title: "Új fantasy játékfelület (készül)", text: "A fantasy világban új, kőkeretes képernyő fogad: balra a pálya neve, a térkép, a könyv és a négy menügomb, középen a játéktér, jobbra a csapat és a napló; a fogaskerék a Beállításokat nyitja (közben megáll a világ), a Beállítások grafika, hang és játékmenet füle (Haladó részekkel, fényerővel, AO-erősséggel, tükröződésekkel) valódi beállításokat állít és megjegyzi őket, onnan érhető el a Hibakeresés is. A csapat kártyáin portré, HP/MANA és a két kéz; a portré húzásával helyet cserélnek, kattintásra adatlap nyílik (kirúgással). A hátizsák a könyv helyén nyílik: 24 hely, típus szerinti keretszín, szűrő-könyvjelzők és Rendez gomb; egy tárgyra kattintva tárgylap jön (Eldob). A napló felnagyítható, lent Használ és Pihenés gomb. A térkép automap lett: csak azt mutatja, amit a csapat már látott (7 cellán belül), halványan azt, ahol fal nélkül folytatódik a pálya, és pályánként megjegyzi. A Panelek beállítás „Egy panel mindig” és „Becsukható” módja is működik: a panelek a játéktér fölé csúsznak, kis portrék és lebegő gombok maradnak, becsukható módban a kép a szabad rész felé tolódik. A Mobil GUI (érintőképernyőn és kis képernyőn magától) nagyobb feliratokat és sávokat ad, álló telefonon pedig elfordításra kér. Új a Tarisznya (a hátizsák utolsó könyvjelzője): a felvett összetevők (szén, szemgolyó, taplógomba…) ide kerülnek, fajtánként egy helyre és fajtánként legfeljebb 10–20 darabig, lila kerettel; a Rendez ritkaság, név és darabszám szerint vált, a tárgylap a ritkaságot és az egységet is mutatja. A Műhely menügomb a három mozsarat nyitja (közös, nem gyakori, ritka): az összetevők a tarisznyából a mozsarakba tehetők, és ha elég egység gyűlt (3, 5, 10), a Készít gomb varázskomponenst készít; mozsarat az alkimistánál és a saját laborban lehet majd használni, addig a Hibakeresésben kapcsolható be. A bolt a fantasy világban a hátizsák mellé nyílik a játéktér szélén (nem állítja meg a világot): húzással vagy Shift+kattintással veszel, a hátizsákból a boltba húzva eladsz, az árak aranyban; az alkimista boltjában (a Bolt szerkesztőben „Alkimista”) a Mozsarak gomb a Műhelyt nyitja, és amíg a bolt nyitva, mindhárom mozsár használható. A varázskönyv (I–VI. oldal) élő: az első varázslat, a Mágikus lövedék (10 mana, nem kér komponenst) a rákattintással elsül, és a mana levonódik, az ikon visszatöltődik; ha kevés a mana, a komponens vagy még töltődik, a napló megmondja. Az oldal alján a hozzá való komponensek száma látszik. A napló három lapja: nyitott és lezárt küldetések (a történetből) és „Emlékezet”: hogyan működnek a varázslatok, a komponensek és a tarisznya. A Pihenés gomb működik: a csapat 5 másodpercre leül (a világ közben megy tovább, a csapat nem cselekszik), utána a mana teljes; ellenség közelében nem lehet pihenni. A karakterlapon új „Harci adatok” rész mutatja mindkét kéz fegyverét (sebzés vagy gyógyítás, töltődés, hatótáv, kábítás), hogy az első vagy a hátsó sorban áll-e, és a tudott varázslatokat. A pályaszerkesztőben fantasy pályán bal fent ott a fogaskerék és a pálya neve: a fogaskerék ugyanazt a Beállítások ablakot nyitja, a Hibakeresés gombja a szerkesztő hibakereső paneljét. A csapattagok a négy hely bármelyikén állhatnak (két tag is lehet hátul vagy egymás mellett): a portré húzásával üres helyre is át lehet tenni őket, a hely dönti el, hogy az első vagy a hátsó sor, a bal vagy a jobb oldali ellenséget támadják. A fantasy világban csak olyan fegyver maradt, aminek van képe és szerepel a tervezési táblázatban (a kézzel írt lándzsa, számszeríj, hosszú íj, varázsbot és a gyógyító eszközök kikerültek; Balzaali botot, a csontváz lándzsát kap), a sci-fi kellékek pedig nem jelennek meg a fantasy hátizsákban. Új futás kezdőfelszerelése: 2 gyógyital, 1 manaital, 3 friss bárkagyümölcs és egy grimoár (a ui-concept képeivel); a régi mentés tisztátalan hátizsákja újrakezdődik. A kézben tartott fegyverre és a varázslatra jobb kattintás vagy hosszú nyomás a tárgylapot nyitja (nem süti el), a varázslat ikonja pedig már nem kap második keretet." },
      { title: "Árnyék nélküli tárgyak", text: "Az Eszközkezelőben minden tárgynál bekapcsolható, hogy ne vessen árnyékot: ilyenkor a talajárnyéka eltűnik a szerkesztőben és a játékban is." },
      { title: "Gyorsabb, egyenletesebb megjelenítés", text: "A sűrű pályák gyorsabban rajzolódnak ki, az új területek és a minitérkép kevesebb akadással jelennek meg. Hogy a távoli növénycsoportok milyen messzetől jelennek meg egyszerűsített képként, a grafikai beállítás dönti el." },
      { title: "Villám az égen", text: "Minden villámcsapásnál a villanás irányában egy véletlen alakú, cikázó villám is felvillan az égen (1-3 rövid elágazással, alacsony grafikán elágazás nélkül), ami csak ott látszik, ahol az égbolt is, és a villanással együtt vibrál, majd elhalványul." },
      { title: "Hollók és pillangók", text: "A Forest pályán károgó hollók ülnek a fákon és pillangók pihennek a bokrokon, közeledésre felrepülnek, a megsebzett holló pedig visszatámad. A grafikai beállításokban csúszkával korlátozható, legfeljebb hány díszlény (pillangó) jelenjen meg egy pályán (Alacsony 10, Közepes 30, Magas 50, Ultra 100)." },
      { title: "Lények megjelenése térképenként", text: "A térkép tulajdonságainál NPC-típusonként megadhatod az ülőhelycímkéket, a megjelenés esélyét és feltételeit, a létszámhatárt és az újramegjelenési időt." },
      { title: "Villámlás", text: "A pálya beállításaiban (az időjárás alatt, az esőtől függetlenül) ritka vagy gyakori villámlás kapcsolható be: a villám négy, pályánként kisorsolt (vagy kézzel megadott) égtáj felől villan, csak azt világítja meg, ami arra látja az eget, felfehéríti az égboltot, és a távolságától függő késéssel hosszan gördülő, lassan elhalkuló mennydörgés követi; a történetben a @lightning parancs, a debug panelen egy gomb vált ki egy villámot, az eső pedig a beégetett égbolt-láthatóság szerint, puhán nedvesíti a felületeket; a villám fényereje a felületeken csúszkával állítható (0,25–4×); a zárt szobába ablakon vagy nyíláson át bejövő fény is tovább verődik a szomszéd cellákba, így a fényvisszaverődés csúszka ott is hat." },
      { title: "Jelenetszerkesztő", text: "Az Eszközkezelő Párbeszédek lapjáról teljes képernyős jelenetszerkesztő nyílik: középen a jelenet, jobbra a szerkeszthető twee forrás sorszámokkal és a futó sor kiemelésével, balra a passage-ek és az aktuális ütem adatai, lent az idősáv lejátszás, előző/következő ütem és ugrás gombokkal; a kiválasztott @scene passage végigjátszás nélkül azonnal megnyílik, egy sorról (▶ vagy Ctrl+Enter) némán odaugrik és onnan játszik tovább, a forrás módosítása pedig az aktuális időpontot megtartva újraépíti az idősávot." },
      { title: "Ajtóhangok", text: "A nyitás, a zárás, a zárt ajtó próbálása és a feloldás hangja ajtótípusonként és a pályán ajtónként is beállítható." },
      { title: "Kapcsolóhangok", text: "A kar, a gomb, a nyomólap és a csapdacella be- és kikapcsolási hangja tárgytípusonként az Eszközkezelőben és a pályán elemenként is beállítható, és a kapcsoló cellájából szól." },
      { title: "Padlóba simuló nyomólapok és csapdacellák", text: "A nyomólap és a csapdacella átveheti a padló mintáját, rálépéskor besüllyed, és a kinézete az Eszközkezelőben előnézettel, a pályán elemenként állítható." },
      { title: "Láthatatlan fal", text: "Új tárgy a szerkesztőben (Láthatatlan fal, a tárgyak listájának elején, piros X ikonnal): bármelyik cellára lerakva senki nem léphet oda, a játékban nem látszik és nem renderelődik, a szerkesztőben piros dobozként jelenik meg; a lövedékek és a repülő lények átjutnak rajta, a mellette lévő fáról a termés leszedhető. Az üres textúrás kerítések helyett érdemes ezt használni." },
      { title: "Eye of the Beholder harc a fantasy világban", text: "A fantasy világban nincs célzás, testrész-választás és ráközelítés: a fegyver vagy támadó varázslat a csapat előtti cellára megy (két ellenfélnél a bal oldali hős a bal, a jobb oldali a jobb oldalit támadja), üres cellánál a lövedék továbbrepül az első lényig, falig vagy akadályig, a találat esélye pedig a régi pontosság-, távolság- és fedezékszámítás. Új a tervezési táblázat 49 fegyvere képpel és alap statisztikával; a kard és a tőr 1 cellára, a hosszúkard, a pallos és a szálfegyverek 2 cellára érnek (a hátsó sorból az első cellára), a távolsági fegyverek messzebb; a sci-fi világ harca nem változott." },
      { title: "Díszek és felvehető termések a billboardokon", text: "Az Eszközkezelőben díszt vagy felvehető tárgyat rögzíthetsz a billboardokra, a megjelenés esélyét napszakhoz és időjáráshoz kötheted, az újranövést pedig pályabetöltéskor ellenőrzi a játék." },
      { title: "Harmadik nyitójelenet állóképekkel", text: "Ugyanaz a szöveg és hang, de a párbeszédek alatt a csontváz szemszögéből festett állóképek látszanak, a 3D nézet csak a végén jön (?intro=3); a történetben új @image, @clear, @hide és @show parancs van (a @clear eltünteti a kiírt sort, a @move egy mezőt előre lépteti a csapatot); a csapathoz csatlakozásról és kilépésről üzenet jön a naplóban és fehér felirat a játéktérben (jelenetben a megfelelő pillanatban)." },
      { title: "Repülő NPC-k", text: "Az NPC-szerkesztőben és az Eszközkezelő oldalpaneljén a Méret mellett a Magasság a talajtól is állítható: a repülő NPC ilyen magasan rajzolódik (árnyéka a földön marad), onnan lát és ott lehet eltalálni, és átrepül a peremek, kerítések, bokrok és ládák fölött, ahol elfér, de a fal és a zárt ajtó megállítja. A levegőben sosem dermed meg: ha épp nem halad sehova, a cellájában köröz, lebeg, és közben a repülő animációja (szárnycsapás, láng, amit a lap rajzol) folyamatosan megy; csak az ülőhelyén pihenve áll mozdulatlanul." },
      { title: "Semleges, amíg meg nem támadják", text: "Az NPC-szerkesztőben bejelölhető, hogy egy NPC semleges: nem támad és nem riaszt, csak kóborol, amíg a csapat meg nem sebzi; akkor csak az az egy támad vissza, és egy ideig tartó nyugalom után újra semleges lesz." },
      { title: "Két NPC egy cellában", text: "Egy cellában legfeljebb két földi és tőlük függetlenül két repülő NPC fér el: egyedül középen állnak, ketten egymás mellett, a nézési irányukhoz képest balra és jobbra csúszva; a széles NPC-k (pl. az ogre, az NPC-szerkesztőben bejelölhető) egyedül foglalják el a cellát." },
    ],
  },
  {
    version: 37,
    date: "2026-12-06",
    items: [
      { title: "Balzaali és a csontvázharcos", text: "A fantasy csapat egyedül Balzaalival, a nekromantával indul, a nyitójelenetben pedig csatlakozik hozzá Simon (vagy Hugo) saját portréval; a korábbi próbaszereplők kikerültek." },
    ],
  },
  {
    version: 36,
    date: "2026-12-05",
    items: [
      { title: "Gyorsabb talajköd", text: "A talajköd rajzolása nagyjából feleannyi időt kér a videokártyától, változatlan kinézet mellett." },
    ],
  },
  {
    version: 35,
    date: "2026-12-05",
    items: [
      { title: "Újdonságok a szerkesztőben", text: "A kiadási jegyzék nem a játék betöltésekor ugrik fel, hanem a szerkesztő első megnyitásakor, a nyilvános oldalon pedig a fájlba mentés érthető üzenettel utasít a közös tárhoz vagy a letöltéshez." },
    ],
  },
  {
    version: 34,
    date: "2026-12-05",
    items: [
      { title: "Sugarak az égből", text: "A god rays bekapcsolásakor a napkorong is látszik az égen, a sugarak abból indulnak, és szemcsézet nélkül, simán futnak." },
      { title: "Gyorsabb, egységes fénypászmák", text: "A fénypászmák fél felbontáson rajzolódnak, így közelről nagyjából feleannyiba kerülnek, és az utófeldolgozó effektekkel együtt sem halványodnak el, ahogy az éjszakai ég sem világosodik ki." },
    ],
  },
  {
    version: 33,
    date: "2026-12-05",
    items: [
      { title: "Mindig a legfrissebb pálya", text: "Az induló pályának a közös tárban lévő újabb változata magától betöltődik, a szerkesztő pedig felajánlja a többi pálya frissebb változatát; a beépített tartalom a közös tár legfrissebb állapotát kapta." },
    ],
  },
  {
    version: 32,
    date: "2026-12-04",
    items: [
      { title: "Padlóra hulló szirmok", text: "A szirmok a földön is megpihennek egy állítható ideig, megadható, mekkora területen hulljanak, és a füsthöz hasonlóan megállnak a falaknál, tárgyaknál és robotoknál. Alapból a környező fény világítja meg őket, így sötétben nem világítanak; a „Saját fény” csúszkával ez visszaállítható." },
      { title: "Élő fénypor", text: "A fénypászmák pora felkavarodik, ha a csapat, egy ellenfél vagy repülő tárgy halad át rajta, a lerakott pászmáknál pedig állandó sodrási irány és sebesség is beállítható." },
    ],
  },
  {
    version: 31,
    date: "2026-12-04",
    items: [
      { title: "Ragyogás és fénysugarak", text: "A pályák beállításai között bekapcsolható a fényes részek körüli ragyogás és a nap felől kiinduló fénysugarak, állítható erősséggel és küszöbbel." },
    ],
  },
  {
    version: 30,
    date: "2026-12-04",
    items: [
      { title: "Gyorsabb fénypászmák", text: "A fény- és napnyalábok jóval kevesebb erőforrást kérnek, különösen közelről nézve." },
    ],
  },
  {
    version: 29,
    date: "2026-12-04",
    items: [
      { title: "Erőtér", text: "A Részecskék között lerakható erőtér vonzza, taszítja, örvényli, kavarja vagy lehúzza a környező részecskéket és füstöt, és karral is kapcsolható." },
      { title: "Hőremegés", text: "Lerakható hőremegés, amely mögött hullámzik a kép: állítható a szélessége, magassága, erőssége és a felszállás sebessége; gyenge részecskeminőségnél kimarad." },
      { title: "Kisebb szirmok", text: "A hulló szirmok kisebbek lettek, és a méretük 0,1-ig csökkenthető." },
    ],
  },
  {
    version: 28,
    date: "2026-12-04",
    items: [
      { title: "Fénypászma porszemcséi", text: "A lerakott fénypászma porának külön állítható a szemcsemérete és az átlátszatlansága." },
      { title: "Részecskék a fényben", text: "A fénypor és a szirom Saját fény csúszkájával beállítható, hogy sötétben is világítson, vagy csak a környező fényben látsszon." },
      { title: "Szentjánosbogarak beállításai", text: "Állítható a repülés sebessége, a fényerő, a villogás üteme, a repülési terület és a magasság." },
    ],
  },
  {
    version: 27,
    date: "2026-12-04",
    items: [
      { title: "Lerakható fénypászma", text: "A szerkesztőben a Részecskék között fénypászma rakható le: állítható az iránya, dőlése, hossza, alakja, mérete, kiszélesedése, színe, erőssége, pora és a felületek megvilágítása, és karral is kapcsolható." },
      { title: "Gomolygó fénypászmák", text: "A fény- és napnyalábokban lassan gomolygó pára látszik; a napnyaláboké a pálya megjelenítési beállításainál állítható, gyenge részecskeminőségnél kimarad." },
    ],
  },
  {
    version: 26,
    date: "2026-12-04",
    items: [
      { title: "Erősebb halszemoptika", text: "A halszemoptika csúszkája 8-ig húzható; erős fokozaton a kép közepe lágyabb." },
    ],
  },
  {
    version: 25,
    date: "2026-12-04",
    items: [
      { title: "Halszemoptika", text: "A Nézet és kamera beállításainál csúszkával kérhető halszemoptika a belső nézethez (alapból kikapcsolva); a böngésző megjegyzi, a kattintás és a célzás vele is pontos." },
    ],
  },
  {
    version: 24,
    date: "2026-12-04",
    items: [
      { title: "Napnyaláb és por beállításai", text: "A pálya megjelenítési beállításainál a napnyaláb ki- és bekapcsolható, és állítható az erőssége, valamint a por sűrűsége, mérete és áttetszősége." },
      { title: "Finomabb fényminták", text: "A mezőnkénti fényminták száma 32-ig emelhető; nagy pályán 12 fölött a játék a memóriakorláthoz igazítja." },
    ],
  },
  {
    version: 23,
    date: "2026-12-04",
    items: [
      { title: "Matricák normáljának erőssége", text: "Az Asset Managerben minden matricánál (Szerkesztés után) külön beállítható a normáltérkép erőssége, a térkép feltölthető vagy automatikusan készül, és közzététel után a játékban is így látszik." },
      { title: "NPC-méret csúszkával", text: "A feltöltött és a beépített NPC-k mérete az Asset Manager tulajdonságpaneljén és az NPC-szerkesztőben is csúszkával állítható; a szemmagasság és a legalacsonyabb átjárható nyílás is követi, és a változás közzététel előtt is azonnal látszik a pályán." },
    ],
  },
  {
    version: 22,
    date: "2026-12-04",
    items: [
      { title: "Napnyaláb csillanó porral", text: "Az égboltos ablakokon és tetőnyílásokon besütő nap látható nyalábot vet, amelyben lassan gomolygó, meg-megcsillanó por száll." },
    ],
  },
  {
    version: 21,
    date: "2026-12-04",
    items: [
      { title: "Égbolt az ablakok mögött", text: "Egy fal-, ablak- vagy mennyezettextúránál bekapcsolható, hogy az átlátszó részein az égbolt látsszon. A jelölés a közös és a beépített textúrák mentésekor is megmarad." },
      { title: "Napfény az ablakokon át", text: "Az égboltosra jelölt textúra átlátszó részein a nap és az ég fénye is bejut, a keret árnyékot vet." },
      { title: "Napfény a nyitott emeleten át", text: "A Shift+kattintással égboltra festett emeleten a nap és az ég fénye is bejut." },
    ],
  },
  {
    version: 20,
    date: "2026-12-04",
    items: [
      { title: "Kijelölt entitások másolása", text: "A csoportosan kijelölt entitások Ctrl+C / Ctrl+V-vel úgy illeszthetők be, hogy a cél meglévő tartalma és mezői megmaradnak." },
      { title: "Figyelmeztetés felülírás előtt", text: "A területbeillesztés előre jelzi pirossal, mi törlődne, megerősítést kér, és a pályáról kilógó beillesztést nem hajtja végre." },
    ],
  },
  {
    version: 19,
    date: "2026-12-03",
    items: [
      { title: "Emeletenként külön faltextúra", text: "A textúra eszközzel Shift+kattintásra a falnak csak a kattintott emelete fest át, így a felső szint eltérhet az ajtós földszinttől." },
      { title: "Lemásolt karok a lemásolt célpontokkal", text: "Terület másolásakor az együtt lemásolt kar, gomb vagy nyomólap a másolat ajtaját és eszközeit működteti, a nem másolt célpont kötése pedig megmarad." },
    ],
  },
  {
    version: 18,
    date: "2026-12-03",
    items: [
      { title: "Kiadás a látható beépített tartalommal", text: "A csomagolt játék a beépített assetek legfrissebb, látható változatát tartalmazza; a törlés előtti hivatkozás-kereső, a közzétételi figyelmeztetés és a hiánylista a beépített felülírásokra is kiterjed." },
    ],
  },
  {
    version: 17,
    date: "2026-12-03",
    items: [
      { title: "Többszörös kijelölés a minitérképen", text: "A nagyított minitérképen külön jelölhetők ki az együtt törölhető entitások és a szerkeszthető, másolható cellák, akár kihagyásokkal is." },
    ],
  },
  {
    version: 16,
    date: "2026-12-03",
    items: [
      { title: "Rövidebb keresési előzmények", text: "A szerkesztő keresőjének előzményeiben minden találat csak egyszer szerepel." },
      { title: "Assetek és propbeállítások keresése", text: "A szerkesztő keresőjéből az assetek kiválaszthatók, és a propok alak-, textúra- vagy árnyékbeállításai közvetlenül megnyithatók." },
    ],
  },
  {
    version: 15,
    date: "2026-12-03",
    items: [
      { title: "Lejárt bejelentkezés megújítása", text: "A lejárt szerkesztői bejelentkezés magától megújul, így nem akad el tőle a közös tartalom betöltése." },
      { title: "Beépített párbeszédek és boltok szerkesztése", text: "A beépített párbeszédek, történetek és boltok is módosíthatók és közzétehetők az Eszközkezelőben, mindig a legfrissebb változat érvényes, és a repó változata visszaállítható." },
      { title: "Színkódolt szerkesztőcsoportok", text: "A pályaszerkesztő és az Eszközkezelő csoportjai egységes színeket és ikonokat kaptak, a Közzététel gomb pedig az Eszközkezelő rögzített felső sávjába került." },
    ],
  },
  {
    version: 14,
    date: "2026-12-03",
    items: [
      { title: "Beépített propok és NPC-k szerkesztése", text: "A beépített propok és NPC-k kinézete (név, képek, textúrák, méret) is módosítható és közzétehető az Eszközkezelőben, és visszaállítható a repó változatára; a viselkedésük és a statjaik nem változnak." },
    ],
  },
  {
    version: 13,
    date: "2026-12-03",
    items: [
      { title: "Beépített képek és hangok szerkesztése", text: "A beépített matricák, felszedhető tárgyak képei, portrék, töltőképek, égboltok és felvett hangok is módosíthatók és közzétehetők az Eszközkezelőben, és visszaállíthatók a repó változatára." },
    ],
  },
  {
    version: 12,
    date: "2026-12-03",
    items: [
      { title: "Beépített textúrák szerkesztése", text: "A beépített textúrák az Eszközkezelőben a közösekhez hasonlóan módosíthatók és közzétehetők, mindenhol a legfrissebb változatuk látszik, és visszaállíthatók a repó változatára." },
    ],
  },
  {
    version: 11,
    date: "2026-12-03",
    items: [
      { title: "Áttetsző elemek kijelölése", text: "Az áttetszőre állított propok és matricák a 3D nézetben újra kijelölhetők és mozgathatók." },
    ],
  },
  {
    version: 10,
    date: "2026-12-02",
    items: [
      { title: "Lépéshangok", text: "A világok kaphatnak padló-, hó- és víz-lépéshangot, a padlótextúrák pedig felülírhatják a világ alapértelmezett lépéshangját." },
    ],
  },
  {
    version: 9,
    date: "2026-12-02",
    items: [
      { title: "Átrendezett Eszközkezelő eszköztár", text: "Az előnézeti szoba, a felület, az elrendezés és a nézet beállításai egy ikonokkal tömörített felső eszköztárba kerültek, a ritkább szoba- és fénybeállítások pedig egy gombra nyíló panelen érhetők el." },
      { title: "Pályazene", text: "A pálya beállításaiban háttérzene választható hangerővel és ismétléssel; a játék a pályákkal indítja és áttűnéssel váltja, a zene hangereje és némítása pedig külön állítható." },
      { title: "Eszközök törlése", text: "Az Eszközkezelőből törölheted a helyi piszkozatokat és a közzétett eszközöket, az ismert hivatkozások ellenőrzése után." },
      { title: "Képcsatornák", text: "A képes eszközök közös szín-, mélység- és normáltérkép-szerkesztőt kaptak, a matrica mélysége pedig a megvilágításhoz használt normáltérképet alakítja." },
      { title: "Matrica fájlból", text: "A pályaszerkesztő matricaválasztójából közvetlenül indíthatsz új matricát egy képfájllal." },
      { title: "Név a fájlból", text: "Feltöltéskor a névtelen textúrák és hangok a fájl nevét kapják." },
      { title: "Eszköztulajdonságok sorrendje", text: "A képek, textúrák és hangok szerkesztésénél a név és a kategória a fájlmezők előtt található." },
    ],
  },
  {
    version: 8,
    date: "2026-12-02",
    items: [
      { title: "Harlowe-fájlok", text: "A Twine Harlowe-részhalmazában írt sztorifájlok feltölthetők, az eredeti sorszámokkal ellenőrizhetők, kipróbálhatók és közzétehetők." },
      { title: "Sztorifájlok feltöltése", text: "Az Eszközkezelő Párbeszédek lapján világhoz rendelve töltheted fel, ellenőrizheted, próbálhatod ki és teheted közzé a Twee sztorifájlokat." },
      { title: "Statisztika-parancs (@stat)", text: "A @stat sor csapattag, active vagy all célponttal módosítja a HP/EN statisztikát, opcionális játékidős időtartammal." },
      { title: "Csapatléptetés (@party)", text: "A @party join és @party leave a négy helyen osztozó csapat tagjait hívja be vagy küldi pihenőre, a statok és a felszerelés megőrzésével; a csapat sosem ürül ki." },
      { title: "Képességpróba (@roll)", text: "A @roll d20-cal és a statisztika módosítójával dönt, siker- és kudarcpasszusra ágazik; a debug panelen a teljes próbasor vagy csak az eredmény kérhető." },
      { title: "Új sztori-események", text: "A történet a zónába lépésre, ajtónyitásra, terminálhasználatra, az elesett vagy alacsony HP-jű csapattagra és a játékidőre is reagál, átmenetenként egyszer." },
      { title: "Sztoriablak (@window)", text: "Az @window fejlécű [on] passzus felugró párbeszédablakot nyit a választásaival, és harc, bolt, másik párbeszéd vagy átvezető alatt a nyugodt pillanatig vár." },
      { title: "Sztori-ellenőrző és próba", text: "Az ellenőrző ismeri az új parancsokat, a próba pedig szerkeszthető statokkal, kényszerített vagy véletlen próbaeredménnyel és kézzel kiváltott eseménnyel bővült." },
    ],
  },
  {
    version: 7,
    date: "2026-12-02",
    items: [
      { title: "Pálya újraindítása", text: "A Hibakeresés menüből játék és szerkesztés közben is újrakezdhető az aktuális pálya." },
      { title: "NPC-k visszaállítása szerkesztéskor", text: "A Hibakeresés menü kapcsolója a szerkesztőbe belépve és onnan kilépve a kezdőhelyükre állítja az élő NPC-ket." },
      { title: "Relief alapszint textúránként", text: "A felület síkjába kerülő szürkeszint kézzel vagy a mélységtérkép bal és jobb szélének átlagából állítható be." },
      { title: "Szomszéd textúra az előnézetben", text: "Az Eszközkezelő előnézeti szobájában egyenes falon, belső és külső saroknál is ellenőrizheted két textúra illesztését." },
      { title: "Kétfelé csúszó ajtók", text: "Az ajtótípus nyitásmódjánál választható két szárny balra és jobbra csúszik, és mindkét oldalon követi az ajtó textúráját." },
      { title: "Áttetsző propok és matricák", text: "Az Inspektorban a billboardok, sík propok és matricák alfa keverése bekapcsolható, az átlátszóságuk pedig példányonként állítható." },
    ],
  },
  {
    version: 6,
    date: "2026-12-01",
    items: [
      { title: "Simuló reliefvarratok", text: "A különböző faltextúrák domborulata a sarkokban és az egyenes falakon is összesimul, a varrat pedig textúránként és pályánként állítható." },
      { title: "Kisebb kiadási ZIP", text: "A csomag csak az adott világ elérhető pályáit és az azokhoz szükséges fájlokat tartalmazza." },
      { title: "Tükröződés pályánként", text: "A szoba-cubemap és a falak, padlók képernyőtéri tükröződése külön állítható és a pályával menthető, az SSR pedig csak akkor fut, ha tükröződő felület van a kamera látóterében." },
      { title: "Gyorsabb erdős pályák", text: "A billboard fák és bokrok a GPU-n fordulnak a kamera felé, így kevesebb munka jut a processzorra." },
      { title: "Gyorsbillentyűk keresése", text: "A szerkesztőben műveletre vagy billentyűkombinációra kereshetsz, a találat pedig kiemeli a megfelelő súgósort." },
      { title: "Megosztott pályalinkek", text: "A megosztott pályák linkje más eszközön is a legújabb változatot nyitja meg, az ismeretlen pályalink pedig hibaüzenetet mutat." },
      { title: "Kísérleti prop-példányosítás", text: "A korábbi fűkapcsoló a statikus növényzetet, kerítéseket, ládákat és más alkalmas propokat is csoportosan rajzolja." },
      { title: "Forgatás 45°-os lépésekben", text: "Propok és matricák: R = 90°, Shift+R = 45°, Alt+görgő = 15°, Alt+Shift+görgő = 45°. Az Inspektor forgatásmezőjén Shift+húzás 45°-ra igazít, Shift+nyíl 45°-ot lép." },
    ],
  },
  {
    version: 5,
    date: "2026-11-28",
    items: [
      { title: "Faloldalankénti textúrafestés", text: "Egy cella különböző falaira külön textúrát festhetsz. Jobb kattintással az adott oldal alaptextúrája áll vissza." },
      { title: "Kísérleti grafika és FPS-számláló", text: "A Hibakeresés Kísérleti részében kapcsolhatók a renderelési próbák és a játéktér FPS-számlálója." },
      { title: "Összecsukott assetfa", text: "Az assetfa zárt csoportokkal indul, és keresésen kívül egyszerre egy csoportot tart nyitva." },
      { title: "Kevesebb megakadás megosztott pályákon", text: "Az egyszerre készülő automatikus textúratérképek együtt frissítik a jelenetet." },
      { title: "Tükröződés a másolt statisztikában", text: "A másolt teljesítményadatokban a grafikai tükröződés és a tócsák SSR-módja is szerepel." },
      { title: "Tükröződés a grafikai beállításokban", text: "Az Alacsony profil kikapcsolja a tükröződést, a Közepes cubemapot, a Magas és az Ultra cubemapot és képernyőtéri tócsatükröződést használ. A mód külön is választható." },
      { title: "Finomabb tócsafodrozódás", text: "A tócsákon sűrűbb, enyhén ívelt hullámok futnak végig. A sebesség, az amplitúdó és a sűrűség továbbra is állítható." },
      { title: "Kísérleti cubemap szemmagasságban", text: "A `roomCaptureHeight=eye` URL-paraméterrel a szobafelvétel a padló közelében készül, így magas helyiségekben összevethető a középmagasságú felvétellel." },
      { title: "Fürgébb szerkesztőfelület", text: "Egy lámpaszín vagy tárgypozíció módosítása után az assetfa és a minitérkép változatlan alaprajza nem épül újra." },
      { title: "Gyorsabb visszajelzés szerkesztéskor", text: "A Problémák panel a szerkesztés után frissül, így a pálya ellenőrzése nem tartja fel a szerkesztői nézet azonnali frissítését." },
      { title: "Ritkább szobafelvétel szerkesztés közben", text: "A meglévő tükröződés látható marad, az új szobafelvétel a geometria és a végleges fényrács elkészülte után váltja le." },
      { title: "Gyorsabb szobafelvétel-szűrés", text: "A szoba-cubemapok frissítése újrahasználja a szűrő erőforrásait, minden szoba megőrzi saját tükröződését." },
      { title: "Egyenletesebb szobafelvétel", text: "A szoba-cubemap oldalai több képkockán készülnek el. A régi tükröződést egyszerre váltja le a teljes új felvétel." },
      { title: "Helyi tükröződések a folyosókon", text: "A keskeny folyosók rövidebb szakaszokra oszlanak, az ablakok és hidak környéke helyi szobafelvételt kap." },
      { title: "Finomabb propmagasság", text: "A kijelölt prop magassága Shift+görgővel és Shift+Page Up/Down billentyűvel 0,005-ös lépésekben állítható. Az Inspektorban negatív érték is megadható." },
      { title: "Külön SSR a tükröződő falakon, padlókon és plafonokon", text: "A Grafika panelen külön kapcsolható a képernyőtéri tükröződés azokon a felületeken, amelyeknél az Eszközkezelő anyagbeállítása engedi a szobatükröződést. A Magas és az Ultra profilban alapból aktív." },
      { title: "Gyorsabb pályaellenőrzés sok tárgynál", text: "Az útvonalak ellenőrzése az adott cella tárgyait keresi ki, ami nagy, sok tárgyat tartalmazó pályán gyorsítja a szerkesztő frissítését." },
      { title: "Végleges fények szerkesztés után", text: "Lámpaszín és árnyékot vető tárgy mozgatása után a gyors fényelőnézetet ismét a pályán beállított felbontású előszámítás váltja fel." },
      { title: "Tócsa élő előnézete", text: "Az újonnan lerakott tócsa azonnal átveszi a szoba meglévő tükröződését, a három fodrozódási beállítás pedig szerkesztés közben is érvényesül." },
      { title: "Ajtók és kerítések a szobatükröződésben", text: "A felvétel a játékos látóterén kívüli propokat is figyelembe veszi, az ajtó mozgása után pedig frissülnek a szomszédos helyiségek felvételei." },
      { title: "Tükröződő tócsa a Fantasy és a Void Crew világban", text: "A padlóra helyezhető, méretezhető tócsa sebessége, amplitúdója és fodrozódásának sűrűsége az Inspektorban állítható. A lerakott tócsa kijelölhető és törölhető." },
      { title: "Szobatükröződés anyagonként", text: "Az Eszközkezelő Megjelenés paneljén a támogatott felületek szobatükröződése textúránként Automatikus, Be vagy Ki módba állítható." },
      { title: "Szobatükröződés előnézete", text: "Az Eszközkezelő 3×3-as és 5×5-ös előnézeti szobájában külön kapcsolható a szobatükröződés. A Debug panel a pálya aktuális szobájának felvételi kockáját mutatja." },
      { title: "Helyi tükröződés és világítás", text: "A folyosóról nyíló szobák saját felvételt kapnak, a matt falakon halványabb a tükröződés, az üveg sötét részein látszanak a csillagok, a matricák pedig megkapják a helyi előszámított fényt." },
    ],
  },
  {
    version: 4,
    date: "2026-11-26",
    items: [
      { title: "Szobatükröződés fémfelületeken", text: "A fémfalak és fémpropok alapból megoszthatják a tócsák helyiségenkénti felvételét mindkét világban, a részvétel textúránként állítható." },
      { title: "Méretezhető tükröződő tócsa", text: "A padlóra helyezhető, méretezhető tócsa finoman fodrozódik, a megvilágított szoba részletei pedig játék közben is jól láthatóan tükröződnek rajta." },
      { title: "Szoba-cubemap a tesztgömbön", text: "A tesztgömbön kapcsolóval vethető össze a hatirányú fényprobe és a megvilágított szobáról készült 32×32 pixeles cubemap." },
      { title: "Kísérleti probe-tükröződés", text: "Az irányított sütött világítás mellé kapcsolható, propokon is látható csillogás erőssége és mintasűrűsége a Debug panelen és a keresőből érhető el." },
      { title: "Időjárás a szerkesztő keresőjében", text: "Az időjárás, eső és hó keresőszavak a pálya Időjárás mezőjéhez ugranak magyar és angol felületen is." },
      { title: "Friss tartalom a kiadási ZIP-ben", text: "A csomagolás a közzétett pályák és assetek legújabb változatait építi be, és a Fantasy ZIP már induláskor a saját témáját és a helyes billentyűsúgót adja." },
      { title: "Lágy árnyék a propok alatt", text: "A prizma, panel, kereszt és billboard propok lágy padlóárnyékának erőssége az Eszközkezelőben állítható." },
      { title: "Kereső a szerkesztőben", text: "A nagyítóval, illetve Ctrl+P vagy Ctrl+K billentyűvel nyitható kereső az automata tetőhöz, a napszak és a napfény beállításaihoz, valamint a fényprobe kapcsolóhoz ugrik." },
      { title: "Kiadási jegyzetek", text: "A menüből bármikor megnyithatod a korábbi kiadások jegyzeteit." },
      { title: "Sokszög és csillag alakú tárgy", text: "Az Asset Managerben kipróbálható a 3–12 oldalú, csillagformára is behúzható tárgyforma két váltakozó textúrával; a textúra több oldalon át is futhat, így egy szögből az egész kép látszik." },
      { title: "Hangfeltöltés", text: "Az Asset Managerben hangeffektet, zenét és GUI-hangot tölthetsz fel, beállíthatod az alapértelmezett hangerőt és sebességet, és a szerkesztőben lerakás előtt is meghallgathatod." },
      { title: "Tárgyfelvétel egérrel", text: "A rejtett szerkesztői jelölők mellett is működik a földön fekvő tárgyak felvétele kattintással vagy a hátizsákra húzással." },
      { title: "Fényprobe-ok megjelenítése", text: "A Hibakeresés panelen bekapcsolhatók az előszámított fénymintákat mutató színes gömbök és az irányított fény irányjelzői." },
      { title: "Nap és égbolt fény", text: "A nap irányított árnyékot vet, az árnyékos kültéri részeket pedig állítható, szórt égboltfény deríti." },
      { title: "Pálya közzététele újabb változat fölé", text: "Ütközéskor jóváhagyhatod a saját pályád közzétételét a legfrissebb változat után, a korábbi változatok megőrzésével." },
    ],
  },
  {
    version: 3,
    date: "2026-11-25",
    items: [
      { title: "Fű és búza a kerítéseken", text: "A fantasy kerítésekhez közepes fű, magas fű és búza választható, áttetsző hézagokkal és folytonosan illeszkedő szélekkel." },
      { title: "Növényzet: réteges és X kerítés", text: "A Kerítések csoportban a Réteges kerítés (a szélen vagy a közepén több párhuzamos síkban) és az X kerítés (két keresztező sík a cella közepén) sűrű, minden oldalról kitöltött sövényt, magas füvet és búzát ad; a rétegek száma, távolsága és eltolása állítható, alapból járható és átlátszó." },
      { title: "Hangminták", text: "A térképre valódi hangmintákból (madarak, tűzropogás, kandalló, goblin, kalapács) hangelem rakható (hangerő, sebesség, hatótáv, az egyszeri hangoknál ismétlődés szünettel; a régi sípoló és zajos hangelemek is működnek), amely a játékban 3D-ben szól: falon át tompítva, nyíláson át az ajtó felől érkezve, simán átúszó átmenetekkel, mindkét fülbe; a hangerő és a hátsó tompítás a Debug panelben állítható, a szerkesztőben hangszóró-jel mutatja, az impulzus felfutása és lecsengése állítható, és kar, gomb vagy nyomólap ki-be kapcsolhatja." },
    ],
  },
  {
    version: 2,
    date: "2026-11-25",
    items: [
      { title: "Hangzónák és visszhang", text: "A minitérképen Shift+kattintással kijelölt termekhez (szobák, folyosók, termek) hangzóna adható előbeállítással (folyosó, szoba, terem, barlang, szabadtér) és csúszkákkal (visszhang, lecsengés, puhaság, szigetelés): a játék ezek szerint ad a hangoknak teremhangzást, a zónák között átúszva, a vastag falú zónák pedig jobban tompítják a falon át érkező hangot; zóna nélkül a terem méretéből automatikus visszhang jár, a Debug panelben a Visszhang csúszka és kapcsoló állítja." },
      { title: "Hangelemek", text: "A térképre sípoló vagy zajos hangelem rakható (hullámforma, hangmagasság, hangerő, hatótáv, ismétlődés), amely a játékban 3D-ben szól: falon át tompítva, nyíláson át az ajtó felől érkezve, simán átúszó átmenetekkel, mindkét fülbe; a hangerő és a hátsó tompítás a Debug panelben állítható, a szerkesztőben hangszóró-jel mutatja, az impulzus felfutása és lecsengése állítható, és kar, gomb vagy nyomólap ki-be kapcsolhatja." },
      { title: "Színvilág (look)", text: "A pálya beállításaiban hangulat (hideg-misztikus, meleg-filmes, szürke-borús...) és haladó színcsúszkák egy színvilágba terelik a textúrákat; a look a pályával mentődik, és átmásolható másik pályára." },
      { title: "Tűz-, méreg- és előhívó csapdák", text: "A kar, gomb és nyomólap tűz- vagy mérgező füst-kibocsátót kapcsolhat be, NPC-ket idézhet meg, tárgyat vagy aranyat adhat; a tűz fajtája és színe állítható." },
      { title: "Zárható ládák és kulcsok", text: "Ládák, tárolók és karok is zárhatók kulccsal: a kulcs egy felvehető tárgy, a zár üzenete és a kulcs elhasználása állítható." },
      { title: "Ajtó részletesség", text: "A Debug grafikai beállításai között külön állítható az ajtókeret és az ajtólap rácsának finomsága (az automatikus a falrészletesség, legfeljebb 32)." },
      { title: "Látható cellák a minimapon", text: "A szerkesztő minimapján a Padló és Plafon mellett a Látható gomb kiemeli azokat a cellákat, amelyeket a motor a csapat helyéről láthatónak számol." },
      { title: "Sötét fantasy hangulat mentése", text: "A Debug panelben hangolt sötét fantasy beállítások megmaradnak a böngészőben, és szövegként másolhatók, illetve beilleszthetők." },
      { title: "Köd és fantasy alapértékek", text: "A távoli köd kezdete és teljes sűrűsége pályánként beállítható (Fény szakasz), a fantasy világ hangolt kamera- és fényalapértékekkel indul." },
      { title: "Gyors fényelőszámítás", text: "Pálya betöltésekor és fény vagy tárgy szerkesztése után előbb egy durva, gyors bake mutatja a fényt, a pontos a háttérben számolódik ki; ha a fény bemenetei nem változtak (például fal textúra csere), a korábbi eredményt újrahasználja (Debug: gyors előszámítás, 0 = ki)." },
      { title: "Tárgy eldobása", text: "A hátizsákból a nézetre húzva vagy a Drop gombbal eldobhatod a tárgyat a földre; nyomólapon fekve ajtót tarthat nyitva." },
    ],
  },
  {
    version: 1,
    date: "2026-11-23",
    items: [
      { title: "Gradiens égbolt", text: "Kültéri pályákhoz kép nélküli, színátmenetes égbolt választható a pálya beállításaiban." },
      { title: "Működtethető elemek", text: "Kar, gomb, nyomólap és csapda rakható le, amelyek ajtót nyitnak vagy a csapatot támadják; az ajtókhoz kulcs is megadható." },
      { title: "Felvétel, Play gomb és tesztelési segédletek", text: "A tárgyak kattintással vagy húzással (hátizsákra, kézre, karakterre) is felvehetők, a szerkesztő békés módban indul (ellenfelek és csapdák kikapcsolva), a Play gomb élesíti őket, és szerkesztés közben a csapat halála nem dob ki a pályáról." },
      { title: "NPC méretigazítás", text: "Elérhető az Asset managerben (NPC-k): csúszkával állítható, a goblinok kicsit kisebbek lettek." },
      { title: "Ajtónkénti textúra", text: "Az ajtó lapja és kerete ajtónként is állítható az Inspector Kinézet szakaszában." },
      { title: "Nincs fekete sík a falak mögött", text: "Átlátszó textúrájú fal és emelt padló oldala mögött már a valódi háttér látszik." },
      { title: "Közös textúra-kezelés", text: "Tárgyak, felvehető tárgyak, matricák és NPC-k saját mélység- és normáltérképet kaphatnak, akár AI-val is." },
      { title: "Átjárók a pályák között", text: "Városkapu és lépcső (akár csigalépcső) tölt be másik pályát töltőképpel; a Közlekedés csoportban érhető el, kijelölve Delete törli, a 3D nézetben keret jelzi." },
      { title: "Tető automata", text: "A tető textúrája a jobb oldali panelen választható, nem a pöttyös az alapértelmezett." },
      { title: "Stabil hátizsák- és boltablak", text: "Az ablak mérete már nem ugrál hover közben, a tárgy leírását kattintásra rögzítheted, a használati súgó a ? gomb mögött van." },
      { title: "Egész blokknyi magasítás", text: "A Magasság eszközzel a Ctrl+kattintás egy egész blokkot emel (Ctrl+jobb kattintás: süllyeszt) a padlón és a plafonon." },
      { title: "Kerítések és blokkok", text: "A Tető mellett új eszközök: blokk, kerítés a cella szélén és kerítés a közepén (átlátszó textúrával is, a mögötte lévő jelenet látszik), a textúrát pedig miniatűrös listából választhatod az Inspectorban." },
      { title: "Területek másolása", text: "A kijelölt terület minden eleme (falak, tárgyak, ajtók, tetők, kerítések) másolható, elforgatható és beilleszthető, akár másik pályába is." },
      { title: "Új tetőformák", text: "A tető eszközzel gúla (akár 1x1-es toronysüveg) és keskeny, hosszú házra való nyeregtető is építhető." },
      { title: "Égbolt feltöltése", text: "Az Assets managerben 2:1 arányú panorámaképet tölthetsz fel égboltnak, és a pálya beállításaiban kiválaszthatod." },
    ],
  },
];

export const CURRENT_RELEASE = RELEASES.reduce((max, r) => Math.max(max, r.version), 0);

/** The releases newer than `seen`, newest first. */
export function releasesSince(seen: number, releases: readonly Release[] = RELEASES): Release[] {
  return releases.filter(r => r.version > seen).sort((a, b) => b.version - a.version);
}

/**
 * What to show for a stored "last seen" value. `undefined` (never stored): a returning user (`returning`, e.g. a saved
 * game exists) sees everything, a brand-new one sees nothing and is silently marked as up to date.
 */
export function pendingReleases(stored: number | undefined, returning: boolean, releases: readonly Release[] = RELEASES): Release[] {
  if (stored === undefined) return returning ? releasesSince(0, releases) : [];
  return releasesSince(stored, releases);
}
