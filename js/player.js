/* Führt Programme vor. Es gibt zwei Arten (run.kind):
     trial  Prüfen: Der Roboter fährt nur zur Probe, am Spielstand ändert sich nichts. Beim ersten Fehler hält er an.
     real   Ausführen: Der Roboter fährt bis zur nächsten Aktion vor und wartet, bis die echte Figur nachgezogen ist.

   onChange({ title, lines, isBad }) wird nach jedem Schritt aufgerufen, damit die Seite neu zeichnet. */
const Player = {

  run: null,            // { kind, state, robot, mood }, mood = running, paused, waiting (auf die Spieler) oder over
  timer: null,
  times: { move: 700, action: 1700, other: 500 },      // Millisekunden je Befehl
  current: null,        // letzter Befehl: { index, size, ok }
  effect: null,         // kleine Animation zum letzten Befehl, siehe figures.js
  failedAt: null,       // hier hat ein Würfel nicht gewirkt
  then: null,           // so geht es nach „Erledigt, weiter“ weiter
  reveal: 0,            // Verwandlung der Karte nach einer geschafften Mission, 0 bis 1
  onChange() {},

  isBusy() { return this.run !== null && this.run.mood !== "over"; },
  isWaiting() { return this.then !== null; },

  reset() {
    this.clear();
    this.then = null;
    this.reveal = 0;
  },

  /* Roboter und Weg verschwinden, die echten Figuren bleiben stehen */
  clear() {
    clearTimeout(this.timer);
    Object.assign(this, { run: null, current: null, effect: null, failedAt: null });
  },

  tell(title, lines, isBad = false) { this.onChange({ title, lines: [].concat(lines).filter(Boolean), isBad }); },

  name() { return Table.name(this.run.state.robots[this.run.robot]); },

  /* ---------- Starten und anhalten ---------- */
  check(isStepwise = false) {
    if (this.isBusy()) return this.carryOn(isStepwise);
    const state = Engine.copy(Game.state);
    state.random ^= 0x5bd1e995;              // der 12-seitige Würfel soll beim Ausführen nicht schon bekannt sein
    if (this.begin("trial", state)) this.resume(isStepwise);
    return undefined;
  },

  play() {
    if (this.begin("real", Game.state)) this.resume();
  },

  resume(isStepwise = false) {
    this.run.mood = isStepwise ? "paused" : "running";
    this.next();
  },

  pause() {
    clearTimeout(this.timer);
    this.run.mood = "paused";
    this.tell("Pause", "Tippt auf „Weiter“, wenn ihr so weit seid.");
  },

  begin(kind, state) {
    this.clear();
    const program = Game.program();
    const gap = program.indexOf(null);
    if (gap >= 0) return this.refuse(`Auf Platz ${gap + 1} fehlt ein Würfel. Tippt den roten Platz an.`, gap);
    const problem = Engine.startTurn(state, Game.active, program);
    if (problem) return this.refuse(problem, this.placeIn(problem));
    this.run = { kind, state, robot: Game.active, mood: "running" };
    return true;
  },

  /* „Würfel 3: …“ → 2 */
  placeIn(problem) {
    const match = /^Würfel (\d+)/.exec(problem);
    return match ? Number(match[1]) - 1 : -1;
  },

  refuse(text, place = -1) {
    if (place >= 0) this.current = { index: place, size: 1, ok: false };
    this.tell("Das Programm läuft so noch nicht", text, true);
    return false;
  },

  /* ---------- Ein Befehl nach dem anderen ---------- */
  next() {
    const { run } = this;
    const { state, kind } = run;
    const robot = state.robots[run.robot];
    const { next, program } = state.turn;
    const key = this.actionAt(program, next);
    if (key && kind === "real" && !Table.isInPlace(robot)) return this.wait("Figur nachziehen", [], () => this.resume());
    if (key && kind === "trial" && this.isSurprise(state, robot, key)) return this.finishTrial(true);

    const site = key ? Actions.targetOf(state, robot, key) : null;
    const result = Engine.stepTurn(state);
    this.current = result;
    this.effect = this.effectFor(key, site, result, robot);
    this.failedAt = result.ok ? null : site || Engine.nextField(robot);
    if (kind === "trial") return this.afterTrialStep(result, robot, key);
    if (!result.ok) return this.wait(`Würfel ${this.diceText(result)} klappt nicht`, [result.msg], () => this.carryOn(), true);
    this.tell(`${Table.name(robot)} ${state.turn ? "ist unterwegs" : "ist fertig"}`, result.msg);
    this.timer = setTimeout(() => this.carryOn(), this.timeFor(result, key));
    return undefined;
  },

  timeFor(result, key) {
    return key ? this.times.action : Commands.type(result.code) === "move" ? this.times.move : this.times.other;
  },

  /* Weiter nach einem Befehl, auch nach „Pause“ */
  carryOn(isStepwise = false) {
    if (this.run.state.turn) return this.resume(isStepwise);
    return this.run.kind === "trial" ? this.finishTrial() : this.endTurn();
  },

  /* Ist der nächste Befehl eine Aktion? Dann ihr Name, sonst null. Auch das Prüfen in „Wenn“ zählt. */
  actionAt(program, index) {
    const type = Commands.type(program[index]);
    if (type === "action" || type === "build") return Commands.key(program[index]);
    const inside = Commands.key(program[index]) === "wenn" && program[index + 1];
    return inside && Commands.type(inside) === "action" ? Commands.key(inside) : null;
  },

  diceText({ index, size }) { return size > 1 ? `${index + 1} bis ${index + size}` : `${index + 1}`; },

  /* ---------- Prüfen ---------- */
  afterTrialStep(result, robot, key) {
    if (!result.ok) {
      this.run.mood = "over";
      return this.tell(`Schaut euch Würfel ${this.diceText(result)} an`, [result.msg, this.question(result, robot)], true);
    }
    this.tell(`Probe: Würfel ${this.diceText(result)}`, result.msg);
    if (this.run.mood === "running") this.timer = setTimeout(() => this.carryOn(), this.timeFor(result, key) * 0.8);
    return undefined;
  },

  /* Eine Frage, die beim Suchen hilft, ohne die Lösung zu verraten */
  question(result, robot) {
    const name = Table.name(robot);
    if (result.outage) return `Zählt nach: Welche Würfel von ${name} kosten Energie?`;
    if (Commands.type(result.code) === "move") return `Fahrt den Weg mit dem Finger nach: Wo steht ${name} jetzt, und wohin schaut die Figur?`;
    const isWrongPlace = /Direkt vor dem Roboter|nichts zu tun|gibt es das nicht|nicht gebraucht|nichts zu entdecken/.test(result.msg);
    return isWrongPlace ? "Der rote Rahmen zeigt, wo dieser Würfel wirkt. Ist das die richtige Stelle?" : "";
  },

  /* Was unter einem verdeckten Marker liegt oder der 12-seitige Würfel zeigt, verrät die Probe nicht */
  isSurprise(state, robot, key) {
    if (key === "scannen") return state.searches.some(({ at, done }) => at === robot.at && !done);
    return key === "pruefen" && state.markers.some((marker) => !marker.open && Engine.isFacing(robot, marker.at));
  },

  finishTrial(isSurprise = false) {
    const { state, robot: id } = this.run;
    const robot = state.robots[id];
    const done = Game.mission().tasks.filter((task) => state.tasks[task.id] && !Game.state.tasks[task.id]).map((task) => task.id);
    const isCloser = Progress.sum(state) > Progress.sum(Game.state);
    this.run.mood = "over";
    if (isSurprise) {
      return this.tell("Bis hierher passt alles", [`${Table.name(robot)} steht auf ${robot.at}. Was hier zum Vorschein kommt, seht ihr erst beim Ausführen.`]);
    }
    return this.tell("Das Programm läuft ohne Fehler durch", [
      `${Table.name(robot)} steht am Ende auf ${robot.at}.`,
      done.length ? `Geschafft wäre damit: Aufgabe ${Table.list(done)}.` : isCloser ? "Das bringt euch bei einer Aufgabe weiter." : "Eine Aufgabe ist damit noch nicht geschafft. War das so geplant?",
    ]);
  },

  /* ---------- Ausführen ---------- */

  /* Anhalten, bis die Spieler alles nachgestellt haben */
  wait(title, lines, then, isBad = false) {
    const chores = Table.chores(Game.state);
    if (chores.length + lines.length === 0) return then();
    if (this.run) this.run.mood = "waiting";
    this.then = then;
    return this.tell(title, [...lines, ...chores], isBad);
  },

  /* „Erledigt, weiter“ */
  confirm() {
    const { then } = this;
    this.then = null;
    this.failedAt = null;
    Table.settle(Game.state);
    then();
  },

  endTurn() {
    const name = this.name();
    this.wait(`${name} ist fertig`, [], () => this.turnIsOver());
  },

  /* Was kommt nach diesem Zug? */
  turnIsOver() {
    const { state } = Game;
    this.clear();
    if (state.status === "won") return this.tell("🎉 Mission geschafft!", [Game.mission().reward, ...this.cardTexts(), `Ihr bekommt ${Progress.pointText(Progress.points(state))} dazu.`]);
    if (state.status === "lost") return this.tell("Mitternacht!", "Die Mission ist verloren.", true);
    if (state.robots.length === 1) {
      // Mit nur einem Roboter fängt ein neuer Versuch von vorn an
      Game.restart();
      return this.wait("Noch nicht alles geschafft", ["Baut für den nächsten Versuch zurück:"], () => this.tell("Neuer Versuch", "Ändert euer Programm und prüft es noch einmal."));
    }
    const next = state.robots.find(({ moved }) => !moved);
    if (!next) return this.tell("Alle waren heute dran", "Beendet den Tag.");
    Game.active = next.id;
    return this.tell(`${Game.hero().name} ist dran`, Game.program().length ? "Das Programm ist schon da. Prüft es, bevor ihr es ausführt." : "Legt das Programm und fotografiert es.");
  },

  /* Welche Karten dreht man jetzt auf dem echten Brett um, welche nimmt man weg? */
  cardTexts() {
    return World.improvedBy(Game.mission()).map(({ fields, state }) => `${state === 3 ? "Nehmt die Karte weg" : "Dreht die Karte um"}: ${fields[0]} bis ${fields[3]}.`);
  },

  night() {
    const problem = Engine.apply(Game.state, { type: "endDay" });
    if (problem) return this.refuse(problem);
    this.clear();
    Game.active = 0;
    Game.programs = Game.programs.map(() => []);
    const { disaster, status, day } = Game.state;
    if (status === "lost") return this.wait("Mitternacht!", ["Die Mission ist verloren."], () => this.tell("Mitternacht!", "Die Mission ist verloren.", true), true);
    const lines = disaster ? [`${Disasters.byId(disaster.id).name}! ${Disasters.text(Game.state)}`] : [];
    return this.wait(`Tag ${day} beginnt`, lines, () => this.tell(`${Game.hero().name} ist dran`, "Legt das Programm und fotografiert es."));
  },

  /* ---------- Animation zum Befehl ---------- */
  effectFor(key, site, result, robot) {
    const at = site || robot.at;
    const make = (kind, icon) => ({ kind, icon, at, age: 0, robot: robot.id });
    if (!result.ok) return make(key ? "fail" : "bump", "✗");
    if (key === "bergen") return make("clear");
    if (key === "sammeln" || key === "retten") return make("take", this.icon(robot.load[robot.load.length - 1]));
    if (key === "abladen") return make("drop", Commands.info(result.code).side.icon);
    if (key === "pruefen" || key === "scannen") return make("look", key === "pruefen" ? "🔍" : "📡");
    return key ? make("build", Commands.info(result.code).side.icon) : null;
  },

  icon(kind) { return kind ? Things[kind].icon : ""; },
};

/* Was ist schon geschafft? */
const Progress = {

  /* [geschafft, gesamt] einer Aufgabe */
  of(task, state) {
    const count = (Game.entry.progress || {})[task.id];
    const [done, all] = count ? count(state) : [0, 1];
    return state.tasks[task.id] ? [all, all] : [Math.min(done, all), all];
  },

  sum(state) {
    return Game.mission().tasks.reduce((sum, task) => {
      const [done, all] = this.of(task, state);
      return sum + done / all;
    }, 0);
  },

  /* Ein Gruppenpunkt je geschaffter Aufgabe, wie in der Web-Fassung. Übungen zählen nicht. */
  points(state) { return Game.mission().chapter === 0 ? 0 : Object.values(state.tasks).filter(Boolean).length; },

  /* 3 → "3 Gruppenpunkte (2 + 1)", so werden sie auf der binären Leiste gedreht */
  pointText(points) {
    const parts = [128, 64, 32, 16, 8, 4, 2, 1].filter((value) => points & value);
    return `${points} ${points === 1 ? "Gruppenpunkt" : "Gruppenpunkte"}${parts.length > 1 ? ` (${parts.join(" + ")})` : ""}`;
  },
};
