// The monke: one skinned mesh, eight rigid bones, two-bone arm IK, procedural knuckle-walk, and a ragdoll version.
import { THREE, RAPIER, V, Q, G, Geo, MAT, P, mtx, clamp, lerp, UP, yawQ, owner, GRP, noise, bury, rand, panel, FONT, burst } from './core.js';

export const FURS = ['#5b3a24', '#2b2b33', '#8a8f98', '#e8e4da', '#c4412f', '#f08a24', '#f5c92e', '#58b947', '#1fa3a3', '#2f6fe0', '#7a45d6', '#f071b4'];
export const SKINS = ['#c99a6d', '#4b4048', '#e9c7a4', '#8b6a52', '#9fd6ff', '#ffb3c8'];
export const PATTERNS = ['plain', 'stripes', 'spots', 'dipped', 'silverback', 'galaxy', 'lava', 'gold', 'rainbow', 'skeleton', 'robot', 'zombie'];
export const HATS = ['none', 'top hat', 'cap', 'crown', 'party', 'banana', 'wizard', 'cone', 'halo', 'propeller', 'viking', 'chef', 'headphones', 'fish bowl', 'pirate', 'santa'];
export const FACES = ['none', 'shades', 'goggles', 'monocle', 'clown nose', 'moustache', 'beard', 'eye patch', 'mask'];
export const CHESTS = ['none', 'tie', 'bow tie', 'scarf', 'medal', 'backpack', 'cape', 'jetpack', 'badge'];
export const TRAILS = ['none', 'sparkle', 'fire', 'leaves', 'bubbles', 'rainbow'];
const L1 = .33, L2 = .34;

