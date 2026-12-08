/* Transparent full-screen overlay that draws the Stranger Things effects over the Owlbear scene.
   World -> screen mapping is calibrated from OBR.viewport, so effects follow pan and zoom. */
import { SDK_URL, K, loadMap, unrle } from "./common.js";
import { CPOSE, cPaint, cvCols, cGet, setSpr, hh } from "./fxcore.js";

const cv = document.getElementById("fx"), fg = cv.getContext("2d"), banner = document.getElementById("banner");
let W = 0, H = 0, DPR = 1;
function resize() { DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
addEventListener("resize", resize); resize();

/* ---------- state ---------- */
let OBR = null, role = "PLAYER", FX = {}, MAP = null, MD = null, WATER = null;
const items = new Map();            // id -> {x,y,name}
const seen = {};                    // stamp key -> local time first seen
const VT = { s: 0, ox: 0, oy: 0, ok: false };
const local = (key, stamp) => { if (!stamp) return 0; const k = key + ":" + stamp; if (!(k in seen)) seen[k] = performance.now(); return seen[k]; };
const sx = (x) => x * VT.s + VT.ox, sy = (y) => y * VT.s + VT.oy;

async function calibrate() {
  try {
    const [a, b, sc] = await Promise.all([OBR.viewport.inverseTransformPoint({ x: 0, y: 0 }), OBR.viewport.inverseTransformPoint({ x: 1000, y: 1000 }), OBR.viewport.getScale()]);
    let s = (b.x - a.x) / 1000;
    if (Math.abs(s - sc) / sc < 0.05) { VT.s = s; VT.ox = a.x; VT.oy = a.y; }
    else { /* the call mapped screen->world: invert it */ const s2 = 1 / s; VT.s = s2; VT.ox = -a.x * s2; VT.oy = -a.y * s2; }
    VT.ok = VT.s > 0 && isFinite(VT.s);
  } catch (e) { VT.ok = false; }
}
async function loadItems(list) {
  items.clear();
  for (const it of list) items.set(it.id, { x: it.position.x, y: it.position.y, name: it.name || "", layer: it.layer });
}
async function onMeta(meta) {
  FX = meta[K.fx] || {};
  const m = meta[K.map] || null;
  if (JSON.stringify(m) !== JSON.stringify(MAP)) {
    MAP = m; MD = null; WATER = null;
    if (MAP && MAP.id) { MD = await loadMap(MAP.id); WATER = unrle(MD.water, MD.cols * MD.rows); }
  }
}
const cellOf = (x, y) => MAP ? [Math.floor((x - MAP.x) / MAP.G), Math.floor((y - MAP.y) / MAP.G)] : [-1, -1];
const wetAt = (x, y) => { if (!WATER) return false; const [c, r] = cellOf(x, y); return c >= 0 && r >= 0 && c < MD.cols && r < MD.rows && !!WATER[r * MD.cols + c]; };
const anchor = (a) => [sx(MAP.x + (a[0] + 0.5) * MAP.G), sy(MAP.y + (a[1] + 0.5) * MAP.G)];

/* ---------- Vecna curse (pixel sprite) ---------- */
function curseBlit(o, x, gy, Z, clipY) {
  const k = Math.max(1, Math.round(Z * 1.9 / 48 * 2) / 2);
  fg.imageSmoothingEnabled = false;
  if (clipY != null) { fg.save(); fg.beginPath(); fg.rect(0, 0, W, clipY); fg.clip(); }
  fg.drawImage(o.c, Math.round(x - 56 * k), Math.round(gy - 104 * k), Math.round(112 * k), Math.round(120 * k));
  if (clipY != null) fg.restore();
  fg.imageSmoothingEnabled = true;
  return k;
}
function ripple(x, y, Z, seed) {
  const T = performance.now() / 1000 + (seed % 7);
  for (let q = 0; q < 2; q++) { const u = (T * 0.3 + q / 2) % 1; fg.strokeStyle = `rgba(224,242,254,${0.45 * (1 - u)})`; fg.lineWidth = Math.max(1, Z * 0.05 * (1 - u)); fg.beginPath(); fg.ellipse(x, y, Z * (0.2 + u * 1.1), Z * (0.08 + u * 0.42), 0, 0, 7); fg.stroke(); }
}
let shakeUntil = 0, flashA = 0;
function drawCurse(T, Z) {
  const V = FX.v4; if (!V) return;
  for (const id of V.dead || []) {
    if (id === V.vic) continue; const it = items.get(id); if (!it) continue;
    const x = sx(it.x), gy = sy(it.y) + Z * 0.35;
    if (wetAt(it.x, it.y)) { ripple(x, gy, Z, id.length); continue; }
    const o = cGet("dead:" + id);
    if (o.key !== "dead|" + it.name) { o.key = "dead|" + it.name; setSpr(o); const C = cvCols({ id, name: it.name }, true); C.dead = 1; cPaint(Object.assign({}, CPOSE[5]), 0, 5, -1, false, C); }
    curseBlit(o, x, gy, Z);
  }
  if (!V.vic) return; const it = items.get(V.vic); if (!it) return;
  const now = performance.now(), cs = Math.max(1, Math.min(5, V.cs || 1)), el = (now - local("ct", V.ct)) / 1000, sv = V.sv ? (now - local("sv", V.sv)) / 1000 : -1;
  const A = CPOSE[Math.max(1, cs - 1)], B = CPOSE[cs], P = {};
  if (cs === 1) Object.assign(P, B);
  else if (cs === 4) { const sn = { aL: .25, eL: .25, lR: .65, kR: .65, aR: 1.05, eR: 1.05, lL: 1.45, kL: 1.45 }, u = Math.min(1, (Math.floor(el / .4) + 1) / 3); for (const k in B) P[k] = sn[k] != null ? (el >= sn[k] ? B[k] : A[k]) : A[k] + (B[k] - A[k]) * u; P.eye = el >= .25 ? 2 : A.eye; }
  else { const fr = cs === 5 ? [.25, .6, 1] : [.33, .7, 1], dur = cs === 5 ? .55 : 1.2, i = Math.min(2, Math.floor(el / dur * 3)), u = el >= dur ? 1 : fr[i]; for (const k in B) P[k] = A[k] + (B[k] - A[k]) * u; P.eye = u > .5 ? B.eye : A.eye; }
  if (sv >= 0) { const w = Math.min(4, Math.floor(sv / .5)) / 4, S0 = CPOSE[1]; for (const k in P) if (k !== "eye") P[k] = P[k] + (S0[k] - P[k]) * w; P.eye = w >= .75 ? 0 : P.eye; P.tr = 0; }
  const wet = wetAt(it.x, it.y); let sink = -1;
  if (wet && cs === 5 && sv < 0) { Object.assign(P, CPOSE[4]); const u = Math.min(1, el / .55); P.lift = CPOSE[4].lift * (1 - u * u); P.hair = 1 - u; P.rot = 0; sink = Math.max(0, Math.min(1, (el - .55) / 2.2)); }
  const live = sv < 0 && cs < 5, x = sx(it.x), gy = sy(it.y) + Z * 0.35;
  if (cs === 4 && sv < 0) for (const sn of [.25, .65, 1.05, 1.45]) { const d = el - sn; if (d >= 0 && d < .25) { flashA = Math.max(flashA, 1 - d / .25); if (d < .18) shakeUntil = now + 60; } }
  if (cs === 5 && sv < 0 && el > .5 && el < .9) shakeUntil = now + 60;
  const o = cGet("vic:" + V.vic), f = Math.floor(T * 7), key = f + "|" + cs + "|" + Math.floor(el * 7) + "|" + (sv >= 0 ? Math.floor(sv * 7) : -1) + "|" + live + "|" + it.name;
  if (o.key !== key) { o.key = key; setSpr(o); cPaint(P, f, cs, sv, live, Object.assign(cvCols({ id: V.vic, name: it.name }, cs >= 2 && sv < 0), { wet: wet ? 1 : 0 })); }
  if (sink < 0) curseBlit(o, x, gy, Z);
  else {
    if (sink < 1) { const k = Math.max(1, Math.round(Z * 1.9 / 48 * 2) / 2); fg.save(); fg.translate(0, sink * 50 * k); curseBlit(o, x, gy, Z, gy + Z * .05 - sink * 50 * k); fg.restore(); }
    if (el >= .55) { const u = Math.min(1, (el - .55) / 1.4); if (u < 1) { fg.strokeStyle = `rgba(224,242,254,${.8 * (1 - u)})`; fg.lineWidth = Math.max(1.5, Z * .09 * (1 - u)); for (const s2 of [1, .6]) { fg.beginPath(); fg.ellipse(x, gy, Z * (.3 + u * 1.8 * s2), Z * (.12 + u * .7 * s2), 0, 0, 7); fg.stroke(); } } if (sink >= 1) ripple(x, gy, Z, 7); }
  }
  /* lights flicker red around a live victim */
  if (live && cs >= 2) { const pu = .5 + .5 * Math.sin(T * 3); const g = fg.createRadialGradient(x, gy - Z, 0, x, gy - Z, Z * 4); g.addColorStop(0, `rgba(220,38,38,${.12 + .1 * pu})`); g.addColorStop(1, "rgba(127,29,29,0)"); fg.fillStyle = g; fg.fillRect(x - Z * 4, gy - Z * 5, Z * 8, Z * 8); }
}

/* ---------- tentacle ---------- */
function drawTentacle(T, Z) {
  const t = FX.tent; if (!t || !t.t) return; const to = items.get(t.to); if (!to) return;
  const now = performance.now(), age = (now - local("tent", t.t)) / 1000; if (age > 2.4) return;
  const tx = sx(to.x), ty = sy(to.y); let ax, ay;
  const fr = t.from && items.get(t.from);
  if (fr) { ax = sx(fr.x); ay = sy(fr.y); } else { const an = hh(t.t % 1000) * 6.283; ax = tx + Math.cos(an) * Z * 4; ay = ty + Math.sin(an) * Z * 3.2; }
  const L = Math.hypot(tx - ax, ty - ay); if (L < 2) return;
  const e = age < .35 ? 1 - Math.pow(1 - age / .35, 3) : age < 1.8 ? 1 : Math.max(0, 1 - (age - 1.8) / .5), rt = age >= 1.8;
  const ux = (tx - ax) / L, uy = (ty - ay) / L, nx = -uy, ny = ux, n = Math.max(8, Math.ceil(L * e / (Z * .14)));
  let lx = ax, ly = ay;
  for (let i = 0; i <= n; i++) {
    const s = i / n, d = s * L * e, wav = Math.sin(s * 7 - T * 5) * Z * .35 * Math.sin(Math.PI * s) * (rt ? .5 : 1), x = ax + ux * d + nx * wav, y = ay + uy * d + ny * wav, r = Z * (.42 - .3 * s);
    fg.fillStyle = "rgba(3,1,4,.16)"; fg.beginPath(); fg.arc(x + r * .3, y - r * .2, r * 1.7, 0, 7); fg.fill();
    fg.fillStyle = "rgba(4,1,5,.9)"; fg.beginPath(); fg.arc(x, y, Math.max(1.5, r), 0, 7); fg.fill();
    if (i % 4 === 0) { fg.fillStyle = "rgba(127,29,29,.5)"; fg.fillRect(x - 1, y - 1, 2, 2); } lx = x; ly = y;
  }
  fg.strokeStyle = "rgba(4,1,5,.85)"; fg.lineWidth = Math.max(1, Z * .07);
  for (let f = 0; f < 4; f++) { const a = Math.atan2(uy, ux) + (f - 1.5) * .55 + Math.sin(T * 6 + f) * .25; fg.beginPath(); fg.moveTo(lx, ly); fg.quadraticCurveTo(lx + Math.cos(a) * Z * .35, ly + Math.sin(a) * Z * .35, lx + Math.cos(a + .6) * Z * .6, ly + Math.sin(a + .6) * Z * .6); fg.stroke(); }
  if (age >= .33 && age < 2) { const u = (age - .33) / 1.6; fg.strokeStyle = `rgba(239,68,68,${.9 * (1 - u)})`; fg.lineWidth = Math.max(2, Z * .12 * (1 - u)); fg.beginPath(); fg.arc(tx, ty, Z * (.35 + u * .9), 0, 7); fg.stroke(); if (u < .25) flashA = Math.max(flashA, .7 * (1 - u * 4)); }
  if (age >= .33 && age < .75) shakeUntil = now + 60;
}

/* ---------- Mind Flayer smoke shadow ---------- */
const MFV = [];
function drawFlayer(T, Z, dt) {
  const M = FX.mf; if (!M || !M.on) return;
  const cx = sx(M.x), cy = sy(M.y); if (cx < -Z * 30 || cy < -Z * 30 || cx > W + Z * 30 || cy > H + Z * 40) return;
  const kk = Math.max(1, Math.min(6, M.k || 4)), k = kk / 6, prx = Z * 3, pry = Z * 2;
  const age = (performance.now() - local("mf", M.t)) / 1000, grow = Math.min(1, age / 1.6);
  const pul = .75 + .25 * Math.sin(T * 2.2), g0 = fg.createRadialGradient(cx, cy, 0, cx, cy, prx * 1.05);
  g0.addColorStop(0, `rgba(255,60,40,${.45 * pul * grow})`); g0.addColorStop(.45, `rgba(160,10,20,${.35 * pul * grow})`); g0.addColorStop(1, "rgba(40,0,6,0)");
  fg.fillStyle = g0; fg.beginPath(); fg.ellipse(cx, cy, prx, pry, 0, 0, 7); fg.fill();
  const Ht = Z * (3 + k * 13) * grow, base = cy, br = 1 + .03 * Math.sin(T * Math.PI * 2 / 3), sw = (x) => Math.sin(x * 2.6 + T * .6) * Z * .5 * x, pts = [];
  const puff = (x, y, r, a) => { fg.fillStyle = `rgba(3,1,4,${a})`; fg.beginPath(); fg.arc(x, y, Math.max(1, r), 0, 7); fg.fill(); };
  const bez = (p0, p1, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const limb = (p0, p1, p2, r0, r1, sd, n0) => { let last = p0; const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(n0, Math.ceil(len / (Z * .16))); r1 = Math.max(r1, Z * .16);
    for (let i = 0; i <= n; i++) { const t = i / n, q = bez(p0, p1, p2, t), j = Math.sin(T * 2.2 + i * .8 + sd) * Z * .18 * t, jy = Math.cos(T * 1.9 + i * .7 + sd) * Z * .14 * t, x = q[0] + j, y = q[1] + jy, r = (r0 + (r1 - r0) * t) * br; if (i % 2 === 0) puff(x + r * .4, y - r * .2, r * 1.6, .12); puff(x, y, r, .8); if (i % 5 === 0) pts.push([x, y]); last = [x, y]; }
    for (let f = 0; f < 3; f++) { const a0 = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) + (f - 1) * .6 + Math.sin(T * 3 + f + sd) * .35; fg.strokeStyle = "rgba(3,1,4,.8)"; fg.lineWidth = Math.max(1, Z * .07); fg.beginPath(); fg.moveTo(last[0], last[1]); fg.quadraticCurveTo(last[0] + Math.cos(a0) * Z * .6, last[1] + Math.sin(a0) * Z * .6, last[0] + Math.cos(a0 + .5) * Z * 1.1, last[1] + Math.sin(a0 + .5) * Z * 1.1); fg.stroke(); } };
  if (Ht < Z) return;
  const spineAt = (t) => [cx + sw(t), base - Ht * t];
  const legs = kk >= 4 ? 6 : 4;
  for (let i = 0; i < legs; i++) { const side = i % 2 ? 1 : -1, j = i >> 1, hp = spineAt(.32 + j * .06), ex = cx + side * prx * (.55 + j * .22), ey = cy + pry * (j === 0 ? -.55 : j === 1 ? .15 : .75) + Math.sin(T * (.7 + i * .2) + i) * Z * .2;
    limb(hp, [hp[0] + side * Ht * (.35 + j * .06), hp[1] - Ht * (.22 + .05 * Math.sin(T * (.9 + j * .3) + i))], [ex, ey], Z * (.42 + k * .2), Z * .14, i * 1.7, 16); }
  for (let i = 0; i <= 26; i++) { const t = i / 26, p = spineAt(t), r = Z * (t < .15 ? 1.5 - t * 4.5 : t < .7 ? .82 - (t - .15) * .4 : .6 + (t - .7) * .9) * (.75 + k * .35) * br; puff(p[0] + Math.sin(T * 1.3 + i) * Z * .12, p[1], r * 1.45, .2); puff(p[0], p[1], r, .92); if (i % 2 === 0) pts.push(p); }
  for (let q = 0; q < 4; q++) { const p = spineAt(.5 + q * .07); for (const side of [-1, 1]) limb(p, [p[0] + side * Z * 1.2, p[1] - Z * .3], [p[0] + side * Z * (1.6 + q * .15), p[1] + Z * (.8 + q * .1)], Z * .22, Z * .08, q * 3 + side, 6); }
  const arms = 5 + (kk >= 3 ? 2 : 0);
  for (let i = 0; i < arms; i++) { const u = i / (arms - 1) - .5, hp = spineAt(.82 + Math.abs(u) * .12), reach = Ht * (.38 + Math.abs(u) * .55);
    const ex = hp[0] + u * 2 * reach + Math.sin(T * (.6 + i * .17) + i) * Z * .8, ey = hp[1] + Ht * (.05 + Math.abs(u) * .35) + Math.cos(T * (.5 + i * .2) + i) * Z * .6;
    limb(hp, [hp[0] + u * reach * .9, hp[1] - Ht * (.3 + .08 * Math.sin(T * .8 + i))], [ex, ey], Z * (.36 + k * .14), Z * .1, i * 2.3 + .5, 18); }
  fg.save(); fg.globalCompositeOperation = "lighter"; const gl = .5 + .5 * Math.sin(T * 1.7);
  for (const [p, rr, aa] of [[spineAt(.6), Z * 1.8, .16], [spineAt(.85), Z * 1.4, .1], [spineAt(.35), Z * 1.2, .08]]) { const g2 = fg.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr); g2.addColorStop(0, `rgba(200,20,30,${aa * (.6 + .4 * gl)})`); g2.addColorStop(1, "rgba(120,0,10,0)"); fg.fillStyle = g2; fg.fillRect(p[0] - rr, p[1] - rr, rr * 2, rr * 2); }
  fg.restore();
  for (let q = 0; q < 4 && pts.length; q++) { const p = pts[(Math.random() * pts.length) | 0]; MFV.push({ x: (p[0] - VT.ox) / VT.s, y: (p[1] - VT.oy) / VT.s, vx: (Math.random() - .5) * .6, vy: -.5 - Math.random() * .9, r: .25 + Math.random() * .35, l: 0 }); }
  const G = MAP ? MAP.G : 150;
  for (let i = MFV.length - 1; i >= 0; i--) { const q = MFV[i]; q.l += dt * .45; q.x += q.vx * dt * G; q.y += q.vy * dt * G; q.r += dt * .35; if (q.l >= 1) { MFV.splice(i, 1); continue; } fg.fillStyle = `rgba(5,2,6,${.42 * (1 - q.l)})`; fg.beginPath(); fg.arc(sx(q.x), sy(q.y), q.r * Z, 0, 7); fg.fill(); }
  if (MFV.length > 220) MFV.splice(0, MFV.length - 220);
}

