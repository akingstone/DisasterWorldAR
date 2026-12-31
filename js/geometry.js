/* Mathematik für die Kamera. Kennt weder Spiel noch Seite.

   Homographie: eine 3 × 3-Matrix, die ein flaches Blatt (in mm) auf das schräge Kamerabild (in Bildpunkten) abbildet.
   Kamera: dazu noch die Höhe über dem Blatt, damit Figuren stehen können und Würfel-Oberseiten richtig liegen.
   Matrizen sind Listen aus 9 Zahlen, Zeile für Zeile. */
const Geometry = {

  transform([a, b, c, d, e, f, g, h, i], x, y) {
    const w = g * x + h * y + i;
    return { x: (a * x + b * y + c) / w, y: (d * x + e * y + f) / w };
  },

  /* Homographie aus mindestens 4 Punktepaaren. Bei mehr Paaren gleicht sie kleine Messfehler aus. */
  homography(from, to) {
    const [a, b] = [this.normalize(from), this.normalize(to)];
    const sums = Array.from({ length: 8 }, () => Array(9).fill(0));
    a.points.forEach(({ x, y }, i) => {
      const { x: u, y: v } = b.points[i];
      for (const row of [[x, y, 1, 0, 0, 0, -x * u, -y * u, u], [0, 0, 0, x, y, 1, -x * v, -y * v, v]]) {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) sums[r][c] += row[r] * row[c];
      }
    });
    const small = [...this.solve(sums), 1];
    const matrix = this.multiply(this.invert(b.matrix), this.multiply(small, a.matrix));
    return matrix.map((value) => value / matrix[8]);
  },

  /* Punkte um 0 herum und etwa 1 groß, sonst rechnet der Computer ungenau */
  normalize(points) {
    const middle = (key) => points.reduce((sum, point) => sum + point[key], 0) / points.length;
    const [mx, my] = [middle("x"), middle("y")];
    const s = 1 / (points.reduce((sum, { x, y }) => sum + Math.hypot(x - mx, y - my), 0) / points.length);
    return { points: points.map(({ x, y }) => ({ x: (x - mx) * s, y: (y - my) * s })), matrix: [s, 0, -mx * s, 0, s, -my * s, 0, 0, 1] };
  },

  /* Gleichungssystem lösen (Gauß-Verfahren). Die letzte Spalte ist die rechte Seite. */
  solve(rows) {
    const n = rows.length;
    for (let col = 0; col < n; col++) {
      let best = col;
      for (let row = col + 1; row < n; row++) if (Math.abs(rows[row][col]) > Math.abs(rows[best][col])) best = row;
      [rows[col], rows[best]] = [rows[best], rows[col]];
      for (let row = 0; row < n; row++) {
        if (row === col) continue;
        const factor = rows[row][col] / rows[col][col];
        for (let k = col; k <= n; k++) rows[row][k] -= factor * rows[col][k];
      }
    }
    return rows.map((row, i) => row[n] / row[i]);
  },

  multiply(a, b) {
    return a.map((_, i) => [0, 1, 2].reduce((sum, k) => sum + a[Math.floor(i / 3) * 3 + k] * b[k * 3 + (i % 3)], 0));
  },

  invert([a, b, c, d, e, f, g, h, i]) {
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((value) => value / det);
  },

  /* ---------- Kamera ---------- */

  /* Brennweite in Bildpunkten, geschätzt aus der Verzerrung des Blatts. null, wenn die Kamera fast senkrecht schaut. */
  focalLength(matrix, width, height) {
    const [a, b, , d, e, , g, h] = this.centered(matrix, width, height);
    const [p, q] = [a * b + d * e, a * a + d * d - b * b - e * e];
    const [r, s] = [g * h, g * g - h * h];
    const focal = Math.sqrt(-(p * p + q * q) / (p * r + q * s));
    const longSide = Math.max(width, height);
    return focal > 0.55 * longSide && focal < 1.5 * longSide ? focal : null;
  },

  /* Bildmitte = 0, 0 */
  centered(matrix, width, height) {
    return this.multiply([1, 0, -width / 2, 0, 1, -height / 2, 0, 0, 1], matrix);
  },

  /* Kamera zu einer Homographie: Spalten für x, y, Höhe und Verschiebung, schon mit der Brennweite verrechnet */
  camera(matrix, width, height, focal) {
    const m = this.centered(matrix, width, height);
    const column = (i) => [m[i] / focal, m[i + 3] / focal, m[i + 6]];
    let [right, down, shift] = [column(0), column(1), column(2)];
    const size = (Math.hypot(...right) + Math.hypot(...down)) / 2 * Math.sign(shift[2]);
    [right, down, shift] = [right, down, shift].map((vector) => vector.map((value) => value / size));
    const up = [down[1] * right[2] - down[2] * right[1], down[2] * right[0] - down[0] * right[2], down[0] * right[1] - down[1] * right[0]];
    const toImage = ([x, y, z]) => [focal * x + z * width / 2, focal * y + z * height / 2, z];
    return { right: toImage(right), down: toImage(down), up: toImage(up), shift: toImage(shift) };
  },

  /* Punkt in mm, height = Höhe über dem Blatt → Bildpunkt. depth = Entfernung von der Kamera */
  project({ right, down, up, shift }, x, y, height = 0) {
    const [u, v, w] = [0, 1, 2].map((i) => right[i] * x + down[i] * y + up[i] * height + shift[i]);
    return { x: u / w, y: v / w, depth: w };
  },

  /* Homographie der Ebene, die um diese Höhe über dem Blatt liegt */
  planeAt({ right, down, up, shift }, height) {
    return [0, 1, 2].flatMap((i) => [right[i], down[i], up[i] * height + shift[i]]);
  },
};