const hatGeo = {
  'top hat': g => { g.cyl(0, .19, .05, .19, .025, '#1c1c22'); g.cyl(0, .3, .05, .12, .22, '#1c1c22'); g.cyl(0, .22, .05, .124, .045, '#d3342f'); },
  cap: g => { g.sph(0, .13, .05, .145, .1, .16, '#2f6fe0'); g.box(0, .14, -.14, .2, .02, .16, '#1d4fb0', { rx: -.12 }); g.sph(0, .235, .05, .015, .015, .015, '#fff', { lo: 1 }); },
  crown: g => { g.cyl(0, .19, .04, .125, .07, '#ffc928', { tex: 'metal' }); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.cone(Math.sin(a) * .11, .26, .04 + Math.cos(a) * .11, .035, .09, '#ffc928', { seg: 4 }); g.sph(Math.sin(a) * .125, .19, .04 + Math.cos(a) * .125, .016, .016, .016, i % 2 ? '#ff3b5c' : '#37b6ff', { glow: 1, lo: 1 }); } },
  party: g => { g.cone(0, .3, .05, .1, .28, '#ff5e9a'); for (let i = 0; i < 3; i++) g.tor(0, .22 + i * .07, .05, .085 - i * .024, '#ffe14d', { rx: Math.PI / 2, t: .15 }); g.sph(0, .45, .05, .035, .035, .035, '#fff'); },
  banana: g => { for (let i = 0; i < 6; i++) { const a = .2 + i * .5; g.sph(Math.cos(a) * .16, .16 + Math.sin(a) * .13, .05, .045, .045, .05, '#ffd21f', { lo: 1 }); } g.sph(.17, .2, .05, .02, .03, .02, '#6b4a14', { lo: 1 }); },
  wizard: g => { g.cyl(0, .17, .05, .23, .02, '#4a2fa8'); g.cone(0, .36, .06, .14, .38, '#4a2fa8'); for (let i = 0; i < 5; i++) g.sph(Math.sin(i * 1.3) * .1, .24 + i * .035, .05 - Math.cos(i * 1.3) * .1, .018, .018, .018, '#ffe14d', { glow: 1, lo: 1 }); },
  cone: g => { g.box(0, .17, .05, .28, .02, .28, '#ff6a1f'); g.cone(0, .33, .05, .11, .32, '#ff6a1f'); g.cyl(0, .3, .05, .068, .06, '#fff', { top: .75 }); },
  halo: g => g.tor(0, .33, .05, .13, '#fff2a0', { rx: Math.PI / 2, t: .12, glow: 1 }),
  propeller: g => { g.sph(0, .13, .05, .145, .1, .155, '#e2483d'); g.sph(0, .14, .05, .147, .092, .08, '#ffd23e'); g.cyl(0, .26, .05, .01, .07, '#888'); g.box(0, .3, .05, .3, .012, .04, '#37b6ff', { ry: .5 }); },
  viking: g => { g.sph(0, .11, .05, .15, .12, .17, '#8d95a3', { tex: 'metal' }); for (const s of [-1, 1]) { g.cone(s * .18, .2, .05, .04, .13, '#f3ead2', { rz: -s * .9 }); g.cone(s * .235, .28, .05, .025, .12, '#f3ead2', { rz: -s * .1 }); } },
  chef: g => { g.cyl(0, .19, .05, .11, .09, '#fff'); for (let i = 0; i < 5; i++) g.sph(Math.sin(i * 1.257) * .07, .28, .05 + Math.cos(i * 1.257) * .07, .08, .07, .08, '#fff'); },
  headphones: g => { g.tor(0, .06, .06, .155, '#24262e', { t: .1 }); for (const s of [-1, 1]) { g.cyl(s * .16, .02, .06, .06, .05, '#24262e', { rz: Math.PI / 2 }); g.cyl(s * .185, .02, .06, .04, .02, '#3df5c4', { rz: Math.PI / 2, glow: 1 }); } },
  'fish bowl': g => { g.tor(0, -.13, .03, .17, '#cfd6e0', { rx: Math.PI / 2, t: .14 }); g.tor(0, .05, .03, .215, '#bfeaff', { t: .04, glow: 1 }); g.sph(.1, .24, .03, .05, .035, .025, '#ff8a2b'); g.cone(.16, .24, .03, .03, .05, '#ff8a2b', { rz: 1.57 }); },
  pirate: g => { g.sph(0, .17, .05, .15, .09, .15, '#1f1c22'); g.box(0, .19, -.05, .36, .12, .03, '#1f1c22', { rx: -.2 }); g.sph(0, .2, -.075, .035, .035, .015, '#fff'); g.box(0, .16, -.07, .09, .015, .015, '#fff', { rz: .4 }); },
  santa: g => { g.tor(0, .13, .05, .125, '#fff', { rx: Math.PI / 2, t: .28 }); g.cone(.02, .26, .06, .12, .26, '#d3262f', { rz: -.25 }); g.sph(.06, .39, .06, .04, .04, .04, '#fff'); },
};
const faceGeo = {
  shades: g => { for (const s of [-1, 1]) { g.box(s * .047, .002, -.128, .08, .05, .015, '#101015'); g.box(s * .125, .008, -.03, .012, .015, .2, '#101015'); } g.box(0, .015, -.128, .03, .012, .012, '#101015'); },
  goggles: g => { for (const s of [-1, 1]) { g.cyl(s * .048, .003, -.125, .042, .04, '#c08a3e', { rx: Math.PI / 2 }); g.cyl(s * .048, .003, -.147, .032, .006, '#6be3ff', { rx: Math.PI / 2, glow: 1 }); } g.tor(0, .01, .04, .15, '#5a3d22', { rx: Math.PI / 2, t: .09 }); },
  monocle: g => { g.tor(.045, .002, -.13, .034, '#ffc928', { t: .16 }); g.cyl(.075, -.08, -.11, .004, .15, '#ffc928'); },
  'clown nose': g => g.sph(0, -.05, -.15, .036, .036, .036, '#ff2b2b'),
  moustache: g => { for (const s of [-1, 1]) g.sph(s * .035, -.082, -.14, .045, .016, .018, '#2a1c14', { rz: s * .25 }); },
  beard: g => { g.sph(0, -.17, -.05, .1, .1, .07, '#f0f0f0'); g.sph(0, -.24, -.05, .06, .07, .05, '#f0f0f0'); },
  'eye patch': g => { g.sph(-.045, 0, -.12, .035, .032, .012, '#111'); g.tor(0, .02, .04, .152, '#111', { rx: Math.PI / 2, rz: .2, t: .05 }); },
  mask: g => { g.sph(0, -.08, -.085, .09, .06, .07, '#e9f4ff'); g.box(0, -.07, .03, .285, .012, .16, '#e9f4ff'); },
};
const chestGeo = {
  tie: g => { g.sph(0, -.09, -.13, .025, .025, .02, '#d3262f'); g.box(0, -.2, -.155, .055, .19, .015, '#d3262f', { rx: -.1 }); g.cone(0, -.32, -.145, .032, .06, '#d3262f', { rx: Math.PI, seg: 4 }); },
  'bow tie': g => { for (const s of [-1, 1]) g.cone(s * .04, -.08, -.14, .035, .07, '#7a45d6', { rz: s * 1.57, seg: 5 }); g.sph(0, -.08, -.14, .018, .018, .018, '#ffd23e'); },
  scarf: g => { g.tor(0, -.04, .02, .15, '#2fb36b', { rx: Math.PI / 2, t: .28 }); g.box(.07, -.19, -.15, .07, .24, .025, '#2fb36b'); g.box(.07, -.27, -.152, .072, .03, .026, '#fff'); },
  medal: g => { for (const s of [-1, 1]) g.box(s * .045, -.13, -.13, .02, .18, .012, '#2f6fe0', { rz: s * .45 }); g.cyl(0, -.23, -.155, .042, .014, '#ffc928', { rx: Math.PI / 2, tex: 'metal' }); },
  backpack: g => { g.box(0, -.22, .25, .28, .34, .15, '#e2632b', { tex: 'planks' }); g.box(0, -.28, .34, .2, .16, .05, '#b34717'); for (const s of [-1, 1]) g.box(s * .11, -.14, -.1, .035, .2, .03, '#7a3415'); },
  cape: g => { g.box(0, -.32, .2, .38, .56, .02, '#c51f35', { rx: -.16 }); g.tor(0, -.04, .03, .15, '#ffc928', { rx: Math.PI / 2, t: .12 }); },
  jetpack: g => { for (const s of [-1, 1]) { g.cyl(s * .08, -.2, .25, .07, .32, '#c9d0da', { tex: 'metal' }); g.cone(s * .08, 0, .25, .07, .09, '#e2483d'); g.cone(s * .08, -.4, .25, .05, .08, '#ff9a2c', { glow: 1 }); } },
  badge: g => { g.cyl(.1, -.13, -.13, .035, .012, '#3df5c4', { rx: Math.PI / 2 - .2, glow: 1 }); g.sph(.1, -.13, -.137, .015, .015, .008, '#fff'); },
};
const geoCache = new Map();
function buildGeo(look) {
  const key = JSON.stringify([look.fur, look.skin, look.pattern, look.hat, look.face, look.chest]); if (geoCache.has(key)) return geoCache.get(key);
  const g = new Geo(), pat = look.pattern || 'plain', fur = look.fur, skin = pat === 'zombie' ? '#9db87a' : look.skin, C = new THREE.Color(); let bone = 0;
  const tint = q => {
    const n = noise(q.x * 14 + bone * 9 + 40, q.y * 14 + q.z * 11 + 40);
    switch (pat) {
      case 'stripes': return Math.sin((bone > 1 ? q.z : q.y) * 60) > .2 ? fur : C.set(fur).multiplyScalar(.35);
      case 'spots': return n > .66 ? '#fff4dc' : fur; case 'dipped': return bone === 4 || bone === 7 || bone === 3 || bone === 6 || (bone === 0 && q.y < -.35) ? '#f5efe2' : fur;
      case 'silverback': return bone === 0 && q.z > .05 ? '#c3c8d0' : fur; case 'galaxy': return n > .78 ? '#ffffff' : C.setHSL(.7 + n * .22, .8, .12 + n * .2);
      case 'lava': return n > .56 ? '#ff8a1c' : '#2c1512'; case 'gold': return C.setHSL(.12, .9, .42 + n * .2); case 'rainbow': return C.setHSL(((bone > 1 ? q.z * 1.4 : q.y * 1.4) + bone * .13 + 2) % 1, .85, .55);
      case 'skeleton': return '#1b1b22'; case 'robot': return n > .5 ? '#9aa6b5' : '#b4bfcc'; case 'zombie': return n > .62 ? '#6f8a4a' : '#4f6b3a'; default: return fur;
    }
  };
  const F = { tex: pat === 'robot' ? 'metal' : pat === 'gold' ? 'plain' : 'fur', uv: .55, tint, get bone() { return bone; } }, S = { tex: 'fur', uv: 1.4, get bone() { return bone; } }, D = { get bone() { return bone; } };
  const fs = (x, y, z, a, b, c, o = {}) => g.add(P.sph(12, 9), mtx(x, y, z, a, b, c, o.rx, o.ry, o.rz), fur, { tex: F.tex, uv: F.uv, tint, bone });
  const sk = (x, y, z, a, b, c, color = skin, o = {}) => g.add(P.sph(12, 9), mtx(x, y, z, a, b, c, o.rx, o.ry, o.rz), color, { tex: 'fur', uv: 1.4, bone });
  // torso (origin at the neck)
  fs(0, -.17, .045, .205, .19, .155); fs(0, -.36, .04, .16, .2, .13); fs(0, -.53, .045, .115, .12, .1); for (const s of [-1, 1]) fs(s * .165, -.08, .03, .1, .1, .095); fs(0, -.02, .05, .13, .1, .11);
  sk(0, -.19, -.066, .135, .125, .055);
  if (pat === 'skeleton') for (let i = 0; i < 4; i++) g.tor(0, -.12 - i * .075, .03, .17 - i * .018, '#f3efe2', { rx: Math.PI / 2, t: .08, bone, glow: 1 });
  bone = 1; // head (origin between the eyes)
  fs(0, .045, .065, .135, .135, .15); fs(0, .135, .1, .075, .07, .115); fs(0, -.07, .06, .115, .08, .11); fs(0, .052, -.07, .115, .03, .048);
  const bony = pat === 'skeleton' ? '#f3efe2' : skin; sk(0, -.02, -.052, .102, .072, .06, bony); sk(0, -.083, -.082, .08, .052, .062, bony); for (const s of [-1, 1]) { sk(s * .137, .015, .065, .03, .042, .025, bony); g.sph(s * .043, .004, -.1, .024, .026, .018, '#15110f', D); g.sph(s * .043 - .007, .013, -.117, .0065, .0065, .004, '#ffffff', { bone, glow: 1, lo: 1 }); g.sph(s * .017, -.055, -.139, .009, .007, .008, '#2a1c17', { bone, lo: 1 }); }
  g.box(0, -.1, -.142, .062, .006, .01, '#2a1c17', { bone, rx: .35 }); if (pat === 'lava' || pat === 'zombie') for (const s of [-1, 1]) g.sph(s * .043, .004, -.108, .02, .02, .016, pat === 'lava' ? '#ffd23e' : '#d6ff5e', { bone, glow: 1 });
  const extra = (table, k, b) => { if (!table[k]) return; const t = new Geo(); table[k](t); for (const q of ['p', 'n', 'c', 'l', 't']) for (const v of t[q]) g[q].push(v); for (let i = 0; i < t.l.length; i++) g.b.push(b); };
  extra(hatGeo, look.hat, 1); extra(faceGeo, look.face, 1); extra(chestGeo, look.chest, 0);
  for (const [b, s] of [[2, -1], [5, 1]]) {
    bone = b; fs(0, 0, -.02, .082, .085, .09); g.add(P.cyl(10, .82), mtx(0, 0, -L1 / 2, .074, L1, .074, -Math.PI / 2), fur, { tex: F.tex, uv: F.uv, tint, bone });
    bone = b + 1; fs(0, 0, 0, .064, .064, .064); g.add(P.cyl(10, 1.18), mtx(0, 0, -L2 / 2, .062, L2, .062, -Math.PI / 2), fur, { tex: F.tex, uv: F.uv, tint, bone }); if (pat === 'skeleton') g.box(0, .065, -L2 / 2, .025, .02, L2 * .8, '#f3efe2', { bone, glow: 1 });
    bone = b + 2; const pal = pat === 'skeleton' ? '#f3efe2' : skin; fs(0, .012, .015, .056, .032, .06); sk(0, -.008, -.005, .052, .026, .06, pal);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .026, l = [.062, .075, .072, .056][i]; g.add(P.cyl(6, .8), mtx(x, -.002, -.05 - l / 2, .0145, l, .0145, -Math.PI / 2 - .22), pal, { bone }); g.sph(x, -.017, -.05 - l, .0135, .0135, .017, pal, { bone, lo: 1 }); } g.add(P.cyl(6, .8), mtx(-s * .062, -.006, -.02, .016, .06, .016, -1.1, s * .75, 0), pal, { bone }); g.sph(-s * .08, -.02, -.045, .0155, .0155, .018, pal, { bone, lo: 1 });
  }
  const b = g.build(); b.boundingSphere = new THREE.Sphere(V(), 1e6); geoCache.set(key, b); return b;
}

