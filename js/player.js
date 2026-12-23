// Movement and input. In VR you move by pushing off things with your hands; on a screen, keys drive the same body.
import { THREE, RAPIER, V, Q, G, clamp, lerp, UP, yawQ, pushOut, ray, sfx, burst, save, persist, emit, owner, surfOf, BIT, GRP, PROPS, SOLID, rand, noise } from './core.js';
import { fluid, height, groundSurf, DEST, WATER, zoneAt, MOON, portals, setLava } from './world.js';
import { struck, regroup, setFrozen, drive, remove, spawn, near } from './props.js';
import { Monke } from './monke.js';

export const EYE = .74, HR = .15, BR = .2; // eye height over the ground, head and belly radius
const _t = V(), _b = V();
/** Moves any monke's body, sliding along solids. c: {pos, vel, scale} -> sets ground, wall, surf */
export function moveBody(c, delta) {
  const s = c.scale, L = delta.length(), n = clamp(Math.ceil(L / (.13 * s)), 1, 14); _t.copy(delta).divideScalar(n); const step = _t.clone(); c.ground = false; c.wall = null;
  for (let i = 0; i < n; i++) {
    c.pos.add(step);
    for (let k = 0; k < 3; k++) {
      let hit = false; for (const [off, r] of [[0, HR], [EYE - BR, BR]]) {
        _b.copy(c.pos); _b.y -= off * s; const h = pushOut(_b, r * s); if (!h) continue; hit = true; c.pos.copy(_b); c.pos.y += off * s; const N = h.n, vn = c.vel.dot(N), sf = surfOf(h.col); c.surf = sf;
        if (N.y > .6) c.ground = true; else if (Math.abs(N.y) < .5) c.wall = (c.wall || V()).copy(N);
        if (vn < 0) { if ((sf === 'bounce' || G.mods.bouncy) && vn < -1.5) { c.vel.addScaledVector(N, -vn + Math.min(24, Math.max(sf === 'bounce' ? 9 : 4, -vn * 1.02))); c.ground = false; if (c.pos.distanceToSquared(G.player.pos) < 900) sfx.hit('bounce', c.pos, .7); c.air = .2; } else c.vel.addScaledVector(N, -vn); }
      } if (!hit) break;
    }
  }
  if (c.pos.y > -60) { const f = height(c.pos.x, c.pos.z) + .3 * s; if (c.pos.y < f && Math.abs(c.pos.x) < 189 && Math.abs(c.pos.z) < 189) { c.pos.y = f + (EYE - .3) * s; c.vel.y = Math.max(0, c.vel.y); c.ground = true; } }
  c.pos.x = clamp(c.pos.x, -186, 186); c.pos.z = clamp(c.pos.z, -186, 186); if (c.ground && c.surf === 'grass') c.surf = groundSurf(c.pos);
}
const mkHand = i => ({ i, p: V(), q: Q(), v: V(), last: V(), F: V(), touch: false, was: false, lock: null, held: null, grip: 0, trig: 0, gripWas: 0, trigWas: 0, cool: 0, raw: V(), hist: [], src: null });
export const player = G.player = {
  pos: V(0, 1.4, 11), vel: V(), quat: Q(), yaw: 0, pitch: 0, scale: 1, hands: [mkHand(0), mkHand(1)], ground: false, wall: null, air: 0, shake: 0, ride: null, third: false, hist: [], safe: V(0, 1.4, 11), stun: 0, dist: 2.2, combo: 0,
  get tag() { return this.pos; },
  tp(p, yaw) { this.leave(); this.pos.copy(p); this.pos.y += EYE * this.scale; this.vel.set(0, 0, 0); if (yaw !== undefined) { this.yaw = yaw; if (G.xr) rig.yaw = yaw - headYawLocal; } this.reset(); },
  reset() { rig.sync = true; this.hist.length = 0; for (const h of this.hands) { h.touch = h.was = false; h.lock = null; h.F.set(0, -9999, 0); } },
  respawn() { const d = this.checkpoint || DEST.home; this.tp(d, d.yaw); sfx.whoosh(); },
  sit(p) { if (!p.def.ride || this.ride) return; if (p.frozen) setFrozen(p, false); this.drop(0); this.drop(1); this.ride = p; p.mine = true; this.rideYaw = yawOf(p.q); if (!G.xr) { this.yaw = this.rideYaw; this.pitch = -.1; } else { rig.yaw = this.rideYaw - headYawLocal; } sfx.good(); emit('ride', p); },
  leave() { const p = this.ride; if (!p) return; this.ride = null; if (!p.gone) { this.vel.copy(p.body.linvel()); this.pos.y += .5; } this.vel.y += 4; this.reset(); },
  grab(p, i, at) { if (this.hands[i].held || p.frozen && !p.def.block) return false; if (p.frozen) setFrozen(p, false); if (p.mass > (G.mods.strong ? 1e9 : 95)) { emit('toast', 'Too heavy. Try Super Strength or the Gravity Gun.'); return false; } if (p.def.ride) return false; const h = this.hands[i], qi = h.q.clone().invert(), b = p.body; const other = this.hands[1 - i]; if (other.held?.p === p) other.held = null; h.held = { p, off: G.xr ? V().subVectors(b.translation(), h.p).applyQuaternion(qi) : null, rq: G.xr ? qi.multiply(Q().copy(b.rotation())) : Q().copy(this.quat).invert().multiply(Q().copy(b.rotation())) }; p.held = true; p.mine = true; b.wakeUp(); regroup(p); if (p.def.fuse && !p.lit) struck(p, 1); buzz(i, .5, 40); sfx.click(); return true; },
  drop(i, throwV) { const h = this.hands[i]; if (!h.held) return; const p = h.held.p; h.held = null; if (p.gone) return; p.held = false; regroup(p); if (throwV) p.body.setLinvel(throwV, true); emit('prop', p); },
};
const yawOf = q => { const e = V(0, 0, -1).applyQuaternion(q); return Math.atan2(-e.x, -e.z); };

