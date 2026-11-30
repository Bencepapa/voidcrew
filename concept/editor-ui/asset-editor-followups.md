# Eszközkezelő és Inspektor következő feladatai

## NPC-típus örökölt viselkedése

Az Eszközkezelőben az NPC-típushoz beállítható alapviselkedés kerüljön.
Az Inspektor minden érintett mezőnél mutassa az örökölt értéket és
engedjen példányonkénti felülírást, beleértve a kifejezett kikapcsolást.
Az öröklés visszaállítása törölje a helyi felülírást. A már mentett
pályák példánybeállításai maradjanak érvényben. A pályacellákhoz kötött
járőrútvonal továbbra is a lerakott példányhoz tartozzon.

## Ajtótextúrák

A Textúrák jelenlegi átjáró-szűrője kapjon egyértelmű Ajtótextúrák nevet.
Az ajtólapok elsődleges helye ez a gyűjtő. A falként is megjelölt keretek
mindkét szűrőben jelenjenek meg ugyanarra az assetre hivatkozva.
A gyűjtőből indított új textúra alapból legyen ajtóként megjelölve.
Az Ajtótípusokban elérhető Oldalra csúszó és Kiforduló mozgáshoz
ezen a ponton nem szükséges külön fejlesztés.

## Saját mesh

Első mérföldkőként UV-zott GLB importja, előnézete és pályán elhelyezhető
propja vizsgálható. A meglévő textúrák a modell UV-jára kerülhetnek.
Külön lépés a megosztott tárolás, az ütközés és az UV nélküli modellek
textúravetítése.
