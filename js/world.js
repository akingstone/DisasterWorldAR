/* Zeichnet Felder der Karte wie auf den gedruckten Cluster-Karten: 1 = kaputt, 2 = repariert, 3 = super grün.
   Farben und Zeichen kommen aus druck/kartenzustaende.js. Gezeichnet wird in mm. */
const World = {

  states: { ruined: 1, growing: 2, thriving: 3 },
  units: 36,       // Risse und Texte sind für ein Feld mit 36 Einheiten gemacht, wie in den Druckblättern

  /* Die Cluster, die durch diese Mission besser werden: [{ name, fields, state }] */
  improvedBy(mission) {
    const later = { ...mission, nr: mission.nr + 0.1 };
    return this.clusters()
      .map((cluster) => ({ ...cluster, before: GameMap.clusterState(cluster, mission), after: GameMap.clusterState(cluster, later) }))
      .filter(({ before, after }) => before !== after)
      .map(({ name, fields, after }) => ({ name, fields, state: this.states[after] }));
  },

  /* Alle Cluster mit ihren vier Feldern, das erste ist oben links */
  clusters() {
    const size = GameMap.clusterSize;
    const perRow = GameMap.columns.length / size;
    return GameMap.clusters.map((cluster, index) => {
      const [x, y] = [(index % perRow) * size, Math.floor(index / perRow) * size];
      return { ...cluster, fields: [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => GameMap.toField(x + dx, y + dy)) };
    });
  },

  /* Eine ganze Cluster-Karte, 4,5 × 4,5 cm */
  drawCluster(ctx, { fields, state }) {
    const { x, y } = Board.spot(fields[0]);
    const half = Board.field / 2;
    ctx.fillStyle = MapStates.colors[state].gap;
    ctx.fillRect(x - half, y - half, Board.pitch + Board.field, Board.pitch + Board.field);
    for (const field of fields) this.drawField(ctx, field, state);
  },

  drawField(ctx, field, state) {
    const { x, y } = GameMap.toPosition(field);
    const middle = Board.spot(field);
    const terrain = GameMap.terrainAt(x, y);
    const nr = y * GameMap.columns.length + x;
    const place = MapStates.placeAt(field, state);
    ctx.save();
    ctx.translate(middle.x - Board.field / 2, middle.y - Board.field / 2);
    ctx.scale(Board.field / this.units, Board.field / this.units);
    ctx.fillStyle = MapStates.colors[state][terrain];
    ctx.fillRect(0, 0, this.units, this.units);
    if (state === 1) this.drawDamage(ctx, terrain, nr);
    if (state === 3) this.drawLife(ctx, terrain, nr, Boolean(place));
    if (place) {
      this.write(ctx, place.icon, 18, 15, 14.5);
      this.write(ctx, place.name.length > 14 ? `${place.name.slice(0, 13)}…` : place.name, 18, 31.5, 4.2, "#222");
    } else this.write(ctx, GameMap.terrainNames[terrain], 18, 31.5, 4, "#333");
    this.write(ctx, field, 5, 4, 4.6, "#333");
    ctx.restore();
  },

  drawDamage(ctx, terrain, nr) {
    const isWater = "FM".includes(terrain);
    const shapes = isWater ? MapStates.slicks : MapStates.cracks;
    const path = new Path2D(shapes[nr % shapes.length]);
    ctx.save();
    ctx.translate(18, 18);
    ctx.scale(nr % 2 ? -1 : 1, Math.floor(nr / 2) % 2 ? -1 : 1);
    ctx.translate(-18, -18);
    ctx.fillStyle = "#4b574259";
    ctx.strokeStyle = "#4a4138bf";
    ctx.lineWidth = 0.55;
    if (isWater) ctx.fill(path);
    else ctx.stroke(path);
    ctx.restore();
  },

  drawLife(ctx, terrain, nr, hasPlace) {
    const life = MapStates.life[terrain];
    const spots = hasPlace ? [[31, 6, 7], [5, 22, 6], [31, 22, 6]] : [[25, 10, 10], [11, 15, 8], [25, 23, 8]];
    spots.forEach(([x, y, size], i) => this.write(ctx, life[(nr + i) % life.length], x, y, size));
  },

  write(ctx, text, x, y, size, color = "#000") {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 40, size / 40);           // sehr kleine Schriftgrößen rundet der Browser
    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  },

  /* Ersatz für das Kamerabild: das Brett zu Beginn dieser Mission */
  drawBoard(ctx, mission) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, Board.width, Board.height);
    for (const cluster of this.clusters()) this.drawCluster(ctx, { ...cluster, state: this.states[GameMap.clusterState(cluster, mission)] });
  },
};
