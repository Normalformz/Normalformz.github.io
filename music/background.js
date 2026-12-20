// เปิดแถบฟังเพลงเล็กๆ กลางขอบบนของจอให้ทุกคน และให้ GM เปลี่ยนเพลงอัตโนมัติเมื่อเปิดซีนที่ผูกเพลย์ลิสต์ไว้
import OBR from "@owlbear-rodeo/sdk";
import { STATE, SCENE, LISTEN_POP, RTC, emptyState, uid } from "./shared.js?v=1.9.0";

let lastBeat = 0, openedAt = 0, info = { locked: true, tap: false }, lastErr = "";
const ch = (n) => { try { return new BroadcastChannel(n); } catch { return null; } };
const hbCh = ch("th.scene-music/hb"), stCh = ch("th.scene-music/status"), cmdCh = ch("th.scene-music/cmd");
if (hbCh) hbCh.onmessage = (e) => { lastBeat = Date.now(); if (e.data && typeof e.data === "object") info = e.data; };
const report = () => { try { stCh && stCh.postMessage({ err: lastErr, openedAt }); } catch { /* ignore */ } };
// แถบเพลงอยู่ใต้ขอบบน 64px กลางจอ (ตำแหน่งเดียวกับปุ่มเสียงของ Disasters ที่มองเห็นแน่นอน)
// ปิดก่อนแล้วเปิดใหม่ = ดันขึ้นมาบนสุด (หน้าต่างที่เปิดทีหลัง เช่น เลเยอร์เอฟเฟกต์เต็มจอของส่วนเสริมอื่น จะทับของที่เปิดก่อน)
async function openListener() {
  openedAt = Date.now();
  try {
    let w = await OBR.viewport.getWidth().catch(() => 0);
    if (!w || w < 200) w = 1200;
    await OBR.popover.close(LISTEN_POP).catch(() => {});
    await OBR.popover.open({
      id: LISTEN_POP, url: "/music/listen.html", width: 300, height: 46,
      anchorReference: "POSITION", anchorPosition: { left: Math.round(w / 2), top: 64 },
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" }, transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      disableClickAway: true, hidePaper: true,
    });
    lastErr = "";
  } catch (e) { lastErr = String((e && (e.message || e.error || e)) || "error").slice(0, 160); console.warn("เปิดหน้าต่างเพลงไม่ได้", e); }
  report();
}
if (cmdCh) cmdCh.onmessage = (e) => { if (e.data === "open") openListener(); else if (e.data === "status") report(); };

let lastScene = null;
async function onSceneReady(ready) {
  if (!ready) return;
  if ((await OBR.player.getRole()) !== "GM") return;
  const meta = await OBR.scene.getMetadata();
  const pl = meta[SCENE];
  if (!pl || !pl.auto || !Array.isArray(pl.tracks) || !pl.tracks.length) return;
  const sig = JSON.stringify(pl.tracks.map((t) => t.src));
  if (sig === lastScene) return;
  lastScene = sig;
  const room = await OBR.room.getMetadata();
  const st = room[STATE] || emptyState();
  const now = Date.now();
  st.tracks = pl.tracks.map((t) => ({ ...t, key: uid(), startedAt: now }));
  st.rev = (st.rev || 0) + 1;
  await OBR.room.setMetadata({ [STATE]: st });
}

// ถ้าแถบเพลงถูกปิด/หายไป (ไม่มีสัญญาณเกิน 5 วิ) เปิดใหม่ให้อัตโนมัติ
let ready = false;
document.addEventListener("visibilitychange", () => { lastBeat = Date.now(); });   // แท็บกลับมา: ให้เวลาแถบเพลงส่งสัญญาณก่อน
setInterval(() => {
  if (!ready || document.visibilityState === "hidden") return;
  const now = Date.now(), age = now - openedAt;
  if (age > 8000 && now - lastBeat > 5000) return openListener();                  // แถบหาย/ไม่ตอบ → เปิดใหม่
  if (info.locked && !info.tap && info.playing && age > 15000) openListener();                       // ยังไม่มีใครแตะ (ไม่มีเสียงให้เสีย) → ดันขึ้นบนสุดเป็นระยะ กันโดนเลเยอร์อื่นทับ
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
  if (isGMbg) { const st = (await OBR.room.getMetadata())[STATE]; if (st && st.live) setLive(null).catch(() => {}); }   // ของค้างจากรอบก่อน
  openListener();
  OBR.broadcast.onMessage("th.scene-music/reopen", () => openListener());
  OBR.scene.onReadyChange(onSceneReady);
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
