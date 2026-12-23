// Shared foundations: renderer globals, settings, one-material texture array, geometry builder, physics queries.
import * as THREE from 'three';
import RAPIER from '../lib/rapier.js';
export { THREE, RAPIER };

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const UP = V(0, 1, 0);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const rand = (a, b) => a + Math.random() * (b - a);
export const yawQ = y => Q().setFromAxisAngle(UP, y);
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 5) * .2;

// ---------- persistent settings ----------
const KEY = 'knucklebox.v1';
export const save = Object.assign({
  name: 'Monke' + Math.floor(rand(10, 99)), fur: '#5b3a24', skin: '#c99a6d', pattern: 'plain', hat: 'none', face: 'none', chest: 'none', trail: 'none',
  sound: 0.7, music: false, turn: 'snap', hand: 'right', quality: 'auto', sens: 1, vignette: false, bots: 5, botSkill: 1,
  bananas: [], best: {}, awards: [], slots: {}, tips: true, stats: { tags: 0, booms: 0, props: 0, rounds: 0 },
}, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
let saveT = 0;
export function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } }, 300); }

// ---------- live game object; modules attach themselves here ----------
export const G = {
  scene: new THREE.Scene(), time: 0, dt: 0, mods: {}, gravity: 9.8, timeScale: 1, playing: false, xr: false, hooks: [],
};
export const emit = (type, data) => G.hooks.forEach(h => h(type, data));

// ---------- texture array: every surface in the game shares one material ----------
export const TEX = { plain: 0, grass: 1, sand: 2, rock: 3, planks: 4, bark: 5, leaves: 6, brick: 7, concrete: 8, metal: 9, snow: 10, fur: 11, wallpaper: 12, carpet: 13, windows: 14, checker: 15, tile: 16, ice: 17 };
const N = 64;
function makeTextures() {
  const layers = Object.keys(TEX).length, data = new Uint8Array(N * N * 4 * layers);
  const wrapN = (x, y, f, s) => { // tileable value noise
    const fx = x / N * f, fy = y / N * f, xi = Math.floor(fx), yi = Math.floor(fy); let u = fx - xi, v = fy - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const h = (a, b) => hash((a % f) + s * 57, (b % f) + s * 131);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  };
  const f = {
    plain: () => 1,
    grass: (x, y, r) => .74 + r * .2 + wrapN(x, y, 8, 1) * .2 + (hash(x, y >> 2) > .82 ? .12 : 0),
    sand: (x, y, r) => .86 + r * .12 + Math.sin((y + wrapN(x, y, 4, 2) * 18) / N * Math.PI * 8) * .04,
    rock: (x, y, r) => { const a = wrapN(x, y, 6, 3), b = wrapN(x, y, 13, 4); return .62 + a * .32 + b * .16 + r * .06 - (Math.abs(a - .5) < .035 ? .18 : 0); },
    planks: (x, y, r) => { const p = y >> 4; return (y % 16 < 1 ? .5 : .82 + hash(p, 3) * .16) + wrapN(x >> 2, y * 3 % N, 16, 5) * .14 - ((x + p * 23) % N < 1 ? .3 : 0) + r * .04; },
    bark: (x, y, r) => .6 + wrapN(x * 3 % N, y >> 1, 12, 6) * .42 + r * .06 - (wrapN(x, y >> 2, 16, 7) > .75 ? .15 : 0),
    leaves: (x, y, r) => { const a = wrapN(x, y, 14, 8); return .55 + (a > .5 ? .38 : .12) + wrapN(x, y, 5, 9) * .16 + r * .08; },
    brick: (x, y, r) => { const row = y >> 3, ox = (x + (row & 1) * 8) % 16; return y % 8 < 1 || ox < 1 ? 1.08 : .78 + hash((x + (row & 1) * 8) % N >> 4, row) * .2 + r * .05; },
    concrete: (x, y, r) => .86 + wrapN(x, y, 7, 10) * .12 + r * .05 - (x < 1 || y < 1 ? .18 : 0),
    metal: (x, y, r) => .82 + wrapN(x >> 3, y, 32, 11) * .12 + r * .03 - (x % 32 < 1 || y % 32 < 1 ? .22 : 0) + ((x % 32 === 4 || x % 32 === 28) && (y % 32 === 4 || y % 32 === 28) ? .25 : 0),
    snow: (x, y, r) => .92 + wrapN(x, y, 6, 12) * .08 + (r > .97 ? .08 : 0),
    fur: (x, y, r) => .7 + wrapN(x * 2 % N, y, 16, 13) * .28 + r * .14,
    wallpaper: (x, y, r) => .88 + (x % 16 < 8 ? .06 : 0) + ((x % 16 === 4) && y % 8 < 4 ? -.12 : 0) + wrapN(x, y, 5, 14) * .08 + r * .02,
    carpet: (x, y, r) => .72 + r * .26 + wrapN(x, y, 6, 15) * .1,
    windows: (x, y, r) => { const a = x % 32, b = y % 32; return a > 6 && a < 26 && b > 7 && b < 27 ? (a === 16 || b === 17 ? .7 : .3 + (a + b) * .006 + hash(x >> 5, y >> 5) * .1) : .92 + r * .06; },
    checker: (x, y) => ((x >> 5) + (y >> 5)) & 1 ? 1 : .72,
    tile: (x, y, r) => x % 16 < 1 || y % 16 < 1 ? .72 : .95 + hash(x >> 4, y >> 4) * .07 + r * .02,
    ice: (x, y) => { const a = wrapN(x, y, 5, 16); return .86 + a * .14 + (Math.abs(a - .5) < .02 ? .16 : 0); },
  };
  for (const [name, L] of Object.entries(TEX)) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = clamp(f[name](x, y, hash(x + L * 71, y + L * 37)), 0, 1.2) / 1.2 * 255, i = (L * N * N + y * N + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const t = new THREE.DataArrayTexture(data, N, N, layers);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const texArray = makeTextures();
function patch(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.texA = { value: texArray };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute vec2 tuv; varying float vL; varying vec2 vT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=layer; vT=tuv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision mediump sampler2DArray; uniform sampler2DArray texA; varying float vL; varying vec2 vT;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gl=step(31.5,vL); diffuseColor.rgb*=texture(texA,vec3(vT,floor(vL-32.0*gl+.5))).rgb*1.2;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*gl*1.1;');
  };
  return mat;
}
export const MAT = {
  main: patch(new THREE.MeshLambertMaterial({ vertexColors: true })),
  glass: patch(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .45, depthWrite: false })),
  ghost: patch(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .5, depthWrite: false })),
};

