// เบื้องหลังของ Area FX
//  - เครื่องมือวางพื้นที่: วงกลม (ลากจากจุดกลาง / แตะ = 10 ฟุต) หรือ บล็อก 5 ฟุต (ลากระบายช่อง / แตะ = 1 ช่อง)
//  - พื้นที่แต่ละอัน = ไอเทมรูปทรงจริงในฉาก (เส้นประจางๆ) → ย้าย ปรับขนาด ลบ Undo ได้ด้วยเครื่องมือเลือกของ Owlbear
//  - เปิด overlay โปร่งใสวาดเอฟเฟกต์ตามไอเทมเหล่านั้น และปิดเมื่อไม่มีพื้นที่เหลือ
import OBR, { buildShape } from "@owlbear-rodeo/sdk";
import { TOOL_ID, MODE_ID, OVERLAY, ZONES, ZONE_META, getZones, setZones, isZoneItem, getZoneItems, loadSel, loadShape, loadTint, MAX_CELLS } from "./shared.js";

const ICON = new URL("/areas/icon.svg", location.origin).href;

async function gridInfo() {
  let dpi = 150, multiplier = 5, unit = "ft";
  try {
    const [d, s] = await Promise.all([OBR.scene.grid.getDpi(), OBR.scene.grid.getScale()]);
    dpi = d || dpi; multiplier = s?.parsed?.multiplier || multiplier; unit = s?.parsed?.unit || unit;
  } catch { /* ใช้ค่าเริ่มต้น */ }
  return { dpi, multiplier, unit };
}

// สร้างไอเทมพื้นที่ แล้วเลื่อนให้กึ่งกลางตรงกับที่ตั้งใจพอดี (ไม่ต้องเดาว่ารูปทรงยึดมุมหรือกลาง)
async function createZoneItem({ shapeType, w, h, center, type, meta }) {
  const z = ZONES.find((x) => x.id === type) || ZONES[0];
  const color = z.tint ? loadTint(z.id) : z.color;
  const item = buildShape().shapeType(shapeType).width(w).height(h).position(center)
    .strokeColor(color).strokeOpacity(0.45).strokeWidth(3).strokeDash([14, 10])
    .fillColor(color).fillOpacity(0.05)
    .layer("DRAWING").name(`พื้นที่: ${z.name}`)
    .metadata({ [ZONE_META]: { type: z.id, ...meta, ...(z.tint ? { color } : {}), t: Date.now() } })
    .build();
  try {
    await OBR.scene.items.addItems([item]);
    const b = await OBR.scene.items.getItemBounds([item.id]);
    const dx = center.x - b.center.x, dy = center.y - b.center.y;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      await OBR.scene.items.updateItems([item.id], (items) => { for (const it of items) { it.position.x += dx; it.position.y += dy; } });
    }
  } catch {
    OBR.notification.show("วางพื้นที่ไม่สำเร็จ ลองเปิดฉากก่อน", "ERROR").catch(() => {});
  }
}

async function addCircle(center, radiusWorld) {
  const { dpi, multiplier } = await gridInfo();
  const r = radiusWorld > 0 ? radiusWorld : (10 / multiplier) * dpi;   // แตะเฉยๆ = 10 ฟุต
  await createZoneItem({ shapeType: "CIRCLE", w: 2 * r, h: 2 * r, center, type: loadSel(), meta: { shape: "circle" } });
}

