/* Marker-Erkennung: NOCH NICHT GEBAUT.
   Hier kommt später die ArUco-Erkennung hinein (geplant mit js-aruco2).
   Alle anderen Dateien benutzen nur diese beiden Funktionen und bleiben dann, wie sie sind. */
const Detect = {

  /* Sucht die Marker am Brettrand.
     Später: die vier Kartenecken im Bild als [{ x, y }, …], Reihenfolge wie in Board.cornerNames.
     Jetzt: null, deshalb tippt man die Ecken von Hand an. */
  findBoardCorners(image) {
    return null;
  },

  /* Liest die Code-Würfel aus einem Foto des Programmierrasters.
     Später: das Programm als Liste, zum Beispiel ["1.4", "1.1", "3.3"].
     Geplante Marker-Nummer je Würfelseite: (Gruppe − 1) × 6 + (Seite − 1), also 1.1 = 0 und 3.1 = 12.
     Jetzt: null, deshalb wird die Musterlösung abgespielt. */
  readProgram(image) {
    return null;
  },
};
