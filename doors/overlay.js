// วงวาร์ปค้างที่ประตูทุกบาน (ทุกคนเห็น) · หน้าต่างโปร่งใสเต็มจอ ตามตำแหน่งแผนที่แม้เลื่อน/ซูม · วาดทับทุกอย่าง
import OBR from "@owlbear-rodeo/sdk";
import { createStage } from "../effects.js?v=1.18.7";
import { META, SHOW, FOGM, isDoor } from "./shared.js?v=1.18.7";

const view = { x: 0, y: 0, s: 1, ok: false };
(function tick() {
  Promise.all([OBR.viewport.getPosition(), OBR.viewport.getScale()]).then(([p, s]) => { view.x = p.x; view.y = p.y; view.s = s; view.ok = true; }).catch(() => {}).finally(() => requestAnimationFrame(tick));
})();

OBR.onReady(async () => {
  const stage = createStage(document.body);
  // วงวาร์ปวาดทับทุกอย่าง (ไม่เจาะรูหลังโทเคน) เพื่อให้เห็นแน่นอนทุกฝั่ง ไม่ว่าภาพแผนที่จะอยู่ชั้นไหน
  let dpi = await OBR.scene.grid.getDpi().catch(() => 150);
  OBR.scene.grid.onChange((g) => { dpi = g.dpi || dpi; });
  const pos = new Map();   // doorId → {x,y}
  const size = new Map();  // doorId → อัตราส่วนขนาด (1 = 0.9 ช่อง)
  const live = new Map();  // doorId → handle
  let show = true;
  const gm = (await OBR.player.getRole().catch(() => "PLAYER")) === "GM";
  const sync = (items) => {
    const doors = (items || []).filter(isDoor);
    const pairs = {};
    for (const d of doors) (pairs[d.metadata[META].pair] ||= []).push(d);
    const want = new Set();
    if (show) for (const d of doors) if ((pairs[d.metadata[META].pair].length >= 2 || d.metadata[META].x) && (gm || !d.metadata[META].hid)) { want.add(d.id); if (!pos.has(d.id)) pos.set(d.id, { x: d.position.x, y: d.position.y }); size.set(d.id, Math.max(0.25, Math.min(4, ((d.width || dpi * 0.9) * Math.abs((d.scale && d.scale.x) || 1)) / (dpi * 0.9)))); }
    // ใช้จุดกลางของกรอบจริงบนแผนที่ (แม่นแม้จุดประตูถูกผูกกับภาพ)
    if (want.size) OBR.scene.items.getItems([...want]).then(async (list) => { for (const d of list) { try { const b = await OBR.scene.items.getItemBounds([d.id]); pos.set(d.id, { x: b.center.x, y: b.center.y }); } catch { pos.set(d.id, { x: d.position.x, y: d.position.y }); } } }).catch(() => {});
    for (const id of want) if (!live.has(id)) {
      live.set(id, stage.cast({ spell: "warp_idle", sx: 0, sy: 0, rpx: 1, persist: true, follow: () => { const p = pos.get(id); return view.ok && p ? { sx: p.x * view.s + view.x, sy: p.y * view.s + view.y, rpx: dpi * view.s * (size.get(id) || 1) } : null; } }));
    }
    for (const [id, h] of live) if (!want.has(id)) { h && h.release(); live.delete(id); }
  };
  // โหมด "หมอกบังวงวาร์ป" ใช้แท่นในฉากแทน → หน้าต่างนี้ไม่วาดอะไร (กันหน้าต่างเก่าค้าง)
  const meta = async () => { try { const m = await OBR.scene.getMetadata(); show = m[SHOW] !== false && m[FOGM] === false; } catch { /* ignore */ } };
  await meta();
  sync(await OBR.scene.items.getItems().catch(() => []));
  OBR.scene.items.onChange(sync);
  OBR.scene.onMetadataChange(async (m) => { const s = m[SHOW] !== false && m[FOGM] === false; if (s !== show) { show = s; sync(await OBR.scene.items.getItems()); } });
});
