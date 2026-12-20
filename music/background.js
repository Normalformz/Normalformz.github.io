// เปิดแถบฟังเพลงเล็กๆ กลางขอบบนของจอให้ทุกคน และให้ GM เปลี่ยนเพลงอัตโนมัติเมื่อเปิดซีนที่ผูกเพลย์ลิสต์ไว้
import OBR from "@owlbear-rodeo/sdk";
import { STATE, SCENE, LISTEN_POP, emptyState, uid } from "./shared.js?v=1.3.0";

let lastBeat = 0, openedAt = 0;
try { new BroadcastChannel("th.scene-music/hb").onmessage = () => { lastBeat = Date.now(); }; } catch { /* ignore */ }
async function openListener() {
  try {
    openedAt = Date.now();
    let w = await OBR.viewport.getWidth();
    if (!w || w < 200) w = window.top === window ? innerWidth : 1200;
    await OBR.popover.open({
      id: LISTEN_POP, url: "/music/listen.html", width: 300, height: 46,
      anchorReference: "POSITION", anchorPosition: { left: Math.round(w / 2), top: 10 },
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" }, transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      disableClickAway: true,
    });
  } catch (e) { console.warn("เปิดหน้าต่างเพลงไม่ได้", e); }
}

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
  const now = Date.now();
  if (ready && document.visibilityState !== "hidden" && now - openedAt > 8000 && now - lastBeat > 5000) openListener();
}, 2000);
OBR.onReady(async () => {
  ready = true;
  openListener();
  OBR.scene.onReadyChange(onSceneReady);
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
