/* Start im Projektordner: node --test
   Prüft die Mathematik der Kamera, das Lesen des Rasters und ob die Vorführ-Mission lösbar ist. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const files = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/src="(js\/[^"]+|lib\/[^"]+)"/g)].map((match) => match[1]);
const wanted = files.filter((file) => /shared|druck|lib|demo-mission|geometry|detect|board|game|world/.test(file));
const code = wanted.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
global.document = { createElement: () => ({}) };
const { Geometry, Detect, MarkerPlan, Board, Game, Engine, Commands, Heroes, ArMissions, Missions, World } = vm.runInThisContext(
  `(function () { ${code}\nreturn { Geometry, Detect, MarkerPlan, Board, Game, Engine, Commands, Heroes, ArMissions, Missions, World }; }).call({})`);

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
  const camera = Geometry.camera(tilted, width, height, Geometry.focalLength(tilted, width, height));
  const [ground, high] = [Geometry.project(camera, 150, 100), Geometry.project(camera, 150, 100, 20)];
  const flat = Geometry.transform(tilted, 150, 100);
  assert.ok(Math.hypot(ground.x - flat.x, ground.y - flat.y) < 1);
  assert.ok(high.y < ground.y - 20 && Math.abs(high.x - ground.x) < 5);
});

test("Brett wird auch mit einem falschen Marker gefunden", () => {
  const markers = MarkerPlan.board.map(({ id, x, y, size }) => ({ id, corners: square(x, y, size).map((p) => Geometry.transform(tilted, p.x, p.y)) }));
  markers[2].corners = square(300, 300, 40);
  const { matrix, count } = Detect.findBoard(markers);
  assert.strictEqual(count, 9);
  assert.ok(Math.abs(Geometry.transform(matrix, 100, 100).x - Geometry.transform(tilted, 100, 100).x) < 0.5);
});

test("Raster: gedrehte Würfel, Lücke und Figur werden richtig gelesen", () => {
  const camera = Geometry.camera(tilted, width, height, Geometry.focalLength(tilted, width, height));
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
