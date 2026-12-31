/* Das Spielbrett im Kamerabild: Wo liegt gerade welches Feld?
   Maße in mm ab der linken oberen Ecke des Grundbretts (A4 quer), wie in den Druckblättern. */
const Board = {

  width: 297, height: 210,
  field: 20, gap: 5, pitch: 25,          // Feld 2 cm, Abstand 0,5 cm
  left: 23.5, top: 30,                   // Ecke der Karte, mit halbem Abstand ringsum
  keepFor: 2000,                         // so viele Millisekunden bleibt das Bild stehen, wenn eine Hand die Marker verdeckt

  corners: null,       // die vier Ecken des Bretts im Bild, geglättet
  matrix: null,        // Homographie Brett → Bild
  camera: null,        // dazu die Höhe, siehe geometry.js
  count: 0,            // zuletzt erkannte Marker
  seenAt: 0,

  isVisible() { return this.camera !== null; },

  clear() { Object.assign(this, { corners: null, matrix: null, camera: null, count: 0 }); },

  /* Neue Marker aus dem Kamerabild. Kleines Zittern wird geglättet, einer echten Bewegung folgt das Brett sofort. */
  update(markers, width, height, now) {
    const found = Detect.findBoard(markers);
    this.count = found ? found.count : 0;
    if (!found) {
      if (now - this.seenAt > this.keepFor) this.clear();
      return;
    }
    this.seenAt = now;
    const sheet = [[0, 0], [this.width, 0], [this.width, this.height], [0, this.height]].map(([x, y]) => ({ x, y }));
    const fresh = sheet.map(({ x, y }) => Geometry.transform(found.matrix, x, y));
    const moved = this.corners ? Math.max(...fresh.map(({ x, y }, i) => Math.hypot(x - this.corners[i].x, y - this.corners[i].y))) / width : 1;
    const share = moved > 0.012 ? 1 : 0.25;
    this.corners = fresh.map(({ x, y }, i) => (share === 1 ? { x, y } : { x: this.corners[i].x + (x - this.corners[i].x) * share, y: this.corners[i].y + (y - this.corners[i].y) * share }));
    this.matrix = Geometry.homography(sheet, this.corners);
    this.camera = Detect.cameraFor(this.matrix, width, height);
  },

  /* Mitte eines Feldes ("C4") oder einer Leitung ("C2|D2") in mm */
  spot(site) {
    const fields = GameMap.fieldsOf(site).map((field) => GameMap.toPosition(field));
    const middle = (key) => fields.reduce((sum, position) => sum + position[key] + 0.5, 0) / fields.length * this.pitch;
    return { x: this.left + middle("x"), y: this.top + middle("y") };
  },
};
