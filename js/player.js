/* Programm abspielen: Ausführen, Einzelschritt, Pause und Nacht.
   onChange(text, isBad) wird nach jedem Schritt aufgerufen, damit die Seite neu zeichnet. */
const Player = {

  running: false,
  timer: null,
  speed: 1100,          // Millisekunden pro Befehl
  current: null,        // letzter Befehl: { index, size, ok }
  reveal: 0,            // Verwandlung der Karte nach einer geschafften Mission, 0 bis 1
  onChange() {},

  reset() {
    this.stop();
    this.current = null;
    this.reveal = 0;
  },

  play() {
    if (!this.begin()) return;
    this.running = true;
    this.playNext();
  },

  playNext() {
    this.doStep();
    if (this.running) this.timer = setTimeout(() => this.playNext(), this.speed);
  },

  step() {
    if (this.begin()) this.doStep();
  },

  pause() {
    this.stop();
    this.onChange("Pause.");
  },

  stop() {
    clearTimeout(this.timer);
    this.running = false;
  },

  /* Startet einen Zug, wenn noch keiner läuft. Ergebnis: true, wenn es losgehen kann */
  begin() {
    clearTimeout(this.timer);
    if (Game.state.turn) return true;
    const program = Game.program();
    const gap = program.indexOf(null);
    if (gap >= 0) return this.refuse(`Auf Platz ${gap + 1} fehlt ein Würfel. Tippt den roten Platz an.`);
    // Mit nur einem Roboter fängt ein neuer Versuch von vorn an
    if (Game.state.robots.length === 1 && Game.hasStarted()) {
      Game.restart();
      this.reset();
    }
    const problem = Engine.startTurn(Game.state, Game.active, program);
    if (problem) return this.refuse(problem);
    this.current = null;
    return true;
  },

  refuse(text) {
    this.onChange(text, true);
    return false;
  },

  doStep() {
    const { state } = Game;
    const result = Engine.stepTurn(state);
    this.current = result;
    let text = result.msg;
    if (!state.turn) {
      this.stop();
      text += ` ${this.turnIsOver()}`;
    }
    this.onChange(text, !result.ok);
  },

  /* Was kommt nach diesem Zug? */
  turnIsOver() {
    const { state } = Game;
    if (state.status === "won") return `🎉 Mission geschafft! ${Game.mission().reward} ${this.cardText()}`;
    if (state.status === "lost") return "Mitternacht! Die Mission ist verloren.";
    if (state.robots.length === 1) return "Noch nicht alles geschafft. Ändert euer Programm und versucht es noch einmal.";
    const next = state.robots.find(({ moved }) => !moved);
    if (!next) return "Alle Roboter waren heute dran. Beendet den Tag.";
    Game.active = next.id;
    this.current = null;
    return `Jetzt ist ${Game.hero().name} dran.${Game.program().length ? " Das Programm liegt schon bereit." : ""}`;
  },

  /* Welche Karten dreht man jetzt auf dem echten Brett um, welche nimmt man weg? */
  cardText() {
    return World.improvedBy(Game.mission())
      .map(({ fields, state }) => `${state === 3 ? "Nehmt die Karte weg" : "Dreht die Karte um"}: ${fields[0]} bis ${fields[3]}.`).join(" ");
  },

  night() {
    const problem = Engine.apply(Game.state, { type: "endDay" });
    if (problem) return this.refuse(problem);
    this.current = null;
    Game.active = 0;
    Game.programs = Game.programs.map(() => []);
    const { disaster, clock, status, day, rules } = Game.state;
    this.onChange(status === "lost" ? "Mitternacht! Die Mission ist verloren."
      : `Tag ${day} beginnt.${rules.clockOn ? ` Die Uhr steht auf ${clock}.` : ""}${disaster ? ` ${Disasters.byId(disaster.id).name}! ${Disasters.text(Game.state)}` : ""}`);
    return true;
  },
};
