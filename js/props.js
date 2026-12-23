// Everything you can spawn: props, building blocks, contraptions and vehicles, plus welds, explosions and saves.
import { THREE, RAPIER, V, Q, G, Geo, MAT, P, clamp, rand, pick, owner, GRP, sfx, burst, ray, bury, save, persist, emit, yawQ, noise, SOLID } from './core.js';
import { fluid, WATER } from './world.js';
import { ragdolls, Ragdoll, PATTERNS, FURS, HATS } from './monke.js';

const wood = { tex: 'planks' }, met = { tex: 'metal' }, B = '#c58a4e';
const wheels = (g, x, z, r = .3) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { g.cyl(a * x, -.12, b * z, r, .24, '#23252c', { rz: Math.PI / 2, seg: 12 }); g.cyl(a * (x + .01), -.12, b * z, r * .5, .25, '#cfd6e0', { rz: Math.PI / 2, seg: 8 }); } };
// c: box [hx,hy,hz] | ball r | cyl [hh,r] | hull ; m: mass kg
export const DEFS = {
  crate: { cat: 'Props', c: [.4, .4, .4], m: 12, surf: 'wood', g: g => { g.box(0, 0, 0, .76, .76, .76, B, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.box(a * .36, b * .36, 0, .1, .1, .81, '#a06c38', wood); g.box(a * .36, 0, b * .36, .1, .81, .1, '#a06c38', wood); g.box(0, a * .36, b * .36, .81, .1, .1, '#a06c38', wood); } } },
  'big crate': { cat: 'Props', c: [.8, .8, .8], m: 60, surf: 'wood', g: g => { g.box(0, 0, 0, 1.52, 1.52, 1.52, '#b57d44', wood); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.box(a * .72, b * .72, 0, .2, .2, 1.62, '#8f5f31', wood); g.box(a * .72, 0, b * .72, .2, 1.62, .2, '#8f5f31', wood); g.box(0, a * .72, b * .72, 1.62, .2, .2, '#8f5f31', wood); } } },
  barrel: { cat: 'Props', c: { cyl: [.5, .36] }, m: 25, surf: 'metal', g: g => { g.cyl(0, 0, 0, .35, 1, '#2f7fd6', met); for (const y of [-.47, 0, .47]) g.cyl(0, y, 0, .38, .06, '#235fa3'); } },
  'boom barrel': { cat: 'Boom', c: { cyl: [.5, .36] }, m: 25, surf: 'metal', boom: 7, g: g => { g.cyl(0, 0, 0, .35, 1, '#d8342b', met); for (const y of [-.47, .47]) g.cyl(0, y, 0, .38, .06, '#9e1f19'); g.cyl(0, 0, 0, .356, .3, '#ffd23e'); g.cyl(0, .52, 0, .08, .08, '#333'); } },
  tnt: { cat: 'Boom', c: [.3, .3, .3], m: 10, surf: 'wood', fuse: 3.5, boom: 8, hint: 'Hit it or hold it to light the fuse', g: g => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) g.cyl(a * .19, 0, b * .19, .095, .58, '#e0352b', { seg: 7 }); g.box(0, 0, 0, .6, .2, .6, '#f5efe2'); g.cyl(0, .35, 0, .02, .14, '#222'); } },
  'mega nuke': { cat: 'Boom', c: { cyl: [.8, .4] }, m: 60, surf: 'metal', boom: 22, fuse: 6, g: g => { g.cyl(0, 0, 0, .4, 1.2, '#5e6b3c', met); g.sph(0, .6, 0, .4, .45, .4, '#5e6b3c'); g.cyl(0, .1, 0, .405, .2, '#ffd23e'); for (let i = 0; i < 4; i++) g.box(Math.cos(i * 1.57) * .4, -.6, Math.sin(i * 1.57) * .4, .5, .4, .05, '#444c2c', { ry: -i * 1.57 }); } },
  firework: { cat: 'Boom', c: { cyl: [.3, .09] }, m: 2, fuse: 1, fly: 1, surf: 'wood', g: g => { g.cyl(0, .05, 0, .08, .4, '#ff5e9a'); g.cone(0, .32, 0, .1, .16, '#ffd23e'); g.box(0, -.25, .06, .03, .5, .03, B); } },
  'beach ball': { cat: 'Balls', c: .45, m: 1.2, rest: .85, damp: .5, surf: 'bounce', g: g => g.sph(0, 0, 0, .45, .45, .45, '#fff', { tint: q => ['#ff5e5e', '#fff', '#4bb3fd', '#fff', '#ffd23e', '#fff'][Math.floor((Math.atan2(q.x, q.z) + Math.PI) / 6.2832 * 5.99)] }) },
  'soccer ball': { cat: 'Balls', c: .24, m: 1, rest: .7, g: g => g.add(P.ico(2), new THREE.Matrix4().makeScale(.24, .24, .24), '#fff', { flat: 1, tint: q => noise(q.x * 9 + 20, q.y * 9 + q.z * 7 + 20) > .62 ? '#1d1f26' : '#fff' }) },
  basketball: { cat: 'Balls', c: .25, m: 1, rest: .82, g: g => { g.sph(0, 0, 0, .25, .25, .25, '#ef7d2d', { tex: 'fur' }); for (const r of [0, 1.57]) g.tor(0, 0, 0, .245, '#2b1a10', { t: .03, ry: r }); g.tor(0, 0, 0, .245, '#2b1a10', { t: .03, rx: 1.57 }); } },
  'bowling ball': { cat: 'Balls', c: .28, m: 45, rest: .1, surf: 'metal', light: 1, g: g => { g.sph(0, 0, 0, .28, .28, .28, '#30206b'); for (const [x, y] of [[-.06, .05], [.06, .05], [0, -.05]]) g.sph(x, y, -.262, .025, .025, .02, '#111', { lo: 1 }); } },
  'super ball': { cat: 'Balls', c: .16, m: .6, rest: 1.08, surf: 'bounce', g: g => g.sph(0, 0, 0, .16, .16, .16, '#ff4fd8', { glow: 1 }) },
  'giant ball': { cat: 'Balls', c: 1.6, m: 80, rest: .5, surf: 'bounce', g: g => g.add(P.sph(18, 12), new THREE.Matrix4().makeScale(1.6, 1.6, 1.6), '#7bdc5c', { tint: q => Math.sin(q.y * 5) > 0 ? '#7bdc5c' : '#eafbe0' }) },
  boulder: { cat: 'Props', c: 'hull', m: 160, g: g => { const i = P.ico(1).clone(), p = i.attributes.position; for (let k = 0; k < p.count; k++) { const s = .75 + noise(p.getX(k) * 2 + 9, p.getY(k) * 2 + p.getZ(k) * 3) * .35; p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * .9, p.getZ(k) * s); } g.add(i, new THREE.Matrix4(), '#938b84', { flat: 1, tex: 'rock' }); } },
  plank: { cat: 'Props', c: [.25, .05, 1.5], m: 9, surf: 'wood', g: g => g.box(0, 0, 0, .5, .1, 3, B, wood) },
  log: { cat: 'Props', c: { cyl: [1.2, .28] }, m: 50, surf: 'wood', g: g => { g.cyl(0, 0, 0, .28, 2.38, '#8a5d3b', { tex: 'bark' }); g.cyl(0, 0, 0, .22, 2.4, '#d9ae78'); } },
  couch: { cat: 'Props', c: 'hull', m: 40, surf: 'leaf', g: g => { g.box(0, -.2, 0, 1.9, .4, .85, '#b8433a', { tex: 'fur' }); g.box(0, .2, .33, 1.9, .7, .22, '#b8433a', { tex: 'fur' }); for (const s of [-1, 1]) { g.box(s * .87, .05, 0, .2, .4, .85, '#9c352d', { tex: 'fur' }); g.box(s * .4, .05, -.05, .76, .16, .65, '#cc5247', { tex: 'fur' }); } } },
  chair: { cat: 'Props', c: 'hull', m: 7, surf: 'wood', g: g => { g.box(0, 0, 0, .5, .07, .5, B, wood); g.box(0, .37, .22, .5, .66, .06, B, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * .21, -.24, b * .21, .06, .45, .06, '#8f5f31', wood); } },
  table: { cat: 'Props', c: [.8, .04, .5], more: [[-.7, -.38, -.4], [.7, -.38, -.4], [-.7, -.38, .4], [.7, -.38, .4]].map(p => ({ b: [.05, .35, .05], p })), m: 18, surf: 'wood', g: g => { g.box(0, 0, 0, 1.6, .08, 1, B, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * .7, -.38, b * .4, .1, .7, .1, '#8f5f31', wood); } },
  'traffic cone': { cat: 'Props', c: 'hull', m: 3, g: g => { g.box(0, -.32, 0, .5, .05, .5, '#ff6a1f'); g.cone(0, .02, 0, .19, .66, '#ff6a1f'); g.cyl(0, -.02, 0, .125, .12, '#fff', { top: .75 }); } },
  tyre: { cat: 'Props', c: { cyl: [.13, .42], x: 1 }, m: 9, rest: .7, surf: 'bounce', g: g => g.tor(0, 0, 0, .31, '#26282f', { ry: Math.PI / 2, t: .38 }) },
  watermelon: { cat: 'Food', c: .3, m: 5, smash: '#ff4a55', g: g => g.sph(0, 0, 0, .3, .3, .36, '#3b9c3e', { tint: q => Math.sin(Math.atan2(q.x, q.y) * 7 + Math.sin(q.z * 20) * .5) > .2 ? '#2a6f2c' : '#7cc95a' }) },
  'mega banana': { cat: 'Food', c: 'hull', m: 20, g: g => { for (let i = 0; i < 9; i++) { const a = -1.1 + i * .275, s = .24 - Math.abs(i - 4) * .025; g.sph(Math.cos(a) * 1.1 - .8, Math.sin(a) * 1.1, 0, s, .25, s, '#ffd21f'); } g.cyl(-.26, 1.12, 0, .06, .22, '#6b4a14', { rz: .5 }); } },
  pizza: { cat: 'Food', c: { cyl: [.05, .55] }, m: 3, g: g => { g.cyl(0, 0, 0, .55, .07, '#d99a4a', { seg: 16 }); g.cyl(0, .03, 0, .48, .05, '#ffd25c', { seg: 16 }); for (let i = 0; i < 9; i++) g.cyl(Math.cos(i * 2.4) * (.1 + i * .035), .06, Math.sin(i * 2.4) * (.1 + i * .035), .065, .02, '#c8372d', { seg: 8 }); } },
  donut: { cat: 'Food', c: { cyl: [.16, .5] }, m: 8, rest: .5, g: g => { g.tor(0, 0, 0, .35, '#d99a4a', { rx: 1.5708, t: .42 }); g.tor(0, .05, 0, .35, '#ff7ac8', { rx: 1.5708, t: .39 }); for (let i = 0; i < 16; i++) g.box(Math.cos(i * 2.4) * (.27 + i % 3 * .07), .195, Math.sin(i * 2.4) * (.27 + i % 3 * .07), .06, .02, .02, ['#fff', '#4bb3fd', '#ffe14d'][i % 3], { ry: i }); } },
  'bowling pin': { cat: 'Props', c: { cyl: [.3, .11] }, m: 1.5, surf: 'wood', g: g => { g.sph(0, -.12, 0, .12, .2, .12, '#fff'); g.cyl(0, .1, 0, .06, .25, '#fff'); g.sph(0, .23, 0, .075, .09, .075, '#fff'); g.cyl(0, .1, 0, .065, .05, '#e2342b'); } },
  domino: { cat: 'Props', c: [.25, .5, .07], m: 4, surf: 'wood', g: g => { g.box(0, 0, 0, .5, 1, .14, '#f7f3e8'); g.box(0, 0, -.072, .42, .03, .01, '#222'); for (const [x, y] of [[-.1, .3], [.1, .16], [0, -.24]]) g.sph(x, y, -.07, .045, .045, .015, '#222', { lo: 1 }); } },
  piano: { cat: 'Fun', c: [.8, .5, .35], m: 70, surf: 'wood', note: 1, hint: 'Hit it anywhere to play', g: g => { g.box(0, 0, .1, 1.6, 1, .5, '#5a2c1c', wood); g.box(0, -.03, -.22, 1.6, .1, .28, '#5a2c1c', wood); for (let i = 0; i < 14; i++) g.box(-.7 + i * .108, .035, -.24, .1, .04, .22, '#fff'); for (let i = 0; i < 13; i++) if (![2, 6, 9].includes(i)) g.box(-.646 + i * .108, .065, -.19, .055, .04, .13, '#111'); } },
  'disco ball': { cat: 'Fun', c: .4, m: 6, g: g => g.add(P.ico(2), new THREE.Matrix4().makeScale(.4, .4, .4), '#fff', { flat: 1, glow: 1, tint: (q) => new THREE.Color().setHSL((q.x * 1.3 + q.y * 2 + 3) % 1, .6, .7) }), tick: p => { if (G.time % .25 < G.dt) burst(p.body.translation(), new THREE.Color().setHSL(Math.random(), 1, .6), 2, 5, 1, 0); } },
  lantern: { cat: 'Fun', c: { cyl: [.2, .15] }, m: 2, surf: 'metal', g: g => { g.cyl(0, 0, 0, .1, .26, '#ffdf8a', { glow: 1 }); g.cyl(0, .17, 0, .14, .06, '#333'); g.cyl(0, -.17, 0, .14, .06, '#333'); g.tor(0, .27, 0, .08, '#333', { t: .14 }); } },
  trampoline: { cat: 'Fun', c: { cyl: [.18, 1.2] }, m: 90, surf: 'bounce', rest: 1.1, frozen: 1, g: g => { g.tor(0, .1, 0, 1.15, '#2f6fe0', { rx: 1.5708, t: .09 }); g.cyl(0, .12, 0, 1.12, .05, '#23262e', { seg: 16 }); for (let i = 0; i < 5; i++) g.box(Math.cos(i * 1.257) * 1.1, -.04, Math.sin(i * 1.257) * 1.1, .08, .3, .08, '#9aa3ad'); } },
  'boost pad': { cat: 'Fun', c: [.8, .06, .8], m: 50, frozen: 1, surf: 'metal', g: g => { g.box(0, 0, 0, 1.6, .12, 1.6, '#2a2f3b', met); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.box(s * .22, .065, .4 - i * .42, .6, .02, .14, '#3df5c4', { ry: s * .7, glow: 1 }); }, tick: p => push(p, 1.3, (b, d) => { d.set(0, .25, -1).applyQuaternion(b); return 60; }, V(0, .5, 0)) },
  fan: { cat: 'Fun', c: [.7, .7, .18], m: 40, frozen: 1, surf: 'metal', g: g => { g.tor(0, 0, 0, .65, '#cfd6e0', { t: .1 }); for (let i = 0; i < 4; i++) g.box(Math.cos(i * 1.57 + .4) * .3, Math.sin(i * 1.57 + .4) * .3, 0, .6, .2, .04, '#4bb3fd', { rz: i * 1.57 + .4, rx: .4 }); g.sph(0, 0, 0, .12, .12, .12, '#333'); g.box(0, -.75, 0, .6, .1, .5, '#59606c'); }, tick: p => { push(p, 3, (b, d) => { d.set(0, 0, -1).applyQuaternion(b); return 28; }, V(0, 0, -2.8)); if (Math.random() < .3) { const d = V(0, 0, -1).applyQuaternion(p.q); burst(V(rand(-.4, .4), rand(-.4, .4), -.4).applyQuaternion(p.q).add(p.p).addScaledVector(d, rand(0, 4)), '#e8f6ff', 1, .3, .4, 0); } } },
  magnet: { cat: 'Fun', c: 'hull', m: 60, surf: 'metal', g: g => { for (const s of [-1, 1]) { g.box(s * .35, .1, 0, .28, .5, .28, '#e2342b'); g.box(s * .35, .44, 0, .28, .2, .28, '#dfe6ee'); } g.box(0, -.25, 0, .98, .28, .28, '#e2342b'); }, tick: p => near(p.p, 8 * p.scale, o => { if (o !== p && o.def.surf === 'metal' && !o.frozen) { const d = V().subVectors(p.p, o.p), L = Math.max(1, d.length()); o.body.applyImpulse(d.normalize().multiplyScalar(o.mass * 60 / L * G.dt), true); } }) },
  target: { cat: 'Fun', c: { cyl: [.06, .8], x: 1 }, m: 10, frozen: 1, target: 1, surf: 'wood', g: g => { [['#e2342b', .8], ['#fff', .62], ['#e2342b', .44], ['#fff', .27], ['#ffd23e', .12]].forEach(([c, r], i) => g.cyl(0, 0, 0, r, .1 + i * .015, c, { rz: 1.5708, seg: 18 })); } },
  balloon: { cat: 'Fun', c: .3, m: .4, damp: 1.5, lift: 9, pop: 1, tintRandom: 1, g: g => { g.sph(0, .05, 0, .28, .34, .28, '#ffffff'); g.cone(0, -.31, 0, .05, .07, '#fff'); g.box(0, -.6, 0, .01, .5, .01, '#eee'); } },
  thruster: { cat: 'Fun', c: { cyl: [.25, .16] }, m: 5, surf: 'metal', thrust: 55, g: g => { g.cyl(0, .05, 0, .15, .4, '#cfd6e0', met); g.cone(0, -.2, 0, .18, .2, '#59606c'); g.cone(0, -.32, 0, .1, .2, '#ff9a2c', { rx: Math.PI, glow: 1 }); } },
  snowman: { cat: 'Fun', c: 'hull', m: 20, surf: 'snow', smash: '#ffffff', g: g => { g.sph(0, -.35, 0, .42, .4, .42, '#fff', { tex: 'snow' }); g.sph(0, .2, 0, .3, .3, .3, '#fff', { tex: 'snow' }); g.sph(0, .62, 0, .22, .22, .22, '#fff', { tex: 'snow' }); g.cone(0, .62, -.3, .05, .25, '#ff8a2b', { rx: -1.57 }); for (const s of [-1, 1]) g.sph(s * .08, .7, -.19, .025, .025, .02, '#111', { lo: 1 }); } },
  'dummy monke': { cat: 'Fun', make: (p, y, v) => { if (ragdolls.size > 11) ragdolls.values().next().value.dispose(); return new Ragdoll({ fur: pick(FURS), skin: '#c99a6d', pattern: pick(PATTERNS), hat: pick(HATS), face: 'none', chest: 'none' }, p.clone().setY(p.y + .8), y, v); } },
  kart: { cat: 'Rides', c: [.65, .22, 1.05], m: 120, surf: 'metal', ride: { kind: 'kart', seat: V(0, .95, .25), speed: 24, h: .55 }, g: g => { g.box(0, 0, 0, 1, .3, 2, '#e2342b', met); g.box(0, .12, -.8, .8, .25, .5, '#ffd23e', met); g.box(0, .32, .65, .8, .6, .14, '#23252c'); g.box(0, .5, 1, 1.3, .07, .35, '#e2342b'); for (const s of [-1, 1]) g.box(s * .45, .36, 1, .06, .3, .2, '#23252c'); g.tor(0, .42, -.42, .16, '#23252c', { t: .2, rx: -.6 }); g.box(0, -.05, -1.1, 1.3, .16, .16, '#cfd6e0', met); for (const s of [-1, 1]) g.sph(s * .3, .12, -1.06, .08, .08, .05, '#fff8cf', { glow: 1 }); wheels(g, .65, .7); } },
  hoverboard: { cat: 'Rides', c: [.3, .07, .8], m: 40, surf: 'metal', ride: { kind: 'kart', seat: V(0, .95, 0), speed: 19, h: .8, hop: 1 }, g: g => { g.box(0, 0, 0, .6, .1, 1.5, '#7a45d6'); for (const s of [-1, 1]) { g.sph(0, .02, s * .75, .3, .05, .2, '#7a45d6'); g.cyl(0, -.08, s * .5, .2, .06, '#3df5c4', { glow: 1 }); } g.box(0, .055, 0, .5, .02, 1.2, '#2a2f3b'); } },
  ufo: { cat: 'Rides', c: { cyl: [.25, 1.4] }, m: 150, surf: 'metal', ride: { kind: 'fly', seat: V(0, .95, 0), speed: 20 }, g: g => { g.sph(0, 0, 0, 1.5, .3, 1.5, '#b4bfcc', met); g.tor(0, .1, 0, .62, '#59606c', { rx: 1.5708, t: .15 }); for (let i = 0; i < 9; i++) g.sph(Math.cos(i * .698) * 1.3, 0, Math.sin(i * .698) * 1.3, .1, .1, .1, ['#3df5c4', '#ff5e9a', '#ffd23e'][i % 3], { glow: 1, lo: 1 }); } },
  plane: { cat: 'Rides', c: [.4, .35, 1.6], m: 160, surf: 'metal', ride: { kind: 'plane', seat: V(0, 1, .2), speed: 34 }, g: g => { g.cyl(0, 0, .1, .42, 3, '#ffd23e', { rx: 1.5708, top: .75 }); g.sph(0, 0, -1.4, .34, .34, .3, '#e2342b'); g.box(0, .12, -.3, 5.4, .1, .95, '#e2342b', met); g.box(0, .05, 1.45, 1.8, .07, .5, '#e2342b', met); g.box(0, .45, 1.45, .07, .8, .5, '#e2342b', met); g.box(0, 0, -1.72, 1.7, .14, .05, '#6b4a2c', { rz: .5 }); wheels(g, .6, .3, .2); } },
  'rocket chair': { cat: 'Rides', c: [.35, .4, .4], m: 60, surf: 'metal', ride: { kind: 'fly', seat: V(0, .8, -.05), speed: 30 }, g: g => { g.box(0, 0, 0, .7, .1, .7, '#23252c'); g.box(0, .4, .32, .7, .8, .1, '#23252c'); for (const s of [-1, 1]) { g.cyl(s * .45, .1, .2, .14, .9, '#e2342b', met); g.cone(s * .45, .65, .2, .14, .22, '#fff'); g.cone(s * .45, -.45, .2, .1, .25, '#ff9a2c', { rx: Math.PI, glow: 1 }); } } },
};
// ---------- building blocks: placed on a half-metre grid, frozen until something blows them loose ----------
const blk = (c, g, o = {}) => ({ cat: 'Blocks', block: 1, frozen: 1, m: 30, surf: 'wood', c, g, ...o }), cube = (tex, col = '#fff', o = {}) => g => g.box(0, 0, 0, 1, 1, 1, col, { tex, uv: 1, ...o });
Object.assign(DEFS, {
  'wood block': blk([.5, .5, .5], cube('planks', B)), 'brick block': blk([.5, .5, .5], cube('brick', '#cf6a50'), { surf: 'plain', m: 60 }), 'stone block': blk([.5, .5, .5], cube('rock', '#a9a5a0'), { surf: 'plain', m: 70 }), 'metal block': blk([.5, .5, .5], cube('metal', '#c4ccd6'), { surf: 'metal', m: 80 }), 'colour block': blk([.5, .5, .5], cube('plain'), { surf: 'plain' }),
  'glass block': blk([.5, .5, .5], cube('plain', '#bfeaff'), { surf: 'glass', glass: 1 }), 'glow block': blk([.5, .5, .5], cube('plain', '#fff', { glow: 1 })), 'ice block': blk([.5, .5, .5], cube('ice', '#a8e4ff'), { surf: 'ice' }), 'bounce block': blk([.5, .5, .5], cube('checker', '#ff7ac8'), { surf: 'bounce', rest: 1.1 }), 'leaf block': blk([.5, .5, .5], cube('leaves', '#5fae40'), { surf: 'leaf' }),
  'wood floor': blk([1, .1, 1], g => g.box(0, 0, 0, 2, .2, 2, B, wood)), 'wood wall': blk([1, 1, .1], g => g.box(0, 0, 0, 2, 2, .2, B, wood)), 'brick wall': blk([1, 1, .1], g => g.box(0, 0, 0, 2, 2, .2, '#cf6a50', { tex: 'brick' }), { surf: 'plain' }), 'glass wall': blk([1, 1, .05], g => g.box(0, 0, 0, 2, 2, .1, '#bfeaff'), { surf: 'glass', glass: 1 }), pillar: blk({ cyl: [1, .25] }, g => { g.cyl(0, 0, 0, .22, 2, '#f4f1ea', { tex: 'concrete' }); for (const s of [-1, 1]) g.box(0, s * .93, 0, .6, .14, .6, '#f4f1ea'); }, { surf: 'plain' }),
  ramp: blk('hull', g => { const s = new THREE.BufferGeometry(), v = [[-1, -.5, 1], [1, -.5, 1], [-1, -.5, -1], [1, -.5, -1], [-1, .5, -1], [1, .5, -1]], f = [0, 1, 5, 0, 5, 4, 2, 4, 5, 2, 5, 3, 0, 2, 3, 0, 3, 1, 0, 4, 2, 1, 3, 5]; s.setFromPoints(f.map(i => V(...v[i]))); s.computeVertexNormals(); g.add(s, new THREE.Matrix4(), B, { flat: 1, tex: 'planks' }); }),
  ladder: blk([.4, 1, .06], g => { for (const s of [-1, 1]) g.box(s * .35, 0, 0, .1, 2, .1, '#8f5f31', wood); for (let i = 0; i < 6; i++) g.box(0, -.83 + i * .33, 0, .7, .08, .08, B, wood); }, { surf: 'rope' }),
});
for (const k in DEFS) { DEFS[k].name = k; DEFS[k].surf ||= 'plain'; }
export const LIST = { Blocks: [], Props: [], Balls: [], Boom: [], Fun: [], Rides: [], Food: [] }; for (const k in DEFS) LIST[DEFS[k].cat].push(k);

