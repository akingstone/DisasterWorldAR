# DisasterWorld AR

iPad-Begleiter zum Brettspiel **DisasterWorld**. Die Kamera zeigt das Spielbrett,
und ein Roboter fährt das Programm aus Code-Würfeln darauf Schritt für Schritt ab.

Die reine Web-Version ohne Brett liegt im Repository `DisasterWorldWeb`.

**Stand: Grundgerüst.** Die Marker-Erkennung ist noch nicht gebaut.

## Was geht, was fehlt

| Stufe | Inhalt | Stand |
| --- | --- | --- |
| 0 | Test: Welche Markergröße erkennt das iPad zuverlässig? | offen, zuerst machen |
| 1 | Brett erkennen, Feldraster einblenden | Raster ja, Ecken tippt man noch von Hand an |
| 2 | Programm Schritt für Schritt abspielen | nur die Musterlösung von „Brücke bauen“ |
| 3 | Code-Würfel scannen | offen |
| 4 | Klimafolgen, Zukunftswelt, 3D-Figuren | offen |

Solange die Marker fehlen, bleibt das Raster nur richtig liegen, wenn das iPad ruhig steht.
Nach dem Bewegen „Ecken neu antippen“.

## Lokal testen

Die Kamera funktioniert nur über `https://` oder `http://localhost`, nicht per Doppelklick auf `index.html`.

```
cd DisasterWorldAR
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. **„Ohne Kamera testen“** zeigt ein gezeichnetes Brett,
damit lässt sich alles außer der Kamera am Mac ausprobieren.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Seitengerüst: Startseite und AR-Ansicht |
| `css/app.css` | Gestaltung |
| `js/app.js` | Ablauf: Bildquelle wählen, Ecken antippen, Knöpfe |
| `js/camera.js` | Kamera starten und beenden, Fehlertexte |
| `js/detect.js` | **Platzhalter** für die Marker-Erkennung |
| `js/board.js` | Umrechnen zwischen Feld („E7“) und Bildpunkt |
| `js/overlay.js` | Zeichnen über dem Bild: Raster, Hindernisse, Roboter |
| `js/player.js` | Programm abspielen, Pause, Einzelschritt |
| `js/shared/` | Karte, Regeln, Würfel, Spiellogik und Missionen (siehe unten) |

So arbeiten die Dateien zusammen:

```
camera.js  →  detect.js  →  board.js  →  overlay.js
Kamerabild    Ecken finden   umrechnen     zeichnen
                                              ↑
              shared/engine.js  →  player.js ─┘
              Spielregeln          abspielen
```

Jede Datei in `js/` legt genau ein Objekt an, das wie die Datei heißt: `Board.toImage()` steht in `board.js`.

## Nächster Schritt

Marker drucken und am iPad testen, dann `js/detect.js` füllen. Geplant ist die Bibliothek js-aruco2 (in einen Ordner `lib/`).
`findBoardCorners()` soll die vier Kartenecken liefern, `readProgram()` die gelegten Würfel.

## Gemeinsame Dateien mit DisasterWorldWeb

Der Ordner `js/shared/` ist in beiden Repositories gleich. Geändert wird er in **DisasterWorldWeb** (dort gibt es Tests)
und dann hierher kopiert. Wenn beide Ordner nebeneinander liegen, in `DisasterWorldAR`:

```
cp -R ../DisasterWorldWeb/js/shared/ js/shared/
```

Kommt eine neue Mission dazu, braucht auch die `index.html` hier eine neue `<script>`-Zeile.

## Veröffentlichen mit GitHub Pages

1. In GitHub Desktop: **File → Add Local Repository**, den Ordner auswählen, dann **Publish repository**.
   Den Haken bei „Keep this code private“ entfernen, denn Pages gibt es im kostenlosen Konto nur für öffentliche Repositories.
2. Auf github.com: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
3. Nach ein bis zwei Minuten ist die Seite unter `https://<Benutzername>.github.io/DisasterWorldAR/` erreichbar.
