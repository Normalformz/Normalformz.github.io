// หน้าต่างฟังเพลง (ทุกคนมี): อ่านสถานะจาก room metadata แล้วเล่นทุกแทร็กพร้อมกัน ซิงก์ตำแหน่งตามเวลาที่ GM กดเล่น
// YouTube: ใช้ตัวเล่นถาวร 2 ตัว (deck) เปลี่ยนคลิปด้วย loadVideoById เพื่อให้ "การแตะ" ครั้งแรกในตัวเล่นยังใช้ได้ตลอด
// ถ้าเบราว์เซอร์บล็อกเสียงในคลิป หน้าต่างจะขยายให้แตะที่คลิปโดยตรง 1 ครั้ง
import OBR from "@owlbear-rodeo/sdk";
import { STATE, LISTEN_POP, emptyState, RTC, ICE, iceDone, plainSdp } from "./shared.js?v=1.9.0";

const $ = (id) => document.getElementById(id);
const BAR_H = 46, TAP_H = 136, BAR_W = 300;
// GM คุมเสียงของทุกคนคนเดียว: state.on (เปิด/ปิด) และ state.vol (0–1) · ผู้เล่นปรับเองไม่ได้
let unlocked = false, muted = false, master = 0.8, state = emptyState(), obrReady = false;
const pos = (t) => Math.max(0, (Date.now() - (t.startedAt || Date.now())) / 1000);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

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