// ---------- instances ----------
export const props = new Map(); const kinds = {}; let nid = 1; export const undo = []; const MAXI = 400;
export const limit = () => G.quality === 'low' ? 220 : 400;
export function kind(type) {
  if (kinds[type]) return kinds[type]; const d = DEFS[type], g = new Geo(); d.g(g); const geo = g.build(), m = new THREE.InstancedMesh(geo, d.glass ? MAT.glass : MAT.main, MAXI); m.count = 0; m.castShadow = !d.glass; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, new THREE.Color(1, 1, 1)); G.scene.add(m); return kinds[type] = { mesh: m, geo, list: [] };
}
function colliders(p) {
  for (const c of p.cols) { owner.delete(c.handle); c.setCollisionGroups(0); bury(() => { if (!p.gone) G.phys.removeCollider(c, true); }); } const d = p.def, s = p.scale, C = RAPIER.ColliderDesc, out = []; let c;
  if (typeof d.c === 'number') c = C.ball(d.c * s); else if (Array.isArray(d.c)) c = C.cuboid(...d.c.map(v => v * s)); else if (d.c.cyl) { c = C.cylinder(d.c.cyl[0] * s, d.c.cyl[1] * s); if (d.c.x) c.setRotation(Q().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)); } else { const a = kind(p.type).geo.attributes.position.array, pts = new Float32Array(a.length); for (let i = 0; i < a.length; i++) pts[i] = a[i] * s; c = C.convexHull(pts); }
  out.push(c); for (const m of d.more || []) out.push(C.cuboid(...m.b.map(v => v * s)).setTranslation(...m.p.map(v => v * s))); p.mass = d.m * s ** 3;
  p.cols = out.map(c => { const k = G.phys.createCollider(c.setMass(p.mass / out.length).setFriction(d.ride ? .03 : d.surf === 'ice' ? .03 : .7).setRestitution(d.rest || .15), p.body); owner.set(k.handle, p); return k; }); regroup(p);
}
export function regroup(p) { if (p.rag) return; const g = p.held ? GRP.held : p.frozen || (p.mass > 34 && !p.def.light) ? GRP.heavy : GRP.light; p.cols.forEach(c => c.setCollisionGroups(g)); }
export function spawn(type, pos, q = Q(), o = {}) {
  const def = DEFS[type]; if (!def) return null; if (def.make) { const r = def.make(V().copy(pos), o.yaw || 0, o.vel || V()); return r.parts[0]; }
  while (props.size >= limit()) { const old = [...props.values()].find(p => !p.frozen && !p.def.ride) || props.values().next().value; remove(old); }
  const frozen = o.frozen ?? !!def.frozen, D = frozen ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic(); D.setTranslation(pos.x, pos.y, pos.z).setRotation(q).setLinearDamping(def.damp ?? .05).setAngularDamping(def.ride ? 2 : .25).setCcdEnabled(typeof def.c === 'number' && def.c < .3); if (o.vel) D.setLinvel(o.vel.x, o.vel.y, o.vel.z);
  const p = { id: o.id || (G.net?.me || 'l') + ':' + nid++, type, def, body: G.phys.createRigidBody(D), scale: o.scale || 1, tint: o.tint || (def.tintRandom ? pick(['#ff5e5e', '#4bb3fd', '#ffd23e', '#7bdc5c', '#c27bff']) : '#ffffff'), frozen, cols: [], welds: [], dirty: true, p: V().copy(pos), q: Q().copy(q), born: G.time, mine: !o.id };
  colliders(p); const k = kind(type); p.i = k.list.length; k.list.push(p); props.set(p.id, p); if (!o.silent) { undo.push([p.id]); if (undo.length > 60) undo.shift(); if (!o.id) { save.stats.props++; emit('spawn', p); } } return p;
}
export function remove(p) {
  if (!p || p.gone) return; if (p.rag) { p.rag.dispose(); return; } p.gone = true; if (G.player?.ride === p) G.player.leave(); const k = kinds[p.type], last = k.list.pop(); if (last !== p) { k.list[p.i] = last; last.i = p.i; last.dirty = true; } for (const o of p.welds) o.welds = o.welds.filter(x => x !== p); p.cols.forEach(c => { owner.delete(c.handle); c.setCollisionGroups(0); }); bury(() => G.phys.removeRigidBody(p.body)); props.delete(p.id); if (p.mine || G.net?.host) emit('remove', p);
}
export const clearAll = () => { [...props.values()].forEach(remove); [...ragdolls].filter(r => !r.onEnd).forEach(r => r.dispose()); };
export function setFrozen(p, f) { if (p.rag || p.frozen === f) return; p.frozen = f; p.body.setBodyType(f ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true); regroup(p); p.dirty = true; emit('prop', p); }
export function setScale(p, s) { if (p.rag) return; p.scale = clamp(s, .2, 6); colliders(p); p.dirty = true; p.body.wakeUp(); emit('prop', p); }
export function setTint(p, c) { if (p.rag) { p.rag.m.setLook({ fur: c, pattern: 'plain' }); return; } p.tint = c; p.dirty = true; emit('prop', p); }
export function weld(a, b) {
  if (a === b || a.welds?.includes(b)) return false; const pa = a.body.translation(), pb = b.body.translation(), qa = Q().copy(a.body.rotation()), qi = Q().copy(b.body.rotation()).invert(); G.phys.createImpulseJoint(RAPIER.JointData.fixed(V(), Q(), V().subVectors(pa, pb).applyQuaternion(qi), qi.multiply(qa)), a.body, b.body, true); (a.welds ||= []).push(b); (b.welds ||= []).push(a); return true;
}
export function near(c, r, f) { for (const p of props.values()) if (p.p.distanceToSquared(c) < (r + p.scale * .5) ** 2) f(p); for (const g of ragdolls) for (const k of g.parts) if (V().copy(k.body.translation()).distanceToSquared(c) < r * r) f(Object.assign(k, { p: V().copy(k.body.translation()) })); }
// shared by fans and boost pads: shove whatever stands in front, players included
const _d = V(), _c = V();
function push(p, r, force, off) {
  const a = force(p.q, _d), c = _c.copy(off).multiplyScalar(p.scale).applyQuaternion(p.q).add(p.p), dir = _d.clone(); r *= p.scale; near(c, r, o => { if (o !== p && !o.frozen) o.body.applyImpulse(dir.clone().multiplyScalar(Math.min(o.mass, 80) * a * G.dt), true); });
  const P = G.player, ft = P.pos.clone().setY(P.pos.y - .5); if (ft.distanceTo(c) < r && !P.ride) P.vel.addScaledVector(dir, a * G.dt); if (G.player.ride && G.player.ride.p.distanceTo(c) < r + 1) G.player.ride.body.applyImpulse(dir.clone().multiplyScalar(G.player.ride.mass * a * .6 * G.dt), true);
  for (const b of G.bots || []) if (b.pos.distanceTo(c) < r + .4) b.vel.addScaledVector(dir, a * G.dt);
}