// ---------- input ----------
export const inp = { x: 0, y: 0, jump: 0, sprint: 0, use: 0, alt: 0, grab: 0, brake: 0, look: V(), jumpP: 0, useP: 0, altP: 0, grabP: 0, wheel: 0 };
const keys = new Set(), pressed = new Set(); let mb = [0, 0, 0]; export const touch = { on: false, x: 0, y: 0, jump: 0, use: 0 };
export const isMenu = () => G.menuOpen;
export function bindInput(canvas, onKey) {
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'Quote', 'Slash'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); pressed.add(e.code); onKey(e.code); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mb = [0, 0, 0]; });
  canvas.addEventListener('mousedown', e => { if (touch.on) return; if (!G.playing || G.menuOpen) return; if (document.pointerLockElement !== canvas && !G.noLock) { lock(canvas); return; } mb[e.button] = 1; pressed.add('M' + e.button); });
  addEventListener('mouseup', e => mb[e.button] = 0); addEventListener('contextmenu', e => { if (G.playing) e.preventDefault(); });
  addEventListener('mousemove', e => { if (!G.playing || G.menuOpen || (document.pointerLockElement !== canvas && !(G.noLock && e.buttons))) return; look(e.movementX, e.movementY); });
  addEventListener('wheel', e => { if (G.playing && !G.menuOpen) inp.wheel += Math.sign(e.deltaY); }, { passive: true });
  let lt = null, rt = null; const S = e => { if (!G.playing || G.menuOpen) return; touch.on = true; document.body.classList.add('touch'); for (const t of e.changedTouches) { if (t.clientX < innerWidth * .45 && !lt) lt = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!rt) rt = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); };
  canvas.addEventListener('touchstart', S, { passive: false }); canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (lt?.id === t.identifier) { touch.x = clamp((t.clientX - lt.x) / 50, -1, 1); touch.y = clamp((lt.y - t.clientY) / 50, -1, 1); } if (rt?.id === t.identifier) { look((t.clientX - rt.x) * 2.2, (t.clientY - rt.y) * 2.2); rt.x = t.clientX; rt.y = t.clientY; } } e.preventDefault(); }, { passive: false });
  const E = e => { for (const t of e.changedTouches) { if (lt?.id === t.identifier) { lt = null; touch.x = touch.y = 0; } if (rt?.id === t.identifier) rt = null; } }; canvas.addEventListener('touchend', E); canvas.addEventListener('touchcancel', E);
}
export function lock(c) { try { const r = c.requestPointerLock(); r?.catch?.(() => { G.noLock = true; }); } catch { G.noLock = true; } }
function look(dx, dy) { const k = .0022 * save.sens; player.yaw -= dx * k; player.pitch = clamp(player.pitch - dy * k, -1.5, 1.5); }
export const press = c => pressed.add(c);
function readDesktop() {
  const k = c => keys.has(c) ? 1 : 0, o = G.menuOpen ? 0 : 1; inp.x = o * clamp(k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + touch.x, -1, 1); inp.y = o * clamp(k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + touch.y, -1, 1);
  inp.jump = o * (k('Space') || touch.jump); inp.sprint = k('ShiftLeft'); inp.boost = inp.sprint; inp.brake = k('KeyC') || k('ControlLeft'); inp.use = o * (mb[0] || touch.use); inp.alt = o * mb[2]; inp.jumpP = pressed.has('Space'); inp.useP = o && pressed.has('M0'); inp.altP = o && pressed.has('M2'); inp.grabP = o && pressed.has('KeyE'); pressed.clear();
}