const _q = Q(), _m = new THREE.Matrix4(), _s = V(), _a = V(), _b = V(), _d = V(), _h = V(), _e = V();
export class Monke {
  constructor(look, name) {
    this.bones = Array.from({ length: 8 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.mesh = new THREE.SkinnedMesh(buildGeo(look), MAT.main); this.mesh.bindMode = 'detached'; this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = true; G.scene.add(this.mesh);
    this.look = { ...look }; this.yaw = null; this.hands = [{ p: V(), q: Q() }, { p: V(), q: Q() }]; this.phase = rand(0, 6); this.neck = V();
    if (name) this.setTag(name);
  }
  setLook(l) { this.look = { ...this.look, ...l }; this.mesh.geometry = buildGeo(this.look); }
  setTag(name, say) {
    if (!this.tag) { const p = panel(1, .5, 384); p.geometry.dispose(); const t = p.material.map; this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); this.tag.scale.set(1.9, .95, 1); this.tagP = p; G.scene.add(this.tag); }
    if (this.tagText === name + (say || '')) return; this.tagText = name + (say || '');
    this.tagP.redraw((c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.font = `34px ${FONT}`; c.lineWidth = 8; c.strokeStyle = '#0008'; c.strokeText(name, w / 2, h - 24); c.fillStyle = '#fff'; c.fillText(name, w / 2, h - 24); if (say) { c.font = `600 28px system-ui`; const ls = []; let l = ''; for (const wd of say.split(' ')) { if (c.measureText(l + ' ' + wd).width > w - 50) { ls.push(l); l = wd; } else l = l ? l + ' ' + wd : wd; } ls.push(l); const bh = ls.length * 32 + 18, y = h - 52 - bh; c.fillStyle = '#fffdf2'; c.beginPath(); c.roundRect(8, y, w - 16, bh, 16); c.fill(); c.fillStyle = '#20242e'; ls.forEach((s, i) => c.fillText(s, w / 2, y + 26 + i * 32)); } });
  }
  set visible(v) { this.mesh.visible = v; if (this.tag) this.tag.visible = v; }
  dispose() { G.scene.remove(this.mesh); this.mesh.skeleton.dispose(); if (this.tag) { G.scene.remove(this.tag); this.tag.material.map.dispose(); this.tag.material.dispose(); } }
  bone(i, p, q, s, sz = s) { this.bones[i].matrixWorld.compose(p, q, _s.set(s, s, sz)); }
  /** head = eye point; hands = [{p,q},{p,q}] in world space */
  pose(head, hq, hands, s = 1, hideHead = false, lean = 0) {
    const e = _d.set(0, 0, -1).applyQuaternion(hq), flat = Math.hypot(e.x, e.z), hy = flat > .15 ? Math.atan2(-e.x, -e.z) : this.yaw ?? 0; if (this.yaw === null) this.yaw = hy;
    let dy = ((hy - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; this.yaw += Math.abs(dy) > 1 ? dy - Math.sign(dy) * .95 : dy * .12;
    const yq = yawQ(this.yaw), bq = yq.clone().multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), -.18 - lean)); const neck = this.neck.set(0, -.13, .09).applyQuaternion(hq).multiplyScalar(s).add(head);
    this.bone(0, neck, bq, s); this.bone(1, head, hq, hideHead ? .0001 : s);
    hands.forEach((h, i) => {
      const sd = i ? 1 : -1, b = 2 + i * 3, S = _a.set(sd * .19, -.08, .03).applyQuaternion(bq).multiplyScalar(s).add(neck), a = L1 * s, c = L2 * s; _e.subVectors(h.p, S); let L = _e.length(), k = 1; if (L > (a + c) * .995) k = L / ((a + c) * .995); const A = a * k, B = c * k, x = clamp((A * A - B * B + L * L) / (2 * L || 1), -A, A), y = Math.sqrt(Math.max(0, A * A - x * x));
      _e.normalize(); _h.set(sd * .75, -.35, .65).applyQuaternion(yq); _h.addScaledVector(_e, -_h.dot(_e)).normalize(); const E = _b.copy(S).addScaledVector(_e, x).addScaledVector(_h, y);
      _q.setFromRotationMatrix(_m.lookAt(S, E, UP)); this.bone(b, S, _q, s, s * k); _q.setFromRotationMatrix(_m.lookAt(E, h.p, UP)); this.bone(b + 1, E, _q, s, s * k); this.bone(b + 2, h.p, h.q, s * 1.12);
    });
    if (this.tag) this.tag.position.set(head.x, head.y + .72 * s, head.z);
  }
  /** Fake hands for anyone without real ones: knuckle-walk, climb, fall, swim. st = {vel, ground, climb, dt, aim} */
  gait(head, yaw, st, s = 1) {
    const sp = Math.hypot(st.vel.x, st.vel.z), yq = yawQ(yaw); this.phase += st.dt * (st.climb ? 9 : 4 + sp * 1.5);
    this.hands.forEach((h, i) => {
      const sd = i ? 1 : -1, ph = this.phase + i * Math.PI, t = _a; let rx = 0;
      if (st.climb) { t.set(sd * .26, .12 + Math.sin(ph) * .28, -.38); rx = 1.2; } else if (st.dance) { t.set(sd * (.42 + Math.sin(ph) * .1), .12 + Math.sin(ph * 1.5) * .3, -.15); rx = 1; }
      else if (st.ground) { const m = clamp(sp / 3, 0, 1); t.set(sd * .32, -.64 + Math.max(0, Math.cos(ph)) * .26 * m, -.2 - Math.sin(ph) * .38 * m); } else { t.set(sd * .52, -.1 + Math.sin(this.phase * 2 + i) * .12, -.12); rx = .4; }
      t.multiplyScalar(s).applyQuaternion(yq).add(head); if (i === 1 && st.aim) { t.copy(st.aim.p); h.q.copy(st.aim.q); h.p.lerp(t, .6); return; } if (h.p.distanceToSquared(t) > 9 * s * s) h.p.copy(t); h.p.lerp(t, 1 - Math.exp(-st.dt * 22)); h.q.slerp(yq.clone().multiply(_q.setFromAxisAngle(_b.set(1, 0, 0), rx)), .3);
    }); return this.hands;
  }
}

