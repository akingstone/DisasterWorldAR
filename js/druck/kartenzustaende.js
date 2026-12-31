/* Die Karte in drei Zuständen: Auf dem Grundbrett ist Zustand 3 gedruckt, darauf liegen Cluster-Karten, vorn Zustand 1, hinten Zustand 2.
   Orte und Cluster kommen aus js/shared/map.js, hier steht nur, wie sie gedruckt aussehen.
   1 = kaputt: Risse und trübe Farben (Müll und Trümmer sind lose Marker), 2 = repariert: aufgeräumt, 3 = super grün.
   Cluster, die sich im Spiel nie ändern (die sichere Stadt), sind immer im Zustand 3. */
const MapStates = {

  names: { 1: "kaputt", 2: "repariert", 3: "super grün" },

  /* Farben je Gelände, dazu der Abstand zwischen den Feldern (gap) */
  colors: {
    1: { B: "#a59f96", G: "#b9ad86", W: "#99936c", E: "#c9b088", S: "#b0aca4", F: "#84999a", M: "#6b8790", gap: "#d3ccbe" },
    2: { B: "#c9c4bc", G: "#d3e7b2", W: "#b2d6a0", E: "#f0dcb6", S: "#e1e5ea", F: "#a6d0ee", M: "#7db2dd", gap: "#f3f1ec" },
    3: { B: "#bcd6a0", G: "#a3dd66", W: "#7fcb63", E: "#cde88e", S: "#c3e9ab", F: "#74cbf5", M: "#4db3ea", gap: "#e3f5cf" },
  },

  /* Diese Orte gibt es erst ab dem genannten Zustand. Rationslager außerhalb der Stadt: Wunsch von Annika. */
  since: { E4: 2, I4: 2, J4: 2, C1: 3, F2: 3, G1: 3 },

  /* Anderes Zeichen als im Spiel: { Feld: { Zustand: Zeichen } } */
  icons: {
    I3: { 1: "🛒", 2: "🛒", 3: "🛒" },                      // Marktplatz, vorher 🌿
    A3: { 1: "🥀" }, J3: { 1: "🥀" }, D2: { 1: "🪵" }, J2: { 1: "🍂" },
    E3: { 1: "🥀" },
    B1: { 2: "🌾" },                                        // aufgeräumter Acker, noch ohne Gewächshaus
  },

  /* Schäden für Zustand 1 in einem Feld von 36 × 36 mm: Risse an Land, Schlieren auf dem Wasser */
  cracks: [
    "M36 7l-5 3l-2 5l-5 1l-3 5l-4 1M29 15l3 5l-1 4M24 16l-3 -4l1 -5M0 27l5 -1l3 3l5 0M8 29l1 5",
    "M23 0l1 5l-3 4l3 5l-1 5l4 4l-1 5M24 14l6 1l6 -2M27 23l5 1l4 4M0 12l4 2l2 5l5 2M6 19l-3 5",
    "M36 20l-6 -1l-4 -4l-5 1l-3 -4l1 -5l-3 -7M26 15l2 -6l5 -3M30 19l-1 6l3 5M0 31l6 -2l4 1M6 29l1 -5",
  ],
  slicks: [
    "M20 9q6 -4 11 0t-2 7t-10 0t1 -7M5 24q5 -3 9 0t-2 5t-9 -1t2 -4",
    "M19 20q7 -3 12 1t-4 6t-11 -2t3 -5M7 10q4 -3 8 0t-3 4t-7 0t2 -4",
  ],

  /* Grün und Leben für Zustand 3 */
  life: { B: ["🌲", "🦅", "🌼"], W: ["🌲", "🦌", "🍄"], G: ["🌳", "🌻", "🦋"], E: ["🌳", "🌼", "🐝"], S: ["🌳", "🌷", "🌻"], F: ["🐟", "🦆", "🪷"], M: ["🐬", "🐠", "🐢"] },

  /* Nach dieser Mission wird die Cluster-Karte umgedreht. Hat das Cluster nur eine Mission, wird die Karte
     danach gleich weggenommen, wie im Web (clusterState): Ergebnis null. */
  flipAfter(missions) { return missions.length > 1 ? missions[0] : null; },

  /* Zustand eines Felds, wenn das Brett im Zustand state liegt */
  stateOf(field, state) {
    return (GameMap.clusterOf(field).missions || []).length ? state : 3;
  },

  /* Was steht auf diesem Feld? { name, icon } oder null.
     Zustand 2 zeigt den Ort nach der ersten Mission, die sein Cluster verbessert, Zustand 3 am Ende des Spiels. */
  placeAt(field, state) {
    const own = this.stateOf(field, state);
    const place = GameMap.places.find(({ at }) => at === field);
    if (!place || own < (this.since[field] || 1)) return null;
    const missions = GameMap.clusterOf(field).missions || [];
    const solved = own === 1 ? 0 : own === 3 ? Infinity : this.flipAfter(missions) || 0;
    if (place.after > solved) return null;
    const stage = (place.stages || []).filter(({ after }) => after <= solved).pop();
    const { name, icon } = { ...place, ...stage };
    return { name, icon: this.icons[field]?.[own] || icon };
  },
};