// ---------- VR rig ----------
export const rig = new THREE.Group(); rig.yaw = 0; rig.sync = true; let headYawLocal = 0, turnCool = 0; const headL = V(), headQ = Q(); const pad = [{}, {}];
export const buzz = (i, a = .5, ms = 30) => { try { player.hands[i].src?.gamepad?.hapticActuators?.[0]?.pulse(a, ms); } catch { /* no rumble */ } };
export function readXR(frame, ref, session) {
  const vp = frame.getViewerPose(ref); if (vp) { headL.copy(vp.transform.position); headQ.copy(vp.transform.orientation); headYawLocal = yawOf(headQ); }
  for (const s of session.inputSources) {
    const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1; if (i < 0 || !s.gripSpace) continue; const h = player.hands[i], a = frame.getPose(s.gripSpace, ref), b = frame.getPose(s.targetRaySpace, ref); h.src = s;
    if (a && b) { h.raw.copy(a.transform.position); h.rq = (h.rq || Q()).copy(b.transform.orientation); h.raw.addScaledVector(V(0, 0, -1).applyQuaternion(h.rq), .05); }
    const g = s.gamepad; if (!g) continue; const B = n => g.buttons[n]?.value || +!!g.buttons[n]?.pressed || 0; h.trigWas = h.trig; h.gripWas = h.grip; h.trig = B(0); h.grip = B(1); const P = pad[i]; P.xw = P.a; P.yw = P.b; P.sw = P.s; P.a = B(4) > .5; P.b = B(5) > .5; P.s = B(3) > .5; P.x = g.axes[2] ?? g.axes[0] ?? 0; P.y = g.axes[3] ?? g.axes[1] ?? 0; P.aP = P.a && !P.xw; P.bP = P.b && !P.yw; P.sP = P.s && !P.sw;
  }
  const D = save.hand === 'left' ? 0 : 1, R = pad[1], L = pad[0], dz = v => Math.abs(v || 0) > .18 ? v : 0, T = player.hands[D];
  inp.x = dz(L.x); inp.y = -dz(L.y); inp.jump = R.a ? 1 : 0; inp.jumpP = R.aP; inp.alt = R.b ? 1 : 0; inp.altP = R.bP; inp.use = T.trig > .5 ? 1 : 0; inp.useP = T.trig > .5 && T.trigWas <= .5; inp.boost = inp.sprint = L.s || player.hands[0].trig > .5; inp.brake = player.hands[0].grip > .5; inp.stickY = -dz(R.y); inp.menuP = L.aP || L.bP; inp.toolP = R.sP; inp.wheel = 0;
  const tx = dz(R.x); if (save.turn === 'smooth') turn(-tx * G.dt * 2.4); else { turnCool -= G.dt; if (Math.abs(tx) > .6 && turnCool <= 0) { turn(-Math.sign(tx) * Math.PI / 6); turnCool = .28; } if (Math.abs(tx) < .3) turnCool = 0; }
}
function turn(a) { if (!a) return; rig.yaw += a; const y = yawQ(a); for (const h of player.hands) { h.last.sub(player.pos).applyQuaternion(y).add(player.pos); h.F.sub(player.pos).applyQuaternion(y).add(player.pos); } rig.turned = true; }

