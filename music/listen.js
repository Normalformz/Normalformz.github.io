// หน้าต่างฟังเพลง (ทุกคนมี): อ่านสถานะจาก room metadata แล้วเล่นทุกแทร็กพร้อมกัน ซิงก์ตำแหน่งตามเวลาที่ GM กดเล่น
import OBR from "@owlbear-rodeo/sdk";
import { STATE, emptyState } from "./shared.js";

const $ = (id) => document.getElementById(id);
const VOL_KEY = "th.scene-music/vol", MUTE_KEY = "th.scene-music/mute";
let unlocked = false, muted = false, master = 0.7, state = emptyState();
try { master = +(localStorage.getItem(VOL_KEY) ?? 70) / 100; muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* ignore */ }
$("vol").value = Math.round(master * 100);

// ---------- YouTube IFrame API ----------
let ytReady = null;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res) => {
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
  });
  return ytReady;
}

// ---------- ตัวเล่นต่อแทร็ก ----------
const players = new Map(); // key -> player
const pos = (t) => Math.max(0, (Date.now() - (t.startedAt || Date.now())) / 1000);

function makeFile(t) {
  const a = new Audio(); a.preload = "auto"; a.loop = t.loop !== false; a.src = t.src.url; a.volume = 0;
  const p = { t, cur: 0, target: 0, ok: false, setVol(v) { a.volume = Math.min(1, Math.max(0, v)); }, play() { a.play().catch(() => {}); }, destroy() { a.pause(); a.removeAttribute("src"); a.load(); } };
  a.addEventListener("loadedmetadata", () => { const d = a.duration; const s = pos(t); if (isFinite(d) && d > 0 && s > 1) a.currentTime = p.t.loop !== false ? s % d : Math.min(s, d - 0.1); p.ok = true; if (unlocked) p.play(); });
  a.addEventListener("error", () => { p.err = "เปิดไฟล์ไม่ได้"; render(); });
  return p;
}

function makeYT(t) {
  const host = document.createElement("div"); $("yt").appendChild(host);
  const p = { t, cur: 0, target: 0, ok: false, yt: null, setVol(v) { if (p.ok) p.yt.setVolume(Math.round(Math.min(1, Math.max(0, v)) * 100)); }, play() { if (p.ok) p.yt.playVideo(); }, destroy() { try { p.yt && p.yt.destroy(); } catch { /* ignore */ } host.remove(); } };
  loadYT().then((YT) => {
    if (p.dead) return;
    const pv = { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0 };
    if (t.src.list) { pv.listType = "playlist"; pv.list = t.src.list; if (t.loop !== false) pv.loop = 1; }
    p.yt = new YT.Player(host, {
      width: 220, height: 220, videoId: t.src.v || undefined, playerVars: pv,
      events: {
        onReady: () => {
          p.ok = true; p.yt.setVolume(0);
          const d = p.yt.getDuration(), s = pos(t);
          if (!t.src.list && d > 0 && s > 1) p.yt.seekTo(t.loop !== false ? s % d : Math.min(s, d - 1), true);
          if (unlocked) p.yt.playVideo();
        },
        onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED && p.t.loop !== false && !p.t.src.list) { p.yt.seekTo(0, true); p.yt.playVideo(); } if (e.data === YT.PlayerState.PLAYING) { p.err = ""; render(); } },
        onError: (e) => { p.err = e.data === 101 || e.data === 150 ? "เจ้าของคลิปไม่อนุญาตให้ฝัง" : "เล่นคลิปนี้ไม่ได้"; render(); },
      },
    });
  });
  return p;
}

function sync() {
  const want = new Map(state.tracks.map((t) => [t.key, t]));
  for (const [k, p] of players) {
    const t = want.get(k);
    if (!t) p.target = 0, p.leaving = true;
    else { p.t = t; p.target = t.vol ?? 0.8; if (p.src && p.t.src.url) { /* noop */ } }
  }
  for (const [k, t] of want) if (!players.has(k)) {
    const p = t.src.type === "yt" ? makeYT(t) : makeFile(t);
    p.target = t.vol ?? 0.8; players.set(k, p);
  }
  render();
}

// เฟดเสียงทุกเฟรม (20 ครั้ง/วินาที)
let last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = (now - last) / 1000; last = now;
  const fade = Math.max(0.2, state.fade || 2.5);
  for (const [k, p] of players) {
    const goal = unlocked && !muted ? p.target : 0;
    const step = dt / fade * Math.max(0.3, Math.abs(goal - p.cur) > 0 ? 1 : 0);
    p.cur = p.cur < goal ? Math.min(goal, p.cur + step) : Math.max(goal, p.cur - step);
    p.setVol(p.cur * master);
    if (p.leaving && p.cur <= 0.001) { p.dead = true; p.destroy(); players.delete(k); render(); }
  }
}, 50);

function render() {
  const bar = $("bar");
  bar.classList.toggle("need", !unlocked);
  $("btn").textContent = !unlocked ? "🎵" : muted ? "🔇" : "🔊";
  const live = state.tracks;
  const err = [...players.values()].find((p) => p.err);
  $("title").innerHTML = !unlocked ? "แตะเพื่อเปิดเพลงประกอบ"
    : err ? `⚠️ ${esc(err.t.title || "")} <small>${err.err}</small>`
    : live.length ? live.map((t) => esc(t.title || "เพลง")).join(" · ") + (muted ? " <small>(ปิดเสียง)</small>" : "")
    : "<small>ยังไม่มีเพลง</small>";
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function unlock() {
  if (unlocked) return;
  unlocked = true;
  for (const p of players.values()) p.play();
  render();
}
$("bar").addEventListener("click", (e) => { if (!unlocked) { unlock(); e.stopPropagation(); } });
$("btn").addEventListener("click", (e) => {
  e.stopPropagation();
  if (!unlocked) return unlock();
  muted = !muted; try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* ignore */ }
  if (!muted) for (const p of players.values()) p.play();
  render();
});
$("vol").addEventListener("click", (e) => e.stopPropagation());
$("vol").addEventListener("input", () => { master = $("vol").value / 100; try { localStorage.setItem(VOL_KEY, $("vol").value); } catch { /* ignore */ } if (!unlocked) unlock(); });

OBR.onReady(async () => {
  const apply = (m) => { state = m[STATE] || emptyState(); sync(); };
  apply(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(apply);
});
render();
