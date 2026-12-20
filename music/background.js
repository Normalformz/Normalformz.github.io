// GM เปลี่ยนเพลงอัตโนมัติเมื่อเปิดซีนที่ผูกเพลย์ลิสต์ไว้ (ตัวเล่นเพลงอยู่ในแผง Scene Music)
import OBR from "@owlbear-rodeo/sdk";
import { STATE, SCENE, LISTEN_POP, emptyState, uid } from "./shared.js?v=1.6.0";

// ตัวเล่นเพลงอยู่ในแผง Scene Music แล้ว (ผู้ใช้ขอ v1.6.0) · ปิดหน้าต่างลอยแบบเก่าที่อาจค้าง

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
OBR.onReady(async () => {
  OBR.popover.close(LISTEN_POP).catch(() => {});
  OBR.scene.onReadyChange(onSceneReady);
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
