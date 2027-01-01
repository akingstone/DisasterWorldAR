/* Legt ein flaches Bild auf das gewölbte Brett (WebGL): Das Blatt wird in kleine Kästchen geteilt, und jede Ecke wird an ihre Stelle im Kamerabild gerechnet. */
const Mesh = {

  columns: 24, rows: 16,
  gl: null,

  setUp(canvas) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return;
    const program = gl.createProgram();
    const add = (type, code) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    };
    add(gl.VERTEX_SHADER, "attribute vec4 place; attribute vec2 spot; varying vec2 at; void main() { gl_Position = place; at = spot; }");
    add(gl.FRAGMENT_SHADER, "precision highp float; uniform sampler2D image; varying vec2 at; void main() { gl_FragColor = texture2D(image, at); }");
    gl.linkProgram(program);
    gl.useProgram(program);

    const [spots, corners] = [[], []];
    for (let row = 0; row <= this.rows; row++) for (let column = 0; column <= this.columns; column++) spots.push(column / this.columns, row / this.rows);
    for (let row = 0; row < this.rows; row++) for (let column = 0; column < this.columns; column++) {
      const k = row * (this.columns + 1) + column;
      corners.push(k, k + 1, k + this.columns + 1, k + 1, k + this.columns + 2, k + this.columns + 1);
    }
    this.spots = spots;
    this.count = corners.length;
    const connect = (name, size) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const place = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, 0, 0);
      return buffer;
    };
    connect("spot", 2);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW);
    this.places = connect("place", 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  },

  load(image) {
    const { gl } = this;
    if (!gl) return;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
  },

  /* camera = siehe geometry.js, null = nichts zeichnen. view = Ausschnitt { scale, x, y } */
  draw(camera, view) {
    const { gl } = this;
    if (!gl) return;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!camera) return;
    const places = new Float32Array(this.spots.length * 2);
    for (let i = 0, k = 0; i < this.spots.length; i += 2, k += 4) {
      const { x, y, depth } = Geometry.project(camera, this.spots[i] * Board.width, this.spots[i + 1] * Board.height);
      places[k] = ((x * view.scale + view.x) / width * 2 - 1) * depth;
      places[k + 1] = (1 - (y * view.scale + view.y) / height * 2) * depth;
      places[k + 3] = depth;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.places);
    gl.bufferData(gl.ARRAY_BUFFER, places, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  },
};