// ---------- booms ----------
export function explode(pos, r = 6, power = 1, quiet) {
  sfx.boom(pos, clamp(r / 8, .5, 1.6)); burst(pos, '#ffb02e', 26, r * 1.3, .7, 3); burst(pos, '#ff5a1c', 22, r, .9, 1); burst(pos, '#55504e', 22, r * .6, 1.5, -1.5); flash(pos, r); save.stats.booms++; if (!quiet) emit('boom', { pos, r });
  near(pos, r, o => {
    const d = V().subVectors(o.p, pos), L = Math.max(.6, d.length()), k = 1 - Math.min(.92, L / (r + 1)); if (o.def.block && o.frozen && L < r * .7) setFrozen(o, false); if (o.frozen) return; o.body.applyImpulse(d.normalize().add(V(0, .55, 0)).multiplyScalar(Math.min(o.mass, 140) * 26 * k * power), true); if (!o.rag) o.body.applyTorqueImpulse(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(o.mass * k), true); if (o.def.boom && !o.lit && !o.gone) o.lit = rand(.08, .4); if (o.def.smash || o.def.pop) smash(o);
  });
  const P = G.player, d = V().subVectors(P.pos, pos), L = d.length(); if (L < r && !G.mods.god) { P.vel.add(d.normalize().add(V(0, .7, 0)).multiplyScalar(17 * (1 - L / (r + 1)) * power)); P.air = .3; P.shake = .5; emit('hurt', { amount: 60 * (1 - L / r), pos }); }
  for (const b of [...(G.bots || [])]) { const e = V().subVectors(b.pos, pos), l = e.length(); if (l < r) b.knock(e.normalize().add(V(0, .8, 0)).multiplyScalar(16 * (1 - l / (r + 1)) * power), 90 * (1 - l / r)); }
}
const flashes = []; const fgeo = new THREE.IcosahedronGeometry(1, 2); function flash(pos, r) { const m = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, depthWrite: false })); m.position.copy(pos); m.r = r * .7; m.t = 0; G.scene.add(m); flashes.push(m); }
export function smash(p) { if (p.gone) return; burst(p.p, p.def.pop ? p.tint : p.def.smash, 20, 4); sfx.pop(p.p); if (p.def.pop) emit('pop', p); remove(p); }
export function ignite(p) { if (p.lit || p.gone) return; if (p.def.boom || p.def.fly) { p.lit = p.def.fuse || .15; sfx.noise(4000, 1, { vol: .2, pos: p.p }); } }
/** Something struck a prop: slap, bullet or a hard landing. */
export function struck(p, power = 1, pos = p.p) {
  if (!p || p.gone) return; sfx.hit(p.def.surf, pos, power); if (p.def.fuse) ignite(p); else if (p.def.boom && power > .8) ignite(p); if (p.def.note) { const x = V().copy(pos).sub(p.p).applyQuaternion(p.q.clone().invert()).x / p.scale, n = clamp(Math.floor((x + .8) / 1.6 * 14), 0, 13), f = 262 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23][n] / 12); sfx.tone(f, f, .9, { vol: .5, type: 'triangle', pos: p.p }); } if (p.def.smash && power > .9) smash(p); if (p.def.pop && power > .6) smash(p);
}

