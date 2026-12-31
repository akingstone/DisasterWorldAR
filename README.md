# DisasterWorld AR

iPad-Begleiter zum Brettspiel **DisasterWorld**: Code-Würfel ins Programmierraster legen, mit dem iPad fotografieren,
und der Roboter fährt das Programm im Kamerabild auf dem gedruckten Spielbrett ab.

Die reine Web-Version ohne Brett liegt im Repository `DisasterWorldWeb`.

**Stand 31.12.2026: erste Fassung zum Testen auf dem iPad.** Geprüft ist sie bisher nur mit nachgestellten Kamerabildern
aus den Druckblättern, noch nicht mit einer echten Kamera.

## Auf dem iPad starten

Die Kamera funktioniert nur auf einer `https://`-Seite. Der einfachste Weg ist GitHub Pages:
im Repository unter **Settings → Pages** bei „Branch“ `main` wählen und speichern. Nach ein paar Minuten liegt die Seite unter
`https://akingstone.github.io/DisasterWorldAR/`. Jeder Push aktualisiert sie.

## So läuft die Vorführung

1. Grundbrett hinlegen, die Cluster-Karten liegen mit der kaputten Seite oben.
2. Seite öffnen, „Vorführung: Fabrik reparieren“ wählen, **Kamera starten**.
3. Diese 14 Würfel ins Raster einer beliebigen Figur legen:
   Umdrehen, Zwei Felder, Rechts drehen, Vorwärts, Bergen, Material, Wenn, Prüfen, Technik, Gefunden?, Dann, Vorwärts, Reparieren, Ende.
4. **Würfel fotografieren**, iPad über das Raster halten, weißer Knopf, prüfen, übernehmen.
5. iPad schräg vor das Brett stellen, **Ausführen**. Am Ende die Karte A1 bis B2 umdrehen.

Falls etwas schiefgeht: Falsch gelesene Würfel lassen sich antippen und ändern. **Beispiel laden** legt das Programm ohne Foto ein.
Oben links steht, wie viele Marker die Kamera gerade erkennt. **Testbild speichern** sichert das Kamerabild ohne Zeichnung.

## Am Computer testen

**Ohne Kamera testen** zeigt ein gezeichnetes Brett. Unter „Würfel fotografieren“ lässt sich dort ein Foto des Rasters laden.
Das geht auch per Doppelklick auf `index.html`.

```
node --test
```

prüft die Kamera-Mathematik, das Lesen des Rasters und ob das Beispiel die Vorführ-Mission löst.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `js/app.js` | Ablauf der Seite, Bildschleife, Zoom auf das Brett, Knöpfe |
| `js/demo-mission.js` | Mission für die Vorführung und Liste der angebotenen Missionen |
| `js/camera.js` | Kamera starten und beenden, Fehlertexte |
| `js/detect.js` | Marker finden und deuten: Brett und Programmierraster |
| `js/geometry.js` | Mathematik: Blatt → Kamerabild, dazu die Höhe über dem Blatt |
| `js/board.js` | Wo liegt gerade welches Feld? |
| `js/world.js` | Felder und Cluster zeichnen, wie auf den gedruckten Karten |
| `js/ground.js` | Was flach auf dem Brett liegt: Weg, Blickrichtung, verbesserte Cluster |
| `js/figures.js` | Was auf dem Brett steht: Roboter, Trümmer, Fabrik, Bäume |
| `js/game.js`, `js/player.js` | Laufende Mission, Programm abspielen |
| `js/program-view.js`, `js/photo.js` | Programm als Würfelreihe, Foto aufnehmen und prüfen |
| `js/shared/` | Spielregeln, Karte und Missionen, Kopie aus `DisasterWorldWeb` |
| `js/druck/` | Marker-Nummern und Kartenzustände, Kopie aus der Quelle der Druckblätter |
| `lib/js-aruco2/` | Bibliothek zur Marker-Erkennung (MIT-Lizenz) |

```
camera.js  →  detect.js  →  board.js  →  ground.js, figures.js
Kamerabild    Marker         umrechnen    zeichnen
                                             ↑
              shared/engine.js → player.js ──┘
```

Fast jede Datei in `js/` legt genau ein Objekt an, das wie die Datei heißt: `Board.spot()` steht in `board.js`.

## Gemeinsame Dateien mit DisasterWorldWeb

`js/shared/` wird in **DisasterWorldWeb** geändert (dort gibt es die Tests) und dann hierher kopiert, im Ordner `DisasterWorldAR`:

```
cp -R ../DisasterWorldWeb/js/shared/ js/shared/
```

Danach hier `node --test` starten. Kommt eine neue Datei dazu, braucht auch die `index.html` hier eine neue `<script>`-Zeile.

## Was noch fehlt

- Test mit echtem iPad, Brett und Würfeln
- Missionen mit Entscheidungen ohne Würfel, Kapitel mit Spielstand, Mehrspieler
