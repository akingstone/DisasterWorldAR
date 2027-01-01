/* Würfel fotografieren: erst die Vorschau mit Hinweisen, dann das stehende Foto zum Prüfen.
   Die Vorschau merkt sich, was sie in der letzten Sekunde gelesen hat. Ein einzelnes unscharfes Bild schadet dann nicht. */
const Photo = {

  canvas: document.createElement("canvas"),     // das Foto
  result: null,        // gelesenes Raster, siehe Detect.readRaster
  program: [],
  keepFor: 1500,       // so viele Millisekunden gilt ein gelesener Würfel in der Vorschau

  raster: null,        // Vorschau: { hero, corners, camera } im aktuellen Bild
  matrix: null,
  seen: {},            // Vorschau: je Platz { code, time }, code null = unlesbar
  lastRead: 0,
  blur: 0,
  small: null,

  startPreview() { Object.assign(this, { raster: null, matrix: null, seen: {}, lastRead: 0, small: null }); },

  /* Vorschau: bei jedem Bild die Ecken verfolgen, ab und zu die Würfel lesen. Ergebnis: Text für die Bedienleiste */
  preview(pixels, gray, now) {
    const small = Track.shrink(gray);
    this.followCorners(gray, small);
    this.small = small;
    if (now - this.lastRead > (this.raster ? 350 : 150)) {
      this.read(pixels, gray, now);
      this.lastRead = performance.now();
    }
    for (const place of Object.keys(this.seen)) if (now - this.seen[place].time > this.keepFor) delete this.seen[place];
    return this.previewText();
  },

  followCorners(gray, small) {
    if (!this.raster) return;
    const { corners, marker: size } = Detect.raster;
    const sheet = corners.map(([x, y], corner) => ({ id: MarkerPlan.raster(this.raster.hero, corner), x, y, size }));
    for (const move of [() => ({ x: 0, y: 0 }), () => Track.movement(this.small, small, gray.width)]) {
      const { x: dx, y: dy } = move();
      const markers = Track.measure(gray, (x, y) => {
        const p = Geometry.transform(this.matrix, x, y);
        return { x: p.x + dx, y: p.y + dy };
      }, sheet, 4.5);
      const found = Detect.findSheet(markers, sheet, 3);
      if (!found) continue;
      this.matrix = found.matrix;
      this.raster = { ...this.raster, corners: found.count, camera: Detect.cameraFor(found.matrix, gray.width, gray.height) };
      return;
    }
    this.raster = null;
  },

  read(pixels, gray, now) {
    this.blur = (this.blur + 1) % 3;
    const raster = Detect.readRaster(Detect.markersIn(pixels, [2, 4, 7][this.blur]), gray.width, gray.height, gray, pixels);
    if (!raster) return;
    if (this.raster && this.raster.hero !== raster.hero) this.seen = {};
    this.raster = raster;
    this.matrix = raster.matrix;
    for (const { place, code } of raster.boxes) this.seen[place] = { code, time: now };
    for (const place of raster.unread) if (!this.seen[place] || !this.seen[place].code) this.seen[place] = { code: null, time: now };
  },

  previewText() {
    if (!this.raster) return "Haltet das iPad gerade über das Programmierraster. Alle vier Eck-Marker müssen im Bild sein.";
    if (this.raster.corners < 4) return "Ein Eck-Marker fehlt noch im Bild.";
    const dice = Object.values(this.seen);
    const unread = dice.filter(({ code }) => !code).length;
    return `Raster von ${Heroes[this.raster.hero].name} gefunden, ${dice.length - unread} Würfel gelesen${unread ? `, ${unread} noch nicht lesbar (rot)` : ""}. Ruhig halten und auf den weißen Knopf tippen.`;
  },

  /* image = Video oder geladenes Bild. Ergebnis: true, wenn ein Raster darauf ist */
  take(image, width, height, now) {
    Object.assign(this.canvas, { width, height });
    this.canvas.getContext("2d").drawImage(image, 0, 0, width, height);
    const pixels = Detect.pixels(this.canvas, width, height);
    const result = Detect.readRaster(Detect.markersThorough(pixels), width, height, Track.gray(pixels), pixels);
    if (result) this.fillFromPreview(result, now);
    this.result = result;
    this.program = result ? result.program : [];
    return Boolean(result);
  },

  /* Was auf dem Foto unlesbar ist, kann die Vorschau gerade eben gelesen haben */
  fillFromPreview(result, now) {
    if (!this.raster || this.raster.hero !== result.hero) return;
    result.unread = result.unread.filter((place) => {
      const before = this.seen[place];
      if (!before || !before.code || now - before.time > this.keepFor) return true;
      result.program[place] = result.slots[place] = before.code;
      result.boxes.push({ place, code: before.code });
      return false;
    });
  },

  text() {
    if (!this.result) return "Auf dem Foto ist kein Programmierraster zu erkennen. Alle vier Ecken müssen zu sehen sein. Versucht es noch einmal.";
    const name = Heroes[this.result.hero].name;
    if (this.program.length === 0) return `Das Raster von ${name} ist leer.`;
    const list = (places) => `${places.length === 1 ? "Platz" : "den Plätzen"} ${places.map((place) => place + 1).join(", ").replace(/, (\d+)$/, " und $1")}`;
    const { unread } = this.result;
    if (unread.length > 0) return `${name}: Auf ${list(unread)} liegt ein Würfel, den ich nicht lesen kann. Ist oben ein Marker? Tippt den roten Platz an oder macht das Foto noch einmal.`;
    const empty = this.program.flatMap((code, place) => (code ? [] : [place]));
    if (empty.length > 0) return `${name}: Auf ${list(empty)} fehlt ein Würfel. Legt die Würfel ohne Lücke und macht das Foto noch einmal.`;
    return `${name}: ${this.program.length} Würfel gelesen. Stimmt alles? Falsche Würfel antippen und ändern.`;
  },

  /* Gelb = Eck-Marker, grün = gelesener Würfel, rot = Würfel ohne lesbaren Marker. view = Ausschnitt { scale, x, y } */
  drawMarks(ctx, view, isPreview) {
    const raster = isPreview ? this.raster : this.result;
    if (!raster) return;
    const outline = (x, y, size, height, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (const corner of Track.square({ x, y, size })) {
        const p = Geometry.project(raster.camera, corner.x, corner.y, height);
        ctx.lineTo(p.x * view.scale + view.x, p.y * view.scale + view.y);
      }
      ctx.closePath();
      ctx.stroke();
    };
    ctx.lineWidth = 5;
    for (const [x, y] of Detect.raster.corners) outline(x, y, 22, 0, "#ffd400");
    const places = isPreview ? Object.entries(this.seen).map(([place, { code }]) => ({ place: Number(place), code }))
      : [...raster.boxes, ...raster.unread.map((place) => ({ place, code: null }))];
    for (const { place, code } of places) {
      const { x, y } = Detect.slotCenter(place);
      outline(x, y, 21, Detect.die.height, code ? "#39e07a" : "#ff4d3d");
    }
  },
};
