/* Alles, was flach auf dem Brett liegt: Weg, Blickrichtung, Baustellen und verbesserte Cluster.
   Gezeichnet wird das Brett von oben in mm auf ein Blatt (flat). mesh.js legt das Blatt gewölbt und schräg ins Kamerabild. */
const Ground = {

  resolution: 6,        // Bildpunkte je mm
  flat: document.createElement("canvas"),
  lastPicture: "",

  setUp() { Mesh.setUp(document.getElementById("ground")); },

  /* view = Ausschnitt { scale, x, y }, scene = was zu sehen ist, siehe App.scene() */
  show(scene, view) {
    this.draw(scene);
    Mesh.draw(Board.camera, view);
  },

  draw(scene) {
    const picture = JSON.stringify([scene, Board.width, scene.cards && Math.round(this.pulse() * 12)]);
    if (picture === this.lastPicture) return;            // nur neu zeichnen, wenn sich etwas geändert hat
    this.lastPicture = picture;
    this.resolution = Math.min(6, 1800 / Board.width);
    Object.assign(this.flat, { width: Board.width * this.resolution, height: Board.height * this.resolution });
    const ctx = this.flat.getContext("2d");
    ctx.setTransform(this.resolution, 0, 0, this.resolution, 0, 0);
    if (scene.drawsBoard) World.drawBoard(ctx, Game.mission());
    for (const cluster of scene.cards || []) this.drawCard(ctx, cluster);
    for (const cluster of scene.improved || []) this.drawImproved(ctx, cluster, scene.reveal);
    if (scene.map) this.drawMapFrame(ctx);
    for (const field of scene.openSites || []) this.frame(ctx, field, "#ffd400", [3, 2]);
    if (scene.gaze) this.drawGaze(ctx, scene.gaze);
    if (scene.trail) this.drawTrail(ctx, scene.trail);
    for (const place of scene.places || []) this.drawPlace(ctx, place);
    if (scene.failedAt) this.frame(ctx, scene.failedAt, "#ff3b2f", [], 2.2);
    Mesh.load(this.flat);
  },

  /* Schwillt zwischen 0 und 1 auf und ab */
  pulse() { return 0.5 - 0.5 * Math.cos(performance.now() / 1000 * Math.PI); },

  /* So soll die Karte hier liegen: blendet sich langsam ein und aus, damit man sie mit der echten vergleichen kann */
  drawCard(ctx, cluster) {
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.65 * this.pulse();
    World.drawCluster(ctx, cluster);
    ctx.restore();
    const { x, y } = this.middle(cluster);
    const half = (Board.pitch + Board.field) / 2 + 0.6;
    ctx.strokeStyle = "#ffd400";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - half, y - half, 2 * half, 2 * half);
  },

  drawMapFrame(ctx) {
    ctx.strokeStyle = "#ffd400";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(Board.left, Board.top, GameMap.columns.length * Board.pitch, GameMap.rows * Board.pitch);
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

  /* Felder, auf denen noch etwas zu tun ist */
  openSites(state) {
    const markers = state.markers.filter((marker) => !marker.open || (marker.hit && marker.amount)).map(({ at }) => at);
    const targets = state.targets.filter(({ at, kind, amount }) => (state.delivered[`${at}:${kind}`] || 0) < (amount || 1)).map(({ at }) => at);
    const goals = Missions.byId(state.missionId).goals;
    return [...new Set([...markers, ...targets, ...(goals ? goals(state.robots.length) : [])])].filter((site) => !GameMap.isLine(site));
  },

  frame(ctx, site, color, dash = [], width = 1) {
    const { x, y } = Board.spot(site);
    const half = Board.field / 2 - 0.4;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.strokeRect(x - half, y - half, 2 * half, 2 * half);
    ctx.setLineDash([]);
  },

  /* Das Feld vor dem Roboter ist gelb, dorthin wirken Prüfen und Bergen */
  drawGaze(ctx, field) {
    const { x, y } = Board.spot(field);
    ctx.fillStyle = "#ffd40055";
    ctx.fillRect(x - Board.field / 2, y - Board.field / 2, Board.field, Board.field);
  },

  /* Hierher gehört die echte Figur: Rahmen und Pfeil in ihrer Farbe, der Pfeil zeigt die Blickrichtung */
  drawPlace(ctx, { at, facing, color }) {
    const { x, y } = Board.spot(at);
    const half = Board.field / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Engine.directions.indexOf(facing) * Math.PI / 2);          // Norden ist oben
    for (const [style, width] of [["#ffffff", 3.4], [color, 2]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.strokeRect(-half, -half, 2 * half, 2 * half);
    }
    ctx.beginPath();
    for (const [dx, dy] of [[-6, -half - 1], [0, -half - 8], [6, -half - 1]]) ctx.lineTo(dx, dy);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
Ground.setUp();
