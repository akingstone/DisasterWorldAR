/* Kamera starten und beenden, Fehler verständlich erklären. */
const Camera = {

  stream: null,
  wakeLock: null,

  /* Startet die Rückkamera und zeigt sie im <video>-Element. */
  async start(video) {
    // Browser geben die Kamera nur auf https-Seiten und auf localhost frei.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("no-camera-api");
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      // 4:3 zeigt mehr vom Brett als 16:9, und viele Bildpunkte helfen beim Lesen der kleinen Würfel-Marker
      video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } },
    });
    video.srcObject = this.stream;
    await video.play();
    this.keepAwake();
  },

  /* Nach einer Unterbrechung: weiterspielen oder, wenn die Kamera beendet wurde, neu starten */
  async wake(video) {
    if (document.hidden || !this.stream || this.isWaking) return;
    this.isWaking = true;
    try {
      const isAlive = this.stream.getTracks().some(({ readyState, muted }) => readyState === "live" && !muted);
      if (isAlive) await video.play();
      else {
        this.stop(video);
        await this.start(video);
      }
    } finally {
      this.isWaking = false;
    }
  },
  isWaking: false,

  /* Der Bildschirm soll während des Spiels nicht ausgehen. Nicht jeder Browser kann das. */
  async keepAwake() {
    try {
      this.wakeLock = await navigator.wakeLock.request("screen");
    } catch { /* dann eben nicht */ }
  },

  stop(video) {
    if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.wakeLock) this.wakeLock.release();
    this.wakeLock = null;
    video.srcObject = null;
  },

  errorText(error) {
    if (error.message === "no-camera-api") {
      return "Hier gibt der Browser die Kamera nicht frei. Öffne die Seite über https:// oder http://localhost.";
    }
    if (error.name === "NotAllowedError") {
      return "Der Zugriff auf die Kamera wurde nicht erlaubt.\n" +
        "iPad: In der Adressleiste auf das Symbol neben der Adresse tippen, „Website-Einstellungen“ öffnen und „Kamera“ erlauben.";
    }
    if (error.name === "NotFoundError") return "An diesem Gerät wurde keine Kamera gefunden.";
    if (error.name === "NotReadableError") return "Die Kamera wird gerade von einem anderen Programm benutzt.";
    return `Die Kamera konnte nicht gestartet werden (${error.name}).`;
  },
};
