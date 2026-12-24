// Map drawing. WebGL2 draws land, routes, planes and airports in a handful of calls, whatever the network's size;
// a 2D canvas on top holds text. The world repeats sideways, so Pacific routes are drawn unbroken.
import earcut from './earcut.js';
import { ASPECT, project, curve } from './geo.js';

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
// Owned countries take turns through these, so neighbours are easy to tell apart. No reds: red means trouble.
const OWNED = ['#2c5561', '#4a5a34', '#66512c', '#533f66', '#2f4672', '#2a5f4c', '#5e4a3a'];
export const COL = { sea: '#091219', land: '#1b2831', border: '#33454f', calm: '#8fc3cf', busy: '#f0b24a', packed: '#ff5a4d', plane: '#fbf6ea', text: '#eef3f2', next: '#c9b98f' };

const CAM = `uniform vec4 cam; uniform float off; vec2 toClip(vec2 m){ return vec2((m.x + off - cam.x) * cam.z, -(m.y - cam.y) * cam.w); }`;
const compile = (gl, vs, fs) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp int;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
};

export class View {
  constructor(canvas, labels, world) {
    this.canvas = canvas; this.lc = labels; this.world = world;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'default' });
    if (!this.gl) throw Error('This browser cannot show the map (WebGL 2 is off).');
    this.g2 = labels.getContext('2d'); this.x = .5; this.y = .4; this.z = 1200; this.target = null;
    this.decode(); this.setup(); this.resize();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onLost?.(); });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.lost = false; this.shape = null; this.own = null; this.onBack?.(); });
    this.stats = { calls: 0, planes: 0 };
  }
  decode() {
    const w = this.world, bin = atob(w.xy), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const xy = this.xy = new Uint16Array(bytes.buffer), n = xy.length / 2, rings = []; this.shapes = []; this.lod = [];
    let at = 0, ring = 0;
    for (let i = 0; i < w.polys.length; i += 2) {
      const c = w.polys[i] < 0 ? 255 : w.polys[i]; let x0 = 65535, x1 = 0, y0 = 65535, y1 = 0; const rs = [];
      for (let r = 0; r < w.polys[i + 1]; r++) { const len = w.ringLen[ring++]; rs.push([at, len]); for (let k = 0; k < len; k++) { const a = at + k; if (!r) { x0 = Math.min(x0, xy[a * 2]); x1 = Math.max(x1, xy[a * 2]); y0 = Math.min(y0, xy[a * 2 + 1]); y1 = Math.max(y1, xy[a * 2 + 1]); } } at += len; }
      rings.push({ c, rs, x0, x1, y0, y1 }); if (c !== 255) this.shapes.push({ c, x0, x1, y0, y1, rs });
    }
    const dt = atob(w.detail), level = i => dt.charCodeAt(i >> 2) >> (i % 4 * 2) & 3;
    for (const [min, upTo] of [[2, 2400], [1, 7500], [0, Infinity]]) this.lod.push({ upTo, ...this.mesh(rings, i => level(i) >= min) });
  }
  mesh(polys, keep) {
    const xy = this.xy, P = [], C = [], tri = [], seg = [], segC = [], parts = [], edge = v => v < 8 || v > 65527;
    for (const { c, rs, x0, x1, y0, y1 } of polys) {
      const start = P.length / 2, holes = [], t0 = tri.length, s0 = segC.length;
      rs.forEach(([at, len], r) => {
        const q = []; for (let k = 0; k < len; k++) if (keep(at + k)) q.push(xy[(at + k) * 2], xy[(at + k) * 2 + 1]);
        if (q.length < 6) return; if (r && P.length / 2 === start) return; if (r) holes.push(P.length / 2 - start);
        for (let k = 0; k < q.length; k += 2) { const m = (k + 2) % q.length; P.push(q[k], q[k + 1]); C.push(c); if (Math.abs(q[k] - q[m]) < 30000 && !(edge(q[k]) && edge(q[m]))) { seg.push(q[k], q[k + 1], q[m], q[m + 1]); segC.push(c); } }
      });
      if (P.length / 2 > start) { for (const k of earcut(P.slice(start * 2), holes)) tri.push(k + start); parts.push({ x0: x0 / 65535, x1: x1 / 65535, y0: y0 / 65535, y1: y1 / 65535, t0, t1: tri.length, s0, s1: segC.length }); }
    }
    return { xy: new Uint16Array(P), cid: new Uint16Array(C), tri: new Uint32Array(tri), seg: new Uint16Array(seg), segC: new Uint16Array(segC), parts };
  }
  setup() {
    const gl = this.gl, buf = (d, t = gl.ARRAY_BUFFER, u = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; };
    this.pLand = compile(gl, `layout(location=0) in vec2 p; layout(location=1) in uint c; ${CAM} uniform sampler2D tint; flat out vec4 col; void main(){ col = texelFetch(tint, ivec2(int(c), 0), 0); gl_Position = vec4(toClip(p), 0, 1); }`, `flat in vec4 col; out vec4 o; void main(){ o = vec4(col.rgb, 1); }`);
    this.pCopy = compile(gl, `void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0, 1); }`, `uniform sampler2D tex; out vec4 o; void main(){ o = vec4(texelFetch(tex, ivec2(gl_FragCoord.xy), 0).rgb, 1); }`); this.vNone = gl.createVertexArray();
    this.pLine = compile(gl, `layout(location=0) in vec4 s; layout(location=1) in uint c; ${CAM} uniform vec2 px; uniform sampler2D tint; uniform float width; flat out vec4 col; out float e;
      void main(){ col = texelFetch(tint, ivec2(int(c), 1), 0); vec2 a = toClip(s.xy) * px, b = toClip(s.zw) * px, d = b - a; float l = max(length(d), 1e-4); d /= l; float side = (gl_VertexID & 1) == 0 ? -1. : 1., end = (gl_VertexID & 2) == 0 ? 0. : 1., hw = width * .5 + .6; e = side * hw; gl_Position = vec4((mix(a, b, end) + vec2(-d.y, d.x) * side * hw) / px, 0, 1); }`,
      `flat in vec4 col; in float e; uniform float width; out vec4 o; void main(){ float a = clamp(width * .5 + .5 - abs(e), 0., 1.); o = vec4(col.rgb * a, a); }`);
    this.pRoute = compile(gl, `layout(location=0) in vec4 s; layout(location=1) in float id; ${CAM} uniform vec2 px; uniform sampler2D info; uniform float grow; out float e; flat out vec4 col; out float w2;
      void main(){ int i = int(id); vec4 t = texelFetch(info, ivec2(i & 63, i >> 6), 0); float w = t.a * 255. / 16. * grow; vec2 a = toClip(s.xy) * px, b = toClip(s.zw) * px, d = b - a; float l = max(length(d), 1e-4); d /= l; vec2 n = vec2(-d.y, d.x); float side = (gl_VertexID & 1) == 0 ? -1. : 1.; float end = (gl_VertexID & 2) == 0 ? 0. : 1.; float hw = w * .5 + 1.; vec2 p = mix(a, b, end) + n * side * hw; e = side * hw; w2 = w * .5; col = vec4(t.rgb, 1); gl_Position = vec4(p / px, 0, 1); }`,
      `in float e; in float w2; flat in vec4 col; uniform float fade; out vec4 o; void main(){ float a = clamp(w2 + .5 - abs(e), 0., 1.) * fade; o = vec4(col.rgb * a, a); }`);
    this.pPlane = compile(gl, `layout(location=0) in vec4 q; layout(location=1) in vec4 tint; ${CAM} uniform vec2 px; uniform float size; out vec2 uv; flat out vec4 col; void main(){ vec2 k = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; uv = k * .5 + .5; float c = cos(q.z), s = sin(q.z); vec2 r = vec2(k.x * c - k.y * s, k.x * s + k.y * c) * q.w * size; col = tint; gl_Position = vec4(toClip(q.xy) + r / px, 0, 1); }`,
      `in vec2 uv; flat in vec4 col; uniform sampler2D tex; out vec4 o; void main(){ vec4 t = texture(tex, uv); o = vec4(col.rgb * t.r * t.a, t.a) * col.a; }`);
    this.pPort = compile(gl, `layout(location=0) in vec4 q; layout(location=1) in vec4 f; ${CAM} uniform vec2 px; uniform float size; out vec2 uv; flat out vec4 v; flat out float r; void main(){ vec2 k = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; r = q.z * size; float R = r * 2.6 + 3.; uv = k * R; v = f; gl_Position = vec4(toClip(q.xy) + k * R / px, 0, 1); }`,
      // f.x fill 0..1+, f.y crowd timer 0..1, f.z kind (0 normal, 1 coming soon, 2 not connected), f.w selected
      `in vec2 uv; flat in vec4 v; flat in float r; uniform float time; uniform float dpr; uniform vec3 calm, busy, packed, white, next, sea; out vec4 o;
      vec4 over(vec4 a, vec4 b){ return a + b * (1. - a.a); } vec4 c4(vec3 c, float a){ a = clamp(a, 0., 1.); return vec4(c * a, a); }
      void main(){ float d = length(uv), ang = atan(uv.x, uv.y) / 6.28318 + (uv.x < 0. ? 1. : 0.); o = vec4(0); float th = max(1.6 * dpr, r * .3);
        if (v.z > .5 && v.z < 1.5) { float dash = step(.5, fract(ang * 8. + time * .15)); o = c4(next, (1. - smoothstep(0., 1., abs(d - r) - .7 * dpr)) * (.4 + .6 * dash)); o = over(c4(next, r * .35 - d + .5), o); return; }
        float full = clamp(v.x, 0., 1.); vec3 c = v.x < .75 ? calm : v.x <= 1. ? busy : packed; 
        o = c4(sea, r + 1.2 * dpr - d + .5); vec4 ring = c4(mix(sea, white, .28), .5 + min(d - (r - th), r - d)); vec4 arc = ang < full ? c4(c, .5 + min(d - (r - th), r - d)) : vec4(0);
        o = over(c4(v.z > 1.5 ? busy : white, r * .42 - d + .5), over(arc, over(ring, o)));
        if (v.y > 0.) { float R = r * 1.75, k = .5 + .5 * sin(time * 6.); o = over(o, c4(packed, (.16 + .16 * k) * step(d, R))); if (ang < v.y) o = over(o, c4(packed, 1.3 * dpr - abs(d - R) + .5)); }
        if (v.z > 1.5) { float R = r * (1.2 + .9 * fract(time * .7)); o = over(o, c4(busy, (1. - fract(time * .7)) * clamp(1.2 * dpr - abs(d - R) + .5, 0., 1.))); }
        if (v.w > .5) o = over(o, c4(white, 1. * dpr - abs(d - r * 1.45) + .5)); }`);
    const vao = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; };
    for (const l of this.lod) {
      l.vLand = vao(() => { buf(l.xy); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.UNSIGNED_SHORT, true, 0, 0); buf(l.cid); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 0, 0); buf(l.tri, gl.ELEMENT_ARRAY_BUFFER); });
      l.vLine = vao(() => { l.bSeg = buf(l.seg); gl.enableVertexAttribArray(0); gl.vertexAttribDivisor(0, 1); l.bC = buf(l.segC); gl.enableVertexAttribArray(1); gl.vertexAttribDivisor(1, 1); });
    }
    const inst = (sizes, stride) => { const o = {}; o.vao = vao(() => { o.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); let at = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, at * 4); gl.vertexAttribDivisor(i, 1); at += n; }); }); return o; };
    this.iRoute = inst([4, 1], 5); this.iPlane = inst([4, 4], 8); this.iPort = inst([4, 4], 8); this.iDrag = inst([4, 1], 5);
    const tex = (w, h, d, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.tint = new Uint8Array(256 * 2 * 4); this.tTint = tex(256, 2, this.tint); this.info = new Uint8Array(64 * 64 * 4); this.tInfo = tex(64, 64, this.info);
    this.tPlane = tex(1, 1, null); gl.bindTexture(gl.TEXTURE_2D, this.tPlane); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, planeSprite()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.tBase = tex(1, 1, null); this.fBase = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fBase); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tBase, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.baseKey = null; this.baseW = 0;
    this.planeData = new Float32Array(8 * 1024); this.portData = new Float32Array(8 * 1400);
  }
  // ---------- camera ----------
  resize() {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight; let d = Math.min(2, window.devicePixelRatio || 1); if (cw * ch * d * d > 3.7e6) d = Math.max(1, Math.sqrt(3.7e6 / (cw * ch)));
    this.labels = new Map(); this.stamp = null; this.labelCam = null; this.dpr = d; this.w = cw; this.h = ch; for (const c of [this.canvas, this.lc]) { c.width = Math.round(cw * d); c.height = Math.round(ch * d); } this.minZ = Math.max(cw, Math.min(cw * 2.1, ch * ASPECT * .72), 420); this.maxZ = 60000; this.clamp();
  }
  clamp() { this.z = Math.max(this.minZ, Math.min(this.maxZ, this.z)); this.x -= Math.floor(this.x); const half = this.h / 2 / (this.z / ASPECT); if (half >= .5) this.y = .5 - (this.lift || 0) * ASPECT / this.z; else this.y = Math.max(half - .08, Math.min(1.08 - half, this.y)); }
  toScreen(mx, my) { let dx = mx - this.x; dx -= Math.round(dx); return [dx * this.z + this.w / 2, (my - this.y) * this.z / ASPECT + this.h / 2]; }
  toMap(sx, sy) { return [(sx - this.w / 2) / this.z + this.x, (sy - this.h / 2) * ASPECT / this.z + this.y]; }
  zoomAt(sx, sy, f) { const [mx, my] = this.toMap(sx, sy); this.z = Math.max(this.minZ, Math.min(this.maxZ, this.z * f)); const [nx, ny] = this.toMap(sx, sy); this.x += mx - nx; this.y += my - ny; this.target = null; this.clamp(); }
  pan(dx, dy) { this.x -= dx / this.z; this.y -= dy * ASPECT / this.z; this.target = null; this.clamp(); }
  flyTo(x, y, z = this.z) { this.target = { x, y, z: Math.max(this.minZ, Math.min(this.maxZ, z)) }; }
  fit(points, pad = 90, inset = { l: 0, r: 0, t: 0, b: 0 }) { // points in map space
    if (!points.length) return; const x0 = points[0][0]; let a = 0, b = 0, c = 1, d = 0; for (const [x, y] of points) { let dx = x - x0; dx -= Math.round(dx); a = Math.min(a, dx); b = Math.max(b, dx); c = Math.min(c, y); d = Math.max(d, y); }
    const W = Math.max(80, this.w - inset.l - inset.r - pad * 2), H = Math.max(80, this.h - inset.t - inset.b - pad * 2), z = Math.max(this.minZ, Math.min(9000, W / Math.max(b - a, .004), H * ASPECT / Math.max(d - c, .004)));
    this.flyTo(x0 + (a + b) / 2 + (inset.r - inset.l) / 2 / z, (c + d) / 2 + (inset.b - inset.t) / 2 * ASPECT / z, z);
  }
  glide(dt) { const t = this.target; if (!t) return; const k = 1 - Math.exp(-dt * 7); let dx = t.x - this.x; dx -= Math.round(dx); this.x += dx * k; this.y += (t.y - this.y) * k; this.z *= Math.pow(t.z / this.z, k); if (Math.abs(dx) * this.z < .5 && Math.abs(Math.log(t.z / this.z)) < .002) this.target = null; this.clamp(); }
  countryAt(sx, sy) {
    let [x, y] = this.toMap(sx, sy); x -= Math.floor(x); const X = x * 65535, Y = y * 65535, xy = this.xy; let near = -1, nd = 14 / this.z * 65535;
    for (const s of this.shapes) { if (X < s.x0 - nd || X > s.x1 + nd || Y < s.y0 - nd || Y > s.y1 + nd) continue; let inside = false; for (const [at, len] of s.rs) for (let i = 0, j = len - 1; i < len; j = i++) { const xi = xy[(at + i) * 2], yi = xy[(at + i) * 2 + 1], xj = xy[(at + j) * 2], yj = xy[(at + j) * 2 + 1]; if ((yi > Y) !== (yj > Y) && X < (xj - xi) * (Y - yi) / (yj - yi) + xi) inside = !inside; } if (inside) return s.c; const d = Math.hypot(X - (s.x0 + s.x1) / 2, Y - (s.y0 + s.y1) / 2); if (d < nd) { nd = d; near = s.c; } }
    return near;
  }
  // ---------- data ----------
  attach(game) { this.game = game; this.pos = new Float32Array(game.N * 2); for (const c of game.city) { const p = project(c.lon, c.lat); this.pos[c.id * 2] = p[0]; this.pos[c.id * 2 + 1] = p[1]; } this.curves = []; this.shape = null; this.own = null; }
  syncShape() {
    const g = this.game, key = g.version; if (this.shape === key) return; this.shape = key; const gl = this.gl; let n = 0; this.curves.length = g.routes.length;
    for (const r of g.routes) if (r) { const A = g.city[r.a], B = g.city[r.b]; let c = this.curves[r.id]; if (!c || c.made !== r.made || c.a !== r.a || c.b !== r.b) c = this.curves[r.id] = { made: r.made, a: r.a, b: r.b, n: 0, p: null }; if (!c.p) { c.n = Math.max(3, Math.min(40, Math.ceil(r.km / 200))); c.p = curve(A.lat, A.lon, B.lat, B.lon, c.n); c.x0 = c.x1 = c.p[0]; c.y0 = c.y1 = c.p[1]; for (let i = 0; i <= c.n; i++) { c.x0 = Math.min(c.x0, c.p[i * 2]); c.x1 = Math.max(c.x1, c.p[i * 2]); } } n += c.n; }
    const d = new Float32Array(n * 5); let k = 0; this.spanL = 0; this.spanR = 1; for (const r of g.routes) if (r) { const c = this.curves[r.id]; this.spanL = Math.min(this.spanL, c.x0); this.spanR = Math.max(this.spanR, c.x1); for (let i = 0; i < c.n; i++) { d[k++] = c.p[i * 2]; d[k++] = c.p[i * 2 + 1]; d[k++] = c.p[i * 2 + 2]; d[k++] = c.p[i * 2 + 3]; d[k++] = r.id; } }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.iRoute.buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); this.routeSegs = n; this.infoAt = 0;
  }
  syncTint(hover, now) {
    const g = this.game, key = (g ? g.owned.length : 0) + ':' + hover; if (this.own === key) return; this.own = key; const t = this.tint, set = (row, c, h, k = 1) => { const v = hex(h); for (let i = 0; i < 3; i++) t[(row * 256 + c) * 4 + i] = Math.min(255, v[i] * 255 * k); };
    for (let c = 0; c < this.world.countries.length; c++) { const o = g?.has[c] ? OWNED[g.owned.indexOf(c) % OWNED.length] : null, k = c === hover ? 1.5 : 1, shade = .93 + (c * 37 % 5) * .035; set(0, c, o || COL.land, k * (o ? 1 : shade)); set(1, c, o || COL.border, o ? 1.7 * k : k); } set(0, 255, COL.sea); set(1, 255, COL.sea);
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tTint); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RGBA, gl.UNSIGNED_BYTE, t);
  }
  syncInfo(now, sel) { // colour and width of each route, a few times a second
    if (now < this.infoAt && sel === this.infoSel) return; this.infoAt = now + 250; this.infoSel = sel; const g = this.game, C = [hex(COL.calm), hex(COL.busy), hex(COL.packed), hex('#ffffff')], t = this.info; const n = Math.min(4096, g.routes.length);
    for (let i = 0; i < n; i++) { const r = g.routes[i]; if (!r) continue; const p = g.pressure(r), c = sel === r ? C[3] : p > 1.8 ? C[2] : p > .95 ? C[1] : C[0]; for (let k = 0; k < 3; k++) t[i * 4 + k] = c[k] * 255; t[i * 4 + 3] = Math.min(255, ((1.1 + r.seat * .28 + r.n * .16) * (n > 200 ? Math.max(.55, Math.min(1, this.z / 5200)) : 1) + (p > 1.8 ? 1 : 0) + (sel === r ? 1.4 : 0)) * 16 * this.dpr); }
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tInfo); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, t);
  }
  scale() { return Math.max(.62, Math.min(1.5, .55 + .3 * Math.log2(this.z / 1100 + 1))); }
  // ---------- frame ----------
  draw(now, alpha, ui) {
    if (this.lost) return; const gl = this.gl, g = this.game, S = this.scale() * this.dpr; let calls = 0;
    this.syncTint(ui.hover ?? -1, now); if (g) { this.syncShape(); this.syncInfo(now, ui.route); }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); const sea = hex(COL.sea); gl.clearColor(...sea, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const cam = [this.x, this.y, this.z * 2 / this.w, this.z / ASPECT * 2 / this.h], px = [this.canvas.width / 2, this.canvas.height / 2], half = this.w / 2 / this.z, L = this.x - half, R = this.x + half;
    const use = (P, more) => { gl.useProgram(P.p); gl.uniform4f(P.u.cam, ...cam); if (P.u.px) gl.uniform2f(P.u.px, ...px); if (P.u.size) gl.uniform1f(P.u.size, S); more?.(P.u); };
    const offs = (a, b) => { const o = []; for (let k = -2; k <= 2; k++) if (b + k > L - .02 && a + k < R + .02) o.push(k); return o; };
    // Land only changes when the camera or the owned countries do, so keep the finished picture and copy it.
    const W = this.canvas.width, H = this.canvas.height, key = [this.x, this.y, this.z, W, H, this.own].join();
    if (key !== this.baseKey) { this.baseKey = key; if (this.baseW !== W || this.baseH !== H) { this.baseW = W; this.baseH = H; gl.bindTexture(gl.TEXTURE_2D, this.tBase); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); } gl.bindFramebuffer(gl.FRAMEBUFFER, this.fBase); gl.clear(gl.COLOR_BUFFER_BIT); calls += this.drawLand(use, offs, L, R); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.pCopy.p); gl.bindVertexArray(this.vNone); gl.bindTexture(gl.TEXTURE_2D, this.tBase); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND); calls++;
    if (g) {
      if (this.routeSegs) { use(this.pRoute, u => { gl.uniform1f(u.fade, ui.route || ui.port != null ? .55 : .8); gl.uniform1f(u.grow, Math.max(.75, this.scale())); }); gl.bindTexture(gl.TEXTURE_2D, this.tInfo); gl.bindVertexArray(this.iRoute.vao); for (const k of offs(this.spanL, this.spanR)) { gl.uniform1f(this.pRoute.u.off, k); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.routeSegs); calls++; } }
      if (ui.drag) this.drawDrag(ui, use, offs, gl);
      const n = this.fillPlanes(alpha, L, R); if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.iPlane.buf); gl.bufferData(gl.ARRAY_BUFFER, this.planeData.subarray(0, n * 8), gl.STREAM_DRAW); use(this.pPlane); gl.bindTexture(gl.TEXTURE_2D, this.tPlane); gl.bindVertexArray(this.iPlane.vao); gl.uniform1f(this.pPlane.u.off, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); calls++; } this.stats.planes = n;
      const m = this.fillPorts(ui); if (m) { gl.bindBuffer(gl.ARRAY_BUFFER, this.iPort.buf); gl.bufferData(gl.ARRAY_BUFFER, this.portData.subarray(0, m * 8), gl.STREAM_DRAW); use(this.pPort, u => { gl.uniform1f(u.time, ui.still ? .25 : now / 1000 % 1000); gl.uniform1f(u.dpr, this.dpr); gl.uniform3f(u.sea, ...sea); gl.uniform3f(u.white, ...hex(COL.plane)); for (const c of ['calm', 'busy', 'packed', 'next']) gl.uniform3f(u[c], ...hex(COL[c])); }); gl.bindVertexArray(this.iPort.vao); for (const k of offs(0, 1)) { gl.uniform1f(this.pPort.u.off, k); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m); calls++; } }
    }
    gl.bindVertexArray(null); this.stats.calls = calls; this.drawLabels(ui, now);
  }
  drawLand(use, offs, L, R) {
    const gl = this.gl; let calls = 0;
    const lod = this.lod.find(l => this.z <= l.upTo), T = this.y - this.h / 2 * ASPECT / this.z, B = this.y + this.h / 2 * ASPECT / this.z, runs = [];
    for (const k of offs(0, 1)) { let run = null; for (const p of lod.parts) { if (p.x1 + k < L || p.x0 + k > R || p.y1 < T || p.y0 > B) { run = null; continue; } if (run) { run.t1 = p.t1; run.s1 = p.s1; } else runs.push(run = { k, t0: p.t0, t1: p.t1, s0: p.s0, s1: p.s1 }); } }
    use(this.pLand); gl.bindTexture(gl.TEXTURE_2D, this.tTint); gl.bindVertexArray(lod.vLand); for (const q of runs) if (q.t1 > q.t0) { gl.uniform1f(this.pLand.u.off, q.k); gl.drawElements(gl.TRIANGLES, q.t1 - q.t0, gl.UNSIGNED_INT, q.t0 * 4); calls++; }
    use(this.pLine, u => gl.uniform1f(u.width, this.dpr * Math.min(1.6, .8 + this.z / 9000))); gl.bindVertexArray(lod.vLine);
    for (const q of runs) if (q.s1 > q.s0) { gl.uniform1f(this.pLine.u.off, q.k); gl.bindBuffer(gl.ARRAY_BUFFER, lod.bSeg); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_SHORT, true, 0, q.s0 * 8); gl.bindBuffer(gl.ARRAY_BUFFER, lod.bC); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 0, q.s0 * 2); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.s1 - q.s0); calls++; }
    return calls;
  }
  drawDrag(ui, use, offs, gl) {
    const g = this.game, d = ui.drag, A = g.city[d.from], a = [this.pos[d.from * 2], this.pos[d.from * 2 + 1]]; let p;
    if (d.to >= 0) { const B = g.city[d.to]; p = curve(A.lat, A.lon, B.lat, B.lon, 24); } else { let [x, y] = this.toMap(d.x, d.y); x -= Math.round(x - a[0]); p = new Float32Array([...a, x, y]); }
    const n = p.length / 2 - 1, out = new Float32Array(n * 5); for (let i = 0; i < n; i++) { out.set(p.subarray(i * 2, i * 2 + 4), i * 5); out[i * 5 + 4] = 4095; }
    const c = d.to >= 0 ? (d.ok ? hex('#ffffff') : hex(COL.packed)) : hex(COL.next), t = new Uint8Array([...c.map(v => v * 255), Math.min(255, 2.6 * 16 * this.dpr)]); gl.bindTexture(gl.TEXTURE_2D, this.tInfo); gl.texSubImage2D(gl.TEXTURE_2D, 0, 63, 63, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, t);
    use(this.pRoute, u => { gl.uniform1f(u.fade, 1); gl.uniform1f(u.grow, 1); }); gl.bindVertexArray(this.iDrag.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.iDrag.buf); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW); let x0 = 9, x1 = -9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); } for (const k of offs(x0, x1)) { gl.uniform1f(this.pRoute.u.off, k); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  }
  fillPlanes(alpha, L, R) {
    const g = this.game, P = g.pl; if (this.planeData.length < P.length * 8 * 2) this.planeData = new Float32Array(P.length * 8 * 2 + 4096); const d = this.planeData, T = this.y - this.h / 2 * ASPECT / this.z - .02, B = this.y + this.h / 2 * ASPECT / this.z + .02; let n = 0;
    // Far out with a big network, small planes keep the map readable.
    const crowd = Math.max(.6, Math.min(1, 1.25 - P.length / 3500));
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (p.st) continue; const c = this.curves[p.r], r = g.routes[p.r]; let t = Math.min(1, p.t + alpha * r.pace); if (p.dir) t = 1 - t; const f = Math.min(c.n - 1e-4, Math.max(0, t * c.n)), k = f | 0, u = f - k, q = c.p, x0 = q[k * 2], y0 = q[k * 2 + 1], x1 = q[k * 2 + 2], y1 = q[k * 2 + 3], y = y0 + (y1 - y0) * u; if (y < T || y > B) continue; let x = x0 + (x1 - x0) * u; x -= Math.round(x - this.x);
      if (x < L - .02 || x > R + .02) continue; const s = p.dir ? -1 : 1, e = Math.min(1, Math.min(t, 1 - t) * r.km / 90 + .35), a = Math.atan2(-(y1 - y0) / ASPECT * s, (x1 - x0) * s), k8 = n * 8; d[k8] = x; d[k8 + 1] = y; d[k8 + 2] = a; d[k8 + 3] = (7.5 + r.seat * .85) * e * crowd; const full = p.n / 12; d[k8 + 4] = .984; d[k8 + 5] = .965; d[k8 + 6] = .918; d[k8 + 7] = p.n ? 1 : .55; n++;
    } return n;
  }
  fillPorts(ui) {
    const g = this.game, d = this.portData, lim = g.patience(); let n = 0; const put = (id, r, fill, crowd, kind, sel) => { const k = n++ * 8; d[k] = this.pos[id * 2]; d[k + 1] = this.pos[id * 2 + 1]; d[k + 2] = r; d[k + 3] = 0; d[k + 4] = fill; d[k + 5] = crowd; d[k + 6] = kind; d[k + 7] = sel; };
    if (g.upcoming) put(g.upcoming.city, 6, 0, 0, 1, ui.port === g.upcoming.city ? 1 : 0);
    const far = g.ports.length > 60 ? Math.max(.42, Math.min(1, this.z / 5200)) : 1; const calm = [], hot = []; for (const p of g.ports) (g.total[p] > g.room(p) || !g.adj[p].length ? hot : calm).push(p);
    for (const l of [calm, hot]) for (const p of l) put(p, (4.6 + Math.min(6.5, g.level[p] * .35 + g.city[p].size * .5 + Math.min(12, g.adj[p].length) * .22)) * (l === hot ? Math.max(far, .8) : far), g.total[p] / g.room(p), Math.min(1, g.crowd[p] / lim), g.adj[p].length ? 0 : 2, ui.port === p || ui.drag?.to === p || ui.drag?.from === p ? 1 : 0); return n;
  }
  drawLabels(ui, now) {
    // Text only moves with the map; standing still, ten times a second is plenty.
    const cam = [this.x, this.y, this.z, this.w, this.h].join(); if (cam === this.labelCam && now - this.labelAt < 100 && !ui.drag && !ui.marks?.length) return; this.labelCam = cam; this.labelAt = now;
    const c = this.g2, D = this.dpr, g = this.game; c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, this.w, this.h); const used = []; const free = (x, y, w, h) => { for (const u of used) if (x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1]) return false; used.push([x, y, w, h]); return true; }; for (const b of ui.keepOut || []) used.push(b);
    c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,15,20,.9)'; const S = this.scale(), stamp = this.stamp ??= (t, f, fill, stroke) => { // each label is drawn once, then copied
      const k = f + fill + t; let b = this.labels.get(k); if (!b) { if (this.labels.size > 900) this.labels.clear(); const q = document.createElement('canvas'), x = q.getContext('2d'); x.font = f; const w = x.measureText(t).width; q.width = Math.ceil((w + 8) * this.dpr); q.height = Math.ceil(22 * this.dpr); x.scale(this.dpr, this.dpr); x.font = f; x.textBaseline = 'middle'; x.lineJoin = 'round'; if (stroke) { x.lineWidth = 3.5; x.strokeStyle = 'rgba(8,15,20,.9)'; x.strokeText(t, 4, 11); } x.fillStyle = fill; x.fillText(t, 4, 11); this.labels.set(k, b = q); } return b; }, paste = (t, f, fill, x, y, st) => { const b = stamp(t, f, fill, st); c.drawImage(b, Math.round((x - 4) * D) / D, Math.round((y - 11) * D) / D, b.width / D, b.height / D); }; const wOf = (this.wOf ??= new Map()); const width = (t, f) => { const k = f + t; let w = wOf.get(k); if (w == null) { c.font = f; wOf.set(k, w = c.measureText(t).width); } return w; };
    if (g) {
      const list = []; const add = (p, pr) => { const [x, y] = this.toScreen(this.pos[p * 2], this.pos[p * 2 + 1]); if (x < -60 || y < -20 || x > this.w + 60 || y > this.h + 20) return; list.push([pr, p, x, y]); };
      for (const p of g.ports) add(p, (ui.port === p ? 1e6 : 0) + (g.crowd[p] > 0 ? 1e5 : 0) + (g.shut?.city === p ? 3e5 : 0) + (g.deal?.on && g.deal.city === p ? 2e5 : 0) + (g.adj[p].length ? 0 : 5e4) + g.city[p].size * 10 + g.adj[p].length * 8 + g.level[p] * 3); if (g.upcoming) add(g.upcoming.city, 4e4); list.sort((a, b) => b[0] - a[0]); const max = Math.round(this.w * this.h / 34000 * Math.max(1, Math.min(2.4, this.z / 3000))) + 6, f = `${S > 1 ? 13 : 12}px B612, sans-serif`; let n = 0;
      for (const [, p, x, y] of list) { const up = g.upcoming?.city === p; const t = up ? `${g.city[p].name} in ${Math.max(0, Math.ceil(g.upcoming.at - g.time))} s` : g.shut?.city === p ? `${g.city[p].name}, ${g.shut.on ? 'shut' : 'shuts in'} ${Math.max(0, Math.ceil((g.shut.on ? g.shut.to : g.shut.from) - g.time))} s` : g.city[p].name, w = width(t, f), r = 9 * S + 5; let X = x + r, ok = free(X - 2, y - 8, w + 4, 16); if (!ok) { X = x - r - w; ok = free(X - 2, y - 8, w + 4, 16); } if (!ok) continue; paste(t, f, (g.total[p] > g.room(p) || g.shut?.city === p) && !up ? '#ffb3a8' : up ? COL.next : COL.text, X, y, true); if (++n > max) break; }
    }
    if (this.z > 1500 || !g) { const f = '600 12px B612, sans-serif'; for (const k of ui.countryOrder || []) { const o = this.world.countries[k]; if (o.area < 2.2e9 / (this.z * this.z) * 900 && k !== ui.hover) continue; const [x, y] = this.toScreen(o.x / 65535, o.y / 65535); if (x < 0 || y < 0 || x > this.w || y > this.h) continue; const w = width(o.name, f); if (!free(x - w / 2 - 3, y - 8, w + 6, 16)) continue; paste(o.name, f, g?.has[k] ? 'rgba(240,246,246,.5)' : 'rgba(170,192,200,.55)', x - w / 2, y); } }
    for (const m of ui.marks || []) { const [x, y] = this.toScreen(m.x, m.y); c.font = '700 13px B612, sans-serif'; const k = (now - m.t) / 1100; if (k > 1) continue; c.globalAlpha = 1 - k * k; c.lineWidth = 3; const w = width(m.text, c.font); c.strokeText(m.text, x - w / 2, y - 18 - k * 16); c.fillStyle = m.color || '#bfe6c4'; c.fillText(m.text, x - w / 2, y - 18 - k * 16); c.globalAlpha = 1; }
    if (ui.drag?.text) { const t = ui.drag.text, f = '700 13px B612, sans-serif', w = width(t, f); const x = Math.max(8, Math.min(this.w - w - 24, ui.drag.x - w / 2 - 8)), y = Math.max(70, ui.drag.y - 58); c.fillStyle = '#0d171d'; c.beginPath(); c.roundRect(x, y, w + 20, 28, 8); c.fill(); c.strokeStyle = ui.drag.ok === false ? COL.packed : '#6d929b'; c.lineWidth = 1; c.stroke(); c.font = f; c.fillStyle = ui.drag.ok === false ? '#ffb3a8' : COL.text; c.fillText(t, x + 10, y + 15); }
  }
}

// Our own little airliner, nose to the right.
function planeSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64); g.scale(1.15, 1.15); g.lineJoin = 'round';
  const body = new Path2D('M50 0 C48 -5 40 -6.5 32 -6.5 L13 -6.5 L-7 -40 L-16 -40 L-5 -6.5 L-28 -5.5 L-38 -18 L-45 -18 L-40 -2 L-42 0 L-40 2 L-45 18 L-38 18 L-28 5.5 L-5 6.5 L-16 40 L-7 40 L13 6.5 L32 6.5 C40 6.5 48 5 50 0 Z');
  g.strokeStyle = '#101010'; g.lineWidth = 9; g.stroke(body); g.fillStyle = '#fff'; g.fill(body); return c;
}
