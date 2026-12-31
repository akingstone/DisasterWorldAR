/* Ablauf der Seite. Die AR-Ansicht hat drei Zustände (mode):
     board  das Spielbrett mit dem Roboter
     live   Vorschau zum Fotografieren der Würfel
     check  das Foto steht, das gelesene Programm wird geprüft
   loop() läuft bei jedem Bild: Marker suchen, dann alles neu zeichnen. */

const $ = (id) => document.getElementById(id);

const App = {

  mode: "board",
  isTest: false,          // ohne Kamera, mit gezeichnetem Brett
  size: { width: 0, height: 0 },      // Bildpunkte der Kamera
  scale: 1,               // Bildschirmpunkte je Bildpunkt der Kamera, ohne Zoom
  zoom: null,             // Ausschnitt mit dem Brett: { factor, x, y }, siehe zoomToBoard
  isOpen: false,
  lastFrame: 0,
  lastSearch: 0,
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
      this.open($("video").videoWidth, $("video").videoHeight);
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
    this.open(1600, 1200);
  },

  open(width, height) {
    this.size = { width, height };
    this.isOpen = true;
    $("startPage").hidden = true;
    $("arPage").hidden = false;
    $("video").hidden = this.isTest;
    $("testBoard").hidden = !this.isTest;
    Board.clear();
    this.lastPlace = "";
    Game.start();
    this.restartView();
    if (this.isTest) this.prepareTestBoard();
    this.setMode("board");
    this.say(this.missionText());
    this.lastFrame = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  },

  close() {
    this.isOpen = false;
    Player.stop();
    Camera.stop($("video"));
    $("arPage").hidden = true;
    $("startPage").hidden = false;
  },

  /* Ohne Kamera: ein gezeichnetes Brett, schräg gesehen */
  prepareTestBoard() {
    Ground.setUp($("testBoard"));
    const ctx = $("testBoard").getContext("2d");
    ctx.scale(Ground.resolution, Ground.resolution);
    World.drawBoard(ctx, Game.mission());
    Board.corners = [{ x: 420, y: 190 }, { x: 1180, y: 190 }, { x: 1530, y: 1060 }, { x: 70, y: 1060 }];
    Board.matrix = Geometry.homography([{ x: 0, y: 0 }, { x: 297, y: 0 }, { x: 297, y: 210 }, { x: 0, y: 210 }], Board.corners);
    Board.camera = Detect.cameraFor(Board.matrix, 1600, 1200);
  },

  /* ---------- Jedes Bild ---------- */
  loop(now) {
    if (!this.isOpen) return;
    const seconds = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.fit();
    const pause = this.mode === "live" ? 250 : 80;
    if (!this.isTest && this.mode !== "check" && now - this.lastSearch > pause + this.searchTime) this.search(now);
    this.zoomToBoard();
    if (this.mode === "board") this.drawBoard(seconds);
    requestAnimationFrame((time) => this.loop(time));
  },

  /* Marker suchen */
  search(now) {
    const { width, height } = this.size;
    const start = performance.now();
    if (this.mode === "board") Board.update(Detect.markers($("video"), width, height, 1280), width, height, now);
    else this.say(Photo.preview($("video")));
    this.searchTime = performance.now() - start;
    this.lastSearch = now;
    this.showInfo();
  },

  drawBoard(seconds) {
    const { state, active } = Game;
    const improved = state.status === "won" ? World.improvedBy(Game.mission()) : [];
    if (improved.length > 0) Player.reveal = Math.min(1, Player.reveal + seconds / 2.5);
    for (const canvas of [$("testBoard"), Ground.canvas]) Ground.place(canvas, this.scale);
    Ground.draw(state, active, improved, Player.reveal);
    Figures.draw(state, active, improved, Player.reveal, seconds, $("figures").width / this.size.width);
  },

  /* Das Bild so groß wie möglich in die Mitte legen */
  fit() {
    const [width, height] = [$("stage").clientWidth, $("stage").clientHeight];
    this.scale = Math.min(width / this.size.width, height / this.size.height);
    const [w, h] = [this.size.width * this.scale, this.size.height * this.scale];
    const place = [w, h, width, height].join();
    if (place === this.lastPlace) return;
    this.lastPlace = place;
    Object.assign($("view").style, { width: `${w}px`, height: `${h}px`, left: `${(width - w) / 2}px`, top: `${(height - h) / 2}px` });
    this.zoom = null;
  },

  /* Das Brett soll den Bildschirm füllen. Damit das Bild ruhig bleibt, ändert sich der Ausschnitt nur bei einer deutlichen Bewegung. */
  zoomToBoard() {
    const [width, height] = [$("stage").clientWidth, $("stage").clientHeight];
    let zoom = { factor: 1, x: this.size.width / 2, y: this.size.height / 2 };
    if (this.mode === "board" && Board.isVisible()) {
      const [xs, ys] = [Board.corners.map(({ x }) => x), Board.corners.map(({ y }) => y)];
      const [left, right, bottom] = [Math.min(...xs), Math.max(...xs), Math.max(...ys)];
      const top = Math.min(...ys) - (bottom - Math.min(...ys)) * 0.1;                  // oben etwas Luft für Figuren
      const factor = Math.min(width / (right - left), height / (bottom - top)) * 0.97 / this.scale;
      zoom = { factor: Math.max(1, Math.min(3, factor)), x: (left + right) / 2, y: (top + bottom) / 2 };
    } else if (this.mode === "board" && this.zoom) return;       // Brett kurz verloren: nicht springen
    const old = this.zoom;
    const size = this.size.width;
    if (old && Math.abs(zoom.factor / old.factor - 1) < 0.06 && Math.hypot(zoom.x - old.x, zoom.y - old.y) < size * 0.03) return;
    this.zoom = zoom;
    const [dx, dy] = [(size / 2 - zoom.x) * this.scale, (this.size.height / 2 - zoom.y) * this.scale];
    $("view").style.transform = `scale(${zoom.factor}) translate(${dx}px, ${dy}px)`;
    const sharp = Math.min(2, window.devicePixelRatio || 1) * zoom.factor * this.scale;
    $("figures").width = Math.min(4096, Math.round(size * sharp));
    $("figures").height = Math.round($("figures").width * this.size.height / size);
  },

  /* Beim Drehen des iPads ändert sich die Bildgröße */
  onVideoResize() {
    if (!this.isOpen || this.isTest) return;
    this.size = { width: $("video").videoWidth, height: $("video").videoHeight };
    Board.clear();
  },

  /* ---------- Anzeige ---------- */
  setMode(mode) {
    this.mode = mode;
    document.querySelectorAll("[data-mode]").forEach((row) => { row.hidden = row.dataset.mode !== mode; });
    $("btnShoot").hidden = mode !== "live" || this.isTest;
    $("photo").hidden = mode !== "check";
    $("photoMarks").hidden = mode === "board";
    $("ground").hidden = $("figures").hidden = mode !== "board";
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

  /* Für die Tests am iPad: Wie gut erkennt die Kamera das Brett? */
  showInfo() {
    const { width, height } = this.size;
    $("infoText").textContent = this.isTest ? "Test ohne Kamera"
      : `${this.mode !== "board" ? "Foto" : Board.count ? `${Board.count} von ${MarkerPlan.board.length} Brett-Markern` : "Kein Brett im Bild: Rand-Marker zeigen"} · Bild ${width} × ${height} · ${Math.round(this.searchTime)} ms`;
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
    const isFound = Photo.take(image, width, height);
    if (this.isTest) this.size = { width, height };
    this.setMode("check");
    this.say(Photo.text(), !isFound);
    $("btnAccept").disabled = !isFound || Photo.program.length === 0;
  },

  /* Zurück zum Brett. Im Test hat ein geladenes Foto die Bildgröße verändert. */
  backToBoard() {
    if (this.isTest) this.size = { width: 1600, height: 1200 };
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
    Object.assign(canvas, this.size);
    canvas.getContext("2d").drawImage(this.mode === "check" ? $("photo") : $("video"), 0, 0, canvas.width, canvas.height);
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
    onClick("btnShoot", () => this.checkPhoto($("video"), this.size.width, this.size.height));
    onClick("btnAccept", () => {
      if (this.isTest) this.size = { width: 1600, height: 1200 };
      this.usePrograms(Photo.result.hero, Photo.program);
    });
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
    $("video").addEventListener("resize", () => this.onVideoResize());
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
