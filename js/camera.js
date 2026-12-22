/* Kamera starten und beenden, Fehler verständlich erklären. */
const Camera = {

  stream: null,

  /* Startet die Rückkamera und zeigt sie im <video>-Element. */
  async start(video) {
    // Browser geben die Kamera nur auf https-Seiten und auf localhost frei.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("no-camera-api");
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    video.srcObject = this.stream;
    await video.play();
  },

  stop(video) {
    if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
    this.stream = null;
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
