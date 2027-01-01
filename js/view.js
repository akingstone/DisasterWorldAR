/* Ausschnitt des Kamerabilds auf dem Bildschirm.
   Auf dem Brett hält er das Brett an seiner Stelle: Wackelt das iPad, wandert der Ausschnitt im Kamerabild mit, und auf dem Bildschirm bleibt das Brett ruhig.
   Der Bildschirm ist dabei immer ganz gefüllt. Beim Fotografieren zeigt er das ganze Bild.

   factor = Vergrößerung (Bildschirmpunkte je Bildpunkt), x und y = Bildpunkt in der Mitte des Bildschirms */
const View = {

  factor: 0,
  x: 0, y: 0,
  goal: 0,             // gewünschte Vergrößerung
  rest: { x: 0, y: 0 },          // so weit ist die Mitte noch vom Ziel entfernt, geht sanft gegen 0
  hadBoard: false,

  reset() { this.factor = this.goal = 0; },

  /* image, screen = { width, height }. corners = Ecken des Bretts (0 bis 1) oder null. isWhole = ganzes Bild zeigen */
  update(image, screen, corners, isWhole, seconds) {
    const [fit, cover] = [Math.min, Math.max].map((choose) => choose(screen.width / image.width, screen.height / image.height));
    if (isWhole) {
      Object.assign(this, { factor: fit, goal: 0, x: image.width / 2, y: image.height / 2, hadBoard: false });
      return;
    }
    let target = { x: image.width / 2, y: image.height / 2 };
    let goal = cover;
    if (corners) {
      const [xs, ys] = [corners.map(({ x }) => x * image.width), corners.map(({ y }) => y * image.height)];
      const [left, right, bottom] = [Math.min(...xs), Math.max(...xs), Math.max(...ys)];
      const top = Math.min(...ys) - (bottom - Math.min(...ys)) * 0.1;                  // oben etwas Luft für Figuren
      goal = Math.max(cover, Math.min(3 * fit, 0.95 * Math.min(screen.width / (right - left), screen.height / (bottom - top))));
      target = { x: (left + right) / 2, y: (top + bottom) / 2 };
    }
    // Die Vergrößerung ändert sich nur bei einer deutlichen Bewegung und dann langsam
    if (!this.goal || Math.abs(goal / this.goal - 1) > 0.08) this.goal = goal;
    if (!this.factor) Object.assign(this, { factor: this.goal, ...target, rest: { x: 0, y: 0 }, hadBoard: Boolean(corners) });
    if (this.hadBoard !== Boolean(corners)) {
      this.rest = { x: this.x - target.x, y: this.y - target.y };
      this.hadBoard = Boolean(corners);
    }
    const share = Math.exp(-seconds * 4);
    this.factor = Math.max(cover, this.goal + (this.factor - this.goal) * share);
    this.rest = { x: this.rest.x * share, y: this.rest.y * share };
    const keepInside = (value, size, part) => Math.max(part / 2, Math.min(size - part / 2, value));
    this.x = keepInside(target.x + this.rest.x, image.width, screen.width / this.factor);
    this.y = keepInside(target.y + this.rest.y, image.height, screen.height / this.factor);
  },

  /* Bildpunkt → Bildschirmpunkt: erst mal scale, dann plus x und y */
  placement(screen) {
    return { scale: this.factor, x: screen.width / 2 - this.x * this.factor, y: screen.height / 2 - this.y * this.factor };
  },
};