// ---------- บล็อก 5 ฟุต: ระบายช่องตามทางที่ลาก ----------
let paint = null;
function previewCell(i, j) {
  const { anchor, cell, color } = paint;
  const cx = anchor.x + i * cell, cy = anchor.y + j * cell;
  const r = buildShape().shapeType("RECTANGLE").width(cell).height(cell).position({ x: cx - cell / 2, y: cy - cell / 2 })
    .strokeColor(color).strokeWidth(3).strokeOpacity(0.9).fillColor(color).fillOpacity(0.3).layer("RULER").locked(true).disableHit(true).build();
  paint.preview.push(r.id);
  OBR.scene.local.addItems([r]).catch(() => {});
}
function addCell(i, j) {
  const k = `${i},${j}`;
  if (paint.set.has(k) || paint.cells.length >= MAX_CELLS) return;
  paint.set.add(k); paint.cells.push([i, j]); previewCell(i, j);
}
async function paintStart(pos) {
  await paintClear();
  const { dpi } = await gridInfo();
  let anchor = pos;
  try { anchor = await OBR.scene.grid.snapPosition(pos, 1, false, true); } catch { /* ใช้ตำแหน่งเดิม */ }
  const z0 = ZONES.find((x) => x.id === loadSel()) || ZONES[0]; const z = { ...z0, color: z0.tint ? loadTint(z0.id) : z0.color };
  paint = { anchor, cell: dpi, set: new Set(), cells: [], last: [0, 0], preview: [], color: z.color, type: z.id };
  addCell(0, 0);
}
function paintMove(pos) {
  if (!paint || !pos) return;
  const i = Math.round((pos.x - paint.anchor.x) / paint.cell), j = Math.round((pos.y - paint.anchor.y) / paint.cell);
  const [li, lj] = paint.last;
  if (i === li && j === lj) return;
  const steps = Math.max(Math.abs(i - li), Math.abs(j - lj));   // เติมช่องที่ข้ามไปตอนลากเร็ว
  for (let s = 1; s <= steps; s++) addCell(Math.round(li + ((i - li) * s) / steps), Math.round(lj + ((j - lj) * s) / steps));
  paint.last = [i, j];
}
async function paintClear() {
  const ids = paint?.preview || []; paint = null;
  if (ids.length) await OBR.scene.local.deleteItems(ids).catch(() => {});
}
async function paintEnd(pos) {
  if (!paint) return;
  if (pos) paintMove(pos);
  const p = paint;
  await paintClear();
  // ไอเทมเป็นสี่เหลี่ยมครอบทุกช่อง · เก็บตำแหน่งช่องเทียบกับมุมซ้ายบนของกรอบ
  const is = p.cells.map((c) => c[0]), js = p.cells.map((c) => c[1]);
  const i0 = Math.min(...is), i1 = Math.max(...is), j0 = Math.min(...js), j1 = Math.max(...js);
  const cols = i1 - i0 + 1, rows = j1 - j0 + 1;
  const center = { x: p.anchor.x + ((i0 + i1) / 2) * p.cell, y: p.anchor.y + ((j0 + j1) / 2) * p.cell };
  const cells = p.cells.map(([i, j]) => [i - i0, j - j0]);
  await createZoneItem({ shapeType: "RECTANGLE", w: cols * p.cell, h: rows * p.cell, center, type: p.type, meta: { shape: "cells", cells, cols, rows } });
}

