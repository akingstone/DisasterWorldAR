/* Programm abspielen: Abspielen, Einzelschritt, Pause und Zurücksetzen.
   onChange(text) wird nach jedem Schritt aufgerufen, damit die Seite neu zeichnet. */
const Player = {

  mission: Missions.list[0],
  program: [],
  state: null,
  index: 0,
  running: false,
  timer: null,
  speed: 900,          // Millisekunden pro Befehl
  onChange() {},

  load(program) {
    this.program = program;
    this.reset();
  },

  reset() {
    this.stop();
    this.index = 0;
    this.state = Engine.createState(Rules.defaults);
    this.onChange(`${this.mission.title}: Der Roboter steht auf der Basis (${GameMap.start.at}).`);
  },

  isFinished() {
    return this.index >= this.program.length;
  },

  play() {
    if (this.isFinished()) this.reset();
    this.running = true;
    this.playNext();
  },

  pause() {
    this.stop();
    this.onChange("Pause.");
  },

  stop() {
    clearTimeout(this.timer);
    this.running = false;
  },

  playNext() {
    this.step();
    if (this.running) this.timer = setTimeout(() => this.playNext(), this.speed);
  },

  step() {
    if (this.isFinished()) this.reset();
    const code = this.program[this.index];
    const result = Engine.step(this.state, code, Rules.defaults);
    this.index++;
    let text = `${this.index}/${this.program.length} · ${code} ${Commands.info(code).side.label}: ${result.msg}`;
    if (this.isFinished()) {
      this.stop();
      text += ` ${this.resultText()}`;
    }
    this.onChange(text);
  },

  resultText() {
    const done = this.mission.check(this.state);
    return this.mission.tasks.every((task) => done[task.id])
      ? "Mission geschafft!"
      : "Noch nicht alle Aufgaben gelöst.";
  },
};
