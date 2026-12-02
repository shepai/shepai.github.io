/*
 * Intro to Robotics - 3D playback viewer.
 * Plain WebGL (no libraries). Draws the arena and an OpenEduBot-style robot,
 * plays back a recorded run with camera controls, live sensor readouts, a
 * chart and a console synced to the robot's clock. Falls back to a 2D
 * top-down view if WebGL isn't available. Also draws 2D arena previews.
 *
 * World coords: metres, x right, y "north". GL coords: X = x, Y = up, Z = -y.
 * Frame columns (from robosim.py): t, x, y, theta, wheelL, wheelR, cmdL, cmdR,
 * lightL, lightR, distF, distL, distR, lineL, lineR, bump, heading, encL, encR.
 */
(function () {
  "use strict";

  const COL = {
    floor: "#efede7", grid: "#dcd9d0", gridMajor: "#c9c5ba", outside: "#cdc8bd", tape: "#161616",
    zone: "rgba(31,150,84,0.16)", zoneEdge: "rgba(31,150,84,0.85)", wall: [0.74, 0.71, 0.66],
    box: [0.80, 0.70, 0.55], cyl: [0.70, 0.33, 0.24], accent: "#910000",
  };
  const DIST_CONE = [-20, 0, 20];
  const LIGHT_Z = 0.12;

  // ------------------------------------------------------------ small matrix library (column-major)
  const M = {
    ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
      return o;
    },
    perspective(fov, aspect, near, far) {
      const f = 1 / Math.tan(fov / 2), m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
      return m;
    },
    lookAt(e, t, up) {
      let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
      let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      const m = new Float32Array(16);
      m[0] = xx; m[4] = xy; m[8] = xz; m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
      m[1] = yx; m[5] = yy; m[9] = yz; m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
      m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      m[15] = 1;
      return m;
    },
    T(x, y, z) { const m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    S(x, y, z) { const m = M.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
    RX(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    RY(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    RZ(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
    chain(...ms) { return ms.reduce((a, b) => M.mul(a, b)); },
    normal(m) {
      // inverse-transpose of the upper-left 3x3 = cofactor matrix / determinant
      const A = (r, c) => m[c * 4 + r];
      const C = (r, c) => {
        const rs = [0, 1, 2].filter((i) => i !== r), cs = [0, 1, 2].filter((i) => i !== c);
        const d = A(rs[0], cs[0]) * A(rs[1], cs[1]) - A(rs[0], cs[1]) * A(rs[1], cs[0]);
        return ((r + c) % 2 ? -1 : 1) * d;
      };
      const det = A(0, 0) * C(0, 0) + A(0, 1) * C(0, 1) + A(0, 2) * C(0, 2) || 1e-9;
      const out = new Float32Array(9);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[c * 3 + r] = C(r, c) / det;
      return out;
    },
  };

  // ------------------------------------------------------------ meshes
  function boxMesh() {
    const P = [], N = [], U = [], I = [];
    const faces = [
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    ];
    for (const [n, u, v] of faces) {
      const base = P.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let k = 0; k < 3; k++) P.push(0.5 * (n[k] + s * u[k] + t * v[k]));
        N.push(n[0], n[1], n[2]); U.push((s + 1) / 2, (t + 1) / 2);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return { P, N, U, I };
  }
  function cylMesh(seg) {
    const P = [], N = [], U = [], I = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(c, -0.5, s, c, 0.5, s); N.push(c, 0, s, c, 0, s); U.push(i / seg, 0, i / seg, 1);
      if (i < seg) { const b = i * 2; I.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    }
    for (const y of [0.5, -0.5]) {
      const c0 = P.length / 3;
      P.push(0, y, 0); N.push(0, Math.sign(y), 0); U.push(0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2;
        P.push(Math.cos(a), y, Math.sin(a)); N.push(0, Math.sign(y), 0); U.push(0.5, 0.5);
        if (i < seg) I.push(c0, c0 + 1 + i, c0 + 2 + i);
      }
    }
    return { P, N, U, I, twoSided: true };
  }
  function sphereMesh(lat, lon) {
    const P = [], N = [], U = [], I = [];
    for (let i = 0; i <= lat; i++) {
      const th = i / lat * Math.PI;
      for (let j = 0; j <= lon; j++) {
        const ph = j / lon * Math.PI * 2;
        const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        P.push(x, y, z); N.push(x, y, z); U.push(j / lon, i / lat);
      }
    }
    for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
      const a = i * (lon + 1) + j, b = a + lon + 1;
      I.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return { P, N, U, I, twoSided: true };
  }
  function planeMesh() {
    return { P: [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], N: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
             U: [0, 0, 1, 0, 1, 1, 0, 1], I: [0, 2, 1, 0, 3, 2], twoSided: true };
  }

  const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV;
uniform mat4 uModel; uniform mat4 uViewProj; uniform mat3 uNormalMat;
varying vec3 vNor; varying vec2 vUV; varying vec3 vWorld;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz; vNor = uNormalMat * aNor; vUV = aUV;
  gl_Position = uViewProj * w;
}`;
  const FS = `
precision mediump float;
uniform vec4 uColor; uniform vec3 uEmissive; uniform float uUnlit; uniform float uUseTex;
uniform sampler2D uTex; uniform vec3 uSun; uniform vec3 uLamps[4]; uniform float uLampCount;
varying vec3 vNor; varying vec2 vUV; varying vec3 vWorld;
void main() {
  vec4 base = uColor;
  if (uUseTex > 0.5) base *= texture2D(uTex, vUV);
  if (uUnlit > 0.5) { gl_FragColor = vec4(base.rgb + uEmissive, base.a); return; }
  vec3 n = normalize(vNor);
  if (!gl_FrontFacing) n = -n;
  float diff = max(dot(n, uSun), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 col = base.rgb * (0.38 + 0.22 * hemi + 0.5 * diff);
  for (int i = 0; i < 4; i++) {
    if (float(i) < uLampCount) {
      vec3 d = uLamps[i] - vWorld;
      float dist = length(d);
      float l = max(dot(n, d / dist), 0.0) / (1.0 + 30.0 * dist * dist);
      col += base.rgb * vec3(1.0, 0.82, 0.45) * l * 1.1;
    }
  }
  gl_FragColor = vec4(col + uEmissive, base.a);
}`;

  function hex(c) {
    if (Array.isArray(c)) return c;
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  // ------------------------------------------------------------ 3D renderer
  class Renderer3D {
    constructor(canvas) {
      const gl = canvas.getContext("webgl", { antialias: true, alpha: false }) || canvas.getContext("experimental-webgl");
      if (!gl) throw new Error("no webgl");
      this.gl = gl; this.canvas = canvas;
      const sh = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      this.prog = p;
      this.loc = {};
      for (const a of ["aPos", "aNor", "aUV"]) this.loc[a] = gl.getAttribLocation(p, a);
      for (const u of ["uModel", "uViewProj", "uNormalMat", "uColor", "uEmissive", "uUnlit", "uUseTex", "uTex", "uSun", "uLamps", "uLampCount"]) this.loc[u] = gl.getUniformLocation(p, u);
      this.meshes = { box: this.upload(boxMesh()), cyl: this.upload(cylMesh(28)), sphere: this.upload(sphereMesh(12, 18)), plane: this.upload(planeMesh()) };
      this.lineBuf = gl.createBuffer();
      this.floorTex = null;
      gl.enable(gl.DEPTH_TEST);
    }
    upload(mesh) {
      const gl = this.gl;
      const mk = (data, target, Type) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, new Type(data), gl.STATIC_DRAW); return b; };
      return { p: mk(mesh.P, gl.ARRAY_BUFFER, Float32Array), n: mk(mesh.N, gl.ARRAY_BUFFER, Float32Array), u: mk(mesh.U, gl.ARRAY_BUFFER, Float32Array),
               i: mk(mesh.I, gl.ELEMENT_ARRAY_BUFFER, Uint16Array), count: mesh.I.length };
    }
    setFloor(canvas2d) {
      const gl = this.gl;
      if (!this.floorTex) this.floorTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.floorTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    begin(view, proj, lamps) {
      const gl = this.gl, c = this.canvas;
      gl.viewport(0, 0, c.width, c.height);
      gl.clearColor(0.93, 0.93, 0.91, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(this.loc.uViewProj, false, M.mul(proj, view));
      const s = [0.45, 0.8, 0.35], l = Math.hypot(...s);
      gl.uniform3f(this.loc.uSun, s[0] / l, s[1] / l, s[2] / l);
      const arr = new Float32Array(12);
      lamps.slice(0, 4).forEach((p, i) => arr.set(p, i * 3));
      gl.uniform3fv(this.loc.uLamps, arr);
      gl.uniform1f(this.loc.uLampCount, Math.min(4, lamps.length));
      gl.uniform1i(this.loc.uTex, 0);
    }
    draw(meshName, model, color, opts) {
      const gl = this.gl, L = this.loc, mesh = this.meshes[meshName];
      opts = opts || {};
      const c = hex(color);
      gl.uniformMatrix4fv(L.uModel, false, model);
      gl.uniformMatrix3fv(L.uNormalMat, false, M.normal(model));
      gl.uniform4f(L.uColor, c[0], c[1], c[2], opts.alpha === undefined ? 1 : opts.alpha);
      const e = opts.emissive || [0, 0, 0];
      gl.uniform3f(L.uEmissive, e[0], e[1], e[2]);
      gl.uniform1f(L.uUnlit, opts.unlit ? 1 : 0);
      gl.uniform1f(L.uUseTex, opts.tex ? 1 : 0);
      if (opts.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.floorTex); }
      if (opts.alpha !== undefined && opts.alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
      this.bindAttr(mesh.p, L.aPos, 3); this.bindAttr(mesh.n, L.aNor, 3); this.bindAttr(mesh.u, L.aUV, 2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.i);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      if (opts.alpha !== undefined && opts.alpha < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
    }
    bindAttr(buf, loc, n) {
      if (loc < 0) return;
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0);
    }
    lines(points, color, alpha, strip) {
      if (points.length < 6) return;
      const gl = this.gl, L = this.loc, c = hex(color);
      gl.uniformMatrix4fv(L.uModel, false, M.ident());
      gl.uniformMatrix3fv(L.uNormalMat, false, M.normal(M.ident()));
      gl.uniform4f(L.uColor, c[0], c[1], c[2], alpha);
      gl.uniform3f(L.uEmissive, 0, 0, 0);
      gl.uniform1f(L.uUnlit, 1); gl.uniform1f(L.uUseTex, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);
      if (L.aNor >= 0) gl.disableVertexAttribArray(L.aNor);
      if (L.aUV >= 0) gl.disableVertexAttribArray(L.aUV);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(strip ? gl.LINE_STRIP : gl.LINES, 0, points.length / 3);
      gl.disable(gl.BLEND);
    }
  }

  // ------------------------------------------------------------ world helpers
  function worldBounds(world) {
    const [W, H] = world.arena || [2, 2];
    return { W, H, margin: 0.35 };
  }
  function boxesOf(world) {
    const [W, H] = world.arena || [2, 2], th = 0.05;
    const walls = [[0, H / 2 + th / 2, W + 2 * th, th], [0, -H / 2 - th / 2, W + 2 * th, th], [-W / 2 - th / 2, 0, th, H], [W / 2 + th / 2, 0, th, H]];
    return { walls, boxes: world.boxes || [] };
  }

  // Paint the floor (also used for the 2D map).
  function paintFloor(ctx, world, pxPerM, opts) {
    const { W, H, margin } = worldBounds(world);
    const TW = W + 2 * margin, TH = H + 2 * margin;
    const X = (x) => (x + TW / 2) * pxPerM, Y = (y) => (TH / 2 - y) * pxPerM;
    ctx.fillStyle = COL.outside; ctx.fillRect(0, 0, TW * pxPerM, TH * pxPerM);
    ctx.fillStyle = COL.floor; ctx.fillRect(X(-W / 2), Y(H / 2), W * pxPerM, H * pxPerM);
    ctx.save();
    ctx.beginPath(); ctx.rect(X(-W / 2), Y(H / 2), W * pxPerM, H * pxPerM); ctx.clip();
    for (let gx = -Math.floor(W / 0.1) * 0.1; gx <= W / 2 + 1e-6; gx += 0.1) {
      const major = Math.abs(Math.round(gx * 10) % 5) === 0;
      ctx.strokeStyle = major ? COL.gridMajor : COL.grid; ctx.lineWidth = major ? Math.max(1, pxPerM * 0.003) : Math.max(0.5, pxPerM * 0.0015);
      ctx.beginPath(); ctx.moveTo(X(gx), Y(H / 2)); ctx.lineTo(X(gx), Y(-H / 2)); ctx.stroke();
    }
    for (let gy = -Math.floor(H / 0.1) * 0.1; gy <= H / 2 + 1e-6; gy += 0.1) {
      const major = Math.abs(Math.round(gy * 10) % 5) === 0;
      ctx.strokeStyle = major ? COL.gridMajor : COL.grid; ctx.lineWidth = major ? Math.max(1, pxPerM * 0.003) : Math.max(0.5, pxPerM * 0.0015);
      ctx.beginPath(); ctx.moveTo(X(-W / 2), Y(gy)); ctx.lineTo(X(W / 2), Y(gy)); ctx.stroke();
    }
    // light pools
    for (const l of world.lights || []) {
      const g = ctx.createRadialGradient(X(l[0]), Y(l[1]), 0, X(l[0]), Y(l[1]), 0.45 * pxPerM);
      g.addColorStop(0, "rgba(255,214,110,0.55)"); g.addColorStop(1, "rgba(255,214,110,0)");
      ctx.fillStyle = g; ctx.fillRect(X(l[0] - 0.5), Y(l[1] + 0.5), pxPerM, pxPerM);
    }
    for (const z of world.zones || []) {
      ctx.fillStyle = COL.zone; ctx.strokeStyle = COL.zoneEdge; ctx.lineWidth = Math.max(1.5, pxPerM * 0.006);
      ctx.setLineDash([pxPerM * 0.02, pxPerM * 0.015]);
      ctx.beginPath(); ctx.arc(X(z[0]), Y(z[1]), z[2] * pxPerM, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }
    const lw = (world.line_width || 0.025) * pxPerM;
    for (const ln of world.lines || []) {
      const pts = ln.points || ln;
      ctx.strokeStyle = COL.tape; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.lineCap = "butt";
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      if (ln.closed) ctx.closePath();
      ctx.stroke();
    }
    // start marker
    if (world.start && !(opts && opts.noStart)) {
      const [sx, sy, sh] = world.start, a = sh * Math.PI / 180;
      ctx.strokeStyle = "rgba(145,0,0,0.5)"; ctx.lineWidth = Math.max(1, pxPerM * 0.004);
      ctx.setLineDash([pxPerM * 0.012, pxPerM * 0.01]);
      ctx.beginPath(); ctx.arc(X(sx), Y(sy), 0.085 * pxPerM, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(X(sx + 0.05 * Math.cos(a)), Y(sy + 0.05 * Math.sin(a)));
      ctx.lineTo(X(sx + 0.12 * Math.cos(a)), Y(sy + 0.12 * Math.sin(a))); ctx.stroke();
    }
    ctx.restore();
    return { X, Y, TW, TH };
  }

  // 2D top-down map: used as a preview and as the no-WebGL fallback.
  function drawMap(canvas, world, pose, trail) {
    const ctx = canvas.getContext("2d");
    const { W, H, margin } = worldBounds(world);
    const TW = W + 2 * margin, TH = H + 2 * margin;
    const scale = Math.min(canvas.width / TW, canvas.height / TH);
    ctx.save();
    ctx.fillStyle = "#e7e5df"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate((canvas.width - TW * scale) / 2, (canvas.height - TH * scale) / 2);
    const { X, Y } = paintFloor(ctx, world, scale, { noStart: !!pose });
    const { walls, boxes } = boxesOf(world);
    ctx.fillStyle = "#8d877c";
    for (const [cx, cy, bw, bh] of walls) ctx.fillRect(X(cx - bw / 2), Y(cy + bh / 2), bw * scale, bh * scale);
    ctx.fillStyle = "#b59c7a";
    for (const [cx, cy, bw, bh] of boxes) ctx.fillRect(X(cx - bw / 2), Y(cy + bh / 2), bw * scale, bh * scale);
    ctx.fillStyle = "#b5543c";
    for (const [cx, cy, r] of world.cylinders || []) { ctx.beginPath(); ctx.arc(X(cx), Y(cy), r * scale, 0, Math.PI * 2); ctx.fill(); }
    for (const l of world.lights || []) {
      ctx.fillStyle = "#ffd24a"; ctx.strokeStyle = "#a07800"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(l[0]), Y(l[1]), 0.035 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (trail && trail.length > 1) {
      ctx.strokeStyle = "rgba(145,0,0,0.6)"; ctx.lineWidth = Math.max(1.5, scale * 0.005);
      ctx.beginPath(); trail.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
    }
    const [rx, ry, rth] = pose || [world.start[0], world.start[1], world.start[2] * Math.PI / 180];
    ctx.save();
    ctx.translate(X(rx), Y(ry)); ctx.rotate(-rth);
    ctx.fillStyle = COL.accent; ctx.strokeStyle = "#3a0000"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-0.08 * scale, -0.055 * scale, 0.16 * scale, 0.11 * scale, 0.02 * scale) : ctx.rect(-0.08 * scale, -0.055 * scale, 0.16 * scale, 0.11 * scale);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1b1b1b";
    ctx.fillRect(-0.033 * scale, -0.08 * scale, 0.066 * scale, 0.02 * scale);
    ctx.fillRect(-0.033 * scale, 0.06 * scale, 0.066 * scale, 0.02 * scale);
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.moveTo(0.075 * scale, 0); ctx.lineTo(0.03 * scale, -0.03 * scale); ctx.lineTo(0.03 * scale, 0.03 * scale); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // ------------------------------------------------------------ the player
  const fmt = (v, d) => (typeof v === "number" ? v.toFixed(d) : "-");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  class Player {
    constructor() {
      this.root = el("div", "rv");
      this.root.setAttribute("aria-label", "Robot simulation playback");
      const stage = el("div", "rv-stage");
      this.canvas = el("canvas", "rv-canvas");
      this.canvas.setAttribute("role", "img");
      this.canvas.setAttribute("aria-label", "3D view of the robot. Drag to rotate, scroll or pinch to zoom.");
      this.hud = el("div", "rv-hud");
      this.flash = el("div", "rv-flash");
      stage.append(this.canvas, this.hud, this.flash);

      const bar = el("div", "rv-controls");
      this.playBtn = el("button", "rv-btn rv-play", "❚❚"); this.playBtn.type = "button"; this.playBtn.setAttribute("aria-label", "Play or pause");
      this.restartBtn = el("button", "rv-btn", "↺"); this.restartBtn.type = "button"; this.restartBtn.setAttribute("aria-label", "Replay from the start");
      this.scrub = el("input", "rv-scrub"); this.scrub.type = "range"; this.scrub.min = 0; this.scrub.max = 1000; this.scrub.value = 0; this.scrub.setAttribute("aria-label", "Playback position");
      this.timeLbl = el("span", "rv-time", "0.0 s");
      this.speedSel = el("select", "rv-select"); this.speedSel.setAttribute("aria-label", "Playback speed");
      for (const s of [0.5, 1, 2, 4]) { const o = el("option", "", s + "×"); o.value = s; if (s === 1) o.selected = true; this.speedSel.append(o); }
      this.camBtns = {};
      const cams = el("div", "rv-seg");
      for (const [k, label] of [["follow", "Follow"], ["free", "Free"], ["top", "Top"]]) {
        const b = el("button", "rv-segbtn", label); b.type = "button"; b.dataset.cam = k;
        b.addEventListener("click", () => this.setCam(k));
        this.camBtns[k] = b; cams.append(b);
      }
      bar.append(this.playBtn, this.restartBtn, this.scrub, this.timeLbl, this.speedSel, cams);
      this.trialBar = el("div", "rv-trials");

      this.tele = el("div", "rv-tele");
      this.chartWrap = el("div", "rv-chartwrap");
      this.chartTabs = el("div", "rv-charttabs");
      this.chart = el("canvas", "rv-chart");
      this.chart.setAttribute("role", "img");
      this.chartWrap.append(this.chartTabs, this.chart);
      this.console = el("pre", "rv-console");
      this.console.setAttribute("aria-live", "off");
      this.root.append(this.trialBar, stage, bar, this.tele, this.chartWrap, this.console);

      try { this.r3 = new Renderer3D(this.canvas); } catch (e) { this.r3 = null; this.ctx2d = this.canvas.getContext("2d"); }
      this.runs = []; this.run = null; this.t = 0; this.playing = false; this.speed = 1; this.cam = "follow";
      this.camState = { az: 0, el: 0.7, dist: 1.6, target: [0, 0, 0] };
      this.followCam = { az: 0, el: 0.55, dist: 0.75 };
      this.dirty = true;

      this.playBtn.addEventListener("click", () => this.toggle());
      this.restartBtn.addEventListener("click", () => { this.t = 0; this.play(); });
      this.scrub.addEventListener("input", () => { if (this.run) { this.t = this.scrub.value / 1000 * this.duration(); this.pause(); this.dirty = true; } });
      this.speedSel.addEventListener("change", () => { this.speed = parseFloat(this.speedSel.value); });
      this.chart.addEventListener("click", (ev) => {
        if (!this.run) return;
        const r = this.chart.getBoundingClientRect();
        const f = (ev.clientX - r.left - this.chartPad) / (r.width - this.chartPad - 8);
        this.t = Math.max(0, Math.min(1, f)) * this.duration(); this.pause(); this.dirty = true;
      });
      this.bindPointer();
      this.loop = this.loop.bind(this);
      this.last = performance.now();
      requestAnimationFrame(this.loop);
      if (window.ResizeObserver) new ResizeObserver(() => { this.resize(); }).observe(this.canvas);
    }

    // -- loading
    load(runs, showIndex) {
      this.runs = runs;
      this.trialBar.innerHTML = "";
      if (runs.length > 1) {
        runs.forEach((r, i) => {
          const b = el("button", "rv-trial", r.label || ("Run " + (i + 1)));
          b.type = "button";
          b.addEventListener("click", () => this.select(i, true));
          this.trialBar.append(b);
        });
      }
      this.select(showIndex || 0, true);
    }
    select(i, autoplay) {
      this.idx = i;
      this.run = this.runs[i];
      [...this.trialBar.children].forEach((b, j) => b.classList.toggle("is-on", j === i));
      const w = this.run.world;
      this.lamps = (w.lights || []).map((l) => [l[0], LIGHT_Z, -l[1]]);
      this.buildFloor(w);
      this.buildTelemetry(w);
      this.chartGroup = w.chart || ((w.lines && w.lines.length) ? "line" : (w.lights && w.lights.length) ? "light" : "motors");
      this.buildChartTabs(w);
      const { W, H } = worldBounds(w);
      this.overview = { az: 0, el: 0.95, dist: Math.max(W, H * 1.25) * 1.05 + 0.5, target: [0, 0, 0.05] };
      if (this.cam !== "follow") this.setCam(this.cam, true);
      else this.setCam("follow", true);
      this.t = 0;
      this.resize();
      this.drawChart();
      this.dirty = true;
      if (autoplay) this.play(); else this.pause();
    }
    buildFloor(w) {
      const { W, H, margin } = worldBounds(w);
      const TW = W + 2 * margin, TH = H + 2 * margin;
      const px = Math.min(1100, Math.floor(2048 / Math.max(TW, TH)));
      const c = document.createElement("canvas");
      c.width = Math.round(TW * px); c.height = Math.round(TH * px);
      paintFloor(c.getContext("2d"), w, px);
      if (this.r3) this.r3.setFloor(c);
    }
    duration() { const f = this.run.frames; return f[f.length - 1][0]; }

    // -- playback
    play() { if (this.run) { if (this.t >= this.duration() - 1e-3) this.t = 0; this.playing = true; this.playBtn.textContent = "❚❚"; } }
    pause() { this.playing = false; this.playBtn.textContent = "▶"; this.dirty = true; }
    toggle() { this.playing ? this.pause() : this.play(); }
    frameAt(t) {
      const f = this.run.frames;
      let lo = 0, hi = f.length - 1;
      if (t <= f[0][0]) return [f[0], f[0], 0];
      if (t >= f[hi][0]) return [f[hi], f[hi], 0];
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (f[mid][0] <= t) lo = mid; else hi = mid; }
      const a = f[lo], b = f[hi];
      return [a, b, (t - a[0]) / Math.max(1e-6, b[0] - a[0])];
    }
    pose(t) {
      const [a, b, k] = this.frameAt(t);
      const lerp = (i) => a[i] + (b[i] - a[i]) * k;
      return { x: lerp(1), y: lerp(2), th: lerp(3), al: lerp(4), ar: lerp(5), f: k < 0.5 ? a : b };
    }
    loop(now) {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (this.run && this.playing) {
        this.t += dt * this.speed;
        if (this.t >= this.duration()) { this.t = this.duration(); this.pause(); }
        this.dirty = true;
      }
      if (this.dirty && this.run && this.root.isConnected) { this.render(); this.dirty = false; }
      requestAnimationFrame(this.loop);
    }

    // -- camera
    setCam(k, quiet) {
      this.cam = k;
      for (const [n, b] of Object.entries(this.camBtns)) b.classList.toggle("is-on", n === k);
      if (k === "free" && this.overview && !quiet) Object.assign(this.camState, JSON.parse(JSON.stringify(this.overview)));
      if (k === "free" && quiet && this.overview) Object.assign(this.camState, JSON.parse(JSON.stringify(this.overview)));
      if (k === "top" && this.overview) Object.assign(this.camState, { az: 0, el: 1.5, dist: this.overview.dist * 1.05, target: [0, 0, 0] });
      this.dirty = true;
    }
    bindPointer() {
      const pts = new Map();
      let pinch0 = 0;
      const c = this.canvas;
      c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [p, q] = [...pts.values()]; pinch0 = Math.hypot(p[0] - q[0], p[1] - q[1]); } });
      c.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId);
        const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const cs = this.cam === "follow" ? this.followCam : this.camState;
        if (this.cam === "top") this.setCam("free", true), Object.assign(this.camState, { el: 1.45 });
        if (pts.size === 2) {
          const [p, q] = [...pts.values()];
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (pinch0) cs.dist = Math.max(0.25, Math.min(8, cs.dist * pinch0 / d));
          pinch0 = d;
        } else {
          cs.az -= dx * 0.008;
          cs.el = Math.max(0.12, Math.min(1.53, cs.el + dy * 0.006));
        }
        this.dirty = true;
      });
      const up = (e) => { pts.delete(e.pointerId); pinch0 = 0; };
      c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
      c.addEventListener("wheel", (e) => {
        e.preventDefault();
        const cs = this.cam === "follow" ? this.followCam : this.camState;
        cs.dist = Math.max(0.25, Math.min(8, cs.dist * Math.exp(e.deltaY * 0.0012)));
        this.dirty = true;
      }, { passive: false });
    }
    cameraMatrices(p) {
      const c = this.canvas, aspect = c.width / Math.max(1, c.height);
      let az, elv, dist, target;
      if (this.cam === "follow") {
        const fc = this.followCam;
        az = Math.atan2(-Math.cos(p.th), Math.sin(p.th)) + fc.az;
        elv = fc.el; dist = fc.dist; target = [p.x, 0.04, -p.y];
      } else {
        ({ az, el: elv, dist, target } = this.camState);
      }
      const eye = [target[0] + dist * Math.cos(elv) * Math.sin(az), target[1] + dist * Math.sin(elv), target[2] + dist * Math.cos(elv) * Math.cos(az)];
      const up = elv > 1.5 ? [-Math.sin(az), 0, -Math.cos(az)] : [0, 1, 0];
      return { view: M.lookAt(eye, target, up), proj: M.perspective(0.8, aspect, 0.02, 40) };
    }
    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (w && h && (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr))) {
        this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      }
      const cw = this.chart.clientWidth, ch = this.chart.clientHeight;
      if (cw && ch && (this.chart.width !== Math.round(cw * dpr) || this.chart.height !== Math.round(ch * dpr))) {
        this.chart.width = Math.round(cw * dpr); this.chart.height = Math.round(ch * dpr);
        this.drawChart();
      }
      this.dirty = true;
    }

    // -- drawing
    render() {
      const p = this.pose(this.t);
      if (this.r3) this.render3D(p); else this.render2D(p);
      this.updateHud(p);
      this.updateTelemetry(p.f);
      this.updateConsole();
      this.drawPlayhead();
      this.scrub.value = Math.round(this.t / Math.max(1e-6, this.duration()) * 1000);
      this.timeLbl.textContent = this.t.toFixed(1) + " s";
    }
    render2D(p) {
      const trail = this.run.frames.filter((f) => f[0] <= this.t).map((f) => [f[1], f[2]]);
      drawMap(this.canvas, this.run.world, [p.x, p.y, p.th], trail);
    }
    render3D(p) {
      const R = this.r3, w = this.run.world;
      const { view, proj } = this.cameraMatrices(p);
      R.begin(view, proj, this.lamps);
      const { W, H, margin } = worldBounds(w);
      // floor
      R.draw("plane", M.chain(M.T(0, 0, 0), M.S(W + 2 * margin, 1, H + 2 * margin)), [1, 1, 1], { tex: true });
      // walls, boxes, cylinders
      const { walls, boxes } = boxesOf(w);
      for (const [cx, cy, bw, bh] of walls) R.draw("box", M.chain(M.T(cx, 0.05, -cy), M.S(bw, 0.1, bh)), COL.wall);
      for (const [cx, cy, bw, bh] of boxes) R.draw("box", M.chain(M.T(cx, 0.06, -cy), M.S(bw, 0.12, bh)), COL.box);
      for (const [cx, cy, r] of w.cylinders || []) R.draw("cyl", M.chain(M.T(cx, 0.075, -cy), M.S(r, 0.15, r)), COL.cyl);
      // lamps
      for (const l of w.lights || []) {
        R.draw("cyl", M.chain(M.T(l[0], 0.005, -l[1]), M.S(0.035, 0.01, 0.035)), [0.25, 0.25, 0.27]);
        R.draw("cyl", M.chain(M.T(l[0], 0.055, -l[1]), M.S(0.008, 0.1, 0.008)), [0.55, 0.55, 0.58]);
        R.draw("sphere", M.chain(M.T(l[0], LIGHT_Z, -l[1]), M.S(0.03, 0.03, 0.03)), [1, 0.86, 0.35], { unlit: true, emissive: [0.2, 0.15, 0.0] });
        R.draw("sphere", M.chain(M.T(l[0], LIGHT_Z, -l[1]), M.S(0.065, 0.065, 0.065)), [1, 0.9, 0.5], { unlit: true, alpha: 0.22 });
      }
      // trail
      const trail = [];
      for (const f of this.run.frames) { if (f[0] > this.t) break; trail.push(f[1], 0.003, -f[2]); }
      trail.push(p.x, 0.003, -p.y);
      R.lines(trail, COL.accent, 0.7, true);
      this.drawRobot(R, p);
    }
    drawRobot(R, p) {
      const f = p.f;
      const base = M.chain(M.T(p.x, 0, -p.y), M.RY(p.th));
      const part = (mesh, tx, ty, tz, sx, sy, sz, color, opts, extra) =>
        R.draw(mesh, extra ? M.chain(base, M.T(tx, ty, tz), extra, M.S(sx, sy, sz)) : M.chain(base, M.T(tx, ty, tz), M.S(sx, sy, sz)), color, opts);
      // shadow
      R.draw("cyl", M.chain(M.T(p.x, 0.0015, -p.y), M.RY(p.th), M.S(0.095, 0.001, 0.075)), [0, 0, 0], { alpha: 0.22, unlit: true });
      // chassis plates and standoffs
      part("box", 0, 0.042, 0, 0.165, 0.005, 0.112, "#8f1d1d");
      part("box", -0.005, 0.078, 0, 0.13, 0.004, 0.1, "#a32a2a");
      for (const [sx, sz] of [[0.055, 0.04], [0.055, -0.04], [-0.06, 0.04], [-0.06, -0.04]]) part("cyl", sx, 0.06, sz, 0.004, 0.034, 0.004, "#c9a64a");
      // battery pack and Pico
      part("box", -0.03, 0.057, 0, 0.068, 0.024, 0.052, "#1d1d1f");
      part("box", 0.02, 0.0815, 0, 0.051, 0.003, 0.021, "#1f7a3a");
      part("box", 0.0, 0.084, 0, 0.012, 0.002, 0.012, "#2a2a2a");
      part("box", 0.046, 0.0835, 0, 0.006, 0.004, 0.008, "#c0c0c0");
      // motors
      part("box", 0.0, 0.028, 0.034, 0.066, 0.022, 0.022, "#f1c232");
      part("box", 0.0, 0.028, -0.034, 0.066, 0.022, 0.022, "#f1c232");
      // wheels: left wheel is at robot +y = GL -Z
      for (const [side, ang] of [[-1, p.al], [1, p.ar]]) {
        const z = side * 0.068;
        const spin = M.RZ(-ang);
        R.draw("cyl", M.chain(base, M.T(0, 0.033, z), M.RX(Math.PI / 2), M.S(0.033, 0.02, 0.033)), "#1a1a1a");
        R.draw("cyl", M.chain(base, M.T(0, 0.033, z), M.RX(Math.PI / 2), M.S(0.021, 0.0215, 0.021)), "#d8d4cc");
        R.draw("box", M.chain(base, M.T(0, 0.033, z), spin, M.S(0.05, 0.007, 0.0225)), "#efe9dd");
        R.draw("box", M.chain(base, M.T(0, 0.033, z), spin, M.S(0.007, 0.05, 0.0225)), "#efe9dd");
      }
      // caster
      part("sphere", -0.066, 0.011, 0, 0.011, 0.011, 0.011, "#b9b9b9");
      part("box", -0.066, 0.03, 0, 0.018, 0.022, 0.018, "#3a3a3a");
      // light sensors (glow with their reading)
      const lights = this.run.world.lights && this.run.world.lights.length;
      for (const [z, v] of [[-0.035, f[8]], [0.035, f[9]]]) {
        const g = lights ? Math.min(1, v / 3.3) : 0;
        part("cyl", 0.067, 0.05, z, 0.0055, 0.01, 0.0055, "#d9481f", { emissive: [0.9 * g, 0.75 * g, 0.2 * g] });
      }
      // ultrasonic sensor
      part("box", 0.085, 0.052, 0, 0.004, 0.022, 0.046, "#1e4fa3");
      for (const z of [-0.013, 0.013]) R.draw("cyl", M.chain(base, M.T(0.093, 0.052, z), M.RZ(Math.PI / 2), M.S(0.0085, 0.012, 0.0085)), "#cfd3d6");
      // side IR sensors
      for (const z of [-0.057, 0.057]) part("box", 0.0, 0.05, z, 0.016, 0.012, 0.006, "#202020");
      // line sensors underneath (red LEDs)
      for (const z of [-0.012, 0.012]) part("box", 0.07, 0.006, z, 0.008, 0.004, 0.006, "#ff3030", { unlit: true });
      // bump flash
      if (f[15]) part("box", 0.095, 0.045, 0, 0.006, 0.03, 0.1, "#ff4040", { unlit: true, alpha: 0.6 });
      // sensor beams
      const beams = [];
      const ox = p.x + 0.07 * Math.cos(p.th), oy = p.y + 0.07 * Math.sin(p.th);
      const dF = f[10];
      if (dF < 199) {
        for (const a of DIST_CONE) {
          const ang = p.th + a * Math.PI / 180, d = dF / 100 / Math.cos(a * Math.PI / 180);
          beams.push(ox, 0.052, -oy, ox + d * Math.cos(ang), 0.052, -(oy + d * Math.sin(ang)));
        }
      }
      R.lines(beams, "#ff2a2a", 0.45, false);
      if (this.run.world.side_beams) {
        const sb = [];
        for (const [s, v] of [[1, f[11]], [-1, f[12]]]) {
          if (v >= 199) continue;
          const sx = p.x - s * 0.055 * Math.sin(p.th), sy = p.y + s * 0.055 * Math.cos(p.th);
          const ang = p.th + s * Math.PI / 2, d = v / 100;
          sb.push(sx, 0.05, -sy, sx + d * Math.cos(ang), 0.05, -(sy + d * Math.sin(ang)));
        }
        R.lines(sb, "#ff8a1a", 0.6, false);
      }
    }
    updateHud(p) {
      const r = this.run;
      let msg = "";
      if (r.error && this.t >= r.script_end - 1e-3) msg = "⚠ Your code stopped with an error";
      else if (p.f[15]) msg = "💥 Bump!";
      this.flash.textContent = msg;
      this.flash.classList.toggle("is-on", !!msg);
      this.hud.textContent = (r.label ? r.label + "  ·  " : "") + "t = " + this.t.toFixed(2) + " s";
    }

    // -- telemetry
    buildTelemetry(w) {
      this.tele.innerHTML = "";
      const items = [["motors", "Motors L / R"], ["heading", "Heading"], ["dist", "Distance ahead"]];
      if (w.side_beams) items.push(["side", "Distance L / R"]);
      if (w.lights && w.lights.length) items.push(["light", "Light L / R"]);
      if (w.lines && w.lines.length) items.push(["line", "Line L / R"]);
      items.push(["enc", "Encoders L / R"]);
      this.teleEls = {};
      for (const [k, label] of items) {
        const box = el("div", "rv-ti"), v = el("div", "rv-tv");
        box.append(el("div", "rv-tl", label), v);
        if (k === "motors" || k === "light" || k === "line") {
          const bars = el("div", "rv-bars");
          const b1 = el("span", "rv-bar"), b2 = el("span", "rv-bar");
          b1.append(el("i")); b2.append(el("i")); bars.append(b1, b2); box.append(bars);
          this.teleEls[k + "Bars"] = [b1.firstChild, b2.firstChild];
        }
        this.teleEls[k] = v;
        this.tele.append(box);
      }
    }
    updateTelemetry(f) {
      const T = this.teleEls;
      const pct = (u) => Math.round(u * 100);
      T.motors.textContent = pct(f[6]) + "% / " + pct(f[7]) + "%";
      setBar(T.motorsBars[0], f[6], true); setBar(T.motorsBars[1], f[7], true);
      T.heading.textContent = fmt(f[16], 0) + "°";
      T.dist.textContent = f[10] >= 199 ? "> 200 cm" : fmt(f[10], 1) + " cm";
      if (T.side) T.side.textContent = (f[11] >= 199 ? ">200" : fmt(f[11], 0)) + " / " + (f[12] >= 199 ? ">200" : fmt(f[12], 0)) + " cm";
      if (T.light) { T.light.textContent = fmt(f[8], 2) + " / " + fmt(f[9], 2) + " V"; setBar(T.lightBars[0], f[8] / 3.3); setBar(T.lightBars[1], f[9] / 3.3); }
      if (T.line) { T.line.textContent = fmt(f[13], 0) + " / " + fmt(f[14], 0); setBar(T.lineBars[0], f[13] / 100); setBar(T.lineBars[1], f[14] / 100); }
      T.enc.textContent = f[17] + " / " + f[18];
    }
    updateConsole() {
      const lines = (this.run.prints || []).filter((l) => l[0] <= this.t + 1e-6);
      const key = this.idx + ":" + lines.length + ":" + (this.run.error && this.t >= this.run.script_end - 1e-3 ? "e" : "");
      if (key === this.consoleKey) return;
      this.consoleKey = key;
      this.console.textContent = "";
      for (const [t, text] of lines) {
        const row = el("span", "rv-cl");
        row.append(el("span", "rv-ct", t.toFixed(2).padStart(6) + "  "), document.createTextNode(text + "\n"));
        this.console.append(row);
      }
      if (this.run.error && this.t >= this.run.script_end - 1e-3) this.console.append(el("span", "rv-cerr", this.run.error + "\n"));
      if (!this.console.textContent) this.console.append(el("span", "rv-cempty", "Anything your code prints appears here, in time with the robot."));
      this.console.scrollTop = this.console.scrollHeight;
    }

    // -- chart
    buildChartTabs(w) {
      this.chartTabs.innerHTML = "";
      const groups = [["motors", "Motors"], ["distance", "Distance"], ["heading", "Heading"], ["encoder", "Encoders"]];
      if (w.lights && w.lights.length) groups.splice(1, 0, ["light", "Light"]);
      if (w.lines && w.lines.length) groups.splice(1, 0, ["line", "Line"]);
      for (const [k, label] of groups) {
        const b = el("button", "rv-ctab" + (k === this.chartGroup ? " is-on" : ""), label);
        b.type = "button";
        b.addEventListener("click", () => { this.chartGroup = k; [...this.chartTabs.children].forEach((c) => c.classList.toggle("is-on", c === b)); this.drawChart(); this.dirty = true; });
        this.chartTabs.append(b);
      }
    }
    series() {
      const g = this.chartGroup;
      const S = {
        motors: { cols: [6, 7], names: ["left motor", "right motor"], lo: -1, hi: 1, unit: "", scale: 100 },
        light: { cols: [8, 9], names: ["left light", "right light"], lo: 0, hi: 3.3, unit: " V", scale: 1 },
        line: { cols: [13, 14], names: ["left line", "right line"], lo: 0, hi: 100, unit: "", scale: 1 },
        distance: { cols: this.run.world.side_beams ? [10, 11, 12] : [10], names: ["front", "left", "right"], lo: 0, hi: null, unit: " cm", scale: 1 },
        heading: { cols: [16], names: ["heading"], lo: null, hi: null, unit: "°", scale: 1 },
        encoder: { cols: [17, 18], names: ["left ticks", "right ticks"], lo: null, hi: null, unit: "", scale: 1 },
      }[g];
      return S;
    }
    drawChart() {
      if (!this.run) return;
      const c = this.chart, ctx = c.getContext("2d");
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const Wc = c.width / dpr, Hc = c.height / dpr;
      if (!Wc || !Hc) return;
      const S = this.series(), F = this.run.frames, T = this.duration() || 1;
      let lo = S.lo, hi = S.hi;
      const vals = F.flatMap((f) => S.cols.map((i) => f[i]));
      if (lo === null) lo = Math.min(...vals);
      if (hi === null) hi = Math.max(...vals.filter((v) => v < 199));
      if (!(hi > lo)) { hi = lo + 1; }
      const pad = (hi - lo) * 0.08;
      if (S.lo === null) lo -= pad;
      if (S.hi === null) hi += pad;
      this.chartPad = 44;
      const L = this.chartPad, R = Wc - 8, Tp = 8, B = Hc - 18;
      this.chartGeom = { L, R, Tp, B, T };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, Wc, Hc);
      ctx.fillStyle = "#fbfbfa"; ctx.fillRect(L, Tp, R - L, B - Tp);
      ctx.strokeStyle = "#e3e5e8"; ctx.lineWidth = 1; ctx.font = "11px Arial"; ctx.fillStyle = "#6b7280";
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (let i = 0; i <= 4; i++) {
        const v = lo + (hi - lo) * i / 4, y = B - (B - Tp) * i / 4;
        ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
        ctx.fillText((v * S.scale).toFixed(Math.abs(hi - lo) * S.scale < 10 ? 1 : 0), L - 6, y);
      }
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      const step = T > 40 ? 10 : T > 15 ? 5 : T > 6 ? 2 : 1;
      for (let s = 0; s <= T + 1e-6; s += step) { const x = L + (R - L) * s / T; ctx.fillText(s + "s", x, B + 3); }
      const colors = ["#910000", "#1d4ed8", "#15803d"];
      S.cols.forEach((col, k) => {
        ctx.strokeStyle = colors[k]; ctx.lineWidth = 1.6; ctx.beginPath();
        F.forEach((f, i) => {
          const v = Math.min(hi, Math.max(lo, f[col]));
          const x = L + (R - L) * f[0] / T, y = B - (B - Tp) * (v - lo) / (hi - lo);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
      });
      // legend
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      let lx = L + 6;
      S.cols.forEach((col, k) => {
        ctx.fillStyle = colors[k]; ctx.fillRect(lx, Tp + 5, 10, 3);
        ctx.fillStyle = "#374151"; ctx.fillText(S.names[k] + (S.unit ? " (" + S.unit.trim() + ")" : ""), lx + 14, Tp + 1);
        lx += ctx.measureText(S.names[k] + S.unit).width + 34;
      });
      for (const bt of this.run.bumps || []) {
        const x = L + (R - L) * bt / T;
        ctx.fillStyle = "rgba(220,38,38,0.8)"; ctx.fillRect(x - 1, Tp, 2, B - Tp);
      }
      this.chartImage = ctx.getImageData(0, 0, c.width, c.height);
      this.chart.setAttribute("aria-label", "Chart of " + S.names.join(", ") + " over time");
    }
    drawPlayhead() {
      if (!this.chartImage || !this.chartGeom) return;
      const ctx = this.chart.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.putImageData(this.chartImage, 0, 0);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const { L, R, Tp, B, T } = this.chartGeom;
      const x = (L + (R - L) * this.t / T) * dpr;
      ctx.fillStyle = "rgba(17,24,39,0.75)"; ctx.fillRect(x - dpr * 0.75, Tp * dpr, dpr * 1.5, (B - Tp) * dpr);
    }
  }

  function setBar(i, v, signed) {
    if (!i) return;
    if (signed) {
      const a = Math.min(1, Math.abs(v));
      i.style.left = v >= 0 ? "50%" : (50 - a * 50) + "%";
      i.style.width = (a * 50) + "%";
      i.style.background = v >= 0 ? "#910000" : "#1d4ed8";
    } else {
      i.style.left = "0"; i.style.width = Math.max(0, Math.min(1, v)) * 100 + "%";
    }
  }

  window.RoboViewer = { Player, drawMap };
})();
