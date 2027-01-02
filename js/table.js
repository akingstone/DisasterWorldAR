/* Der echte Tisch: Die App kann Figuren, Marker und Energiesteine nicht bewegen, das machen die Spieler.
   Hier steht, was sie aufbauen (setupSteps) und was sie nach jedem Schritt nachziehen (chores). */
const Table = {

  state: null,         // der Spielstand, wie er zuletzt auf dem Tisch nachgestellt wurde
  facingNames: Engine.directionNames,

  /* Der Tisch zeigt jetzt diesen Spielstand */
  settle(state) { this.state = Engine.copy(state); },

  /* Steht die echte Figur da, wo der Roboter gerade ist? */
  isInPlace(robot) {
    const figure = this.state.robots[robot.id];
    return figure.at === robot.at && figure.facing === robot.facing;
  },

  name(robot) { return Heroes[robot.hero].name; },

  /* ["A", "B", "C"] → "A, B und C" */
  list(words) {
    return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} und ${words[words.length - 1]}`;
  },

  /* ["a", "a", "b"] → [["a", 2], ["b", 1]] */
  tally(things) {
    const counts = new Map();
    for (const thing of things) counts.set(thing, (counts.get(thing) || 0) + 1);
    return [...counts];
  },

  /* Was ist in after dazugekommen? */
  added(before, after) {
    const rest = before.slice();
    return after.filter((thing) => {
      const index = rest.indexOf(thing);
      if (index >= 0) rest.splice(index, 1);
      return index < 0;
    });
  },

  /* ---------- Aufbau ----------
     Ergebnis: [{ title, lines, … }], dazu was die App auf dem Brett zeigt:
     cards = Karten, robots = Figuren, obstacles = Hindernisse, signs = [{ at, text }], map = Rahmen um die Karte */
  setupSteps(state, hasCamera) {
    const mission = Missions.byId(state.missionId);
    const steps = [this.cardStep(mission), this.obstacleStep(state), this.thingStep(state), this.robotStep(state), this.energyStep(state), this.diceStep(mission, state)];
    if (hasCamera) steps.unshift({ title: "iPad aufstellen", lines: ["Stellt das iPad schräg vor das Brett.", "Passt alles, seht ihr einen gelben Rahmen um die Karte."], map: true });
    const used = steps.filter(Boolean);
    if (!Board.plan.trays) return used;
    used.splice(used.length - 1, 0, { title: "Missionskarte", lines: [`Legt die Karte zu „${mission.title}“ unten in die Mitte.`, "Auf den schwarz-weißen Markern darf nichts liegen."] });
    return used.map((step) => ({ ...step, lines: [...step.lines, this.trays[step.title]].filter(Boolean) }));
  },

  /* Auf dem Klappbrett haben auch die Vorräte ihren Platz. So heißt der Satz zu einem Aufbau-Schritt. */
  trays: {
    "Hindernisse": "Was übrig ist, kommt links neben die Karte: Müll, Trümmer und Geröll.",
    "Material und Marker": "Das übrige Material kommt unten links zur Ladung. Gebäude, Bäume und Leitungen liegen rechts neben der Karte.",
    "Energie": "Die Uhr ist unten rechts, darunter liegt der Vorrat an Energiesteinen.",
  },

  cardStep(mission) {
    const cards = World.clusters().map((cluster) => ({ ...cluster, state: World.states[GameMap.clusterState(cluster, mission)] }));
    const names = (wanted) => cards.filter(({ state }) => state === wanted).map(({ fields }) => `${fields[0]} bis ${fields[3]}`);
    const [ruined, growing, thriving] = [1, 2, 3].map(names);
    const lines = [growing.length ? `Kaputte Seite nach oben: ${this.list(ruined)}.` : `Legt die ${ruined.length} Cluster-Karten mit der kaputten Seite nach oben auf das Brett.`];
    if (growing.length) lines.push(`Reparierte Seite nach oben: ${this.list(growing)}.`);
    lines.push(`Ohne Karte bleibt: ${this.list(thriving)}. Dort ist schon alles super grün.`);
    return { title: "Cluster-Karten", lines, cards: cards.filter(({ state }) => state < 3) };
  },

  obstacleStep({ obstacles }) {
    if (obstacles.length === 0) return null;
    const kinds = [...new Set(obstacles.map(({ kind }) => kind))];
    const lines = kinds.map((kind) => `Legt ${GameMap.obstacleNames[kind]} auf ${this.list(obstacles.filter((one) => one.kind === kind).map(({ at }) => at))}.`);
    return { title: "Hindernisse", lines, obstacles };
  },

  /* Material an seinem Fundort und verdeckte Marker */
  thingStep({ sources, targets, markers }) {
    const signs = [];
    const lines = sources.filter(({ needs }) => !needs).map(({ at, kind }) => {
      const amount = targets.filter((target) => target.kind === kind).reduce((sum, target) => sum + (target.amount || 0), 0);
      signs.push({ at, text: Things[kind].icon });
      return `Legt ${amount || "genug"} ${Things[kind].name} auf ${at}.`;
    });
    const hidden = markers.filter(({ open }) => !open);
    if (hidden.length > 0) lines.push(`Legt verdeckte Marker auf ${this.list(hidden.map(({ at }) => GameMap.siteName(at)))}. Nicht darunter schauen!`);
    signs.push(...hidden.map(({ at }) => ({ at, text: "?" })));
    return lines.length > 0 ? { title: "Material und Marker", lines, signs } : null;
  },

  robotStep({ robots }) {
    const lines = [...new Set(robots.map(({ at }) => at))].map((at) => {
      const here = robots.filter((robot) => robot.at === at);
      return `Stellt ${this.list(here.map(this.name))} auf ${at}, Blick nach ${this.facingNames[here[0].facing]}.`;
    });
    if (robots.length > 1) lines.push("Wird es eng, warten die anderen neben der Karte, bis sie dran sind.");
    return { title: "Figuren", lines, robots };
  },

  energyStep({ robots, rules, clock }) {
    const lines = this.tally(robots.map(({ energy }) => energy)).map(([energy]) => `Gebt ${this.list(robots.filter((robot) => robot.energy === energy).map(this.name))} ${robots.length > 1 ? "je " : ""}${energy} Energiesteine.`);
    if (rules.clockOn) lines.push(`Stellt die Katastrophen-Uhr auf ${clock}.`);
    return { title: "Energie", lines };
  },

  diceStep(mission, { robots }) {
    const groups = Missions.diceGroups(mission).map(({ name }) => name);
    return {
      title: "Programmieren", lines: [
        `Legt ${robots.length > 1 ? "die Programmierraster" : "das Programmierraster"} von ${this.list(robots.map(this.name))} bereit.`,
        `Diese Würfel braucht ihr: ${this.list(groups)}.`,
      ],
    };
  },

  /* ---------- Nachziehen ----------
     Vergleicht den Tisch mit dem neuen Spielstand. Ergebnis: Sätze, was die Spieler jetzt tun */
  chores(state) {
    const old = this.state;
    const lines = [];
    const sites = (obstacles) => obstacles.map(({ at, kind }) => `${GameMap.obstacleNames[kind]}|${at}`);
    for (const key of this.added(sites(state.obstacles), sites(old.obstacles))) lines.push(`Nehmt ${key.replace("|", " von ")} weg.`);
    for (const key of this.added(sites(old.obstacles), sites(state.obstacles))) lines.push(`Legt ${key.replace("|", " auf ")}.`);
    for (const marker of state.markers) if (marker.open && !old.markers.find(({ at, set }) => at === marker.at && set === marker.set).open) lines.push(`Dreht den Marker auf ${GameMap.siteName(marker.at)} um.`);
    this.addLoads(lines, old, state);
    const items = (list) => list.map(({ at, kind }) => `${Things[kind].name} auf ${at}`);
    for (const [text, count] of this.tally(this.added(items(old.items), items(state.items)))) lines.push(`Legt ${count} ${text}.`);
    this.addEnergy(lines, old, state);
    if (state.clock !== old.clock) lines.push(`Stellt die Katastrophen-Uhr auf ${state.clock}.`);
    for (const robot of state.robots) if (!this.isInPlace(robot)) lines.push(this.moveText(robot, old.robots[robot.id].at === robot.at));
    return lines;
  },

  moveText(robot, isSameField) {
    return `${isSameField ? "Dreht" : "Zieht"} ${this.name(robot)} auf ${robot.at}, Blick nach ${this.facingNames[robot.facing]}.`;
  },

  /* Was die Roboter tragen und was verbaut wurde */
  addLoads(lines, old, state) {
    const placed = (one) => Object.entries(one.placed).flatMap(([key, robots]) => robots.map(() => key));
    const arrived = this.added(placed(old), placed(state));
    const used = state.built.length > old.built.length ? ", das ist jetzt verbaut" : "";
    for (const robot of state.robots) {
      const before = old.robots[robot.id].load;
      for (const [kind, count] of this.tally(this.added(before, robot.load))) lines.push(`Legt ${count} ${Things[kind].name} zu ${this.name(robot)}.`);
      for (const [kind, count] of this.tally(this.added(robot.load, before))) {
        const place = arrived.find((key) => key.endsWith(`:${kind}`));
        const isStored = (state.stock[kind] || 0) > (old.stock[kind] || 0);
        const thing = `${count} ${Things[kind].name} von ${this.name(robot)}`;
        if (place || isStored) lines.push(`Legt ${thing} ${place ? `auf ${place.split(":")[0]}` : "in den Gruppenvorrat"}.`);
        else lines.push(`Nehmt ${thing} weg${used}.`);
      }
    }
    for (const [key, count] of this.tally(this.added(placed(state), placed(old)))) {
      const [at, kind] = key.split(":");
      lines.push(`Nehmt ${count} ${Things[kind].name} von ${at} weg${used}.`);
    }
  },

  addEnergy(lines, old, state) {
    const changes = state.robots.map((robot) => robot.energy - old.robots[robot.id].energy);
    for (const [change] of this.tally(changes)) {
      if (change === 0) continue;
      const names = state.robots.filter((_, i) => changes[i] === change).map(this.name);
      const stones = `${Math.abs(change)} ${Math.abs(change) === 1 ? "Energiestein" : "Energiesteine"}`;
      lines.push(change < 0 ? `Nehmt ${this.list(names)} ${names.length > 1 ? "je " : ""}${stones} ab.` : `Gebt ${this.list(names)} ${names.length > 1 ? "je " : ""}${stones}.`);
    }
  },
};