// ---------- deck YouTube (ใช้ซ้ำ) ----------
window.__sm = { get decks() { return decks; }, get players() { return players; }, get live() { return live; } };   // ไว้ตรวจตอนทดสอบ
const decks = [0, 1].map((i) => {
  const box = document.createElement("div"); box.className = `deck d${i} hidden`; $("decks").appendChild(box);
  const host = document.createElement("div"); box.appendChild(host);
  return { i, box, host, yt: null, ready: false, owner: null, playing: false, needTap: false, timer: 0, wantKey: null };
});
let ytInit = null;
function initDecks() {
  if (ytInit) return ytInit;
  ytInit = loadYT().then((YT) => Promise.all(decks.map((d) => new Promise((res) => {
    d.yt = new YT.Player(d.host, {
      width: 220, height: 220,
      playerVars: { autoplay: 0, controls: 1, disablekb: 1, playsinline: 1, rel: 0, mute: 0, origin: location.origin },
      events: {
        onReady: () => { d.ready = true; res(); },
        onStateChange: (e) => {
          const S = YT.PlayerState;
          if (e.data === S.PLAYING) { d.playing = true; try { if (d.yt.isMuted()) d.yt.unMute(); } catch { /* ignore */ } if (d.owner) d.owner.err = ""; clearTimeout(d.timer); d.timer = setTimeout(() => checkDeck(d, 0), 600); render(); }
          else if (e.data === S.PAUSED || e.data === S.CUED || e.data === -1) { d.playing = false; }
          if (e.data === S.ENDED && d.owner && d.owner.t.loop !== false && !d.owner.t.src.list) { d.yt.seekTo(0, true); d.yt.playVideo(); }
        },
        onError: (e) => { if (d.owner) { d.owner.err = e.data === 101 || e.data === 150 || e.data === 153 ? "คลิปนี้ห้ามเล่นนอก YouTube · ลองคลิปอื่น" : e.data === 100 ? "ไม่พบคลิป" : "เล่นคลิปนี้ไม่ได้"; render(); } },
      },
    });
  }))));
  return ytInit;
}
// ตรวจว่าเล่นได้จริงไหม ถ้าไม่ขึ้น PLAYING ภายใน 2.5 วินาที = เบราว์เซอร์บล็อก → ขอให้แตะที่คลิป
function watchDeck(d) {
  clearTimeout(d.timer);
  d.timer = setTimeout(() => checkDeck(d, 0), 1200);
}
// YouTube มักเล่นแบบปิดเสียงเองเมื่อเบราว์เซอร์บล็อกเสียง (ขึ้นว่ากำลังเล่น แต่เงียบ) → สั่ง unMute แล้วตรวจซ้ำ ถ้ายังเงียบ/ไม่เล่น ขอให้แตะที่คลิป
function checkDeck(d, n) {
  if (!d.owner || !unlocked || muted || d.owner.err) return;
  let isM = false, st = -1;
  try { isM = d.yt.isMuted(); st = d.yt.getPlayerState(); } catch { /* ignore */ }
  if (isM) { try { d.yt.unMute(); } catch { /* ignore */ } }
  if (st !== 1 && st !== 3) { try { d.yt.playVideo(); } catch { /* ignore */ } }
  const bad = isM || (st !== 1 && st !== 3);
  if (!bad) { if (d.needTap) { d.needTap = false; layout(); } return; }
  if (n < 2) { d.timer = setTimeout(() => checkDeck(d, n + 1), 900); return; }
  if (!d.needTap) { d.needTap = true; layout(); }
  d.timer = setTimeout(() => checkDeck(d, n + 1), 1500);                 // ตรวจต่อจนกว่าจะมีเสียงจริง
}
function deckLoad(d, p) {
  const t = p.t;
  d.owner = p; d.playing = false; d.wantKey = p.key;
  const s = pos(t);
  d.yt.setVolume(0);
  if (t.src.list) {
    d.yt.loadPlaylist({ list: t.src.list, listType: "playlist", index: 0 });
    d.yt.setLoop(t.loop !== false);
  } else d.yt.loadVideoById({ videoId: t.src.v, startSeconds: 0 });
  // ซิงก์ตำแหน่งเมื่อรู้ความยาวคลิป
  if (s > 1 && !t.src.list) {
    let tries = 0;
    const sync = () => { if (d.wantKey !== p.key) return; const dur = d.yt.getDuration(); if (dur > 0) d.yt.seekTo(t.loop !== false ? pos(t) % dur : Math.min(pos(t), dur - 1), true); else if (tries++ < 20) setTimeout(sync, 300); };
    setTimeout(sync, 400);
  }
  if (!unlocked || muted) d.yt.pauseVideo();
  else watchDeck(d);
}
function makeYT(t, key) {
  const p = { key, t, cur: 0, target: 0, deck: null, err: "",
    setVol(v) { if (p.deck && p.deck.ready && p.deck.owner === p) p.deck.yt.setVolume(Math.round(Math.min(1, Math.max(0, v)) * 100)); },
    play() { const d = p.deck; if (d && d.ready && d.owner === p) { d.yt.playVideo(); watchDeck(d); } },
    destroy() { const d = p.deck; if (d && d.owner === p) { try { d.yt.stopVideo(); } catch { /* ignore */ } clearTimeout(d.timer); d.owner = null; d.needTap = false; d.playing = false; layout(); } },
  };
  initDecks().then(() => {
    if (p.dead) return;
    const d = decks.find((x) => !x.owner);
    if (!d) { p.err = "เล่น YouTube ซ้อนได้สูงสุด 2 คลิป"; render(); return; }
    p.deck = d; deckLoad(d, p);
  });
  return p;
}

// ---------- ไฟล์เสียง ----------
function makeFile(t, key) {
  const a = new Audio(); a.preload = "auto"; a.loop = t.loop !== false; a.src = t.src.url; a.volume = 0;
  const p = { key, t, cur: 0, target: 0, err: "", setVol(v) { a.volume = Math.min(1, Math.max(0, v)); }, play() { a.play().catch(() => {}); }, destroy() { a.pause(); a.removeAttribute("src"); a.load(); } };
  a.addEventListener("loadedmetadata", () => { const d = a.duration, s = pos(t); if (isFinite(d) && d > 0 && s > 1) a.currentTime = p.t.loop !== false ? s % d : Math.min(s, d - 0.1); if (unlocked && !muted) p.play(); });
  a.addEventListener("error", () => { p.err = "เปิดไฟล์ไม่ได้"; render(); });
  return p;
}

