/* Die laufende Mission: Spielzustand und die Programme der Roboter. Die Regeln stehen in shared/engine.js. */
const Game = {

  entry: ArMissions[0],      // gewählte Mission, siehe demo-mission.js
  state: null,
  programs: [],              // je Roboter eine Liste wie ["1.5", "1.4", null], null = Platz ohne erkannten Würfel
  active: 0,

  start(robots = this.entry.robots) {
    this.state = Engine.createState({ missionId: this.entry.id, robots, seed: 1 + Math.floor(Math.random() * 1e9), rules: { ...Rules.defaults, ...this.entry.rules } });
    this.programs = robots.map(() => []);
    this.active = 0;
  },

  /* Von vorn, die Programme bleiben liegen */
  restart() {
    const { programs } = this;
    this.start(this.state.robots.map(({ hero }) => hero));
    this.programs = programs;
  },

  mission() { return Missions.byId(this.state.missionId); },
  robot() { return this.state.robots[this.active]; },
  hero(robot = this.robot()) { return Heroes[robot.hero]; },
  program() { return this.programs[this.active]; },
  hasStarted() { return this.state.turn !== null || this.state.day > 1 || this.state.robots.some(({ moved }) => moved); },
  isFree() { return this.state.turn === null; },

  /* Programm von einem fotografierten Raster. hero = zu dieser Figur gehört das Raster.
     Ergebnis: null oder ein Text, warum es nicht geht */
  useProgram(hero, program) {
    if (this.entry.anyHero && !this.state.robots.some((robot) => robot.hero === hero)) this.start([hero]);
    const robot = this.state.robots.find((one) => one.hero === hero);
    if (!robot) return `${Heroes[hero].name} spielt in dieser Mission nicht mit. Es spielen: ${this.state.robots.map((one) => this.hero(one).name).join(", ")}.`;
    if (robot.moved && this.state.robots.length > 1) return `${Heroes[hero].name} war heute schon dran.`;
    this.active = robot.id;
    this.programs[robot.id] = program.slice();
    return null;
  },

  /* Lösen die vorbereiteten Programme die Mission noch, wenn ab jetzt alle übrigen Roboter ihnen folgen? */
  examplesWork() {
    if (!this.entry.examples) return false;
    const trial = Engine.copy(this.state);
    for (const robot of this.state.robots.filter(({ moved }) => !moved)) {
      if (Engine.apply(trial, { type: "turn", robot: robot.id, program: Commands.codes(this.entry.examples[robot.id]) })) return false;
    }
    return trial.status === "won";
  },

  /* Ein Programm, das zur Mission passt: ein vorbereitetes Beispiel oder ein Lösungsvorschlag */
  example() {
    const { example } = this.mission();
    if (example) {
      if (this.hasStarted()) this.restart();
      return Commands.codes(example);
    }
    if (this.examplesWork()) return Commands.codes(this.entry.examples[this.active]);
    return Planner.suggest(Engine.copy(this.state), this.active);
  },
};
