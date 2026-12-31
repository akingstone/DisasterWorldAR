/* Marker im Kamerabild finden (ArUco, mit der Bibliothek js-aruco2) und deuten.
   Welche Nummer was bedeutet, steht in druck/marker-plan.js, gemeinsam mit den Druckblättern. */
const Detect = {

  detector: new AR.Detector({ dictionaryName: MarkerPlan.dictionary, maxHammingDistance: 4 }),     // bis zu 3 falsche Kästchen je Marker
  canvas: document.createElement("canvas"),

  /* Maße des Programmierrasters in mm, wie in den Druckblättern */
  raster: { slot: 22, columns: 8, rows: 5, left: 60.5, top: 54, marker: 20, corners: [[16, 16], [281, 16], [16, 194], [281, 194]] },
  die: { height: 20, marker: 12, offset: [2.32, -2.16] },     // offset = Mitte des Markers, von der Mitte der Würfelseite aus gesehen
  focalRatio: 0.8,       // Brennweite ÷ lange Bildseite. Wird genauer, sobald die Kamera schräg auf ein Blatt schaut.

  /* Alle Marker im Bild: [{ id, corners }], Ecken im Uhrzeigersinn ab links oben im Marker.
     width = auf diese Breite wird das Bild zum Suchen verkleinert. */
  markers(image, imageWidth, imageHeight, width) {
    const scale = Math.min(1, width / imageWidth);
    this.canvas.width = Math.round(imageWidth * scale);
    this.canvas.height = Math.round(imageHeight * scale);
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, this.canvas.width, this.canvas.height);
    const found = this.detector.detect(ctx.getImageData(0, 0, this.canvas.width, this.canvas.height));
    return found.map(({ id, corners, hammingDistance }) => ({ id, errors: hammingDistance, corners: corners.map(({ x, y }) => ({ x: (x + 0.5) / scale, y: (y + 0.5) / scale })) }));
  },

  /* Gründlicher, für ein Foto: in mehreren Größen suchen. Große Bilder zeigen kleine Marker, kleine Bilder gleichen Unschärfe aus. */
  markersInPhoto(image, imageWidth, imageHeight) {
    const all = [];
    const widths = [2600, 1800, 1200].filter((width, i) => width <= imageWidth || i === 2);
    if (imageWidth < 2600) widths.unshift(imageWidth);
    for (const width of widths) {
      for (const marker of this.markers(image, imageWidth, imageHeight, width)) {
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

  findBoard(markers) {
    return this.findSheet(markers, MarkerPlan.board, 3);
  },

  /* Kamera zu einem Blatt. Die Brennweite ist bei jedem Bild gleich, deshalb wird sie mit der Zeit gemittelt. */
  cameraFor(matrix, width, height) {
    const longSide = Math.max(width, height);
    const focal = Geometry.focalLength(matrix, width, height);
    if (focal) this.focalRatio += (focal / longSide - this.focalRatio) * 0.1;
    return Geometry.camera(matrix, width, height, this.focalRatio * longSide);
  },

  /* ---------- Programmierraster ----------
     Ergebnis: null (kein Raster im Bild) oder
     { hero, corners: Zahl der Eck-Marker, slots: [Würfel wie "1.4" oder null je Platz], program, gaps: [leere Plätze vor dem letzten Würfel], boxes } */
  readRaster(markers, width, height) {
    const { slot, columns, rows, left, top, marker: size } = this.raster;
    const sheets = Heroes.map((_, hero) => ({ hero, sheet: this.raster.corners.map(([x, y], corner) => ({ id: MarkerPlan.raster(hero, corner), x, y, size })) }));
    const count = ({ sheet }) => sheet.filter(({ id }) => markers.some((marker) => marker.id === id)).length;
    const best = sheets.reduce((a, b) => (count(b) > count(a) ? b : a));
    const found = this.findSheet(markers, best.sheet, 3);
    if (!found) return null;

    const camera = this.cameraFor(found.matrix, width, height);
    const toSheet = Geometry.invert(Geometry.planeAt(camera, this.die.height));      // Oberseiten liegen 2 cm über dem Blatt
    const places = Array(columns * rows).fill(null);
    for (const marker of markers.filter(({ id }) => id < 36)) {
      const spot = this.dieAt(marker, toSheet);
      if (!spot) continue;
      const [column, row] = [Math.floor((spot.x - left) / slot), Math.floor((spot.y - top) / slot)];
      if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
      const distance = Math.hypot(spot.x - left - (column + 0.5) * slot, spot.y - top - (row + 0.5) * slot);
      const place = row * columns + column;
      if (!places[place] || distance < places[place].distance) places[place] = { code: this.dieCode(marker.id), distance, corners: marker.corners };
    }
    const slots = places.map((place) => place && place.code);
    const program = slots.slice(0, slots.findLastIndex(Boolean) + 1);
    return {
      hero: best.hero, corners: found.count, slots, program, camera,
      gaps: program.flatMap((code, i) => (code ? [] : [i])),
      boxes: places.filter(Boolean),
    };
  },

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
