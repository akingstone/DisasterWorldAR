/* Ablauf der Seite. Die AR-Ansicht hat vier Zustände (mode):
     setup  Hilfe beim Aufbau, Schritt für Schritt
     board  das Spielbrett: Programme prüfen und ausführen
     live   Vorschau zum Fotografieren der Würfel
     check  das Foto steht, das gelesene Programm wird geprüft

   loop() läuft ständig. Jedes neue Kamerabild wird zuerst in frame festgehalten, dann werden die Marker gesucht, dann wird alles gezeichnet.
   So gehören Bild und Zeichnung immer zusammen, auch wenn sich das iPad bewegt. */

const $ = (id) => document.getElementById(id);

const App = {

  mode: "setup",
  steps: [],              // Aufbau-Schritte, siehe table.js
  step: 0,
  isComparing: false,     // „Steht alles richtig?“: zeigt den Spielstand auf dem Brett
  isTest: false,          // ohne Kamera, mit gezeichnetem Brett
  isOpen: false,
  frame: document.createElement("canvas"),      // das aktuelle Kamerabild
  searchWidth: 1280,      // auf diese Breite wird es zum Suchen verkleinert
  lastLoop: 0,
  lastFrame: 0,           // wann kam das letzte Kamerabild?
  lastTime: -1,           // seine Zeit im Video
  lastSearch: 0,
  blur: 0,
  searchTime: 0,          // so lange dauert die Suche nach Markern

  /* ---------- Bildquelle ---------- */
  async startCamera() {
    $("btnCamera").disabled = true;
    $("cameraError").hidden = true;
    // Erst einblenden, dann starten: Safari spielt versteckte Videos nicht zuverlässig ab
    $("startPage").hidden = true;
    $("arPage").hidden = $("video").hidden = false;
    try {
      await Camera.start($("video"));
      this.isTest = false;
      this.open();
    } catch (error) {
      Camera.stop($("video"));
      $("arPage").hidden = true;
      $("startPage").hidden = false;
      $("cameraError").textContent = Camera.errorText(error);
      $("cameraError").hidden = false;
    }
    $("btnCamera").disabled = false;
  },

  startTest() {
    this.isTest = true;
    Object.assign(this.frame, { width: 1600, height: 1200 });
    const ctx = this.frame.getContext("2d");
    ctx.fillStyle = "#3a4a52";
    ctx.fillRect(0, 0, 1600, 1200);
    this.open();
  },

  open() {
    this.isOpen = true;
    $("startPage").hidden = true;
    $("arPage").hidden = false;
    $("video").hidden = this.isTest;
    Board.clear();
    View.reset();
    Game.start();
    if (this.isTest) Board.pretend(1600, 1200);
    this.startSetup();
    this.lastLoop = this.lastFrame = performance.now();
    this.lastTime = -1;
    requestAnimationFrame((now) => this.loop(now));
  },

  close() {
    this.isOpen = false;
    Player.reset();
    Camera.stop($("video"));
    $("arPage").hidden = true;
    $("startPage").hidden = false;
  },

  /* ---------- Jedes Bild ---------- */
  loop(now) {
    if (!this.isOpen) return;
    const seconds = Math.min(0.1, (now - this.lastLoop) / 1000);
    this.lastLoop = now;
    if (!this.isTest && this.mode !== "check") {
      if (this.grab(now)) this.search(now);
      else if (now - this.lastFrame > 2000) this.wakeCamera(now);
    }
    this.draw(seconds);
    requestAnimationFrame((time) => this.loop(time));
  },

  /* Neues Kamerabild festhalten. Ergebnis: false, wenn es noch keins gibt */
  grab(now) {
    const video = $("video");
    if (video.readyState < 2 || video.currentTime === this.lastTime) return false;
    this.lastTime = video.currentTime;
    const [width, height] = [video.videoWidth, video.videoHeight];
    if (this.frame.width !== width || this.frame.height !== height) {        // auch beim Drehen des iPads
      Object.assign(this.frame, { width, height });
      Board.clear();
      View.reset();
    }
    if (this.isBlack(video)) return false;
    this.frame.getContext("2d").drawImage(video, 0, 0, width, height);
    this.lastFrame = now;
    return true;
  },

  /* Macht die Kamera eine Pause, liefert sie schwarze Bilder. Dann bleibt das letzte gute stehen. */
  isBlack(video) {
    const ctx = this.tiny.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, 16, 12);
    return ctx.getImageData(0, 0, 16, 12).data.every((value, i) => i % 4 === 3 || value < 6);
  },
  tiny: Object.assign(document.createElement("canvas"), { width: 16, height: 12 }),

  /* Nach dem Teilen-Menü oder einem Anruf bleibt die Kamera manchmal stehen */
  async wakeCamera(now) {
    this.lastFrame = now;
    try {
      await Camera.wake($("video"));
    } catch (error) {
      this.say("Die Kamera steht", Camera.errorText(error), true);
    }
    if (!this.isOpen) Camera.stop($("video"));
  },

  /* Marker suchen */
  search(now) {
    const { width, height } = this.frame;
    const start = performance.now();
    const scale = Math.min(1, this.searchWidth / Math.max(width, height));
    const pixels = Detect.pixels(this.frame, Math.round(width * scale), Math.round(height * scale));
    const gray = Track.gray(pixels);
    if (this.mode === "live") this.say("Würfel fotografieren", Photo.preview(pixels, gray, now));
    else {
      Board.update(gray, () => this.searchMarkers(pixels, now), now);
      Board.show(width, height);
    }
    this.searchTime += (performance.now() - start - this.searchTime) * 0.1;
    this.showInfo();
  },

  /* Die gründliche Suche ist langsam. Ohne Brett im Bild läuft sie nur ab und zu, jedes Mal mit einer anderen Unschärfe. */
  searchMarkers(pixels, now) {
    if (now - this.lastSearch < 200) return [];
    this.lastSearch = now;
    this.blur = (this.blur + 1) % 3;
    return Detect.markersIn(pixels, [2, 4, 7][this.blur]);
  },

  draw(seconds) {
    const isBoard = this.showsBoard();
    const source = this.mode === "check" ? Photo.canvas : this.frame;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const screen = { width: Math.round($("stage").clientWidth * sharp), height: Math.round($("stage").clientHeight * sharp) };
    for (const canvas of [$("picture"), $("ground"), $("figures")]) {
      if (canvas.width !== screen.width || canvas.height !== screen.height) Object.assign(canvas, screen);
    }
    if (!source.width || !screen.width || !screen.height) return;
    View.update(source, screen, isBoard && Board.isVisible() ? Board.corners : null, !isBoard, seconds);
    const view = View.placement(screen);
    const ctx = $("picture").getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, screen.width, screen.height);
    ctx.drawImage(source, view.x, view.y, source.width * view.scale, source.height * view.scale);

    if (!isBoard) {
      const marks = $("figures").getContext("2d");
      marks.setTransform(1, 0, 0, 1, 0, 0);
      marks.clearRect(0, 0, screen.width, screen.height);
      const small = this.mode === "live" ? Math.max(source.width, source.height) / Math.min(this.searchWidth, Math.max(source.width, source.height)) : 1;       // die Vorschau rechnet im verkleinerten Bild
      if (this.mode === "check" || !this.isTest) Photo.drawMarks(marks, { ...view, scale: view.scale * small }, this.mode === "live");
      return;
    }
    const scene = this.scene();
    if (scene.improved && scene.improved.length > 0) Player.reveal = Math.min(1, Player.reveal + seconds / 2.5);
    if (Player.effect) Player.effect.age += seconds;
    Ground.show({ ...scene, effect: null }, view);
    Figures.draw(scene, seconds, view);
  },

  showsBoard() { return this.mode === "setup" || this.mode === "board"; },

  /* Was ist auf dem Brett zu sehen? Echte Figuren und Marker werden nur gezeichnet, wenn die App beim Aufbau oder
     Vergleichen zeigt, wo sie hingehören, und im Test ohne Kamera. */
  scene() {
    const { run } = Player;
    const scene = { drawsBoard: this.isTest };
    if (this.mode === "setup") {
      const { cards, obstacles, signs, robots, map } = this.steps[this.step];
      return { ...scene, cards, obstacles, signs, map, figures: robots, places: robots && [this.placeOf(robots[0])] };
    }
    const { state } = Game;
    const isWon = state.status === "won" && !run && !Player.isWaiting();
    if (this.isTest || this.isComparing) {
      const table = this.isComparing ? state : Table.state;
      Object.assign(scene, {
        figures: table.robots, obstacles: table.obstacles,
        signs: [...table.markers.map((marker) => Figures.markerSign(marker)), ...table.items.map(({ at, kind }) => ({ at, text: Things[kind].icon })), ...this.placedThings(table)],
        places: this.isComparing ? table.robots.map((robot) => this.placeOf(robot)) : [],
      });
    }
    if (isWon) return { ...scene, improved: World.improvedBy(Game.mission()), reveal: Player.reveal };
    if (state.status === "playing") scene.openSites = Ground.openSites(run ? run.state : state);
    if (!run) return scene;
    const robot = run.state.robots[run.robot];
    return {
      ...scene, trail: robot, gaze: Engine.fieldInFront(robot), failedAt: Player.failedAt, effect: Player.effect,
      driver: { ...robot, from: Table.state.robots[robot.id] },
      places: Player.isWaiting() && !Table.isInPlace(robot) ? [this.placeOf(robot)] : scene.places,
    };
  },

  placeOf({ at, facing, hero }) { return { at, facing, color: Heroes[hero].color }; },

  /* Abgeladenes Material, das noch nicht verbaut ist */
  placedThings({ placed }) {
    return Object.entries(placed).filter(([, robots]) => robots.length > 0).map(([key, robots]) => {
      const [at, kind] = key.split(":");
      return { at, text: `${robots.length > 1 ? robots.length : ""}${Things[kind].icon}` };
    });
  },

  /* ---------- Anzeige ---------- */
  setMode(mode) {
    this.mode = mode;
    document.querySelectorAll("[data-mode]").forEach((row) => { row.hidden = row.dataset.mode !== mode; });
    $("btnShoot").hidden = mode !== "live" || this.isTest;
    $("ground").hidden = !this.showsBoard();
    if (mode === "live") Photo.startPreview();
    else this.showInfo();
    this.redraw();
  },

  redraw() {
    const isBoard = this.mode === "board";
    const program = isBoard ? Game.program() : this.mode === "check" ? Photo.program : [];
    ProgramView.draw(program, isBoard ? Player.current : null, !isBoard || (!Player.isBusy() && !Player.isWaiting()));
    this.drawRobots();
    this.drawButtons();
    this.drawProgress();
  },

  /* Nur die Knöpfe zeigen, die gerade etwas bewirken */
  drawButtons() {
    const { state } = Game;
    const { run } = Player;
    const isWaiting = Player.isWaiting();
    const isFree = !isWaiting && !Player.isBusy();
    const isTrial = run !== null && run.kind === "trial";
    const isPaused = run !== null && run.mood === "paused";
    const isPlaying = state.status === "playing";
    const isNight = isPlaying && state.robots.length > 1 && state.robots.every(({ moved }) => moved);
    const canRun = isFree && isPlaying && !isNight && Game.program().length > 0;
    const show = {
      btnGo: isWaiting, btnPhoto: isFree && isPlaying && !isNight, btnPlay: canRun || (isPaused && !isTrial), btnCheck: canRun || (isPaused && isTrial),
      btnStep: canRun || (isPaused && isTrial), btnPause: run !== null && run.mood === "running", btnStop: isPaused && isTrial,
      btnNight: isFree && isNight, btnHint: isFree && isPlaying && !isNight, btnCompare: isFree || isWaiting, btnMore: isFree || isWaiting,
    };
    for (const [id, isShown] of Object.entries(show)) $(id).hidden = !isShown;
    $("btnPlay").textContent = $("btnCheck").textContent = "▶ Weiter";
    if (!isPaused) [$("btnPlay").textContent, $("btnCheck").textContent] = ["▶ Ausführen", "🔍 Prüfen"];
    $("btnCompare").setAttribute("aria-pressed", this.isComparing);
    $("btnSetupBack").disabled = this.step === 0;
  },

  /* Mission, Tag, Uhr, Punkte und Aufgaben auf einen Blick */
  drawProgress() {
    const { state } = Game;
    const mission = Game.mission();
    const facts = [`${Missions.label(mission)} · ${mission.title}`, `Tag ${state.day}`];
    if (state.rules.clockOn) facts.push(`🕐 ${state.clock} von ${Rules.midnight} Uhr`);
    if (mission.chapter > 0) facts.push(`⭐ ${Progress.pointText(Progress.points(state))}`);
    $("facts").replaceChildren(...facts.map((text) => Object.assign(document.createElement("span"), { textContent: text })));
    const now = mission.tasks.find((task) => !state.tasks[task.id]);
    $("tasks").replaceChildren(...mission.tasks.map((task) => {
      const [done, all] = Progress.of(task, state);
      const item = document.createElement("li");
      item.className = state.tasks[task.id] ? "done" : task === now ? "now" : "";
      item.textContent = `${state.tasks[task.id] ? "✓" : all > 1 ? `${done}/${all}` : "○"} ${Missions.text(task.text, state)}`;
      item.style.setProperty("--done", `${done / all * 100}%`);
      return item;
    }));
  },

  /* Bei mehreren Robotern: antippen, um das Programm zu sehen oder zu ändern */
  drawRobots() {
    const { robots, status } = Game.state;
    $("robots").replaceChildren(...(this.mode !== "board" ? [] : robots.map((robot) => {
      const button = document.createElement("button");
      const count = Game.programs[robot.id].length;
      button.textContent = `${Game.hero(robot).name} · ⚡${robot.energy} · ${robot.moved ? "✓ fertig" : count ? `${count} Würfel` : "kein Programm"}`;
      button.style.background = Game.hero(robot).color;
      button.setAttribute("aria-pressed", robot.id === Game.active);
      button.disabled = robot.moved || Player.isBusy() || Player.isWaiting() || status !== "playing";
      button.addEventListener("click", () => {
        Game.active = robot.id;
        Player.clear();
        this.redraw();
      });
      return button;
    })));
  },

  /* lines = ein Satz oder eine Liste von Sätzen */
  say(title, lines = [], isBad = false) {
    const texts = [].concat(lines).filter(Boolean);
    if ($("title").textContent === title && $("message").textContent === texts.join("")) return;
    $("title").textContent = title;
    $("title").classList.toggle("bad", isBad);
    $("message").replaceChildren(...texts.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
    $("message").scrollTop = 0;
  },

  sayMission() {
    const { robots } = Game.state;
    this.say(robots.length > 1 ? `${Game.hero().name} ist dran` : "Los geht’s", ["Legt das Programm aus Code-Würfeln und fotografiert es.", "„Prüfen“ zeigt euch, ob es läuft. Eure Figur bleibt dabei stehen."]);
  },

  /* Ragt das Brett aus dem Bild, kann der Ausschnitt das Wackeln nicht ausgleichen */
  boardHint() {
    if (!Board.count) return "Kein Brett im Bild: Rand-Marker zeigen";
    const isCut = Board.corners.some(({ x, y }) => x < 0 || y < 0 || x > 1 || y > 1);
    return `${Board.count} von ${Board.plan.markers.length} Brett-Markern${isCut ? " · Brett mehr in die Mitte nehmen" : ""}`;
  },

  /* Für die Tests am iPad: Wie gut erkennt die Kamera das Brett? */
  showInfo() {
    const { width, height } = this.frame;
    $("infoText").textContent = this.isTest ? "Test ohne Kamera"
      : `${this.showsBoard() ? this.boardHint() : "Foto"} · Bild ${width} × ${height} · ${Math.round(this.searchTime)} ms`;
    $("btnShare").hidden = this.isTest;
  },

  /* ---------- Knöpfe ---------- */

  /* Aufbau: Die Spieler stellen den Anfang der Mission auf den Tisch */
  startSetup() {
    Player.reset();
    Figures.reset();
    Ground.lastPicture = "";
    Table.settle(Game.state);
    Object.assign(this, { steps: Table.setupSteps(Game.state, !this.isTest), step: 0, isComparing: false });
    this.setMode("setup");
    this.showStep();
  },

  showStep() {
    const { title, lines } = this.steps[this.step];
    this.say(`Aufbau ${this.step + 1} von ${this.steps.length}: ${title}`, lines);
    this.drawButtons();
  },

  goToStep(step) {
    // Welches Brett daliegt, weiß die App erst, wenn die Kamera es gesehen hat
    this.steps = Table.setupSteps(Game.state, !this.isTest);
    if (step >= this.steps.length) return this.backToBoard();
    this.step = step;
    return this.showStep();
  },

  reset() {
    Game.restart();
    this.startSetup();
  },

  loadExample() {
    if (Player.isWaiting()) return this.closeMore();
    const program = Game.example();
    this.closeMore();
    if (program.length === 0) return this.say("Kein Beispiel", `${Game.hero().name} kann gerade nichts Sinnvolles tun. Nehmt zuerst einen anderen Roboter.`, true);
    Table.settle(Game.state);
    return this.usePrograms(Game.robot().hero, program);
  },

  closeMore() { $("moreDialog").close(); },

  /* Der Tipp aus der Missionskarte zur ersten offenen Aufgabe */
  showHint() {
    const task = Game.mission().tasks.find(({ id }) => !Game.state.tasks[id]);
    this.say(`Tipp zu Aufgabe ${task.id}`, [Missions.text(task.text, Game.state), task.hint || "Schaut euch die gelben Rahmen auf dem Brett an."]);
  },

  compare() {
    this.isComparing = !this.isComparing;
    this.redraw();
  },

  usePrograms(hero, program) {
    const before = Game.state;
    const problem = Game.useProgram(hero, program);
    if (problem) return this.say("Dieses Raster passt nicht", problem, true);
    if (Game.state !== before) Table.settle(Game.state);       // eine andere Figur spielt jetzt mit
    Player.clear();
    this.setMode("board");
    const { error } = program.includes(null) ? {} : Commands.parse(program);
    if (error) return Player.refuse(error, Player.placeIn(error));
    return this.say(`Das Programm von ${Heroes[hero].name} ist da`, ["Stellt das iPad wieder vor das Brett.", "Tippt auf „Prüfen“. Der Roboter fährt zur Probe, eure Figur bleibt stehen."]);
  },

  checkPhoto(image, width, height) {
    const isFound = Photo.take(image, width, height, performance.now());
    this.setMode("check");
    this.say(isFound ? "Stimmt das Programm?" : "Noch einmal", Photo.text(), !isFound || Photo.result.unread.length > 0);
    $("btnAccept").disabled = !isFound || Photo.program.length === 0;
  },

  backToBoard() {
    this.setMode("board");
    this.sayMission();
  },

  async loadPhoto(file) {
    if (!file) return;
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    this.checkPhoto(image, image.width, image.height);
  },

  /* Speichert, was die Kamera sieht, ohne Zeichnung. Auf dem iPad öffnet sich das Teilen-Menü. */
  shareTestImage() {
    const canvas = document.createElement("canvas");
    const source = this.mode === "check" ? Photo.canvas : this.frame;
    Object.assign(canvas, { width: source.width, height: source.height });
    canvas.getContext("2d").drawImage(source, 0, 0);
    canvas.toBlob(async (blob) => {
      const time = new Date().toTimeString().slice(0, 8).replaceAll(":", "-");
      const file = new File([blob], `DisasterWorld-Testbild-${time}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch { /* Teilen abgebrochen */ }
        return;
      }
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file.name });
      link.click();
      URL.revokeObjectURL(link.href);
    }, "image/jpeg", 0.95);
  },

  drawMissionList() {
    $("missionList").replaceChildren(...ArMissions.map((entry) => {
      const mission = Missions.byId(entry.id);
      const button = document.createElement("button");
      const title = document.createElement("strong");
      title.textContent = entry.id === "demo" ? mission.title : `${Missions.label(mission)} · ${mission.title}`;
      button.append(title, `${entry.robots.length === 1 ? "1 Roboter" : `${entry.robots.length} Roboter: ${entry.robots.map((nr) => Heroes[nr].name).join(", ")}`}`);
      button.setAttribute("aria-pressed", entry === Game.entry);
      button.addEventListener("click", () => {
        Game.entry = entry;
        this.drawMissionList();
      });
      return button;
    }));
  },

  connect() {
    const onClick = (id, action) => $(id).addEventListener("click", action);
    onClick("btnCamera", () => this.startCamera());
    onClick("btnTest", () => this.startTest());
    onClick("btnClose", () => {
      this.closeMore();
      this.close();
    });
    onClick("btnPhoto", () => {
      Player.clear();
      this.setMode("live");
      if (this.isTest) this.say("Foto laden", "Ohne Kamera könnt ihr hier ein Foto des Programmierrasters laden.");
    });
    onClick("btnBack", () => this.backToBoard());
    onClick("btnCancel", () => this.backToBoard());
    onClick("btnAgain", () => this.setMode("live"));
    onClick("btnShoot", () => this.checkPhoto(this.frame, this.frame.width, this.frame.height));
    onClick("btnAccept", () => this.usePrograms(Photo.result.hero, Photo.program));
    onClick("btnSetupNext", () => this.goToStep(this.step + 1));
    onClick("btnSetupBack", () => this.goToStep(this.step - 1));
    onClick("btnSetupSkip", () => this.goToStep(this.steps.length));
    onClick("btnGo", () => Player.confirm());
    onClick("btnCheck", () => Player.check());
    onClick("btnPlay", () => (Player.isBusy() ? Player.carryOn() : Player.play()));
    onClick("btnStep", () => Player.check(true));
    onClick("btnPause", () => Player.pause());
    onClick("btnStop", () => {
      Player.clear();
      this.backToBoard();
    });
    onClick("btnNight", () => Player.night());
    onClick("btnHint", () => this.showHint());
    onClick("btnCompare", () => this.compare());
    onClick("btnMore", () => $("moreDialog").showModal());
    onClick("btnMoreClose", () => this.closeMore());
    onClick("btnReset", () => {
      this.closeMore();
      this.reset();
    });
    onClick("btnExample", () => this.loadExample());
    onClick("btnShare", () => this.shareTestImage());
    $("photoFile").addEventListener("change", (event) => {
      this.loadPhoto(event.target.files[0]);
      event.target.value = "";
    });
    document.addEventListener("visibilitychange", () => {
      if (this.isOpen && !this.isTest && !document.hidden) this.wakeCamera(performance.now());
    });
    ProgramView.connect();
    ProgramView.onEdit = () => {
      $("btnAccept").disabled = Photo.program.length === 0;
      Player.clear();
      this.redraw();
    };
    Player.onChange = ({ title, lines, isBad }) => {
      this.say(title, lines, isBad);
      this.isComparing = false;
      this.redraw();
    };
  },
};

App.drawMissionList();
App.connect();