// ---------- geometry builder ----------
const _m = new THREE.Matrix4(), _p = V(), _n = V(), _c = new THREE.Color(), _e = new THREE.Euler();
const prim = {};
const cache = (k, f) => prim[k] || (prim[k] = f());
export const P = {
  box: () => cache('box', () => new THREE.BoxGeometry(1, 1, 1)),
  sph: (a = 10, b = 7) => cache('s' + a + b, () => new THREE.SphereGeometry(1, a, b)),
  cyl: (n = 10, t = 1) => cache('c' + n + '_' + t, () => new THREE.CylinderGeometry(t, 1, 1, n)),
  cone: (n = 8) => cache('k' + n, () => new THREE.ConeGeometry(1, 1, n)),
  tor: (t = .3, a = 6, b = 14) => cache('t' + t + a + b, () => new THREE.TorusGeometry(1, t, a, b)),
  ico: (d = 1) => cache('i' + d, () => new THREE.IcosahedronGeometry(1, d)),
};
export function mtx(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(_e.set(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
}
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.l = []; this.t = []; this.b = []; }
  // o: {tex, glow, flat, uv: metres per tile, bone, tint(p)->color}
  add(g, m, color, o = {}) {
    const src = g.index ? (g._ni || (g._ni = g.toNonIndexed())) : g, sp = src.attributes.position, sn = src.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m), L = TEX[o.tex || 'plain'] + (o.glow ? 32 : 0), uv = 1 / (o.uv || 2), flip = m.determinant() < 0 !== !!o.inside;
    const P3 = [V(), V(), V()], N3 = [V(), V(), V()];
    for (let i = 0; i < sp.count; i += 3) {
      for (let k = 0; k < 3; k++) { P3[k].fromBufferAttribute(sp, i + k).applyMatrix4(m); N3[k].fromBufferAttribute(sn, i + k).applyMatrix3(nm).normalize(); if (o.inside) N3[k].negate(); }
      if (o.flat) { _n.subVectors(P3[1], P3[0]).cross(_p.subVectors(P3[2], P3[0])).normalize(); if (flip) _n.negate(); N3.forEach(q => q.copy(_n)); }
      const f = _n.copy(N3[0]).add(N3[1]).add(N3[2]), ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const q = P3[k], w = N3[k]; this.p.push(q.x, q.y, q.z); this.n.push(w.x, w.y, w.z);
        _c.set(o.tint ? o.tint(q, w, color) : color); this.c.push(_c.r, _c.g, _c.b); this.l.push(L); if (o.bone !== undefined) this.b.push(o.bone);
        if (ay > ax && ay > az) this.t.push(q.x * uv, q.z * uv); else if (ax > az) this.t.push(q.z * uv, q.y * uv); else this.t.push(q.x * uv, q.y * uv);
      }
    }
    return this;
  }
  box(x, y, z, w, h, d, color, o = {}) { return this.add(P.box(), mtx(x, y, z, w, h, d, o.rx, o.ry, o.rz), color, o); }
  sph(x, y, z, a, b, c, color, o = {}) { return this.add(o.lo ? P.sph(6, 5) : P.sph(), mtx(x, y, z, a, b ?? a, c ?? a, o.rx, o.ry, o.rz), color, o); }
  cyl(x, y, z, r, h, color, o = {}) { return this.add(P.cyl(o.seg || 10, o.top ?? 1), mtx(x, y, z, r, h, r, o.rx, o.ry, o.rz), color, o); }
  cone(x, y, z, r, h, color, o = {}) { return this.add(P.cone(o.seg || 8), mtx(x, y, z, r, h, r, o.rx, o.ry, o.rz), color, o); }
  tor(x, y, z, r, color, o = {}) { return this.add(P.tor(o.t || .3), mtx(x, y, z, r, r, r, o.rx, o.ry, o.rz), color, o); }
  build() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.p, 3); A('normal', this.n, 3); A('color', this.c, 3); A('layer', this.l, 1); A('tuv', this.t, 2);
    if (this.b.length) {
      const n = this.b.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      this.b.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; });
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    return g;
  }
}

