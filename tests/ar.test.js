/* Start im Projektordner: node --test
   Prüft die Mathematik der Kamera, das Lesen des Rasters und ob die Vorführ-Mission lösbar ist. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const files = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/src="(js\/[^"]+|lib\/[^"]+)"/g)].map((match) => match[1]);
const wanted = files.filter((file) => /shared|druck|lib|demo-mission|geometry|detect|pose|track|board|game|world|table|player/.test(file));
const code = wanted.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
global.document = { createElement: () => ({}) };
const { Geometry, Detect, Pose, Track, MarkerPlan, Board, Game, Engine, Commands, Heroes, ArMissions, Missions, World, BoardPlans, Table, Player, Progress, GameMap } = vm.runInThisContext(
  `(function () { ${code}\nreturn { Geometry, Detect, Pose, Track, MarkerPlan, Board, Game, Engine, Commands, Heroes, ArMissions, Missions, World, BoardPlans, Table, Player, Progress, GameMap }; }).call({})`);

const [width, height] = [1920, 1440];
/* Schräger Blick auf ein A4-Blatt */
const sheet = [[0, 0], [297, 0], [297, 210], [0, 210]].map(([x, y]) => ({ x, y }));
const tilted = Geometry.homography(sheet, [{ x: 494, y: 503 }, { x: 1426, y: 503 }, { x: 1667, y: 992 }, { x: 253, y: 992 }]);

const square = (x, y, size, turn = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => ({
  x: x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * size / 2, y: y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * size / 2 }));

test("Homographie trifft alle Ecken und lässt sich umkehren", () => {
  const p = Geometry.transform(tilted, 297, 210);
  assert.ok(Math.hypot(p.x - 1667, p.y - 992) < 1e-6);
  const back = Geometry.transform(Geometry.invert(tilted), p.x, p.y);
  assert.ok(Math.hypot(back.x - 297, back.y - 210) < 1e-6);
});

test("Höhe zeigt im Bild nach oben, Höhe 0 liegt auf dem Blatt", () => {
  const camera = Geometry.camera(tilted, width, height, 0.84 * width);
  const [ground, high] = [Geometry.project(camera, 150, 100), Geometry.project(camera, 150, 100, 20)];
  const flat = Geometry.transform(tilted, 150, 100);
  assert.ok(Math.hypot(ground.x - flat.x, ground.y - flat.y) < 1);
  assert.ok(high.y < ground.y - 20 && Math.abs(high.x - ground.x) < 5);
});

test("Ein Marker an der falschen Stelle wird weggelassen", () => {
  const markers = MarkerPlan.board.map(({ id, x, y, size }) => ({ id, corners: square(x, y, size).map((p) => Geometry.transform(tilted, p.x, p.y)) }));
  markers[2].corners = square(300, 300, 40);
  const { matrix, count } = Detect.findSheet(markers, MarkerPlan.board, 3);
  assert.strictEqual(count, 9);
  assert.ok(Math.abs(Geometry.transform(matrix, 100, 100).x - Geometry.transform(tilted, 100, 100).x) < 0.5);
});

/* Graubild eines gewölbten Bretts: weißes Blatt auf braunem Tisch, darauf die Marker. hidden = Nummern, die eine Hand verdeckt */
const picture = (pose, shape, hidden = [], [w, h] = [640, 480]) => {
  const camera = shape.camera(pose, w, h);
  const data = new Uint8Array(w * h).fill(120);
  const paint = (x, y, size, light) => {
    const steps = Math.ceil(size * 10);
    for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
      const p = Geometry.project(camera, x + (i + 0.5) / steps * size, y + (j + 0.5) / steps * size);
      const [u, v] = [Math.floor(p.x), Math.floor(p.y)];
      if (u >= 0 && v >= 0 && u < w && v < h) data[v * w + u] = light;
    }
  };
  for (let x = 0; x < 297; x += 27) for (let y = 0; y < 210; y += 27) paint(x, y, Math.min(27, 210 - y), 230);
  for (const { id, x, y, size } of MarkerPlan.board) {
    const cell = size / 8;
    Track.pattern(id).forEach((value, i) => paint(x - size / 2 + i % 8 * cell, y - size / 2 + Math.floor(i / 8) * cell, cell, hidden.includes(id) ? 120 : value ? 230 : 30));
  }
  return { data, width: w, height: h };
};

