// Boot, loop and the glue between systems.
import { THREE, V, Q, G, initPhysics, stepPhysics, save, persist, sfx, music, burst, tickParticles, clamp, rand, pick, emit, yawQ, MAT, lerp } from './core.js';
import { buildWorld, tickWorld, tickBananas, DEST, TIME, height, zoneAt } from './world.js';
import { Monke } from './monke.js';
import { spawn, tickProps, KITS, props, explode, remove, near, clearAll, undo } from './props.js';
import { player, inp, rig, initPlayer, bindInput, updatePlayer, drawPlayer, readXR, lock, touch, press, temps, moveBody } from './player.js';
import { TOOL_NAMES, setTool, tickTools, sel, undoLast, TOOLS } from './tools.js';
import { setBots, tickBots } from './bots.js';
import { startMode, tickModes, tickLurker, MODES } from './modes.js';
import { openMenu, draw, warmIcons, tickHUD, tickVRUI, initVRUI, initBoards, tickMirror, toast, award } from './ui.js';
import { tickNet, net, join } from './net.js';

const $ = s => document.querySelector(s), canvas = $('#c'); const say = t => $('#load').textContent = t;
let renderer; try { renderer = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { say('This browser has no 3D graphics. Try Chrome, Edge or the headset browser.'); throw new Error('no webgl'); }
const cam = G.camera = new THREE.PerspectiveCamera(80, 1, .04, 1200); rig.add(cam); G.scene.add(rig); renderer.xr.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
let q = 1; function quality() { const low = save.quality === 'low' || (save.quality === 'auto' && (matchMedia('(pointer:coarse)').matches || /Quest|OculusBrowser|Pico/i.test(navigator.userAgent))); G.quality = low ? 'low' : 'high'; q = low ? 1 : 1; renderer.shadowMap.enabled = !low; G.sun.castShadow = !low; size(); }
function size() { if (renderer.xr.isPresenting) return; renderer.setPixelRatio(Math.min(devicePixelRatio, G.quality === 'low' ? 1.25 : 2) * q); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', size);

async function boot() {
  say('Waking up the physics...'); await initPhysics(); await new Promise(r => setTimeout(r, 20)); say('Growing the forest...'); await new Promise(r => setTimeout(r, 20)); buildWorld(); G.phys.step(); initPlayer(); quality();
  // golden statue in the middle of the plaza
  const st = new Monke({ fur: '#ffc928', skin: '#ffdf7a', pattern: 'gold', hat: 'crown', face: 'none', chest: 'none' }), hp = V(0, 5.9, 0), hq = yawQ(Math.PI); st.pose(hp, hq, [{ p: V(2.3, 1.75, 1.2), q: hq }, { p: V(-1.7, 8.2, 1.4), q: hq.clone().multiply(Q().setFromAxisAngle(V(1, 0, 0), 1.3)) }], 5.2); G.statue = st;
  initVRUI(); initBoards(Monke); setBots(save.bots, V(0, 2, 8)); starter(); player.tp(DEST.home, 0);
  bindInput(canvas, onKey); G.ready = true; $('#title').classList.add('ready'); say(''); renderer.setAnimationLoop(loop); $('#name').value = save.name; xrCheck();
}
function starter() { // something to slap straight away
  const s = (k, x, y, z, o) => spawn(k, V(x, y, z), yawQ(o?.r || 0), { silent: true, ...o }); s('beach ball', 2.5, 1, 4); s('crate', -4, .5, 5); s('crate', -4.9, .5, 5.2); s('crate', -4.4, 1.3, 5.1); s('trampoline', 12, .2, 4); s('piano', -11, .6, 3, { r: 1.4 }); s('kart', 10, .8, 27); s('kart', 13, .8, 27); s('hoverboard', -10, .8, 27); s('ufo', -17, .8, 26); s('plane', 0, .9, 34, { r: Math.PI / 2 }); s('target', 6, 2, -9, { r: 1.57 }); s('boom barrel', 24, .6, -6); s('boom barrel', 25, .6, -5); s('tnt', 23, .5, -4); s('couch', 7, .6, 8, { r: 2.4 }); undo.length = 0;
  const [ax, az] = [0, 112]; s('soccer ball', ax, 1, az); s('basketball', ax + 12, 1, az + 2); s('basketball', ax - 12, 1, az); s('giant ball', ax + 5, 2.5, az + 7);
}
function onKey(k) {
  if (!G.playing) return; if (k === 'KeyQ' || k === 'Tab' || (k === 'Escape' && G.menuOpen)) { openMenu(!G.menuOpen); return; } if (G.menuOpen) return;
  if (k === 'KeyV') player.third = !player.third; if (k === 'KeyZ') undoLast(); if (k === 'KeyF') { G.mods.fly = !G.mods.fly; toast(G.mods.fly ? 'Flying: Space up, C down' : 'Flying off'); } if (k === 'KeyT') startMode(G.mode.id === 'sandbox' ? 'tag' : 'sandbox'); if (k === 'KeyR') { sel.rot += Math.PI / 4; } if (k === 'KeyH') player.respawn(); if (/^Digit\d/.test(k)) { const n = (+k[5] + 9) % 10; if (TOOL_NAMES[n]) setTool(TOOL_NAMES[n]); }
}
function play(mode) { sfx.start(); if (!G.ready) return; save.name = ($('#name').value.trim() || save.name).slice(0, 14); persist(); G.playing = true; document.body.classList.add('playing'); award('first'); if (!G.xr && !matchMedia('(pointer:coarse)').matches) lock(canvas); if (matchMedia('(pointer:coarse)').matches) { touch.on = true; document.body.classList.add('touch'); } if (mode) startMode(mode); else toast(touch.on ? 'Drag left to move, right to look' : 'WASD and mouse. Q for the menu, E to grab, T for tag'); }
$('#play').onclick = () => play(); $('#tagb').onclick = () => play('tag'); $('#infb').onclick = () => play('infection');
$('#friend').onsubmit = e => { e.preventDefault(); join($('#word').value); }; for (const [id, k] of [['tj', 'jump'], ['tu', 'use']]) { const e = $('#' + id); e.addEventListener('pointerdown', ev => { ev.preventDefault(); touch[k] = 1; press(k === 'jump' ? 'Space' : 'M0'); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, () => touch[k] = 0); } $('#tg').onclick = () => press('KeyE'); $('#tm').onclick = $('#mb').onclick = () => openMenu(!G.menuOpen); $('#close').onclick = () => openMenu(false);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.playing && !G.menuOpen && !G.xr && !touch.on && !G.noLock) openMenu(true); });

