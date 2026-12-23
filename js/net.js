// Play with friends: a shared word joins you to one host over WebRTC (PeerJS). The host runs bots and rules.
import { V, Q, G, save, sfx, emit } from './core.js';
import { player } from './player.js';
import { Monke } from './monke.js';
import { props, spawn, remove, setFrozen, setScale, setTint, explode, serialize, restore } from './props.js';
import { setBots } from './bots.js';
import { LAVA_LOOK, ICE_LOOK, startMode } from './modes.js';
import { setLava, TIME } from './world.js';
import { MODES } from './modes.js';

const PRE = 'knucklebox-v1-'; G.remotes = []; export const net = G.net = { on: false, host: false, me: 'l', state: 'Playing alone', conns: new Map(), voice: false };
let peer, tick = 0, stream; const r2 = v => Math.round(v * 100) / 100, pack = (p, q) => [r2(p.x), r2(p.y), r2(p.z), ...[q.x, q.y, q.z, q.w].map(v => Math.round(v * 1000) / 1000)];
const lookOf = () => ({ fur: save.fur, skin: save.skin, pattern: save.pattern, hat: save.hat, face: save.face, chest: save.chest });
class Remote { // someone else's monke; positions arrive ~15 times a second and are smoothed
  constructor(id, name, look) { this.id = id; this.remote = true; this.name = name; this.base = look; this.m = new Monke(look, name); this.pos = V(0, -500, 0); this.vel = V(); this.scale = 1; this.q = Q(); this.hands = [0, 1].map(() => ({ p: V(), q: Q() })); this.to = null; this.score = 0; }
  setLook(l) { this.lk = l; this.m.setLook({ ...this.base, ...l }); }
  take(d) { const P = a => ({ p: V(a[0], a[1], a[2]), q: Q().set(a[3], a[4], a[5], a[6]) }), n = { h: P(d.h), l: P(d.l), r: P(d.r) }; if (!this.to || this.pos.distanceTo(n.h.p) > 8) { this.pos.copy(n.h.p); this.hands[0].p.copy(n.l.p); this.hands[1].p.copy(n.r.p); } this.to = n; this.scale = d.s || 1; this.seen = G.time; }
  update(dt) { if (!this.to) return; const k = 1 - Math.exp(-dt * 16), o = this.pos.clone(); this.pos.lerp(this.to.h.p, k); this.vel.subVectors(this.pos, o).divideScalar(Math.max(dt, .005)); this.q.slerp(this.to.h.q, k); this.hands[0].p.lerp(this.to.l.p, k); this.hands[0].q.slerp(this.to.l.q, k); this.hands[1].p.lerp(this.to.r.p, k); this.hands[1].q.slerp(this.to.r.q, k); this.m.pose(this.pos, this.q, this.hands, this.scale); if (this.pan) { const d = this.pos.distanceTo(player.pos); this.pan.gain.value = 1.2 / (1 + d * .12); } }
}
const find = id => G.remotes.find(r => r.id === id), drop = id => { const r = find(id); if (r) { r.m.dispose(); G.remotes = G.remotes.filter(x => x !== r); } };
const send = (m, skip) => { for (const [id, c] of net.conns) if (id !== skip && c.open) c.send(m); };
function lib() { return window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); }
const clean = w => w.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
export async function join(word) {
  word = clean(word); if (word.length < 3) { emit('toast', 'Pick a word with at least 3 letters'); return; } leave(true); net.state = 'Connecting...'; net.word = word; emit('net');
  if (!window.RTCPeerConnection) { net.state = 'This page is not allowed to connect to friends. Use the hosted copy.'; emit('net'); return; } try { await lib(); } catch { net.state = 'Could not load the connection code'; emit('net'); return; }
  const opt = window.PEER_OPT || {}; const first = new window.Peer(PRE + word, opt); peer = first;
  first.on('open', id => { net.on = net.host = true; net.me = 'host'; net.state = `Hosting "${word}". Friends type the same word.`; emit('net'); }); first.on('connection', c => accept(c)); first.on('call', answer);
  first.on('error', e => { if (e.type === 'unavailable-id') { first.destroy(); guest(word, opt); } else if (!['peer-unavailable'].includes(e.type)) { net.state = `Could not connect (${e.type})`; emit('net'); } });
}
function guest(word, opt) { const p = peer = new window.Peer(opt); p.on('call', answer); p.on('error', e => { net.state = e.type === 'peer-unavailable' ? 'That room just closed. Try again.' : `Could not connect (${e.type})`; emit('net'); }); p.on('open', id => { const c = p.connect(PRE + word, { reliable: true }); c.on('open', () => { net.on = true; net.host = false; net.me = id; net.conns.set('host', c); setBots(0); c.send({ t: 'hi', id, name: save.name, look: lookOf() }); net.state = `In "${word}"`; emit('net'); if (stream) call(PRE + word); }); c.on('data', m => got(m, 'host')); c.on('close', () => { leave(); emit('toast', 'The host left'); }); }); }
function accept(c) { c.on('data', m => { if (m.t === 'hi') { net.conns.set(c.peer, c); G.remotes.push(new Remote(c.peer, String(m.name).slice(0, 16), m.look)); c.send({ t: 'world', s: serialize(), ids: [...props.keys()] }); emit('toast', `${m.name} joined`); sfx.good(); emit('net'); if (stream) call(c.peer); } else got(m, c.peer); }); c.on('close', () => { const r = find(c.peer); if (r) emit('toast', `${r.name} left`); drop(c.peer); net.conns.delete(c.peer); send({ t: 'bye', id: c.peer }); emit('net'); }); }
export function leave(quiet) { const was = net.on && !net.host; net.on = net.host = false; net.me = 'l'; net.conns.clear(); [...G.remotes].forEach(r => drop(r.id)); try { peer?.destroy(); } catch { /* already gone */ } peer = null; net.state = 'Playing alone'; if (was) { player.it = player.frozen = false; player.avatar.setLook(save); setLava(-999); G.nightmare = false; setBots(save.bots); startMode('sandbox'); } if (!quiet) emit('net'); }
let applying = false;
function got(m, from) {
  applying = true; try {
    if (m.t === 'me') { const r = find(from); if (r) { r.take(m); if (m.look && JSON.stringify(m.look) !== JSON.stringify(r.base)) { r.base = m.look; r.setLook(r.lk); } } }
    else if (m.t === 'all') { const ids = new Set(); for (const p of m.p) { if (p.id === net.me) { you(p); continue; } ids.add(p.id); let r = find(p.id); if (!r) { r = new Remote(p.id, p.n, p.look || lookOf()); G.remotes.push(r); } else if (p.look && JSON.stringify(p.look) !== JSON.stringify(r.base)) { r.base = p.look; r.setLook(null); } r.take(p); } for (const r of [...G.remotes]) if (!ids.has(r.id)) drop(r.id); const o = G.mode; G.mode = { id: m.m.id, name: MODES[m.m.id]?.name, line: m.m.line, left: m.m.left, board: m.m.board, t: 0 }; if (o.id !== G.mode.id) emit('modechange', G.mode.id); if ((m.m.lava ?? -999) > -50 || G.lavaY > -50) setLava(m.m.lava ?? -999); G.nightmare = m.m.dark; TIME.t = m.m.time; TIME.weather = m.m.w; }
    else if (m.t === 'world') { restore(m.s); const L = [...props.values()]; props.clear(); L.forEach((p, i) => { p.id = m.ids[i]; p.mine = false; props.set(p.id, p); }); }
    else if (m.t === 'spawn') { if (!props.has(m.id)) spawn(m.k, V(...m.p), Q().set(...m.q), { id: m.id, scale: m.s, tint: m.c, frozen: m.f, silent: true }); }
    else if (m.t === 'rm') { remove(props.get(m.id)); } else if (m.t === 'mv') for (const [id, a, v] of m.l) { const p = props.get(id); if (!p || p.held) continue; p.mine = false; p.body.setTranslation(V(a[0], a[1], a[2]), true); p.body.setRotation(Q().set(a[3], a[4], a[5], a[6]), true); if (!p.frozen) p.body.setLinvel(V(...v), true); p.dirty = true; }
    else if (m.t === 'prop') { const p = props.get(m.id); if (p) { setFrozen(p, m.f); if (Math.abs(p.scale - m.s) > .001) setScale(p, m.s); if (p.tint !== m.c) setTint(p, m.c); } }
    else if (m.t === 'boom') explode(V(...m.p), m.r, 1, true); else if (m.t === 'bye') drop(m.id); else if (m.t === 'toast') emit('toast', m.s);
    if (net.host && ['spawn', 'rm', 'mv', 'prop', 'boom'].includes(m.t)) send(m, from);
  } catch (e) { console.warn('net', m.t, e); } applying = false;
}
function you(p) { const f = (p.it ? 1 : 0) + (p.fz ? 2 : 0); if (f === net.flag) return; net.flag = f; player.it = !!p.it; player.frozen = !!p.fz; player.avatar.setLook({ ...save, ...(p.it ? LAVA_LOOK : p.fz ? ICE_LOOK : {}) }); if (p.it) { sfx.bad(); emit('toast', 'You are IT!'); } }
G.hooks.push((t, d) => { if (!net.on || applying) return; if (t === 'spawn') send({ t: 'spawn', id: d.id, k: d.type, p: d.p.toArray(), q: d.q.toArray(), s: d.scale, c: d.tint, f: d.frozen }); else if (t === 'remove') send({ t: 'rm', id: d.id }); else if (t === 'prop' && d.id) send({ t: 'prop', id: d.id, f: d.frozen, s: d.scale, c: d.tint }); else if (t === 'boom') send({ t: 'boom', p: d.pos.toArray(), r: d.r }); });
export function tickNet(dt) {
  for (const r of G.remotes) r.update(dt); if (!net.on || (tick -= dt) > 0) return; tick = 1 / 15; const P = player, me = { h: pack(P.pos, P.quat), l: pack(P.hands[0].p, P.hands[0].q), r: pack(P.hands[1].p, P.hands[1].q), s: r2(P.scale) };
  net.n = (net.n || 0) + 1; const lk = net.n % 15 === 0; if (net.host) { const L = [{ id: 'host', n: save.name, look: lookOf(), it: P.it, fz: P.frozen, ...me }]; if (P.it) L[0].look = { ...L[0].look, ...LAVA_LOOK }; for (const c of [...G.bots.filter(b => !b.rag), ...G.remotes]) { const q = c.bot ? Q().setFromAxisAngle(V(0, 1, 0), c.yaw) : c.q; L.push({ id: c.id, n: c.name, look: c.m.look, it: c.it, fz: c.frozen, h: pack(c.pos, q), l: pack(c.hands[0].p, c.hands[0].q), r: pack(c.hands[1].p, c.hands[1].q), s: r2(c.scale) }); } const M = G.mode; send({ t: 'all', p: L, m: { id: M.id, line: M.line, left: M.left, board: M.board, lava: G.lavaY, dark: !!G.nightmare, time: TIME.t, w: TIME.weather } }); } else send({ t: 'me', ...me, ...(lk ? { look: lookOf() } : {}) });
  const l = []; for (const p of props.values()) if (p.mine && !p.frozen && !p.body.isSleeping() && l.length < 40) { const v = p.body.linvel(); l.push([p.id, pack(p.p, p.q), [r2(v.x), r2(v.y), r2(v.z)]]); } if (l.length) send({ t: 'mv', l });
}
// ---------- voice ----------
export async function toggleVoice() { if (net.voice) { stream?.getTracks().forEach(t => t.stop()); stream = null; net.voice = false; emit('net'); return; } try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); net.voice = true; if (net.on) for (const id of net.conns.keys()) call(id === 'host' ? PRE + net.word : id); emit('toast', 'Voice on'); } catch { emit('toast', 'This page may not use the microphone'); } emit('net'); }
function hear(c) { c.on('stream', s => { const a = new Audio(); a.srcObject = s; a.muted = true; a.play().catch(() => {}); if (!sfx.ctx) return; const g = sfx.ctx.createGain(); sfx.ctx.createMediaStreamSource(s).connect(g).connect(sfx.out); const r = find(c.peer === PRE + net.word ? 'host' : c.peer); if (r) r.pan = g; }); }
function call(id) { if (peer && stream) { const c = peer.call(id, stream); if (c) hear(c); } } function answer(c) { c.answer(stream || undefined); hear(c); }
