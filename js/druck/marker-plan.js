/* Welche Marker-Nummer bedeutet was? Druckblätter und spätere AR-App lesen dieselbe Datei.
   Marker: ArUco, Verzeichnis ARUCO_MIP_36h12 (gibt es in js-aruco2 und in OpenCV).
   Jede Nummer kommt nur in einer Gruppe vor, deshalb verwechselt die App Brett, Raster und Würfel nicht. */
const MarkerPlan = {

  dictionary: "ARUCO_MIP_36h12",

  /* Würfelseite "2.4" → 9. Nummern 0 bis 35, in der Reihenfolge von commands.js */
  dice(code) {
    const [group, side] = code.split(".").map(Number);
    return (group - 1) * 6 + side - 1;
  },

  /* Rand des Spielbretts: Nummern 40 bis 49. x, y = Mitte des Markers in mm ab der linken oberen Ecke des A4-Blatts, size = Kantenlänge */
  board: [
    { id: 40, x: 17, y: 16.5, size: 20 }, { id: 41, x: 98.5, y: 16.5, size: 20 }, { id: 42, x: 198.5, y: 16.5, size: 20 }, { id: 43, x: 280, y: 16.5, size: 20 },
    { id: 44, x: 14, y: 105, size: 18 }, { id: 45, x: 283, y: 105, size: 18 },
    { id: 46, x: 17, y: 193.5, size: 20 }, { id: 47, x: 98.5, y: 193.5, size: 20 }, { id: 48, x: 198.5, y: 193.5, size: 20 }, { id: 49, x: 280, y: 193.5, size: 20 },
  ],

  /* Großes Klappbrett 43 × 43 cm (Fassung 02.01.2027): eigene Nummern 84 bis 97, damit die App es vom A4-Blatt unterscheidet.
     Alles in mm ab der linken oberen Ecke des Bretts. mapLeft, mapTop = linke obere Ecke von Feld A1. Falz bei x = 215 und y = 215. */
  bigBoard: {
    width: 430, height: 430, mapLeft: 92.5, mapTop: 67.5, folds: { x: 215, y: 215 },
    markers: [
      { id: 84, x: 30, y: 24, size: 25 }, { id: 85, x: 400, y: 24, size: 25 }, { id: 96, x: 108, y: 50, size: 16 }, { id: 97, x: 322, y: 50, size: 16 },
      { id: 86, x: 62, y: 84, size: 25 }, { id: 87, x: 62, y: 140, size: 25 }, { id: 88, x: 62, y: 196, size: 25 },
      { id: 89, x: 368, y: 84, size: 25 }, { id: 90, x: 368, y: 140, size: 25 }, { id: 91, x: 368, y: 196, size: 25 },
      { id: 92, x: 62, y: 234, size: 25 }, { id: 93, x: 165, y: 234, size: 25 }, { id: 94, x: 265, y: 234, size: 25 }, { id: 95, x: 368, y: 234, size: 25 },
    ],
  },

  /* Programmierraster: je Figur 4 Ecken, Nummern 60 bis 83. corner 0 bis 3 = oben links, oben rechts, unten links, unten rechts */
  raster(hero, corner) { return 60 + hero * 4 + corner; },

  /* Frei gehalten: 100 bis 114 für drehbare Cluster, 120 bis 125 für Spielfiguren */

  /* Muster: 6 × 6 Bits je Nummer als Hexzahl, 1 = weiß. Außen herum kommt noch ein schwarzer Rand von 1 Kästchen. */
  bits: `
    d2b63a09d 6001134e5 1206fbe72 ff8ad6cb4 85da9bc49 b461afe9c 6db51fe13 5248c541f 008f34503 8ea462ece
    eac2be76d 1af615c44 b48a49f27 2e4e1283b 78b1f2fa8 27d34f57e 89222fff1 4c1669406 bf49b3511 dc191cd5d
    11d7c3f85 16a130e35 e29f27eff 428d8ae0c 90d548477 2319cbc93 c3b0c3dfc 0424bccc9 2a081d630 762743d96
    d0645bf19 f38d7fd60 c6cbf9a10 3c1be7c65 276f75e63 4490a3f63 da60acd52 3cc68df59 ab46f9dae 88d533d78
    b6d62ec21 b3c02b646 22e56d408 ac5f5770a aaa993f66 4caa07c8d 5c9b4f7b0 aa9ef0e05 0705c5750 ac81f545e
    735b91e74 8cc35cee4 e44694d04 b5e121de0 261017d0f f1d439eb5 a1a33ac96 174c62c02 1ee27f716 8b1c5ece9
    6a05b0c6a 0d0568dfc 192d25e5f 1adbeccc8 cfec87f00 d0b9dde7a 88dcef81e 445681cb9 dbb2ffc83 a48d96df1
    b72cc2e7d 0c295b53f f49832704 9968edc29 9e4e1af85 8683e2d1b 810b45c04 6ac44bfe2 645346615 3990bd598
    1c9ed0f6a c26729d65 83993f795 3ac05ac5d 357adff3b 0d5c05565 2f547ef44 86c115041 640fd9e5f ce08bbcf7
    109bb343e c21435c92 35b4dfce4 459752cf2 ec915b82c 51881eed0 2dda7dc97 2e0142144 42e890f99 9a8856527
    8e80d9d80 891cbcf34 25dd82410 239551d34 8fe8f0c70 94106a970 82609b40c 0fc9caf36 688181d11 718613c08
    0f1ab7629 a357bfc18 4c03b7a46 204dedce6 ad6300d37 84cc4cd09 42160e5c4 87d2adfa8 7850e7749 4e750fc7c
    bf2e5dfda d88324da5 234b52f80 378204514 abdf2ad53 365e78ef9
  `.trim().split(/\s+/),
};
