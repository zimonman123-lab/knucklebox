// The map: one 380 m valley with nine themed zones, a moon above it and an endless office below it.
import { THREE, RAPIER, V, Q, G, Geo, P, MAT, mtx, noise, fbm, smooth, lerp, clamp, rng, surf, GRP, panel, FONT, save, persist, sfx, burst, rand, emit, yawQ, ray, SOLID } from './core.js';

const R = rng(7), HALF = 190, CELL = 2.5, SEG = HALF * 2 / CELL;
const at = (deg, r = 112) => [Math.cos(deg * Math.PI / 180) * r, Math.sin(deg * Math.PI / 180) * r];
export const ZONES = {
  city: { c: at(0), name: 'Skyline City', color: '#7fb4ff' }, lake: { c: at(45), name: 'Splash Lake', color: '#4fe0e6' }, arena: { c: at(90), name: 'Sports Arena', color: '#ff8a4c' },
  peak: { c: at(135), name: 'Frost Peak', color: '#e8f6ff' }, forest: { c: at(180), name: 'Giant Forest', color: '#7bdc5c' }, cave: { c: at(225), name: 'Crystal Cave', color: '#c27bff' },
  lava: { c: at(270), name: 'Lava Pit', color: '#ff5a2c' }, toys: { c: at(315), name: 'Toy Land', color: '#ffd23e' },
};
export const WATER = -1.4, LAVA = -5;
export const LEVEL0 = -120, MOON = 150;
const Zd = (z, x, y) => Math.hypot(x - ZONES[z].c[0], y - ZONES[z].c[1]);

export function height(x, z) {
  const r = Math.hypot(x, z); let h = (fbm(x / 34, z / 34) - .42) * 9 * smooth(46, 78, r) + smooth(158, 188, r) * (34 + fbm(x / 14, z / 14) * 26);
  const flat = (k, r0, r1, v) => { h = lerp(v, h, smooth(r0, r1, Zd(k, x, z))); };
  flat('city', 38, 46, 0); flat('arena', 34, 42, 0); flat('cave', 32, 44, 0); flat('toys', 34, 42, 0);
  h = lerp((fbm(x / 9, z / 9) - .5) * 2.4 + .4, h, smooth(38, 48, Zd('forest', x, z)));
  let d = Zd('lake', x, z); h = lerp(-8 * (1 - smooth(8, 34, d)) + .3 * smooth(30, 38, d), h, smooth(36, 46, d));
  const ix = x - ZONES.lake.c[0] - 9, iz = z - ZONES.lake.c[1] - 9; h += 9.5 * (1 - smooth(1, 11, Math.hypot(ix, iz)));
  d = Zd('lava', x, z); h = lerp(-8, h, smooth(27, 33, d));
  d = Zd('peak', x, z); if (d < 52) h += Math.pow(1 - smooth(0, 52, d), 1.25) * (46 + noise(x / 7, z / 7) * 9) - 3 * (1 - smooth(2, 7, d));
  return h;
}

// ---------- static builder: chunks geometry into 64 m cells, makes a collider for each piece ----------
const cells = new Map(), CS = 64; let fixed;
const surfFor = { planks: 'wood', bark: 'wood', leaves: 'leaf', metal: 'metal', ice: 'ice', snow: 'snow', grass: 'grass', windows: 'plain' };
function cell(x, y, z) { const k = y < -50 ? 'L' + Math.floor(x / 32) + Math.floor(z / 32) : Math.floor(x / CS) + ',' + Math.floor(z / CS) + (y > 90 ? 'M' : ''); if (!cells.has(k)) cells.set(k, new Geo()); return cells.get(k); }
function col(desc, x, y, z, o) {
  desc.setTranslation(x, y, z).setRotation(Q().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'))).setCollisionGroups(GRP.world).setFriction(o.surf === 'ice' ? .02 : .8);
  if (o.surf === 'bounce') desc.setRestitution(1.3); const c = G.phys.createCollider(desc, fixed); surf.set(c.handle, o.surf || surfFor[o.tex] || 'plain'); return c;
}
export const W = {
  box(x, y, z, w, h, d, c, o = {}) { cell(x, y, z).box(x, y, z, w, h, d, c, o); if (!o.soft) col(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y, z, o); },
  cyl(x, y, z, r, h, c, o = {}) {
    cell(x, y, z).cyl(x, y, z, r, h, c, o); if (o.soft) return;
    if (o.top !== undefined && o.top !== 1) { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pts.push(Math.cos(a) * r, -h / 2, Math.sin(a) * r, Math.cos(a) * r * o.top, h / 2, Math.sin(a) * r * o.top); } col(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)), x, y, z, o); }
    else col(RAPIER.ColliderDesc.cylinder(h / 2, r), x, y, z, o);
  },
  // a lumpy rock or leaf blob
  blob(x, y, z, a, b, c, color, o = {}) {
    const g = P.ico(o.d ?? 1).clone(), p = g.attributes.position, s = x * 3.1 + z * 1.7; for (let i = 0; i < p.count; i++) { const k = 1 + (noise(p.getX(i) * 1.7 + s, p.getY(i) * 1.7 + p.getZ(i) * 2.3) - .5) * (o.rough ?? .5); p.setXYZ(i, p.getX(i) * k * a, p.getY(i) * k * b, p.getZ(i) * k * c); }
    cell(x, y, z).add(g, mtx(x, y, z, 1, 1, 1, 0, o.ry || 0, 0), color, { flat: true, ...o }); if (!o.soft) col(RAPIER.ColliderDesc.convexHull(p.array), x, y, z, o);
  },
  beam(a, b, r, c, o = {}) { const d = V().subVectors(b, a), L = d.length(), e = new THREE.Euler().setFromQuaternion(Q().setFromUnitVectors(V(0, 1, 0), d.normalize()), 'YXZ'); W.cyl((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, L, c, { ...o, rx: e.x, ry: e.y, rz: e.z }); },
};
const trimesh = (pos, idx, s) => { const c = G.phys.createCollider(RAPIER.ColliderDesc.trimesh(pos, idx).setCollisionGroups(GRP.world).setFriction(.9), fixed); surf.set(c.handle, s); return c; };

