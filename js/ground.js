/* Alles, was flach auf dem Brett liegt: Weg, Blickrichtung, Baustellen und verbesserte Cluster.
   Gezeichnet wird das Brett von oben in mm. Die Perspektive macht der Browser (CSS-Eigenschaft transform). */
const Ground = {

  resolution: 6,        // Bildpunkte je mm
  canvas: document.getElementById("ground"),
  lastPicture: "",

  setUp(canvas) {
    canvas.width = Board.width * this.resolution;
    canvas.height = Board.height * this.resolution;
    canvas.style.width = `${Board.width}px`;
    canvas.style.height = `${Board.height}px`;
  },

  /* Legt eine Zeichnung (in mm) passend auf das Brett im Kamerabild. scale = Bildschirmpunkte je Bildpunkt der Kamera */
  place(canvas, scale) {
    canvas.style.visibility = Board.isVisible() ? "visible" : "hidden";
    if (!Board.isVisible()) return;
    const [a, b, c, d, e, f, g, h, i] = Board.matrix;
    const s = scale;
    canvas.style.transform = `matrix3d(${[a * s, d * s, 0, g, b * s, e * s, 0, h, 0, 0, 1, 0, c * s, f * s, 0, i].join(",")})`;
  },

  /* improved = [{ fields, state }], reveal = so weit ist die Verwandlung (0 bis 1) */
  draw(state, active, improved, reveal) {
    const picture = JSON.stringify([state, active, improved, reveal]);
    if (picture === this.lastPicture) return;            // nur neu zeichnen, wenn sich etwas geändert hat
    this.lastPicture = picture;
    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(this.resolution, 0, 0, this.resolution, 0, 0);
    ctx.clearRect(0, 0, Board.width, Board.height);
    for (const cluster of improved) this.drawImproved(ctx, cluster, reveal);
    if (state.status === "playing") {
      for (const field of this.openSites(state)) this.frame(ctx, field, "#ffd400", [3, 2]);
      this.drawGaze(ctx, state, state.robots[active]);
    }
    for (const robot of state.robots) this.drawTrail(ctx, robot);
  },

  /* Die neue Cluster-Karte erscheint in einem wachsenden Kreis */
  drawImproved(ctx, cluster, reveal) {
    const { x, y } = this.middle(cluster);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, reveal * 33, 0, 2 * Math.PI);
    ctx.clip();
    World.drawCluster(ctx, cluster);
    ctx.restore();
    if (reveal < 1) {
      ctx.strokeStyle = "#fff8c4";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, reveal * 33, 0, 2 * Math.PI);
      ctx.stroke();
    }
  },

  middle({ fields }) {
    const [a, b] = [Board.spot(fields[0]), Board.spot(fields[3])];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  },

  /* Hier ist noch etwas zu tun */
  openSites(state) {
    const markers = state.markers.filter((marker) => !marker.open || (marker.hit && marker.amount)).map(({ at }) => at);
    const targets = state.targets.filter(({ at, kind, amount }) => (state.delivered[`${at}:${kind}`] || 0) < (amount || 1)).map(({ at }) => at);
    const goals = Missions.byId(state.missionId).goals;
    return [...new Set([...markers, ...targets, ...(goals ? goals(state.robots.length) : [])])].filter((site) => !GameMap.isLine(site));
  },

  frame(ctx, field, color, dash = []) {
    const { x, y } = Board.spot(field);
    const half = Board.field / 2 - 0.4;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.strokeRect(x - half, y - half, 2 * half, 2 * half);
    ctx.setLineDash([]);
  },

  /* Das Feld vor dem Roboter ist gelb, dorthin wirken Prüfen und Bergen */
  drawGaze(ctx, state, robot) {
    const front = Engine.fieldInFront(robot);
    if (!front) return;
    const { x, y } = Board.spot(front);
    ctx.fillStyle = "#ffd40055";
    ctx.fillRect(x - Board.field / 2, y - Board.field / 2, Board.field, Board.field);
  },

  drawTrail(ctx, robot) {
    if (robot.trail.length < 2) return;
    ctx.beginPath();
    for (const field of robot.trail) {
      const { x, y } = Board.spot(field);
      ctx.lineTo(x, y);
    }
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.strokeStyle = "#ffffffcc";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = Heroes[robot.hero].color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  },
};
Ground.setUp(Ground.canvas);