// ---------- physics ----------
export const BIT = { world: 1, heavy: 2, light: 4, player: 8, rag: 16 };
export const grp = (m, f) => ((m << 16) | f) >>> 0;
export const GRP = {
  world: grp(BIT.world, 0xffff), heavy: grp(BIT.heavy, 0xffff), light: grp(BIT.light, 0xffff & ~0),
  player: grp(BIT.player, BIT.heavy | BIT.light | BIT.rag), held: grp(BIT.light, BIT.world | BIT.heavy | BIT.light | BIT.rag), rag: grp(BIT.rag, 0xffff & ~BIT.rag),
};
export const SOLID = grp(0xffff, BIT.world | BIT.heavy), AIM = grp(0xffff, BIT.world | BIT.heavy | BIT.light | BIT.rag), PROPS = grp(0xffff, BIT.heavy | BIT.light | BIT.rag);
export const surf = new Map();      // collider handle -> surface name
export const owner = new Map();     // collider handle -> prop / ragdoll
export let phys;
export async function initPhysics() {
  await RAPIER.init(); phys = G.phys = new RAPIER.World({ x: 0, y: -9.8, z: 0 }); phys.integrationParameters.numSolverIterations = 4;
}
// Spatial queries go stale the moment something is removed, so removals wait until just before the next step.
const doomed = []; export const bury = f => doomed.push(f);
export function stepPhysics() { for (const f of doomed) f(); doomed.length = 0; phys.step(); }
export const surfOf = c => surf.get(c.handle) || owner.get(c.handle)?.def?.surf || 'plain';

