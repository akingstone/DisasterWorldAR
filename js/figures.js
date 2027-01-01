/* Alles, was auf dem Brett steht: Roboter, Trümmer, Fabrik und Bäume, dazu schwebende Zeichen.
   Jeder Körper besteht aus Flächen mit Ecken in mm ([x, y, Höhe]). Weiter entfernte Flächen werden zuerst gezeichnet. */
const Figures = {

  canvas: document.getElementById("figures"),
  shown: [],           // je Roboter, wo er gerade zu sehen ist. Er gleitet zu seinem Feld.
  angles: { E: 0, S: 90, W: 180, N: 270 },
  obstacleColors: { truemmer: "#8d7f74", geroell: "#8a8f96", muell: "#6f8a5c" },

  reset() { this.shown = []; },

  /* seconds = Zeit seit dem letzten Bild, view = Ausschnitt { scale, x, y }: Bildpunkt der Kamera → Punkt der Zeichnung */
  draw(state, active, improved, reveal, seconds, view) {
    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.moveRobots(state, seconds, improved.flatMap(({ fields }) => fields));
    if (!Board.isVisible()) return;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const faces = [];
    const signs = [];
    for (const { at, kind } of state.obstacles) this.addRubble(faces, at, this.obstacleColors[kind]);
    for (const marker of state.markers) this.addMarkerSign(signs, marker);
    for (const cluster of improved) this.addNewWorld(faces, cluster, reveal);
    state.robots.forEach((robot) => this.addRobot(ctx, faces, signs, robot, robot.id === active && state.status === "playing"));

    for (const face of faces) this.look(face);
    faces.filter(({ visible }) => visible).sort((a, b) => b.depth - a.depth).forEach((face) => this.paint(ctx, face));
    for (const sign of signs.sort((a, b) => a.y - b.y)) this.drawSign(ctx, sign);
  },

  /* ---------- Flächen ---------- */

  look(face) {
    face.points = face.corners.map(([x, y, height]) => Geometry.project(Board.camera, x, y, height));
    face.depth = face.points.reduce((sum, { depth }) => sum + depth, 0) / face.points.length;
    const [a, b, c] = face.points;
    face.visible = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;       // sonst zeigt die Fläche von der Kamera weg
  },

  paint(ctx, { points, color, light }) {
    ctx.beginPath();
    for (const { x, y } of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = this.shade(color, light);
    ctx.lineWidth = 0.8;
    ctx.fill();
    ctx.stroke();
  },

  /* Farbe "#rrggbb" heller oder dunkler */
  shade(color, light) {
    const parts = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * light)));
    return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
  },

  /* Säule mit beliebigem Grundriss. outline = [[x, y], …] im Uhrzeigersinn, top = Verkleinerung nach oben (0 = Spitze) */
  addPrism(faces, outline, low, high, color, top = 1) {
    const middle = [0, 1].map((k) => outline.reduce((sum, point) => sum + point[k], 0) / outline.length);
    const roof = outline.map((point) => point.map((value, k) => middle[k] + (value - middle[k]) * top));
    outline.forEach((p, i) => {
      const next = (i + 1) % outline.length;
      const q = outline[next];
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const corners = [[...q, low], [...p, low], [...roof[i], high]];
      if (top > 0) corners.push([...roof[next], high]);
      faces.push({ corners, color, light: 0.8 + 0.2 * Math.cos(angle + 2.6) });       // Licht von links vorn
    });
    if (top > 0) faces.push({ corners: roof.map((point) => [...point, high]), color, light: 1.12 });
  },

  /* Kasten. Mitte (x, y), gedreht um (cx, cy) */
  addBox(faces, { x, y, length, width, low, high, color, turn = 0, cx = x, cy = y, top }) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const outline = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => {
      const [px, py] = [x + dx * length / 2 - cx, y + dy * width / 2 - cy];
      return [cx + px * cos - py * sin, cy + px * sin + py * cos];
    });
    this.addPrism(faces, outline, low, high, color, top);
  },

  /* ---------- Roboter ---------- */

  moveRobots(state, seconds, growing) {
    const share = 1 - Math.exp(-seconds * 7);
    for (const robot of state.robots) {
      const goal = this.goal(state, robot, growing.includes(robot.at));
      const now = this.shown[robot.id];
      if (!now) {
        this.shown[robot.id] = goal;
        continue;
      }
      now.x += (goal.x - now.x) * share;
      now.y += (goal.y - now.y) * share;
      now.size += (goal.size - now.size) * share;
      now.angle += (((goal.angle - now.angle) % 360 + 540) % 360 - 180) * share;       // immer der kürzere Weg
    }
  },

  /* Stehen mehrere Roboter auf einem Feld, rücken sie auseinander.
     Nach der Mission schauen sie nach vorn. Wo etwas aus dem Boden wächst, machen sie Platz (stepsAside). */
  goal(state, robot, stepsAside) {
    const { x, y } = Board.spot(robot.at);
    const here = state.robots.filter(({ at }) => at === robot.at);
    const turn = here.indexOf(robot) / here.length * 2 * Math.PI;
    const distance = here.length > 1 ? 5.5 : 0;
    const isWon = state.status === "won";
    return {
      x: x + Math.cos(turn) * distance + (stepsAside ? 13 : 0), y: y + Math.sin(turn) * distance + (stepsAside ? 3 : 0),
      angle: isWon ? this.angles.S : this.angles[robot.facing], size: here.length > 1 ? 0.7 : 1,
    };
  },

  addRobot(ctx, faces, signs, robot, isActive) {
    const { x, y, angle, size } = this.shown[robot.id];
    const hero = Heroes[robot.hero];
    const turn = angle / 180 * Math.PI;
    this.drawShadow(ctx, x, y, 8.5 * size, isActive);
    const part = (dx, dy, length, width, low, high, color, top) => this.addBox(faces, {
      x: x + dx * size, y: y + dy * size, length: length * size, width: width * size, low: low * size, high: high * size, color, turn, cx: x, cy: y, top,
    });
    for (const side of [-1, 1]) part(0, side * 5, 11, 2.6, 0, 4.5, "#30363c");                // Ketten
    part(0, 0, 9, 7.6, 1.5, 11, hero.color);                                                   // Rumpf
    part(4.8, 0, 0.7, 4.6, 4, 8.5, "#eef3f6");                                                 // Brustplatte
    part(0.5, 0, 7.4, 8.6, 12, 18.5, "#e9eef2");                                               // Kopf
    part(4.4, 0, 0.6, 7, 13.3, 17.3, "#1d2b36");                                               // Bildschirm im Gesicht
    for (const side of [-1, 1]) part(4.9, side * 1.8, 0.5, 1.5, 14.4, 16.4, "#7df3ff");        // Augen
    part(-1, 0, 0.9, 0.9, 18.5, 22, "#8b98a3");                                                // Antenne
    part(-1, 0, 2.2, 2.2, 22, 24, hero.color);
    if (robot.load.length > 0) signs.push(this.sign(x, y, 32 * size, robot.load.map((kind) => Things[kind].icon).join(""), 11));
  },

  /* Runder Schatten auf dem Brett, beim aktiven Roboter mit gelbem Ring */
  drawShadow(ctx, x, y, radius, isActive) {
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const turn = i / 12 * Math.PI;
      const point = Geometry.project(Board.camera, x + Math.cos(turn) * radius, y + Math.sin(turn) * radius);
      ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fillStyle = "#0000004d";
    ctx.fill();
    if (!isActive) return;
    ctx.strokeStyle = "#ffd400";
    ctx.lineWidth = 5;
    ctx.stroke();
  },

  /* ---------- Trümmer, Fabrik und Bäume ---------- */

  /* Brocken: [x, y, Breite, Höhe, Drehung] von der Feldmitte aus */
  rubble: [[-4, -3, 7, 6, 0.4], [4, -4, 6, 4, 1.1], [1, 3, 8, 7, 0.2], [-5, 4, 5, 3, 0.8], [6, 4, 4, 3, 0.5], [0, -6, 4, 3, 1.3]],

  addRubble(faces, field, color) {
    const { x, y } = Board.spot(field);
    this.rubble.forEach(([dx, dy, width, high, turn], i) => this.addBox(faces, {
      x: x + dx, y: y + dy, length: width, width: width * 0.75, low: 0, high, turn, top: 0.6, color: this.shade(color, i % 2 ? 1.15 : 0.9),
    }));
  },

  /* Was in einem verbesserten Cluster aus dem Boden wächst: Auf der Fabrik (A2) ein Gebäude, auf freien Ecken Bäume */
  addNewWorld(faces, cluster, reveal) {
    const grow = Math.max(0, reveal * 1.6 - 0.6);
    if (grow === 0) return;
    for (const field of cluster.fields) {
      const { x, y } = Board.spot(field);
      const place = MapStates.placeAt(field, cluster.state);
      if (place && place.name === "Fabrik") this.addFactory(faces, x, y - 3, grow);
      if ("FM".includes(GameMap.terrainAt(GameMap.toPosition(field).x, GameMap.toPosition(field).y))) continue;
      for (const [dx, dy, size] of [[8, -7.5, 1], [-8, 7, 0.8]]) this.addTree(faces, x + dx, y + dy, size * grow);
    }
  },

  addFactory(faces, x, y, grow) {
    this.addBox(faces, { x: x + 1, y, length: 13, width: 8, low: 0, high: 7 * grow, color: "#c96f4a" });
    this.addBox(faces, { x: x + 1, y, length: 14, width: 9, low: 7 * grow, high: 8 * grow, color: "#f2ede4" });
    for (const dx of [-3, 1]) this.addBox(faces, { x: x + dx, y: y - 1.5, length: 2, width: 2, low: 8 * grow, high: 16 * grow, color: "#8b98a3" });
    for (const dx of [-3, 1, 5]) this.addBox(faces, { x: x + dx, y: y + 4.2, length: 2, width: 0.4, low: 2.5 * grow, high: 5 * grow, color: "#ffe27a" });
  },

  addTree(faces, x, y, size) {
    const ring = (radius) => Array.from({ length: 7 }, (_, i) => [x + Math.cos(i / 3.5 * Math.PI) * radius, y + Math.sin(i / 3.5 * Math.PI) * radius]);
    this.addPrism(faces, ring(0.7 * size), 0, 3 * size, "#7a5638");
    this.addPrism(faces, ring(3.2 * size), 2.5 * size, 11 * size, "#3f9d4d", 0);
  },

  /* ---------- Schwebende Zeichen ---------- */

  sign(x, y, height, text, size, background = "#ffffffee") { return { x, y, height, text, size, background }; },

  /* Verdeckte Marker zeigen ein Fragezeichen, Störungen ein Zeichen, erledigte einen Haken */
  addMarkerSign(signs, marker) {
    const isDone = marker.open && (!marker.hit || !marker.amount);
    const { x, y } = Board.spot(marker.at);
    signs.push(this.sign(x + 6, y - 6, isDone ? 18 : 14, isDone ? "✓" : marker.open ? Findings[marker.kind].icon : "?", 9, isDone ? "#59c36a" : "#ffd400"));
  },

  drawSign(ctx, { x, y, height, text, size, background }) {
    const [foot, middle, edge] = [[0, 0], [height, 0], [height, size / 2]].map(([h, dx]) => Geometry.project(Board.camera, x + dx, y, h));
    const radius = Math.hypot(edge.x - middle.x, edge.y - middle.y);
    ctx.strokeStyle = "#ffffffb0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(middle.x, middle.y);
    ctx.stroke();
    ctx.fillStyle = background;
    ctx.beginPath();
    ctx.arc(middle.x, middle.y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#12232c";
    ctx.font = `bold ${radius * 1.2}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, middle.x, middle.y + radius * 0.06);
  },
};
