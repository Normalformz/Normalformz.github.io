import OBR from "@owlbear-rodeo/sdk";
import { STATE, SOUND, AUDIO, alive } from "./shared.js?v=2.0.1";

// เสียงสภาพแวดล้อมสังเคราะห์สด (ไม่ต้องใช้ไฟล์เสียง) · GM คุมเปิด/ปิดและความดังของทุกคนจากแผง
// ปุ่มเล็กมุมขวาบนมีไว้แค่ "แตะเพื่อเปิดเสียง" ครั้งแรก (เบราว์เซอร์บังคับ) แล้วย่อหายไป
document.body.innerHTML = `<button id="b" style="all:unset;box-sizing:border-box;display:flex;align-items:center;gap:6px;width:100%;height:36px;padding:0 12px;border-radius:18px;background:rgba(20,18,26,.86);border:1px solid rgba(255,255,255,.18);color:#fff;font:600 12.5px 'Noto Sans Thai',system-ui,sans-serif;cursor:pointer;justify-content:center">🔇 แตะเพื่อเปิดเสียง</button>`;
const btn = document.getElementById("b");
let ac = null, master = null, noiseBuf = null, effects = [], snd = { on: true, vol: 0.8 }, small = false;
const chans = new Map(); // effect id → { stop(), level }
function noise() {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function src() { const s = ac.createBufferSource(); s.buffer = noise(); s.loop = true; s.start(0, Math.random() * 2); return s; }
function filt(type, f, q = 1) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function gain(v) { const g = ac.createGain(); g.gain.value = v; return g; }
function lfo(target, rate, depth) { const o = ac.createOscillator(); o.frequency.value = rate; const g = gain(depth); o.connect(g); g.connect(target); o.start(); return o; }
// เสียงสั้น ๆ (เปรี๊ยะ/ตูม/กราว)
function burst(type, f, dur, vol, q = 1) {
  const s = ac.createBufferSource(); s.buffer = noise();
  const b = filt(type, f, q), g = gain(0), t = ac.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
function thump(vol) {
  const o = ac.createOscillator(), g = gain(0), t = ac.currentTime;
  o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.35);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55);
}
function make(e) {
  const L = e.level, out = gain(0), nodes = [], timers = [];
  out.connect(master);
  const add = (...n) => { nodes.push(...n); return n[0]; };
  const every = (fn, min, max) => { const go = () => { fn(); timers.push(setTimeout(go, min + Math.random() * (max - min))); }; timers.push(setTimeout(go, Math.random() * max)); };
  if (e.type === "fire") {
    const s = add(src()), b = add(filt("bandpass", 900, 0.7)); s.connect(b); b.connect(out);
    const s2 = add(src()), lp = add(filt("lowpass", 220)); const g2 = add(gain(0.6)); s2.connect(lp); lp.connect(g2); g2.connect(out); // ไฟโหม
    every(() => burst("highpass", 2500 + Math.random() * 3000, 0.03 + Math.random() * 0.05, 0.25 * L), 40, 220 / L);   // เปรี๊ยะ
    out.gain.value = 0.18 + 0.08 * L;
  } else if (e.type === "storm") {
    const s = add(src()), b = add(filt("bandpass", 500, 0.8)); s.connect(b); b.connect(out); add(lfo(b.frequency, 0.15, 300));
    const wg = add(gain(0.9)); b.disconnect(); b.connect(wg); wg.connect(out); add(lfo(wg.gain, 0.23, 0.45));            // ลมหวีด
    const r = add(src()), hp = add(filt("highpass", 4500)), rg = add(gain(0.22 * L)); r.connect(hp); hp.connect(rg); rg.connect(out); // ฝน
    if (L >= 2) every(() => { burst("lowpass", 120, 2.5, 1.0 * L); burst("bandpass", 400, 1.2, 0.5); }, 8000, 15000);   // ฟ้าร้อง
    out.gain.value = 0.22 + 0.08 * L;
  } else if (e.type === "quake") {
    const s = add(src()), lp = add(filt("lowpass", 90, 0.9)), g = add(gain(1.4)); s.connect(lp); lp.connect(g); g.connect(out); add(lfo(g.gain, 2.3, 0.7));
    every(() => { thump(0.35 * L); burst("bandpass", 300 + Math.random() * 500, 0.25, 0.25 * L, 2); }, 350, 1100);       // ครืน + หินกระทบ
    out.gain.value = 0.35 + 0.15 * L;
  } else if (e.type === "flood") {
    const s = add(src()), lp = add(filt("lowpass", 700)), b = add(filt("bandpass", 350, 0.6)); s.connect(lp); lp.connect(b); b.connect(out); add(lfo(b.frequency, 0.3, 150));
    every(() => burst("bandpass", 600 + Math.random() * 900, 0.08, 0.12 * L, 4), 120, 500);                               // ฟองน้ำ
    out.gain.value = 0.25 + 0.08 * L;
  } else if (e.type === "cloud") {
    const s = add(src()), b = add(filt("bandpass", 350, 0.5)), g = add(gain(0.7)); s.connect(b); b.connect(g); g.connect(out); add(lfo(b.frequency, 0.08, 120)); add(lfo(g.gain, 0.11, 0.35)); // ลมเบา ๆ
    out.gain.value = 0.08 + 0.05 * L;
  } else if (e.type === "sand") {
    const s = add(src()), b = add(filt("bandpass", 650, 0.9)), g = add(gain(1)); s.connect(b); b.connect(g); g.connect(out); add(lfo(b.frequency, 0.2, 380)); add(lfo(g.gain, 0.15, 0.5)); // ลมหอน
    const h = add(src()), hp = add(filt("highpass", 3500)), hg = add(gain(0.35 * L)); h.connect(hp); hp.connect(hg); hg.connect(out); add(lfo(hg.gain, 0.15, 0.2));           // ทรายซ่า
    out.gain.value = 0.2 + 0.08 * L;
  } else if (e.type === "fog") {
    const s = add(src()), lp = add(filt("lowpass", 260, 0.5)), g = add(gain(0.8)); s.connect(lp); lp.connect(g); g.connect(out); add(lfo(g.gain, 0.06, 0.3)); // ลมนิ่ง ๆ อื้ออึง
    out.gain.value = 0.06 + 0.04 * L;
  } else if (e.type === "miasma") {
    const s = add(src()), b = add(filt("bandpass", 500, 0.6)), g = add(gain(0.6)); s.connect(b); b.connect(g); g.connect(out); add(lfo(b.frequency, 0.07, 150)); add(lfo(g.gain, 0.09, 0.3)); // ลมเอื่อย ๆ
    out.gain.value = 0.06 + 0.03 * L;
  } else if (e.type === "heat") {
    const s = add(src()), lp = add(filt("lowpass", 300, 0.5)), g = add(gain(0.7)); s.connect(lp); lp.connect(g); g.connect(out); add(lfo(g.gain, 0.05, 0.3));        // ลมร้อนนิ่ง ๆ
    const o = add(ac.createOscillator()); o.type = "sine"; o.frequency.value = 4200; const og = add(gain(0)); o.connect(og); og.connect(out); o.start();       // เสียงจักจั่นแผ่ว ๆ
    add(lfo(og.gain, 18, 0.012)); add(lfo(o.frequency, 0.3, 300));
    out.gain.value = 0.07 + 0.03 * L;
  } else if (e.type === "firefly") {
    const s = add(src()), lp = add(filt("lowpass", 400, 0.5)), g = add(gain(0.35)); s.connect(lp); lp.connect(g); g.connect(out);      // ลมกลางคืนเบา ๆ
    every(() => { const t = ac.currentTime, f = 4000 + Math.random() * 900; for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), gg = gain(0), st = t + i * 0.09; o.type = "sine"; o.frequency.value = f; gg.gain.setValueAtTime(0, st); gg.gain.linearRampToValueAtTime(0.05, st + 0.02); gg.gain.linearRampToValueAtTime(0, st + 0.06); o.connect(gg); gg.connect(out); o.start(st); o.stop(st + 0.08); } }, 700, 1800);   // จิ้งหรีด
    out.gain.value = 0.08 + 0.02 * L;
  } else if (e.type === "snow") {
    const s = add(src()), b = add(filt("bandpass", 700, 1.2)), g = add(gain(0.8)); s.connect(b); b.connect(g); g.connect(out); add(lfo(b.frequency, 0.12, 400)); add(lfo(g.gain, 0.17, 0.5));   // ลมหิมะหวีดหวิว
    out.gain.value = 0.1 + 0.06 * L;
  } else if (e.type === "hail") {
    const s = add(src()), hp = add(filt("highpass", 3000)), g = add(gain(0.25)); s.connect(hp); hp.connect(g); g.connect(out);
    every(() => burst("bandpass", 2500 + Math.random() * 3500, 0.025, 0.35 * L, 3), 15, 90 / L);    // เม็ดน้ำแข็งกระทบ
    out.gain.value = 0.16 + 0.06 * L;
  } else if (e.type === "blood") {
    const s = add(src()), b = add(filt("lowpass", 1400, 0.7)); s.connect(b); b.connect(out);         // ฝนหนัก ๆ
    every(() => { const o = ac.createOscillator(), gg = gain(0), t = ac.currentTime; o.type = "sine"; o.frequency.setValueAtTime(70, t); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.12, t + 1.2); gg.gain.exponentialRampToValueAtTime(0.0001, t + 4); o.connect(gg); gg.connect(out); o.start(t); o.stop(t + 4.1); }, 5000, 9000);   // เสียงต่ำน่ากลัว
    out.gain.value = 0.14 + 0.06 * L;
  } else if (e.type === "meteor") {
    const s = add(src()), lp = add(filt("lowpass", 150, 0.7)), g = add(gain(0.6)); s.connect(lp); lp.connect(g); g.connect(out);
    every(() => { burst("bandpass", 1200, 1.1, 0.25 * L, 0.5); setTimeout(() => { if (ac) { thump(0.7 + 0.2 * L); burst("lowpass", 120, 1.6, 0.9 * L); } }, 1000); }, 1500, 3500);   // หวือ → ตูม
    out.gain.value = 0.25 + 0.08 * L;
  } else if (e.type === "tornado") {
    const s = add(src()), lp = add(filt("lowpass", 260, 0.8)), g = add(gain(1)); s.connect(lp); lp.connect(g); g.connect(out); add(lfo(g.gain, 0.4, 0.35));      // คำราม
    const s2 = add(src()), b = add(filt("bandpass", 900, 2)), g2 = add(gain(0.4)); s2.connect(b); b.connect(g2); g2.connect(out); add(lfo(b.frequency, 0.3, 500));   // ลมหวีด
    out.gain.value = 0.22 + 0.08 * L;
  } else if (e.type === "gas") {
    const s = add(src()), lp = add(filt("lowpass", 300)), g = add(gain(0.4)); s.connect(lp); lp.connect(g); g.connect(out);
    every(() => { const o = ac.createOscillator(), gg = gain(0), t = ac.currentTime; o.type = "sine"; o.frequency.setValueAtTime(180 + Math.random() * 200, t); o.frequency.exponentialRampToValueAtTime(600 + Math.random() * 400, t + 0.08); gg.gain.setValueAtTime(0.12, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(gg); gg.connect(out); o.start(t); o.stop(t + 0.12); }, 120, 600 / L);   // ฟองผุด
    out.gain.value = 0.12 + 0.04 * L;
  } else if (e.type === "aurora") {
    for (const f of [220, 277.2, 329.6, 440]) { const o = add(ac.createOscillator()); o.type = "sine"; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004); const g = add(gain(0.05)); o.connect(g); g.connect(out); o.start(); add(lfo(g.gain, 0.05 + Math.random() * 0.08, 0.04)); }   // เสียงฟุ้งลอย
    out.gain.value = 0.06 + 0.02 * L;
  } else if (e.type === "sakura" || e.type === "leaves") {
    const s = add(src()), b = add(filt("bandpass", e.type === "leaves" ? 2200 : 900, 0.6)), g = add(gain(0.5)); s.connect(b); b.connect(g); g.connect(out); add(lfo(g.gain, 0.15, 0.4));   // ลมพัดใบไม้
    out.gain.value = 0.06 + 0.03 * L;
  } else if (e.type === "volcano") {
    const s = add(src()), lp = add(filt("lowpass", 120, 0.8)), g = add(gain(0.9)); s.connect(lp); lp.connect(g); g.connect(out); add(lfo(g.gain, 0.3, 0.3));          // ครืนต่ำ
    const h = add(src()), bp = add(filt("bandpass", 1800, 0.7)), hg = add(gain(0.22)); h.connect(bp); bp.connect(hg); hg.connect(out);                                 // ลาวาฉ่า
    every(() => { thump(0.3 + 0.15 * L); burst("bandpass", 900 + Math.random() * 900, 0.5, 0.35 * L, 1.2); burst("highpass", 3000, 0.25, 0.2 * L); }, 600 / L, 1800 / L); // ก้อนลาวากระแทก + ฉ่า
    out.gain.value = 0.28 + 0.08 * L;
  } else if (e.type === "rocks") {
    const s = add(src()), lp = add(filt("lowpass", 160)), g = add(gain(0.6)); s.connect(lp); lp.connect(g); g.connect(out);
    every(() => { thump(0.4 + 0.2 * L); burst("bandpass", 700 + Math.random() * 1500, 0.35, 0.35 * L, 1.5); }, 500 / L, 1600 / L);
    out.gain.value = 0.3 + 0.1 * L;
  }
  return { out, stop() { timers.forEach(clearTimeout); const t = ac.currentTime; out.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => { nodes.forEach((n) => { try { n.stop && n.stop(); n.disconnect(); } catch { /* ignore */ } }); out.disconnect(); }, 2000); } };
}
function sync() {
  if (!ac) return;
  const now = Date.now(), live = effects.filter((e) => alive(e, now));
  for (const [id, ch] of [...chans]) if (!live.some((e) => e.id === id)) { ch.stop(); chans.delete(id); }
  for (const e of live) if (!chans.has(e.id)) chans.set(e.id, make(e));
}
const level = () => (snd.on === false ? 0 : Math.max(0, Math.min(1, snd.vol === undefined ? 0.8 : +snd.vol)));
function applyVol() { if (master) master.gain.setTargetAtTime(level(), ac.currentTime, 0.15); }
// ต้องให้ผู้ใช้แตะครั้งแรกถ้าเบราว์เซอร์บล็อก · เปิดได้แล้ว (หรือ GM ปิดเสียง) → ย่อปุ่มให้หายไป
function label() {
  const need = (!ac || ac.state !== "running") && snd.on !== false;
  btn.textContent = "🔇 แตะเพื่อเปิดเสียง";
  btn.style.visibility = need ? "visible" : "hidden";
  if (need === small) { small = !need; OBR.popover.setWidth(AUDIO, need ? 168 : 1).catch(() => {}); OBR.popover.setHeight(AUDIO, need ? 40 : 1).catch(() => {}); }
}
btn.addEventListener("click", async () => {
  if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = gain(level()); master.connect(ac.destination); }
  if (ac.state !== "running") await ac.resume();
  applyVol(); sync(); label();
});
OBR.onReady(async () => {
  // ลองเปิดเสียงเองก่อน (บางเบราว์เซอร์อนุญาต)
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = gain(level()); master.connect(ac.destination); await ac.resume(); } catch { /* ignore */ }
  const read = (m) => { effects = ((m[STATE] || {}).list) || []; snd = m[SOUND] || { on: true, vol: 0.8 }; applyVol(); sync(); label(); };
  try { read(await OBR.scene.getMetadata()); } catch { /* ignore */ }
  OBR.scene.onMetadataChange(read);
  setInterval(() => { sync(); label(); }, 1000);
  label();
});
