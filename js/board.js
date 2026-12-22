/* Umrechnen zwischen Spielfeld und Kamerabild.
   Die Kamera sieht das Brett schräg, das Quadrat wird im Bild zum Viereck.
   Eine Homographie beschreibt diese Verzerrung mit acht Zahlen. Vier Ecken reichen, um sie auszurechnen. */
const Board = {

  cornerNames: ["oben links (A1)", "oben rechts (L1)", "unten rechts (L12)", "unten links (A12)"],

  boardToImage: null,   // acht Zahlen: Brett → Bild
  imageToBoard: null,   // acht Zahlen: Bild → Brett

  isReady() {
    return this.boardToImage !== null;
  },

  clear() {
    this.boardToImage = null;
    this.imageToBoard = null;
  },

  /* Vier Bildpunkte in der Reihenfolge von cornerNames.
     Ergebnis: true, wenn sich daraus ein Raster berechnen lässt. */
  setCorners(imageCorners) {
    this.clear();
    if (!this.isConvex(imageCorners)) return false;
    const n = GameMap.size;
    const boardCorners = [{ x: 0, y: 0 }, { x: n, y: 0 }, { x: n, y: n }, { x: 0, y: n }];
    this.boardToImage = this.computeHomography(boardCorners, imageCorners);
    this.imageToBoard = this.computeHomography(imageCorners, boardCorners);
    return true;
  },

  /* Brettposition → Bildpunkt. (0, 0) ist die Ecke oben links, (0.5, 0.5) die Mitte von A1. */
  toImage(x, y) {
    return this.transform(this.boardToImage, x, y);
  },

  /* Bildpunkt → Feldname wie "E7" (außerhalb der Karte: "") */
  fieldAt(imageX, imageY) {
    const { x, y } = this.transform(this.imageToBoard, imageX, imageY);
    return GameMap.toField(Math.floor(x), Math.floor(y));
  },

  /* ---------- Mathematik ---------- */

  transform([a, b, c, d, e, f, g, h], x, y) {
    const w = g * x + h * y + 1;
    return { x: (a * x + b * y + c) / w, y: (d * x + e * y + f) / w };
  },

  /* Jedes Punktepaar liefert zwei Gleichungen, vier Paare also acht Gleichungen für acht Zahlen. */
  computeHomography(from, to) {
    const equations = [];
    from.forEach(({ x, y }, i) => {
      const target = to[i];
      equations.push([x, y, 1, 0, 0, 0, -x * target.x, -y * target.x, target.x]);
      equations.push([0, 0, 0, x, y, 1, -x * target.y, -y * target.y, target.y]);
    });
    return this.solve(equations);
  },

  /* Löst ein Gleichungssystem mit dem Gauß-Verfahren. Die letzte Spalte ist die rechte Seite. */
  solve(rows) {
    const n = rows.length;
    for (let col = 0; col < n; col++) {
      let best = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(rows[row][col]) > Math.abs(rows[best][col])) best = row;
      }
      [rows[col], rows[best]] = [rows[best], rows[col]];
      for (let row = 0; row < n; row++) {
        if (row === col) continue;
        const factor = rows[row][col] / rows[col][col];
        for (let k = col; k <= n; k++) rows[row][k] -= factor * rows[col][k];
      }
    }
    return rows.map((row, i) => row[n] / row[i]);
  },

  /* Im Uhrzeigersinn angetippt und keine Ecke nach innen geknickt? */
  isConvex(corners) {
    return corners.every((p, i) => {
      const q = corners[(i + 1) % 4];
      const r = corners[(i + 2) % 4];
      return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 1;
    });
  },
};