/* ---------- storm, flicker, flash, Session 4 bits ---------- */
function drawStorm(T, Z) {
  if (!FX.storm) return; const per = 2.5, kk = Math.floor(T / per), o = hh(kk), u = T - kk * per - o;
  const b = u < 0 ? 0 : u < .06 ? u / .06 : u < .14 ? 1 : Math.max(0, 1 - (u - .14) / .4); if (b < .02) return;
  fg.fillStyle = `rgba(220,38,38,${.10 * b})`; fg.fillRect(0, 0, W, H);
  let x = W * (.15 + hh(kk * 3) * .7), y = -10; const ty = H * (.25 + hh(kk * 7) * .5);
  fg.strokeStyle = `rgba(255,190,190,${.85 * b})`; fg.lineWidth = Math.max(1.5, Z * .09); fg.shadowColor = "#ff3030"; fg.shadowBlur = 18; fg.beginPath(); fg.moveTo(x, y);
  for (let q = 0; q < 9 && y < ty; q++) { x += (hh(q * 13 + kk) - .5) * Z * 2.2; y += (ty + 10) / 8; fg.lineTo(x, y); } fg.stroke(); fg.shadowBlur = 0;
}
function drawFlicker(T) {
  if (!FX.flick) return; const s = Math.floor(T * 9), r = hh(s);
  if (r > .78) { fg.fillStyle = `rgba(0,0,0,${.25 + .4 * hh(s * 3)})`; fg.fillRect(0, 0, W, H); }
  else if (r < .06) { fg.fillStyle = "rgba(127,29,29,.12)"; fg.fillRect(0, 0, W, H); }
}
function drawLake(T, Z) {
  if (!FX.lake || !MD || !MD.s4 || !MD.s4.lake) return; const L = MD.s4.lake, [x, y] = anchor(L.glow); if (x < -Z * 6 || y < -Z * 6 || x > W + Z * 6 || y > H + Z * 6) return;
  const pu = .5 + .5 * Math.sin(T * 1.8), g0 = fg.createRadialGradient(x, y, 0, x, y, Z * 2.4);
  g0.addColorStop(0, `rgba(239,68,68,${.32 + .22 * pu})`); g0.addColorStop(.55, `rgba(185,28,28,${.16 + .1 * pu})`); g0.addColorStop(1, "rgba(127,29,29,0)");
  fg.fillStyle = g0; fg.beginPath(); fg.ellipse(x, y, Z * 2.4, Z * 1.9, 0, 0, 7); fg.fill(); fg.lineCap = "round";
  for (let q = 0; q < 4; q++) { const a0 = -T * (1.2 + q * .25) + q * 1.6, rr = Z * (.35 + q * .32); fg.strokeStyle = `rgba(${q % 2 ? "254,202,202" : "186,230,253"},${.45 - q * .07})`; fg.lineWidth = Math.max(1, Z * .06); fg.beginPath(); fg.ellipse(x, y, rr, rr * .75, 0, a0, a0 + 3.4); fg.stroke(); }
  for (let q = 0; q < 9; q++) { const ph = (T * .7 + q * .37) % 1, bx = x + Math.sin(q * 2.3) * Z * 1.1, by = y + Math.cos(q * 1.7) * Z * .8 - ph * Z * .25; fg.strokeStyle = `rgba(224,242,254,${.7 * (1 - ph)})`; fg.lineWidth = 1; fg.beginPath(); fg.arc(bx, by, Math.max(1.2, Z * (.04 + ph * .07)), 0, 7); fg.stroke(); }
  const [a0, b0, a1, b1] = L.area, span = a1 - a0 + 8;
  for (let i = 0; i < 11; i++) { const fx = a0 - 4 + ((i * 7.3 + T * (.18 + (i % 3) * .06)) % span), fy = b0 + 1 + ((i * 5.7) % (b1 - b0 - 1)), [mx, my] = anchor([fx, fy]); const gm = fg.createRadialGradient(mx, my, 0, mx, my, Z * 3.2); gm.addColorStop(0, "rgba(226,232,240,.14)"); gm.addColorStop(1, "rgba(226,232,240,0)"); fg.fillStyle = gm; fg.beginPath(); fg.ellipse(mx, my + Math.sin(T * .4 + i) * Z * .3, Z * 3.2, Z * 1.25, 0, 0, 7); fg.fill(); }
}
function drawDebris(T, Z) {
  if (!MD || !MD.s4 || !MD.s4.deb) return; const now = performance.now();
  MD.s4.deb.forEach((a, i) => {
    const [x, y] = anchor(a), st = FX.deb && FX.deb[i], age = st ? (now - local("deb" + i, st)) / 1000 : 99;
    if ((FX.round || 0) > 0 && age > 3) { const p = .5 + .5 * Math.sin(T * 3 + i); fg.strokeStyle = `rgba(239,68,68,${.25 + .35 * p})`; fg.lineWidth = Math.max(1.5, Z * .08); fg.setLineDash([Z * .25, Z * .18]); fg.beginPath(); fg.arc(x, y, Z * 1.5, 0, 7); fg.stroke(); fg.setLineDash([]); }
    if (age < 3) {
      for (let q = 0; q < 10; q++) { const t0 = q * .08, u = Math.max(0, Math.min(1, (age - t0) / .5)); if (u <= 0) continue; const rx = x + (hh(q + i * 7) - .5) * Z * 2.4, ry = y + (hh(q * 3 + i) - .5) * Z * 2.4 - (1 - u) * Z * 6, s = Z * (.25 + hh(q * 5) * .3);
        fg.fillStyle = `rgba(68,64,60,${u < 1 ? 1 : Math.max(0, 1 - (age - t0 - .5) / 2)})`; fg.fillRect(rx - s / 2, ry - s / 2, s, s); }
      if (age > .5 && age < 1.6) { const u = (age - .5) / 1.1; fg.fillStyle = `rgba(214,211,209,${.35 * (1 - u)})`; fg.beginPath(); fg.ellipse(x, y, Z * (1 + u * 2), Z * (.6 + u * 1.2), 0, 0, 7); fg.fill(); }
      if (age > .45 && age < .75) shakeUntil = now + 60;
    }
  });
}
function drawDoors(Z) {
  if (role !== "GM" || !MD) return;
  for (const d of MD.doors) { const x = sx(MAP.x + (d[0] + .5) * MAP.G), y = sy(MAP.y + (d[1] + .5) * MAP.G); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue; fg.fillStyle = "rgba(250,204,21,.35)"; fg.beginPath(); fg.arc(x, y, Math.max(2, Z * .12), 0, 7); fg.fill(); }
}