// ---------- ซิงก์กับสถานะ ----------
const players = new Map();
function sync() {
  const want = new Map(state.tracks.map((t) => [t.key, t]));
  for (const [k, p] of players) { const t = want.get(k); if (!t) { p.target = 0; p.leaving = true; } else { p.t = t; p.target = t.vol ?? 0.8; p.leaving = false; } }
  for (const [k, t] of want) if (!players.has(k)) { const p = t.src.type === "yt" ? makeYT(t, k) : makeFile(t, k); p.target = t.vol ?? 0.8; players.set(k, p); }
  render();
}

// เฟดเสียง 20 ครั้ง/วินาที
let last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = (now - last) / 1000; last = now;
  const fade = Math.max(0.2, state.fade || 2.5);
  for (const [k, p] of players) {
    const goal = unlocked && !muted ? p.target : 0;
    const step = dt / fade;
    p.cur = p.cur < goal ? Math.min(goal, p.cur + step) : Math.max(goal, p.cur - step);
    p.setVol(p.cur * master);
    if (p.leaving && p.cur <= 0.001) { p.dead = true; p.destroy(); players.delete(k); render(); }
  }
  if (live) live.audio.volume = unlocked && !muted ? master : 0;
}, 50);

// ---------- ถ่ายทอดเสียงสดจาก GM (WebRTC) ----------
// GM แชร์เสียงแท็บจากหน้าต่าง relay บนคอม → ผู้เล่นแต่ละคนต่อ peer ตรงกับ GM · GM ไม่ต้องรับเอง (ได้ยินแท็บตัวเองอยู่แล้ว)
let live = null, myId = "", isGM = false;
function stopLive() { if (!live) return; clearTimeout(live.timer); try { live.pc && live.pc.close(); } catch { /* ignore */ } live.audio.pause(); live.audio.srcObject = null; live = null; layout(); }
function liveSync() {
  const L = state.live;
  if (!obrReady || isGM || !L || !L.sid) return stopLive();
  if (live && live.sid === L.sid) return;
  stopLive();
  const audio = new Audio(); audio.autoplay = true;
  live = { sid: L.sid, pc: null, audio, connected: false, timer: 0 };
  OBR.broadcast.sendMessage(RTC, { t: "join", sid: L.sid, from: myId }, { destination: "REMOTE" }).catch(() => {});
  live.timer = setTimeout(() => { if (live && live.sid === L.sid && !live.connected) { stopLive(); setTimeout(liveSync, 500); } }, 15000);   // ไม่ติดใน 15 วิ → ขอใหม่
  layout();
}
async function onRtc(m) {
  if (!m || m.to !== myId || !live || m.sid !== live.sid || m.t !== "offer") return;
  const L = live;
  try { L.pc && L.pc.close(); } catch { /* ignore */ }
  const pc = new RTCPeerConnection({ iceServers: ICE }); L.pc = pc;
  pc.ontrack = (e) => { L.audio.srcObject = e.streams[0] || new MediaStream([e.track]); if (unlocked && !muted) L.audio.play().catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (live !== L) return;
    if (pc.connectionState === "connected") { L.connected = true; clearTimeout(L.timer); layout(); }
    if (pc.connectionState === "failed" || pc.connectionState === "closed") { L.connected = false; layout(); setTimeout(() => { if (live === L) { stopLive(); liveSync(); } }, 3000); }
  };
  await pc.setRemoteDescription(m.sdp);
  await pc.setLocalDescription(await pc.createAnswer());
  await iceDone(pc);
  OBR.broadcast.sendMessage(RTC, { t: "answer", sid: L.sid, from: myId, sdp: plainSdp(pc.localDescription) }, { destination: "REMOTE" }).catch(() => {});
}