// ---------- ragdoll ----------
export const ragdolls = new Set();
export class Ragdoll {
  constructor(look, pos, yaw, vel = V(), s = 1, life = 0) {
    this.m = new Monke(look); this.s = s; this.life = life; this.parts = []; this.dead = false; ragdolls.add(this); const yq = yawQ(yaw), T = (x, y, z) => V(x, y, z).multiplyScalar(s).applyQuaternion(yq).add(pos), down = q => yq.clone().multiply(Q().setFromEuler(new THREE.Euler(-1.45, 0, 0))), ph = G.phys;
    const mk = (p, q, desc, mass, bone, off) => { const b = ph.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(vel.x + rand(-1, 1), vel.y, vel.z + rand(-1, 1)).setAngvel(V(rand(-3, 3), rand(-3, 3), rand(-3, 3))).setAngularDamping(1.2).setLinearDamping(.1)), c = ph.createCollider(desc.setMass(mass * s ** 3).setCollisionGroups(GRP.rag).setFriction(.9), b), o = { body: b, cols: [c], mass: mass * s ** 3, rag: this, bone, off, def: { name: 'monke', surf: 'leaf' }, scale: s }; owner.set(c.handle, o); this.parts.push(o); return b; };
    const B = RAPIER.ColliderDesc, tor = mk(T(0, -.4, .05), yq, B.capsule(.17 * s, .16 * s), 14, 0, V(0, -.27, .04)), head = mk(T(0, .04, .05), yq, B.ball(.15 * s), 4, 1, V(0, .02, .05)), J = (a, b, p, q) => ph.createImpulseJoint(RAPIER.JointData.spherical(p, q), a, b, true), v = (x, y, z) => V(x, y, z).multiplyScalar(s);
    J(tor, head, v(0, .27, .02), v(0, -.15, .04));
    for (const [sd, b] of [[-1, 2], [1, 5]]) { const u = mk(T(sd * .24, -.36, .05), down(), B.cuboid(.055 * s, .055 * s, L1 / 2 * s), 2.5, b, V(0, 0, -L1 / 2)), f = mk(T(sd * .24, -.69, .05), down(), B.cuboid(.05 * s, .05 * s, (L2 / 2 + .05) * s), 2.5, b + 1, V(0, 0, -L2 / 2 - .04)); J(tor, u, v(sd * .22, .18, 0), v(0, 0, L1 / 2)); J(u, f, v(0, 0, -L1 / 2), v(0, 0, L2 / 2 + .04)); }
  }
  get pos() { return V().copy(this.parts[0].body.translation()); }
  hit(v) { this.parts.forEach(p => p.body.applyImpulse(V().copy(v).multiplyScalar(p.mass), true)); }
  tick(dt) {
    if (this.life && (this.life -= dt) < 0) { this.dispose(); return; } const p = V(), q = Q();
    for (const k of this.parts) { q.copy(k.body.rotation()); p.copy(k.off).multiplyScalar(-this.s).applyQuaternion(q).add(k.body.translation()); this.m.bone(k.bone, p, q, this.s); if (k.bone === 3 || k.bone === 6) { _a.set(0, 0, -L2 * this.s).applyQuaternion(q).add(p); this.m.bone(k.bone + 1, _a, q, this.s * 1.12); } }
    if (this.parts[0].body.translation().y < -200) this.dispose();
  }
  dispose() { if (this.dead) return; this.dead = true; ragdolls.delete(this); this.parts.forEach(p => { p.cols.forEach(c => { owner.delete(c.handle); c.setCollisionGroups(0); }); bury(() => G.phys.removeRigidBody(p.body)); p.gone = true; }); this.m.dispose(); this.onEnd?.(); }
}