// ---------- headset ----------
async function xrCheck() { const b = $('#vr'), n = $('#vrn'); let ok = false; try { ok = await navigator.xr?.isSessionSupported('immersive-vr'); } catch { ok = false; } b.disabled = !ok; n.textContent = ok ? 'Headset ready' : navigator.xr ? 'No headset found here. Open this page in your headset browser.' : 'This page cannot reach a headset. Open the hosted copy in your headset browser.'; }
$('#vr').onclick = async () => { sfx.start(); try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); await enter(s); } catch (e) { $('#vrn').textContent = 'The headset said no: ' + e.message; } };
async function enter(s) {
  G.xr = true; G.menuOpen = false; document.body.classList.remove('menu'); renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFramebufferScaleFactor(G.quality === 'low' ? .9 : 1); renderer.xr.setFoveation(1); player.third = false; if (player.ride) player.leave(); player.reset(); play(); toast('Push off the ground to move. X or Y opens the menu', true);
  s.addEventListener('end', () => { G.xr = false; G.playing = false; document.body.classList.remove('playing'); rig.scale.setScalar(1); player.pitch = 0; player.reset(); G.menuOpen = false; tickVRUI(.01); size(); }); await renderer.xr.setSession(s); if (s.updateTargetFrameRate && s.supportedFrameRates?.length) { try { await s.updateTargetFrameRate([...s.supportedFrameRates].filter(f => f <= 90).pop() || 72); } catch { /* keep default */ } }
}
const tunnel = new THREE.Mesh(new THREE.RingGeometry(.09, .5, 32), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthTest: false })); tunnel.position.z = -.12; tunnel.renderOrder = 20; tunnel.visible = false; cam.add(tunnel);
const red = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0, depthTest: false, depthWrite: false })); red.position.z = -.1; red.renderOrder = 21; red.visible = false; cam.add(red); let pain = 0;

