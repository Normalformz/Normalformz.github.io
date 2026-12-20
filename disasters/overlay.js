import OBR from "@owlbear-rodeo/sdk";
import { STATE, alive, rng, inPoly, bbox } from "./shared.js?v=1.1.0";

// หน้าต่างเต็มจอโปร่งใส วาดภัยพิบัติด้วย canvas 2D · ของในโซนอยู่ในพิกัดฉาก (ติดแผนที่เวลาเลื่อน/ซูม)
// ของทั้งแผนที่ (ฝน ลม สะเก็ด ฯลฯ) อยู่ในพิกัดจอ
const cv = document.createElement("canvas"); document.body.appendChild(cv);
let ctx = cv.getContext("2d");
let W = 0, H = 0, DPR = 1;
function resize() { DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
addEventListener("resize", resize); resize();
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---------- สไปรต์แสงฟุ้ง (สร้างครั้งเดียว) ----------
function sprite(stops, size = 64) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size); return c;
}
const SP = {
  flame: sprite([[0, "rgba(255,250,210,1)"], [0.25, "rgba(255,190,60,0.95)"], [0.55, "rgba(255,90,20,0.55)"], [1, "rgba(200,30,0,0)"]]),
  flameRed: sprite([[0, "rgba(255,170,60,0.9)"], [0.5, "rgba(220,50,10,0.45)"], [1, "rgba(120,10,0,0)"]]),
  ember: sprite([[0, "rgba(255,255,220,1)"], [0.4, "rgba(255,170,40,0.8)"], [1, "rgba(255,80,0,0)"]], 32),
  smoke: sprite([[0, "rgba(40,34,30,0.55)"], [0.6, "rgba(40,34,30,0.25)"], [1, "rgba(40,34,30,0)"]]),
  dust: sprite([[0, "rgba(170,150,120,0.55)"], [0.6, "rgba(150,130,100,0.25)"], [1, "rgba(150,130,100,0)"]]),
  foam: sprite([[0, "rgba(230,250,255,0.9)"], [0.5, "rgba(170,220,255,0.35)"], [1, "rgba(150,210,255,0)"]], 32),
  glowO: sprite([[0, "rgba(255,120,30,0.5)"], [1, "rgba(255,60,0,0)"]], 128),
};
// ---------- มุมมอง (พิกัดฉาก → จอ) ----------
const view = { x: 0, y: 0, s: 1 };
let dpi = 150, effects = [], shakeBase = null;
const toS = (p) => ({ x: p.x * view.s + view.x, y: p.y * view.s + view.y });
const toW = (p) => ({ x: (p.x - view.x) / view.s, y: (p.y - view.y) / view.s });
async function pollView() {
  try { const [p, s] = await Promise.all([OBR.viewport.getPosition(), OBR.viewport.getScale()]); if (!shakeBase) { view.x = p.x; view.y = p.y; } view.s = s; } catch { /* ignore */ }
  setTimeout(pollView, 33);
}
function zonePath(z) { ctx.beginPath(); z.pts.forEach((p, i) => { const q = toS(p); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.closePath(); }
function randIn(z) { const b = z.bb || (z.bb = bbox(z.pts)); for (let i = 0; i < 12; i++) { const p = { x: b.x0 + Math.random() * b.w, y: b.y0 + Math.random() * b.h }; if (inPoly(p, z.pts)) return p; } return null; }
function screenWorldBox() { const a = toW({ x: 0, y: 0 }), b = toW({ x: W, y: H }); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, w: b.x - a.x, h: b.y - a.y }; }
const sysById = new Map();
function draw(img, x, y, size, alpha, rot) {
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore(); }
  else ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}
// ระดับความแรงตามเวลา (ค่อยๆ มา ค่อยๆ หาย)
function env(e, now) { const t = (now - e.t0) / 1000; const inK = Math.min(1, t / 1.2); const outK = e.dur ? Math.min(1, Math.max(0, (e.dur - t) / 1.5)) : 1; return inK * outK; }