// ---------- สี่เหลี่ยม: ลากจากมุมหนึ่งไปอีกมุม ยึดตามช่องกริด ----------
let rect = null; // { anchor, cell, end, id, color, type }
async function rectStart(pos) {
  if (!pos) return;
  await rectClear();
  const { dpi } = await gridInfo();
  let anchor = pos;
  try { anchor = await OBR.scene.grid.snapPosition(pos, 1, false, true); } catch { /* ใช้ตำแหน่งเดิม */ }
  const z0 = ZONES.find((x) => x.id === loadSel()) || ZONES[0]; const z = { ...z0, color: z0.tint ? loadTint(z0.id) : z0.color };
  const mine = { anchor, cell: dpi, end: pos, id: null, color: z.color, type: z.id };
  rect = mine;
  const r = buildShape().shapeType("RECTANGLE").width(dpi).height(dpi).position({ x: anchor.x - dpi / 2, y: anchor.y - dpi / 2 })
    .strokeColor(z.color).strokeWidth(4).strokeOpacity(0.95).strokeDash([16, 10])
    .fillColor(z.color).fillOpacity(0.15).layer("RULER").locked(true).disableHit(true).build();
  await OBR.scene.local.addItems([r]).catch(() => {});
  if (rect === mine) { mine.id = r.id; rectMove(mine.end); } else OBR.scene.local.deleteItems([r.id]).catch(() => {});
}
function rectSpan(p, pos) {   // ช่องของมุมเริ่ม (0,0) ถึงช่องของจุดที่ลากถึง
  const i = Math.round((pos.x - p.anchor.x) / p.cell), j = Math.round((pos.y - p.anchor.y) / p.cell);
  return { i0: Math.min(0, i), i1: Math.max(0, i), j0: Math.min(0, j), j1: Math.max(0, j) };
}
function rectMove(pos) {
  if (!rect || !pos) return;
  rect.end = pos;
  if (!rect.id) return;
  const p = rect, s = rectSpan(p, pos);
  OBR.scene.local.updateItems([p.id], (items) => { for (const it of items) {
    it.position = { x: p.anchor.x + (s.i0 - 0.5) * p.cell, y: p.anchor.y + (s.j0 - 0.5) * p.cell };
    it.width = (s.i1 - s.i0 + 1) * p.cell; it.height = (s.j1 - s.j0 + 1) * p.cell;
  } }).catch(() => {});
}
async function rectClear() {
  const id = rect?.id; rect = null;
  if (id) await OBR.scene.local.deleteItems([id]).catch(() => {});
}
async function addRect(center, cols, rows, cell, type) {
  const c = cols, r = rows;   // ผืนเดียว: เก็บแค่จำนวนช่องไว้คำนวณขนาดอนุภาค
  await createZoneItem({ shapeType: "RECTANGLE", w: cols * cell, h: rows * cell, center, type, meta: { shape: "cells", rect: true, cells: [], cols: c, rows: r } });
}
async function rectEnd(pos) {
  if (!rect) return;
  const p = rect; const s = rectSpan(p, pos || p.end);
  await rectClear();
  addRect({ x: p.anchor.x + ((s.i0 + s.i1) / 2) * p.cell, y: p.anchor.y + ((s.j0 + s.j1) / 2) * p.cell },
    s.i1 - s.i0 + 1, s.j1 - s.j0 + 1, p.cell, p.type);
}
async function rectTap(pos) {   // แตะ = 10×10 ฟุต (2×2 ช่อง) จุดที่แตะเป็นกลาง
  const { dpi, multiplier } = await gridInfo();
  const n = Math.max(1, Math.round(10 / multiplier));
  let c = pos;
  try { c = await OBR.scene.grid.snapPosition(pos, 1, n % 2 === 0, n % 2 === 1); } catch { /* ใช้ตำแหน่งเดิม */ }
  addRect(c, n, n, dpi, loadSel());
}

// ---------- วงตัวอย่างระหว่างลาก (วงกลม) ----------
let drag = null;
async function dragStart(pos) {
  if (!pos) return;
  await dragClear();
  const mine = { center: pos, end: pos, id: null };
  drag = mine;
  const z0 = ZONES.find((x) => x.id === loadSel()) || ZONES[0]; const z = { ...z0, color: z0.tint ? loadTint(z0.id) : z0.color };
  const circle = buildShape().shapeType("CIRCLE").width(2).height(2).position(pos)
    .strokeColor(z.color).strokeWidth(4).strokeOpacity(0.95).strokeDash([16, 10])
    .fillColor(z.color).fillOpacity(0.12).layer("RULER").locked(true).disableHit(true).build();
  await OBR.scene.local.addItems([circle]).catch(() => {});
  if (drag === mine) mine.id = circle.id; else OBR.scene.local.deleteItems([circle.id]).catch(() => {});
}
function dragMove(pos) {
  if (!drag || !pos) return;
  drag.end = pos;
  if (!drag.id) return;
  const d = Math.max(2, Math.hypot(pos.x - drag.center.x, pos.y - drag.center.y) * 2);
  OBR.scene.local.updateItems([drag.id], (items) => { for (const it of items) { it.width = d; it.height = d; } }).catch(() => {});
}
async function dragClear() {
  const id = drag?.id; drag = null;
  if (id) await OBR.scene.local.deleteItems([id]).catch(() => {});
}
async function dragEnd(pos) {
  if (!drag) return;
  const { center } = drag; const end = pos || drag.end;
  await dragClear();
  const { dpi } = await gridInfo();
  const r = Math.hypot(end.x - center.x, end.y - center.y);
  addCircle(center, r < dpi * 0.3 ? 0 : r);
}

