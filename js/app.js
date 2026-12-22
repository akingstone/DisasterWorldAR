/* Ablauf der Seite: Startseite, Bildquelle (Kamera oder Testbild), Ecken antippen, Abspielen. */

const page = (id) => document.getElementById(id);

const App = {
  corners: [],         // angetippte Ecken, höchstens vier
  selectedField: "",   // zuletzt angetipptes Feld
};

/* ---------- Bildquelle ---------- */
async function startCamera() {
  const video = page("video");
  page("btnCamera").disabled = true;
  page("cameraError").hidden = true;
  try {
    await Camera.start(video);
    showArPage(video, video.videoWidth, video.videoHeight);
    findBoard(video);
  } catch (error) {
    Camera.stop(video);
    page("cameraError").textContent = Camera.errorText(error);
    page("cameraError").hidden = false;
  }
  page("btnCamera").disabled = false;
}

function startTest() {
  const canvas = page("testBoard");
  canvas.width = 1280;
  canvas.height = 800;
  showArPage(canvas, canvas.width, canvas.height);
  useCorners([{ x: 330, y: 60 }, { x: 950, y: 60 }, { x: 1180, y: 610 }, { x: 100, y: 610 }]);
  Overlay.drawTestBoard(canvas);
}

function showArPage(source, width, height) {
  page("startPage").hidden = true;
  page("arPage").hidden = false;
  source.hidden = false;
  Overlay.setSize(width, height);
}

function closeArPage() {
  Player.stop();
  Camera.stop(page("video"));
  page("arPage").hidden = true;
  page("video").hidden = true;
  page("testBoard").hidden = true;
  page("startPage").hidden = false;
}

/* Beim Drehen des iPads ändert sich die Bildgröße: Ecken neu bestimmen. */
function onVideoResize() {
  const video = page("video");
  if (page("arPage").hidden || video.hidden) return;
  Overlay.setSize(video.videoWidth, video.videoHeight);
  findBoard(video);
}

/* ---------- Brett finden ---------- */
function findBoard(image) {
  const corners = Detect.findBoardCorners(image);
  if (corners) useCorners(corners);
  else askForCorners();
}

function askForCorners(hint = "") {
  Player.stop();
  Board.clear();
  App.corners = [];
  App.selectedField = "";
  showMessage(`${hint}Tippe die Ecke der Weltkarte an: ${Board.cornerNames[0]}.`);
  redraw();
}

function addCorner(point) {
  App.corners.push(point);
  if (App.corners.length === 4) {
    useCorners(App.corners);
    return;
  }
  showMessage(`Und jetzt: ${Board.cornerNames[App.corners.length]}.`);
  redraw();
}

function useCorners(corners) {
  if (!Board.setCorners(corners)) {
    askForCorners("Das ergibt kein Brett. ");
    return;
  }
  Player.load(Detect.readProgram(null) || Player.mission.solution.program);
}

/* ---------- Anzeige ---------- */
function redraw() {
  Overlay.draw({ corners: App.corners, state: Player.state, selectedField: App.selectedField });
  const ready = Board.isReady();
  page("btnPlay").disabled = !ready || Player.running;
  page("btnStep").disabled = !ready || Player.running;
  page("btnPause").disabled = !Player.running;
  page("btnReset").disabled = !ready;
}

function showMessage(text) {
  page("message").textContent = text;
}

/* Tippen aufs Bild: erst die vier Ecken, danach zeigt es den Feldnamen. */
function onTap(event) {
  const point = Overlay.toImagePoint(event);
  if (!Board.isReady()) {
    addCorner(point);
    return;
  }
  App.selectedField = Board.fieldAt(point.x, point.y);
  if (App.selectedField) {
    const station = GameMap.stationAt(App.selectedField);
    showMessage(`Feld ${App.selectedField}${station ? `: ${station.name}` : ""}`);
  }
  redraw();
}

/* ---------- Start ---------- */
Player.onChange = (text) => {
  showMessage(text);
  redraw();
};
page("btnCamera").addEventListener("click", startCamera);
page("btnTest").addEventListener("click", startTest);
page("btnClose").addEventListener("click", closeArPage);
page("btnCorners").addEventListener("click", () => askForCorners());
page("btnPlay").addEventListener("click", () => Player.play());
page("btnStep").addEventListener("click", () => Player.step());
page("btnPause").addEventListener("click", () => Player.pause());
page("btnReset").addEventListener("click", () => Player.reset());
page("overlay").addEventListener("pointerdown", onTap);
page("video").addEventListener("resize", onVideoResize);
