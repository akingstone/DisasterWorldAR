/* Das Spielbrett im Kamerabild: Wo liegt gerade welches Feld?
   Maße in mm ab der linken oberen Ecke des Grundbretts (A4 quer), wie in den Druckblättern.

   Erst sucht detect.js irgendwelche Marker (langsam). Danach sagt die letzte Lage voraus, wo alle Marker sein müssen,
   und track.js misst nur noch dort nach (schnell und genau). Erst wenn das nicht mehr klappt, wird neu gesucht. */
const Board = {

  width: 297, height: 210,
  field: 20, gap: 5, pitch: 25,          // Feld 2 cm, Abstand 0,5 cm
  left: 23.5, top: 30,                   // Ecke der Karte, mit halbem Abstand ringsum
  cards: 2,                              // so hoch liegen die Cluster-Karten über dem Blatt
  keepFor: 1500,                         // so viele Millisekunden bleibt die Zeichnung stehen, wenn eine Hand die Marker verdeckt

  shape: new Pose(297, 210),
  pose: null,          // geglättete Lage, siehe pose.js
  exact: null,         // zuletzt gemessene Lage
  camera: null,        // dasselbe zum Zeichnen, siehe geometry.js
  corners: null,       // die vier Ecken des Bretts im Bild
  count: 0,            // zuletzt vermessene Marker
  seenAt: 0,
  small: null,         // winziges Bild der letzten Aufnahme, zeigt schnelle Bewegungen

  isVisible() { return this.camera !== null; },

  clear() { Object.assign(this, { pose: null, exact: null, camera: null, corners: null, count: 0, small: null }); },

  /* Neues Kamerabild: gray = Graubild, search() = gründliche Suche, gibt Marker wie Detect.markers.
     Ergebnis: true, wenn das Brett gefunden wurde */
  update(gray, search, now) {
    const { width, height } = gray;
    const small = Track.shrink(gray);
    const markers = this.follow(gray, small) || this.discover(gray, search);
    this.small = small;
    this.count = markers ? markers.length : 0;
    if (!markers) {
      this.exact = null;
      if (now - this.seenAt > this.keepFor) this.clear();
      return false;
    }
    this.seenAt = now;
    this.settle(width, height);
    return true;
  },

  /* Marker dort nachmessen, wo sie nach der letzten Lage sein müssen. Bei einem Ruck wird vorher geschätzt, wohin das Bild gewandert ist. */
  follow(gray, small) {
    if (!this.exact) return null;
    const { width, height } = gray;
    const measure = (pose, reach, move = { x: 0, y: 0 }) => {
      const camera = this.shape.camera(pose, width, height);
      return Track.measure(gray, (x, y) => {
        const p = Geometry.project(camera, x, y);
        return { x: p.x + move.x, y: p.y + move.y };
      }, MarkerPlan.board, reach);
    };
    let markers = measure(this.exact, 5);
    if (markers.length < Math.max(4, this.count)) {
      const others = measure(this.exact, 8, Track.movement(this.small, small, width));
      if (others.length > markers.length) markers = others;
      if (markers.length === 2 || markers.length === 3) markers = Track.grow(gray, markers, MarkerPlan.board, 40);
    }
    if (markers.length < 3 || !this.fit(this.exact, markers, width, height, 4)) return null;
    // Die neue Lage ist genauer, damit passen vielleicht mehr Marker
    for (let i = 0; i < 3 && markers.length < this.count - 1; i++) {
      const more = measure(this.exact, 8);
      if (more.length <= markers.length || !this.fit(this.exact, more, width, height, 4)) break;
      markers = more;
    }
    return markers;
  },

  /* Von vorn: einzelne Marker suchen und von ihnen aus die übrigen */
  discover(gray, search) {
    const markers = Track.grow(gray, search(), MarkerPlan.board);
    if (markers.length < 4) return null;
    const matrix = Geometry.homography(...this.pairs(markers));
    return this.fit(this.shape.fromMatrix(matrix, gray.width, gray.height), markers, gray.width, gray.height, 15) ? markers : null;
  },

  pairs(markers) {
    return [markers.flatMap(({ id }) => Track.square(MarkerPlan.board.find((place) => place.id === id))), markers.flatMap(({ corners }) => corners)];
  },

  fit(start, markers, width, height, rounds) {
    const { pose, error } = this.shape.fit(start, ...this.pairs(markers), width, height, rounds);
    if (!(error < 0.006)) return false;
    this.exact = pose;
    if (markers.length >= 7) this.shape.learn(pose);
    return true;
  },

  /* Steht das iPad still, wird stark geglättet und nichts zittert. Bewegt es sich, folgt die Zeichnung sofort. */
  settle(width, height) {
    const corners = (pose) => {
      const camera = this.shape.camera(pose, width, height);
      return [[0, 0], [this.width, 0], [this.width, this.height], [0, this.height]].map(([x, y]) => Geometry.project(camera, x, y));
    };
    const fresh = corners(this.exact);
    const moved = this.pose ? Math.max(...corners(this.pose).map(({ x, y }, i) => Math.hypot(x - fresh[i].x, y - fresh[i].y))) / Math.max(width, height) : 1;
    this.pose = this.pose ? this.shape.mix(this.pose, this.exact, Math.min(1, Math.max(0.08, (moved - 0.001) / 0.004))) : this.exact;
    this.corners = corners(this.pose).map(({ x, y }) => ({ x: x / width, y: y / height }));
  },

  /* Kamera zum Zeichnen auf ein Bild dieser Größe. Höhe 0 ist die Oberseite der Karten. */
  show(width, height) {
    if (!this.pose) return;
    const camera = this.shape.camera(this.pose, width, height);
    this.camera = { ...camera, lift: (x, y) => camera.lift(x, y) + this.cards };
  },

  /* Ohne Kamera: ein Brett, schräg gesehen */
  pretend(width, height) {
    this.shape.forget();
    const sheet = [[0, 0], [this.width, 0], [this.width, this.height], [0, this.height]].map(([x, y]) => ({ x, y }));
    const corners = [[0.26, 0.16], [0.74, 0.16], [0.96, 0.88], [0.04, 0.88]].map(([x, y]) => ({ x: x * width, y: y * height }));
    const start = this.shape.fromMatrix(Geometry.homography(sheet, corners), width, height);
    this.exact = { ...this.shape.fit(start, sheet, corners, width, height, 15).pose, bend: [0, 0, 0, 0] };
    this.settle(width, height);
    this.show(width, height);
    this.shape.forget();
  },

  /* Mitte eines Feldes ("C4") oder einer Leitung ("C2|D2") in mm */
  spot(site) {
    const fields = GameMap.fieldsOf(site).map((field) => GameMap.toPosition(field));
    const middle = (key) => fields.reduce((sum, position) => sum + position[key] + 0.5, 0) / fields.length * this.pitch;
    return { x: this.left + middle("x"), y: this.top + middle("y") };
  },
};
