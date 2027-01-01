/* Marker im Kamerabild finden (ArUco, mit der Bibliothek js-aruco2) und deuten.
   Welche Nummer was bedeutet, steht in druck/marker-plan.js, gemeinsam mit den Druckblättern. */
const Detect = {

  detector: new AR.Detector({ dictionaryName: MarkerPlan.dictionary, maxHammingDistance: 4 }),     // bis zu 3 falsche Kästchen je Marker
  canvas: document.createElement("canvas"),

  /* Maße des Programmierrasters in mm, wie in den Druckblättern */
  raster: { slot: 22, columns: 8, rows: 5, left: 60.5, top: 54, marker: 20, corners: [[16, 16], [281, 16], [16, 194], [281, 194]] },
  die: { height: 20, marker: 12, offset: [2.32, -2.16] },     // offset = Mitte des Markers, von der Mitte der Würfelseite aus gesehen

  /* Bildpunkte eines Bilds oder Videos in der gewünschten Größe */
  pixels(image, width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  },

  /* Alle Marker im Bild: [{ id, corners, errors }], Ecken im Uhrzeigersinn ab links oben im Marker.
     Wie AR.Detector.detect aus der Bibliothek, aber mit einstellbarer Unschärfe: blur = 2 (scharf) bis 7 (unscharf) */
  markersIn(pixels, blur) {
    const { detector } = this;
    CV.grayscale(pixels, detector.grey);
    CV.adaptiveThreshold(detector.grey, detector.thres, blur, 7);
    detector.contours = CV.findContours(detector.thres, detector.binary);
    const squares = detector.clockwiseCorners(detector.findCandidates(detector.contours, pixels.width * 0.01, 0.05, 6));
    return detector.findMarkers(detector.grey, detector.notTooNear(squares, 6), 49)
      .map(({ id, corners, hammingDistance }) => ({ id, errors: hammingDistance, corners: corners.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })) }));
  },

  /* Gründlicher, wenn eine Suche nicht reicht: mit mehreren Unschärfen. Jede Stelle kommt nur einmal vor. */
  markersThorough(pixels) {
    const all = [];
    for (const blur of [2, 4, 7]) {
      for (const marker of this.markersIn(pixels, blur)) {
        const [center, reach] = [this.center(marker), this.edge(marker) / 2];
        const same = all.findIndex((other) => Math.hypot(this.center(other).x - center.x, this.center(other).y - center.y) < reach);
        if (same < 0) all.push(marker);
        else if (marker.errors < all[same].errors) all[same] = marker;
      }
    }
    return all;
  },

  /* Marker-Nummer → Würfel: 9 → "2.4". Die andere Richtung steht in marker-plan.js. */
  dieCode(id) { return `${Math.floor(id / 6) + 1}.${id % 6 + 1}`; },

  center({ corners }) {
    return { x: corners.reduce((sum, { x }) => sum + x, 0) / 4, y: corners.reduce((sum, { y }) => sum + y, 0) / 4 };
  },

  edge({ corners }) { return Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y); },

  /* ---------- Blätter ---------- */

  /* Homographie eines Blatts aus seinen Markern. sheet = [{ id, x, y, size }] mit der Mitte in mm.
     Ein Marker, der gar nicht zu den anderen passt, wird weggelassen. */
  findSheet(markers, sheet, atLeast) {
    let pairs = markers.flatMap((marker) => {
      const place = sheet.find(({ id }) => id === marker.id);
      if (!place) return [];
      const half = place.size / 2;
      return [{ id: marker.id, from: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => ({ x: place.x + dx * half, y: place.y + dy * half })), to: marker.corners }];
    });
    while (pairs.length >= atLeast) {
      const matrix = Geometry.homography(pairs.flatMap(({ from }) => from), pairs.flatMap(({ to }) => to));
      const errors = pairs.map(({ from, to }) => Math.max(...from.map((point, i) => {
        const { x, y } = Geometry.transform(matrix, point.x, point.y);
        return Math.hypot(x - to[i].x, y - to[i].y);
      })) / this.edge({ corners: to }));
      const worst = Math.max(...errors);
      if (worst < 0.15) return { matrix, count: new Set(pairs.map(({ id }) => id)).size };
      pairs = pairs.filter((_, i) => errors[i] !== worst);
    }
    return null;
  },

  /* Kamera zu einem flachen Blatt. Die Brennweite hat das Spielbrett am genauesten gemessen (siehe pose.js). */
  cameraFor(matrix, width, height) {
    return Geometry.camera(matrix, width, height, Board.shape.known.focal * Math.max(width, height));
  },

  /* ---------- Programmierraster ----------
     markers = gefundene Marker, gray und pixels = dasselbe Bild in Grau und Farbe (ohne sie zählen nur die Marker).
     Ergebnis: null (kein Raster im Bild) oder
     { hero, corners: Zahl der Eck-Marker, slots: [Würfel wie "1.4" oder null je Platz], program, unread: [Plätze mit unlesbarem Würfel], boxes: gelesene Würfel, camera, matrix } */
  readRaster(markers, width, height, gray = null, pixels = null) {
    const { columns, rows } = this.raster;
    const found = this.findRaster(markers, gray);
    if (!found) return null;
    const camera = this.cameraFor(found.matrix, width, height);
    const places = this.placeDice(markers, camera);
    const unread = [];
    if (gray) {
      const isTaken = this.takenPlaces(pixels, camera);
      for (let place = 0; place < columns * rows; place++) {
        if (places[place] || !isTaken(place)) continue;
        places[place] = this.searchDie(gray, camera, place);
        if (!places[place]) unread.push(place);
      }
    }
    const slots = places.map((place) => place && place.code);
    const length = Math.max(slots.findLastIndex(Boolean), ...unread) + 1;
    return { hero: found.hero, corners: found.count, slots, program: slots.slice(0, length), unread, camera, matrix: found.matrix, boxes: places.filter(Boolean) };
  },

  /* Welches Raster ist es, und wo liegt es? Fehlt eine Ecke, wird sie gezielt gesucht. */
  findRaster(markers, gray) {
    const { corners, marker: size } = this.raster;
    const sheets = Heroes.map((_, hero) => ({ hero, sheet: corners.map(([x, y], corner) => ({ id: MarkerPlan.raster(hero, corner), x, y, size })) }));
    const count = ({ sheet }) => sheet.filter(({ id }) => markers.some((marker) => marker.id === id)).length;
    const { hero, sheet } = sheets.reduce((a, b) => (count(b) > count(a) ? b : a));
    const exact = gray && count({ sheet }) > 1 ? Track.grow(gray, markers, sheet) : [];
    const found = this.findSheet(exact.length > 2 ? exact : markers, sheet, 3);
    return found && { hero, ...found };
  },

  /* Gelesene Würfel auf ihre Plätze verteilen */
  placeDice(markers, camera) {
    const { slot, columns, rows, left, top } = this.raster;
    const toSheet = Geometry.invert(Geometry.planeAt(camera, this.die.height));      // Oberseiten liegen 2 cm über dem Blatt
    const places = Array(columns * rows).fill(null);
    for (const marker of markers.filter(({ id }) => id < 36)) {
      const spot = this.dieAt(marker, toSheet);
      if (!spot) continue;
      const [column, row] = [Math.floor((spot.x - left) / slot), Math.floor((spot.y - top) / slot)];
      if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
      const { x, y } = this.slotCenter(row * columns + column);
      const distance = Math.hypot(spot.x - x, spot.y - y);
      const place = row * columns + column;
      if (!places[place] || distance < places[place].distance) places[place] = { place, code: this.dieCode(marker.id), distance, corners: marker.corners };
    }
    return places;
  },

  slotCenter(place) {
    const { slot, columns, left, top } = this.raster;
    return { x: left + (place % columns + 0.5) * slot, y: top + (Math.floor(place / columns) + 0.5) * slot };
  },

  /* Liegt auf einem Platz ein Würfel? Würfel sind bunt, das Papier ist es nicht. Verglichen wird mit dem Papier rundherum, denn warmes Licht färbt alles.
     Ergebnis: Funktion place → true oder false */
  takenPlaces({ data, width, height }, camera) {
    const color = (x, y, up) => {
      const p = Geometry.project(camera, x, y, up);
      const [u, v] = [Math.round(p.x - 0.5), Math.round(p.y - 0.5)];
      if (u < 0 || v < 0 || u >= width || v >= height) return null;
      const k = (v * width + u) * 4;
      const sum = data[k] + data[k + 1] + data[k + 2] + 1;
      return [data[k] / sum, data[k + 1] / sum, data[k + 2] / sum];
    };
    const middle = (list) => [0, 1, 2].map((i) => list.map((c) => c[i]).sort((a, b) => a - b)[Math.floor(list.length / 2)]);
    const papers = [];
    for (let y = 60; y <= 170; y += 22) for (const x of [40, 250]) {
      const seen = [-4, 0, 4].map((dy) => color(x, y + dy, 0)).filter(Boolean);
      if (seen.length > 0) papers.push({ x, y, color: middle(seen) });
    }
    return (place) => {
      if (papers.length === 0) return false;
      const { x, y } = this.slotCenter(place);
      const [left, right] = [40, 250].map((side) => papers.filter((paper) => paper.x === side).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]);
      const [a, b] = [left || right, right || left];
      const paper = a.color.map((value, i) => value + (b.color[i] - value) * (x - 40) / 210);
      let [hits, all] = [0, 0];
      for (let dy = -7; dy <= 7; dy += 2) for (let dx = -7; dx <= 7; dx += 2) {
        const c = color(x + dx, y + dy, this.die.height);
        if (!c) continue;
        all++;
        if (Math.hypot(...c.map((value, i) => value / paper[i] - 1)) > this.colorful) hits++;
      }
      return all > 20 && hits > all * 0.3;
    };
  },

  colorful: 0.28,        // ab diesem Farbunterschied zum Papier

  /* Ein Würfel liegt da, aber sein Marker wurde nicht gefunden: in allen vier Richtungen gezielt suchen */
  searchDie(gray, camera, place) {
    const center = this.slotCenter(place);
    const size = 10.8;
    let best = null;
    for (const [sx, sy] of [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3], [-3, -3], [3, -3], [-3, 3], [3, 3]]) for (let quarter = 0; quarter < 4; quarter++) {
      const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][quarter];
      const [dx, dy] = this.die.offset;
      const guess = { x: center.x + sx + dx * cos - dy * sin, y: center.y + sy + dx * sin + dy * cos, size };
      const toImage = ({ x, y }) => Geometry.project(camera, x, y, this.die.height);
      const rough = Track.fitSquare(gray, Track.square(guess).map(toImage), size, 3);
      const corners = rough && Track.fitSquare(gray, rough, size, 1);
      if (!corners || !this.dieAt({ corners }, Geometry.invert(Geometry.planeAt(camera, this.die.height)))) continue;
      const cells = Track.readCells(gray, corners);
      const scores = Array.from({ length: 36 * 4 }, (_, i) => ({ id: Math.floor(i / 4), turn: i % 4, value: Track.similarity(this.turned(Math.floor(i / 4), i % 4), cells) })).sort((a, b) => b.value - a.value);
      const second = scores.find(({ id }) => id !== scores[0].id);
      if (scores[0].value > 0.75 && scores[0].value - second.value > 0.15 && (!best || scores[0].value > best.value)) {
        best = { place, code: this.dieCode(scores[0].id), distance: 0, value: scores[0].value, corners: corners.map((_, i) => corners[(i + scores[0].turn) % 4]) };
      }
      if (best && best.value > 0.9) return best;
    }
    return best;
  },

  /* Muster einer Nummer, um Viertel gedreht: Die linke obere Ecke liegt dann an Ecke turn */
  turned(id, turn) {
    const key = `${id}/${turn}`;
    if (!this.turnedPatterns[key]) {
      let cells = Track.pattern(id);
      for (let i = 0; i < turn; i++) cells = cells.map((_, k) => cells[(7 - k % 8) * 8 + Math.floor(k / 8)]);      // Vierteldrehung im Uhrzeigersinn
      this.turnedPatterns[key] = cells;
    }
    return this.turnedPatterns[key];
  },
  turnedPatterns: {},

  /* Mitte der Würfel-Oberseite in mm. null, wenn der Marker auf einer Seitenfläche sitzt: Dann passen Größe oder Form nicht. */
  dieAt(marker, toSheet) {
    const p = marker.corners.map(({ x, y }) => Geometry.transform(toSheet, x, y));
    const side = (i) => Math.hypot(p[(i + 1) % 4].x - p[i].x, p[(i + 1) % 4].y - p[i].y);
    const sides = [0, 1, 2, 3].map(side);
    const skew = Math.abs(Math.hypot(p[2].x - p[0].x, p[2].y - p[0].y) / Math.hypot(p[3].x - p[1].x, p[3].y - p[1].y) - 1);
    if (Math.min(...sides) < 8.5 || Math.max(...sides) > 15 || Math.max(...sides) / Math.min(...sides) > 1.3 || skew > 0.25) return null;
    const middle = this.center({ corners: p });
    const scale = 1 / this.die.marker;
    const [across, downward] = [[p[1].x - p[0].x, p[1].y - p[0].y], [p[3].x - p[0].x, p[3].y - p[0].y]];
    const [dx, dy] = this.die.offset;
    return { x: middle.x - (across[0] * dx + downward[0] * dy) * scale, y: middle.y - (across[1] * dx + downward[1] * dy) * scale };
  },
};
