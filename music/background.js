// เปิดแถบฟังเสียงเล็ก ๆ ให้ทุกคน (แตะเปิดเสียง) + เป็นตัวกลางถ่ายทอดเสียงสดจากแท็บของ GM
import OBR from "@owlbear-rodeo/sdk";
import { STATE, LISTEN_POP, RTC, emptyState } from "./shared.js?v=2.0.2";

let lastBeat = 0, openedAt = 0, info = { locked: true, tap: false }, lastErr = "";
const ch = (n) => { try { return new BroadcastChannel(n); } catch { return null; } };
const hbCh = ch("th.scene-music/hb"), stCh = ch("th.scene-music/status"), cmdCh = ch("th.scene-music/cmd");
if (hbCh) hbCh.onmessage = (e) => { lastBeat = Date.now(); if (e.data && typeof e.data === "object") info = e.data; };
const report = () => { try { stCh && stCh.postMessage({ err: lastErr, openedAt }); } catch { /* ignore */ } };
// แถบเพลงอยู่ใต้ขอบบน 64px กลางจอ · เปิดครั้งเดียว ไม่ปิด-เปิดซ้ำเอง (v2.0.1: เคยวนปิด-เปิดจนเบราว์เซอร์ค้างตอนเปิดแผง)
let opening = false;
async function openListener(force = false) {
  if (opening) return;
  opening = true; openedAt = Date.now();
  try {
    let w = await OBR.viewport.getWidth().catch(() => 0);
    if (!w || w < 200) w = 1200;
    if (force) await OBR.popover.close(LISTEN_POP).catch(() => {});
    await OBR.popover.open({
      id: LISTEN_POP, url: "/music/listen.html", width: 300, height: 46,
      anchorReference: "POSITION", anchorPosition: { left: Math.round(w / 2), top: 64 },
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" }, transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      disableClickAway: true, hidePaper: true,
    });
    lastErr = "";
  } catch (e) { lastErr = String((e && (e.message || e.error || e)) || "error").slice(0, 160); console.warn("เปิดหน้าต่างเพลงไม่ได้", e); }
  opening = false;
  report();
}
if (cmdCh) cmdCh.onmessage = (e) => { if (e.data === "open" && wantBar) { tries = 0; openListener(true); } else if (e.data === "status") report(); };

