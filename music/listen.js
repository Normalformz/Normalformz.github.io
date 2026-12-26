// แถบฟังเสียง (ทุกคน): รับเสียงสดจากแท็บของ GM ผ่าน WebRTC · โผล่เฉพาะตอนต้องแตะเปิดเสียง (เบราว์เซอร์บังคับ) แล้วซ่อนตัว
// GM คุมเปิด/ปิดและความดังของทุกคน (state.on / state.vol) · GM เองไม่รับ (ได้ยินแท็บตัวเองอยู่แล้ว)
import OBR from "@owlbear-rodeo/sdk";
import { STATE, LISTEN_POP, emptyState, RTC, getIce, iceDone, plainSdp } from "./shared.js?v=2.2.0";

const $ = (id) => document.getElementById(id);
const BAR_W = 300, BAR_H = 46;
let unlocked = false, blocked = false, muted = false, master = 0.8, state = emptyState(), obrReady = false;
let live = null, myId = "", isGM = false;
window.__sm = { get live() { return live; } };   // ไว้ตรวจตอนทดสอบ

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
  const pc = new RTCPeerConnection({ iceServers: await getIce() }); if (live !== L) { pc.close(); return; } L.pc = pc;
  pc.ontrack = (e) => { L.audio.srcObject = e.streams[0] || new MediaStream([e.track]); if (!muted) tryPlay(); };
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
setInterval(() => { if (live) live.audio.volume = unlocked && !muted ? master : 0; }, 100);

let shownSize = "";
function layout() {
  const show = !unlocked && blocked && !!live && !muted;   // โชว์แถบเฉพาะตอนเบราว์เซอร์ไม่ยอมให้เล่นเอง
  document.body.classList.toggle("off", !show);
  const w = show ? BAR_W : 1, h = show ? BAR_H : 1, key = w + "x" + h;
  if (key !== shownSize && obrReady) { shownSize = key; OBR.popover.setHeight(LISTEN_POP, h).catch(() => {}); OBR.popover.setWidth(LISTEN_POP, w).catch(() => {}); }
  $("bar").classList.toggle("need", !unlocked);
  $("title").textContent = !unlocked ? "แตะเพื่อเปิดเพลงประกอบ" : live && live.connected ? "📡 กำลังฟังเสียงจาก GM" : "📡 กำลังต่อเสียงจาก GM…";
}
function unlock() { if (unlocked) return; unlocked = true; blocked = false; if (live && !muted) live.audio.play().catch(() => {}); layout(); }
// v2.1: ลองเล่นเองทันที (ไม่ต้องแตะ) · ถ้าเบราว์เซอร์บล็อกค่อยโชว์แถบ "แตะเพื่อเปิดเพลง"
function tryPlay() {
  if (!live || muted) return;
  const a = live.audio; a.volume = master;
  a.play().then(() => { unlocked = true; blocked = false; layout(); }).catch(() => { blocked = true; layout(); });
}
$("bar").addEventListener("click", unlock);
function applyMaster() {
  muted = state.on === false;
  master = Math.min(1, Math.max(0, state.vol ?? 0.8));
  if (!muted && live) { if (unlocked) live.audio.play().catch(() => {}); else if (live.audio.srcObject) tryPlay(); }
}

// บอก background ว่าแถบยังเปิดอยู่ (ถ้าเงียบไป background จะเปิดใหม่ให้)
const hb = (() => { try { return new BroadcastChannel("th.scene-music/hb"); } catch { return null; } })();
setInterval(() => { try { hb && hb.postMessage({ locked: !unlocked, tap: false, playing: live ? 1 : 0 }); } catch { /* ignore */ } }, 1000);
OBR.onReady(async () => {
  obrReady = true;
  [myId, isGM] = await Promise.all([OBR.player.getConnectionId().catch(() => Math.random().toString(36).slice(2)), OBR.player.getRole().then((r) => r === "GM").catch(() => false)]);
  OBR.broadcast.onMessage(RTC, (ev) => { onRtc(ev.data).catch(() => {}); });
  const apply = (m) => { state = m[STATE] || emptyState(); applyMaster(); liveSync(); layout(); };
  apply(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(apply);
});
layout();
