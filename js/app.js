/* Ablauf der Seite. Die AR-Ansicht hat drei Zustände (mode):
     board  das Spielbrett mit dem Roboter
     live   Vorschau zum Fotografieren der Würfel
     check  das Foto steht, das gelesene Programm wird geprüft

   loop() läuft ständig. Jedes neue Kamerabild wird zuerst in frame festgehalten, dann werden die Marker gesucht, dann wird alles gezeichnet.
   So gehören Bild und Zeichnung immer zusammen, auch wenn sich das iPad bewegt. */

const $ = (id) => document.getElementById(id);

const App = {

  mode: "board",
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
    this.restartView();
    if (this.isTest) Board.pretend(1600, 1200);
    this.setMode("board");
    this.say(this.missionText());
    this.lastLoop = this.lastFrame = performance.now();
    this.lastTime = -1;
    requestAnimationFrame((now) => this.loop(now));
  },

  close() {
    this.isOpen = false;
    Player.stop();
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
      this.say(Camera.errorText(error), true);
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
    if (this.mode === "live") this.say(Photo.preview(pixels, gray, now));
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
    const { state, active } = Game;
    const isBoard = this.mode === "board";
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
    const improved = state.status === "won" ? World.improvedBy(Game.mission()) : [];
    if (improved.length > 0) Player.reveal = Math.min(1, Player.reveal + seconds / 2.5);
    Ground.show(state, active, improved, Player.reveal, view, this.isTest ? Game.mission() : null);
    Figures.draw(state, active, improved, Player.reveal, seconds, view);
  },

  /* ---------- Anzeige ---------- */
  setMode(mode) {
    this.mode = mode;
    document.querySelectorAll("[data-mode]").forEach((row) => { row.hidden = row.dataset.mode !== mode; });
    $("btnShoot").hidden = mode !== "live" || this.isTest;
    $("ground").hidden = mode !== "board";
    if (mode === "live") Photo.startPreview();
    if (mode !== "live") this.showInfo();
    this.redraw();
  },

  redraw() {
    const { state } = Game;
    const isBoard = this.mode === "board";
    const canEdit = isBoard ? Game.isFree() : true;
    ProgramView.draw(this.mode === "live" ? [] : isBoard ? Game.program() : Photo.program, isBoard ? Player.current : null, canEdit);
    this.drawRobots();
    const isOver = state.status !== "playing" && state.robots.length > 1;
    const isReady = Game.program().length > 0 && !isOver && (!Game.robot().moved || state.robots.length === 1);
    $("btnPlay").disabled = $("btnStep").disabled = Player.running || !isReady;
    $("btnPause").disabled = !Player.running;
    $("btnPhoto").disabled = $("btnExample").disabled = !Game.isFree() || isOver;
    $("btnNight").hidden = !(state.status === "playing" && state.robots.length > 1 && state.robots.every(({ moved }) => moved));
    $("tasks").replaceChildren(...Game.mission().tasks.map((task) => {
      const item = document.createElement("li");
      item.className = state.tasks[task.id] ? "done" : "";
      item.textContent = `${state.tasks[task.id] ? "✓" : "○"} ${Missions.text(task.text, state)}`;
      return item;
    }));
  },

  /* Bei mehreren Robotern: antippen, um das Programm zu sehen oder zu ändern */
  drawRobots() {
    const { robots, status } = Game.state;
    $("robots").replaceChildren(...(robots.length === 1 || this.mode !== "board" ? [] : robots.map((robot) => {
      const button = document.createElement("button");
      const count = Game.programs[robot.id].length;
      button.textContent = `${Game.hero(robot).name} · ${robot.moved ? "✓ gefahren" : count ? `${count} Würfel` : "noch kein Programm"} · ⚡${robot.energy}`;
      button.style.background = Game.hero(robot).color;
      button.setAttribute("aria-pressed", robot.id === Game.active);
      button.disabled = robot.moved || !Game.isFree() || status !== "playing";
      button.addEventListener("click", () => {
        Game.active = robot.id;
        Player.current = null;
        this.redraw();
      });
      return button;
    })));
  },

  say(text, isBad = false) {
    if ($("message").textContent !== text) $("message").textContent = text;
    $("message").classList.toggle("bad", isBad);
  },

  missionText() {
    const { story } = Game.mission();
    return `${story}${Game.state.robots.length > 1 ? ` ${Game.hero().name} beginnt.` : ""}`;
  },

  /* Ragt das Brett aus dem Bild, kann der Ausschnitt das Wackeln nicht ausgleichen */
  boardHint() {
    if (!Board.count) return "Kein Brett im Bild: Rand-Marker zeigen";
    const isCut = Board.corners.some(({ x, y }) => x < 0 || y < 0 || x > 1 || y > 1);
    return `${Board.count} von ${MarkerPlan.board.length} Brett-Markern${isCut ? " · Brett mehr in die Mitte nehmen" : ""}`;
  },

  /* Für die Tests am iPad: Wie gut erkennt die Kamera das Brett? */
  showInfo() {
    const { width, height } = this.frame;
    $("infoText").textContent = this.isTest ? "Test ohne Kamera"
      : `${this.mode !== "board" ? "Foto" : this.boardHint()} · Bild ${width} × ${height} · ${Math.round(this.searchTime)} ms`;
    $("btnShare").hidden = this.isTest;
  },

  /* ---------- Knöpfe ---------- */
  restartView() {
    Player.reset();
    Figures.reset();
    Ground.lastPicture = "";
  },

  reset() {
    Game.restart();
    this.restartView();
    this.say(this.missionText());
    this.redraw();
  },

  loadExample() {
    const program = Game.example();
    if (program.length === 0) return this.say(`${Game.hero().name} kann gerade nichts Sinnvolles tun. Nehmt zuerst einen anderen Roboter.`, true);
    this.usePrograms(Game.robot().hero, program);
  },

  usePrograms(hero, program) {
    const problem = Game.useProgram(hero, program);
    if (problem) return this.say(problem, true);
    Player.current = null;
    this.setMode("board");
    this.say(`Das Programm von ${Heroes[hero].name} ist bereit. Stellt das iPad vor das Brett und tippt auf „Ausführen“.`);
  },

  checkPhoto(image, width, height) {
    const isFound = Photo.take(image, width, height, performance.now());
    this.setMode("check");
    this.say(Photo.text(), !isFound || Photo.result.unread.length > 0);
    $("btnAccept").disabled = !isFound || Photo.program.length === 0;
  },

  backToBoard() {
    this.setMode("board");
    this.say(this.missionText());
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
    onClick("btnClose", () => this.close());
    onClick("btnPhoto", () => {
      this.setMode("live");
      if (this.isTest) this.say("Ohne Kamera könnt ihr hier ein Foto des Programmierrasters laden.");
    });
    onClick("btnBack", () => this.backToBoard());
    onClick("btnCancel", () => this.backToBoard());
    onClick("btnAgain", () => this.setMode("live"));
    onClick("btnShoot", () => this.checkPhoto(this.frame, this.frame.width, this.frame.height));
    onClick("btnAccept", () => this.usePrograms(Photo.result.hero, Photo.program));
    onClick("btnPlay", () => Player.play());
    onClick("btnStep", () => Player.step());
    onClick("btnPause", () => Player.pause());
    onClick("btnNight", () => Player.night());
    onClick("btnReset", () => this.reset());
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
      this.redraw();
    };
    Player.onChange = (text, isBad) => {
      this.say(text, isBad);
      this.redraw();
    };
  },
};

App.drawMissionList();
App.connect();