const curved = () => {
  const shape = new Pose(297, 210);
  const start = shape.fromMatrix(Geometry.homography(sheet, [[170, 120], [500, 125], [590, 380], [60, 370]].map(([x, y]) => ({ x, y }))), 640, 480);
  return { shape, pose: { ...start, bend: [5, 1, 1, 0] } };
};
const marker = (id, pose, shape) => {
  const camera = shape.camera(pose, 640, 480);
  return { id, corners: Track.square(MarkerPlan.board.find((place) => place.id === id)).map(({ x, y }) => Geometry.project(camera, x, y)) };
};
const offBy = (pose, shape, at = [[60, 60], [150, 105], [240, 160]]) => {
  const [truth, seen] = [shape.camera(pose, 640, 480), Board.shape.camera(Board.exact, 640, 480)];
  return Math.max(...at.map(([x, y]) => {
    const [a, b] = [Geometry.project(truth, x, y), Geometry.project(seen, x, y)];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }));
};

test("Gewölbtes Brett: Aus 3 gefundenen Markern werden alle 10, Felder sitzen genau", () => {
  const { shape, pose } = curved();
  Board.clear();
  Board.shape.forget();
  const seeds = [46, 47, 48].map((id) => marker(id, pose, shape));
  assert.ok(Board.update(picture(pose, shape), () => seeds, 0));
  assert.strictEqual(Board.count, 10);
  assert.ok(offBy(pose, shape) < 1.5, `${offBy(pose, shape)} Bildpunkte daneben`);
});

test("Das Brett wird ohne neue Suche verfolgt, auch ruckartig und mit verdeckten Markern", () => {
  const { shape, pose } = curved();
  const noSearch = () => assert.fail("hätte nicht neu suchen dürfen");
  const moved = { ...pose, shift: [pose.shift[0] - 25, pose.shift[1] + 15, pose.shift[2]] };
  assert.ok(Board.update(picture(moved, shape), noSearch, 40));
  assert.ok(Board.count >= 7, `nur ${Board.count} Marker`);
  assert.ok(Board.update(picture(moved, shape), noSearch, 60));
  assert.strictEqual(Board.count, 10);
  for (let i = 0; i < 8; i++) Board.update(picture(moved, shape), noSearch, 70);       // lernt die Wölbung genauer
  assert.ok(Board.update(picture(moved, shape, [46, 47, 48, 49, 44]), noSearch, 80));
  assert.strictEqual(Board.count, 5);
  assert.ok(offBy(moved, shape) < 2, `${offBy(moved, shape)} Bildpunkte daneben`);
});

test("Ist das Brett weg, verschwindet die Zeichnung erst nach kurzer Zeit", () => {
  const empty = { data: new Uint8Array(640 * 480).fill(120), width: 640, height: 480 };
  Board.show(640, 480);
  assert.strictEqual(Board.update(empty, () => [], 100), false);
  assert.ok(Board.isVisible());
  Board.update(empty, () => [], 5000);
  assert.ok(!Board.isVisible());
});

test("Raster: gedrehte Würfel, Lücke und Figur werden richtig gelesen", () => {
  const camera = Geometry.camera(tilted, width, height, 0.84 * width);
  const markers = Detect.raster.corners.map(([x, y], corner) => ({ id: MarkerPlan.raster(3, corner), corners: square(x, y, 20).map((p) => Geometry.transform(tilted, p.x, p.y)) }));
  const put = (code, place, quarter) => {
    const turn = quarter * Math.PI / 2 + 0.1;
    const [dx, dy] = Detect.die.offset;
    const [x, y] = [60.5 + (place % 8 + 0.5) * 22 + dx * Math.cos(turn) - dy * Math.sin(turn), 54 + (Math.floor(place / 8) + 0.5) * 22 + dx * Math.sin(turn) + dy * Math.cos(turn)];
    markers.push({ id: MarkerPlan.dice(code), corners: square(x, y, 10.8, turn).map((p) => Geometry.project(camera, p.x, p.y, 20)) });
  };
  put("1.4", 0, 0); put("2.3", 1, 1); put("3.5", 3, 2); put("6.6", 8, 3);
  const raster = Detect.readRaster(markers, width, height);
  assert.strictEqual(Heroes[raster.hero].name, "Ruslan");
  assert.deepStrictEqual(Array.from(raster.program), ["1.4", "2.3", null, "3.5", null, null, null, null, "6.6"]);
});

test("Marker-Nummern der Würfel passen in beide Richtungen", () => {
  for (const group of Commands.groups) group.sides.forEach((_, i) => {
    const code = `${group.id}.${i + 1}`;
    assert.strictEqual(Detect.dieCode(MarkerPlan.dice(code)), code);
  });
});

test("Das Beispiel löst die Kurzfassung mit jeder Figur, und A1 bis B2 wird besser", () => {
  Heroes.forEach((hero, nr) => {
    Game.entry = ArMissions.find(({ id }) => id === "demo");
    Game.start();
    assert.strictEqual(Game.useProgram(nr, Game.example()), null);
    assert.strictEqual(Engine.apply(Game.state, { type: "turn", robot: 0, program: Game.program() }), null);
    assert.strictEqual(Game.state.status, "won", hero.name);
  });
  assert.deepStrictEqual(Array.from(World.improvedBy(Game.mission())[0].fields), ["A1", "B1", "A2", "B2"]);
});

