/* Zeigt das Programm als Reihe von Würfeln. Ein Würfel lässt sich antippen und von Hand ändern,
   falls die Kamera ihn nicht oder falsch gelesen hat. */
const ProgramView = {

  row: document.getElementById("program"),
  dialog: document.getElementById("dieDialog"),
  program: [],         // das gezeigte Programm, wird direkt geändert
  place: 0,            // angetippter Platz
  onEdit() {},

  /* current = gerade ausgeführter Befehl oder null, canEdit = darf man Würfel ändern? */
  draw(program, current, canEdit) {
    this.program = program;
    this.row.replaceChildren(...program.map((code, i) => {
      const die = this.createDie(code, i);
      if (current && i >= current.index && i < current.index + current.size) die.classList.add(current.ok ? "now" : "failed");
      die.disabled = !canEdit;
      die.style.opacity = 1;
      die.addEventListener("click", () => this.open(i));
      return die;
    }));
    const now = this.row.querySelector(".now, .failed");
    if (now) this.row.scrollTop = now.offsetTop - this.row.offsetTop - 8;
  },

  createDie(code, index = -1) {
    const die = document.createElement("button");
    const icon = document.createElement("b");
    die.className = "die";
    if (code) {
      const { group, side } = Commands.info(code);
      die.style.background = group.color;
      icon.textContent = side.times ? `${side.times}×` : side.icon;
      die.append(icon, side.label);
      die.setAttribute("aria-label", `${index >= 0 ? `Platz ${index + 1}: ` : ""}${side.label.replace("\u00AD", "")}`);
    } else {
      die.classList.add("gap");
      icon.textContent = "?";
      die.append(icon, `Platz ${index + 1}`);
    }
    return die;
  },

  open(place) {
    this.place = place;
    document.getElementById("dieTitle").textContent = `Welcher Würfel liegt auf Platz ${place + 1}?`;
    document.getElementById("dieChoices").replaceChildren(...Commands.groups.map((group) => {
      const row = document.createElement("div");
      row.className = "die-group";
      group.sides.forEach((_, i) => {
        const code = `${group.id}.${i + 1}`;
        const die = this.createDie(code);
        die.addEventListener("click", () => this.edit(1, code));
        row.append(die);
      });
      return row;
    }));
    this.dialog.showModal();
  },

  /* Am angetippten Platz: so viele Würfel entfernen und diese einsetzen */
  edit(remove, ...codes) {
    this.program.splice(this.place, remove, ...codes);
    this.dialog.close();
    this.onEdit();
  },

  connect() {
    document.getElementById("btnDieInsert").addEventListener("click", () => this.edit(0, null));
    document.getElementById("btnDieRemove").addEventListener("click", () => this.edit(1));
    document.getElementById("btnDieClose").addEventListener("click", () => this.dialog.close());
  },
};
