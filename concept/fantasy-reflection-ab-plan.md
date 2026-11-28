# Void Fantasy tükröződés A/B próbája

Állapot: előkészített módszertan. A próbát még nem futtattuk le.

## Tesztjelenet

- Rögzítsük a build commitját, a Fantasy pálya azonosítóját és revízióját (helyi másolatnál a JSON hashét), az időjárást, a napszakot és a seedet. Ugyanazt a pillanatképet nyissuk meg minden futásban Barangoló módban. A próbához szükséges tócsákat a helyi tesztmásolatba tegyük.
- Vegyünk fel három helyszínt. Egy 2–4 blokk magas, nyitott égboltú részt tócsával és közelében színes fallal vagy lámpával, egy hasonló magasságú zárt helyiséget, valamint egy normál magasságú folyosót kontrollnak. Az egyik magas helyszínen legyen emelt padló. Jegyezzük fel a pálya celláját, a kamera helyét és irányát minden mérési ponton.
- Rögzítsük a grafikai beállításokat, a vászon tényleges felbontását, a DPR-t, a böngésző verzióját és a WebGL-renderer nevét. Hardveresen gyorsított Chrome-ban mérjünk, egy böngészőlapon, párhuzamos build és tesztfutás nélkül.
- Képi összehasonlításhoz állítsuk a tócsa amplitúdóját nullára. Ezután ugyanazzal a rögzített, szokásos fodrozódással és kameramozgással nézzük meg a tükröződés stabilitását.

## 1. A felvételi magasság

Válasszunk **Cubemap** módot, és tartsuk meg ugyanazt a grafikai profilt mindkét változatban.

| Változat | URL | Felvétel |
| --- | --- | --- |
| A | alap pálya-URL | A padló és plafon felezőpontja |
| B | `&roomCaptureHeight=eye` | Fél blokk a helyi padló fölött |

Az első képpár előtt a debugkockával ellenőrizzük a magasságot, majd kapcsoljuk ki. Azonos kameraállásból mentsünk képpárt a vízről és egy magasabban elhelyezett tükröződő felületről. Jegyezzük fel a falrészletek és fénypontok helyét, az égbolt arányát, valamint a takarásból adódó hibákat. A normál magasságú kontrollban azonos eredményt várunk.

Az alacsony felvétel akkor érdemel alapértelmezett szerepet, ha mindkét magas helyszínen javítja a tócsák képét, és a magasabban lévő fényes felületek megjelenése is megfelelő marad. Ha az előny csak egy adott helyszínen látszik, a magasságot inkább helyi beállításként érdemes kezelni.

## 2. A hibrid SSR képe és költsége

Ehhez a körhöz rögzítsük a cubemap magasságát a jelenlegi alapértéken. Válasszuk a **Magas** profilt, és a Tükröződés lenyílóban váltsunk A (**Cubemap**) és B (**Cubemap + SSR**) között. A többi grafikai érték maradjon azonos. A címsorból vegyük ki a `puddleSSR` felülírást.

1. Egy álló nézetben legyen jól látható a tócsa és a visszatükröződő fal. Ugyanarról a pontról forduljunk el lassan úgy, hogy a fal elhagyja a képernyőt. Ellenőrizzük, mennyi képi részletet ad az SSR, és van-e villódzás, szürke sáv vagy látható ugrás a cubemapra váltáskor.
2. A költséget azonos álló kamerával mérjük egy tócsás nézetben és kontrollként olyan nézetben, ahol a tócsa képen kívül van. A cubemap-felvételek és a shaderfordítás befejezése után gyűjtsünk legalább 120 érvényes mintát változatonként, két A–B–B–A sorozatban.
3. A WebGL GPU-időmérés ölelje körül a teljes kirajzolást, az SSR előpasszával együtt. A képkimentés a mért szakaszon kívül történjen. Jegyezzük fel a GPU-idő és a képkocka-intervallum p50/p95 értékét, a rajzolási hívásokat és a böngésző által érvénytelennek jelölt időminták számát. A helyszínre belépéskor történő cubemap-felvétel költségét külön jelöljük.
4. Helyszínenként rögzítsük a képi különbséget, az A és B értékeket, valamint a B−A eltérést. Az előző RX 580-as tesztszoba-mérés csak viszonyítási pont. A Fantasy pálya döntéséhez a saját képpárjai és időadatai számítanak.
