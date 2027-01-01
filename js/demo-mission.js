/* Kurzfassung von Mission 1 als Reserve für die Vorführung: 1 Roboter, 1 Programm, die Fabrik läuft wieder.
   Sie steht nur hier und nicht in js/shared/, weil sie nicht zum Spiel gehört.
   nr: 1 = Die Karte sieht aus wie bei Mission 1. Danach dreht man dieselbe Cluster-Karte um. */
const MissionVorfuehrung = {
  id: "demo", nr: 1, label: "Demo", chapter: 1, area: 0, dice: [1, 2, 3, 4, 5, 6], title: "Kurzfassung: Fabrik reparieren", sdg: { nr: 8, name: "Gute Arbeit" },
  story: "Die Fabrik im Westen (A2) steht still. Trümmer versperren den Weg, und vielleicht ist auch eine Maschine kaputt.",
  reward: "Die Fabrik läuft wieder.",
  setup: () => ({
    obstacles: [{ at: "A2", kind: "truemmer" }],
    markers: [{ at: "A2", set: "maschine", what: "technik", kind: "stoerung", hit: true, amount: 1 }],
    builds: [{ id: "maschine", at: ["A2"], sides: ["reparieren"], marker: "maschine", text: "Die Maschine läuft wieder" }],
  }),
  tasks: [
    { id: "D.1", text: "Räumt die Trümmer auf A2 weg.", done: (s) => MissionTools.isFree(s, "A2") },
    { id: "D.2", text: "Prüft die Fabrik (A2). Wenn die Technik gestört ist, dann repariert sie.", done: (s) => MissionTools.isHandled(s, "maschine") },
  ],
  /* Diese 14 Würfel lösen die Mission. „Beispiel laden“ legt sie ins Programm. */
  example: "um vor2 rechts vor bergen material wenn pruefen technik gefunden dann vor reparieren ende",
};

/* Diese Missionen bietet die AR-Seite an, die erste ist vorausgewählt.
   examples = ein Programm je Roboter, in dieser Reihenfolge ausgeführt lösen sie die Mission an einem Tag
   anyHero  = die Figur bestimmt das fotografierte Raster
   progress = je Aufgabe [geschafft, gesamt] für die Fortschrittsanzeige */
Missions.list.push(MissionVorfuehrung);
const ArMissions = [
  { id: "m01", robots: [0, 1, 2], rules: {}, examples: [
    "um vor2 rechts vor bergen material",
    "um vor links vor links vor sammeln material um vor2 rechts vor2 vor abladen material",
    "um vor links vor links vor sammeln material um vor2 rechts vor2 vor abladen material reparieren",
  ], progress: {
    "1.1": (s) => [MissionFabrik.ruins.slice(0, s.amounts.rubble).filter((at) => MissionTools.isFree(s, at)).length, s.amounts.rubble],
    "1.2": (s) => [MissionTools.delivered(s, "A2", "baumaterial"), s.amounts.material],
    "1.3": (s) => [MissionFabrik.repaired(s), s.amounts.repairs],
  } },
  { id: "t1", robots: [0, 1, 2], rules: { clockOn: false }, progress: {
    "T1.1": (s) => [TutorialBewegung.goals(s.robots.length).filter((goal) => s.robots.some(({ at }) => at === goal)).length, s.robots.length],
  } },
  { id: "t5", robots: [0, 1, 2], rules: { clockOn: false } },
  { id: "demo", robots: [2], anyHero: true, rules: { startEnergy: 9, clockOn: false } },
];