function terrain() {
  const n = SEG + 1, pos = new Float32Array(n * n * 3), idx = new Uint32Array(SEG * SEG * 6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, k = (j * n + i) * 3; pos[k] = x; pos[k + 1] = height(x, z); pos[k + 2] = z; }
  let q = 0; for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n + i; idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], q); q += 6; }
  trimesh(pos, idx, 'grass'); return { pos, idx, n };
}
export function groundSurf(p) {
  if (Zd('peak', p.x, p.z) < 40 && p.y > 9) return p.y > 40 ? 'ice' : 'snow'; if (Zd('lava', p.x, p.z) < 34) return 'plain'; return 'grass';
}
const C = { grass: new THREE.Color('#5fb23c'), grass2: new THREE.Color('#87c94a'), sand: new THREE.Color('#ecd08a'), rock: new THREE.Color('#8d8580'), snow: new THREE.Color('#eef6ff'), road: new THREE.Color('#4a4d57'), line: new THREE.Color('#ffd95a'), basalt: new THREE.Color('#3a2c30'), forest: new THREE.Color('#3d8a38'), city: new THREE.Color('#9aa0a8'), plaza: new THREE.Color('#d9c7a4'), toys: new THREE.Color('#ff9fc0') };
function terrainMesh({ pos, idx, n }) {
  const occ = new Float32Array(n * n), o = V(), dirs = [V(0, 1, 0), V(.7, .7, 0), V(-.7, .7, 0), V(0, .7, .7), V(0, .7, -.7)];
  for (let k = 0; k < n * n; k++) { o.set(pos[k * 3], pos[k * 3 + 1] + .25, pos[k * 3 + 2]); let hit = 0; if (Math.hypot(o.x, o.z) < 165) for (const d of dirs) if (G.phys.castRay(new RAPIER.Ray(o, d), 14, true, undefined, SOLID)) hit++; occ[k] = 1 - hit * .1; }
  const c = new THREE.Color(), chunks = 4, S = SEG / chunks, tex = { grass: 1, sand: 2, rock: 3, snow: 10, concrete: 8, checker: 15 };
  const paint = (x, y, z, ny) => {
    const r = Math.hypot(x, z); let t = 'grass'; c.copy(C.grass).lerp(C.grass2, noise(x / 11, z / 11)); if (Zd('forest', x, z) < 44) c.lerp(C.forest, .8);
    if (Zd('lake', x, z) < 42 && y < 1.6) { c.copy(C.sand); t = 'sand'; } if (Zd('city', x, z) < 40) { c.copy(C.city); t = 'concrete'; } if (Zd('toys', x, z) < 35) { c.copy(C.toys); t = 'checker'; }
    if (ny < .78 && r > 60) { c.copy(C.rock); t = 'rock'; } if ((Zd('peak', x, z) < 50 && y > 9 + noise(x / 4, z / 4) * 5 && ny > .5) || y > 42) { c.copy(C.snow); t = 'snow'; }
    if (Zd('lava', x, z) < 36 + noise(x / 3, z / 3) * 5) { c.copy(C.basalt); t = 'rock'; } if (Zd('cave', x, z) < 30) { c.copy(C.rock).multiplyScalar(.7); t = 'rock'; }
    if (r < 19) { c.copy(C.plaza); t = 'tile'; } return t;
  };
  tex.tile = 16;
  for (let a = 0; a < chunks; a++) for (let b = 0; b < chunks; b++) {
    const g = { p: [], n: [], c: [], l: [], t: [] };
    for (let j = b * S; j < (b + 1) * S; j++) for (let i = a * S; i < (a + 1) * S; i++) for (let t = 0; t < 2; t++) {
      const k = (j * SEG + i) * 6 + t * 3, v = [idx[k], idx[k + 1], idx[k + 2]], A = v.map(q => V(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2])), N = V().subVectors(A[1], A[0]).cross(V().subVectors(A[2], A[0])).normalize();
      const layer = tex[paint((A[0].x + A[1].x + A[2].x) / 3, (A[0].y + A[1].y + A[2].y) / 3, (A[0].z + A[1].z + A[2].z) / 3, N.y)];
      A.forEach((q, m) => { paint(q.x, q.y, q.z, N.y); g.p.push(q.x, q.y, q.z); g.n.push(N.x, N.y, N.z); const w = occ[v[m]]; g.c.push(c.r * w, c.g * w, c.b * w); g.l.push(layer); g.t.push(q.x / 2.5, q.z / 2.5); });
    }
    const m = new THREE.Mesh(Object.assign(new Geo(), g).build(), MAT.main); m.receiveShadow = true; m.matrixAutoUpdate = false; G.scene.add(m);
  }
}

