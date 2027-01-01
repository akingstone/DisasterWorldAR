/* Marker genau vermessen. Die Suche in detect.js findet bei schwachem Licht oft nur einen Teil der Marker.
   Weil die Druckblätter bekannt sind, genügen wenige davon: Track sagt voraus, wo die übrigen liegen müssen,
   sucht dort ihre Kanten auf Bruchteile eines Bildpunkts genau und prüft das Muster.
   Graubild = { data, width, height } mit einer Helligkeit je Bildpunkt. */
const Track = {

  probes: 12,           // Messstellen je Kante
  step: 0.25,           // Abstand der Messpunkte quer zur Kante in mm
  likeness: 0.65,       // so ähnlich muss das Muster sein (1 = gleich)

  gray({ data, width, height }) {
    const gray = new Uint8Array(width * height);
    for (let i = 0, k = 0; i < gray.length; i++, k += 4) gray[i] = (data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8;
    return { data: gray, width, height };
  },

  /* Helligkeit an einer Stelle zwischen den Bildpunkten. Der Mittelpunkt des ersten Bildpunkts liegt bei 0,5. */
  light(gray, x, y) {
    const { data, width, height } = gray;
    const u = Math.max(0, Math.min(width - 1.001, x - 0.5));
    const v = Math.max(0, Math.min(height - 1.001, y - 0.5));
    const k = Math.floor(v) * width + Math.floor(u);
    const du = u - Math.floor(u);
    const dv = v - Math.floor(v);
    return (data[k] * (1 - du) + data[k + 1] * du) * (1 - dv) + (data[k + width] * (1 - du) + data[k + width + 1] * du) * dv;
  },

  /* Ecken eines Markers in mm */
  square({ x, y, size }) {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => ({ x: x + dx * size / 2, y: y + dy * size / 2 }));
  },

  /* Alle Marker eines Blatts vermessen. toImage(x, y) = vorhergesagte Stelle im Bild, reach = so viele mm darf sie falsch sein.
     Ergebnis: [{ id, corners }], nur sicher erkannte Marker */
  measure(gray, toImage, sheet, reach) {
    return sheet.flatMap((place) => {
      const corners = this.settleOn(gray, this.square(place).map(({ x, y }) => toImage(x, y)), place, reach);
      return corners ? [{ id: place.id, errors: 0, corners }] : [];
    });
  },

  /* Ein Viereck auf die Kanten schieben und das Muster prüfen. Ergebnis: Ecken oder null */
  settleOn(gray, corners, { id, size }, reach) {
    const rough = this.fitSquare(gray, corners, size, reach);
    const fine = rough && this.fitSquare(gray, rough, size, 1.2);
    return fine && this.compare(gray, fine, id) > this.likeness ? fine : null;
  },

  /* Von wenigen gefundenen Markern zu allen: Die nächsten Nachbarn sagen voraus, wo die übrigen liegen.
     Weil das Papier gewölbt ist, wird um diese Stelle herum gesucht. time = höchstens so viele Millisekunden */
  grow(gray, markers, sheet, time = 120) {
    const found = new Map();
    for (const marker of markers) {
      const place = sheet.find(({ id }) => id === marker.id);
      const exact = place && !found.has(place.id) && this.settleOn(gray, marker.corners, place, 1.5);
      if (exact) found.set(place.id, { place, corners: exact });
    }
    const end = performance.now() + time;          // lieber später weitersuchen, als das Bild anzuhalten
    for (let isGrowing = found.size > 1; isGrowing && performance.now() < end;) {
      isGrowing = false;
      for (const place of sheet.filter(({ id }) => !found.has(id))) {
        if (performance.now() > end) break;
        const near = [...found.values()].sort((a, b) => Math.hypot(a.place.x - place.x, a.place.y - place.y) - Math.hypot(b.place.x - place.x, b.place.y - place.y));
        const exact = this.searchAround(gray, near.slice(0, 3), place) || (near.length > 3 && this.searchAround(gray, near, place));
        if (!exact) continue;
        found.set(place.id, { place, corners: exact });
        isGrowing = true;
      }
    }
    return [...found.values()].map(({ place, corners: list }) => ({ id: place.id, errors: 0, corners: list }));
  },

  searchAround(gray, near, place) {
    const matrix = Geometry.homography(near.flatMap((other) => this.square(other.place)), near.flatMap((other) => other.corners));
    for (const dy of [0, -5, 5, -10, 10, -15, 15, -20, 20]) for (const dx of [0, -5, 5]) {
      const guess = this.square({ x: place.x + dx, y: place.y + dy, size: place.size }).map(({ x, y }) => Geometry.transform(matrix, x, y));
      const exact = this.settleOn(gray, guess, place, 3.5);
      if (exact) return exact;
    }
    return null;
  },

  /* ---------- Schnelle Bewegung ---------- */

  tiny: 96,        // Breite des winzigen Bilds

  /* Winziges Bild: Mittelwerte aus Blöcken */
  shrink({ data, width, height }) {
    const block = Math.floor(width / this.tiny);
    const [w, h] = [Math.floor(width / block), Math.floor(height / block)];
    const small = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let v = 1; v < block; v += 3) for (let u = 1; u < block; u += 3) sum += data[(y * block + v) * width + x * block + u];
      small[y * w + x] = sum / Math.ceil((block - 1) / 3) ** 2;
    }
    return { data: small, width: w, height: h };
  },

  /* Um wie viele Bildpunkte hat sich das Bild seit dem letzten verschoben? */
  movement(before, after, width) {
    if (!before || before.width !== after.width || before.height !== after.height) return { x: 0, y: 0 };
    const { width: w, height: h } = after;
    const [old, now] = [before.data, after.data];
    const score = (dx, dy, gap = 2) => {
      let sum = 0;
      let count = 0;
      const [x0, x1, y1] = [Math.max(0, -dx), Math.min(w, w - dx), Math.min(h, h - dy)];
      for (let y = Math.max(0, -dy); y < y1; y += gap) for (let x = x0; x < x1; x += gap) {
        sum += Math.abs(old[y * w + x] - now[(y + dy) * w + x + dx]);
        count++;
      }
      return sum / count;
    };
    // Erst grob in Zweierschritten, dann rund um die beste Stelle genau
    let best = { x: 0, y: 0, value: score(0, 0, 3) };
    const look = (x, y, gap) => {
      const value = score(x, y, gap);
      if (value < best.value) best = { x, y, value };
    };
    for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) look(dx, dy, 3);
    const { x: cx, y: cy } = best;
    best.value = score(cx, cy);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) look(cx + dx, cy + dy, 2);
    const between = (a, b, c) => (a + c > 2 * b ? (a - c) / (2 * (a - 2 * b + c)) : 0);
    const { x, y, value } = best;
    return { x: (x + between(score(x - 1, y), value, score(x + 1, y))) * width / w, y: (y + between(score(x, y - 1), value, score(x, y + 1))) * width / w };
  },

  /* ---------- Kanten ---------- */

  /* Verschiebt ein Viereck auf die Kanten im Bild: außen weiß, innen schwarz. null, wenn eine Kante fehlt */
  fitSquare(gray, corners, size, reach) {
    const { width, height } = gray;
    if (corners.some(({ x, y }) => x < 2 || y < 2 || x > width - 2 || y > height - 2)) return null;
    const local = Geometry.homography(this.square({ x: 0, y: 0, size }), corners);
    const lines = [];
    for (let side = 0; side < 4; side++) {
      const points = [];
      for (let i = 0; i < this.probes; i++) {
        const along = (i / (this.probes - 1) - 0.5) * size * 0.84;
        const at = (out) => {
          const [x, y] = [[along, -size / 2 - out], [size / 2 + out, along], [along, size / 2 + out], [-size / 2 - out, along]][side];
          return Geometry.transform(local, x, y);
        };
        const far = reach + 2 * this.step;
        const edge = this.findEdge(gray, at(-far), at(far), Math.ceil(2 * far / this.step));
        if (edge) points.push(edge);
      }
      const line = this.fitLine(points);
      if (!line) return null;
      lines.push(line);
    }
    const found = [0, 1, 2, 3].map((i) => this.cross(lines[(i + 3) % 4], lines[i]));
    return found.every(({ x, y }) => x > 0 && y > 0 && x < width && y < height) ? found : null;
  },

  /* Äußerster deutlicher Wechsel von dunkel nach hell auf dem Weg von innen nach außen, in count Schritten gemessen. Weiter innen liegt schon das Muster. */
  findEdge(gray, inside, outside, count) {
    const [dx, dy] = [(outside.x - inside.x) / count, (outside.y - inside.y) / count];
    const lights = new Float32Array(count + 1);
    for (let i = 0; i <= count; i++) lights[i] = this.light(gray, inside.x + i * dx, inside.y + i * dy);
    const rise = (i) => lights[i + 2] + lights[i + 1] - lights[i - 1] - lights[i - 2];
    const last = count - 2;
    let most = 0;
    for (let i = 2; i <= last; i++) most = Math.max(most, rise(i));
    if (most < 16) return null;
    let best = last;
    while (rise(best) < most * 0.6) best--;
    while (best > 2 && rise(best - 1) > rise(best)) best--;
    if (best === 2 || best === last) return null;
    const [a, b, c] = [rise(best - 1), rise(best), rise(best + 1)];
    const at = best + (a + c < 2 * b ? (a - c) / (2 * (a - 2 * b + c)) : 0);
    return { x: inside.x + at * dx, y: inside.y + at * dy };
  },

  /* Gerade durch die meisten Punkte, Ausreißer zählen nicht. Ergebnis: { x, y, dx, dy } oder null */
  fitLine(points) {
    const long = points.length > 1 ? Math.hypot(points.at(-1).x - points[0].x, points.at(-1).y - points[0].y) : 0;
    const near = Math.max(0.5, long * 0.025);
    let best = [];
    for (let i = 0; i < points.length; i++) for (let j = i + 3; j < points.length; j++) {
      const [dx, dy] = [points[j].x - points[i].x, points[j].y - points[i].y];
      const length = Math.hypot(dx, dy);
      const isNear = ({ x, y }) => Math.abs((x - points[i].x) * dy - (y - points[i].y) * dx) < near * length;
      let count = 0;
      for (const point of points) if (isNear(point)) count++;
      if (count > best.length) best = points.filter(isNear);
    }
    if (best.length < this.probes * 0.6) return null;
    const mean = (key) => best.reduce((sum, point) => sum + point[key], 0) / best.length;
    const [x, y] = [mean("x"), mean("y")];
    const sum = (f) => best.reduce((total, point) => total + f(point.x - x, point.y - y), 0);
    const turn = Math.atan2(2 * sum((u, v) => u * v), sum((u, v) => u * u - v * v)) / 2;
    return { x, y, dx: Math.cos(turn), dy: Math.sin(turn) };
  },

  cross(a, b) {
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / (a.dx * b.dy - a.dy * b.dx);
    return { x: a.x + t * a.dx, y: a.y + t * a.dy };
  },

  /* Wie ähnlich ist das Bild dem Muster dieser Nummer? 1 = gleich, 0 = gar nicht */
  compare(gray, corners, id) { return this.similarity(this.pattern(id), this.readCells(gray, corners)); },

  /* Helligkeit der 8 × 8 Kästchen */
  readCells(gray, corners) {
    const local = Geometry.homography(this.square({ x: 4, y: 4, size: 8 }), corners);
    return Array.from({ length: 64 }, (_, i) => {
      const sum = [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]].reduce((total, [dx, dy]) => {
        const { x, y } = Geometry.transform(local, i % 8 + 0.5 + dx, Math.floor(i / 8) + 0.5 + dy);
        return total + this.light(gray, x, y);
      }, 0);
      return sum / 4;
    });
  },

  similarity(pattern, lights) {
    const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
    const [p, l] = [mean(pattern), mean(lights)];
    const sum = (f) => pattern.reduce((total, value, i) => total + f(value - p, lights[i] - l), 0);
    return sum((a, b) => a * b) / (Math.sqrt(sum((a) => a * a) * sum((_, b) => b * b)) || 1);
  },

  patterns: {},

  /* 8 × 8 Kästchen mit schwarzem Rand, 1 = weiß */
  pattern(id) {
    if (!this.patterns[id]) {
      const bits = BigInt(`0x${MarkerPlan.bits[id]}`).toString(2).padStart(36, "0");
      this.patterns[id] = Array.from({ length: 64 }, (_, i) => {
        const [column, row] = [i % 8 - 1, Math.floor(i / 8) - 1];
        return column < 0 || row < 0 || column > 5 || row > 5 ? 0 : Number(bits[row * 6 + column]);
      });
    }
    return this.patterns[id];
  },
};