// =============== 🔥 ไฟไหม้ ===============
function fireSys(e) {
  const P = [], sm = [], em = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, cell = dpi;
      if (e.zone) {
        const b = e.zone.bb || (e.zone.bb = bbox(e.zone.pts));
        const area = Math.max(1, (b.w * b.h) / (cell * cell));
        const rate = Math.min(500, 14 * area * L) * k;
        for (let n = rate * dt; n > 0; n--) {
          if (Math.random() > n) break;
          const p = randIn(e.zone); if (!p) continue;
          P.push({ x: p.x, y: p.y, vx: rand(-0.08, 0.08) * cell, vy: -rand(0.5, 1.1) * cell, life: 0, ttl: rand(0.5, 1.0), sz: rand(0.35, 0.7) * cell * (0.8 + 0.15 * L) });
          if (Math.random() < 0.12) sm.push({ x: p.x, y: p.y - 0.3 * cell, vx: rand(-0.1, 0.1) * cell, vy: -rand(0.25, 0.5) * cell, life: 0, ttl: rand(2, 3.5), sz: rand(0.6, 1.0) * cell });
          if (Math.random() < 0.2) em.push({ x: p.x, y: p.y, vx: rand(-0.4, 0.4) * cell, vy: -rand(0.6, 1.5) * cell, life: 0, ttl: rand(1, 2), ph: rand(0, TAU) });
        }
        // พื้นไหม้เกรียม + แสงส้มเต้น
        ctx.save(); zonePath(e.zone);
        ctx.globalAlpha = 0.28 * k; ctx.fillStyle = "#1a0b04"; ctx.fill();
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = (0.14 + 0.05 * Math.sin(now / 90) + 0.03 * Math.sin(now / 37)) * k * (0.7 + 0.15 * L); ctx.fillStyle = "#ff5a10"; ctx.fill();
        ctx.restore();
      } else {
        // ทั้งแผนที่: ขอบจอแดงเต้น + สะเก็ดไฟ/เถ้าลอยทั่วจอ
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, "rgba(255,80,10,0)"); g.addColorStop(1, `rgba(255,60,0,${(0.28 + 0.06 * Math.sin(now / 120)) * k * (0.6 + 0.2 * L)})`);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const sb = screenWorldBox();
        for (let n = 40 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; em.push({ x: sb.x0 + Math.random() * sb.w, y: sb.y1 + 0.2 * dpi, vx: rand(-0.4, 0.4) * dpi, vy: -rand(0.8, 2) * dpi, life: 0, ttl: rand(2, 4), ph: rand(0, TAU) }); }
        for (let n = 6 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; sm.push({ x: sb.x0 + Math.random() * sb.w, y: sb.y1, vx: rand(-0.2, 0.2) * dpi, vy: -rand(0.3, 0.6) * dpi, life: 0, ttl: rand(3, 5), sz: rand(2, 3.5) * dpi }); }
      }
      ctx.globalCompositeOperation = "source-over";
      step(sm, dt, (p, f) => { const q = toS(p); draw(SP.smoke, q.x, q.y, p.sz * view.s * (1 + f), Math.sin(Math.PI * f) * 0.7); });
      ctx.globalCompositeOperation = "lighter";
      // เปลวไฟเป็นลิ้นไฟยืดขึ้น (กว้าง : สูง = 1 : 1.9)
      step(P, dt, (p, f) => {
        p.vx *= 0.98; const q = toS(p), w = p.sz * view.s * (1 - f * 0.6) * 0.75, h = w * 1.9;
        ctx.globalAlpha = Math.max(0, (1 - f) * 0.9); ctx.drawImage(f < 0.45 ? SP.flame : SP.flameRed, q.x - w / 2, q.y - h * 0.75, w, h);
      });
      step(em, dt, (p, f) => { p.vx += Math.sin(now / 300 + p.ph) * dpi * 0.6 * dt; const q = toS(p); draw(SP.ember, q.x, q.y, 0.09 * dpi * view.s, (1 - f)); });
      ctx.globalCompositeOperation = "source-over";
    },
  };
}
function step(arr, dt, fn) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i]; p.life += dt;
    if (p.life >= p.ttl) { arr[i] = arr[arr.length - 1]; arr.pop(); continue; }
    p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; if (p.g) p.vy += p.g * dt;
    fn(p, p.life / p.ttl);
  }
  if (arr.length > 2500) arr.splice(0, arr.length - 2500);
}
// =============== 🌋 แผ่นดินไหว (พื้นสั่นอย่างเดียว ไม่มีรอยร้าว) ===============
function quakeSys(e) {
  return {
    tick(dt, now) {
      const t = (now - e.t0) / 1000, k = env(e, now);
      // แรงสั่นเป็นระลอก: สั่นหลัก + กระตุกแรงเป็นช่วง ๆ
      const wave = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.3)) + (Math.sin(t * 0.9) > 0.92 ? 0.6 : 0);
      shake(k * wave * e.level * 3.4);
    },
  };
}
// สั่นจอจริง (เลื่อนกล้องไปมาเล็กน้อย แล้วคืนตำแหน่งเดิม)
let shakeAmt = 0, shakeTimer = null;
function shake(a) { shakeAmt = Math.max(shakeAmt, a); }
async function shakeLoop() {
  try {
    if (shakeAmt > 0.3) {
      if (!shakeBase) shakeBase = { x: view.x, y: view.y };
      const a = shakeAmt; shakeAmt = 0;
      const pos = { x: shakeBase.x + rand(-a, a), y: shakeBase.y + rand(-a, a) };
      view.x = pos.x; view.y = pos.y; // ให้รอยแตก/หินขยับไปพร้อมแผนที่
      await OBR.viewport.setPosition(pos);
    } else if (shakeBase) { const b = shakeBase; shakeBase = null; shakeAmt = 0; view.x = b.x; view.y = b.y; await OBR.viewport.setPosition(b); }
    else shakeAmt = 0;
  } catch { /* ignore */ }
  shakeTimer = setTimeout(shakeLoop, 45);
}
// =============== 🌪️ ลมแรง / พายุ ===============
function stormSys(e) {
  const rain = [], wind = [], leaves = [];
  let nextBolt = 0, bolt = null;
  const R = rng(e.seed);
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      // ท้องฟ้ามืด
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = (0.12 + 0.07 * L) * k; ctx.fillStyle = "#0b1220"; ctx.fillRect(0, 0, W, H);
      const span = Math.max(W, H);
      // ฝนเฉียงตามลม (พิกัดจอ)
      for (let n = 160 * L * k * dt * 6; n > 0; n--) { if (Math.random() > n) break; rain.push({ x: rand(-span * 0.2, W + span * 0.2), y: rand(-60, H), life: 0, ttl: rand(0.25, 0.45), len: rand(14, 26) }); }
      ctx.strokeStyle = "rgba(190,210,235,0.55)"; ctx.lineWidth = 1.2; ctx.globalAlpha = k;
      ctx.beginPath();
      const vx = ca * 500 * (0.4 + 0.3 * L), vy = 900;
      for (let i = rain.length - 1; i >= 0; i--) { const p = rain[i]; p.life += dt; if (p.life > p.ttl) { rain[i] = rain[rain.length - 1]; rain.pop(); continue; } p.x += vx * dt; p.y += vy * dt; const m = Math.hypot(vx, vy); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - (vx / m) * p.len, p.y - (vy / m) * p.len); }
      ctx.stroke();
      // เส้นลมยาว
      for (let n = 10 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; wind.push({ x: ca > 0 ? -200 : W + 200, y: rand(0, H), life: 0, ttl: rand(0.8, 1.4), len: rand(120, 260), ph: rand(0, TAU) }); }
      ctx.strokeStyle = "rgba(235,240,250,0.35)"; ctx.lineWidth = 2;
      for (let i = wind.length - 1; i >= 0; i--) {
        const p = wind[i]; p.life += dt; if (p.life > p.ttl) { wind[i] = wind[wind.length - 1]; wind.pop(); continue; }
        const sp = 900 * (0.5 + 0.25 * L); p.x += ca * sp * dt; p.y += sa * sp * dt;
        const f = p.life / p.ttl; ctx.globalAlpha = Math.sin(Math.PI * f) * k;
        ctx.beginPath(); for (let s = 0; s <= 8; s++) { const u = s / 8, x = p.x - ca * p.len * u - sa * Math.sin(u * 6 + p.ph) * 6, y = p.y - sa * p.len * u + ca * Math.sin(u * 6 + p.ph) * 6; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      }
      // ใบไม้/เศษปลิว
      for (let n = 6 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; leaves.push({ x: ca > 0 ? -20 : W + 20, y: rand(0, H), life: 0, ttl: rand(1.5, 3), rot: rand(0, TAU), vr: rand(-8, 8), c: Math.random() < 0.6 ? "#6b7f2e" : "#8a6a2e" }); }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const p = leaves[i]; p.life += dt; if (p.life > p.ttl) { leaves[i] = leaves[leaves.length - 1]; leaves.pop(); continue; }
        const sp = 600 * (0.5 + 0.25 * L); p.x += ca * sp * dt; p.y += (sa * sp + Math.sin(p.life * 5) * 80) * dt; p.rot += p.vr * dt;
        ctx.globalAlpha = k; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-5, -2.5, 10, 5); ctx.restore();
      }
      // ฟ้าแลบ (ทุกเครื่องตรงกันโดยประมาณ: ใช้ช่วงเวลา + seed)
      const t = (now - e.t0) / 1000;
      if (!nextBolt) nextBolt = 3 + R() * 6;
      if (t > nextBolt && L >= 2) { bolt = { t, x: rand(W * 0.1, W * 0.9) }; nextBolt = t + (L === 3 ? 4 : 7) + R() * 6; }
      if (bolt) {
        const bt = t - bolt.t;
        if (bt > 0.6) bolt = null;
        else {
          const fl = bt < 0.08 ? 1 : bt < 0.16 ? 0.3 : bt < 0.24 ? 0.8 : Math.max(0, 1 - bt / 0.6) * 0.5;
          ctx.globalAlpha = 0.45 * fl * k; ctx.fillStyle = "#e8f0ff"; ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = fl * k; ctx.strokeStyle = "#f4f8ff"; ctx.lineWidth = 3; ctx.shadowColor = "#9fc2ff"; ctx.shadowBlur = 18;
          const B = rng(Math.floor(bolt.t * 1000)); ctx.beginPath(); let x = bolt.x, y = -10; ctx.moveTo(x, y);
          while (y < H * (0.5 + B() * 0.4)) { x += (B() - 0.5) * 70; y += 30 + B() * 40; ctx.lineTo(x, y); }
          ctx.stroke(); ctx.shadowBlur = 0;
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}
// =============== 🌊 น้ำท่วม ===============
function floodSys(e) {
  const foam = [], rip = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, t = now / 1000, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      const deep = 0.3 + 0.12 * L;
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, `rgba(30,90,140,${deep * k})`); g.addColorStop(0.5, `rgba(40,110,160,${(deep + 0.06) * k})`); g.addColorStop(1, `rgba(25,80,130,${deep * k})`);
      ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = g;
      if (e.zone) { zonePath(e.zone); ctx.fill(); } else { ctx.fillRect(0, 0, W, H); }
      // ลายคลื่นไหลตามทิศ
      ctx.strokeStyle = "rgba(200,235,255,0.35)"; ctx.lineWidth = 1.6; ctx.globalAlpha = k;
      const gap = Math.max(18, 0.45 * dpi * view.s), off = ((t * 40 * (0.5 + 0.4 * L)) % gap);
      const D = Math.hypot(W, H);
      for (let d = -D; d < D; d += gap) {
        ctx.beginPath();
        for (let s = -D; s <= D; s += 24) {
          const w = Math.sin(s / 40 + t * 2 + d / 30) * 5;
          const px = W / 2 + ca * (d + off + w) - sa * s, py = H / 2 + sa * (d + off + w) + ca * s;
          s === -D ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // ฟองน้ำลอย + วงกระเพื่อม
      for (let n = 25 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) foam.push({ x: p.x, y: p.y, vx: ca * 0.5 * dpi * L, vy: sa * 0.5 * dpi * L, life: 0, ttl: rand(1.5, 3), sz: rand(0.1, 0.25) * dpi }); }
      ctx.globalCompositeOperation = "lighter";
      step(foam, dt, (p, f) => { const q = toS(p); draw(SP.foam, q.x, q.y, p.sz * view.s, Math.sin(Math.PI * f) * 0.7); });
      ctx.globalCompositeOperation = "source-over";
      for (let n = 3 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) rip.push({ x: p.x, y: p.y, life: 0, ttl: 1.6 }); }
      ctx.strokeStyle = "rgba(220,245,255,0.6)"; ctx.lineWidth = 1.2;
      step(rip, dt, (p, f) => { const q = toS(p); ctx.globalAlpha = (1 - f) * 0.7 * k; ctx.beginPath(); ctx.ellipse(q.x, q.y, (0.1 + 0.6 * f) * dpi * view.s, (0.06 + 0.35 * f) * dpi * view.s, 0, 0, TAU); ctx.stroke(); });
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== 🪨 ถ้ำถล่ม หินตก (หิน 3 มิติ) ===============
// หินแต่ละก้อน = ทรงยี่สิบหน้าแบ่งย่อย 1 ครั้ง (42 จุด 80 หน้า) ดันจุดเข้าออกแบบสุ่ม + บีบแบน
// วาดแบบ 3 มิติจริงด้วย canvas 2D: หมุน → ฉาย → เรียงหน้าไกล-ใกล้ → แรเงาตามแสงจากซ้ายบน (Lambert + แสงรอบข้าง)
const ROCK_GEOS = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
  const F0 = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const geos = [];
  for (let g = 0; g < 8; g++) {
    const V = base.map((v) => v.slice()), F = [], mid = new Map();
    const m = (a, b) => { const key = a < b ? a + "_" + b : b + "_" + a; if (mid.has(key)) return mid.get(key); const v = [0, 1, 2].map((i) => (V[a][i] + V[b][i]) / 2); const l = Math.hypot(...v); V.push(v.map((x) => x / l)); mid.set(key, V.length - 1); return V.length - 1; };
    for (const [a, b, c] of F0) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); F.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    const R = rng(1000 + g * 77);
    const sx = 0.85 + R() * 0.35, sy = 0.75 + R() * 0.35, sz = 0.5 + R() * 0.25;       // ก้อนแบน ๆ ไม่กลมเป๊ะ
    const cut = [[R() - 0.5, R() - 0.5, R() - 0.5], [R() - 0.5, R() - 0.5, R() - 0.5]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
    const P = V.map((v) => {
      let r = 0.82 + R() * 0.3;
      for (const c of cut) { const d = v[0] * c[0] + v[1] * c[1] + v[2] * c[2]; if (d > 0.55) r *= 0.82 + (1 - d) * 0.3; } // ด้านที่แตกเป็นระนาบ
      return [v[0] * r * sx, v[1] * r * sy, v[2] * r * sz];
    });
    const tone = F.map(() => 0.9 + R() * 0.2);
    geos.push({ P, F, tone, hue: R() });
  }
  return geos;
})();
const LIGHT = (() => { const v = [-0.45, -0.6, 0.66]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
function rot3(p, rx, ry, rz) {
  let [x, y, z] = p;
  let c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rz); s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}
// วาดหิน 3 มิติที่ (x, y) จอ ขนาดรัศมี r px
function drawRock3D(g, x, y, r, rx, ry, rz, alpha = 1, dust = 0) {
  const geo = ROCK_GEOS[g % ROCK_GEOS.length];
  const Q = geo.P.map((p) => rot3(p, rx, ry, rz));
  const faces = [];
  for (let i = 0; i < geo.F.length; i++) {
    const [a, b, c] = geo.F[i], A = Q[a], B = Q[b], C = Q[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    if (nz <= 0) continue;                                                  // หันหลังให้กล้อง
    faces.push({ i, z: A[2] + B[2] + C[2], A, B, C, lit: Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) });
  }
  faces.sort((p, q) => p.z - q.z);
  ctx.globalAlpha = alpha;
  const warm = geo.hue;                                                     // บางก้อนออกน้ำตาล บางก้อนออกเทา
  for (const f of faces) {
    const k = (0.28 + 0.78 * f.lit) * geo.tone[f.i];
    const rC = Math.min(255, (92 + 26 * warm) * k + dust * 40), gC = Math.min(255, (84 + 14 * warm) * k + dust * 34), bC = Math.min(255, (76 - 6 * warm) * k + dust * 26);
    const col = `rgb(${rC | 0},${gC | 0},${bC | 0})`;
    ctx.beginPath(); ctx.moveTo(x + f.A[0] * r, y + f.A[1] * r); ctx.lineTo(x + f.B[0] * r, y + f.B[1] * r); ctx.lineTo(x + f.C[0] * r, y + f.C[1] * r); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke();
  }
}
// กองหินที่ตกแล้ว: วาดลง canvas เล็กครั้งเดียว (ไม่หมุนแล้ว) แล้วแปะตามมุมมอง
function rockSprite(g, rx, ry, rz) {
  const S = 96, c = document.createElement("canvas"); c.width = c.height = S;
  const g2 = c.getContext("2d");
  const sh = g2.createRadialGradient(S / 2 + 4, S / 2 + 8, 0, S / 2 + 4, S / 2 + 8, S * 0.42);
  sh.addColorStop(0, "rgba(0,0,0,0.55)"); sh.addColorStop(1, "rgba(0,0,0,0)"); g2.fillStyle = sh; g2.fillRect(0, 0, S, S);
  const prev = ctx; ctx = g2; drawRock3D(g, S / 2, S / 2, S * 0.34, rx, ry, rz, 1, 0.25); ctx = prev;
  return c;
}
function rocksSys(e) {
  const falling = [], dust = [], bits = [], rubble = [];
  let haze = 0;
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level;
      haze += ((0.12 + 0.07 * L) * k - haze) * Math.min(1, dt * 2);
      for (let n = (1.2 + 1.4 * L) * k * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const p = e.zone ? randIn(e.zone) : toW({ x: rand(W * 0.05, W * 0.95), y: rand(H * 0.05, H * 0.95) });
        if (!p) continue;
        const r = rand(0.16, 0.3 + 0.1 * L) * dpi;
        falling.push({ x: p.x, y: p.y, r, life: 0, ttl: rand(0.55, 0.85), g: Math.floor(Math.random() * 8), rx: rand(0, TAU), ry: rand(0, TAU), rz: rand(0, TAU), vr: [rand(-6, 6), rand(-6, 6), rand(-3, 3)] });
      }
      // ม่านฝุ่น
      ctx.globalCompositeOperation = "source-over";
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalAlpha = haze; ctx.fillStyle = "#6e5d48"; ctx.fillRect(0, 0, W, H); ctx.restore();
      // กองหิน (สไปรต์ 3 มิติที่วาดไว้แล้ว)
      for (const rb of rubble) { const q = toS(rb), sz = rb.r * view.s / 0.34; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.drawImage(rb.img, q.x - sz / 2, q.y - sz / 2, sz, sz); }
      // เงาที่โตขึ้น + หินหมุนกลิ้งตกลงมา
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i]; f.life += dt; const u = Math.min(1, f.life / f.ttl);
        f.rx += f.vr[0] * dt; f.ry += f.vr[1] * dt; f.rz += f.vr[2] * dt;
        const q = toS(f);
        ctx.globalAlpha = 0.5 * u; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(q.x + 3, q.y + 4, f.r * view.s * (0.3 + 0.7 * u), f.r * view.s * 0.6 * (0.3 + 0.7 * u), 0, 0, TAU); ctx.fill();
        const h = (1 - u * u) * 4 * dpi * view.s, sc = 1 + (1 - u) * 1.3;
        drawRock3D(f.g, q.x, q.y - h, f.r * view.s * sc, f.rx, f.ry, f.rz, Math.min(1, u * 3));
        if (u >= 1) {
          falling[i] = falling[falling.length - 1]; falling.pop();
          if (rubble.length < 160) rubble.push({ x: f.x, y: f.y, r: f.r, img: rockSprite(f.g, f.rx, f.ry, f.rz) });
          shake(2 + 2.5 * (f.r / dpi) * L);
          for (let j = 0; j < 12; j++) { const a = rand(0, TAU), s = rand(0.3, 1) * dpi; dust.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, life: 0, ttl: rand(0.8, 1.6), sz: rand(0.4, 0.9) * dpi }); }
          for (let j = 0; j < 9; j++) { const a = rand(0, TAU), s = rand(0.6, 1.6) * dpi; bits.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6 * dpi, g: 3 * dpi, life: 0, ttl: rand(0.35, 0.6), sz: rand(0.03, 0.06) * dpi, rx: rand(0, TAU), ry: rand(0, TAU), gg: Math.floor(Math.random() * 8) }); }
        }
      }
      step(dust, dt, (p, f) => { p.vx *= 0.96; p.vy *= 0.96; const q = toS(p); draw(SP.dust, q.x, q.y, p.sz * view.s * (1 + f * 1.5), (1 - f) * 0.75); });
      // เศษหินเล็กกระเด็น (3 มิติจิ๋ว)
      step(bits, dt, (p, f) => { const q = toS(p); p.rx += dt * 9; p.ry += dt * 7; drawRock3D(p.gg, q.x, q.y, Math.max(1.5, p.sz * view.s), p.rx, p.ry, 0, 1 - f * 0.3); });
      ctx.globalAlpha = 1;
    },
  };
}
const MAKERS = { fire: fireSys, quake: quakeSys, storm: stormSys, flood: floodSys, rocks: rocksSys };
// ---------- วงรอบวาด ----------
let last = performance.now(), gm = false;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const wall = Date.now();
  const live = effects.filter((e) => alive(e, wall));
  for (const id of [...sysById.keys()]) if (!live.some((e) => e.id === id)) sysById.delete(id);
  // ลำดับวาด: น้ำ → แผ่นดินไหว → หินตก → ไฟ → พายุ (พายุอยู่บนสุด)
  const order = { flood: 0, quake: 1, rocks: 2, fire: 3, storm: 4 };
  for (const e of live.sort((a, b) => order[a.type] - order[b.type])) {
    let s = sysById.get(e.id);
    if (!s) { const mk = MAKERS[e.type]; if (!mk) continue; s = mk(e); sysById.set(e.id, s); }
    try { s.tick(dt, wall); } catch (err) { console.error("Disasters", e.type, err); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    // GM เห็นขอบโซนจาง ๆ
    if (gm && e.zone) { ctx.save(); zonePath(e.zone); ctx.setLineDash([8, 6]); ctx.strokeStyle = "rgba(255,190,90,0.5)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore(); }
  }
  requestAnimationFrame(frame);
}
OBR.onReady(async () => {
  try { dpi = await OBR.scene.grid.getDpi(); } catch { /* ignore */ }
  gm = (await OBR.player.getRole().catch(() => "PLAYER")) === "GM";
  const read = (m) => { effects = ((m[STATE] || {}).list) || []; };
  try { read(await OBR.scene.getMetadata()); } catch { /* ignore */ }
  OBR.scene.onMetadataChange(read);
  pollView(); shakeLoop();
  requestAnimationFrame(frame);
});