// ---------- the zones ----------
function hub() {
  W.cyl(0, .5, 0, 5, 1, '#cfd3da', { tex: 'concrete', seg: 14 }); W.cyl(0, 1.3, 0, 3.6, .7, '#8f97a5', { tex: 'concrete', seg: 14 });
  // ring road for karts
  const g = new Geo(), M = 96, y = .06;
  for (let i = 0; i < M; i++) { const a = (i + .5) / M * Math.PI * 2; g.box(Math.cos(a) * 42, y - .1, Math.sin(a) * 42, 8, .24, 42 * Math.PI * 2 / M + .28, '#4b4e58', { ry: -a, tex: 'concrete', uv: 3 }); if (i % 2) g.box(Math.cos(a) * 42, y + .005, Math.sin(a) * 42, .25, .06, 1.6, '#ffe27a', { ry: -a }); for (const r of [37.9, 46.1]) g.box(Math.cos(a) * r, y, Math.sin(a) * r, .5, .3, r * Math.PI * 2 / M + .04, i % 2 ? '#e2483d' : '#f4f1ea', { ry: -a }); }
  const m = new THREE.Mesh(g.build(), MAT.main); m.receiveShadow = true; G.scene.add(m);
  // climbing frame + lookout towers inside the ring
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(a) * 29, z = Math.sin(a) * 29, c = ['#ff6b5e', '#4bb3fd', '#ffd23e', '#7bdc5c'][k];
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.box(x + i * 2, 3, z + j * 2, .5, 6, .5, '#a8713f', { tex: 'planks' });
    W.box(x, 6, z, 5.4, .3, 5.4, '#c58a4e', { tex: 'planks' }); W.box(x, 3, z, 4.6, .25, 1.4, '#c58a4e', { tex: 'planks' });
    for (const [i, j, w, d] of [[0, 2.55, 5.4, .2], [0, -2.55, 5.4, .2], [2.55, 0, .2, 5.4]]) W.box(x + i, 6.6, z + j, w, .9, d, c, { tex: 'planks' });
    cell(x, 9, z).cone(x, 9.6, z, 4.4, 2.6, c, { seg: 4, ry: Math.PI / 4, flat: true, tex: 'planks' }); col(RAPIER.ColliderDesc.cone(1.3, 3.6), x, 9.6, z, { surf: 'wood' });
    for (const [i, j] of [[-1, -1], [1, 1]]) W.box(x + i * 2.3, 7.5, z + j * 2.3, .3, 2.6, .3, '#a8713f', { tex: 'planks' });
  }
}
function city() {
  const [cx, cz] = ZONES.city.c, hs = [16, 30, 12, 38, 22, 46, 14, 26, 18], cs = ['#d98b6a', '#8fb0d6', '#e6d3a8', '#7a8bb0', '#c9665a', '#b7c4cf', '#e8b04c', '#6fa39a', '#cfa2c8'];
  for (let i = 0; i < 9; i++) {
    const x = cx + (i % 3 - 1) * 21, z = cz + (Math.floor(i / 3) - 1) * 21, h = hs[i], w = 11 + R() * 2.5, d = 11 + R() * 2.5, c = cs[i];
    if (i === 6) { // open parking block with floors to run through
      for (let f = 1; f < 5; f++) W.box(x + (f % 2 ? 1.5 : -1.5), f * 3.6, z, w - 3, .4, d, '#b9bec6', { tex: 'concrete' }); for (const a of [-1, 1]) for (const b of [-1, 0, 1]) W.box(x + a * (w / 2 - .5), 7.2, z + b * (d / 2 - .5), .9, 14.4, .9, '#8d939d', { tex: 'concrete' }); continue;
    }
    W.box(x, h / 2, z, w, h, d, c, { tex: i % 2 ? 'windows' : 'brick', uv: i % 2 ? 6 : 3 }); W.box(x, .8, z, w + .8, 1.6, d + .8, '#5d6470', { tex: 'concrete' });
    for (let y = 4.5; y < h - 1; y += 4.2) W.box(x, y, z, w + .6, .35, d + .6, '#eee6d8', { tex: 'concrete' });
    if (!(i % 2)) for (let y = 6.6; y < h - 1; y += 4.2) for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { const g = cell(x, y, z); g.box(x + k * 3.4, y, z + s * (d / 2 + .02), 1.5, 1.8, .1, '#ffe6a3', { glow: R() > .6 }); g.box(x + s * (w / 2 + .02), y, z + k * 3.4, .1, 1.8, 1.5, '#3c5876'); }
    for (const [a, b, ww, dd] of [[0, d / 2, w + .6, .5], [0, -d / 2, w + .6, .5], [w / 2, 0, .5, d + .6], [-w / 2, 0, .5, d + .6]]) W.box(x + a, h + .45, z + b, ww, .9, dd, '#eee6d8', { tex: 'concrete' });
    W.box(x + 2, h + 1, z + 1, 2.4, 2, 2, '#9aa3ad', { tex: 'metal' }); if (i === 4) { W.cyl(x - 2, h + 2.4, z - 2, 1.6, 2.6, '#a4693d', { tex: 'planks' }); cell(x, h, z).cone(x - 2, h + 4.3, z - 2, 1.9, 1.3, '#7d4b2c'); }
  }
  // planks between roofs, crane, street lights
  const roof = i => V(cx + (i % 3 - 1) * 21, hs[i] + .9, cz + (Math.floor(i / 3) - 1) * 21);
  for (const [a, b] of [[0, 1], [1, 4], [4, 7], [7, 8], [2, 5], [3, 4], [3, 0]]) { const p = roof(a), q = roof(b), d = V().subVectors(q, p), o = d.clone().setY(0).normalize().multiplyScalar(5.6); const s = p.clone().add(o), e = q.clone().sub(o), l = s.distanceTo(e); W.box((s.x + e.x) / 2, (s.y + e.y) / 2, (s.z + e.z) / 2, 1, .25, l + 1, '#d1914e', { tex: 'planks', ry: Math.atan2(e.x - s.x, e.z - s.z), rx: -Math.asin((e.y - s.y) / l) }); }
  const X = cx + 34, Zz = cz; W.box(X, 26, Zz, 1.6, 52, 1.6, '#ffc93c', { tex: 'metal' }); W.box(X - 14, 52.8, Zz, 42, 1.3, 1.3, '#ffc93c', { tex: 'metal' }); W.box(X + 6, 51, Zz, 3, 3, 2.4, '#59606c', { tex: 'concrete' }); W.beam(V(X - 30, 52, Zz), V(X - 30, 24, Zz), .09, '#333', { surf: 'rope' }); W.box(X - 30, 23, Zz, 4, .5, 4, '#d1914e', { tex: 'planks' });
  for (let i = 0; i < 8; i++) { const x = cx + (i % 4 - 1.5) * 21, z = cz + (i < 4 ? -10.5 : 10.5); W.cyl(x, 2.6, z, .12, 5.2, '#4b5563', { tex: 'metal', seg: 6 }); cell(x, 5, z).sph(x, 5.4, z, .35, .35, .35, '#fff0b8', { glow: 1 }); }
}
function lake() {
  const [cx, cz] = ZONES.lake.c, dx = -Math.SQRT1_2; // toward the hub
  for (let i = 0; i < 9; i++) { const k = 36 - i * 3; W.box(cx + dx * k, .7, cz + dx * k, 3.2, .3, 3.2, '#c8935a', { tex: 'planks', ry: Math.PI / 4 }); if (i % 2) W.cyl(cx + dx * k + 1.4, -3, cz + dx * k - 1.4, .22, 8, '#8a5a35', { tex: 'bark', seg: 7 }); }
  const tx = cx + dx * 11, tz = cz + dx * 11; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.box(tx + a * 1.6, 3, tz + b * 1.6, .4, 20, .4, '#f0ede4', { tex: 'metal' });
  for (const [y, c, l] of [[4, '#4bb3fd', 5], [8.5, '#ffd23e', 6], [13, '#ff6b5e', 8]]) { W.box(tx, y, tz, 3.8, .25, 3.8, '#f4f1ea', { tex: 'planks' }); W.box(tx - dx * l * .45, y + .1, tz - dx * l * .45, 1.1, .16, l, c, { ry: Math.PI / 4, surf: 'bounce' }); }
  // water slide spiralling down from the top deck
  let p = V(tx - 2, 12.8, tz + 2); for (let i = 0; i < 26; i++) { const a = i * .33, r = 6 + i * .12, q = V(tx - 6 + Math.cos(a) * r, 12.6 - i * .5, tz + 6 + Math.sin(a) * r), d = V().subVectors(q, p), l = d.length(), ry = Math.atan2(d.x, d.z), rx = -Math.asin(d.y / l), m = p.clone().add(q).multiplyScalar(.5); if (i) { W.box(m.x, m.y, m.z, 1.7, .16, l + .5, '#36c5f0', { ry, rx, surf: 'ice' }); for (const s of [-1, 1]) W.box(m.x + Math.cos(ry) * s * .85, m.y + .35, m.z - Math.sin(ry) * s * .85, .14, .8, l + .5, '#1e9fd0', { ry, rx, surf: 'ice' }); } p = q; }
  for (let i = 0; i < 12; i++) { const a = R() * 7, r = 34 + R() * 6, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; palm(x, height(x, z), z); } palm(cx + 9, height(cx + 9, cz + 9), cz + 9);
  for (let i = 0; i < 5; i++) { const a = i * 1.25, x = cx + Math.cos(a) * 22, z = cz + Math.sin(a) * 22; W.cyl(x, WATER + .1, z, 1.7, .22, '#4fbf5a', { seg: 9, surf: 'bounce' }); }
}
function palm(x, y, z) { const lean = R() * .5 - .25; let px = x; for (let i = 0; i < 5; i++) { W.cyl(px, y + .9 + i * 1.8, z, .34 - i * .03, 2, '#a97c50', { tex: 'bark', seg: 7, rz: -lean * .5 }); px += lean * 1.1; } const ty = y + 9.6; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; cell(x, y, z).box(px + Math.cos(a) * 1.7, ty - .2, z + Math.sin(a) * 1.7, 3.6, .1, .9, '#4faa3d', { ry: -a, rz: -.35, tex: 'leaves' }); } W.blob(px, ty, z, .7, .5, .7, '#6a4a2c', { d: 0 }); }
function arena() {
  const [cx, cz] = ZONES.arena.c; W.box(cx, .05, cz, 44, .2, 28, '#e2a55c', { tex: 'planks', uv: 4 }); const g = cell(cx, 0, cz);
  g.box(cx, .17, cz, .25, .04, 28, '#fff'); for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; g.box(cx + Math.cos(a) * 4, .17, cz + Math.sin(a) * 4, .2, .04, .95, '#fff', { ry: -a }); }
  for (const s of [-1, 1]) {
    W.box(cx, 1.5, cz + s * 14.4, 46, 3, .5, '#e2483d', { tex: 'metal' }); W.box(cx + s * 22.6, 1, cz - 9.5, .5, 2, 10, '#3569c9', { tex: 'metal' }); W.box(cx + s * 22.6, 1, cz + 9.5, .5, 2, 10, '#3569c9', { tex: 'metal' });
    for (const k of [-1, 1]) W.box(cx + s * 22, 2, cz + k * 4, .3, 4, .3, '#fff', { tex: 'metal' }); W.box(cx + s * 22, 4, cz, .3, .3, 8.3, '#fff', { tex: 'metal' }); W.box(cx + s * 25, 2, cz, .2, 4, 8.3, '#dfe6ee', { tex: 'checker', uv: .5 });
    W.box(cx + s * 21, 5, cz, .3, .6, .3, '#777'); W.box(cx + s * 20.4, 6.2, cz, .25, 2.2, 3.4, '#fff', { tex: 'metal' }); W.box(cx + s * 21, 3, cz + 3, .4, 6, .4, '#888', { tex: 'metal' });
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; W.box(cx + s * (19.5) + Math.cos(a) * .55, 5.6, cz + Math.sin(a) * .55, .1, .1, .38, '#ff6a2b', { ry: -a, tex: 'metal' }); }
    for (let i = 0; i < 5; i++) W.box(cx, .6 + i * 1.1, cz + s * (16.5 + i * 1.8), 40, 1.2 + i * .1, 1.8, ['#ffd23e', '#ff8a4c'][i % 2], { tex: 'concrete' });
    for (const k of [-1, 1]) { W.cyl(cx + s * 24, 6, cz + k * 15, .3, 12, '#6b7280', { tex: 'metal' }); g.box(cx + s * 24, 12.2, cz + k * 15, 3, 1.4, .5, '#fffbe0', { glow: 1, ry: s * k * .7 }); }
  }
}
function peak() {
  const [cx, cz] = ZONES.peak.c;
  for (let i = 0; i < 46; i++) { const a = R() * 7, r = 24 + R() * 26, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = height(x, z), s = .8 + R() * .7; W.cyl(x, y + 1 * s, z, .3 * s, 3 * s, '#6d4a31', { tex: 'bark', seg: 6 }); for (let k = 0; k < 3; k++) { const rr = (1.9 - k * .5) * s, yy = y + (2.6 + k * 1.4) * s; cell(x, y, z).cone(x, yy, z, rr, 2 * s, k % 2 ? '#d9ecf5' : '#2f6b4f', { seg: 7, flat: true, tex: 'leaves' }); col(RAPIER.ColliderDesc.cone(s, rr * .85), x, yy, z, { surf: 'leaf' }); } }
  for (let i = 0; i < 26; i++) { const a = R() * 7, r = 8 + R() * 34, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = 1 + R() * 2.2; W.blob(x, height(x, z), z, s, s * .8, s, '#8794a3', { tex: 'rock', ry: R() * 6 }); }
  // ice slide, summit cabin
  let p = null; for (let i = 0; i < 24; i++) { const k = 6 + i * 1.9, a = -.78 + Math.sin(i * .4) * .28, x = cx + Math.cos(a) * k, z = cz + Math.sin(a) * k, q = V(x, height(x, z) + .5, z); if (p) { const d = V().subVectors(q, p), l = d.length(), ry = Math.atan2(d.x, d.z), rx = -Math.asin(d.y / l); W.box((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, 3, .3, l + .7, '#a8e4ff', { tex: 'ice', ry, rx }); } p = q; }
  const y = height(cx, cz); W.box(cx, y + .1, cz, 7, .4, 7, '#a8713f', { tex: 'planks' }); for (const [a, b, w, d] of [[0, 3, 6, .3], [-3, 0, .3, 6], [3, 0, .3, 6]]) W.box(cx + a, y + 1.6, cz + b, w, 3, d, '#8c5a35', { tex: 'planks' }); for (const s of [-1, 1]) W.box(cx + s * 1.9, y + 4, cz, 4.6, .3, 7.4, '#eef6ff', { tex: 'snow', rz: -s * .6 }); cell(cx, y, cz).sph(cx, y + 2.6, cz, .22, .22, .22, '#ffd27a', { glow: 1 });
}
const forestTops = [];
function forest() {
  const [cx, cz] = ZONES.forest.c, sp = [[0, 0, 2.6, 30]]; for (let i = 0; i < 7; i++) sp.push([Math.cos(i * .9) * 15, Math.sin(i * .9) * 15, 1.4 + R() * .5, 19 + R() * 6]); for (let i = 0; i < 11; i++) sp.push([Math.cos(i * .571 + .3) * 31, Math.sin(i * .571 + .3) * 31, 1.1 + R() * .5, 14 + R() * 7]);
  sp.forEach(([dx, dz, r, h], i) => {
    const x = cx + dx, z = cz + dz, y = height(x, z); W.cyl(x, y + h / 2 - .5, z, r, h + 1, '#8a5d3b', { tex: 'bark', top: .62, seg: 9, uv: 3 });
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + i, s = .95 + R() * .4; cell(x, y, z).cone(x + Math.cos(a) * r, y + .7, z + Math.sin(a) * r, .75 * s, 2.2, '#7c5232', { tex: 'bark', rx: 0, rz: Math.cos(a) * .5, seg: 6 }); }
    for (let k = 0; k < 6; k++) { const a = k * 2.4 + i, by = y + h * (.35 + k * .1), L = 4 + R() * 3, e = V(x + Math.cos(a) * L, by + 1.4, z + Math.sin(a) * L); W.beam(V(x, by, z), e, .32, '#8a5d3b', { tex: 'bark', seg: 6 }); W.blob(e.x, e.y + .9, e.z, 2 + R(), 1.3, 2 + R(), R() > .5 ? '#4f9e3a' : '#69b545', { tex: 'leaves', uv: 3 }); }
    W.blob(x, y + h + 1.5, z, 4.6 + r, 3, 4.6 + r, '#5fae40', { tex: 'leaves', uv: 3, d: 2 }); forestTops.push(V(x, y + h + 4.5, z));
    if (i < 8) { const py = y + (i ? 8 : 9); W.cyl(x, py, z, r + 2.1, .3, '#c58a4e', { tex: 'planks', seg: 9 }); sp[i].push(py); }
    if (i % 3 === 1) W.beam(V(x + r + 2.4, y + h * .7, z), V(x + r + 2.4, y + 1.2, z), .08, '#5f8c3a', { surf: 'rope', seg: 5 });
  });
  for (let i = 1; i < 8; i++) for (const j of [0, i % 7 + 1]) { if (i === 7 && j === 1) continue; const A = sp[i], B = sp[j], a = V(cx + A[0], A[4], cz + A[1]), b = V(cx + B[0], B[4], cz + B[1]), d = V().subVectors(b, a).setY(0).normalize(); a.addScaledVector(d, A[2] + 1.8); b.addScaledVector(d, -B[2] - 1.8); const n = 7; for (let k = 0; k <= n; k++) { const t = k / n, q = a.clone().lerp(b, t); q.y -= Math.sin(t * Math.PI) * .7; W.box(q.x, q.y, q.z, 1.5, .16, a.distanceTo(b) / n * .86, k % 2 ? '#c58a4e' : '#b57d44', { tex: 'planks', ry: Math.atan2(d.x, d.z) }); } }
}
function cave() {
  const [cx, cz] = ZONES.cave.c, dir = V(-cx, 0, -cz).normalize(), g0 = P.ico(4), p = g0.attributes.position, inn = [], out = [];
  for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map(k => V().fromBufferAttribute(p, i + k)), c = V().add(t[0]).add(t[1]).add(t[2]).divideScalar(3); if (c.y < -.12 || (c.dot(dir) > .93 && c.y < .3)) continue; for (const q of t) { const k = noise(q.x * 5 + 7, q.z * 5 + q.y * 4), k2 = noise(q.x * 3, q.z * 3 + q.y * 3); inn.push(q.clone().multiply(V(26, 17, 26)).multiplyScalar(.9 + k * .16)); out.push(q.clone().multiply(V(29, 20, 29)).multiplyScalar(.96 + k2 * .2)); } }
  const mk = (a, color, o) => { const g = new THREE.BufferGeometry().setFromPoints(a); g.computeVertexNormals(); cell(cx, 0, cz).add(g, mtx(cx, 0, cz), color, { flat: true, tex: 'rock', uv: 5, ...o }); const f = new Float32Array(a.length * 3); a.forEach((q, i) => f.set([q.x + cx, q.y, q.z + cz], i * 3)); trimesh(f, Uint32Array.from(a.map((_, i) => i)), 'plain'); };
  mk(inn, '#5b5078', { inside: true }); mk(out, '#8d8580', { tint: (q, n) => n.y > .75 ? '#6db04a' : '#8d8580' });
  const cols = ['#c27bff', '#5ce1ff', '#ff7ac8', '#7dffb0'];
  for (let i = 0; i < 44; i++) { const a = R() * 7, r = 6 + R() * 17, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (V(x - cx, 0, z - cz).normalize().dot(dir) > .8) continue; const c = cols[i % 4], s = .5 + R() * 1.4; if (i % 3) for (let k = 0; k < 3; k++) { const h = s * (2 + R() * 2.4); W.cyl(x + R() * s, h * .35, z + R() * s, .4 * s, h, c, { glow: 1, seg: 5, top: .15, rx: R() * .7 - .35, rz: R() * .7 - .35, flat: true, surf: 'glass' }); } else { W.cyl(x, 1.1 * s, z, .35 * s, 2.2 * s, '#efe3cf', { seg: 7 }); cell(x, 0, z).sph(x, 2.2 * s, z, 1.7 * s, .8 * s, 1.7 * s, c, { glow: 1 }); col(RAPIER.ColliderDesc.cylinder(.35 * s, 1.5 * s), x, 2.4 * s, z, { surf: 'bounce' }); } }
  for (let i = 0; i < 30; i++) { const a = R() * 7, r = R() * 18, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = 16.4 * Math.sqrt(1 - (r / 26) ** 2), h = 1.5 + R() * 4; cell(x, y, z).cone(x, y - h / 2, z, .5 + R() * .5, h, '#4c4366', { rx: Math.PI, tex: 'rock', seg: 6, flat: true }); }
}
export const movers = [];
function lava() {
  const [cx, cz] = ZONES.lava.c; W.cyl(cx, 0, cz, 4.5, 16, '#4a383c', { tex: 'rock', top: .45, seg: 9 }); W.cyl(cx, 8.1, cz, 3, .4, '#ffb03a', { tex: 'metal', seg: 9 });
  let k = 0; for (const [n, r, y] of [[13, 25, -2.6], [10, 18, -.6], [8, 11.5, 1.8]]) for (let i = 0; i < n; i++, k++) { const a = i / n * 6.283 + r, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = 1.5 + R(), yy = y + R() * 1.2; W.cyl(x, yy - 3.2, z, s, 6.4, '#58454a', { tex: 'rock', top: .8 + R() * .3, seg: 7, flat: true }); if (k % 4 === 0) { W.box(x, yy + 1.6, z, .4, 3.2, .4, '#2b2024', { tex: 'metal' }); cell(x, yy, z).sph(x, yy + 3.4, z, .3, .3, .3, '#ff9a3c', { glow: 1 }); } }
}
function toys() {
  const [cx, cz] = ZONES.toys.c, cs = ['#ff5e5e', '#4bb3fd', '#ffd23e', '#7bdc5c', '#c27bff', '#ff9b3d'];
  let i = 0; for (const [x, z, s, y] of [[-14, -8, 5, 0], [-14, -3, 4, 0], [-13, -7, 4, 5], [-13, -6.6, 3, 9], [12, -14, 5, 0], [17, -13, 4.5, 0], [14.5, -13.6, 4, 5], [4, 14, 3.5, 0]]) { const c = cs[i++ % 6]; W.box(cx + x, y + s / 2, cz + z, s, s, s, c, { ry: R() * .5 - .25, tex: 'planks', uv: 4 }); }
  for (let k = 0; k < 7; k++) { const a = k * .9, r = k ? 11 : 0, x = cx + Math.cos(a) * r + 2, z = cz + Math.sin(a) * r, y = 1 + (k % 3) * 1.5; W.cyl(x, y / 2, z, 2.4, y, cs[k % 6], { seg: 14 }); W.cyl(x, y + .1, z, 2.1, .25, '#23262e', { seg: 14, surf: 'bounce' }); }
  for (let k = 0; k < 10; k++) W.box(cx + 24, .4 + k * .8, cz - 6 + k * 1.5, 4, .5, 1.6, cs[k % 6]); W.box(cx + 24, 8.2, cz + 11, 5, .4, 5, '#f4f1ea', { tex: 'checker' }); W.box(cx + 13, 4.1, cz + 11, 18.6, .3, 3, '#ff5e9a', { rz: .46, surf: 'ice' }); for (const s of [-1, 1]) W.box(cx + 13, 4.6, cz + 11 + s * 1.6, 18.6, 1, .2, '#ffd23e', { rz: .46 });
  for (const s of [-1, 1]) W.box(cx - 8, 2.6, cz + 17 + s * 3, 12, .25, .25, '#e2483d', { tex: 'metal' }); for (let k = 0; k < 9; k++) W.beam(V(cx - 13.5 + k * 1.4, 2.6, cz + 14), V(cx - 13.5 + k * 1.4, 2.6, cz + 20), .11, '#f4f1ea', { tex: 'metal', surf: 'rope', seg: 6 }); for (const a of [-14, -2]) for (const b of [14, 20]) W.box(cx + a, 1.3, cz + b, .35, 2.6, .35, '#3569c9', { tex: 'metal' });
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; W.box(cx - 24, 4.4 + Math.sin(a) * 4, cz + Math.cos(a) * 4, 2, .5, 1.9, cs[k % 6], { rx: -a - Math.PI / 2 }); }
}
function moon() {
  W.cyl(0, MOON - 3, 0, 14, 6, '#8e8f98', { tex: 'rock', top: 2.4, seg: 16 }); for (let i = 0; i < 16; i++) { const a = R() * 7, r = 8 + R() * 24, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 1 + R() * 2.4; if (i % 2) W.blob(x, MOON, z, s, s * .8, s, '#b9bac4', { tex: 'rock' }); else for (let k = 0; k < 9; k++) { const b = k / 9 * 6.283; W.box(x + Math.cos(b) * s, MOON + .1, z + Math.sin(b) * s, .7, .5, s * .75, '#a3a4ae', { ry: -b, tex: 'rock' }); } }
  W.cyl(-12, MOON + 4, 6, 1.5, 6, '#f4f1ea', { tex: 'metal', seg: 12 }); cell(0, MOON, 0).cone(-12, MOON + 8.2, 6, 1.5, 2.4, '#e2483d', { seg: 12 }); for (let k = 0; k < 3; k++) W.box(-12 + Math.cos(k * 2.1) * 1.7, MOON + 1.4, 6 + Math.sin(k * 2.1) * 1.7, 1.4, 2.6, .2, '#e2483d', { ry: -k * 2.1 });
  W.cyl(8, MOON + 2, -9, .07, 4, '#ddd', { tex: 'metal', seg: 5 }); cell(0, MOON, 0).box(9.1, MOON + 3.5, -9, 2.2, 1.2, .06, '#ffd23e');
}
export const maze = { n: 17, s: 4.2, walls: new Set() };
function level0() {
  const { n, s, walls } = maze, w = n * s, y = LEVEL0, h = 3.4, o = -w / 2;
  W.box(0, y - .5, 0, w, 1, w, '#b59a4a', { tex: 'carpet' }); W.box(0, y + h + .5, 0, w, 1, w, '#d8cf9c', { tex: 'tile' });
  const wall = (x, z, a, b) => W.box(x, y + h / 2, z, a, h, b, '#d9bf58', { tex: 'wallpaper' });
  for (const k of [-1, 1]) { wall(k * w / 2, 0, .3, w); wall(0, k * w / 2, w, .3); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const mid = Math.abs(i - 8) < 2 && Math.abs(j - 8) < 2; if (!mid && i && R() < .36) { walls.add(i + ',' + j + 'x'); wall(o + i * s, o + (j + .5) * s, .3, s + .3); } if (!mid && j && R() < .36) { walls.add(i + ',' + j + 'z'); wall(o + (i + .5) * s, o + j * s, s + .3, .3); } if ((i + j) % 2 === 0) cell(o + i * s, y, o + j * s).box(o + (i + .5) * s, y + h - .02, o + (j + .5) * s, 1.3, .06, 1.3, R() > .15 ? '#fff6d0' : '#5a5540', { glow: 1 }); }
}
function scatter() {
  for (let i = 0; i < 230; i++) {
    const a = R() * 6.283, r = 50 + R() * 112, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Object.keys(ZONES).some(k => Zd(k, x, z) < (k === 'peak' ? 52 : 42))) continue; const y = height(x, z), t = R();
    if (t < .45) { const h = 4 + R() * 4; W.cyl(x, y + h / 2 - .4, z, .42, h, '#8a5d3b', { tex: 'bark', top: .7, seg: 7 }); W.blob(x, y + h + .6, z, 2.3, 1.9, 2.3, R() > .5 ? '#5fae40' : '#7fbf45', { tex: 'leaves', uv: 3 }); W.blob(x + 1.1, y + h - .5, z + .6, 1.4, 1.1, 1.4, '#4f9e3a', { tex: 'leaves', uv: 3 }); }
    else if (t < .75) { const s = .5 + R() * 1.8; W.blob(x, y + s * .2, z, s, s * .75, s, '#938b84', { tex: 'rock', ry: R() * 6 }); } else W.blob(x, y + .3, z, 1, .7, 1, '#4f9e3a', { tex: 'leaves', soft: 1 });
  }
  const g = new Geo(); for (let k = 0; k < 3; k++) g.add(new THREE.ConeGeometry(.045, .5, 3), mtx(k * .11 - .1, .22, k % 2 * .1, 1, .7 + k * .2, 1, .2 * k - .2, k, .2), '#8fd455', { flat: true }); g.sph(.25, .33, .1, .06, .06, .06, '#fff', { lo: 1 });
  const inst = new THREE.InstancedMesh(g.build(), MAT.main, 1500), d = new THREE.Object3D(), c = new THREE.Color(); let m = 0;
  for (let i = 0; i < 6000 && m < 1500; i++) { const x = (R() - .5) * 320, z = (R() - .5) * 320, r = Math.hypot(x, z); if (r < 20 || (r > 36 && r < 48) || r > 155 || ['city', 'arena', 'lake', 'lava', 'cave', 'toys'].some(k => Zd(k, x, z) < 40) || Zd('peak', x, z) < 46) continue; d.position.set(x, height(x, z), z); d.rotation.y = R() * 6; d.scale.setScalar(.35 + R() * .5); d.updateMatrix(); inst.setMatrixAt(m, d.matrix); inst.setColorAt(m, c.set(['#ffffff', '#ffe9a8', '#ffc9dc'][m % 3])); m++; }
  inst.count = m; G.scene.add(inst); G.flora = inst;
}