// ---------- physical fists: kinematic balls that shove loose props ----------
let fists; export function initPlayer() {
  fists = [.085, .085, .21].map(r => { const b = G.phys.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -300, 0)), c = G.phys.createCollider(RAPIER.ColliderDesc.ball(r).setCollisionGroups(GRP.player).setFriction(.6), b); return { b, c, r, s: 1 }; });
  player.avatar = new Monke(save); player.avatar.mesh.castShadow = true;
}
function slaps(h, i) {
  h.cool -= G.dt; const sp = h.v.length(); if (sp < 2.2 || h.cool > 0) return; const p = nearestProp(h.p, .17 * player.scale); if (!p || p.held) return;
  h.cool = .18; const k = G.mods.strong ? 4 : 1; struck(p, clamp(sp / 5, .2, 1.4), h.p); buzz(i, clamp(sp / 8, .2, 1), 35); if (!p.gone && !p.frozen) p.body.applyImpulseAtPoint(h.v.clone().multiplyScalar(Math.min(p.mass, 25 * k) * .35 * k), h.p, true); p.mine = true;
}

// ---------- shared by both modes ----------
const fallen = [];
function gravityFor(p) { return p.y > 110 ? G.gravity * .17 : G.mods.lowgrav ? G.gravity * .3 : G.gravity; }
function env(dt) {
  const P = player, fl = fluid(_t.copy(P.pos).setY(P.pos.y - .45 * P.scale)); P.wet = fl === 'water';
  if (P.wet && !P.wasWet && P.vel.y < -3) { burst(P.pos, '#dff8ff', 40, 5, .8); sfx.noise(1200, .5, { vol: .6, to: 300 }); } P.wasWet = P.wet;
  if (fl === 'lava' && !G.mods.god) { P.vel.y = 13; P.vel.x *= .5; P.vel.z *= .5; P.air = .3; burst(P.pos, '#ff8a1c', 30, 5); sfx.bad(); emit('lava'); } if (P.pos.y < -160) P.respawn();
  if ((P.portalCool = (P.portalCool || 0) - dt) < 0) for (const q of portals) if (q.p.distanceToSquared(P.pos) < 1.3 * Math.max(1, P.scale)) { const d = DEST[q.dest]; P.tp(d, d.yaw); P.portalCool = 1.5; sfx.whoosh(); sfx.tone(300, 1200, .4, { vol: .2 }); emit('portal', q.dest); break; }
}
export function flying() { return G.mods.fly || G.mods.noclip; }
export function updatePlayer(dt) {
  const P = player, s = P.scale; const want = G.mods.giant ? 3.2 : G.mods.tiny ? .35 : 1; if (Math.abs(s - want) > .01) { const n = lerp(s, want, .12); P.pos.y += (n - s) * EYE; P.scale = n; rig.sync = true; } P.air = Math.max(0, P.air - dt); P.shake = Math.max(0, P.shake - dt); P.stun = Math.max(0, P.stun - dt);
  if (P.ride?.gone) { P.ride = null; P.reset(); } if (G.xr) updateVR(dt); else updateScreen(dt); env(dt);
  P.hands.forEach((h, i) => { h.v.subVectors(h.p, h.last); if (h.v.length() > 1.5 * s + P.vel.length() * dt) h.v.set(0, 0, 0); /* teleported */ h.v.divideScalar(Math.max(dt, .004)); if (h.v.length() > 16) h.v.setLength(16); h.last.copy(h.p); h.hist.push(h.v.clone()); if (h.hist.length > 5) h.hist.shift(); if (!P.ride) slaps(h, i); hold(h, i, dt); });
  const kin = P.ride || G.mods.noclip; fists.forEach((f, i) => { const p = i < 2 ? P.hands[i].p : _t.copy(P.pos).setY(P.pos.y - .48 * s); if (f.s !== s) { f.c.setRadius(f.r * s); f.s = s; } const far = V().copy(f.b.translation()).distanceTo(p) > 3; const y = kin ? -300 : p.y; if (far || kin) f.b.setTranslation({ x: p.x, y, z: p.z }, true); else f.b.setNextKinematicTranslation({ x: p.x, y, z: p.z }); });
}
function hold(h, i, dt) {
  if (!h.held) return; const { p, off, rq } = h.held; if (p.gone || (p.rag && p.rag.dead)) { h.held = null; return; } const b = p.body, c = b.translation(); let t, q;
  if (off) { t = off.clone().applyQuaternion(h.q).add(h.p); q = h.q.clone().multiply(rq); } else { t = V(0, -.1, -(1.1 + (p.scale || 1) * .5) * player.scale).applyQuaternion(player.quat).add(player.pos); q = player.quat.clone().multiply(rq); }
  const v = t.sub(c).divideScalar(Math.max(dt, .008)).multiplyScalar(.55); if (v.length() > 60) v.setLength(60); b.setLinvel(v.add(player.vel.clone().multiplyScalar(.3)), true); const d = q.multiply(Q().copy(b.rotation()).invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); b.setAngvel(V(d.x, d.y, d.z).multiplyScalar(2 / Math.max(dt, .008) * .4), true);
}
export function nearestProp(at, r) { let best = null, bd = r; near(at, r + 1.6, p => { const q = p.cols.map(c => c.projectPoint(at, true)).filter(Boolean); for (const k of q) { const d = k.isInside ? 0 : V().copy(k.point).distanceTo(at); if (d < bd) { bd = d; best = p; } } }); return best; }

