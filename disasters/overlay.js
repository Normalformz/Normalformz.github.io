import OBR from "@owlbear-rodeo/sdk";
import { STATE, alive, rng, inPoly, bbox } from "./shared.js?v=1.0.0";

// หน้าต่างเต็มจอโปร่งใส วาดภัยพิบัติด้วย canvas 2D · ของในโซนอยู่ในพิกัดฉาก (ติดแผนที่เวลาเลื่อน/ซูม)
// ของทั้งแผนที่ (ฝน ลม สะเก็ด ฯลฯ) อยู่ในพิกัดจอ
const cv = document.createElement("canvas"); document.body.appendChild(cv);
const ctx = cv.getContext("2d");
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
// =============== 🌋 แผ่นดินไหว ===============
function quakeSys(e) {
  const R = rng(e.seed), cracks = [], dust = [], peb = [];
  let center = null;
  const build = () => {
    const z = e.zone, n = 5 + 3 * e.level;
    for (let i = 0; i < n; i++) {
      let p = z ? null : null;
      if (z) { const b = z.bb || (z.bb = bbox(z.pts)); for (let k = 0; k < 20 && !p; k++) { const q = { x: b.x0 + R() * b.w, y: b.y0 + R() * b.h }; if (inPoly(q, z.pts)) p = q; } }
      else { const a = R() * TAU, r = R() * 6 * dpi; p = { x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r }; }
      if (!p) continue;
      const pts = [p]; let ang = R() * TAU;
      const len = 4 + Math.floor(R() * 6 * e.level);
      for (let k = 0; k < len; k++) { ang += (R() - 0.5) * 1.1; const d = (0.3 + R() * 0.4) * dpi; const last = pts[pts.length - 1]; const q = { x: last.x + Math.cos(ang) * d, y: last.y + Math.sin(ang) * d }; if (z && !inPoly(q, z.pts)) break; pts.push(q); }
      const branches = [];
      for (let k = 1; k < pts.length - 1; k++) if (R() < 0.3) { const b = pts[k], a2 = ang + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), d = (0.3 + R() * 0.5) * dpi; branches.push([b, { x: b.x + Math.cos(a2) * d, y: b.y + Math.sin(a2) * d }]); }
      cracks.push({ pts, branches, w: (0.04 + R() * 0.04) * dpi * (0.7 + 0.2 * e.level) });
    }
  };
  return {
    tick(dt, now) {
      if (!center) { center = toW({ x: W / 2, y: H / 2 }); build(); }
      const t = (now - e.t0) / 1000, k = env(e, now);
      const grow = Math.min(1, t / 2.2);
      // แรงสั่นเป็นระลอก
      const amp = k * (0.55 + 0.45 * Math.abs(Math.sin(t * 2.3))) * e.level;
      shake(amp * 3.2);
      ctx.globalCompositeOperation = "source-over"; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const c of cracks) {
        const nShow = Math.max(2, Math.ceil(c.pts.length * grow));
        const line = (pts, w) => { ctx.beginPath(); pts.forEach((p, i) => { const q = toS(p); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.lineWidth = w; ctx.stroke(); };
        ctx.globalAlpha = 0.5 * Math.min(1, k * 2); ctx.strokeStyle = "#c9b89a"; line(c.pts.slice(0, nShow), (c.w * 1.9) * view.s);
        ctx.globalAlpha = 0.92 * Math.min(1, k * 2); ctx.strokeStyle = "#140d08"; line(c.pts.slice(0, nShow), c.w * view.s);
        if (grow > 0.6) for (const br of c.branches) { ctx.globalAlpha = 0.85 * Math.min(1, k * 2) * (grow - 0.6) / 0.4; line(br, c.w * 0.55 * view.s); }
      }
      // ฝุ่นพุ่งตามรอยแตก + หินกรวดกระเด็น
      if (amp > 0.2) for (let n = 30 * amp * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const c = cracks[Math.floor(Math.random() * cracks.length)]; if (!c) break;
        const p = c.pts[Math.floor(Math.random() * Math.max(1, c.pts.length * grow))];
        dust.push({ x: p.x, y: p.y, vx: rand(-0.3, 0.3) * dpi, vy: rand(-0.3, 0.3) * dpi, life: 0, ttl: rand(1.2, 2.2), sz: rand(0.5, 1.1) * dpi });
        if (Math.random() < 0.5) peb.push({ x: p.x, y: p.y, vx: rand(-1, 1) * dpi, vy: rand(-1.4, -0.4) * dpi, g: 3 * dpi, life: 0, ttl: rand(0.4, 0.7), sz: rand(0.03, 0.07) * dpi });
      }
      step(dust, dt, (p, f) => { const q = toS(p); draw(SP.dust, q.x, q.y, p.sz * view.s * (1 + f), Math.sin(Math.PI * f) * 0.6); });
      ctx.globalAlpha = 1; ctx.fillStyle = "#3a2c20";
      step(peb, dt, (p) => { const q = toS(p); ctx.fillRect(q.x, q.y, p.sz * view.s, p.sz * view.s); });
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
// =============== 🪨 ถ้ำถล่ม หินตก ===============
function rocksSys(e) {
  const falling = [], dust = [], bits = [], rubble = [];
  const R = rng(e.seed);
  let haze = 0;
  const rockShape = (r) => Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * TAU; const rr = r * (0.7 + Math.random() * 0.4); return [Math.cos(a) * rr, Math.sin(a) * rr]; });
  const poly = (x, y, pts, rot, fill, stroke) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } ctx.restore(); };
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level;
      haze += ((0.15 + 0.08 * L) * k - haze) * Math.min(1, dt * 2);
      for (let n = (1.2 + 1.4 * L) * k * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const p = e.zone ? randIn(e.zone) : toW({ x: rand(W * 0.05, W * 0.95), y: rand(H * 0.05, H * 0.95) });
        if (!p) continue;
        const r = rand(0.15, 0.35 + 0.1 * L) * dpi;
        falling.push({ x: p.x, y: p.y, r, life: 0, ttl: rand(0.55, 0.85), shape: rockShape(r), rot: rand(0, TAU) });
      }
      // ม่านฝุ่น
      ctx.globalCompositeOperation = "source-over";
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalAlpha = haze; ctx.fillStyle = "#6e5d48"; ctx.fillRect(0, 0, W, H); ctx.restore();
      // กองหินที่ตกแล้ว
      for (const rb of rubble) { const q = toS(rb); ctx.globalAlpha = Math.min(1, k * 1.5); poly(q.x, q.y, rb.shape.map(([a, b]) => [a * view.s, b * view.s]), rb.rot, "#3b332b", "#1d1814"); }
      // เงาที่โตขึ้น + หินที่ตกลงมา
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i]; f.life += dt; const u = f.life / f.ttl;
        const q = toS(f);
        ctx.globalAlpha = 0.45 * u; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(q.x, q.y, f.r * view.s * (0.4 + 0.6 * u), f.r * view.s * 0.55 * (0.4 + 0.6 * u), 0, 0, TAU); ctx.fill();
        const h = (1 - u * u) * 4 * dpi * view.s, sc = 1 + (1 - u) * 1.2;
        ctx.globalAlpha = Math.min(1, u * 3);
        poly(q.x, q.y - h, f.shape.map(([a, b]) => [a * view.s * sc, b * view.s * sc]), f.rot + u * 3, "#5a4d40", "#2a221c");
        if (u >= 1) {
          falling[i] = falling[falling.length - 1]; falling.pop();
          if (rubble.length < 160) rubble.push({ x: f.x, y: f.y, shape: f.shape, rot: f.rot });
          shake(2 + 2.5 * (f.r / dpi) * L);
          for (let j = 0; j < 10; j++) { const a = rand(0, TAU), s = rand(0.3, 1) * dpi; dust.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, life: 0, ttl: rand(0.8, 1.6), sz: rand(0.4, 0.8) * dpi }); }
          for (let j = 0; j < 8; j++) { const a = rand(0, TAU), s = rand(0.6, 1.6) * dpi; bits.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6 * dpi, g: 3 * dpi, life: 0, ttl: rand(0.35, 0.6), sz: rand(0.03, 0.06) * dpi }); }
        }
      }
      step(dust, dt, (p, f) => { p.vx *= 0.96; p.vy *= 0.96; const q = toS(p); draw(SP.dust, q.x, q.y, p.sz * view.s * (1 + f * 1.5), (1 - f) * 0.75); });
      ctx.globalAlpha = 1; ctx.fillStyle = "#2f2720";
      step(bits, dt, (p) => { const q = toS(p); ctx.fillRect(q.x, q.y, Math.max(1.5, p.sz * view.s), Math.max(1.5, p.sz * view.s)); });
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
