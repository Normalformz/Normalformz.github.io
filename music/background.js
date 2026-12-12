// เปิดแถบฟังเพลงเล็กๆ กลางขอบบนของจอให้ทุกคน และให้ GM เปลี่ยนเพลงอัตโนมัติเมื่อเปิดซีนที่ผูกเพลย์ลิสต์ไว้
import OBR from "@owlbear-rodeo/sdk";
import { STATE, SCENE, LISTEN_POP, emptyState, uid } from "./shared.js";

async function openListener() {
  try {
    const w = await OBR.viewport.getWidth();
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

OBR.onReady(async () => {
  openListener();
  OBR.scene.onReadyChange(onSceneReady);
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