/* ---------- main loop ---------- */
let last = performance.now(), lastCal = 0, lastFlash = 0, camShake = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - last) / 1000); last = t; const T = t / 1000;
  if (t - lastCal > 70 && OBR) { lastCal = t; calibrate(); }
  fg.setTransform(DPR, 0, 0, DPR, 0, 0); fg.clearRect(0, 0, W, H);
  if (!VT.ok) return;
  const Z = (MAP ? MAP.G : 150) * VT.s;
  if (FX.flash && FX.flash !== lastFlash) { const lt = local("flash", FX.flash); const a = (performance.now() - lt) / 1000; if (a < .6) { flashA = Math.max(flashA, 1 - a / .6); if (a < .3) shakeUntil = performance.now() + 60; } else lastFlash = FX.flash; }
  const shaking = performance.now() < shakeUntil;
  fg.save(); if (shaking) fg.translate((Math.random() - .5) * Z * .3, (Math.random() - .5) * Z * .3);
  if (MD) { drawLake(T, Z); drawDebris(T, Z); drawDoors(Z); }
  drawFlayer(T, Z, dt); drawCurse(T, Z); drawTentacle(T, Z);
  fg.restore();
  drawStorm(T, Z); drawFlicker(T);
  if (flashA > 0) { fg.fillStyle = `rgba(220,38,38,${.35 * Math.ceil(flashA * 3) / 3})`; fg.fillRect(0, 0, W, H); flashA = Math.max(0, flashA - dt * 3); }
  if (shaking && t - camShake > 90 && OBR) { camShake = t; camJolt(); }
  const r = FX.round || 0; banner.style.display = MAP && MAP.id === "hv00" && r > 0 ? "block" : "none"; if (r > 0) banner.textContent = `🌀 รอบหนี ${r} / 4`;
}
async function camJolt() {
  try { const [p, s] = await Promise.all([OBR.viewport.getPosition(), OBR.viewport.getScale()]); const d = 6; await OBR.viewport.animateTo({ position: { x: p.x + (Math.random() - .5) * d, y: p.y + (Math.random() - .5) * d }, scale: s }); } catch (e) {}
}

const mod = await import(SDK_URL); OBR = mod.default;
OBR.onReady(async () => {
  role = await OBR.player.getRole();
  const start = async () => { await onMeta(await OBR.scene.getMetadata()); await loadItems(await OBR.scene.items.getItems()); };
  if (await OBR.scene.isReady()) await start();
  OBR.scene.onReadyChange((r) => r && start());
  OBR.scene.onMetadataChange((m) => onMeta(m));
  OBR.scene.items.onChange((list) => loadItems(list));
  OBR.player.onChange((p) => { role = p.role; });
  requestAnimationFrame(frame);
});
