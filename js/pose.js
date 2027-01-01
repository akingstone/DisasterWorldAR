/* Lage eines Druckblatts vor der Kamera, aus vielen vermessenen Markern berechnet.
   Papier liegt nie ganz flach: Die Ränder heben sich einige Millimeter. Flach gerechnet säßen Figuren dann bis zu ein Feld daneben.
   Deshalb wird die Wölbung mitgerechnet. Sie ändert sich kaum, genau wie die Brennweite der Kamera, und wird mit der Zeit gelernt.

   Lage = { turn: Drehung (3 × 3), shift: Verschiebung in mm, focal: Brennweite ÷ lange Bildseite, bend: 4 Zahlen in mm } */
class Pose {

  constructor(sheetWidth, sheetHeight) {
    Object.assign(this, { sheetWidth, sheetHeight });
    this.forget();
  }

  forget() {
    this.known = { focal: 0.84, bend: [0, 0, 0, 0], times: 0 };
  }

  /* Anteile der Wölbung an einer Stelle: hochgebogene Seiten, ungleiche Seiten, Unterschied vorn/hinten, Verdrehung */
  shapes(x, y) {
    const [u, v] = [2 * x / this.sheetWidth - 1, 2 * y / this.sheetHeight - 1];
    return [u * u, u * u * u, u * u * v, u * v];
  }

  /* Erste Schätzung aus einer Homographie */
  fromMatrix(matrix, width, height) {
    const { focal, bend } = this.known;
    const pixels = focal * Math.max(width, height);
    const camera = Geometry.camera(matrix, width, height, pixels);
    const unit = ([x, y, z]) => [(x - z * width / 2) / pixels, (y - z * height / 2) / pixels, z];
    const [right, down] = [unit(camera.right), unit(camera.down)];
    const normal = (v) => v.map((value) => value / Math.hypot(...v));
    const a = normal(right);
    const along = a.reduce((sum, value, i) => sum + value * down[i], 0);
    const b = normal(down.map((value, i) => value - along * a[i]));
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return { turn: [0, 1, 2].flatMap((i) => [a[i], b[i], c[i]]), shift: unit(camera.shift), focal, bend: [...bend] };
  }

  /* Form für Geometry.project, mit der Wölbung als lift(x, y) */
  camera({ turn, shift, focal, bend }, width, height) {
    const pixels = focal * Math.max(width, height);
    const toImage = (x, y, z) => [pixels * x + z * width / 2, pixels * y + z * height / 2, z];
    const column = (i, sign = 1) => toImage(sign * turn[i], sign * turn[i + 3], sign * turn[i + 6]);
    return {
      right: column(0), down: column(1), up: column(2, -1), shift: toImage(...shift),
      lift: (x, y) => {
        const [a, b, c, d] = this.shapes(x, y);
        return a * bend[0] + b * bend[1] + c * bend[2] + d * bend[3];
      },
    };
  }

  /* Kleine Änderung: 3 Drehungen, 3 Verschiebungen, Brennweite, 4 Wölbungen */
  change(pose, step) {
    return {
      turn: Geometry.multiply(this.rotation(step[0], step[1], step[2]), pose.turn),
      shift: pose.shift.map((value, i) => value + step[3 + i]),
      focal: pose.focal * Math.exp(step[6]),
      bend: pose.bend.map((value, i) => value + step[7 + i]),
    };
  }

  rotation(x, y, z) {
    const angle = Math.hypot(x, y, z);
    if (angle < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const [a, b, c, s, k] = [x / angle, y / angle, z / angle, Math.sin(angle), 1 - Math.cos(angle)];
    return [1 - k * (b * b + c * c), k * a * b - s * c, k * a * c + s * b, k * a * b + s * c, 1 - k * (a * a + c * c), k * b * c - s * a, k * a * c - s * b, k * b * c + s * a, 1 - k * (a * a + b * b)];
  }

  /* Beste Lage zu Punktepaaren (kleinste Fehlerquadrate, in kleinen Schritten verbessert).
     from in mm, to in Bildpunkten. Ergebnis: { pose, error }, error = mittlerer Fehler im Verhältnis zur langen Bildseite */
  fit(start, from, to, width, height, rounds) {
    const unit = Math.max(width, height) / 1280;
    const { focal, bend, times } = this.known;
    const isNew = times < 5;
    // Was über Brennweite und Wölbung schon bekannt ist, zählt wie zusätzliche Messungen
    const steps = [0.001, 0.001, 0.001, 0.1, 0.1, 0.1, 0.001, 0.1, 0.1, 0.1, 0.1];
    const loose = isNew ? [0.1, 6, 3, 3, 3] : [0.01, 0.6, 0.6, 0.6, 0.6];
    const misses = (pose) => {
      const camera = this.camera(pose, width, height);
      const list = [];
      from.forEach(({ x, y }, i) => {
        const p = Geometry.project(camera, x, y);
        list.push((p.x - to[i].x) / unit, (p.y - to[i].y) / unit);
      });
      list.push(Math.log(pose.focal / focal) / loose[0]);
      pose.bend.forEach((value, i) => list.push((value - bend[i]) / loose[i + 1]));
      return list;
    };
    const total = (list) => list.reduce((sum, value) => sum + value * value, 0);
    let pose = start;
    let now = misses(pose);
    for (let round = 0, damping = 1e-3; round < rounds; round++) {
      const slopes = steps.map((size, k) => misses(this.change(pose, steps.map((_, i) => (i === k ? size : 0)))).map((value, i) => (value - now[i]) / size));
      const rows = slopes.map((a, r) => [...slopes.map((b, c) => a.reduce((sum, value, i) => sum + value * b[i], 0) * (r === c ? 1 + damping : 1)), -a.reduce((sum, value, i) => sum + value * now[i], 0)]);
      const next = this.change(pose, Geometry.solve(rows));
      const list = misses(next);
      if (!(total(list) < total(now))) {
        damping *= 30;
        continue;
      }
      const isDone = total(now) - total(list) < 1e-4 * total(now);
      [pose, now] = [next, list];
      if (isDone) break;
    }
    return { pose, error: Math.sqrt(total(now.slice(0, from.length * 2)) / from.length) / 1280 };
  }

  /* Brennweite und Wölbung merken, gemittelt über viele Bilder */
  learn({ focal, bend }) {
    const share = Math.max(0.02, 1 / (this.known.times + 1));
    const mix = (old, value) => old + (value - old) * share;
    this.known = { focal: mix(this.known.focal, focal), bend: this.known.bend.map((old, i) => mix(old, bend[i])), times: this.known.times + 1 };
  }

  /* Zwischen zwei Lagen: share = 0 alte, 1 neue */
  mix(old, pose, share) {
    if (share >= 1) return pose;
    const [a, b] = [pose.turn, old.turn];
    const d = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[3 * r] * b[3 * c] + a[3 * r + 1] * b[3 * c + 1] + a[3 * r + 2] * b[3 * c + 2]));      // kleine Drehung von alt nach neu
    return this.change(old, [
      (d[7] - d[5]) / 2 * share, (d[2] - d[6]) / 2 * share, (d[3] - d[1]) / 2 * share,
      ...pose.shift.map((value, i) => (value - old.shift[i]) * share), Math.log(pose.focal / old.focal) * share, ...pose.bend.map((value, i) => (value - old.bend[i]) * share),
    ]);
  }
}
