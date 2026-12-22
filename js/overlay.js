/* Zeichnet über das Kamerabild: Raster, Hindernisse, Weg und Roboter. */
const Overlay = {

  canvas: document.getElementById("overlay"),

  obstacleIcons: { truemmer: "🧱", geroell: "🪨", muell: "🗑️", plastik: "🧴", bruecke: "🌉" },
  terrainColors: { B: "#9a958e", W: "#7cb066", E: "#dcbb84", S: "#c3cad2", F: "#5ea6d8", M: "#3f7db5" },

  /* Die Zeichnung ist genauso groß wie das Bild darunter. */
  setSize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  },

  /* Fingerposition auf dem Bildschirm → Punkt im Bild */
  toImagePoint(event) {
    const box = this.canvas.getBoundingClientRect();
    const scale = Math.min(box.width / this.canvas.width, box.height / this.canvas.height);
    return {
      x: (event.clientX - box.left - (box.width - this.canvas.width * scale) / 2) / scale,
      y: (event.clientY - box.top - (box.height - this.canvas.height * scale) / 2) / scale,
    };
  },

  /* ---------- Alles neu zeichnen ----------
     corners = bisher angetippte Ecken, state = Spielzustand, selectedField = angetipptes Feld */
  draw({ corners, state, selectedField }) {
    const ctx = this.canvas.getContext("2d");
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!Board.isReady()) {
      corners.forEach((corner, i) => this.drawCorner(ctx, corner, i + 1));
      return;
    }
    this.drawGrid(ctx);
    if (selectedField) this.fillField(ctx, selectedField, "#ffd40088");
    for (const field of state.repaired) {
      this.fillField(ctx, field, "#1f7a3a99");
      this.drawIcon(ctx, field, this.obstacleIcons.bruecke);
    }
    for (const obstacle of state.obstacles) this.drawIcon(ctx, obstacle.at, this.obstacleIcons[obstacle.kind]);
    this.drawTrail(ctx, state.trail);
    this.drawRobot(ctx, state);
  },

  drawCorner(ctx, { x, y }, number) {
    ctx.fillStyle = "#ffd400";
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, 2 * Math.PI);
    ctx.fill();
    this.drawText(ctx, number, x, y, 22, "#000");
  },

  drawGrid(ctx) {
    const n = GameMap.size;
    ctx.strokeStyle = "#ffffffcc";
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      this.drawLine(ctx, [[i, 0], [i, n]]);
      this.drawLine(ctx, [[0, i], [n, i]]);
    }
  },

  drawTrail(ctx, trail) {
    ctx.strokeStyle = Heroes[0].color;
    ctx.lineWidth = 6;
    this.drawLine(ctx, trail.map((field) => this.center(field)));
  },

  /* Der Pfeil zeigt in Blickrichtung. Er wird auf dem Brett berechnet, damit er perspektivisch passt. */
  drawRobot(ctx, state) {
    const x = state.x + 0.5;
    const y = state.y + 0.5;
    const [dx, dy] = Engine.offsets[state.facing];
    const tip = Board.toImage(x + dx * 0.48, y + dy * 0.48);
    const left = Board.toImage(x + dy * 0.3, y - dx * 0.3);
    const right = Board.toImage(x - dy * 0.3, y + dx * 0.3);
    const middle = Board.toImage(x, y);
    const radius = this.fieldSize(x, y) * 0.3;

    ctx.fillStyle = Heroes[0].color;
    ctx.beginPath();
    for (const point of [tip, left, right]) ctx.lineTo(point.x, point.y);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(middle.x, middle.y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
    this.drawText(ctx, "🤖", middle.x, middle.y, radius * 1.2);
  },

  fillField(ctx, field, color) {
    const { x, y } = GameMap.toPosition(field);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [cornerX, cornerY] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) {
      const point = Board.toImage(cornerX, cornerY);
      ctx.lineTo(point.x, point.y);
    }
    ctx.fill();
  },

  drawIcon(ctx, field, icon) {
    const [x, y] = this.center(field);
    const point = Board.toImage(x, y);
    this.drawText(ctx, icon, point.x, point.y, this.fieldSize(x, y) * 0.6);
  },

  /* ---------- Hilfen ---------- */
  center(field) {
    const { x, y } = GameMap.toPosition(field);
    return [x + 0.5, y + 0.5];
  },

  /* Höhe eines Feldes im Bild: Weiter hinten sind die Felder kleiner. */
  fieldSize(x, y) {
    const top = Board.toImage(x, y - 0.5);
    const bottom = Board.toImage(x, y + 0.5);
    return Math.hypot(bottom.x - top.x, bottom.y - top.y);
  },

  drawLine(ctx, boardPoints) {
    ctx.beginPath();
    for (const [x, y] of boardPoints) {
      const point = Board.toImage(x, y);
      ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
  },

  drawText(ctx, text, x, y, size, color = "#fff") {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  },

  /* Ersatz für das Kamerabild: ein schräg gesehenes Brett in den Farben der Karte */
  drawTestBoard(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#6b5a48";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < GameMap.size; y++) {
      for (let x = 0; x < GameMap.size; x++) {
        this.fillField(ctx, GameMap.toField(x, y), this.terrainColors[GameMap.terrainAt(x, y)]);
      }
    }
  },
};