// ---------- หน้าตา ----------
// แถบแสดงเฉพาะตอนต้องให้ผู้เล่นทำอะไร (แตะเปิดเสียง / แตะคลิป / มีปัญหา) นอกนั้นย่อเหลือ 1×1 ซ่อนไว้
let shownSize = "";
function layout() {
  const need = decks.filter((d) => d.needTap && d.owner);
  decks.forEach((d) => d.box.classList.toggle("hidden", !need.includes(d)));
  decks[0].box.classList.toggle("pair", need.length > 1);
  const on = need.length > 0;
  $("tap").classList.toggle("on", on);
  const err = [...players.values()].some((p) => p.err && !p.leaving);
  const show = (!unlocked && (state.tracks.length > 0 || !!live) && !muted) || on || (err && !muted);   // ยังไม่มีเพลง = ไม่ต้องโชว์ปุ่มแตะ
  document.body.classList.toggle("off", !show);
  const w = !show ? 1 : on ? Math.max(BAR_W, need.length * 156 + 18) : BAR_W, h = !show ? 1 : on ? BAR_H + TAP_H : BAR_H;
  const key = w + "x" + h;
  if (key !== shownSize && obrReady) { shownSize = key; OBR.popover.setHeight(LISTEN_POP, h).catch(() => {}); OBR.popover.setWidth(LISTEN_POP, w).catch(() => {}); }
  render();
}
function render() {
  $("bar").classList.toggle("need", !unlocked);
  const err = [...players.values()].find((p) => p.err && !p.leaving);
  $("title").innerHTML = !unlocked ? "แตะเพื่อเปิดเพลงประกอบ"
    : err ? `⚠️ ${esc(err.t.title || "")} <small>${err.err}</small>`
    : decks.some((d) => d.needTap && d.owner) ? "แตะที่คลิป YouTube ด้านล่าง"
    : live ? (live.connected ? "📡 กำลังฟังเสียงสดจาก GM" : "📡 กำลังต่อเสียงสดจาก GM…")
    : "เปิดเสียงแล้ว";
}

function unlock() {
  if (unlocked) return;
  unlocked = true;
  if (!muted) for (const p of players.values()) p.play();
  if (live && !muted) live.audio.play().catch(() => {});
  layout();
}
$("bar").addEventListener("click", (e) => { if (!unlocked) { unlock(); e.stopPropagation(); } });
// GM เปิด/ปิดเสียงของทุกคน
function applyMaster() {
  const was = muted;
  muted = state.on === false;
  master = Math.min(1, Math.max(0, state.vol ?? 0.8));
  if (was === muted) return;
  if (!muted) { if (unlocked) { for (const p of players.values()) p.play(); if (live) live.audio.play().catch(() => {}); } }
  else { for (const p of players.values()) if (p.deck && p.deck.owner === p) setTimeout(() => muted && p.deck.yt.pauseVideo(), (state.fade || 2.5) * 1000); decks.forEach((d) => (d.needTap = false)); }
  layout();
}

// บอก background ว่าแถบเพลงยังเปิดอยู่ (ถ้าเงียบไป background จะเปิดใหม่ให้)
const hb = (() => { try { return new BroadcastChannel("th.scene-music/hb"); } catch { return null; } })();
setInterval(() => { try { hb && hb.postMessage({ locked: !unlocked, tap: decks.some((d) => d.needTap && d.owner), playing: state.tracks.length + (live ? 1 : 0) }); } catch { /* ignore */ } }, 1000);
OBR.onReady(async () => {
  obrReady = true;
  [myId, isGM] = await Promise.all([OBR.player.getConnectionId().catch(() => Math.random().toString(36).slice(2)), OBR.player.getRole().then((r) => r === "GM").catch(() => false)]);
  OBR.broadcast.onMessage(RTC, (ev) => { onRtc(ev.data).catch(() => {}); });
  const apply = (m) => { state = m[STATE] || emptyState(); applyMaster(); sync(); liveSync(); layout(); };
  apply(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(apply);
});
layout();