function rideTick(dt) { const P = player, r = P.ride; inp.look.set(0, 0, -1).applyQuaternion(P.quat); drive(r, inp, dt); const y = yawOf(r.q), dy = ((y - P.rideYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; P.rideYaw = y; P.vel.copy(r.body.linvel()); return dy; }
const seatOf = r => r.def.ride.seat.clone().multiplyScalar(r.scale).applyQuaternion(r.q).add(r.body.translation());

function updateScreen(dt) {
  readDesktop(); const P = player, s = P.scale, sp = (G.mods.speed ? 2.2 : 1) * Math.sqrt(s) * (P.frozen ? 0 : 1); P.quat.setFromEuler(new THREE.Euler(P.pitch, P.yaw, 0, 'YXZ'));
  if (P.ride) { if (inp.grabP) { P.leave(); inp.grabP = 0; } else { const dy = rideTick(dt); if (P.ride.def.ride.kind !== 'plane') P.yaw += dy; P.pos.copy(seatOf(P.ride)); P.avatar.gait(P.pos, P.yaw, { vel: V(), ground: true, dt }, s); arms(dt, true); return; } }
  const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = V(-f.z, 0, f.x), w = f.clone().multiplyScalar(inp.y).addScaledVector(r, inp.x); if (w.length() > 1) w.normalize(); const g = gravityFor(P.pos), jump = (G.mods.superjump ? 17 : 8.6) * Math.sqrt(s);
  if (flying()) { const d = V(0, 0, -1).applyQuaternion(P.quat).multiplyScalar(inp.y).addScaledVector(r, inp.x); d.y += inp.jump - inp.brake; P.vel.lerp(d.multiplyScalar(14 * sp * (inp.sprint ? 2.2 : 1)), Math.min(1, dt * 7)); }
  else {
    const top = 7.4 * sp * (inp.sprint ? 1.4 : 1), ice = P.surf === 'ice' && P.ground, acc = P.wet ? 14 : P.ground ? (ice ? 6 : 60) : 17, hv = V(P.vel.x, 0, P.vel.z), t = w.clone().multiplyScalar(top), dv = t.sub(hv); if (!P.ground && (hv.length() > top || !w.lengthSq()) && dv.dot(hv) < 0) dv.multiplyScalar(.25); if (dv.length() > acc * dt) dv.setLength(acc * dt); if (!P.stun) { P.vel.x += dv.x; P.vel.z += dv.z; }
    if (P.wet) { P.vel.y += (-g * .1 + inp.jump * 17 - inp.brake * 10) * dt; P.vel.multiplyScalar(1 - dt * 1.7); if (inp.jump && P.pos.y > WATER) P.vel.y = Math.max(P.vel.y, 6); } else P.vel.y -= g * dt;
    P.climb = false; if (inp.jumpP) P.want = .12; P.want = (P.want || 0) - dt; if (P.ground) P.coyote = .12; P.coyote = (P.coyote || 0) - dt;
    if (P.wallT > 0 && P.lastWall) { const into = -w.dot(P.lastWall); if (P.want > 0 && P.coyote < 0) { P.vel.addScaledVector(P.lastWall, 7).setY(jump * .95); P.want = 0; P.wallT = 0; sfx.hit(P.surf, P.pos, .8); } else if (into > .3 && (P.surf !== 'ice' && P.surf !== 'glass' || G.mods.spider)) { P.vel.y = lerp(P.vel.y, 5.2 * sp, Math.min(1, dt * 14)); const lip = ray(P.pos, UP, .55 * s, SOLID); if (lip) P.over = .22; P.over = (P.over || 0) - dt; if (P.over > 0) { P.vel.x = P.lastWall.x * 3.4 * s; P.vel.z = P.lastWall.z * 3.4 * s; P.wallT = .2; } else P.vel.addScaledVector(P.lastWall, -dt * 12); P.climb = true; } } P.wallT = (P.wallT || 0) - dt;
    if (P.want > 0 && P.coyote > 0 && !P.frozen) { P.vel.y = jump; P.want = P.coyote = 0; P.air = .15; sfx.hit(P.surf, P.pos, .7); } else if (G.mods.platforms && inp.jumpP && !P.ground && P.coyote < 0) { platform(V(0, -EYE * s - .1, 0).add(P.pos)); P.vel.y = jump; }
    if (P.ground && w.lengthSq() > .1 && (P.stepT = (P.stepT || 0) - dt * hv.length()) < 0) { P.stepT = 2.1; sfx.hit(P.surf, P.pos, .35); }
  }
  if (P.vel.length() > 60) P.vel.setLength(60); const d = P.vel.clone().multiplyScalar(dt); if (G.mods.noclip) P.pos.add(d); else { const up = P.vel.y; moveBody(P, d); if (P.wall) { P.lastWall = P.wall.clone(); P.wallT = .16; } if (P.ground && up < -12) { P.shake = Math.min(.4, -up * .012); sfx.hit(P.surf, P.pos, 1); burst(_t.copy(P.pos).setY(P.pos.y - .7), '#d8cdb8', 12, 2); } }
  P.avatar.gait(P.pos, P.yaw, { vel: P.vel, ground: P.ground, climb: P.climb, dt }, s); arms(dt); if (P.ground && !fluid(P.pos)) P.safe.copy(P.pos);
}
/** Screen players: borrow the avatar's animated hands, but bring the tool hand up to aim. */
function arms(dt, seat) {
  const P = player, s = P.scale, D = save.hand === 'left' ? 0 : 1; P.swing = Math.max(0, (P.swing || 0) - dt * 4); P.hands.forEach((h, i) => { const a = P.avatar.hands[i]; if (i === D && (G.toolOn || h.held || P.swing > 0)) { const k = Math.sin(P.swing * Math.PI), sd = i ? 1 : -1; h.p.lerp(_t.set(sd * (.27 - k * .2), -.25 + k * .1, -.5 - k * .5).multiplyScalar(s).applyQuaternion(P.quat).add(P.pos), .7); h.q.copy(P.quat); } else { h.p.copy(a.p); h.q.copy(a.q); if (seat) h.p.copy(_t.set(i ? .18 : -.18, -.4, -.45).multiplyScalar(s).applyQuaternion(P.ride.q).add(P.pos)); } });
}
export const platform = p => { const q = spawn('wood floor', p, yawQ(player.yaw), { scale: .6, tint: '#8dfff0', silent: true }); q.temp = 4; temps.push(q); }; export const temps = [];

// The gorilla locomotion rule: a planted hand stays where it is, so your body moves instead.
function updateVR(dt) {
  const P = player, s = P.scale, y = yawQ(rig.yaw), hr = .075 * s, g = gravityFor(P.pos), arm = G.mods.longarms ? 1.9 : 1.08; const local = headL.clone().multiplyScalar(s).applyQuaternion(y); P.quat.copy(y).multiply(headQ); P.yaw = yawOf(P.quat);
  if (rig.sync || rig.turned) { rig.position.subVectors(P.pos, local); rig.sync = rig.turned = false; }
  const at = (h, head) => V().subVectors(h.raw, headL).multiplyScalar(s * arm).applyQuaternion(y).add(head), headW = rig.position.clone().add(local);
  P.hands.forEach(h => { if (h.rq) h.q.copy(y).multiply(h.rq); });
  if (P.ride) { if (inp.altP) { P.leave(); } else { const dy = rideTick(dt); if (P.ride.def.ride.kind !== 'plane') rig.yaw += dy; P.pos.copy(seatOf(P.ride)); rig.position.subVectors(P.pos, headL.clone().multiplyScalar(s).applyQuaternion(yawQ(rig.yaw))); P.hands.forEach(h => { h.p.copy(at(h, P.pos)); h.F.copy(h.p); }); P.avatarHead = P.pos; return; } }
  const real = V().subVectors(headW, P.pos); // where the head physically moved since last frame
  let n = 0; const mv = V(); const spider = G.mods.spider;
  if (!flying()) P.hands.forEach((h, i) => {
    const T = at(h, headW); if (h.F.y < -9000) h.F.copy(T); const c = h.F.clone(), d = V().subVectors(T, c); if (!h.held && (h.was || true)) d.y -= 2 * g * dt * dt; const L = d.length(), k = clamp(Math.ceil(L / (hr * .8)), 1, 24); d.divideScalar(k); let hit = null;
    for (let j = 0; j < k; j++) { c.add(d); for (let e = 0; e < 2; e++) { const q = pushOut(c, hr); if (!q) break; hit = { s: surfOf(q.col), n: q.n.clone() }; } }
    if (h.held && !h.held.p.frozen) hit = null; const gripped = h.grip > .5 && !h.held && (h.lock || (hit && (spider || hit.s === 'rope' || hit.s === 'leaf')) || (h.gripWas <= .5 && ropeNear(T, .2 * s)));
    if (gripped) { h.lock ||= hit ? c.clone() : T.clone(); mv.add(h.lock).sub(T); n++; h.touch = true; h.surf = 'rope'; }
    else { h.lock = null; h.touch = !!hit; if (hit) { const slide = hit.s === 'ice' && !spider ? .92 : .03, S = h.was ? h.F.clone().lerp(c, slide) : c; mv.add(S).sub(T); n++; h.surf = hit.s; if (!h.was) { sfx.hit(hit.s, h.p, clamp(h.v.length() / 5, .2, 1)); buzz(i, clamp(h.v.length() / 7, .15, .9), 25); if (hit.s === 'bounce' && h.v.length() > 2) { P.vel.addScaledVector(hit.n, 8); P.air = .25; } } } }
  });
  if (n) mv.divideScalar(n); const before = P.pos.clone();
  if (flying()) { const d = V(0, 0, -1).applyQuaternion(P.quat).multiplyScalar(inp.y).addScaledVector(V(1, 0, 0).applyQuaternion(P.quat), inp.x); d.y += inp.jump; P.hands.forEach((h, i) => { if (h.grip > .5 && !h.held) d.add(V(0, 0, -1).applyQuaternion(h.q)); }); P.vel.lerp(d.multiplyScalar(13 * (G.mods.speed ? 2 : 1)), Math.min(1, dt * 6)); }
  else if (!n) { P.vel.y -= g * (P.wet ? .12 : 1) * dt; } const planted = n && P.air <= 0;
  if (!flying()) { const w = V(inp.x, 0, -inp.y).applyQuaternion(yawQ(P.yaw)), top = 4.5 * (G.mods.speed ? 2.2 : 1); if (w.lengthSq() > .04 && !P.frozen && !G.menuOpen) { const a = P.ground || P.wet ? 26 : 7; if (V(P.vel.x, 0, P.vel.z).dot(w.clone().normalize()) < top) P.vel.addScaledVector(w, a * dt); } else if (P.ground && !n) { const k = Math.exp(-dt * (P.surf === 'ice' ? .3 : 7)); P.vel.x *= k; P.vel.z *= k; } if (inp.jumpP && (P.ground || P.wet || n)) { P.vel.y = (G.mods.superjump ? 16 : 7.5); P.air = .2; } }
  if (P.wet && !flying()) { P.hands.forEach(h => { if (fluid(h.p)) P.vel.addScaledVector(V().subVectors(h.v, P.vel), -dt * 2.4); }); P.vel.multiplyScalar(1 - dt * 1.1); }
  if (G.mods.platforms) P.hands.forEach((h, i) => { if (h.grip > .5 && h.gripWas <= .5 && !h.held && !nearestProp(h.p, .3)) platform(h.p.clone().add(V(0, -.17, 0))); });
  const d = real.clone(); if (planted) d.add(mv); else d.addScaledVector(P.vel, dt); if (P.frozen) { d.copy(real); P.vel.set(0, 0, 0); }
  if (d.length() > 3) d.setLength(3); if (G.mods.noclip) P.pos.add(d); else moveBody(P, d);
  // launch speed = how fast your planted hands were moving you over the last few frames
  const moved = V().subVectors(P.pos, before).sub(real).divideScalar(Math.max(dt, .005)); if (planted && !P.planted) P.hist.length = 0; P.planted = planted; P.hist.push(planted ? moved : P.vel.clone()); if (P.hist.length > 6) P.hist.shift();
  if (planted) { const a = P.hist.reduce((q, v) => q.add(v), V()).divideScalar(P.hist.length), l = a.length(), max = G.mods.superjump ? 24 : 13; if (l > .4) { if (l > 2 && moved.length() < l * .45 && !P.hands.some(h => h.lock)) { P.air = .16; P.hands.forEach(h => h.was = false); } a.multiplyScalar(1.55 * (G.mods.speed ? 1.5 : 1)); if (a.length() > max) a.setLength(max); P.vel.copy(a); } else P.vel.set(0, 0, 0); }
  if (P.vel.length() > 60) P.vel.setLength(60); rig.position.subVectors(P.pos, local);
  P.hands.forEach(h => { const T = at(h, P.pos); if (h.lock) { h.p.copy(h.lock); h.F.copy(h.lock); if (h.lock.distanceTo(T) > 1.1 * s) h.lock = null; h.was = true; return; } if (flying() || (h.held && !h.held.p.frozen)) { h.p.copy(T); h.F.copy(T); h.was = false; return; } const c = h.F.clone(), v = V().subVectors(T, c), k = clamp(Math.ceil(v.length() / (hr * .8)), 1, 24); v.divideScalar(k); for (let j = 0; j < k; j++) { c.add(v); pushOut(c, hr * .98); } if (h.touch && h.was && c.distanceTo(h.F) < .03 * s) c.copy(h.F); if (c.distanceTo(T) > 1 * s) c.copy(T); h.F.copy(c); h.p.copy(c); h.was = h.touch; });
  // grabbing and climbing into seats
  P.hands.forEach((h, i) => { if (h.grip > .5 && h.gripWas <= .5 && !h.lock && !h.held) { const p = nearestProp(h.p, .3 * s); if (p?.def.ride) { P.sit(p); return; } if (p) P.grab(p, i); } if (h.grip < .35 && h.held) { const top = [...h.hist].sort((a, b) => b.lengthSq() - a.lengthSq()).slice(0, 3), v = top.reduce((a, b) => a.add(b), V()).divideScalar(top.length || 1).multiplyScalar(G.mods.strong ? 3 : 1.35); P.drop(i, v); if (v.length() > 2) sfx.whoosh(h.p); } });
}
function ropeNear(p, r) { const q = G.phys.projectPoint(p, false, undefined, SOLID); return q && (surfOf(q.collider) === 'rope') && V().copy(q.point).distanceTo(p) < r; }

export function drawPlayer(cam) {
  const P = player, first = G.xr || !P.third; P.avatar.pose(P.pos, P.quat, P.hands, P.scale, first, G.xr ? 0 : P.ground ? clamp(Math.hypot(P.vel.x, P.vel.z) * .03, 0, .3) : 0);
  if (G.xr) { rig.rotation.y = rig.yaw; rig.scale.setScalar(P.scale); return; } rig.position.set(0, 0, 0); rig.rotation.y = 0; rig.scale.setScalar(1); cam.quaternion.copy(P.quat); cam.position.copy(P.pos); if (P.shake > 0) cam.position.add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(P.shake * .12));
  if (P.third || P.ride) { const b = V(0, 0, 1).applyQuaternion(P.quat), L = (P.ride ? 5.5 : 3.4) * Math.max(P.scale, P.ride?.scale || 1), h = ray(P.pos.clone().add(V(0, .4 * P.scale, 0)), b, L, SOLID, P.ride?.cols[0]); cam.position.addScaledVector(b, h && !P.ride ? Math.max(.3, h.t - .2) : L).add(V(0, .5 * P.scale, 0)); P.avatar.pose(P.pos, P.quat, P.hands, P.scale, false); }
}