// ---------- vehicles ----------
export function drive(p, inp, dt) {
  const R = p.def.ride, b = p.body, v = V().copy(b.linvel()), q = p.q, f = V(0, 0, -1).applyQuaternion(q), r = V(1, 0, 0).applyQuaternion(q), up = V(0, 1, 0).applyQuaternion(q), m = p.mass; b.wakeUp();
  if (p.frozen) setFrozen(p, false); const imp = (d, k) => b.applyImpulse(V().copy(d).multiplyScalar(m * k * dt), true);
  if (R.kind === 'kart') {
    let n = 0; for (const [x, z] of [[-.5, -.8], [.5, -.8], [-.5, .8], [.5, .8]]) { const o = V(x, 0, z).multiplyScalar(p.scale).applyQuaternion(q).add(p.p), h = ray(o, V(0, -1, 0), (R.h + .5) * p.scale, SOLID, p.cols[0]); if (h && h.prop !== p) { n++; const c = 1 - h.t / ((R.h + .5) * p.scale), pv = V().copy(b.linvel()).y; b.applyImpulseAtPoint(V(0, m * dt * (c * 62 - pv * 1.6), 0), o, true); } else if (h) n++; }
    const g = n > 1 ? 1 : .25, fs = v.dot(f), bo = inp.boost ? 1.5 : 1; imp(f, (inp.y * R.speed * bo - fs) * 1.8 * g * (inp.y ? 1 : .35)); imp(r, -v.dot(r) * (inp.brake ? 1.2 : 6) * g); if (n > 1 && inp.jump && R.hop) imp(V(0, 1, 0), 6 / dt);
    const av = b.angvel(), k = clamp(fs / 6, -1, 1) || 0; const spin = -inp.x * 2.5 * (Math.abs(k) < .25 ? .35 * (inp.y < 0 ? -1 : 1) : k); b.setAngvel(V(av.x * .92, av.y + (spin - av.y) * Math.min(1, dt * 9), av.z * .92), true); if (inp.brake && Math.abs(fs) > 6 && n) burst(V(0, -.2, .9).applyQuaternion(q).add(p.p), '#cfcfcf', 1, .6, .5, -1);
  } else if (R.kind === 'fly') {
    imp(V(0, 1, 0), 9.8 * (G.gravity / 9.8)); const t = f.clone().setY(0).normalize().multiplyScalar(inp.y * R.speed * (inp.boost ? 1.7 : 1)); t.y = (inp.jump ? 1 : 0) * 9 - (inp.brake ? 1 : 0) * 9; imp(V().subVectors(t, v), 2.4); const av = b.angvel(); b.setAngvel(V(av.x * .9, -inp.x * 2, av.z * .9), true);
  } else { // plane: lift grows with speed, look direction steers
    const s = v.dot(f), thr = inp.jump || inp.y > 0 ? 1 : inp.y < 0 ? 0 : .7; imp(f, (thr * R.speed * (inp.boost ? 1.4 : 1) - s) * 1.1); imp(V(0, 1, 0), 9.8 * clamp(s / 13, 0, 1)); const want = inp.look.clone(), turn = V().crossVectors(f, want).multiplyScalar(s > 5 ? 2.6 : .5); b.setAngvel(turn.add(f.clone().multiplyScalar(-r.y * 2.5 - inp.x * 1.2)), true); v.copy(b.linvel()); const vn = f.clone().multiplyScalar(v.length()); vn.y -= (1 - clamp(s / 13, 0, 1)) * 2; if (s > 4) b.setLinvel(v.lerp(vn, Math.min(1, dt * 2.2)), true);
  }
  const lvl = V().crossVectors(up, V(0, 1, 0)); if (R.kind !== 'plane') b.applyTorqueImpulse(lvl.multiplyScalar(m * 7 * dt * p.scale ** 2), true); p.boostFx = inp.boost;
}