// ---------- liquids, sky, portals, collectables ----------
let water, lavaM, sky, sun, hemi, precip, stars;
function liquid(size, cx, cz, y, seg, a, b, op) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: op < 1, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, op: { value: op }, lum: { value: 1 } }]), fog: true,
    vertexShader: `varying vec2 vP; uniform float t;\n#include <fog_pars_vertex>\nvoid main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.); vP=w.xz; w.y+=sin(w.x*.5+t*1.3)*.09+sin(w.z*.7+t)*.08; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec2 vP; uniform float t,op,lum; uniform vec3 a,b;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){ vec2 q=floor(vP*7.)/7.; float n=sin(q.x*1.1+t+sin(q.y*1.7+t*.6)*1.6)*sin(q.y*1.3-t*.7+sin(q.x*.9)*1.8); float k=smoothstep(.55,.72,n)+smoothstep(.1,.5,n)*.35; gl_FragColor=vec4(mix(a,b,k)*lum,op+k*.2);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` }));
  m.position.set(cx, y, cz); G.scene.add(m); return m;
}
export const TIME = { t: .34, run: true, weather: 'clear', flash: 0, nextBolt: 5 };
function skies() {
  sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sun: { value: V(0, 1, 0) }, night: { value: 0 }, t: { value: 0 }, cloud: { value: .5 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,bot,sun; uniform float night,t,cloud; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(bot,top,pow(y,.55)); float s=dot(v,sun); c+=vec3(1.,.85,.5)*(smoothstep(.9965,.9975,s)*1.4+pow(max(s,0.),60.)*.25)*(1.-night); c=mix(c,vec3(.95,.96,1.),smoothstep(.9975,.998,-s)*night);
    vec3 g=floor(v*160.); float st=step(.9965,h(g.xy+g.z*7.))*night*smoothstep(.02,.2,v.y); c+=st*(.6+.4*sin(t*2.+g.x)); if(v.y>.03){ vec2 u=v.xz/(v.y+.18)*1.6+t*.012; float k=n(u)*.55+n(u*2.3)*.3+n(u*5.)*.15; k=smoothstep(.72-cloud*.4,.86-cloud*.3,k)*smoothstep(.03,.2,v.y); c=mix(c,mix(vec3(1.),bot*.6,night*.8+cloud*.25),k*.85);} gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
  sky.renderOrder = -10; sky.frustumCulled = false; G.scene.add(sky); G.scene.fog = new THREE.Fog('#bfe3ff', 60, 330);
  hemi = new THREE.HemisphereLight('#dff1ff', '#8a7a5c', 1.6); sun = new THREE.DirectionalLight('#fff1d0', 2.2); sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 190 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .06; G.scene.add(hemi, sun, sun.target); G.sun = sun; G.hemi = hemi;
  const n = 1400, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = R(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  precip = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, o: { value: V() }, snow: { value: 0 } }, vertexShader: 'uniform float t,snow; uniform vec3 o; void main(){ vec3 s=vec3(34.,22.,34.); vec3 p=position*s; p.y-=t*mix(24.,3.,snow); p.x+=sin(t+position.z*40.)*snow; p=mod(p-o,s)-s*.5+o; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(26.,mix(90.,60.,snow)/-m.z); }', fragmentShader: 'uniform float snow; void main(){ vec2 c=gl_PointCoord-.5; if(snow<.5){ if(abs(c.x)>.06) discard; gl_FragColor=vec4(.7,.85,1.,.5);} else { if(length(c)>.4) discard; gl_FragColor=vec4(1.,1.,1.,.9);} }' })); precip.frustumCulled = false; precip.visible = false; G.scene.add(precip);
}
const dayTop = new THREE.Color('#2f86e0'), dayBot = new THREE.Color('#bfe6ff'), nTop = new THREE.Color('#070b24'), nBot = new THREE.Color('#25305f'), dusk = new THREE.Color('#ff9a5c'), grey = new THREE.Color('#7f8a96');
export function zoneAt(p) {
  if (p.y < -60) return 'level0'; if (p.y > 110) return 'moon'; if (Zd('cave', p.x, p.z) < 25 && p.y < 17) return 'cave';
  for (const k in ZONES) if (Zd(k, p.x, p.z) < 44) return k; return Math.hypot(p.x, p.z) < 50 ? 'plaza' : 'wilds';
}
export function tickWorld(dt, p) {
  const T = TIME; if (T.run) T.t = (T.t + dt / 600) % 1; const ang = (T.t - .25) * Math.PI * 2, e = Math.sin(ang), day = smooth(-.12, .22, e), dk = smooth(.35, .02, Math.abs(e)) * .75, z = zoneAt(p), dir = V(Math.cos(ang) * .8, e, .45).normalize(), U = sky.material.uniforms, wet = T.weather === 'rain' || T.weather === 'storm' ? .7 : T.weather === 'fog' ? .8 : T.weather === 'snow' ? .5 : 0;
  U.top.value.copy(nTop).lerp(dayTop, day).lerp(grey, wet * day * .9); U.bot.value.copy(nBot).lerp(dayBot, day).lerp(dusk, dk * (1 - wet)).lerp(grey, wet * day * .8); U.sun.value.copy(dir); U.night.value = 1 - day; U.t.value = G.time; U.cloud.value = wet ? .95 : .45;
  if (z === 'moon') { U.top.value.set('#02030a'); U.bot.value.set('#101430'); U.night.value = 1; U.cloud.value = -1; }
  const f = G.scene.fog; f.color.copy(U.bot.value); f.near = T.weather === 'fog' ? 6 : wet ? 30 : 70; f.far = T.weather === 'fog' ? 48 : wet ? 210 : 340;
  let hi = lerp(.75, 1.75, day) * (1 - wet * .2), si = lerp(.35, 2.3, day) * (1 - wet * .7), hc = '#dff1ff';
  if (z === 'cave') { hi = 2; si = 0; f.color.set('#2c2150'); f.near = 10; f.far = 75; hc = '#c9b4ff'; } if (z === 'level0') { hi = 3.4; si = 0; f.color.set('#b8a350'); f.near = 6; f.far = 44; hc = '#fff3bf'; if (G.time % 11 < .25 && Math.random() < .5) hi = .9; }
  if (G.nightmare) { hi *= .55; si *= .5; f.far = Math.min(f.far, 60); f.near = 5; }
  if (T.weather === 'storm' && (T.nextBolt -= dt) < 0) { T.nextBolt = rand(3, 9); T.flash = 1; const q = V(p.x + rand(-50, 50), 0, p.z + rand(-50, 50)); q.y = height(q.x, q.z); setTimeout(() => sfx.boom(q, .8), 500); emit('lightning', q); } T.flash = Math.max(0, T.flash - dt * 3); hi += T.flash * 3;
  hemi.intensity = lerp(hemi.intensity, hi, T.flash ? 1 : .15); sun.intensity = lerp(sun.intensity, si, .15); hemi.color.set(hc); sun.color.set('#fff1d0').lerp(dusk, dk * .7); if (day < .5) sun.color.set('#9db4ff');
  const s = day < .5 ? dir.clone().negate() : dir; if (s.y < .15) s.y = .15; const gx = Math.round(p.x / 2) * 2, gz = Math.round(p.z / 2) * 2; sun.position.set(gx, p.y, gz).addScaledVector(s, 90); sun.target.position.set(gx, p.y, gz);
  sky.position.copy(p); sky.visible = z !== 'level0'; for (const m of [water, lavaM]) m.material.uniforms.t.value = G.time; water.material.uniforms.lum.value = lerp(.3, 1, day);
  precip.visible = ['rain', 'storm', 'snow'].includes(T.weather) && z !== 'cave' && z !== 'level0' && z !== 'moon'; if (precip.visible) { const u = precip.material.uniforms; u.t.value = G.time; u.o.value.copy(p); u.snow.value = T.weather === 'snow' ? 1 : 0; }
  for (const q of portals) { q.ring.rotation.z += dt; q.disc.material.opacity = .55 + Math.sin(G.time * 3) * .12; }
  bananaMesh.rotation.y += dt * 2;
  G.day = day; return z;
}
/** 'water' | 'lava' | null for a point */
export function fluid(p) {
  if (G.lavaY > -50 && p.y < G.lavaY && p.y > -60) return 'lava';
  if (p.y < WATER && p.y > -20 && Zd('lake', p.x, p.z) < 40) return 'water'; if (p.y < LAVA + .1 && p.y > -20 && Zd('lava', p.x, p.z) < 36) return 'lava'; return null;
}
export function setLava(y) { // flood mode raises a second lava sheet over the whole map
  G.lavaY = y; if (!G.flood) { G.flood = liquid(380, 0, 0, 0, 40, '#c92a08', '#ffc83d', 1); } G.flood.visible = y > -50; G.flood.position.y = y; G.flood.material.uniforms.t.value = G.time;
}

