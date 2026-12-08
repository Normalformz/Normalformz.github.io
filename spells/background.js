// เบื้องหลังของ Spell FX
//  - เครื่องมือร่ายเวท: แตะ = ร่ายตรงจุด · ลากจากผู้ร่ายไปเป้า = เวทพุ่งไปหาเป้า / ไปเกิดที่จุดปลาย
//  - ระหว่างลาก: เห็นเส้นเล็ง วงพื้นที่ตามขนาดจริงของเวท และกรอบสีรอบโทเคนที่โดน
//  - ส่งให้ทุกคนในห้องเล่นเอฟเฟกต์ผ่าน broadcast (ใช้หน้าต่างเอฟเฟกต์ /fx.html ร่วมกับ Attack FX)
import OBR, { buildShape, buildLine } from "@owlbear-rodeo/sdk";
import { TOOL_ID, MODE_ID, CHANNEL, loadSel, spellById, areaCells, loadMult } from "./shared.js";

const ICON = new URL("/spells/icon.svg", location.origin).href;
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

async function gridInfo() {
  let dpi = 150, multiplier = 5;
  try {
    const [d, s] = await Promise.all([OBR.scene.grid.getDpi(), OBR.scene.grid.getScale()]);
    dpi = d || dpi; multiplier = s?.parsed?.multiplier || multiplier;
  } catch { /* ใช้ค่าเริ่มต้น */ }
  return { dpi, multiplier };
}
let G = { dpi: 150, multiplier: 5 };

function play(cast) {
  if (!cast || !cast.id) return;
  OBR.modal.open({
    id: `th.invoker-fx/fx-${cast.id}`, url: "/fx.html?c=" + encodeURIComponent(JSON.stringify(cast)),
    fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true,
  }).catch(() => {});
}

async function castAt(start, angleDeg = 0, dist = 0) {
  const sp = spellById(loadSel());
  if (!sp) { OBR.notification.show("เลือกเวทในหน้าต่าง Spell FX ก่อนนะครับ", "WARNING").catch(() => {}); return; }
  G = await gridInfo();
  const mult = loadMult();
  const r = G.dpi * mult;                                // 1 หน่วยเอฟเฟกต์ = 1 ช่อง × ตัวคูณขนาด
  const R = areaCells(sp, G.multiplier) / mult;          // พื้นที่ตามกติกาไม่เปลี่ยนตามตัวคูณ
  const cast = {
    id: newId(), spell: sp.id, x: start.x, y: start.y, r, angle: angleDeg, travel: dist > 0 ? dist / r : 0,
    area: R ? { kind: "radius", r: R } : null, top: sp.aim !== "point" || !R,
  };
  OBR.broadcast.sendMessage(CHANNEL, cast).catch(() => {});
  play(cast);
}