G.hooks.push((t, d) => {
  if (t === 'toast') toast(d); else if (t === 'net') draw(); else if (t === 'quality') quality(); else if (t === 'hurt') pain = Math.min(.55, pain + d.amount / 160); else if (t === 'tagged') { award('tag'); if (save.stats.tags >= 25) award('tag25'); } else if (t === 'boom') { award('boom'); if (d.r > 18) award('nuke'); } else if (t === 'spawn') { if (save.stats.props >= 100) award('props100'); } else if (t === 'banana') { toast(`Golden banana ${d} of 50`); for (const n of [10, 25, 50]) if (d >= n) award('ban' + n); } else if (t === 'portal') { if (d === 'moon' || d === 'level0') award(d); } else if (t === 'ride') { award('ride'); if (G.xr) toast('Left stick drives. B gets off'); } else if (t === 'lava') award('lava'); else if (t === 'target') { award('bull'); burst(d.p, '#ffd23e', 20, 4); } else if (t === 'tool' && G.xr) { const T = TOOLS[d]; toast(d[0].toUpperCase() + d.slice(1) + ': ' + T.tip.replace('Alt', 'B')); }
  else if (t === 'result') { setTimeout(() => toast(d.text, true), 60); if (d.win) { award('win'); save.stats.wins = (save.stats.wins || 0) + 1; if (save.stats.wins >= 10) award('win10'); persist(); } } else if (t === 'mode') setTimeout(() => { if (!G.xr) $('#mode').animate?.([{ transform: 'translateX(-50%) scale(1.25)' }, { transform: 'translateX(-50%) scale(1)' }], 400); }, 0);
});

let wt = 0, slow = 0, frames = 0;
function extras(dt) {
  const P = player, W = TIME.weather; if ((W === 'meteors' || W === 'banana rain') && (wt -= dt) < 0 && (!net.on || net.host)) { const x = P.pos.x + rand(-32, 32), z = P.pos.z + rand(-32, 32); if (W === 'meteors') { wt = rand(.7, 2); meteor(V(x + 30, P.pos.y + 60, z), V(-22, -45, 0)); } else { wt = .35; const b = spawn('mega banana', V(x, P.pos.y + 24, z), Q().random(), { scale: rand(.4, .9), silent: true }); b.temp = 14; temps.push(b); } }
  for (let i = temps.length - 1; i >= 0; i--) { const t = temps[i]; if (t.gone || (t.temp -= dt) < 0) { remove(t); temps.splice(i, 1); } }
  if (G.mods.magnet) near(P.pos, 12 * P.scale, p => { if (p.frozen || p.held || p.mass > 100) return; const d = V().subVectors(P.pos, p.p), L = d.length(); if (L > 2 * P.scale) p.body.applyImpulse(d.normalize().multiplyScalar(p.mass * 26 * dt), true); });
  if (G.mods.disco && G.time % .12 < dt) burst(V(rand(-6, 6), rand(0, 3), rand(-6, 6)).add(P.pos), new THREE.Color().setHSL(Math.random(), 1, .6), 6, 3, .8, 0);
  if (save.trail !== 'none' && P.vel.length() > 2 && Math.random() < dt * 40) { const c = { sparkle: '#fff6b0', fire: '#ff7a1c', leaves: '#7bdc5c', bubbles: '#a8e9ff', rainbow: new THREE.Color().setHSL(G.time % 1, 1, .6) }[save.trail]; burst(V(0, -.5 * P.scale, 0).add(P.pos), c, 2, .7, .9, save.trail === 'bubbles' || save.trail === 'fire' ? -2 : 1); }
}
const mets = []; function meteor(p, v) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.9, 0), new THREE.MeshBasicMaterial({ color: '#ff7a2c' })); m.position.copy(p); m.v = v; G.scene.add(m); mets.push(m); sfx.noise(400, 1.3, { vol: .6, pos: p, to: 90 }); }
function tickMeteors(dt) { for (let i = mets.length - 1; i >= 0; i--) { const m = mets[i]; m.position.addScaledVector(m.v, dt); burst(m.position, '#ff9a3c', 2, 2, .6, 0); if (m.position.y < height(m.position.x, m.position.z) + .5) { explode(m.position.clone(), 6); const b = spawn('boulder', m.position.clone().add(V(0, 1, 0)), Q(), { scale: .6, silent: true }); b.temp = 25; temps.push(b); G.scene.remove(m); mets.splice(i, 1); } else if (m.position.y < -170) { G.scene.remove(m); mets.splice(i, 1); } } }

