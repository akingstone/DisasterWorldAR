# DisasterWorld AR

iPad-Begleiter zum Brettspiel **DisasterWorld**: Code-Würfel ins Programmierraster legen, mit dem iPad fotografieren,
und der Roboter fährt das Programm im Kamerabild auf dem gedruckten Spielbrett ab.

Die reine Web-Version ohne Brett liegt im Repository `DisasterWorldWeb`.

**Stand 01.01.2027: nach dem ersten Test auf dem iPad überarbeitet.** Die Erkennung ist an den Bildern aus diesem Test geprüft,
die überarbeitete Fassung selbst lief noch nicht auf dem iPad.

## Auf dem iPad starten

Die Kamera funktioniert nur auf einer `https://`-Seite. Der einfachste Weg ist GitHub Pages:
im Repository unter **Settings → Pages** bei „Branch“ `main` wählen und speichern. Nach ein paar Minuten liegt die Seite unter
`https://akingstone.github.io/DisasterWorldAR/`. Jeder Push aktualisiert sie.

## So läuft die Vorführung

1. Grundbrett hinlegen, die Cluster-Karten liegen mit der kaputten Seite oben.
2. Seite öffnen, „1 · Fabrik reparieren“ ist schon gewählt, **Kamera starten**.
3. Die drei Programme nacheinander in die Raster legen und jedes mit **Würfel fotografieren** einlesen:

   | Roboter | Aufgabe | Würfel |
   | --- | --- | --- |
   | Kim (6) | räumt die Trümmer weg | Umdrehen, Zwei Felder, Rechts drehen, Vorwärts, Bergen, Material |
   | Louis (15) | bringt Baumaterial | Umdrehen, Vorwärts, Links drehen, Vorwärts, Links drehen, Vorwärts, Sammeln, Material, Umdrehen, Zwei Felder, Rechts drehen, Zwei Felder, Vorwärts, Abladen, Material |
   | Maisel (16) | bringt Baumaterial und repariert | wie Louis, danach Reparieren |

4. Oben über den Würfeln **Kim** antippen, iPad schräg vor das Brett stellen, **Ausführen**. Danach Louis, dann Maisel.
5. Am Ende die Karte A1 bis B2 umdrehen.

Liegen alle drei Programme gleichzeitig, braucht man 26 grüne Bewegungs-Würfel, ein Satz hat 25. Wer nach jedem Foto abräumt, kommt mit 11 grünen aus.
Reserve, wenn die Zeit knapp ist: „Kurzfassung“ mit 1 Roboter und 14 Würfeln (Reihenfolge in `js/demo-mission.js`, `example`).

Falls etwas schiefgeht: Falsch gelesene Würfel lassen sich antippen und ändern. **Beispiel laden** legt ein passendes Programm ohne Foto ein.
Ein roter Rahmen zeigt einen Platz, auf dem ein Würfel ohne lesbaren Marker liegt.

Damit das Bild ruhig bleibt: Das Brett soll ganz im Bild und ungefähr in der Mitte sein. Wackelt das iPad dann, hält die App das Brett auf dem Bildschirm fest.
Echte Spielfiguren stehen den gezeichneten Robotern im Weg, für die Vorführung besser neben das Brett stellen.
Oben links steht, wie viele Marker die Kamera gerade erkennt. **Testbild speichern** sichert das Kamerabild ohne Zeichnung.

## Am Computer testen

**Ohne Kamera testen** zeigt ein gezeichnetes Brett. Unter „Würfel fotografieren“ lässt sich dort ein Foto des Rasters laden.
Das geht auch per Doppelklick auf `index.html`.

```
node --test
```

prüft die Kamera-Mathematik, das Verfolgen eines gewölbten Bretts, das Lesen des Rasters und ob die Beispiele ihre Missionen lösen.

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
| `js/board.js` | Wo liegt gerade welches Feld? |
| `js/world.js` | Felder und Cluster zeichnen, wie auf den gedruckten Karten |
| `js/mesh.js` | Legt das flach gezeichnete Brett gewölbt ins Kamerabild |
| `js/ground.js` | Was flach auf dem Brett liegt: Weg, Blickrichtung, verbesserte Cluster |
| `js/figures.js` | Was auf dem Brett steht: Roboter, Trümmer, Fabrik, Bäume |
| `js/game.js`, `js/player.js` | Laufende Mission, Programm abspielen |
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

- Zweiter Test auf dem iPad mit dieser Fassung, Mission 1 mit drei Robotern
- Missionen mit Entscheidungen ohne Würfel, Kapitel mit Spielstand, Mehrspieler
