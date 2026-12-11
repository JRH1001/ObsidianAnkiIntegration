---
tags: [zusammenfassung]
---
#Zusammenfassung #Fach

%%
NOTE TO ANKI · Vorlage
(Dieser ganze Block sowie alle Obsidian- und HTML-Kommentare werden NICHT exportiert.)

GRUNDIDEE
Schreibe Deine Notiz ganz normal als Handout. Das Plugin überführt sie 1:1 in Karten.
Überschriften bleiben, wie sie sind: Begriffe, Themen oder Kapitel, keine Fragen nötig.

REGELN IN KÜRZE
1. Jede Überschrift wird eine Karte.
   Vorderseite = Pfad (Notiz › Oberthema › …) + Überschrift.
2. Überschrift MIT eigenen Stichpunkten: Rückseite = diese Stichpunkte.
3. Überschrift OHNE eigene Stichpunkte (Oberthema): Rückseite = Liste ihrer direkten Unterthemen.
   Das ist die Gliederung Deines Handouts als Abfrage ("Was gehört zu diesem Thema?").
4. Ein Doppelpunkt am Ende der Überschrift ("Endlich:") wird automatisch entfernt.
5. Fett markierte Schlüsselbegriffe erscheinen zusätzlich als Hinweis in Klammern auf der
   Vorderseite. Sparsam fett setzen, nur echte Schlüsselbegriffe.
6. Formeln als LaTeX: $inline$ oder $$Block$$. Bilder: ![[bild.png]]
7. Ignoriert bzw. bereinigt werden: Frontmatter, #Tags, Kommentare, Block-IDs (^id),
   Links ([[Notiz|Alias]] wird zu "Alias").
8. Keine Karte gewünscht? <!--anki:skip--> an die Überschrift hängen.
9. Überschriften dürfen auch in Listen stehen ("- ### Titel").
10. Jedes Bild wird eingebettet UND im Bildverdeckungs-Editor angeboten
    (Rechtecke ziehen, eine Karte pro Rechteck; "Überspringen" lässt es nur eingebettet).

11. Tabellen werden zeilenweise zu Lückenkarten: pro Zeile eine Notiz, Spaltenköpfe und
    erste Spalte bleiben sichtbar, pro Karte ist genau eine Zelle verdeckt.
    Pro Tabelle steuerbar mit einer Zeile direkt darüber:
    <!--anki:table=whole-->  Tabelle unzerlegt auf der Überschriftenkarte
    <!--anki:table=off-->    Tabelle nicht exportieren
    <!--anki:table=rows,reverse-->   zusätzlich rückwärts fragen (Zeilenbegriff gesucht)
    <!--anki:table=rows,key=2-->     Schlüsselspalte ist die 2. statt der 1.
    Leere Zellen und Striche werden nicht abgefragt. Zellen kurz halten.

NICHT UNTERSTÜTZT (werden übersprungen und in der Prüfliste gemeldet):
PDF++-Ausschnitte, eingebettete Notizen, Audio und Video.
%%

- Optionaler Vorspann: Text vor der ersten Überschrift wird als Vorspann-Karte angeboten (standardmäßig abgewählt). Gut für Voraussetzungen wie „M ist eine beliebige Menge“.

# Oberthema
<!-- Kein eigener Text: Die Rückseite dieser Karte listet automatisch die Unterthemen. -->

## Thema A
- Aussage, so wie sie im Handout steht
- Definition: **Schlüsselbegriff** ist …
- Formel inline: $a^2 + b^2 = c^2$
- Formel als Block:
  $$
  \sum_{k=1}^{n} k = \frac{n(n+1)}{2}
  $$
- Aufzählung mit Unterpunkten
	- Unterpunkt A
	- Unterpunkt B
		- Detail

### Unterthema
- Eigene Karte; der Pfad „Notiz › Oberthema › Thema A“ steht automatisch auf der Vorderseite
- Beispiel: ein konkretes Beispiel

## Thema B mit Bild
- Erklärender Text zum Bild
- ![[diagramm.png]]

## Thema C mit Tabelle
- Text vor der Tabelle bleibt auf der Überschriftenkarte

| Größe | Symbol | Einheit |
|---|---|---|
| Spannung | $U$ | V |
| Strom | $I$ | A |

## Reiner Notizabschnitt <!--anki:skip-->
- Dieser Abschnitt wird nicht zur Karte.
