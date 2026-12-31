/* Würfel fotografieren: erst die Vorschau mit Hinweisen, dann das stehende Foto zum Prüfen. */
const Photo = {

  canvas: document.getElementById("photo"),
  marks: document.getElementById("photoMarks"),
  result: null,        // gelesenes Raster, siehe Detect.readRaster
  program: [],

  /* Vorschau: Was erkennt die Kamera gerade? Ergebnis: Text für die Bedienleiste */
  preview(video) {
    const [width, height] = [video.videoWidth, video.videoHeight];
    const markers = Detect.markers(video, width, height, 1600);
    const raster = Detect.readRaster(markers, width, height);
    this.drawMarks(width, height, markers, raster);
    if (!raster) return "Haltet das iPad gerade über das Programmierraster. Alle vier Eck-Marker müssen im Bild sein.";
    if (raster.corners < 4) return "Ein Eck-Marker fehlt noch im Bild.";
    return `Raster von ${Heroes[raster.hero].name} gefunden, ${raster.boxes.length} Würfel im Blick. Ruhig halten und auf den weißen Knopf tippen.`;
  },

  /* image = Video oder geladenes Bild. Ergebnis: true, wenn ein Raster darauf ist */
  take(image, width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.getContext("2d").drawImage(image, 0, 0, width, height);
    const markers = Detect.markersInPhoto(this.canvas, width, height);
    this.result = Detect.readRaster(markers, width, height);
    this.program = this.result ? this.result.program : [];
    this.drawMarks(width, height, markers, this.result);
    return Boolean(this.result);
  },

  text() {
    if (!this.result) return "Auf dem Foto ist kein Programmierraster zu erkennen. Alle vier Ecken müssen zu sehen sein. Versucht es noch einmal.";
    const name = Heroes[this.result.hero].name;
    if (this.program.length === 0) return `Das Raster von ${name} ist leer, oder die Würfel sind zu unscharf.`;
    const missing = this.program.filter((code) => !code).length;
    if (missing) return `${name}: ${missing} ${missing === 1 ? "Platz ist" : "Plätze sind"} leer oder nicht lesbar. Tippt die roten Plätze an oder macht das Foto noch einmal.`;
    return `${name}: ${this.program.length} Würfel gelesen. Stimmt alles? Falsche Würfel antippen und ändern.`;
  },

  /* Grün = gelesener Würfel, gelb = Eck-Marker */
  drawMarks(width, height, markers, raster) {
    this.marks.width = width;
    this.marks.height = height;
    const ctx = this.marks.getContext("2d");
    ctx.lineWidth = width / 300;
    const outline = (corners, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (const { x, y } of corners) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.stroke();
    };
    for (const marker of markers.filter(({ id }) => id >= 60 && id < 84)) outline(marker.corners, "#ffd400");
    for (const box of raster ? raster.boxes : []) outline(box.corners, "#39e07a");
  },
};