// ---------- per-frame ----------
const _s = V(), _m = new THREE.Matrix4(), _col = new THREE.Color();
export function tickProps(dt) {
  const grav = G.gravity; G.phys.gravity.y = -grav;
  for (const p of [...props.values()]) {
    if (p.gone) continue; // smashed earlier this frame by a neighbour
    const b = p.body, moving = !p.frozen && !b.isSleeping(); if (moving || p.dirty) { p.p.copy(b.translation()); p.q.copy(b.rotation()); p.moved = true; }
    if (p.p.y < -170 || p.p.y > 500) { remove(p); continue; } const d = p.def; if (d.tick) { d.tick(p, dt); if (p.gone) continue; }
    if (moving) {
      if (d.lift) b.applyImpulse(V(0, (grav + d.lift * (p.welds.length ? 36 : .25)) * p.mass * dt, 0), true); const fl = fluid(p.p);
      if (fl === 'water') { const k = clamp((WATER - p.p.y) / (.5 * p.scale), 0, 1), den = p.mass > 60 && !d.ride ? .75 : 1.7; b.applyImpulse(V(0, grav * p.mass * dt * k * den, 0), true); const v = b.linvel(); b.setLinvel(V(v.x * (1 - dt * 1.4), v.y * (1 - dt * 2.4), v.z * (1 - dt * 1.4)), true); } else if (fl === 'lava' && !d.ride) { burst(p.p, '#ff8a1c', 14, 3); sfx.noise(3000, .4, { vol: .3, pos: p.p }); remove(p); continue; }
      const v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z); if (p.sp > 3.2 && p.sp - sp > 2.4 && !p.held) { const k = (p.sp - sp) / 9; struck(p, k); if (p.gone) continue; } p.sp = sp;
    }
    if (d.thrust && p.on !== false && !p.frozen && !p.held) { const u = V(0, 1, 0).applyQuaternion(p.q); let m = p.mass; p.welds.forEach(o => m += Math.min(o.mass, 60)); b.applyImpulse(u.clone().multiplyScalar(d.thrust * .4 * m * dt), true); burst(p.p.clone().addScaledVector(u, -.4), '#ff9a2c', 1, 1, .3, 0); }
    if (p.lit) { if (d.fly) { const u = V(0, 1, 0).applyQuaternion(p.q); b.applyImpulse(u.multiplyScalar(p.mass * 38 * dt), true); } if (Math.random() < .6) burst(p.p.clone().add(V(0, .4 * p.scale, 0)), '#ffe08a', 1, 1.5, .3); if ((p.lit -= dt) <= 0) { const at = p.p.clone(), r = (d.boom || 0) * p.scale; if (d.fly) { sfx.boom(at, .5); for (let i = 0; i < 3; i++) burst(at, _col.setHSL(Math.random(), 1, .6), 40, 7 + i * 2, 1.5, 2); } remove(p); if (r) explode(at, r, d.name === 'mega nuke' ? 2 : 1); continue; } }
  }
  for (const k of Object.values(kinds)) { let ch = false; k.list.forEach((p, i) => { if (!p.moved && !p.dirty) return; ch = true; k.mesh.setMatrixAt(i, _m.compose(p.p, p.q, _s.setScalar(p.scale))); if (p.dirty) { k.mesh.setColorAt(i, _col.set(p.tint)); k.mesh.instanceColor.needsUpdate = true; } p.moved = p.dirty = false; }); k.mesh.count = k.list.length; k.mesh.visible = k.list.length > 0; if (ch) k.mesh.instanceMatrix.needsUpdate = true; }
  for (const r of [...ragdolls]) r.tick(dt);
  for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt * 4; f.scale.setScalar(f.r * Math.sqrt(f.t) + .01); f.material.opacity = Math.max(0, .9 - f.t * .9); if (f.t > 1) { G.scene.remove(f); f.material.dispose(); flashes.splice(i, 1); } }
}

