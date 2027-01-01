/* Das Spielbrett im Kamerabild: Wo liegt gerade welches Feld?
   Maße in mm ab der linken oberen Ecke des Bretts. Größe und Marker stehen in board-plans.js.

   Erst sucht detect.js irgendwelche Marker (langsam). Danach sagt die letzte Lage voraus, wo alle Marker sein müssen,
   und track.js misst nur noch dort nach (schnell und genau). Erst wenn das nicht mehr klappt, wird neu gesucht. */
const Board = {

  plan: null,          // das Brett auf dem Tisch, siehe use()
  field: 20, gap: 5, pitch: 25,          // Feld 2 cm, Abstand 0,5 cm
  keepFor: 1500,                         // so viele Millisekunden bleibt die Zeichnung stehen, wenn eine Hand die Marker verdeckt

  pose: null,          // geglättete Lage, siehe pose.js
  exact: null,         // zuletzt gemessene Lage
  camera: null,        // dasselbe zum Zeichnen, siehe geometry.js
  corners: null,       // Karte mit Rand: ihre vier Ecken im Bild
  count: 0,            // zuletzt vermessene Marker
  seenAt: 0,
  small: null,         // winziges Bild der letzten Aufnahme, zeigt schnelle Bewegungen

  /* Mit diesem Brett arbeiten */
  use(plan) {
    const { width, height, left, top, cards } = plan;
    Object.assign(this, { plan, width, height, left, top, cards, shape: new Pose(width, height) });
  },

  /* Karte mit Rand, darauf richtet sich der Ausschnitt. Der Rest eines großen Bretts darf aus dem Bild ragen. */
  view() {
    const [right, bottom] = [this.left + GameMap.columns.length * this.pitch, this.top + GameMap.rows * this.pitch];
    const [x1, y1, x2, y2] = [Math.max(0, this.left - 30), Math.max(0, this.top - 30), Math.min(this.width, right + 30), Math.min(this.height, bottom + 30)];
    return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  },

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
      }, this.plan.markers, reach);
    };
    let markers = measure(this.exact, 5);
    if (markers.length < Math.max(4, this.count)) {
      const others = measure(this.exact, 8, Track.movement(this.small, small, width));
      if (others.length > markers.length) markers = others;
      if (markers.length === 2 || markers.length === 3) markers = Track.grow(gray, markers, this.plan.markers, 40);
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
    const found = search();
    const known = (plan) => found.filter(({ id }) => plan.markers.some((place) => place.id === id)).length;
    const plan = BoardPlans.reduce((best, other) => (known(other) > known(best) ? other : best), this.plan);
    if (plan !== this.plan) this.use(plan);
    const markers = Track.grow(gray, found, plan.markers);
    if (markers.length < 4) return null;
    const matrix = Geometry.homography(...this.pairs(markers));
    return this.fit(this.shape.fromMatrix(matrix, gray.width, gray.height), markers, gray.width, gray.height, 15) ? markers : null;
  },

  pairs(markers) {
    return [markers.flatMap(({ id }) => Track.square(this.plan.markers.find((place) => place.id === id))), markers.flatMap(({ corners }) => corners)];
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
      return this.view().map(([x, y]) => Geometry.project(camera, x, y));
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

  /* Ohne Kamera: das Brett, von schräg vorn gesehen */
  pretend(width, height) {
    this.use(BoardPlans[0]);
    const tilt = 52 / 180 * Math.PI;              // 90° wäre genau von oben
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    const [x, y, distance] = [this.width / 2, this.height / 2, this.width * 1.1];
    this.exact = { turn: [1, 0, 0, 0, sin, cos, 0, -cos, sin], shift: [-x, -y * sin, distance + y * cos], focal: 0.84, bend: [0, 0, 0, 0] };
    this.settle(width, height);
    this.show(width, height);
  },

  /* Mitte eines Feldes ("C4") oder einer Leitung ("C2|D2") in mm */
  spot(site) {
    const fields = GameMap.fieldsOf(site).map((field) => GameMap.toPosition(field));
    const middle = (key) => fields.reduce((sum, position) => sum + position[key] + 0.5, 0) / fields.length * this.pitch;
    return { x: this.left + middle("x"), y: this.top + middle("y") };
  },
};
Board.use(BoardPlans[0]);
