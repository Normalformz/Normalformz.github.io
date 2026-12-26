import OBR from "@owlbear-rodeo/sdk";
import { STATE, alive, rng, inPoly, bbox } from "./shared.js?v=2.0.1";

// หน้าต่างเต็มจอโปร่งใส วาดภัยพิบัติด้วย canvas 2D · ของในโซนอยู่ในพิกัดฉาก (ติดแผนที่เวลาเลื่อน/ซูม)
// ของทั้งแผนที่ (ฝน ลม สะเก็ด ฯลฯ) อยู่ในพิกัดจอ
const cv = document.createElement("canvas"); document.body.appendChild(cv);
let ctx = cv.getContext("2d");
let W = 0, H = 0, DPR = 1;
function resize() { DPR = Math.min(1.25, window.devicePixelRatio || 1); /* จำกัดความละเอียด กันเครื่องช้า/มือถือค้าง */ W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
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
  cloud: sprite([[0, "rgba(255,255,255,0.95)"], [0.45, "rgba(240,244,250,0.7)"], [0.75, "rgba(225,232,242,0.3)"], [1, "rgba(220,228,240,0)"]], 128),
  shade: sprite([[0, "rgba(0,0,10,0.6)"], [0.6, "rgba(0,0,10,0.3)"], [1, "rgba(0,0,10,0)"]], 128),
  sand: sprite([[0, "rgba(214,170,105,0.75)"], [0.55, "rgba(196,150,90,0.35)"], [1, "rgba(180,135,80,0)"]], 128),
  vapor: sprite([[0, "rgba(255,255,255,0.5)"], [0.35, "rgba(255,255,255,0.3)"], [0.7, "rgba(255,255,255,0.09)"], [1, "rgba(255,255,255,0)"]], 128),
  fog: sprite([[0, "rgba(222,228,234,0.42)"], [0.5, "rgba(214,220,228,0.22)"], [1, "rgba(210,216,224,0)"]], 128),
  ffly: sprite([[0, "rgba(255,255,220,1)"], [0.12, "rgba(230,255,140,0.9)"], [0.35, "rgba(190,240,90,0.35)"], [1, "rgba(150,220,60,0)"]], 64),
  snow: sprite([[0, "rgba(255,255,255,1)"], [0.4, "rgba(240,246,255,0.7)"], [1, "rgba(230,240,255,0)"]], 32),
  ice: sprite([[0, "rgba(255,255,255,1)"], [0.35, "rgba(220,240,255,0.9)"], [1, "rgba(200,230,255,0)"]], 32),
  gas: sprite([[0, "rgba(120,200,60,0.5)"], [0.5, "rgba(90,170,40,0.24)"], [1, "rgba(70,140,30,0)"]], 128),
  blood: sprite([[0, "rgba(150,10,14,0.85)"], [0.6, "rgba(120,6,10,0.45)"], [1, "rgba(90,0,6,0)"]], 64),
  heat: sprite([[0, "rgba(255,226,190,0.32)"], [0.5, "rgba(255,200,150,0.14)"], [1, "rgba(255,180,120,0)"]], 128),
  purp: sprite([[0, "rgba(176,110,230,0.5)"], [0.5, "rgba(150,90,210,0.24)"], [1, "rgba(130,70,190,0)"]], 128),
  mias: sprite([[0, "rgba(70,24,92,0.55)"], [0.5, "rgba(48,16,64,0.28)"], [1, "rgba(30,8,40,0)"]], 128),
  miasG: sprite([[0, "rgba(170,255,120,0.75)"], [0.4, "rgba(110,220,90,0.35)"], [1, "rgba(60,160,60,0)"]], 64),
  miasP: sprite([[0, "rgba(220,140,255,0.6)"], [0.45, "rgba(150,70,210,0.28)"], [1, "rgba(90,30,140,0)"]], 64),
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
// =============== 🏜️ พายุทราย ===============
// ม่านทรายสีส้มน้ำตาลกลืนทัศนวิสัย เป็นระลอกลมกระโชก · กลุ่มฝุ่นทรายม้วนตัวพัดผ่าน 2 ระยะ (ใกล้เร็วใหญ่/ไกลช้า)
// เส้นทรายวิ่งตามลม · เม็ดทรายกระดอนเรี่ยพื้น · ทิศจาก e.dir (เปลี่ยนสดได้)
function sandSys(e) {
  const walls = [], streaks = [], grains = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), c = dpi * view.s, t = now / 1000;
      const gust = 0.75 + 0.25 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.7 + 1);
      const wind = (1.6 + 1.1 * L) * c * gust;
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      // ม่านทราย (ไล่ระดับตามทิศลม: ฝั่งต้นลมทึบกว่า)
      ctx.globalCompositeOperation = "source-over";
      const g = ctx.createLinearGradient(W / 2 - ca * W * 0.6, H / 2 - sa * H * 0.6, W / 2 + ca * W * 0.6, H / 2 + sa * H * 0.6);
      const base = (0.16 + 0.12 * L) * k * gust;
      g.addColorStop(0, `rgba(196,140,72,${base * 1.35})`); g.addColorStop(1, `rgba(176,122,62,${base * 0.8})`);
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // กลุ่มฝุ่นทรายม้วนตัว
      for (let n = (3 + 3 * L) * k * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const d = Math.random() < 0.5 ? rand(0.4, 0.65) : rand(0.8, 1);
        const along = Math.max(W, H) * 0.7, perp = rand(-Math.max(W, H) * 0.7, Math.max(W, H) * 0.7);
        walls.push({ x: W / 2 - ca * along - sa * perp, y: H / 2 - sa * along + ca * perp, d, life: 0, ttl: rand(3, 5), sz: rand(220, 420) * (0.6 + 0.6 * d), rot: rand(0, TAU), vr: rand(-0.6, 0.6) });
      }
      for (const w of walls.sort((p, q) => p.d - q.d)) {
        w.life += dt; w.x += ca * wind * w.d * dt; w.y += sa * wind * w.d * dt; w.rot += w.vr * dt;
        const f = w.life / w.ttl;
        draw(SP.sand, w.x, w.y, w.sz, Math.sin(Math.PI * Math.min(1, f)) * (0.35 + 0.35 * w.d) * k, w.rot);
      }
      for (let i = walls.length - 1; i >= 0; i--) if (walls[i].life > walls[i].ttl) walls.splice(i, 1);
      // เส้นทรายวิ่ง
      for (let n = (60 + 90 * L) * k * dt * gust; n > 0; n--) {
        if (Math.random() > n) break;
        streaks.push({ x: rand(-W * 0.2, W * 1.2), y: rand(-H * 0.2, H * 1.2), d: rand(0.35, 1), life: 0, ttl: rand(0.25, 0.6), len: rand(30, 90) });
      }
      ctx.lineCap = "round";
      for (let i = streaks.length - 1; i >= 0; i--) {
        const p = streaks[i]; p.life += dt; if (p.life > p.ttl) { streaks[i] = streaks[streaks.length - 1]; streaks.pop(); continue; }
        const v = wind * 2.2 * p.d; p.x += ca * v * dt; p.y += sa * v * dt;
        ctx.globalAlpha = Math.sin(Math.PI * p.life / p.ttl) * (0.25 + 0.45 * p.d) * k; ctx.strokeStyle = p.d > 0.7 ? "#f0d3a0" : "#caa06a"; ctx.lineWidth = 0.6 + 1.4 * p.d;
        const l = p.len * p.d; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - ca * l, p.y - sa * l); ctx.stroke();
      }
      // เม็ดทรายกระดอนเรี่ยพื้น (มีเงา)
      for (let n = (40 + 40 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; grains.push({ x: rand(-50, W + 50), y: rand(0, H), z: 0, vz: rand(0.5, 1.4), life: 0, ttl: rand(0.5, 1.1), d: rand(0.5, 1) }); }
      ctx.fillStyle = "#e3bd82";
      for (let i = grains.length - 1; i >= 0; i--) {
        const p = grains[i]; p.life += dt; if (p.life > p.ttl) { grains[i] = grains[grains.length - 1]; grains.pop(); continue; }
        p.x += ca * wind * 1.5 * p.d * dt; p.y += sa * wind * 1.5 * p.d * dt; p.z += p.vz * dt; p.vz -= 4 * dt; if (p.z < 0) { p.z = 0; p.vz = Math.abs(p.vz) * 0.5; }
        const sz = 1 + 1.6 * p.d;
        ctx.globalAlpha = 0.6 * k; ctx.fillRect(p.x, p.y - p.z * 0.55 * c * 0.5, sz, sz);
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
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
// =============== 🌪️ ลมแรง / พายุ (มีมิติความลึก) ===============
// มุมมองเอียง: จุด (x, y) บนพื้น ที่ความสูง z (หน่วยช่อง) แสดงที่ y - z·ZK·cell บนจอ · ของใกล้กล้อง (d ≈ 1) ใหญ่ สว่าง เร็ว
// ของไกล (d ≈ 0.3) เล็ก จาง ช้า · ชั้นเมฆ 2 ชั้นลอยตามลมคนละความเร็ว · ฝนตกจากฟ้าลงพื้นแล้วแตกกระเซ็น · ใบไม้หมุนพลิกมีเงา
// ฟ้าผ่าลงจุดบนพื้นพร้อมแสงวาบที่พื้น · ทิศลมอ่านจาก e.dir ทุกเฟรม (เปลี่ยนสดได้)
function stormSys(e) {
  const ZK = 0.55, rain = [], splash = [], leaves = [], clouds = [], mist = [];
  let nextBolt = 0, bolt = null;
  const R = rng(e.seed);
  const cell = () => dpi * view.s;
  const proj = (x, y, z) => ({ x, y: y - z * ZK * cell() });                     // พิกัดจอ + ความสูง → จอ
  return {
    ref: e,
    tick(dt, now) {
      const k = env(e, now), L = e.level, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), c = cell();
      const wind = (0.9 + 0.7 * L) * c;                                          // ความเร็วลม (px/วิ ต่อ d = 1)
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      // ท้องฟ้ามืดไล่ระดับ (บนมืดกว่า)
      ctx.globalCompositeOperation = "source-over";
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, `rgba(8,12,22,${(0.3 + 0.1 * L) * k})`); sky.addColorStop(1, `rgba(14,20,32,${(0.12 + 0.06 * L) * k})`);
      ctx.globalAlpha = 1; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // ชั้นเมฆ (ไกล → ใกล้)
      if (!clouds.length) for (let i = 0; i < 26; i++) clouds.push({ x: R() * W, y: R() * H, d: i < 14 ? 0.35 + R() * 0.2 : 0.75 + R() * 0.25, s: 1.6 + R() * 2.2, ph: R() * TAU });
      for (const cl of clouds.sort((p, q) => p.d - q.d)) {
        cl.x += ca * wind * 0.35 * cl.d * dt; cl.y += sa * wind * 0.35 * cl.d * dt;
        const m = 260 * cl.s; if (cl.x < -m) cl.x += W + 2 * m; if (cl.x > W + m) cl.x -= W + 2 * m; if (cl.y < -m) cl.y += H + 2 * m; if (cl.y > H + m) cl.y -= H + 2 * m;
        const sz = m * (0.6 + 0.6 * cl.d);
        draw(SP.smoke, cl.x, cl.y, sz, (0.16 + 0.22 * cl.d) * k * (0.7 + 0.15 * L) * (0.85 + 0.15 * Math.sin(now / 1700 + cl.ph)));
      }
      // ฝน 3 มิติ: เกิดที่ความสูง 3–5 ช่อง ตกลงพื้น เอียงตามลม
      const rate = (220 + 260 * L) * k;
      for (let n = rate * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const d = Math.random() < 0.55 ? rand(0.3, 0.6) : rand(0.6, 1);
        rain.push({ x: rand(-W * 0.15, W * 1.15), y: rand(-H * 0.05, H * 1.1), z: rand(3, 5.5), d, vz: -(7 + 5 * d) });
      }
      ctx.lineCap = "round";
      for (let i = rain.length - 1; i >= 0; i--) {
        const p = rain[i];
        p.z += p.vz * dt; p.x += ca * wind * p.d * dt; p.y += sa * wind * p.d * dt;
        if (p.z <= 0) {
          if (p.d > 0.5 && splash.length < 500) splash.push({ x: p.x, y: p.y, life: 0, ttl: 0.28, d: p.d });
          rain[i] = rain[rain.length - 1]; rain.pop(); continue;
        }
        const h = proj(p.x, p.y, p.z), dx = ca * wind * p.d * 0.035, dy = sa * wind * p.d * 0.035 - p.vz * ZK * c * 0.035;
        ctx.globalAlpha = (0.25 + 0.5 * p.d) * k; ctx.strokeStyle = p.d > 0.6 ? "#d6e4f5" : "#9fb3cc"; ctx.lineWidth = 0.6 + 1.2 * p.d;
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x - dx, h.y - dy); ctx.stroke();
      }
      if (rain.length > 4000) rain.splice(0, rain.length - 4000);
      // ละอองกระเซ็นบนพื้น
      for (let i = splash.length - 1; i >= 0; i--) {
        const p = splash[i]; p.life += dt; if (p.life > p.ttl) { splash[i] = splash[splash.length - 1]; splash.pop(); continue; }
        const f = p.life / p.ttl;
        ctx.globalAlpha = (1 - f) * 0.6 * k; ctx.strokeStyle = "#cfe0f2"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, (2 + 7 * f) * p.d, (1 + 3 * f) * p.d, 0, 0, TAU); ctx.stroke();
        if (f < 0.4) { ctx.fillStyle = "#e6f0fb"; for (let j = -1; j <= 1; j += 2) ctx.fillRect(p.x + j * 5 * f * p.d, p.y - 8 * f * (1 - f) * p.d * 3, 1.3, 1.3); }
      }
      // ไอน้ำ/ละอองฟุ้งเรี่ยพื้นตามลม
      for (let n = 3 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; mist.push({ x: rand(-100, W + 100), y: rand(0, H), life: 0, ttl: rand(2.5, 4), sz: rand(180, 320) }); }
      for (let i = mist.length - 1; i >= 0; i--) {
        const p = mist[i]; p.life += dt; if (p.life > p.ttl) { mist[i] = mist[mist.length - 1]; mist.pop(); continue; }
        p.x += ca * wind * 0.6 * dt; p.y += sa * wind * 0.6 * dt;
        draw(SP.foam, p.x, p.y, p.sz, Math.sin(Math.PI * p.life / p.ttl) * 0.12 * k);
      }
      // ใบไม้/เศษปลิวลอยเป็นคลื่นขึ้นลง หมุนพลิก มีเงาบนพื้น
      for (let n = (5 + 6 * L) * k * dt; n > 0; n--) {
        if (Math.random() > n) break;
        const fromX = ca > 0.3 ? -30 : ca < -0.3 ? W + 30 : rand(0, W), fromY = sa > 0.3 ? -30 : sa < -0.3 ? H + 30 : rand(0, H);
        leaves.push({ x: Math.abs(ca) > 0.3 ? fromX : rand(0, W), y: Math.abs(ca) > 0.3 ? rand(0, H) : fromY, z: rand(0.3, 2.2), d: rand(0.5, 1), life: 0, ttl: rand(2.5, 4.5), rot: rand(0, TAU), vr: rand(-7, 7), flip: rand(0, TAU), vf: rand(6, 12), ph: rand(0, TAU), c: Math.random() < 0.55 ? "#6b7f2e" : Math.random() < 0.6 ? "#8a6a2e" : "#5a4a3a" });
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const p = leaves[i]; p.life += dt; if (p.life > p.ttl) { leaves[i] = leaves[leaves.length - 1]; leaves.pop(); continue; }
        const sp = wind * 1.6 * p.d;
        p.x += ca * sp * dt; p.y += sa * sp * dt; p.z = Math.max(0.05, p.z + Math.sin(p.life * 3 + p.ph) * 1.2 * dt); p.rot += p.vr * dt; p.flip += p.vf * dt;
        const fa = Math.min(1, p.life * 3, (p.ttl - p.life) * 2) * k;
        const sz = (5 + 6 * p.d) * view.s;
        ctx.globalAlpha = 0.25 * fa; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(p.x, p.y, sz * 0.6, sz * 0.25, 0, 0, TAU); ctx.fill(); // เงา
        const h = proj(p.x, p.y, p.z);
        ctx.globalAlpha = fa; ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(p.rot); ctx.scale(1, Math.max(0.15, Math.abs(Math.cos(p.flip))));
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, sz, sz * 0.45, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0); ctx.stroke();
        ctx.restore();
      }
      // ฟ้าผ่าลงพื้น
      const t = (now - e.t0) / 1000;
      if (!nextBolt) nextBolt = 2.5 + R() * 5;
      if (t > nextBolt && L >= 2) { bolt = { t, gx: rand(W * 0.15, W * 0.85), gy: rand(H * 0.3, H * 0.9) }; nextBolt = t + (L === 3 ? 3.5 : 6.5) + R() * 5; }
      if (bolt) {
        const bt = t - bolt.t;
        if (bt > 0.7) bolt = null;
        else {
          const fl = bt < 0.07 ? 1 : bt < 0.14 ? 0.25 : bt < 0.22 ? 0.85 : Math.max(0, 1 - bt / 0.7) * 0.4;
          ctx.globalAlpha = 0.4 * fl * k; ctx.fillStyle = "#e8f0ff"; ctx.fillRect(0, 0, W, H);
          const B = rng(Math.floor(bolt.t * 1000) + 7);
          const top = { x: bolt.gx + (B() - 0.5) * 160, y: -20 };
          const path = (x0, y0, x1, y1, rough) => { const pts = [[x0, y0]]; const n = 14; for (let j = 1; j < n; j++) { const u = j / n; pts.push([x0 + (x1 - x0) * u + (B() - 0.5) * rough, y0 + (y1 - y0) * u + (B() - 0.5) * rough * 0.3]); } pts.push([x1, y1]); return pts; };
          const main = path(top.x, top.y, bolt.gx, bolt.gy, 70);
          ctx.globalCompositeOperation = "lighter";
          for (const [w, col, al] of [[10, "#6f9cff", 0.35], [4, "#cfe0ff", 0.8], [1.8, "#ffffff", 1]]) {
            ctx.globalAlpha = al * fl * k; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); main.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
          }
          for (let j = 3; j < main.length - 3; j += 3) if (B() < 0.6) { const [bx, by] = main[j]; const br = path(bx, by, bx + (B() - 0.5) * 160, by + 40 + B() * 90, 30); ctx.globalAlpha = 0.6 * fl * k; ctx.strokeStyle = "#cfe0ff"; ctx.lineWidth = 1.4; ctx.beginPath(); br.forEach(([x, y], q) => q ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
          draw(SP.foam, bolt.gx, bolt.gy, 160 * (0.6 + fl), 0.9 * fl * k);                 // แสงวาบที่พื้น
          ctx.globalCompositeOperation = "source-over";
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}
// =============== 🌊 น้ำท่วม (สมจริง) ===============
// น้ำขุ่นสีเขียวอมน้ำตาลโปร่งแสง (เห็นพื้นข้างใต้) · ลายแสงหักเหใต้น้ำ (caustics) 2 ชั้นไหลตามทิศคนละความเร็ว
// แสงระยิบบนผิวน้ำ · ริ้วกระแสน้ำยาว ๆ · ขอบน้ำมีฟองซัดเข้าออก (เฉพาะโซน) · ขยะ/กิ่งไม้/ใบไม้ลอยตามน้ำโคลงเคลง
// · วงกระเพื่อม · น้ำค่อย ๆ เอ่อขึ้นตอนเริ่ม
function floodSys(e) {
  const glints = [], debris = [], rip = [], streaks = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, t = ((now - e.t0) / 1000) % 3600, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), c = dpi * view.s;
      const rise = Math.min(1, (now - e.t0) / 2500);                          // น้ำเอ่อขึ้น 2.5 วิแรก
      const flow = (0.25 + 0.25 * L) * dpi;                                   // ความเร็วน้ำ (พิกัดฉาก/วิ)
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      // ตัวน้ำ: ขุ่นอมเขียวน้ำตาล ไล่สีตามความลึก (ตรงกลางเข้มกว่า)
      const deep = (0.13 + 0.05 * L) * k * rise;
      let cx = W / 2, cy = H / 2, rr = Math.max(W, H) * 0.7;
      if (e.zone) { const b = e.zone.bb || (e.zone.bb = bbox(e.zone.pts)); const p = toS({ x: b.x0 + b.w / 2, y: b.y0 + b.h / 2 }); cx = p.x; cy = p.y; rr = Math.max(b.w, b.h) * view.s * 0.6; }
      const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      body.addColorStop(0, `rgba(40,96,104,${deep * 1.3})`); body.addColorStop(0.7, `rgba(62,112,110,${deep})`); body.addColorStop(1, `rgba(96,120,96,${deep * 0.8})`);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.fillStyle = body; ctx.fillRect(0, 0, W, H);
      // ริ้วกระแสน้ำ
      for (let n = (4 + 4 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) streaks.push({ x: p.x, y: p.y, life: 0, ttl: rand(1.5, 2.8), len: rand(1, 2.4) * dpi, w: rand(1, 2.4) }); }
      ctx.lineCap = "round";
      for (let i = streaks.length - 1; i >= 0; i--) {
        const p = streaks[i]; p.life += dt; if (p.life > p.ttl) { streaks[i] = streaks[streaks.length - 1]; streaks.pop(); continue; }
        p.x += ca * flow * 1.3 * dt; p.y += sa * flow * 1.3 * dt;
        const q = toS(p), l = p.len * view.s, f = p.life / p.ttl;
        ctx.globalAlpha = Math.sin(Math.PI * f) * 0.22 * k; ctx.strokeStyle = "#d9efe8"; ctx.lineWidth = p.w;
        ctx.beginPath(); for (let s = 0; s <= 6; s++) { const u = s / 6, wob = Math.sin(u * 5 + t * 2 + p.len) * 3; const x = q.x - ca * l * u - sa * wob, y = q.y - sa * l * u + ca * wob; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      }
      // แสงระยิบบนผิวน้ำ
      for (let n = (30 + 20 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) glints.push({ x: p.x, y: p.y, life: 0, ttl: rand(0.3, 0.8), sz: rand(0.08, 0.18) * dpi }); }
      step(glints, dt, (p, f) => { p.x += ca * flow * dt; p.y += sa * flow * dt; const q = toS(p); draw(SP.foam, q.x, q.y, p.sz * view.s, Math.sin(Math.PI * f) * 0.8 * k); });
      ctx.globalCompositeOperation = "source-over";
      // วงกระเพื่อม (รี เพราะมองเฉียง)
      for (let n = 2 * L * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) rip.push({ x: p.x, y: p.y, life: 0, ttl: 2 }); }
      ctx.strokeStyle = "rgba(225,240,235,0.55)"; ctx.lineWidth = 1;
      step(rip, dt, (p, f) => { p.x += ca * flow * dt; p.y += sa * flow * dt; const q = toS(p); for (const off of [0, 0.25]) { const u = Math.min(1, f + off); ctx.globalAlpha = (1 - u) * 0.6 * k; ctx.beginPath(); ctx.ellipse(q.x, q.y, (0.1 + 0.7 * u) * c, (0.05 + 0.35 * u) * c, 0, 0, TAU); ctx.stroke(); } });
      // ขยะลอยน้ำ: กิ่งไม้ ใบไม้ ไม้กระดาน โคลงเคลงตามคลื่น
      for (let n = (0.6 + 0.6 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) debris.push({ x: p.x, y: p.y, life: 0, ttl: rand(6, 10), kind: Math.floor(Math.random() * 3), rot: rand(0, TAU), ph: rand(0, TAU), sz: rand(0.2, 0.45) * dpi }); }
      for (let i = debris.length - 1; i >= 0; i--) {
        const p = debris[i]; p.life += dt;
        if (p.life > p.ttl || (e.zone && !inPoly(p, e.zone.pts))) { debris[i] = debris[debris.length - 1]; debris.pop(); continue; }
        p.x += ca * flow * 0.9 * dt; p.y += sa * flow * 0.9 * dt; p.rot += Math.sin(t + p.ph) * 0.4 * dt;
        const q = toS(p), s = p.sz * view.s, fa = Math.min(1, p.life, (p.ttl - p.life)) * k, bob = Math.sin(t * 2 + p.ph) * 1.5;
        ctx.save(); ctx.translate(q.x, q.y + bob); ctx.rotate(p.rot); ctx.globalAlpha = fa;
        ctx.fillStyle = "rgba(220,240,235,0.25)"; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.75, s * 0.35, 0, 0, TAU); ctx.fill();       // คลื่นรอบ ๆ
        if (p.kind === 0) { ctx.fillStyle = "#5b4128"; ctx.fillRect(-s * 0.55, -s * 0.07, s * 1.1, s * 0.14); ctx.fillStyle = "#3e2c1a"; ctx.fillRect(-s * 0.1, -s * 0.07, s * 0.35, s * 0.14); }
        else if (p.kind === 1) { ctx.fillStyle = "#7c6a3a"; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3, s * 0.14, 0, 0, TAU); ctx.fill(); }
        else { ctx.fillStyle = "#8a6b45"; ctx.fillRect(-s * 0.4, -s * 0.12, s * 0.8, s * 0.24); ctx.strokeStyle = "#5a4328"; ctx.lineWidth = 1; ctx.strokeRect(-s * 0.4, -s * 0.12, s * 0.8, s * 0.24); }
        ctx.restore();
      }
      ctx.restore();
      // ฟองคลื่นซัดตามขอบน้ำ (โซน): เส้นฟองนุ่ม + ฟองปุยตามขอบที่ซัดเข้าออก
      if (e.zone) {
        if (!e.zone.edge) {
          const pts = e.zone.pts, out = [];
          for (let i = 0; i < pts.length; i++) {
            const A = pts[i], B = pts[(i + 1) % pts.length], len = Math.hypot(B.x - A.x, B.y - A.y), n = Math.max(1, Math.round(len / (dpi * 0.16)));
            const nx = -(B.y - A.y) / (len || 1), ny = (B.x - A.x) / (len || 1);
            for (let j = 0; j < n; j++) { const u = j / n; out.push({ x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, nx, ny, ph: Math.random() * TAU, s: 0.7 + Math.random() * 0.6 }); }
          }
          // ให้ทิศ normal ชี้เข้าในโซน
          const b = e.zone.bb || (e.zone.bb = bbox(e.zone.pts)), cen = { x: b.x0 + b.w / 2, y: b.y0 + b.h / 2 };
          for (const p of out) if ((cen.x - p.x) * p.nx + (cen.y - p.y) * p.ny < 0) { p.nx *= -1; p.ny *= -1; }
          e.zone.edge = out;
        }
        ctx.save(); zonePath(e.zone); ctx.lineJoin = "round"; ctx.lineCap = "round";
        ctx.shadowColor = "rgba(235,248,242,0.8)"; ctx.shadowBlur = 0.25 * c;
        ctx.strokeStyle = "rgba(235,248,242,0.55)"; ctx.lineWidth = 0.06 * c; ctx.globalAlpha = 0.8 * k * rise; ctx.stroke();
        ctx.shadowBlur = 0; ctx.restore();
        ctx.globalCompositeOperation = "lighter";
        for (const p of e.zone.edge) {
          const lap = (Math.sin(t * 1.6 + p.ph) * 0.5 + 0.5) * 0.18 * dpi;     // ซัดเข้า-ออก
          const q = toS({ x: p.x + p.nx * lap, y: p.y + p.ny * lap });
          draw(SP.foam, q.x, q.y, 0.32 * dpi * view.s * p.s, (0.35 + 0.25 * Math.sin(t * 2.3 + p.ph * 2)) * k * rise);
        }
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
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
// ก้อนลาวา 3 มิติ: เปลือกหินดำแรเงา + บางหน้ายังร้อนเรืองส้ม + รอยแตกเรืองตามขอบหน้า (heat 0–1)
function drawLava3D(g, x, y, r, rx, ry, rz, heat, alpha = 1) {
  const geo = ROCK_GEOS[g % ROCK_GEOS.length];
  const Q = geo.P.map((p) => rot3(p, rx, ry, rz));
  const faces = [];
  for (let i = 0; i < geo.F.length; i++) {
    const [a, b, c] = geo.F[i], A = Q[a], B = Q[b], C = Q[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    if (nz <= 0) continue;
    faces.push({ i, z: A[2] + B[2] + C[2], A, B, C, lit: Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) });
  }
  faces.sort((p, q) => p.z - q.z);
  ctx.globalAlpha = alpha; ctx.lineJoin = "round";
  for (const f of faces) {
    const h = ((f.i * 2654435761) >>> 0) / 4294967296;                    // หน้าที่ยังร้อน (คงที่ต่อหน้า)
    const em = heat * (h > 0.7 ? 0.95 : h > 0.5 ? 0.3 : 0.04);
    const k = (0.25 + 0.75 * f.lit) * geo.tone[f.i];
    const rC = Math.min(255, 46 * k + 255 * em), gC = Math.min(255, 30 * k + 120 * em * em + 40 * em), bC = Math.min(255, 24 * k + 30 * em * em);
    ctx.beginPath(); ctx.moveTo(x + f.A[0] * r, y + f.A[1] * r); ctx.lineTo(x + f.B[0] * r, y + f.B[1] * r); ctx.lineTo(x + f.C[0] * r, y + f.C[1] * r); ctx.closePath();
    const col = `rgb(${rC | 0},${gC | 0},${bC | 0})`;
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke();       // ปิดรอยต่อหน้า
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
// สไปรต์เมฆนุ่ม (ขอบจางยาว) ตามความสว่าง สร้างครั้งเดียวต่อระดับ
const cloudCache = new Map();
function cloudSprite(v) {
  const key = Math.round(v * 20);
  if (!cloudCache.has(key)) { const c = Math.round(Math.min(1, key / 20) * 255), cb = Math.min(255, c + 8); cloudCache.set(key, sprite([[0, `rgba(${c},${c},${cb},0.6)`], [0.3, `rgba(${c},${c},${cb},0.38)`], [0.65, `rgba(${c},${c},${cb},0.12)`], [1, `rgba(${c},${c},${cb},0)`]], 128)); }
  return cloudCache.get(key);
}
// วาดสไปรต์เป็นวงรี (ยืดตามแกน rot)
function ell(img, x, y, w, h, rot, al) {
  if (al <= 0.003 || w < 1) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = Math.min(1, al); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
}
// =============== ☁️ เมฆ (ละอองไอน้ำ หลายรูปแบบ) ===============
// แต่ละกลุ่มสุ่มรูปแบบ: ก้อนปุย (คิวมูลัส ฐานแบนยอดโค้ง ด้านบนสว่าง) · แนวบางยืดตามลม · ละอองฟุ้งกระจาย · ก้อนเล็กเรียงกันเป็นฝูง
// ปุยทุกลูกเป็นละอองนุ่มขอบจางยาว ซ้อนกันหลายชั้น ไหวเบา ๆ · 2 ชั้นความสูง · เงาจาง ๆ เฉพาะก้อนปุย
function cloudSys(e) {
  const R = rng(e.seed), banks = [];
  const makeBank = () => {
    const d = R() < 0.45 ? 0.45 + R() * 0.2 : 0.8 + R() * 0.2, kind = R(), puffs = [];
    let len, shadow = false, k2;
    if (kind < 0.38) {                                   // ก้อนปุย
      k2 = "puff"; shadow = true; len = 3 + R() * 3; const n = 10 + Math.floor(R() * 10);
      for (let i = 0; i < n; i++) { const u = (R() * 2 - 1) * len / 2, top = Math.sqrt(Math.max(0, 1 - (2 * u / len) ** 2)); puffs.push({ u, v: -R() * top * len * 0.32, s: 0.8 + R() * 0.9 * (0.5 + top), st: 1 + R() * 0.25, ph: R() * TAU, hi: 1 }); }
      for (let i = 0; i < 4; i++) puffs.push({ u: (R() * 2 - 1) * len * 0.45, v: len * 0.04, s: 1 + R() * 0.6, st: 1.8, ph: R() * TAU, hi: 0 });   // ฐานแบน
    } else if (kind < 0.62) {                            // แนวบาง
      k2 = "wisp"; len = 6 + R() * 6; const wid = 0.8 + R() * 1.2, n = 18 + Math.floor(R() * 12);
      for (let i = 0; i < n; i++) { const u = R() + R() - 1, taper = 1 - Math.abs(u) * 0.6; puffs.push({ u: u * len / 2, v: (R() * 2 - 1) * wid * taper, s: (0.35 + R() * 0.7) * (0.6 + 0.4 * taper), st: 2 + R() * 1.6, ph: R() * TAU, hi: 1 }); }
    } else if (kind < 0.82) {                            // ละอองฟุ้ง
      k2 = "mist"; len = 5 + R() * 5; const n = 14 + Math.floor(R() * 12);
      for (let i = 0; i < n; i++) { const a = R() * TAU, r = Math.sqrt(R()); puffs.push({ u: Math.cos(a) * r * len / 2, v: Math.sin(a) * r * len / 3, s: 0.25 + R() * 0.6, st: 1.2 + R() * 0.6, ph: R() * TAU, hi: 1 }); }
    } else {                                             // ฝูงก้อนเล็ก
      k2 = "flock"; shadow = true; len = 7 + R() * 5; const m = 3 + Math.floor(R() * 4);
      for (let j = 0; j < m; j++) { const cu = (R() * 2 - 1) * len / 2, cv = (R() * 2 - 1) * len / 4, sz = 0.6 + R() * 0.6;
        for (let i = 0; i < 5; i++) puffs.push({ u: cu + (R() * 2 - 1) * sz, v: cv - R() * sz * 0.5, s: sz * (0.6 + R() * 0.6), st: 1.1, ph: R() * TAU, hi: 1 }); }
    }
    return { x: R() * W, y: R() * H, d, len, puffs, shadow, kind: k2 };
  };
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), c = dpi * view.s, t = (now - e.t0) / 1000;
      const unit = c * 0.7;
      while (banks.length < 4 + 3 * L) banks.push(makeBank());
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      if (L >= 2) { ctx.globalAlpha = (L === 3 ? 0.18 : 0.06) * k; ctx.fillStyle = "#1c222c"; ctx.fillRect(0, 0, W, H); }
      const sp = (0.35 + 0.2 * L) * c, lift = 1.4 * c;
      const sorted = banks.slice().sort((p, q) => p.d - q.d);
      const tone = L === 3 ? 0.62 : L === 2 ? 0.84 : 0.98;
      const hi = cloudSprite(tone), lo = cloudSprite(tone * 0.8);
      const dens = (0.55 + 0.15 * L) * k;
      const P = (b, p, sc, wob) => ({ x: b.x + (ca * (p.u + wob) - sa * p.v) * sc, y: b.y + (sa * (p.u + wob) + ca * p.v) * sc });
      for (const b of sorted) if (b.shadow) {
        const sc = unit * (0.55 + 0.5 * b.d);
        for (let i = 0; i < b.puffs.length; i += 2) { const p = b.puffs[i], q = P(b, p, sc, 0); ell(SP.shade, q.x + 0.5 * lift, q.y + 0.85 * lift, sc * p.s * p.st * 1.5, sc * p.s * 1.3, a, (0.03 + 0.02 * L) * k * b.d); }
      }
      for (const b of sorted) {
        b.x += ca * sp * b.d * dt; b.y += sa * sp * b.d * dt;
        const sc = unit * (0.55 + 0.5 * b.d), m = b.len * sc;
        if (b.x < -m) b.x += W + 2 * m; if (b.x > W + m) b.x -= W + 2 * m; if (b.y < -m) b.y += H + 2 * m; if (b.y > H + m) b.y -= H + 2 * m;
        const fade = 0.55 + 0.45 * b.d;
        if (b.kind === "wisp" || b.kind === "mist") ell(lo, b.x, b.y, b.len * sc * 1.15, sc * (b.kind === "mist" ? b.len * 0.6 : 3), a, 0.12 * dens * fade);
        for (const p of b.puffs) {
          const wob = Math.sin(t * 0.4 + p.ph) * 0.12, q = P(b, p, sc, wob), w = sc * p.s * p.st, h = sc * p.s;
          const br = 1 + Math.sin(t * 0.6 + p.ph * 2) * 0.05;                          // ละอองหายใจเบา ๆ
          if (b.kind === "puff" || b.kind === "flock") {
            ell(lo, q.x, q.y + h * 0.15, w * 1.05 * br, h * 1.05 * br, a, 0.3 * dens * fade);
            if (p.hi) ell(hi, q.x - h * 0.05, q.y - h * 0.14, w * 0.78 * br, h * 0.78 * br, a, 0.42 * dens * fade);
            if (p.hi) ell(SP.vapor, q.x - h * 0.1, q.y - h * 0.24, w * 0.45, h * 0.45, a, 0.35 * dens * fade * (L === 3 ? 0.4 : 1));
          } else {
            ell(lo, q.x, q.y + h * 0.1, w * br, h * br, a, 0.15 * dens * fade);
            ell(SP.vapor, q.x, q.y - h * 0.08, w * 0.85 * br, h * 0.8 * br, a, (b.kind === "mist" ? 0.3 : 0.38) * dens * fade * tone);
          }
        }
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== 🌫️ หมอก ===============
// ม่านหมอกขาวเทาคลุมพื้น + ก้อนหมอกใหญ่หลายขนาดลอยช้า ๆ ตามทิศ 2 ระดับความลึก ทับซ้อนกันจนเห็นไกล ๆ ได้ไม่ชัด
function fogSys(e) {
  const R = rng(e.seed + 7), blobs = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, a = (e.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), c = dpi * view.s, t = (now - e.t0) / 1000;
      while (blobs.length < 10 + 8 * L) blobs.push({ x: R() * W, y: R() * H, d: 0.4 + R() * 0.6, w: 4 + R() * 7, h: 2 + R() * 3, ph: R() * TAU, r: (R() - 0.5) * 0.6 });
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.1 + 0.09 * L) * k; ctx.fillStyle = "#d6dce2"; ctx.fillRect(0, 0, W, H);
      const sp = 0.25 * c;
      for (const b of blobs.sort((p, q) => p.d - q.d)) {
        b.x += ca * sp * b.d * dt; b.y += sa * sp * b.d * dt;
        const w = b.w * c * (0.6 + 0.5 * b.d), h = b.h * c * (0.6 + 0.5 * b.d), m = w;
        if (b.x < -m) b.x += W + 2 * m; if (b.x > W + m) b.x -= W + 2 * m; if (b.y < -m) b.y += H + 2 * m; if (b.y > H + m) b.y -= H + 2 * m;
        const br = 1 + 0.08 * Math.sin(t * 0.3 + b.ph);
        ell(SP.fog, b.x, b.y, w * br, h * br, a * 0.3 + b.r, (0.45 + 0.2 * L) * k * (0.6 + 0.4 * Math.sin(t * 0.2 + b.ph) ** 2));
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== ♨️ ไอร้อน (ไอจากพื้นอย่างเดียว) ===============
// ผู้ใช้ขอเหลือแค่ไอร้อนลอยจากพื้น: สายไอโปร่งใสอมส้มอ่อน บิดตัวขึ้นช้า ๆ แล้วจางหาย ไม่มีโทนสีทั้งจอ ไม่มีริ้วคลื่น ไม่มีฝุ่น
function heatSys(e) {
  const plumes = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "lighter";
      for (let n = (3 + 3 * L) * k * dt; n > 0 && plumes.length < 60 + 30 * L; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) plumes.push({ x: p.x, y: p.y, life: 0, ttl: rand(3, 5), sz: rand(0.35, 0.75) * dpi, ph: rand(0, TAU), h: rand(1.4, 2.4) }); }
      step(plumes, dt, (p, f) => {
        const q = toS(p), a = Math.sin(Math.PI * f) * (0.22 + 0.06 * L) * k;
        for (let j = 0; j < 8; j++) {
          const u = j / 8, rise = u * p.h * c * (0.5 + 0.8 * f);
          const x = q.x + Math.sin(u * 6 + t * 1.8 + p.ph) * 0.18 * c * (0.3 + u), y = q.y - rise;
          ell(SP.heat, x, y, p.sz * view.s * (0.5 + 0.9 * u), p.sz * view.s * (0.9 + 1.4 * u), Math.sin(t + p.ph + u) * 0.3, a * (1 - u * 0.85));
        }
      });
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== ✨ หิ่งห้อย ===============
// แสงเหลืองอมเขียวนุ่ม ๆ ลอยวนเป็นเส้นโค้งช้า ๆ กระพริบติด-ดับคนละจังหวะ มีหางแสงจาง ๆ และแสงสะท้อนบนพื้น
// พื้นหลังหรี่ลงเล็กน้อยให้แสงเด่น · ระดับสูงขึ้น = หิ่งห้อยมากขึ้น
function fireflySys(e) {
  const R = rng(e.seed + 33), flies = [];
  const spawn = () => { const p = e.zone ? randIn(e.zone) : toW({ x: R() * W, y: R() * H }); return p && { x: p.x, y: p.y, z: 0.2 + R() * 0.9, a: R() * TAU, sp: (0.15 + R() * 0.25), turn: (R() - 0.5) * 1.2, ph: R() * TAU, per: 2.5 + R() * 3.5, on: 0.35 + R() * 0.3, sz: 0.85 + R() * 0.5, tr: [] }; };
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      const want = Math.round((e.zone ? 10 : 24) * L);
      while (flies.length < want) { const f = spawn(); if (!f) break; flies.push(f); }
      if (flies.length > want) flies.length = want;
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.12 + 0.04 * L) * k; ctx.fillStyle = "#0b1420"; ctx.fillRect(0, 0, W, H);   // หรี่ให้แสงเด่น
      ctx.globalCompositeOperation = "lighter";
      for (const f of flies) {
        // เดินเป็นเส้นโค้ง เปลี่ยนทิศเนียน ๆ
        f.turn += (Math.random() - 0.5) * 1.5 * dt; f.turn = Math.max(-1.2, Math.min(1.2, f.turn));
        f.a += f.turn * dt;
        f.x += Math.cos(f.a) * f.sp * dpi * dt; f.y += Math.sin(f.a) * f.sp * dpi * dt;
        f.z += Math.sin(t * 0.7 + f.ph) * 0.15 * dt;
        if (e.zone && !inPoly(f, e.zone.pts)) { f.a += Math.PI * 0.8; f.x -= Math.cos(f.a) * 0.05 * dpi; }
        if (!e.zone) { const q0 = toS(f); if (q0.x < -40 || q0.x > W + 40 || q0.y < -40 || q0.y > H + 40) { const n = spawn(); if (n) Object.assign(f, n); } }
        // กระพริบ: ติดค่อย ๆ สว่าง แล้วค่อย ๆ ดับ
        const ph = ((t + f.ph * f.per / TAU) % f.per) / f.per;
        const lit = ph < f.on ? Math.sin(Math.PI * ph / f.on) : 0;
        const glow = (0.15 + 0.85 * lit) * k;
        const q = toS(f), lift = f.z * 0.6 * c, sx = q.x, sy = q.y - lift, s = f.sz * 0.14 * c;
        f.tr.push({ x: sx, y: sy }); if (f.tr.length > 6) f.tr.shift();
        f.tr.forEach((p, j) => draw(SP.ffly, p.x, p.y, s * 2.2, glow * (j / f.tr.length) * 0.18));
        draw(SP.ffly, sx, q.y + s * 0.4, s * 6 * (0.6 + 0.4 * lit), glow * 0.12);   // แสงตกกระทบพื้น
        draw(SP.ffly, sx, sy, s * 7, glow * 0.35);                                   // รัศมี
        draw(SP.ffly, sx, sy, s * 2.2, glow);                                        // ตัวแสง
      }
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== ตัวช่วยของตกจากฟ้า (หิมะ/ลูกเห็บ/ฝนเลือด) ===============
// อนุภาคเก็บตำแหน่งที่จะตกถึงพื้น (x,y ฉาก) + ความสูง h (ช่อง) · บนจอ = เลื่อนย้อนทิศลม × h แล้วยกขึ้น h × 0.55 ช่อง (มุมมองเอียง)
function fallSpawn(e, n, make) { const out = []; for (; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(-40, W + 40), y: rand(-40, H + 40) }); if (p) out.push(make(p)); } return out; }
function fallPos(p, h, wx, wy) { const q = toS({ x: p.x - wx * h * dpi, y: p.y - wy * h * dpi }); return { x: q.x, y: q.y - h * 0.55 * dpi * view.s, gx: toS(p).x, gy: toS(p).y }; }

// =============== ❄️ พายุหิมะ ===============
function snowSys(e) {
  const flakes = [], lying = [];
  let cover = 0;
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000, a = (e.dir * Math.PI) / 180;
      const wind = 0.4 + 0.5 * L, wx = Math.cos(a) * wind, wy = Math.sin(a) * wind;
      cover = Math.min(0.06 + 0.05 * L, cover + dt * 0.004 * L);   // หิมะค่อย ๆ ปกคลุม
      flakes.push(...fallSpawn(e, (60 + 90 * L) * k * dt, (p) => ({ x: p.x, y: p.y, h: rand(3, 6), vh: rand(0.8, 1.4), d: rand(0.4, 1), ph: rand(0, TAU) })));
      if (flakes.length > 2500) flakes.splice(0, flakes.length - 2500);
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = cover * k; ctx.fillStyle = "#eef4fb"; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = (0.05 + 0.05 * L) * k; ctx.fillStyle = "#9fb4c8"; ctx.fillRect(0, 0, W, H);
      for (let j = lying.length - 1; j >= 0; j--) { const s = lying[j]; s.life += dt; if (s.life > 4) { lying[j] = lying[lying.length - 1]; lying.pop(); continue; } const q = toS(s); draw(SP.snow, q.x, q.y, s.sz * view.s * 2, (1 - s.life / 4) * 0.6 * k); }
      for (let j = flakes.length - 1; j >= 0; j--) {
        const f = flakes[j]; f.h -= f.vh * dt;
        if (f.h <= 0) { flakes[j] = flakes[flakes.length - 1]; flakes.pop(); if (lying.length < 300 && Math.random() < 0.3) lying.push({ x: f.x, y: f.y, life: 0, sz: 0.04 * dpi * f.d }); continue; }
        const sw = Math.sin(t * 2 + f.ph) * 0.15;
        const q = fallPos(f, f.h, wx + sw, wy);
        draw(SP.snow, q.x, q.y, (0.05 + 0.08 * f.d) * c, (0.5 + 0.5 * f.d) * k);
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== 🧊 ลูกเห็บ ===============
function hailSys(e) {
  const stones = [], bits = [], lying = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, a = (e.dir * Math.PI) / 180, wx = Math.cos(a) * 0.3, wy = Math.sin(a) * 0.3;
      stones.push(...fallSpawn(e, (12 + 20 * L) * k * dt, (p) => ({ x: p.x, y: p.y, h: rand(5, 8), vh: rand(9, 13), r: rand(0.04, 0.07 + 0.02 * L) * dpi })));
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.08 + 0.04 * L) * k; ctx.fillStyle = "#5c6878"; ctx.fillRect(0, 0, W, H);
      for (let j = lying.length - 1; j >= 0; j--) { const s = lying[j]; s.life += dt; if (s.life > s.ttl) { lying[j] = lying[lying.length - 1]; lying.pop(); continue; } const q = toS(s), f = s.life / s.ttl; ctx.globalAlpha = (1 - f) * 0.9 * k; ctx.fillStyle = "#eef6ff"; ctx.beginPath(); ctx.arc(q.x, q.y, s.r * view.s * (1 - 0.4 * f), 0, TAU); ctx.fill(); }
      for (let j = stones.length - 1; j >= 0; j--) {
        const s = stones[j]; s.h -= s.vh * dt; const q = fallPos(s, Math.max(0, s.h), wx, wy);
        if (s.h <= 0) {
          stones[j] = stones[stones.length - 1]; stones.pop();
          for (let b = 0; b < 3; b++) { const an = rand(0, TAU), v = rand(0.3, 0.9) * dpi; bits.push({ x: s.x, y: s.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * 0.6, z: 0, vz: rand(0.6, 1.4) * dpi, r: s.r * rand(0.4, 0.7), life: 0, ttl: 0.7 }); }
          if (lying.length < 250) lying.push({ x: s.x + rand(-0.2, 0.2) * dpi, y: s.y + rand(-0.15, 0.15) * dpi, r: s.r * 0.8, life: 0, ttl: rand(3, 6) });
          continue;
        }
        ctx.globalAlpha = 0.25 * k; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(q.gx, q.gy, s.r * view.s, s.r * view.s * 0.5, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.35 * k; ctx.strokeStyle = "#dfeaff"; ctx.lineWidth = s.r * view.s * 0.8; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + wx * 0.5 * c, q.y - 0.5 * c); ctx.stroke();
        draw(SP.ice, q.x, q.y, s.r * view.s * 2.6, k);
      }
      for (let j = bits.length - 1; j >= 0; j--) { const b = bits[j]; b.life += dt; b.vz -= 6 * dpi * dt; b.z = Math.max(0, b.z + b.vz * dt); b.x += b.vx * dt; b.y += b.vy * dt; if (b.life > b.ttl) { bits[j] = bits[bits.length - 1]; bits.pop(); continue; } const q = toS(b); draw(SP.ice, q.x, q.y - b.z * view.s * 0.55, b.r * view.s * 2.4, (1 - b.life / b.ttl) * k); }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== 🩸 ฝนเลือด ===============
function bloodSys(e) {
  const drops = [], splash = [], pools = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, a = (e.dir * Math.PI) / 180, wind = 0.25 + 0.2 * L, wx = Math.cos(a) * wind, wy = Math.sin(a) * wind;
      drops.push(...fallSpawn(e, (80 + 90 * L) * k * dt, (p) => ({ x: p.x, y: p.y, h: rand(4, 7), vh: rand(10, 14), d: rand(0.5, 1) })));
      if (drops.length > 2000) drops.splice(0, drops.length - 2000);
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.1 + 0.06 * L) * k; ctx.fillStyle = "#3a0408"; ctx.fillRect(0, 0, W, H);
      for (let j = pools.length - 1; j >= 0; j--) { const p = pools[j]; p.life += dt; const f = p.life / p.ttl; if (f >= 1) { pools.splice(j, 1); continue; } const q = toS(p), g = Math.min(1, p.life * 2); ell(SP.blood, q.x, q.y, p.r * view.s * (0.6 + 0.4 * g) * 2, p.r * view.s * (0.6 + 0.4 * g) * 1.3, p.rot, (1 - Math.max(0, f - 0.7) / 0.3) * 0.8 * k); }
      ctx.lineCap = "round";
      for (let j = drops.length - 1; j >= 0; j--) {
        const d = drops[j]; d.h -= d.vh * dt;
        if (d.h <= 0) { drops[j] = drops[drops.length - 1]; drops.pop(); if (Math.random() < 0.35) splash.push({ x: d.x, y: d.y, life: 0, ttl: 0.35 }); if (Math.random() < 0.025 && pools.length < 90) pools.push({ x: d.x, y: d.y, r: rand(0.15, 0.45) * dpi, rot: rand(0, TAU), life: 0, ttl: rand(10, 16) }); continue; }
        const q = fallPos(d, d.h, wx, wy), q2 = fallPos(d, d.h + 0.6, wx, wy);
        ctx.globalAlpha = (0.35 + 0.4 * d.d) * k; ctx.strokeStyle = "#b3121c"; ctx.lineWidth = 0.6 + 1.2 * d.d;
        ctx.beginPath(); ctx.moveTo(q2.x, q2.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      step(splash, dt, (p, f) => { const q = toS(p); ctx.globalAlpha = (1 - f) * 0.7 * k; ctx.strokeStyle = "#c0141f"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(q.x, q.y, (0.03 + 0.12 * f) * c, (0.015 + 0.06 * f) * c, 0, 0, TAU); ctx.stroke(); });
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== ☄️ ฝนดาวตก ===============
function meteorSys(e) {
  const rocks = [], burns = [], sparks = [], rings = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s;
      for (let n = (0.4 + 0.5 * L) * k * dt; n > 0 && rocks.length < 10; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) rocks.push({ x: p.x, y: p.y, life: 0, ttl: rand(0.9, 1.4), dx: rand(-1, 1), r: rand(0.12, 0.25) * dpi * (0.8 + 0.2 * L), tr: [] }); }
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.1 + 0.05 * L) * k; ctx.fillStyle = "#120a20"; ctx.fillRect(0, 0, W, H);
      for (let j = burns.length - 1; j >= 0; j--) { const b = burns[j]; b.life += dt; const f = b.life / b.ttl; if (f >= 1) { burns.splice(j, 1); continue; } const q = toS(b); ctx.globalCompositeOperation = "source-over"; draw(SP.shade, q.x, q.y, b.r * view.s * 4, (1 - Math.max(0, f - 0.6) / 0.4) * 0.8 * k); ctx.globalCompositeOperation = "lighter"; draw(SP.flameRed, q.x, q.y, b.r * view.s * 3, Math.max(0, 1 - f * 2) * k); }
      ctx.globalCompositeOperation = "lighter";
      for (let j = rocks.length - 1; j >= 0; j--) {
        const m = rocks[j]; m.life += dt; const u = Math.min(1, m.life / m.ttl), g = toS(m);
        const x = g.x + (1 - u) * (5 + m.dx * 3) * c, y = g.y - (1 - u) * 7 * c, rr = m.r * view.s;
        m.tr.push({ x, y }); if (m.tr.length > 18) m.tr.shift();
        m.tr.forEach((p, i) => { const f = i / m.tr.length; draw(SP.flame, p.x, p.y, rr * (1 + 2.5 * f), f * 0.55 * k); draw(SP.smoke, p.x, p.y, rr * 3 * (1 - f) + rr, 0); });
        draw(SP.glowO, x, y, rr * 10, 0.5 * k); draw(SP.ember, x, y, rr * 3, k);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.3 * u * k; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(g.x, g.y, rr * (2 - u), rr * (1 - 0.5 * u), 0, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = "lighter";
        if (u >= 1) {
          rocks.splice(j, 1); shake(2 + 2 * L);
          burns.push({ x: m.x, y: m.y, r: m.r * 2.5, life: 0, ttl: rand(8, 12) }); if (burns.length > 30) burns.shift();
          rings.push({ x: m.x, y: m.y, r: m.r * 10, life: 0, ttl: 0.6 });
          sparks.push({ x: m.x, y: m.y, life: 0, ttl: 0.35, flash: 1, sz: m.r * 12 });
          for (let s = 0; s < 18; s++) { const an = rand(0, TAU), v = rand(0.8, 2.5) * dpi; sparks.push({ x: m.x, y: m.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * 0.6, life: 0, ttl: rand(0.5, 1.1), sz: rand(0.05, 0.1) * dpi }); }
        }
      }
      step(sparks, dt, (p, f) => { const q = toS(p); if (p.flash) { draw(SP.glowO, q.x, q.y, p.sz * view.s, (1 - f) * 1.3 * k); return; } p.vx *= 0.95; p.vy *= 0.95; draw(SP.ember, q.x, q.y, p.sz * view.s * 2.4, (1 - f) * k); });
      ctx.globalCompositeOperation = "source-over";
      step(rings, dt, (p, f) => { const q = toS(p), r = p.r * view.s * f; ctx.globalAlpha = (1 - f) * 0.6 * k; ctx.strokeStyle = "#ffd9a0"; ctx.lineWidth = 3 * (1 - f) + 1; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.6, 0, 0, TAU); ctx.stroke(); });
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== 🌪️ ทอร์นาโด ===============
function tornadoSys(e) {
  const debris = [], dust = [];
  let pos = null, tgt = null;
  const pick = () => e.zone ? randIn(e.zone) : toW({ x: rand(W * 0.25, W * 0.75), y: rand(H * 0.55, H * 0.85) });
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      if (!pos) { pos = pick() || toW({ x: W / 2, y: H / 2 }); tgt = pick() || pos; }
      const dx = tgt.x - pos.x, dy = tgt.y - pos.y, dd = Math.hypot(dx, dy), sp = (0.5 + 0.3 * L) * dpi * dt;
      if (dd < sp * 2) tgt = pick() || pos; else { pos.x += (dx / dd) * sp; pos.y += (dy / dd) * sp; }
      const g = toS(pos), hgt = (5 + 1.5 * L) * c, base = (0.35 + 0.1 * L) * c, top = (2 + 0.6 * L) * c;
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.1 + 0.06 * L) * k; ctx.fillStyle = "#2a2e36"; ctx.fillRect(0, 0, W, H);
      ell(SP.shade, g.x, g.y, base * 6, base * 3, 0, 0.6 * k);
      // ฝุ่นวนที่ฐาน
      for (let n = (25 + 15 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; dust.push({ an: rand(0, TAU), r: rand(0.5, 1.5), life: 0, ttl: rand(0.8, 1.6), sz: rand(0.4, 0.9) }); }
      step(dust, dt, (p, f) => { p.an += 4 * dt; const rr = base * (1.5 + p.r * (1 + f * 2)); draw(SP.dust, g.x + Math.cos(p.an) * rr, g.y + Math.sin(p.an) * rr * 0.45, p.sz * c * (1 + f), Math.sin(Math.PI * f) * 0.6 * k); });
      // กรวยลม: วงรีซ้อนกันหมุน กว้างขึ้นด้านบน
      const N = 34;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), w = base + (top - base) * u * u, y = g.y - u * hgt, sway = Math.sin(t * 1.3 + u * 2.5) * 0.4 * c * u;
        const ph = t * 6 + u * 4;
        ell(SP.smoke, g.x + sway - Math.cos(ph) * w * 0.2, y + w * 0.05, w * 2.4, w * 0.8, 0, (0.5 + 0.2 * (1 - u)) * k);
        ell(SP.dust, g.x + sway + Math.cos(ph) * w * 0.25, y, w * 2.2, w * 0.7, 0, (0.55 + 0.25 * (1 - u)) * k);
        ell(SP.fog, g.x + sway + Math.sin(ph) * w * 0.4, y - w * 0.1, w * 1.2, w * 0.35, 0, 0.25 * k);   // ขอบลมหมุน
      }
      // เศษซากหมุนรอบ
      for (let n = (5 + 4 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; debris.push({ an: rand(0, TAU), u: rand(0, 0.3), vu: rand(0.15, 0.35), life: 0, ttl: rand(2, 4), sz: rand(0.06, 0.14) * dpi, col: Math.random() < 0.5 ? "#4a3a28" : "#6b5a3a", spin: rand(0, TAU) }); }
      for (let j = debris.length - 1; j >= 0; j--) {
        const p = debris[j]; p.life += dt; p.u += p.vu * dt; p.an += (7 - 3 * p.u) * dt; p.spin += 8 * dt;
        if (p.life > p.ttl || p.u > 1) { debris[j] = debris[debris.length - 1]; debris.pop(); continue; }
        const w = base + (top - base) * p.u * p.u, x = g.x + Math.cos(p.an) * w * 1.1, y = g.y - p.u * hgt + Math.sin(p.an) * w * 0.35, s = p.sz * view.s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.spin); ctx.globalAlpha = k; ctx.fillStyle = p.col; ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8); ctx.restore();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== ☣️ แก๊สพิษเขียว ===============
function gasSys(e) {
  const R = rng(e.seed + 51), blobs = [], bub = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      while (blobs.length < 9 + 6 * L) blobs.push({ x: R() * W, y: R() * H, w: 3 + R() * 5, h: 1.4 + R() * 2.2, ph: R() * TAU, vx: (R() - 0.5) * 0.2, vy: (R() - 0.5) * 0.12, r: (R() - 0.5) * 0.6 });
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.05 + 0.04 * L) * k; ctx.fillStyle = "#3d5a12"; ctx.fillRect(0, 0, W, H);
      for (const b of blobs) {
        b.x += b.vx * c * dt + Math.sin(t * 0.4 + b.ph) * 0.12 * c * dt; b.y += b.vy * c * dt;
        const w = b.w * c, h = b.h * c;
        if (b.x < -w) b.x += W + 2 * w; if (b.x > W + w) b.x -= W + 2 * w; if (b.y < -w) b.y += H + 2 * w; if (b.y > H + w) b.y -= H + 2 * w;
        const br = 1 + 0.1 * Math.sin(t * 0.7 + b.ph);
        ell(SP.gas, b.x, b.y, w * br, h * br, b.r, (0.45 + 0.12 * L) * k);
      }
      // ฟองผุดจากพื้นแล้วแตก
      bub.push(...fallSpawn(e, (4 + 4 * L) * k * dt, (p) => ({ x: p.x, y: p.y, life: 0, ttl: rand(0.8, 1.6), r: rand(0.06, 0.16) * dpi })));
      step(bub, dt, (p, f) => {
        const q = toS(p), r = p.r * view.s * (f < 0.8 ? f / 0.8 : 1);
        if (f < 0.85) { ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.6 * k; ctx.strokeStyle = "#b8f06a"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(q.x, q.y - r, r, 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = "lighter"; draw(SP.miasG, q.x - r * 0.3, q.y - r * 1.3, r * 0.9, 0.5 * k); }
        else { const g = (f - 0.85) / 0.15; ctx.globalCompositeOperation = "lighter"; draw(SP.miasG, q.x, q.y - r, r * (2 + 3 * g), (1 - g) * 0.6 * k); }
      });
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== 🌌 แสงเหนือ ===============
// ม่านแสงเขียว/ฟ้า/ม่วงพลิ้วเป็นคลื่น หลายชั้น ไล่จากขอบล่างของม่านขึ้นไปจาง · ฉากมืดลงเหมือนกลางคืน + ดาวระยิบ
function auroraSys(e) {
  const R = rng(e.seed + 61), stars = Array.from({ length: 70 }, () => ({ x: R(), y: R(), s: 0.5 + R() * 1.2, ph: R() * TAU }));
  const bands = [{ hue: [80, 255, 160], y: 0.25, amp: 0.08, f: 1.3, sp: 0.25 }, { hue: [90, 220, 255], y: 0.38, amp: 0.06, f: 1.9, sp: -0.18 }, { hue: [190, 110, 255], y: 0.18, amp: 0.05, f: 2.4, sp: 0.15 }];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, t = (now - e.t0) / 1000;
      let X = 0, Y = 0, BW = W, BH = H;
      if (e.zone) { const b = e.zone.bb || (e.zone.bb = bbox(e.zone.pts)); const p = toS({ x: b.x0, y: b.y0 }); X = p.x; Y = p.y; BW = b.w * view.s; BH = b.h * view.s; }
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.2 + 0.08 * L) * k; ctx.fillStyle = "#06101e"; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (const s of stars) { ctx.globalAlpha = (0.3 + 0.3 * Math.sin(t * 2 + s.ph)) * k; ctx.fillStyle = "#dfe8ff"; ctx.fillRect(X + s.x * BW, Y + s.y * BH, s.s, s.s); }
      const cols = 70, colW = BW / cols;
      for (const [bi, b] of bands.entries()) {
        if (bi >= L + 1 && bi > 0 && L < 2) continue;
        for (let i = 0; i < cols; i++) {
          const u = i / cols, x = X + u * BW;
          const yb = Y + BH * (b.y + b.amp * Math.sin(u * b.f * TAU + t * b.sp * 4) + 0.03 * Math.sin(u * 13 + t * 1.7));
          const hgt = BH * (0.18 + 0.12 * Math.sin(u * 7 + t * 0.9 + bi));
          const inten = (0.5 + 0.5 * Math.sin(u * 5 - t * 1.2 + bi * 2)) * (0.22 + 0.08 * L) * k;
          const gr = ctx.createLinearGradient(0, yb, 0, yb - hgt);
          const [r, g, bl] = b.hue;
          gr.addColorStop(0, `rgba(${r},${g},${bl},${inten})`); gr.addColorStop(0.25, `rgba(${r},${g},${bl},${inten * 0.6})`); gr.addColorStop(1, `rgba(${r},${g},${bl},0)`);
          ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.fillRect(x, yb - hgt, colW + 1, hgt + 3);
        }
      }
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== 🌸 ซากุระร่วง / 🍂 ใบไม้ร่วง ===============
function petalSys(e, kind) {
  const ps = [];
  const pal = kind === "sakura" ? ["#ffc6d9", "#ffb3cb", "#ffd9e6", "#f7a6c1"] : ["#d9822b", "#c0452a", "#e3b23c", "#a8542a", "#8c6b2a"];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000, a = (e.dir * Math.PI) / 180, wind = 0.35 + 0.25 * L, wx = Math.cos(a) * wind, wy = Math.sin(a) * wind;
      ps.push(...fallSpawn(e, (5 + 7 * L) * k * dt, (p) => ({ x: p.x, y: p.y, h: rand(3, 6), vh: rand(0.35, 0.6), ph: rand(0, TAU), rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(2, 4), col: pal[Math.floor(Math.random() * pal.length)], sz: rand(0.8, 1.3), rest: 0 })));
      ctx.save(); if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      for (let j = ps.length - 1; j >= 0; j--) {
        const p = ps[j];
        if (p.h > 0) { p.h -= p.vh * dt; p.rot += p.vr * dt; } else { p.rest += dt; if (p.rest > 6) { ps[j] = ps[ps.length - 1]; ps.pop(); continue; } }
        const h = Math.max(0, p.h), sw = Math.sin(t * 1.5 + p.ph) * 0.5;
        const q = fallPos(p, h, wx + sw * 0.4, wy + Math.cos(t * 1.3 + p.ph) * 0.2);
        const s = (kind === "sakura" ? 0.09 : 0.13) * c * p.sz, fl = h > 0 ? Math.cos(t * p.flip + p.ph) : 0.6;
        const fade = p.h > 0 ? 1 : 1 - p.rest / 6;
        if (h > 0.2) { ctx.globalAlpha = 0.07 * k * Math.max(0, 1 - h / 6); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(q.gx, q.gy, s * 0.6, s * 0.3, 0, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(p.rot); ctx.scale(1, Math.max(0.15, Math.abs(fl)));
        ctx.globalAlpha = fade * 0.95 * k; ctx.fillStyle = p.col;
        ctx.beginPath();
        if (kind === "sakura") { ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.7, s * 0.7, 0, s); ctx.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.9, -s * 0.6, 0, -s); ctx.moveTo(0, -s); ctx.lineTo(-s * 0.15, -s * 0.75); ctx.lineTo(s * 0.15, -s * 0.75); }
        else { ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.8, -s * 0.1, 0, s); ctx.quadraticCurveTo(-s * 0.8, -s * 0.1, 0, -s); }
        ctx.fill();
        if (kind !== "sakura") { ctx.globalAlpha = fade * 0.5 * k; ctx.strokeStyle = "#5a3418"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s * 1.15); ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    },
  };
}
// =============== 🟣 ไอสีม่วง ===============
// ไอหมอกสีม่วงนุ่ม ๆ ลอยเอื่อยเรี่ยพื้น หายใจเข้าออกช้า ๆ + ละอองม่วงจาง ๆ ลอยขึ้นเล็กน้อย (ไม่มืด ไม่มีขอบจอดำ)
function miasmaSys(e) {
  const R = rng(e.seed + 13), blobs = [], motes = [];
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      while (blobs.length < 8 + 6 * L) blobs.push({ x: R() * W, y: R() * H, w: 3 + R() * 5, h: 1.6 + R() * 2.4, ph: R() * TAU, vx: (R() - 0.5) * 0.25, vy: (R() - 0.5) * 0.15, r: (R() - 0.5) * 0.8 });
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      for (const b of blobs) {
        b.x += b.vx * c * dt + Math.sin(t * 0.4 + b.ph) * 0.15 * c * dt; b.y += b.vy * c * dt;
        const w = b.w * c, h = b.h * c;
        if (b.x < -w) b.x += W + 2 * w; if (b.x > W + w) b.x -= W + 2 * w; if (b.y < -w) b.y += H + 2 * w; if (b.y > H + w) b.y -= H + 2 * w;
        const br = 1 + 0.1 * Math.sin(t * 0.6 + b.ph);
        ell(SP.purp, b.x, b.y, w * br, h * br, b.r, (0.35 + 0.12 * L) * k * (0.75 + 0.25 * Math.sin(t * 0.5 + b.ph)));
      }
      for (let n = (3 + 3 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) motes.push({ x: p.x, y: p.y, life: 0, ttl: rand(2.5, 4.5), sz: rand(0.4, 0.9) * dpi, ph: rand(0, TAU) }); }
      step(motes, dt, (p, f) => { p.y -= 0.25 * dpi * dt; p.x += Math.sin(t + p.ph) * 0.1 * dpi * dt; const q = toS(p); draw(SP.purp, q.x, q.y, p.sz * view.s * (1 + f), Math.sin(Math.PI * f) * 0.35 * k); });
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
// =============== 🌋 ภูเขาไฟระเบิด (เศษลาวาตกลงพื้น · สมจริง) ===============
// ก้อนลาวา 3 มิติ (เปลือกดำ รอยแตกเรือง) หมุนกลิ้งตกจากฟ้าเป็นวิถีเฉียง มีแสงร้อนรอบตัว หางไฟสั้น + ควันดำหนาเป็นทาง
// เงาบนพื้นคมขึ้นตามความใกล้ · กระแทก: แสงวาบ, หยดลาวาเหลวกระเซ็นเป็นวิถีโค้งแล้วติดพื้นเป็นจุด, ฝุ่นเถ้า, สั่นจอ (ก้อนใหญ่)
// แอ่งลาวาแผ่ออก 0.4 วิ รูปร่างไม่สม่ำเสมอ ผิวเดือดเป็นฟอง ค่อย ๆ เย็นจากขอบเข้ากลาง เกิดเปลือกดำมีรอยแตกเรือง มีไอร้อน/ควันลอย ก้อนหินจมอยู่กลางแอ่ง
// เถ้าถ่านโปรย · ฟ้าแดงหม่น
function volcanoSys(e) {
  const falling = [], pools = [], drops = [], spots = [], sparks = [], smoke = [], ash = [];
  const blob = (n, R) => Array.from({ length: n }, () => 0.7 + R() * 0.5);
  return {
    tick(dt, now) {
      const k = env(e, now), L = e.level, c = dpi * view.s, t = (now - e.t0) / 1000;
      for (let n = (0.7 + 0.9 * L) * k * dt; n > 0 && falling.length < 14; n--) {
        if (Math.random() > n) break;
        const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) });
        if (p) { const big = Math.random() < 0.25; falling.push({ x: p.x, y: p.y, life: 0, ttl: rand(1.2, 1.9), r: (big ? rand(0.3, 0.45) : rand(0.1, 0.24)) * dpi * (0.9 + 0.1 * L), h: rand(6, 9) * dpi, dx: rand(1.5, 3) * dpi, dy: rand(-0.6, 0.6) * dpi, g: Math.floor(Math.random() * 8), rx: rand(0, TAU), ry: rand(0, TAU), rz: rand(0, TAU), vr: [rand(-5, 5), rand(-5, 5), rand(-3, 3)], tr: [] }); }
      }
      ctx.save();
      if (e.zone) { zonePath(e.zone); ctx.clip(); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (0.1 + 0.06 * L) * k; ctx.fillStyle = "#2a0e06"; ctx.fillRect(0, 0, W, H);
      // จุดลาวาจากการกระเซ็น (ติดพื้น ค่อย ๆ ดับ)
      for (let i = spots.length - 1; i >= 0; i--) {
        const p = spots[i]; p.life += dt; const f = p.life / p.ttl; if (f >= 1) { spots[i] = spots[spots.length - 1]; spots.pop(); continue; }
        const q = toS(p), r = p.r * view.s;
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.7 * (1 - Math.max(0, f - 0.7) / 0.3) * k; ctx.fillStyle = "#1a1210";
        ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.7, p.a, 0, TAU); ctx.fill();
        const hot = Math.max(0, 1 - f * 2.2);
        if (hot > 0) { ctx.globalCompositeOperation = "lighter"; draw(SP.flame, q.x, q.y, r * 2.2, hot * k); }
      }
      // แอ่งลาวา
      for (let i = pools.length - 1; i >= 0; i--) {
        const p = pools[i]; p.life += dt; const f = p.life / p.ttl; if (f >= 1) { pools.splice(i, 1); continue; }
        const q = toS(p), grow = Math.min(1, p.life / 0.4), spread = 1 - (1 - grow) ** 3, R0 = p.r * view.s * spread;
        const cool = Math.min(1, f * 1.5), fade = f > 0.8 ? 1 - (f - 0.8) / 0.2 : 1, hot = (1 - cool) * fade * k;
        const shape = (sc) => { ctx.beginPath(); const n = p.sh.length; for (let j = 0; j <= n; j++) { const a = (j / n) * TAU, w = p.sh[j % n] + 0.05 * Math.sin(t * 2 + j + p.ph) * (1 - cool); const x = q.x + Math.cos(a) * R0 * w * sc, y = q.y + Math.sin(a) * R0 * w * sc * 0.72; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
        // ขอบเปลือกดำ (หินเย็น)
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.85 * fade * k; ctx.fillStyle = "#17100c"; shape(1); ctx.fill();
        // ลาวาเหลวกลางแอ่ง (หดลงเมื่อเย็น)
        if (hot > 0.01) {
          const inner = Math.max(0.05, 0.85 - cool * 0.8);
          ctx.save(); shape(inner); ctx.clip();
          const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R0 * inner);
          gr.addColorStop(0, `rgba(255,236,150,${hot})`); gr.addColorStop(0.45, `rgba(255,140,30,${hot})`); gr.addColorStop(1, `rgba(170,30,8,${hot * 0.9})`);
          ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.fillRect(q.x - R0, q.y - R0, R0 * 2, R0 * 2);
          // ฟองเดือด
          ctx.globalCompositeOperation = "lighter";
          for (let b = 0; b < 4; b++) { const ph = (t * 0.8 + p.ph + b * 0.37) % 1, a = p.ph * 7 + b * 2.1; draw(SP.ember, q.x + Math.cos(a) * R0 * 0.4 * inner, q.y + Math.sin(a) * R0 * 0.28 * inner, R0 * 0.25 * ph, (1 - ph) * hot); }
          ctx.restore();
          ctx.globalCompositeOperation = "lighter"; draw(SP.glowO, q.x, q.y, R0 * 4, hot * 0.55);
        }
        // รอยแตกเรืองบนเปลือก (ตอนกำลังเย็น)
        const crack = Math.sin(Math.PI * Math.min(1, cool * 1.1)) * fade * k;
        if (crack > 0.02) {
          ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = `rgba(255,${(90 + 80 * (1 - cool)) | 0},30,${0.7 * crack})`; ctx.lineWidth = Math.max(0.8, R0 * 0.04); ctx.lineCap = "round";
          ctx.beginPath(); for (const cr of p.cracks) { let x = q.x + cr[0] * R0, y = q.y + cr[1] * R0 * 0.72; ctx.moveTo(x, y); for (let s = 2; s < cr.length; s += 2) { x = q.x + cr[s] * R0; y = q.y + cr[s + 1] * R0 * 0.72; ctx.lineTo(x, y); } } ctx.stroke();
        }
        // ก้อนหินที่จมกลางแอ่ง
        ctx.globalCompositeOperation = "source-over";
        if (cool < 0.95) drawLava3D(p.g, q.x, q.y - p.rr * view.s * 0.3, p.rr * view.s * 0.9, p.rx, p.ry, p.rz, (1 - cool) * 0.8, fade * k);
        else { ctx.globalAlpha = fade * k; ctx.fillStyle = "#241812"; ctx.beginPath(); ctx.ellipse(q.x, q.y - p.rr * view.s * 0.3, p.rr * view.s * 0.8, p.rr * view.s * 0.6, 0, 0, TAU); ctx.fill(); }   // เย็นแล้ว: วาดแบบเบา
        if (Math.random() < (hot * 2.5 + crack * 0.6) * dt) smoke.push({ x: p.x + rand(-0.6, 0.6) * p.r, y: p.y, life: 0, ttl: rand(1.8, 3), sz: rand(0.35, 0.7) * dpi, steam: cool > 0.5 });
      }
      // ควัน/ไอร้อน
      ctx.globalCompositeOperation = "source-over";
      step(smoke, dt, (p, f) => { p.y -= (p.vy || 0.7) * dpi * dt; p.x += 0.2 * dpi * dt; const q = toS(p); draw(SP.smoke, q.x, q.y, p.sz * view.s * (1 + f * 2.4), Math.sin(Math.PI * f) * (p.steam ? 0.35 : 0.7) * k); });
      // ก้อนที่กำลังตก
      for (let i = falling.length - 1; i >= 0; i--) {
        const b = falling[i]; b.life += dt; const u = Math.min(1, b.life / b.ttl), q = toS(b);
        b.rx += b.vr[0] * dt; b.ry += b.vr[1] * dt; b.rz += b.vr[2] * dt;
        // เงา: จางและเบลอตอนอยู่สูง คมเมื่อใกล้พื้น
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = (0.15 + 0.45 * u * u) * k; ctx.fillStyle = "#000";
        ctx.beginPath(); ctx.ellipse(q.x, q.y, b.r * view.s * (1.6 - 0.7 * u), b.r * view.s * 0.6 * (1.6 - 0.7 * u), 0, 0, TAU); ctx.fill();
        const z = (1 - u * u) * b.h * view.s, x = q.x - (1 - u) * b.dx * view.s, y = q.y - (1 - u) * b.dy * view.s - z, rr = b.r * view.s;
        b.tr.push({ x, y }); if (b.tr.length > 8) b.tr.shift();
        if (Math.random() < dt * 14) smoke.push({ x: (x - view.x) / view.s, y: (y - view.y) / view.s, life: 0, ttl: rand(1, 1.6), sz: b.r * 1.8, vy: 0.2 });
        ctx.globalCompositeOperation = "lighter";
        b.tr.forEach((p, j) => draw(SP.flameRed, p.x, p.y, rr * (0.8 + j / 8), (j / b.tr.length) * 0.4 * k));
        draw(SP.glowO, x, y, rr * 6, 0.4 * k);
        ctx.globalCompositeOperation = "source-over";
        drawLava3D(b.g, x, y, rr, b.rx, b.ry, b.rz, 1, k);
        if (u >= 1) {
          falling.splice(i, 1);
          if (b.r > 0.26 * dpi) shake(1.5 + 3 * (b.r / dpi) * L);
          const R = rng((Math.random() * 1e9) | 0);
          // หยดลาวาเหลวกระเซ็น (วิถีโค้ง)
          for (let j = 0; j < 8 + 6 * L * (b.r / (0.25 * dpi)); j++) { const a = rand(0, TAU), s = rand(0.8, 2.2) * dpi * (b.r / (0.25 * dpi)) ** 0.5; drops.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, z: 0, vz: rand(1.5, 3.5) * dpi, sz: rand(0.04, 0.09) * dpi, life: 0, ttl: 3 }); }
          for (let j = 0; j < 6; j++) { const a = rand(0, TAU), s = rand(0.3, 0.9) * dpi; sparks.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, life: 0, ttl: rand(0.8, 1.4), sz: rand(0.4, 0.8) * dpi, dust: 1 }); }
          sparks.push({ x: b.x, y: b.y, life: 0, ttl: 0.3, sz: b.r * 7, flash: 1 });
          const cracks = Array.from({ length: 5 + Math.floor(R() * 4) }, () => { const a = R() * TAU, pts = []; let r = 0.15 + R() * 0.2, aa = a; for (let s = 0; s < 4; s++) { pts.push(Math.cos(aa) * r, Math.sin(aa) * r); r += 0.12 + R() * 0.15; aa += (R() - 0.5) * 0.7; } return pts; });
          pools.push({ x: b.x, y: b.y, r: b.r * rand(2, 2.8), rr: b.r, g: b.g, rx: b.rx, ry: b.ry, rz: b.rz, life: 0, ttl: rand(11, 16), ph: rand(0, TAU), sh: blob(14, R), cracks });
          if (pools.length > 40) pools.shift();
        }
      }
      // หยดลาวาที่ลอยอยู่
      ctx.globalCompositeOperation = "lighter";
      for (let i = drops.length - 1; i >= 0; i--) {
        const p = drops[i]; p.vz -= 9 * dpi * dt; p.z += p.vz * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const q = toS(p);
        if (p.z <= 0 && p.vz < 0) { drops[i] = drops[drops.length - 1]; drops.pop(); if (spots.length < 150) spots.push({ x: p.x, y: p.y, r: p.sz * rand(1.2, 2), a: rand(0, TAU), life: 0, ttl: rand(4, 7) }); continue; }
        draw(SP.ember, q.x, q.y - p.z * view.s, p.sz * view.s * 2.6, k); draw(SP.flame, q.x, q.y - p.z * view.s + p.vz * 0.01 * view.s, p.sz * view.s * 1.8, 0.5 * k);
      }
      step(sparks, dt, (p, f) => {
        const q = toS(p);
        if (p.flash) { draw(SP.glowO, q.x, q.y, p.sz * view.s, (1 - f) * 1.2 * k); return; }
        if (p.dust) { ctx.globalCompositeOperation = "source-over"; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.95; p.vy *= 0.95; draw(SP.dust, q.x, q.y, p.sz * view.s * (1 + f * 1.5), (1 - f) * 0.7 * k); ctx.globalCompositeOperation = "lighter"; }
      });
      // เถ้าถ่านโปรย
      ctx.globalCompositeOperation = "source-over";
      for (let n = (15 + 20 * L) * k * dt; n > 0; n--) { if (Math.random() > n) break; const p = e.zone ? randIn(e.zone) : toW({ x: rand(0, W), y: rand(0, H) }); if (p) ash.push({ x: p.x, y: p.y - 1.5 * dpi, life: 0, ttl: rand(2, 4), sz: rand(0.03, 0.07) * dpi, ph: rand(0, TAU), hot: Math.random() < 0.25 }); }
      step(ash, dt, (p, f) => { p.y += 0.5 * dpi * dt; p.x += Math.sin(t * 1.5 + p.ph) * 0.2 * dpi * dt; const q = toS(p);
        if (p.hot) { ctx.globalCompositeOperation = "lighter"; draw(SP.ember, q.x, q.y, p.sz * view.s * 3, Math.sin(Math.PI * f) * k); ctx.globalCompositeOperation = "source-over"; }
        else { ctx.globalAlpha = Math.sin(Math.PI * f) * 0.7 * k; ctx.fillStyle = "#2b2622"; ctx.fillRect(q.x, q.y, Math.max(1.5, p.sz * view.s), Math.max(1.5, p.sz * view.s)); } });
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
  };
}
const MAKERS = { fire: fireSys, quake: quakeSys, storm: stormSys, flood: floodSys, rocks: rocksSys, cloud: cloudSys, sand: sandSys, fog: fogSys, miasma: miasmaSys, volcano: volcanoSys, heat: heatSys, firefly: fireflySys, snow: snowSys, hail: hailSys, blood: bloodSys, meteor: meteorSys, tornado: tornadoSys, gas: gasSys, aurora: auroraSys, sakura: (e) => petalSys(e, "sakura"), leaves: (e) => petalSys(e, "leaves") };
// ---------- วงรอบวาด ----------
let last = performance.now(), gm = false;
// กันเบราว์เซอร์ค้าง: วาดไม่เกิน 30 เฟรม/วิ · ถ้าเฟรมก่อนใช้เวลานาน เว้นจังหวะให้เบราว์เซอร์ได้หายใจ (หน้า Owlbear ยังกดได้)
let nextAt = 0;
function frame(now) {
  if (now < nextAt) { requestAnimationFrame(frame); return; }
  const t0 = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const wall = Date.now();
  const live = effects.filter((e) => alive(e, wall));
  for (const id of [...sysById.keys()]) if (!live.some((e) => e.id === id)) sysById.delete(id);
  // ลำดับวาด: น้ำ → แผ่นดินไหว → หินตก → ไฟ → พายุ (พายุอยู่บนสุด)
  const order = { flood: 0, quake: 1, rocks: 2, miasma: 3, volcano: 3.5, heat: 3.8, firefly: 9, aurora: 0.5, gas: 3.2, blood: 6.5, hail: 6.6, snow: 6.7, meteor: 6.8, tornado: 6.9, sakura: 8.5, leaves: 8.5, fire: 4, sand: 5, storm: 6, fog: 7, cloud: 8 };
  for (const e of live.sort((a, b) => order[a.type] - order[b.type])) {
    let s = sysById.get(e.id);
    if (!s) { const mk = MAKERS[e.type]; if (!mk) continue; const ref = { ...e }; s = mk(ref); s.ref = ref; sysById.set(e.id, s); }
    else if (s.ref) { s.ref.dir = e.dir; s.ref.level = e.level; }      // GM เปลี่ยนทิศ/ความแรงสด
    try { s.tick(dt, wall); } catch (err) { console.error("Disasters", e.type, err); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    // GM เห็นขอบโซนจาง ๆ
    if (gm && e.zone) { ctx.save(); zonePath(e.zone); ctx.setLineDash([8, 6]); ctx.strokeStyle = "rgba(255,190,90,0.5)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore(); }
  }
  const cost = performance.now() - t0;
  nextAt = now + Math.max(33, cost * 3);   // เฟรมหนัก 40 ms → พัก 120 ms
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