/** Push a sphere out of solid things. Mutates `c`; returns {n, col} or null. */
const _hit = { n: V(), col: null, d: 0 };
export function pushOut(c, r) {
  const q = phys.projectPoint(c, false, undefined, SOLID); if (!q) return null;
  const dx = c.x - q.point.x, dy = c.y - q.point.y, dz = c.z - q.point.z, d = Math.hypot(dx, dy, dz);
  if (!q.isInside && d >= r) return null;
  if (d < 1e-6) _hit.n.set(0, 1, 0); else _hit.n.set(dx / d, dy / d, dz / d);
  const s = q.isInside ? -1 : 1; _hit.n.multiplyScalar(d < 1e-6 ? 1 : s); _hit.d = r - s * d; _hit.col = q.collider;
  c.addScaledVector(_hit.n, _hit.d); return _hit;
}
export function ray(o, d, max = 200, groups = AIM, exclude) {
  const h = phys.castRayAndGetNormal(new RAPIER.Ray(o, d), max, true, undefined, groups, undefined, exclude); if (!h) return null;
  return { t: h.timeOfImpact, p: V().copy(o).addScaledVector(d, h.timeOfImpact), n: V().copy(h.normal), col: h.collider, prop: owner.get(h.collider.handle) };
}

// ---------- sound: everything is synthesised ----------
let ac, master, nbuf;
export const sfx = {
  start() {
    if (ac) { ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = ac.createGain(); master.gain.value = save.sound; const cp = ac.createDynamicsCompressor(); master.connect(cp).connect(ac.destination);
    nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const w = ac.createBufferSource(); w.buffer = nbuf; w.loop = true; w.playbackRate.value = .3; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; this.wind = ac.createGain(); this.wind.gain.value = 0; w.connect(f).connect(this.wind).connect(master); w.start();
  },
  volume(v) { if (master) master.gain.value = v; },
  get ctx() { return ac; }, get out() { return master; },
  ambience(v) { if (this.wind) this.wind.gain.setTargetAtTime(v, ac.currentTime, .3); },
  dest(pos, vol) {
    const g = ac.createGain(); let a = vol;
    if (pos && G.player) { const d = G.player.pos.distanceTo(pos); if (d > 70) return null; a = vol / (1 + d * .16); const pan = ac.createStereoPanner(), r = V(1, 0, 0).applyQuaternion(G.player.quat); pan.pan.value = clamp(V().subVectors(pos, G.player.pos).normalize().dot(r) * .8, -1, 1); g.connect(pan).connect(master); } else g.connect(master);
    g.gain.value = a; return g;
  },
  tone(f0, f1, dur, { type = 'sine', vol = .3, pos, delay = 0 } = {}) {
    if (!ac || ac.state !== 'running') return; const out = this.dest(pos, vol); if (!out) return; const t = ac.currentTime + delay, o = ac.createOscillator(), e = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + .005); e.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(e).connect(out); o.start(t); o.stop(t + dur + .02);
  },
  noise(freq, dur, { vol = .3, pos, q = 1, type = 'bandpass', to } = {}) {
    if (!ac || ac.state !== 'running') return; const out = this.dest(pos, vol); if (!out) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain();
    s.buffer = nbuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); e.gain.setValueAtTime(1, t); e.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(e).connect(out); s.start(t, Math.random() * .5, dur + .05);
  },
  hit(s, pos, v = 1) {
    const o = { vol: .5 * clamp(v, .15, 1), pos };
    if (s === 'metal') { this.tone(620, 540, .16, { ...o, type: 'triangle' }); this.noise(3000, .05, o); }
    else if (s === 'wood') { this.tone(210, 130, .09, { ...o, type: 'triangle' }); this.noise(900, .05, o); }
    else if (s === 'glass' || s === 'ice') { this.tone(1500, 1300, .1, o); this.noise(5000, .04, o); }
    else if (s === 'bounce') this.tone(150, 480, .25, { ...o, type: 'triangle' });
    else if (s === 'leaf' || s === 'grass' || s === 'snow') this.noise(s === 'snow' ? 1500 : 2600, .1, { ...o, q: .6 });
    else { this.tone(130, 70, .07, o); this.noise(600, .06, o); }
  },
  boom(pos, v = 1) { this.noise(900, 1.1, { vol: 1.1 * v, pos, type: 'lowpass', to: 50 }); this.tone(110, 28, .7, { vol: .9 * v, pos }); },
  pop(pos) { this.tone(500, 1100, .07, { vol: .35, pos }); }, click() { this.tone(900, 700, .04, { vol: .15 }); },
  good(pos) { [523, 659, 784].forEach((f, i) => this.tone(f, f, .16, { vol: .22, pos, delay: i * .07, type: 'triangle' })); },
  bad() { this.tone(320, 90, .5, { vol: .3, type: 'sawtooth' }); },
  zap(pos) { this.tone(1400, 200, .15, { vol: .25, pos, type: 'square' }); }, whoosh(pos) { this.noise(500, .35, { vol: .5, pos, to: 1800 }); },
  babble(pos, pitch, words) { for (let i = 0; i < Math.min(9, words * 2); i++) this.tone(pitch * rand(.8, 1.3), pitch * rand(.7, 1.2), .08, { vol: .22, pos, type: 'sawtooth', delay: i * .1 }); },
};
let beat = 0, nextBeat = 0;
export function music() { // a small lo-fi loop, scheduled ahead
  if (!save.music || !ac || ac.state !== 'running') { nextBeat = 0; return; }
  if (!nextBeat) nextBeat = ac.currentTime + .1;
  while (nextBeat < ac.currentTime + .25) {
    const d = nextBeat - ac.currentTime, ch = [[220, 262, 330], [175, 220, 262], [196, 247, 294], [165, 208, 247]][(beat >> 4) % 4], s = beat % 16;
    if (s % 8 === 0) ch.forEach(f => sfx.tone(f, f, 1.5, { vol: .05, type: 'triangle', delay: d }));
    if (s % 4 === 0) sfx.tone(110, 40, .16, { vol: .25, delay: d });
    if ([0, 3, 6, 10, 13].includes(s)) sfx.tone(ch[(s * 7 + beat) % 3] * 2, ch[(s * 7 + beat) % 3] * 2, .22, { vol: .06, delay: d, type: 'square' });
    if (s % 4 === 0) sfx.tone(ch[0] / 2, ch[0] / 2, .3, { vol: .14, type: 'triangle', delay: d });
    nextBeat += .17; beat++;
  }
}