test("Mission 1: Die drei vorbereiteten Programme lösen sie, auch über „Beispiel laden“", () => {
  Game.entry = ArMissions[0];
  Game.start();
  for (const robot of [0, 1, 2]) {
    Game.active = robot;
    const program = Game.example();
    assert.deepStrictEqual(Array.from(program), Array.from(Commands.codes(Game.entry.examples[robot])));
    assert.strictEqual(Engine.apply(Game.state, { type: "turn", robot, program }), null);
  }
  assert.strictEqual(Game.state.status, "won");
  assert.strictEqual(Game.state.day, 1);
});

test("Alle angebotenen Missionen starten", () => {
  for (const entry of ArMissions) {
    Game.entry = entry;
    Game.start();
    assert.ok(Missions.byId(entry.id) && Game.state.status === "playing", entry.id);
  }
});

test("Farbiger Würfel ohne lesbaren Marker wird gemeldet, leere Plätze nicht", () => {
  Board.shape.forget();
  const [w, h] = [1280, 960];
  const flat = Geometry.homography(sheet, [[150, 120], [1130, 120], [1160, 830], [120, 830]].map(([x, y]) => ({ x, y })));
  const camera = Detect.cameraFor(flat, w, h);
  const pixels = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  for (let i = 0; i < pixels.data.length; i += 4) pixels.data.set([220, 190, 150, 255], i);      // Papier in warmem Licht
  const { x, y } = Detect.slotCenter(3);
  for (let dx = -10; dx <= 10; dx += 0.1) for (let dy = -10; dy <= 10; dy += 0.1) {
    const p = Geometry.project(camera, x + dx, y + dy, 20);
    pixels.data.set([50, 110, 45, 255], (Math.floor(p.y) * w + Math.floor(p.x)) * 4);
  }
  const markers = Detect.raster.corners.map(([cx, cy], corner) => ({ id: MarkerPlan.raster(2, corner), corners: square(cx, cy, 20).map((p) => Geometry.transform(flat, p.x, p.y)) }));
  const raster = Detect.readRaster(markers, w, h, Track.gray(pixels), pixels);
  assert.deepStrictEqual(Array.from(raster.unread), [3]);
  assert.deepStrictEqual(Array.from(raster.program), [null, null, null, null]);
});

/* ---------- Begleiter für den echten Tisch ---------- */

/* Spielt ein Programm ohne Wartezeit und merkt sich alles, was die App dabei sagt */
const watch = (action) => {
  const said = [];
  Player.onChange = (message) => said.push(message);
  const timeout = global.setTimeout;
  let waiting = null;
  global.setTimeout = (next) => { waiting = next; return 0; };
  action();
  for (let i = 0; i < 200 && (waiting || Player.isWaiting()); i++) {
    const next = waiting || (() => Player.confirm());
    waiting = null;
    next();
  }
  global.setTimeout = timeout;
  return said;
};
const begin = (id) => {
  Game.entry = ArMissions.find((entry) => entry.id === id);
  Game.start();
  Player.reset();
  Table.settle(Game.state);
};
const texts = (said) => said.flatMap(({ lines }) => Array.from(lines));

test("Aufbau von Mission 1 nennt alles, was auf den Tisch gehört", () => {
  begin("m01");
  const steps = Table.setupSteps(Game.state, true);
  assert.deepStrictEqual(Array.from(steps, ({ title }) => title), ["iPad aufstellen", "Cluster-Karten", "Hindernisse", "Material und Marker", "Figuren", "Energie", "Programmieren"]);
  const all = texts(steps).join(" ");
  for (const text of ["Legt die 14 Cluster-Karten", "C3 bis D4", "Trümmer auf A2", "Geröll auf D2", "Legt 2 Baumaterial auf C5", "Kim, Louis und Maisel auf C4, Blick nach Osten", "je 9 Energiesteine", "Bewegung, Aktion, Was und Bauen"]) assert.ok(all.includes(text), `${text} fehlt in: ${all}`);
});

test("Auf dem Klappbrett nennt der Aufbau auch die Ablagen", () => {
  begin("m01");
  Board.use(BoardPlans[1]);
  const steps = Table.setupSteps(Game.state, true);
  Board.use(BoardPlans[0]);
  assert.strictEqual(steps.length, 8);
  assert.strictEqual(steps[6].title, "Missionskarte");
  const all = texts(steps).join(" ");
  for (const text of ["links neben die Karte", "unten links zur Ladung", "rechts neben der Karte", "unten rechts"]) assert.ok(all.includes(text), text);
});

test("Alle angebotenen Missionen haben einen Aufbau", () => {
  for (const { id } of ArMissions) {
    begin(id);
    for (const { title, lines } of Table.setupSteps(Game.state, false)) assert.ok(title && lines.length > 0 && !lines.join("").includes("undefined"), id);
  }
});

