const vertex = `
attribute vec3 point;
attribute vec3 ink;
uniform vec2 angle;
uniform vec2 scale;
uniform float size;
varying float elevation;
varying vec3 color;
void main() {
  float c = cos(angle.x), s = sin(angle.x), a = cos(angle.y), b = sin(angle.y);
  float x = point.x*c + point.z*s, d = -point.x*s + point.z*c;
  float y = point.y*a - d*b, depth = point.y*b + d*a;
  gl_Position = vec4(x*scale.x, y*scale.y, -depth*.28, 1.);
  elevation = point.y;
  gl_PointSize = size;
  color = ink * (.92 + depth*.12);

}`;
const fragment = `
precision mediump float;
uniform bool grains;
uniform float ceiling;
varying float elevation;
varying vec3 color;
void main() {
  vec2 p = gl_PointCoord - .5;
  if ((grains && dot(p,p) > .25) || elevation > ceiling) discard;
  vec3 cut = abs(elevation-ceiling) < .009 && ceiling < 1. ? vec3(.84,.94,.62) : color;
  gl_FragColor = vec4(cut, 1.);
}`;

export class PointView {
  constructor(canvas, onLost, onPick) {
    this.canvas = canvas;
    this.onPick = onPick;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("WebGL unavailable");
    this.gl = gl;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error("Shader unavailable");
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error("Renderer unavailable");
    gl.useProgram(program);
    this.program = program;
    this.xy = gl.getAttribLocation(program, "point");
    this.ink = gl.getAttribLocation(program, "ink");
    this.uniform = Object.fromEntries(
      ["scale", "angle", "size", "ceiling", "grains"].map((k) => [
        k,
        gl.getUniformLocation(program, k),
      ]),
    );
    this.positions = gl.createBuffer();
    this.colors = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    this.pointers = new Map();
    let press;
    const distance = () => {
      const [a, b] = this.pointers.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener("pointerdown", (e) => {
      press =
        this.pointers.size === 0
          ? { id: e.pointerId, x: e.clientX, y: e.clientY }
          : null;
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener("pointermove", (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5)
        press = null;
      const previous = this.pointers.size === 2 ? distance() : 0;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (previous > 0) this.magnify(distance() / previous);
      else if (this.pointers.size === 1)
        this.orbit((e.clientX - old.x) * 0.008, (e.clientY - old.y) * 0.007);
    });
    canvas.addEventListener("pointerup", (e) => {
      if (press?.id === e.pointerId) this.pick(e.clientX, e.clientY);
      press = null;
    });
    for (const event of ["lostpointercapture", "pointercancel", "pointerup"])
      canvas.addEventListener(event, (e) => this.pointers.delete(e.pointerId));
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.magnify(Math.exp(-Math.sign(e.deltaY) * 0.1));
      },
      { passive: false },
    );
    canvas.addEventListener("keydown", (e) => {
      const middle = () => {
        const r = canvas.getBoundingClientRect();
        this.pick(r.left + r.width / 2, r.top + r.height / 2);
      };
      const actions = {
        Enter: middle,
        ArrowLeft: () => this.orbit(-0.14, 0),
        ArrowRight: () => this.orbit(0.14, 0),
        ArrowUp: () => this.orbit(0, 0.13),
        ArrowDown: () => this.orbit(0, -0.13),
        "+": () => this.magnify(1.2),
        "=": () => this.magnify(1.2),
        "-": () => this.magnify(1 / 1.2),
        Home: () => this.reset(),
      };
      if (actions[e.key]) {
        e.preventDefault();
        actions[e.key]();
      }
    });
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (!this.disposed) onLost();
    });
    this.resize = new ResizeObserver(() => this.draw());
    this.resize.observe(canvas);
  }
  load(bytes, study, heading, grains = false) {
    const stride = grains ? 9 : 21;
    const expected = grains ? study.bytes : study.surfaceBytes;
    if (bytes.byteLength !== expected || !expected || expected % stride)
      throw new Error("Incomplete preview");
    const count = (expected / stride) * (grains ? 1 : 3);
    const view = new DataView(bytes);
    const xyz = new Int16Array(count * 3),
      color = new Uint8Array(xyz.length);
    for (let i = 0; i < count; i++) {
      const base = grains ? i * 9 : Math.floor(i / 3) * 21;
      const position = base + (grains ? 0 : (i % 3) * 6);
      const pigment = base + (grains ? 6 : 18);
      for (let j = 0; j < 3; j++) {
        xyz[i * 3 + j] = view.getInt16(position + j * 2, true);
        color[i * 3 + j] = view.getUint8(pigment + j);
      }
    }
    this.grains = grains;
    if (!grains) this.surfaceXYZ = xyz;
    const gl = this.gl;
    for (const [buffer, values, location, type] of [
      [this.positions, xyz, this.xy, gl.SHORT],
      [this.colors, color, this.ink, gl.UNSIGNED_BYTE],
    ]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, type, true, 0, 0);
    }
    this.count = count;
    this.heading = heading;
    this.height = study.halfHeight;
    this.clip = 2;
    this.reset();
  }
  dispose() {
    this.disposed = true;
    this.resize.disconnect();
    this.gl.deleteBuffer(this.positions);
    this.gl.deleteBuffer(this.colors);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  reset() {
    this.yaw = this.heading;
    this.tilt = this.height > 0.6 ? 0.12 : 0.43;
    this.zoom = 1;
    this.draw();
  }
  orbit(dx, dy) {
    this.yaw += dx;
    this.tilt = Math.max(-1.52, Math.min(Math.PI / 2, this.tilt + dy));
    this.draw();
  }
  magnify(factor) {
    this.zoom = Math.max(0.6, Math.min(3.5, this.zoom * factor));
    this.draw();
  }
  plan() {
    this.tilt = Math.PI / 2;
    this.draw();
  }
  section(fraction) {
    this.clip = fraction >= 1 ? 2 : (2 * fraction - 1) * this.height;
    this.draw();
  }
  // Intersect the orthographic view ray with the simplified exhibition surface.
  // The result is a normalized preview coordinate, never an editable source-object ID.
  pick(clientX, clientY) {
    if (!this.surfaceXYZ || !this.fit || this.canvas.hidden) return;
    const r = this.canvas.getBoundingClientRect();
    const u = ((clientX - r.left - r.width / 2) * 2) / this.fit;
    const v = ((r.height / 2 - clientY + r.top) * 2) / this.fit;
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      a = Math.cos(this.tilt),
      b = Math.sin(this.tilt);
    const positions = this.surfaceXYZ;
    let nearest = -Infinity,
      hit = null;
    const px = new Float64Array(3),
      py = new Float64Array(3),
      depth = new Float64Array(3);
    for (let i = 0; i < positions.length; i += 9) {
      for (let j = 0; j < 3; j++) {
        const k = i + 3 * j,
          x = positions[k] / 32767,
          y = positions[k + 1] / 32767,
          z = positions[k + 2] / 32767;
        const d = -s * x + c * z;
        px[j] = c * x + s * z;
        py[j] = a * y - b * d;
        depth[j] = b * y + a * d;
      }
      const div =
        (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2]);
      if (Math.abs(div) < 1e-10) continue;
      const wa =
        ((py[1] - py[2]) * (u - px[2]) + (px[2] - px[1]) * (v - py[2])) / div;
      const wb =
        ((py[2] - py[0]) * (u - px[2]) + (px[0] - px[2]) * (v - py[2])) / div;
      const wc = 1 - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const d = wa * depth[0] + wb * depth[1] + wc * depth[2];
      const y =
        (positions[i + 1] * wa +
          positions[i + 4] * wb +
          positions[i + 7] * wc) /
        32767;
      if (y > this.clip || d <= nearest) continue;
      nearest = d;
      hit = [0, 1, 2].map(
        (j) =>
          (positions[i + j] * wa +
            positions[i + 3 + j] * wb +
            positions[i + 6 + j] * wc) /
          32767,
      );
    }
    this.anchor = hit;
    this.onPick(hit);
    this.draw();
  }
  draw() {
    if (!this.count || this.canvas.hidden) return;
    const { gl, canvas: c } = this,
      ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * ratio),
      h = Math.round(c.clientHeight * ratio);
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fit =
      Math.min(w * 0.79, h * (this.height > 0.65 ? 0.91 : 1.15)) *
      0.95 *
      this.zoom;
    this.fit = fit / ratio;
    gl.uniform2f(this.uniform.scale, fit / w, fit / h);
    gl.uniform2f(this.uniform.angle, this.yaw, this.tilt);
    gl.uniform1f(this.uniform.size, Math.max(1.35, Math.min(4.4, fit / 340)));
    gl.uniform1f(this.uniform.ceiling, this.clip);
    gl.uniform1i(this.uniform.grains, this.grains ? 1 : 0);
    gl.drawArrays(this.grains ? gl.POINTS : gl.TRIANGLES, 0, this.count);
    // Draw a small crosshair with native GL scissor clears, fixed in screen pixels.
    if (this.anchor && this.anchor[1] <= this.clip) {
      const [x, y, z] = this.anchor,
        d = -Math.sin(this.yaw) * x + Math.cos(this.yaw) * z;
      const dx = Math.round(
        (w + (Math.cos(this.yaw) * x + Math.sin(this.yaw) * z) * fit) / 2,
      );
      const dy = Math.round(
        (h + (Math.cos(this.tilt) * y - Math.sin(this.tilt) * d) * fit) / 2,
      );
      const line = Math.max(2, Math.round(2 * ratio)),
        span = Math.round(15 * ratio);
      gl.enable(gl.SCISSOR_TEST);
      for (const [thick, length, ink] of [
        [line + 2, span + 2, [0.08, 0.12, 0.05]],
        [line, span, [0.88, 1, 0.55]],
      ]) {
        gl.clearColor(...ink, 1);
        gl.scissor(dx - length / 2, dy - thick / 2, length, thick);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.scissor(dx - thick / 2, dy - length / 2, thick, length);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.disable(gl.SCISSOR_TEST);
    }
  }
}