// ---------- particles: one Points object ----------
const PN = 700, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pl = new Float32Array(PN), pg = new Float32Array(PN); let pi = 0;
pp.fill(-9999);
const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
const points = new THREE.Points(pgeo, new THREE.PointsMaterial({ size: .13, vertexColors: true })); points.frustumCulled = false; G.scene.add(points);
export function burst(pos, color, n = 12, speed = 3, life = .7, grav = 6) {
  _c.set(color);
  for (let k = 0; k < n; k++) { const i = pi++ % PN; pp[i * 3] = pos.x; pp[i * 3 + 1] = pos.y; pp[i * 3 + 2] = pos.z; pv[i * 3] = rand(-1, 1) * speed; pv[i * 3 + 1] = rand(-.4, 1) * speed; pv[i * 3 + 2] = rand(-1, 1) * speed; const s = rand(.7, 1.2); pc[i * 3] = _c.r * s; pc[i * 3 + 1] = _c.g * s; pc[i * 3 + 2] = _c.b * s; pl[i] = life * rand(.5, 1); pg[i] = grav; }
}
export function tickParticles(dt) {
  for (let i = 0; i < PN; i++) if (pl[i] > 0) { pl[i] -= dt; if (pl[i] <= 0) { pp[i * 3 + 1] = -9999; continue; } pv[i * 3 + 1] -= pg[i] * dt; for (let k = 0; k < 3; k++) pp[i * 3 + k] += pv[i * 3 + k] * dt; }
  pgeo.attributes.position.needsUpdate = pgeo.attributes.color.needsUpdate = true;
}

/** Text drawn to a plane; call .set(draw) to repaint. */
export function panel(w, h, px = 256, mat = {}) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, ...mat })); m.canvas = c; m.g = c.getContext('2d'); m.redraw = f => { m.g.clearRect(0, 0, c.width, c.height); f(m.g, c.width, c.height); t.needsUpdate = true; }; return m;
}
export const FONT = '"Lilita One", "Arial Black", system-ui, sans-serif';