test("Prüfen ändert nichts, Ausführen hält an, bis die Figur nachgezogen ist", () => {
  begin("m01");
  for (const robot of [0, 1, 2]) {
    Game.active = robot;
    Game.programs[robot] = Array.from(Commands.codes(Game.entry.examples[robot]));
    const before = JSON.stringify(Game.state);
    const trial = watch(() => Player.check());
    assert.strictEqual(trial[trial.length - 1].title, "Das Programm läuft ohne Fehler durch");
    assert.strictEqual(JSON.stringify(Game.state), before);
    const said = texts(watch(() => Player.play()));
    if (robot === 0) {
      assert.ok(said.includes("Zieht Kim auf A3, Blick nach Norden."), said.join("\n"));
      assert.ok(said.includes("Nehmt Trümmer von A2 weg."));
    }
    if (robot === 2) assert.ok(["A2", "Maisel"].every((from) => said.includes(`Nehmt 1 Baumaterial von ${from} weg, das ist jetzt verbaut.`)), said.join("\n"));
    assert.ok(!Table.chores(Game.state).length, "Tisch und Spielstand sind gleich");
  }
  assert.strictEqual(Game.state.status, "won");
  assert.strictEqual(Progress.pointText(Progress.points(Game.state)), "3 Gruppenpunkte (2 + 1)");
});

test("Ein Fehler nennt den Würfel, ohne dass etwas im Spiel passiert", () => {
  begin("m01");
  Game.programs[0] = Array.from(Commands.codes("vor vor um vor2 vor2 bergen material"));
  let said = watch(() => Player.check());
  assert.match(said[said.length - 1].title, /Würfel 6 bis 7/);
  assert.ok(said[said.length - 1].isBad);
  Game.programs[0] = Array.from(Commands.codes("vor bergen vor"));
  said = watch(() => Player.check());
  assert.strictEqual(Player.current.index, 1);
  assert.strictEqual(Game.state.turn, null);
});

test("Die Probe verrät nicht, was unter einem verdeckten Marker liegt", () => {
  begin("demo");
  Game.programs[0] = Array.from(Game.example());
  const said = watch(() => Player.check());
  assert.strictEqual(said[said.length - 1].title, "Bis hierher passt alles");
});

test("Mit einem Roboter wird nach einem Fehlversuch zurückgebaut", () => {
  begin("demo");
  Game.programs[0] = Array.from(Commands.codes("um vor2 rechts vor bergen material"));
  const said = texts(watch(() => Player.play()));
  assert.ok(said.includes("Legt Trümmer auf A2."), said.join("\n"));
  assert.ok(!Table.chores(Game.state).length);
});

test("Nach der Nacht stimmen Uhr und Energie", () => {
  begin("m01");
  for (const robot of [0, 1, 2]) {
    Game.active = robot;
    Game.programs[robot] = Array.from(Commands.codes("um"));
    watch(() => Player.play());
  }
  const said = texts(watch(() => Player.night()));
  assert.ok(said.includes("Stellt die Katastrophen-Uhr auf 3."), said.join("\n"));
  assert.ok(said.some((line) => line.startsWith("Gebt Kim, Louis und Maisel je")), said.join("\n"));
});

test("Das große Klappbrett wird an seinen Markern von selbst erkannt", () => {
  const plan = BoardPlans[1];
  const [w, h] = [1280, 960];
  const shape = new Pose(plan.width, plan.height);
  const flat = [[50, 30], [380, 30], [380, 250], [50, 250]].map(([x, y]) => ({ x, y }));
  const camera = shape.camera(shape.fromMatrix(Geometry.homography(flat, [{ x: 330, y: 250 }, { x: 950, y: 250 }, { x: 1110, y: 720 }, { x: 170, y: 720 }]), w, h), w, h);
  const markers = plan.markers.map(({ id, ...place }) => ({ id, corners: Track.square(place).map(({ x, y }) => Geometry.project(camera, x, y)) }));
  const { grow } = Track;
  Track.grow = (gray, found) => found;
  Board.clear();
  const found = Board.discover({ width: w, height: h }, () => markers);
  Track.grow = grow;
  assert.ok(found && Board.plan === plan && Board.width === 430);
  // Feld A1 beginnt bei mapLeft, mapTop
  assert.deepStrictEqual([Board.spot("A1").x - 10, Board.spot("A1").y - 10], [MarkerPlan.bigBoard.mapLeft, MarkerPlan.bigBoard.mapTop]);
  const { x, y } = Board.spot("C4");
  const [p, q] = [Geometry.project(Board.shape.camera(Board.exact, w, h), x, y), Geometry.project(camera, x, y)];
  assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1);
  Board.use(BoardPlans[0]);
  Board.clear();
});