// ---------- saves ----------
const r2 = v => Math.round(v * 1000) / 1000;
export function serialize() { const L = [...props.values()], ix = new Map(L.map((p, i) => [p, i])), w = []; const d = L.map(p => { const t = p.body.translation(), q = p.body.rotation(); return [p.type, [t.x, t.y, t.z].map(r2), [q.x, q.y, q.z, q.w].map(r2), r2(p.scale), p.tint, p.frozen ? 1 : 0]; }); L.forEach((p, i) => p.welds.forEach(o => { const j = ix.get(o); if (j > i) w.push([i, j]); })); return { d, w }; }
export function restore(s) { clearAll(); const L = s.d.map(([t, p, q, sc, tint, f]) => spawn(t, V(...p), Q().set(...q), { scale: sc, tint, frozen: !!f })); undo.length = 0; for (const [a, b] of s.w || []) if (L[a] && L[b]) weld(L[a], L[b]); }
export function saveSlot(n) { save.slots[n] = { ...serialize(), at: Date.now(), n: props.size }; persist(); }
/** Ready-made contraptions, dropped in front of the player */
export const KITS = {
  'domino run': (o, y) => { for (let i = 0; i < 24; i++) { const a = i * .13; spawn('domino', V(Math.sin(a) * 6 - 1, .55, -i * .42).applyQuaternion(yawQ(y)).add(o), yawQ(y - Math.cos(a) * .8)); } },
  'bowling lane': (o, y) => { let k = 0; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++, k++) spawn('bowling pin', V((i - r / 2) * .42, .35, -8 - r * .38).applyQuaternion(yawQ(y)).add(o)); spawn('bowling ball', V(.5, .4, 0).applyQuaternion(yawQ(y)).add(o)); },
  'crate pyramid': (o, y) => { for (let r = 0; r < 6; r++) for (let i = 0; i < 6 - r; i++) spawn('crate', V((i - (5 - r) / 2) * .84, .42 + r * .81, -4).applyQuaternion(yawQ(y)).add(o), yawQ(y)); },
  'wrecking ball': (o, y) => { const c = V(0, 0, -6).applyQuaternion(yawQ(y)).add(o); for (let i = 0; i < 7; i++) spawn('metal block', c.clone().add(V(0, .5 + i, 0))); const top = [1, 2, 3, 4].map(i => spawn('metal block', V(i, 6.5, 0).applyQuaternion(yawQ(y)).add(c), yawQ(y))).pop(), b = spawn('giant ball', V(8.6, 5.5, 0).applyQuaternion(yawQ(y)).add(c), Q(), { tint: '#777f8c', scale: .7 }); G.phys.createImpulseJoint(RAPIER.JointData.rope(4.6, V(0, -.5, 0), V(0, .9, 0)), top.body, b.body, true); },
  'balloon crate': (o, y) => { const p = V(0, 1, -3).applyQuaternion(yawQ(y)).add(o), c = spawn('crate', p, yawQ(y)); for (let i = 0; i < 4; i++) weld(c, spawn('balloon', p.clone().add(V(i % 2 ? .3 : -.3, 1.4, i > 1 ? .3 : -.3)))); },
  'rocket sled': (o, y) => { const q = yawQ(y), p = V(0, .5, -3).applyQuaternion(q).add(o), s = spawn('plank', p, q, { scale: 1.3 }); for (const x of [-.3, .3]) weld(s, spawn('thruster', V(x, .35, 1.2).applyQuaternion(q).add(p), q.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), -1.45)))); weld(s, spawn('dummy monke', V(0, .6, -.2).applyQuaternion(q).add(p), Q(), { yaw: y })); },
  'treehouse': (o, y) => { const c = V(0, 0, -7).applyQuaternion(yawQ(y)).add(o), at = (t, x, yy, z, r = 0, e = {}) => spawn(t, V(x, yy, z).applyQuaternion(yawQ(y)).add(c), yawQ(y + r), e); for (const [a, b] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) { at('pillar', a, 1, b); at('pillar', a, 3, b); } for (const a of [-1, 1]) for (const b of [-1, 1]) { at('wood floor', a, 4.1, b); at('wood floor', a, 6.3, b, 0, { tint: '#ff8a7a' }); } for (const a of [-1, 1]) { at('wood wall', a, 5.2, -2); at('wood wall', -2, 5.2, a, Math.PI / 2); at('glass wall', 2, 5.2, a, Math.PI / 2); } at('wood wall', -1, 5.2, 2); for (let i = 0; i < 2; i++) at('ladder', 1, 1 + i * 2, 2.2); at('glow block', -1.3, 4.7, -1.3, 0, { scale: .5, tint: '#ffd27a' }); },
  'explosive tower': (o, y) => { const c = V(0, 0, -9).applyQuaternion(yawQ(y)).add(o); for (let f = 0; f < 5; f++) { for (let i = 0; i < 4; i++) spawn('pillar', c.clone().add(V(i % 2 ? 1 : -1, 1 + f * 2.2, i > 1 ? 1 : -1)), Q(), { frozen: false }); spawn('wood floor', c.clone().add(V(0, 2.1 + f * 2.2, 0)), Q(), { scale: 1.2, frozen: false }); spawn('boom barrel', c.clone().add(V(0, .5 + f * 2.2, 0))); } },
};