// ---------- เล็ง + ไฮไลต์โทเคนที่โดน ----------
let aim = null; // { start, end, line, circle, marks:[ids], key }
let tokens = [];
async function loadTokens() {
  try { tokens = await OBR.scene.items.getItems((it) => (it.layer === "CHARACTER" || it.layer === "MOUNT") && it.visible !== false); } catch { tokens = []; }
}
function hitTokens(end, sp) {
  const R = areaCells(sp, G.multiplier) * G.dpi;
  if (R > 0) return tokens.filter((t) => Math.hypot(t.position.x - end.x, t.position.y - end.y) <= R + G.dpi * 0.45);
  // เป้าเดียว: โทเคนที่ใกล้ปลายเส้นเล็งที่สุด (ไม่เกิน 0.7 ช่อง)
  let best = null, bd = G.dpi * 0.7;
  for (const t of tokens) { const d = Math.hypot(t.position.x - end.x, t.position.y - end.y); if (d < bd) { bd = d; best = t; } }
  return best ? [best] : [];
}
async function aimStart(pos) {
  await aimClear();
  const sp = spellById(loadSel());
  if (!sp || !pos) return;
  G = await gridInfo();
  const mine = { start: pos, end: pos, sp, line: null, circle: null, marks: [], key: "" };
  aim = mine;
  await loadTokens();
  const line = buildLine().startPosition(pos).endPosition(pos).strokeColor("#c06bff").strokeWidth(4).strokeDash([18, 10]).strokeOpacity(0.9).layer("RULER").locked(true).disableHit(true).build();
  const R = Math.max(areaCells(sp, G.multiplier), 0.5) * G.dpi;
  const circle = buildShape().shapeType("CIRCLE").width(2 * R).height(2 * R).position(pos)
    .strokeColor("#ffd34a").strokeWidth(3).strokeOpacity(0.9).strokeDash([12, 8]).fillColor("#ffd34a").fillOpacity(areaCells(sp, G.multiplier) ? 0.12 : 0.05)
    .layer("RULER").locked(true).disableHit(true).build();
  await OBR.scene.local.addItems([line, circle]).catch(() => {});
  if (aim !== mine) { OBR.scene.local.deleteItems([line.id, circle.id]).catch(() => {}); return; }
  mine.line = line.id; mine.circle = circle.id;
  aimMove(mine.end);
}
let moving = false, pendingPos = null;
async function aimMove(pos) {
  if (!aim || !pos) return;
  aim.end = pos;
  if (moving) { pendingPos = pos; return; }
  moving = true;
  try {
    while (aim) {
      const a = aim, end = a.end;
      if (a.line) await OBR.scene.local.updateItems([a.line, a.circle], (items) => {
        for (const it of items) { if (it.id === a.line) it.endPosition = end; else it.position = end; }
      }).catch(() => {});
      const hit = hitTokens(end, a.sp);
      const key = hit.map((t) => t.id).join(",");
      if (key !== a.key) {
        a.key = key;
        const old = a.marks; a.marks = [];
        if (old.length) await OBR.scene.local.deleteItems(old).catch(() => {});
        const marks = hit.map((t) => buildShape().shapeType("CIRCLE").width(G.dpi * 1.05).height(G.dpi * 1.05).position(t.position)
          .strokeColor("#ff4a4a").strokeWidth(5).strokeOpacity(1).fillColor("#ff4a4a").fillOpacity(0.15).layer("RULER").locked(true).disableHit(true).build());
        if (marks.length && aim === a) { a.marks = marks.map((m) => m.id); await OBR.scene.local.addItems(marks).catch(() => {}); }
      }
      if (!pendingPos) break;
      pendingPos = null;
    }
  } finally { moving = false; }
}
async function aimClear() {
  const a = aim; aim = null;
  if (!a) return;
  const ids = [a.line, a.circle, ...a.marks].filter(Boolean);
  if (ids.length) await OBR.scene.local.deleteItems(ids).catch(() => {});
}
async function aimEnd(pos) {
  if (!aim) return;
  const { start } = aim; const end = pos || aim.end;
  await aimClear();
  const dx = end.x - start.x, dy = end.y - start.y, d = Math.hypot(dx, dy);
  if (d < G.dpi * 0.3) castAt(start);
  else castAt(start, (Math.atan2(dy, dx) * 180) / Math.PI, d);
}

OBR.onReady(async () => {
  await OBR.tool.create({ id: TOOL_ID, icons: [{ icon: ICON, label: "Spell FX" }], defaultMode: MODE_ID });
  await OBR.tool.createMode({
    id: MODE_ID,
    icons: [{ icon: ICON, label: "ร่ายเวท: แตะ = ตรงจุด · ลากจากผู้ร่ายไปเป้า", filter: { activeTools: [TOOL_ID] } }],
    cursors: [{ cursor: "crosshair" }],
    onToolClick(_c, e) { castAt(e.pointerPosition); },
    onToolDragStart(_c, e) { aimStart(e.pointerPosition); },
    onToolDragMove(_c, e) { aimMove(e.pointerPosition); },
    onToolDragEnd(_c, e) { aimEnd(e.pointerPosition); },
    onToolDragCancel() { aimClear(); },
    onDeactivate() { aimClear(); },
  });
  OBR.broadcast.onMessage(CHANNEL, (ev) => play(ev.data));
});
