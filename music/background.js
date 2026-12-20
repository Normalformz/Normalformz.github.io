// เปิดแถบฟังเพลงเล็กๆ กลางขอบบนของจอให้ทุกคน และให้ GM เปลี่ยนเพลงอัตโนมัติเมื่อเปิดซีนที่ผูกเพลย์ลิสต์ไว้
import OBR from "@owlbear-rodeo/sdk";
import { STATE, SCENE, LISTEN_POP, emptyState, uid } from "./shared.js?v=1.5.0";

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
OBR.onReady(async () => {
  ready = true;
  openListener();
  OBR.broadcast.onMessage("th.scene-music/reopen", () => openListener());
  OBR.scene.onReadyChange(onSceneReady);
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
