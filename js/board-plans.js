/* Die Spielbretter, die die App kennt. Alle Maße in mm ab der linken oberen Ecke des Bretts.
     width, height  Größe des Bretts
     left, top      linke obere Ecke der Karte, mit halbem Abstand ringsum (die Karte ist 250 × 150 mm groß)
     cards          so hoch liegen die Cluster-Karten über dem Brett
     markers        { id, x, y, size }: Mitte und Kantenlänge
   Ein neues Brett kommt als weiterer Eintrag dazu, am besten mit eigenen Marker-Nummern.
   Dann merkt die App an den Markern, welches Brett auf dem Tisch liegt. Auf dem ersten Brett der Liste läuft der Test ohne Kamera. */
const BoardPlans = [
  { name: "A4-Blatt", width: 297, height: 210, left: 23.5, top: 30, cards: 2, markers: MarkerPlan.board },
  // Von Annika am 01.01.2027 freigegeben. trays = rund um die Karte gibt es Ablagen, der Aufbau nennt sie. Im Marker-Plan zählt die Ecke von Feld A1, hier kommt der halbe Abstand dazu.
  { name: "Klappbrett", width: MarkerPlan.bigBoard.width, height: MarkerPlan.bigBoard.height, left: MarkerPlan.bigBoard.mapLeft - 2.5, top: MarkerPlan.bigBoard.mapTop - 2.5, cards: 2, trays: true, markers: MarkerPlan.bigBoard.markers },
];
