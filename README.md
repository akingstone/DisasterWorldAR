# DisasterWorld AR

**App öffnen: [akingstone.github.io/DisasterWorldAR](https://akingstone.github.io/DisasterWorldAR/)**

iPad-Begleiter zum Brettspiel **DisasterWorld**. Gespielt wird auf dem echten Brett mit echten Figuren und Code-Würfeln. Die App

1. hilft beim **Aufbau**: Schritt für Schritt, was wohin gehört,
2. **prüft** das fotografierte Würfel-Programm: Ein Roboter fährt es im Kamerabild zur Probe ab, hält beim ersten Fehler an und zeigt den Würfel,
3. zeigt den **Fortschritt**: Aufgaben, Gruppenpunkte, Energie, Tag und Uhr.

Die reine Web-Version ohne Brett liegt im Repository `DisasterWorldWeb`.

**Stand 01.01.2027, abends: zum Begleiter umgebaut.** Geprüft an Bildern vom ersten iPad-Test und im Browser, die Fassung selbst lief noch nicht auf dem iPad.

## Auf dem iPad starten

Die Kamera funktioniert nur auf einer `https://`-Seite. Der einfachste Weg ist GitHub Pages:
im Repository unter **Settings → Pages** bei „Branch“ `main` wählen und speichern. Nach ein paar Minuten liegt die Seite unter
<https://akingstone.github.io/DisasterWorldAR/>. Jeder Push aktualisiert sie.

## So läuft die Vorführung

1. Brett hinlegen, Seite öffnen („1 · Fabrik reparieren“ ist schon gewählt), **Kamera starten**.
2. Den Aufbau-Schritten folgen und jeden mit **Fertig, weiter** abhaken. Steht schon alles: **Alles steht schon**.
3. Kims Programm ins Raster legen und mit **Würfel fotografieren** einlesen. Danach ebenso Louis und Maisel:

   | Roboter | Aufgabe | Würfel |
   | --- | --- | --- |
   | Kim (6) | räumt die Trümmer weg | Umdrehen, Zwei Felder, Rechts drehen, Vorwärts, Bergen, Material |
   | Louis (15) | bringt Baumaterial | Umdrehen, Vorwärts, Links drehen, Vorwärts, Links drehen, Vorwärts, Sammeln, Material, Umdrehen, Zwei Felder, Rechts drehen, Zwei Felder, Vorwärts, Abladen, Material |
   | Maisel (16) | bringt Baumaterial und repariert | wie Louis, danach Reparieren |

4. iPad schräg vor das Brett stellen und **Prüfen** antippen. Der Roboter fährt zur Probe, die echte Figur bleibt stehen, im Spiel ändert sich nichts. **Einzelschritt** geht Würfel für Würfel.
5. **Ausführen**: Der Roboter fährt bis zur nächsten Aktion vor und wartet. Links steht, was auf dem Tisch zu tun ist, zum Beispiel „Zieht Kim auf A3, Blick nach Norden“. Danach **Erledigt, weiter**.
6. Am Ende die Karte A1 bis B2 umdrehen und die Gruppenpunkte stellen.

Hilfen für Gruppen: **Tipp** zeigt den Tipp zur nächsten offenen Aufgabe, **Steht alles richtig?** zeigt auf dem Brett, wo Figuren und Marker gerade hingehören.

Liegen alle drei Programme gleichzeitig, braucht man 26 grüne Bewegungs-Würfel, ein Satz hat 23. Wer nach jedem Foto abräumt, kommt mit 11 grünen aus.
Reserve, wenn die Zeit knapp ist: „Kurzfassung“ mit 1 Roboter und 14 Würfeln (Reihenfolge in `js/demo-mission.js`, `example`).

Falls etwas schiefgeht: Falsch gelesene Würfel lassen sich antippen und ändern. **Mehr → Beispiel laden** legt ein passendes Programm ohne Foto ein.
Ein roter Rahmen zeigt einen Platz, auf dem ein Würfel ohne lesbaren Marker liegt.

Damit das Bild ruhig bleibt: Das Brett soll ganz im Bild und ungefähr in der Mitte sein. Wackelt das iPad dann, hält die App das Brett auf dem Bildschirm fest.
Unten links im Bild steht, wie viele Marker die Kamera gerade erkennt. **Mehr → Testbild speichern** sichert das Kamerabild ohne Zeichnung.

## Am Computer testen

**Ohne Kamera testen** zeigt ein gezeichnetes Brett. Unter „Würfel fotografieren“ lässt sich dort ein Foto des Rasters laden.
Das geht auch per Doppelklick auf `index.html`. Die Kegel stehen dort für die echten Figuren.

```
node --test
```

prüft die Kamera-Mathematik, das Verfolgen eines gewölbten Bretts, das Lesen des Rasters, ob die Beispiele ihre Missionen lösen und was die App beim Aufbau, Prüfen und Nachziehen sagt.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `js/app.js` | Ablauf der Seite, Bildschleife, Knöpfe |
| `js/demo-mission.js` | Kurzfassung von Mission 1, Beispielprogramme und Liste der angebotenen Missionen |
| `js/camera.js` | Kamera starten, wecken und beenden, Fehlertexte |
| `js/detect.js` | Marker suchen, Programmierraster und Würfel lesen |
| `js/track.js` | Marker genau vermessen und von Bild zu Bild verfolgen |
| `js/pose.js` | Lage und Wölbung eines Blatts vor der Kamera |
| `js/view.js` | Ausschnitt auf dem Bildschirm, hält das Brett ruhig |
| `js/geometry.js` | Mathematik: Blatt → Kamerabild, dazu die Höhe über dem Blatt |
| `js/board-plans.js` | Maße und Marker der Bretter: A4-Blatt und Klappbrett 43 × 43 cm. Die App erkennt das Brett an seinen Markern |
| `js/board.js` | Wo liegt gerade welches Feld? |
| `js/world.js` | Felder und Cluster zeichnen, wie auf den gedruckten Karten |
| `js/mesh.js` | Legt das flach gezeichnete Brett gewölbt ins Kamerabild |
| `js/ground.js` | Was flach auf dem Brett liegt: Weg, Zielfeld der Figur, Fehlerstelle, Karten beim Aufbau |
| `js/figures.js` | Was über dem Brett steht: vorfahrender Roboter, kleine Animationen, Zeichen |
| `js/table.js` | Der echte Tisch: Aufbau-Schritte und was nach jeder Aktion nachzuziehen ist |
| `js/game.js`, `js/player.js` | Laufende Mission, Programm prüfen und ausführen, Fortschritt |
| `js/program-view.js`, `js/photo.js` | Programm als Würfelreihe, Foto aufnehmen und prüfen |
| `js/shared/` | Spielregeln, Karte und Missionen, Kopie aus `DisasterWorldWeb` |
| `js/druck/` | Marker-Nummern und Kartenzustände, Kopie aus der Quelle der Druckblätter |
| `lib/js-aruco2/` | Bibliothek zur Marker-Erkennung (MIT-Lizenz) |

```
camera.js  →  detect.js, track.js  →  board.js, pose.js  →  ground.js, figures.js
Kamerabild    Marker                  umrechnen              zeichnen
                                                               ↑
              shared/engine.js → player.js ────────────────────┘
```

Fast jede Datei in `js/` legt genau ein Objekt an, das wie die Datei heißt: `Board.spot()` steht in `board.js`.

## Gemeinsame Dateien mit DisasterWorldWeb

`js/shared/` wird in **DisasterWorldWeb** geändert (dort gibt es die Tests) und dann hierher kopiert, im Ordner `DisasterWorldAR`:

```
cp -R ../DisasterWorldWeb/js/shared/ js/shared/
```

Danach hier `node --test` starten. Kommt eine neue Datei dazu, braucht auch die `index.html` hier eine neue `<script>`-Zeile.

## Was noch fehlt

- Test auf dem iPad mit dieser Fassung, Mission 1 mit drei Robotern und echten Figuren
- Die App sieht nicht, ob Figuren und Marker wirklich richtig stehen. Sie zeigt es nur, abhaken müssen die Spieler
- Missionen mit Entscheidungen ohne Würfel, Kapitel mit Spielstand, Mehrspieler