export const portals = [], DEST = {};
function portal(x, y, z, face, label, color, dest) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; const ring = new THREE.Mesh(new Geo().tor(0, 0, 0, 1.35, color, { t: .12, glow: 1 }).build(), MAT.main), disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false })); ring.position.y = disc.position.y = 1.55;
  const s = panel(2.9, .62, 384, { transparent: true }); s.position.y = 3.35; s.redraw((c, w, h) => { c.fillStyle = '#1c2230'; c.beginPath(); c.roundRect(0, 0, w, h, 22); c.fill(); c.fillStyle = color; c.font = `46px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, h / 2 + 3, w - 26); }); const s2 = new THREE.Mesh(s.geometry, s.material); s2.position.y = 3.35; s2.rotation.y = Math.PI; g.add(ring, disc, s, s2); G.scene.add(g); portals.push({ p: V(x, y + 1.3, z), ring, disc, dest, label });
}
function placePortals() {
  const ks = Object.keys(ZONES), all = [...ks.map(k => [k, ZONES[k].name, ZONES[k].color]), ['moon', 'The Moon', '#cfd4ff'], ['level0', 'Level 0', '#e8cf5a']];
  for (const k of ks) { const [x, z] = ZONES[k].c, l = Math.hypot(x, z), r = k === 'peak' ? 62 : k === 'cave' ? 74 : k === 'lake' ? 72 : 70, a = x / l * r, b = z / l * r; DEST[k] = V(a, height(a, b) + 1, b); DEST[k].yaw = Math.atan2(-x, -z); const s = x / l * (r - 6), t = z / l * (r - 6); portal(s, height(s, t), t, Math.atan2(x, z), 'Home', '#fff3c4', 'home'); }
  DEST.moon = V(0, MOON + 1, 14); DEST.moon.yaw = 0; portal(0, MOON, 20, Math.PI, 'Home', '#fff3c4', 'home'); DEST.level0 = V(0, LEVEL0 + 1, 0); DEST.level0.yaw = 0; portal(maze.s * 7, LEVEL0, -maze.s * 6.9, 0, 'Exit', '#8dffb0', 'home'); DEST.home = V(0, 1.2, 11); DEST.home.yaw = 0;
  all.forEach(([k, n, c], i) => { const a = Math.PI * 1.5 + (i - 4.5) * .39, x = Math.cos(a) * 16.5, z = Math.sin(a) * 16.5; portal(x, 0, z, Math.atan2(-x, -z), n, c, k); });
}
let bananaMesh; const bananaPos = [];
function bananas() {
  const L = ZONES, h = (x, z, y = .9) => bananaPos.push(V(x, height(x, z) + y, z)), abs = (x, y, z) => bananaPos.push(V(x, y, z)), c = L.city.c;
  [16, 30, 12, 38, 22, 46, 26, 18].forEach((t, i) => { const k = i < 6 ? i : i + 1; abs(c[0] + (k % 3 - 1) * 21 - 1, t + 1.2, c[1] + (Math.floor(k / 3) - 1) * 21 + 3); }); abs(c[0] + 4, 54.6, c[1]); abs(c[0] + 6, 24.4, c[1]);
  forestTops.slice(0, 8).forEach(p => abs(p.x, p.y + .4, p.z)); h(L.peak.c[0], L.peak.c[1], 1.4); for (let i = 0; i < 4; i++) h(L.peak.c[0] + Math.cos(i * 1.6) * 26, L.peak.c[1] + Math.sin(i * 1.6) * 26);
  h(L.lake.c[0] + 9, L.lake.c[1] + 12); h(L.lake.c[0], L.lake.c[1]); h(L.lake.c[0] - 3, L.lake.c[1] + 14); abs(L.lake.c[0] - 11 * .707, 14.2, L.lake.c[1] - 11 * .707); abs(L.lava.c[0], 9.4, L.lava.c[1]); for (let i = 0; i < 3; i++) abs(L.lava.c[0] + Math.cos(i * 2 + 18) * 18, 3.4, L.lava.c[1] + Math.sin(i * 2 + 18) * 18);
  for (let i = 0; i < 4; i++) h(L.cave.c[0] + Math.cos(i * 1.57) * 12, L.cave.c[1] + Math.sin(i * 1.57) * 12, 1.4); abs(L.toys.c[0] - 13, 13, L.toys.c[1] - 6.6); abs(L.toys.c[0] + 24, 9.6, L.toys.c[1] + 11); abs(L.toys.c[0] + 14.5, 10.2, L.toys.c[1] - 13.6); abs(L.arena.c[0] + 20.4, 8, L.arena.c[1]); abs(L.arena.c[0] - 20.4, 8, L.arena.c[1]);
  abs(-12, MOON + 10.4, 6); abs(20, MOON + 1.2, 12); abs(-20, MOON + 1.2, -14); abs(0, 7.4, 29 * 0 + 0); [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b]) => abs(a * 20.5, 7.2, b * 20.5)); abs(-maze.s * 7, LEVEL0 + 1, maze.s * 6); abs(maze.s * 6, LEVEL0 + 1, maze.s * 7);
  while (bananaPos.length < 50) { const a = R() * 6.28, r = 60 + R() * 90; h(Math.cos(a) * r, Math.sin(a) * r, 2.2); } bananaPos.length = 50;
  const g = new Geo(); for (let i = 0; i < 6; i++) { const a = -.9 + i * .36; g.sph(Math.cos(a) * .3 - .2, Math.sin(a) * .3, 0, .085, .1, .085, '#ffd21f', { glow: 1, lo: 1 }); } g.sph(-.02, .32, 0, .035, .06, .035, '#6b4a14'); bananaMesh = new THREE.Object3D(); G.bananaInst = new THREE.InstancedMesh(g.build(), MAT.main, 50); G.bananaInst.frustumCulled = false; G.scene.add(G.bananaInst);
}
export function tickBananas(p) {
  const m = bananaMesh; bananaPos.forEach((b, i) => { const got = save.bananas.includes(i); if (!got && b.distanceToSquared(p) < 1.7 * (G.player.scale ** 2)) { save.bananas.push(i); persist(); burst(b, '#ffd21f', 24, 4); sfx.good(b); emit('banana', save.bananas.length); } m.position.copy(b); m.position.y += Math.sin(G.time * 2 + i) * .12; m.scale.setScalar(got ? 0 : 1.3); m.updateMatrix(); G.bananaInst.setMatrixAt(i, m.matrix); }); G.bananaInst.instanceMatrix.needsUpdate = true;
}

export function buildWorld() {
  fixed = G.phys.createRigidBody(RAPIER.RigidBodyDesc.fixed()); const t = terrain();
  hub(); city(); lake(); arena(); peak(); forest(); cave(); lava(); toys(); moon(); level0(); scatter(); G.phys.step(); terrainMesh(t);
  for (const g of cells.values()) { const m = new THREE.Mesh(g.build(), MAT.main); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; G.scene.add(m); }
  water = liquid(82, ...ZONES.lake.c, WATER, 24, '#1f8fc4', '#c9f6ff', .72); lavaM = liquid(68, ...ZONES.lava.c, LAVA, 20, '#c92a08', '#ffc83d', 1); G.lavaY = -999;
  skies(); placePortals(); bananas();
}