let lastT = 0; export function step(dt, frame) {
  G.timeScale = lerp(G.timeScale, G.mods.slowmo ? .3 : 1, .1); dt *= G.timeScale; G.dt = dt; G.time += dt;
  if (G.xr && frame) readXR(frame, renderer.xr.getReferenceSpace(), renderer.xr.getSession());
  if (G.playing) updatePlayer(dt); else { const a = G.time * .06 + 1.2; cam.position.set(Math.cos(a) * 21, 8.5, Math.sin(a) * 21); cam.lookAt(0, 4.5, 0); }
  tickBots(dt); if (G.playing) { tickModes(dt); tickTools(dt); tickLurker(); extras(dt); } tickMeteors(dt); G.phys.timestep = clamp(dt, 1 / 240, 1 / 30); tickProps(dt); stepPhysics(); tickNet(dt);
  if (G.playing) { drawPlayer(cam); tickBananas(player.pos); if (G.xr) tickVRUI(dt); tickMirror(); } player.avatar.mesh.visible = G.playing;
  const vp = G.playing ? (player.third && !G.xr ? cam.getWorldPosition(V()) : player.pos) : cam.position; G.zone = tickWorld(dt, vp); tickHUD(dt); tickParticles(dt); music(); sfx.ambience?.(clamp(.05 + player.vel.length() * .012 + (player.pos.y > 25 && player.pos.y < 100 ? .06 : 0), 0, .5) * (G.playing ? 1 : 0));
  pain = Math.max(0, pain - dt * .8); red.visible = pain > .01; red.material.opacity = pain; const fast = G.xr && save.vignette ? clamp((player.vel.length() - 2) / 5, 0, 1) : 0; tunnel.visible = fast > .02; tunnel.material.opacity = fast * .95;
  if (G.mods.bighead !== G.bh) G.bh = G.mods.bighead;
}
function loop(t, frame) {
  const dt = clamp((t - lastT) / 1000 || .016, .001, .05); lastT = t; step(dt, frame); if (G.bh) for (const m of [player.third ? player.avatar : null, ...G.bots.map(b => b.m), ...G.remotes.map(r => r.m)]) if (m) m.bones[1].matrixWorld.scale(V(2, 2, 2)); renderer.render(G.scene, cam); if (!G.xr) warmIcons();
  if (!G.xr && save.quality === 'auto' && G.playing) { frames++; slow += dt; if (slow > 3) { const f = frames / slow; slow = frames = 0; if (f < 38 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; G.sun.castShadow = false; } else if (f < 38 && q > .55) { q *= .8; size(); } } }
}
window.KB = { G, player, props, spawn, startMode, setTool, sel, inp, rig, step, openMenu, TIME, DEST, explode, KITS, net, join, V, Q, save, renderer, cam, moveBody, clearAll };
boot().catch(e => { console.error(e); say('Something broke while loading: ' + e.message); });