// v2.0.2: แถบฟังเสียงมีเฉพาะผู้เล่น และเฉพาะตอน GM กำลังถ่ายทอด (ไม่มีการถ่ายทอด = ไม่มีหน้าต่างใด ๆ บนจอ)
// ผู้ใช้เจอจอค้างกดอะไรไม่ได้ตอนแถบเปิดค้างไว้ตลอด · ถ้าแถบหายระหว่างถ่ายทอด เปิดใหม่แบบเว้นระยะ สูงสุด 4 ครั้ง
let ready = false, tries = 0, actionOpen = false, wantBar = false, barOpen = false;
document.addEventListener("visibilitychange", () => { lastBeat = Date.now(); });
async function syncBar(m) {
  const st = (m || {})[STATE] || {};
  const want = !isGMbg && !!(st.live && st.live.sid);
  if (want === wantBar) return;
  wantBar = want; tries = 0;
  if (want) { lastBeat = Date.now(); barOpen = true; openListener(); }
  else if (barOpen) { barOpen = false; OBR.popover.close(LISTEN_POP).catch(() => {}); }
}
setInterval(() => {
  if (!ready || !wantBar || opening || actionOpen || document.visibilityState === "hidden") return;
  const now = Date.now();
  if (now - lastBeat < 4000) { tries = 0; return; }
  if (tries >= 4 || now - openedAt < 10000 * 2 ** tries) return;
  tries++; openListener();
}, 2000);
// ---------- ถ่ายทอดเสียงสด: GM background เป็นตัวกลางระหว่างหน้าต่าง relay (จับเสียงแท็บ) กับผู้เล่น ----------
// แผง GM เปิดหน้าต่าง relay แล้วส่ง MessagePort ให้ทั้ง relay และ background → คุยกันตรงได้แม้ปิดแผงไปแล้ว
let relayPort = null, liveSid = null, liveN = 0, lastPing = 0, isGMbg = false;
const liveCh = (() => { try { return new BroadcastChannel("th.scene-music/live"); } catch { return null; } })();
const liveStatus = () => { try { liveCh && liveCh.postMessage({ status: { on: !!liveSid, n: liveN, bridged: !!relayPort } }); } catch { /* ignore */ } };
async function setLive(v) {
  const m = await OBR.room.getMetadata(); const st = structuredClone(m[STATE] || emptyState());
  if (v) st.live = v; else delete st.live;
  st.rev = (st.rev || 0) + 1; await OBR.room.setMetadata({ [STATE]: st });
}
function clearLive() { if (!liveSid) return; liveSid = null; liveN = 0; setLive(null).catch(() => {}); liveStatus(); }
function onRelay(e) {
  const m = e.data || {};
  if (m.t === "ping") { lastPing = Date.now(); relayPort.postMessage({ t: "pong" }); }
  else if (m.t === "start") { liveSid = m.sid; lastPing = Date.now(); setLive({ sid: m.sid, since: Date.now() }).catch(() => {}); liveStatus(); }
  else if (m.t === "stop") clearLive();
  else if (m.t === "count") { liveN = m.n; liveStatus(); }
  else if (m.t === "offer" && liveSid && m.sid === liveSid) OBR.broadcast.sendMessage(RTC, m, { destination: "REMOTE" }).catch(() => {});
}
addEventListener("message", (e) => {
  if (e.origin !== location.origin || !isGMbg) return;
  const d = e.data || {};
  if (d.smFind && e.source) e.source.postMessage({ smHere: 1, nonce: d.smFind }, e.origin);
  if (d.smPort && e.ports && e.ports[0]) { try { relayPort && relayPort.close(); } catch { /* ignore */ } relayPort = e.ports[0]; relayPort.onmessage = onRelay; relayPort.start(); liveStatus(); }
});
if (liveCh) liveCh.onmessage = (e) => { const c = e.data && e.data.cmd; if (c === "stop") { try { relayPort && relayPort.postMessage({ t: "stop" }); } catch { /* ignore */ } clearLive(); } else if (c === "status") liveStatus(); };
setInterval(() => { if (liveSid && Date.now() - lastPing > 8000) clearLive(); }, 2000);   // หน้าต่าง relay ปิด/หลุด
OBR.onReady(async () => {
  ready = true;
  isGMbg = (await OBR.player.getRole().catch(() => "")) === "GM";
  OBR.broadcast.onMessage(RTC, (ev) => { const m = ev.data || {}; if (relayPort && liveSid && m.sid === liveSid && (m.t === "join" || m.t === "answer")) relayPort.postMessage(m); });
  if (isGMbg) { const st = (await OBR.room.getMetadata())[STATE]; if (st && (st.live || (st.tracks && st.tracks.length))) { const n = { ...st, tracks: [] }; delete n.live; n.rev = (n.rev || 0) + 1; OBR.room.setMetadata({ [STATE]: n }).catch(() => {}); } }   // ของค้างจากรอบก่อน
  try { actionOpen = await OBR.action.isOpen(); OBR.action.onOpenChange((o) => { actionOpen = o; if (!o) lastBeat = Date.now(); }); } catch { /* ignore */ }
  OBR.popover.close(LISTEN_POP).catch(() => {});   // ปิดแถบค้างจากเวอร์ชันก่อน
  syncBar(await OBR.room.getMetadata().catch(() => ({})));
  OBR.room.onMetadataChange((m) => syncBar(m));
  OBR.broadcast.onMessage("th.scene-music/reopen", () => { if (wantBar) { tries = 0; openListener(true); } });
});
