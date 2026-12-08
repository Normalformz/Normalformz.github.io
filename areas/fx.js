// Overlay ของ Area FX: วาดเอฟเฟกต์ตามไอเทมพื้นที่ในฉาก
// ย้าย/ปรับขนาดไอเทมด้วยเครื่องมือเลือกของ Owlbear แล้วเอฟเฟกต์ตามไปเอง · ลบไอเทม = เอฟเฟกต์จางหาย
import OBR from "@owlbear-rodeo/sdk";
import { createStage } from "../effects.js";
import { trackTokens } from "../tokens.js";
import { ZONE_META, isZoneItem, zoneTint } from "./shared.js";

const view = { x: 0, y: 0, s: 1, ok: false };
function poll() {
  let busy = false;
  (function tick() {
    if (!busy) {
      busy = true;
      Promise.all([OBR.viewport.getPosition(), OBR.viewport.getScale()])
        .then(([p, s]) => { view.x = p.x; view.y = p.y; view.s = s; view.ok = true; })
        .catch(() => {})
        .finally(() => { busy = false; });
    }
    requestAnimationFrame(tick);
  })();
}

OBR.onReady(async () => {
  const stage = createStage(document.body);
  stage.setHoles(trackTokens(OBR, view));   // พื้นที่อยู่หลังโทเคน
  poll();
  const live = {}; // id → { h, key, geo:{x,y,u,visible} }

  async function sync(items) {
    const zones = items.filter(isZoneItem);
    const ids = new Set(zones.map((z) => z.id));
    for (const id of Object.keys(live)) if (!ids.has(id)) { live[id].h?.release(); delete live[id]; }
    for (const it of zones) {
      const m = it.metadata[ZONE_META] || {};
      let b;
      try { b = await OBR.scene.items.getItemBounds([it.id]); } catch { continue; }
      const isCells = m.shape === "cells" && Array.isArray(m.cells) && m.cols > 0 && m.rows > 0;
      // หน่วยของเอฟเฟกต์: วงกลม = รัศมี · บล็อก = 2 ช่อง
      const cw = isCells ? b.width / m.cols : 0, ch = isCells ? b.height / m.rows : 0;
      const u = isCells ? 2 * cw : Math.min(b.width, b.height) / 2;
      const aspect = isCells ? Math.round((ch / cw) * 100) / 100 : 1;
      const tint = zoneTint(m);
      const key = `${m.type}|${tint || ""}|${m.shape}|${isCells ? `${m.cols}x${m.rows}|${aspect}|${m.cells.length}` : ""}`;
      const geo = { x: b.center.x, y: b.center.y, u, visible: it.visible !== false };
      const cur = live[it.id];
      if (cur && cur.key === key) { cur.geo = geo; continue; }   // แค่ย้าย/ย่อขยายแบบสัดส่วนเดิม
      if (cur) cur.h?.release();                                 // รูปทรงเปลี่ยน → สร้างใหม่
      const rec = { key, geo, h: null };
      let area = null;
      if (isCells && m.rect) {
        area = { kind: "rect", w: m.cols * 0.5, h: m.rows * 0.5 * aspect };   // ผืนเดียว ไม่แบ่งช่อง
      } else if (isCells) {
        // ตำแหน่งกลางช่องเทียบกับกลางกรอบ ในหน่วย u (= 2 ช่อง)
        area = { kind: "cells", cells: m.cells.slice(0, 400).map(([i, j]) => [((+i + 0.5) - m.cols / 2) * 0.5, ((+j + 0.5) - m.rows / 2) * 0.5 * aspect]) };
      }
      const fresh = Date.now() - (+m.t || 0) < 3000;
      rec.h = stage.cast({
        spell: String(m.type), sx: 0, sy: 0, rpx: 1, persist: true, tint, startAt: fresh || cur ? 0 : 0.6, area,
        follow: () => (view.ok && rec.geo.visible ? { sx: rec.geo.x * view.s + view.x, sy: rec.geo.y * view.s + view.y, rpx: rec.geo.u * view.s } : null),
      });
      live[it.id] = rec;
    }
  }

  try { await sync(await OBR.scene.items.getItems()); } catch { /* ยังไม่มีฉาก */ }
  let pending = null, running = false;
  OBR.scene.items.onChange(async (items) => {
    pending = items;
    if (running) return;
    running = true;
    while (pending) { const next = pending; pending = null; await sync(next); }
    running = false;
  });
});
