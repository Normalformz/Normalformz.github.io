// หน้าต่างเสียงของ Attack FX: ผู้เล่นแตะ 1 ครั้งเพื่อปลดล็อกเสียง แล้วหน้าต่างนี้เล่นเสียงเวททั้งหมด (ของตัวเองและของคนอื่น)
import OBR from "@owlbear-rodeo/sdk";
import { SOUND_CH, SOUNDS } from "./spells.js?v=2.46.1";

const btn = document.getElementById("btn");
const MUTE_KEY = "th.invoker-fx/sound-muted";
let ctx = null, muted = false;
const buffers = {};
try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* ignore */ }

function render() {
  if (!ctx) { btn.className = "need"; btn.textContent = "🔇 แตะเพื่อเปิดเสียงเวท"; return; }
  btn.className = muted ? "off" : "";
  btn.textContent = muted ? "🔇 เสียงเวท: ปิด" : "🔊 เสียงเวท: เปิด";
}

async function load(spell) {
  if (buffers[spell]) return buffers[spell];
  const s = SOUNDS[spell];
  const res = await fetch(s.src);
  buffers[spell] = await ctx.decodeAudioData(await res.arrayBuffer());
  return buffers[spell];
}

async function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC();
  await ctx.resume();
  // เล่นเสียงเงียบสั้นๆ ให้ Safari ยอมปลดล็อก
  const src = ctx.createBufferSource(); src.buffer = ctx.createBuffer(1, 1, 22050); src.connect(ctx.destination); src.start(0);
  for (const k of Object.keys(SOUNDS)) load(k).catch(() => {});
}

btn.addEventListener("click", async () => {
  if (!ctx) { try { await unlock(); muted = false; } catch (e) { console.warn(e); } }
  else { muted = !muted; if (ctx.state !== "running") ctx.resume().catch(() => {}); }
  try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* ignore */ }
  render();
});

async function play(spell) {
  if (!ctx || muted || !SOUNDS[spell]) return;
  try {
    if (ctx.state !== "running") await ctx.resume();
    const buf = await load(spell);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = SOUNDS[spell].vol;
    src.connect(g).connect(ctx.destination); src.start(ctx.currentTime + (SOUNDS[spell].delay || 0), Math.min(SOUNDS[spell].skip || 0, buf.duration - 0.05));
  } catch (e) { console.warn("เล่นเสียงไม่ได้", e); }
}

OBR.onReady(() => {
  render();
  OBR.broadcast.onMessage(SOUND_CH, (e) => play(e.data && e.data.spell));
});