// ---------- ย้ายพื้นที่รุ่นเก่า (metadata ของฉาก) มาเป็นไอเทม ----------
async function migrateOld() {
  const old = await getZones(OBR);
  const list = Object.values(old);
  if (!list.length) return;
  if ((await OBR.player.getRole()) !== "GM") return;           // ให้ DM ทำครั้งเดียว
  await setZones(OBR, {});
  for (const z of list) {
    if (z.shape === "cells" && Array.isArray(z.cells) && z.cell > 0) {
      const is = z.cells.map((c) => c[0]), js = z.cells.map((c) => c[1]);
      const i0 = Math.min(...is), i1 = Math.max(...is), j0 = Math.min(...js), j1 = Math.max(...js);
      await createZoneItem({ shapeType: "RECTANGLE", w: (i1 - i0 + 1) * z.cell, h: (j1 - j0 + 1) * z.cell,
        center: { x: z.x + ((i0 + i1) / 2) * z.cell, y: z.y + ((j0 + j1) / 2) * z.cell }, type: z.type,
        meta: { shape: "cells", cells: z.cells.map(([i, j]) => [i - i0, j - j0]), cols: i1 - i0 + 1, rows: j1 - j0 + 1 } });
    } else if (typeof z.r === "number") {
      await createZoneItem({ shapeType: "CIRCLE", w: 2 * z.r, h: 2 * z.r, center: { x: z.x, y: z.y }, type: z.type, meta: { shape: "circle" } });
    }
  }
}

// ---------- overlay ----------
let open = false, closeTimer = null;
function sync(count) {
  if (count > 0) {
    clearTimeout(closeTimer); closeTimer = null;
    if (!open) {
      open = true;
      OBR.modal.open({ id: OVERLAY, url: "/areas/fx.html", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true });
    }
  } else if (open && !closeTimer) {
    closeTimer = setTimeout(() => { open = false; closeTimer = null; OBR.modal.close(OVERLAY).catch(() => {}); }, 1600);
  }
}
async function onSceneReady(ready) {
  if (ready) { await migrateOld().catch(() => {}); sync((await getZoneItems(OBR)).length); }
  else if (open) { open = false; clearTimeout(closeTimer); closeTimer = null; OBR.modal.close(OVERLAY).catch(() => {}); }
}

OBR.onReady(async () => {
  await OBR.tool.create({ id: TOOL_ID, icons: [{ icon: ICON, label: "Area FX" }], defaultMode: MODE_ID });
  await OBR.tool.createMode({
    id: MODE_ID,
    icons: [{ icon: ICON, label: "วางพื้นที่: วงกลม = ลากจากจุดกลาง · สี่เหลี่ยม = ลากมุมถึงมุม · บล็อก = ลากระบายช่อง", filter: { activeTools: [TOOL_ID] } }],
    cursors: [{ cursor: "crosshair" }],
    async onToolClick(_c, e) {
      const sh = loadShape();
      if (sh === "block") { await paintStart(e.pointerPosition); await paintEnd(null); }   // แตะ = 1 ช่อง
      else if (sh === "rect") rectTap(e.pointerPosition);
      else addCircle(e.pointerPosition, 0);
    },
    onToolDragStart(_c, e) { const sh = loadShape(); sh === "block" ? paintStart(e.pointerPosition) : sh === "rect" ? rectStart(e.pointerPosition) : dragStart(e.pointerPosition); },
    onToolDragMove(_c, e) { paint ? paintMove(e.pointerPosition) : rect ? rectMove(e.pointerPosition) : dragMove(e.pointerPosition); },
    onToolDragEnd(_c, e) { paint ? paintEnd(e.pointerPosition) : rect ? rectEnd(e.pointerPosition) : dragEnd(e.pointerPosition); },
    onToolDragCancel() { dragClear(); paintClear(); rectClear(); },
    onDeactivate() { dragClear(); paintClear(); rectClear(); },
  });
  OBR.scene.onReadyChange(onSceneReady);
  OBR.scene.items.onChange((items) => sync(items.filter(isZoneItem).length));
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
