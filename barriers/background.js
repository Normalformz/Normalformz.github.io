import OBR, { buildCurve } from "@owlbear-rodeo/sdk";
import { META, ON, SHOW, TOOL, MODES, isBarrier, segs, crosses } from "./shared.js";

let role = "PLAYER", myId = "", myConn = "", party = [], dpi = 150, enabled = true, showToPlayers = false;
let walls = [];                // [[a, b], ...] เส้นทั้งหมดในพิกัดฉาก
const prev = new Map();        // tokenId → ตำแหน่งล่าสุดที่ถูกต้อง
const isToken = (i) => i.type === "IMAGE" && (i.layer === "CHARACTER" || i.layer === "MOUNT");
const same = (a, b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
// GM ที่ connectionId น้อยสุดเป็นคนตรวจสำรอง (กรณีเครื่องผู้เล่นตรวจไม่ทัน)
function amHandler() {
  const gms = [{ connectionId: myConn, role }, ...party].filter((p) => p.role === "GM").map((p) => p.connectionId).filter(Boolean).sort();
  return role === "GM" && gms[0] === myConn;
}
async function bounce(t, back, tell) {
  prev.set(t.id, back);
  await OBR.scene.items.updateItems([t.id], (l) => { for (const it of l) it.position = back; }).catch(() => {});
  if (tell) OBR.notification.show("ไปทางนั้นไม่ได้ มีสิ่งกีดขวาง", "WARNING");
}
// เส้นที่ GM เห็น: สำเนา local บนเลเยอร์สูง (อยู่เหนือภาพแผนที่ทุกเลเยอร์) · ผู้เล่นไม่เห็น
const ghosts = new Map(); // barrierId → { id, sig }
let ghostBusy = false, ghostAgain = null;
async function syncGhosts(bars) {
  if (role !== "GM") { if (ghosts.size) { const ids = [...ghosts.values()].map((g) => g.id); ghosts.clear(); OBR.scene.local.deleteItems(ids).catch(() => {}); } return; }
  if (ghostBusy) { ghostAgain = bars; return; }
  ghostBusy = true;
  try {
    const want = new Map(bars.map((b) => [b.id, b]));
    const del = [...ghosts].filter(([id]) => !want.has(id));
    const add = [];
    for (const b of bars) {
      const sig = JSON.stringify([b.points, b.position, b.rotation, b.scale, b.style && b.style.closed]);
      const g = ghosts.get(b.id);
      if (g && g.sig === sig) continue;
      if (g) del.push([b.id, g]);
      const closed = !!(b.style && b.style.closed);
      const it = buildCurve().points(b.points).position(b.position).rotation(b.rotation || 0).scale(b.scale || { x: 1, y: 1 }).closed(closed).tension(0)
        .strokeColor(STYLE.color).strokeOpacity(0.95).strokeWidth(Math.max(3, dpi * 0.05)).strokeDash([dpi * 0.15, dpi * 0.1])
        .fillColor(STYLE.color).fillOpacity(closed ? 0.14 : 0).layer("RULER").disableHit(true).locked(true).name("Barrier ghost").build();
      add.push([b.id, it, sig]);
    }
    if (del.length) { await OBR.scene.local.deleteItems(del.map(([, g]) => g.id)).catch(() => {}); for (const [id] of del) ghosts.delete(id); }
    if (add.length) { await OBR.scene.local.addItems(add.map((a) => a[1])).catch(() => {}); for (const [id, it, sig] of add) ghosts.set(id, { id: it.id, sig }); }
  } finally { ghostBusy = false; if (ghostAgain) { const n = ghostAgain; ghostAgain = null; syncGhosts(n); } }
}
async function onItems(items) {
  const bars = items.filter(isBarrier);
  walls = bars.flatMap(segs);
  syncGhosts(bars);
  const mySel = role === "PLAYER" ? (await OBR.player.getSelection().catch(() => [])) || [] : [];
  for (const t of items.filter(isToken)) {
    const p = prev.get(t.id), q = t.position;
    if (!p) { prev.set(t.id, { ...q }); continue; }
    if (same(p, q)) continue;
    const blocked = enabled && walls.length && crosses(p, q, walls);
    if (!blocked) { prev.set(t.id, { ...q }); continue; }
    // เครื่องผู้เล่นที่ลากเอง: เด้งกลับทันที
    if (role === "PLAYER" && t.lastModifiedUserId === myId && mySel.includes(t.id)) { bounce(t, p, true); continue; }
    // เครื่อง GM ผู้จัดการ: ตรวจว่าผู้เล่นเป็นคนลาก (ผู้เล่นเลือกตัวนี้อยู่ และไม่มี GM เลือกอยู่) แล้วเด้งกลับ
    if (amHandler()) {
      setTimeout(async () => {
        try {
          const [now] = await OBR.scene.items.getItems([t.id]);
          if (!now || !same(now.position, q)) return;
          const ps = await OBR.party.getPlayers();
          const gmSel = (await OBR.player.getSelection()) || [];
          const byPlayer = ps.some((x) => x.role === "PLAYER" && (x.selection || []).includes(t.id));
          const byGM = gmSel.includes(t.id) || ps.some((x) => x.role === "GM" && (x.selection || []).includes(t.id));
          if (byPlayer && !byGM) bounce(now, p, false); else prev.set(t.id, { ...q });
        } catch { /* ignore */ }
      }, 250);
      continue;
    }
    prev.set(t.id, { ...q }); // GM ลากเอง หรือเครื่องอื่นจัดการ
  }
}

// ---------- วาดสิ่งกีดขวาง (GM) ----------
const STYLE = { color: "#ff4d6d" };
let draft = null;   // { kind, pts: [], preview: id|null, start }
function curve(pts, closed, local) {
  const o = pts[0];
  const b = buildCurve().points(pts.map((p) => ({ x: p.x - o.x, y: p.y - o.y }))).position(o).closed(closed).tension(0)
    .strokeColor(STYLE.color).strokeOpacity(local ? 0.9 : 1).strokeWidth(Math.max(3, dpi * 0.05)).strokeDash([dpi * 0.15, dpi * 0.1])
    .fillColor(STYLE.color).fillOpacity(closed ? 0.12 : 0).layer("DRAWING");
  if (local) return b.layer("RULER").disableHit(true).locked(true).name("Barrier preview").build();
  return b.visible(showToPlayers).locked(false).name(closed ? "🚧 สิ่งกีดขวาง (รูป)" : "🚧 สิ่งกีดขวาง (เส้น)").metadata({ [META]: { kind: draft.kind } }).build();
}
async function showPreview(pts, closed) {
  if (pts.length < 2) return;
  const it = curve(pts, closed, true);
  if (draft.preview) { await OBR.scene.local.deleteItems([draft.preview]).catch(() => {}); }
  draft.preview = it.id;
  await OBR.scene.local.addItems([it]).catch(() => {});
}
let pvBusy = false, pvNext = null;
function preview(pts, closed) {
  pvNext = [pts, closed];
  if (pvBusy) return;
  pvBusy = true;
  (async () => { while (pvNext) { const [a, c] = pvNext; pvNext = null; await showPreview(a, c); } pvBusy = false; })();
}
async function clearDraft() {
  if (draft && draft.preview) await OBR.scene.local.deleteItems([draft.preview]).catch(() => {});
  draft = null; pvNext = null;
}
async function commit(pts, closed) {
  const clean = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 2);
  if (clean.length < 2 || (closed && clean.length < 3)) { await clearDraft(); return; }
  const it = curve(clean, closed, false);
  await clearDraft();
  await OBR.scene.items.addItems([it]);
  OBR.notification.show("เพิ่มสิ่งกีดขวางแล้ว", "SUCCESS");
}
function circlePts(c, r) { const n = 40, out = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }); } return out; }
function rectPts(a, b) { return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]; }
function clickMode(kind, closed) {
  return {
    onToolClick(_c, ev) {
      if (!draft || draft.kind !== kind) { clearDraft(); draft = { kind, pts: [], preview: null }; OBR.notification.show(closed ? "คลิกต่อจุดไปเรื่อย ๆ · ดับเบิลคลิกหรือ Enter = ปิดรูป · Esc = ยกเลิก" : "คลิกต่อจุดไปเรื่อย ๆ · ดับเบิลคลิกหรือ Enter = จบเส้น · Esc = ยกเลิก", "INFO"); }
      draft.pts.push(ev.pointerPosition);
      preview(draft.pts, closed);
      return false;
    },
    onToolMove(_c, ev) { if (draft && draft.kind === kind && draft.pts.length) preview([...draft.pts, ev.pointerPosition], closed); },
    onToolDoubleClick() { if (draft && draft.kind === kind) commit(draft.pts, closed); return false; },
    onKeyDown(_c, ev) {
      if (!draft || draft.kind !== kind) return;
      if (ev.key === "Enter") commit(draft.pts, closed);
      else if (ev.key === "Escape") clearDraft();
      else if (ev.key === "Backspace" && draft.pts.length) { draft.pts.pop(); preview(draft.pts, closed); }
    },
    onDeactivate() { clearDraft(); },
  };
}
function dragMode(kind) {
  return {
    onToolDragStart(_c, ev) { clearDraft(); draft = { kind, pts: [ev.pointerPosition], start: ev.pointerPosition, preview: null }; },
    onToolDragMove(_c, ev) {
      if (!draft) return;
      const p = ev.pointerPosition, s = draft.start;
      if (kind === "rect") preview(rectPts(s, p), true);
      else if (kind === "circle") preview(circlePts(s, Math.hypot(p.x - s.x, p.y - s.y)), true);
      else { const last = draft.pts[draft.pts.length - 1]; if (Math.hypot(p.x - last.x, p.y - last.y) > dpi * 0.08) draft.pts.push(p); preview(draft.pts, false); }
    },
    onToolDragEnd(_c, ev) {
      if (!draft) return;
      const p = ev.pointerPosition, s = draft.start;
      if (kind === "rect") { if (Math.abs(p.x - s.x) > 4 && Math.abs(p.y - s.y) > 4) commit(rectPts(s, p), true); else clearDraft(); }
      else if (kind === "circle") { const r = Math.hypot(p.x - s.x, p.y - s.y); if (r > 4) commit(circlePts(s, r), true); else clearDraft(); }
      else { const pts = [...draft.pts, p]; const close = pts.length > 5 && Math.hypot(p.x - s.x, p.y - s.y) < dpi * 0.5; commit(pts, close); }
    },
    onToolDragCancel() { clearDraft(); },
    onDeactivate() { clearDraft(); },
  };
}
async function setupTool() {
  const F = { activeTools: [TOOL] };
  await OBR.tool.create({ id: TOOL, icons: [{ icon: "/barriers/icon.svg", label: "สิ่งกีดขวาง (ไม่มีเงา)", filter: { roles: ["GM"] } }], defaultMode: MODES.line });
  await OBR.tool.createMode({ id: MODES.line, icons: [{ icon: "/barriers/line.svg", label: "เส้น: คลิกต่อจุด · ดับเบิลคลิก/Enter = จบ", filter: F }], cursors: [{ cursor: "crosshair" }], ...clickMode("line", false) });
  await OBR.tool.createMode({ id: MODES.rect, icons: [{ icon: "/barriers/rect.svg", label: "กรอบสี่เหลี่ยม: ลากมุมถึงมุม", filter: F }], cursors: [{ cursor: "crosshair" }], ...dragMode("rect") });
  await OBR.tool.createMode({ id: MODES.circle, icons: [{ icon: "/barriers/circle.svg", label: "วงกลม: ลากจากจุดกลางออกไป", filter: F }], cursors: [{ cursor: "crosshair" }], ...dragMode("circle") });
  await OBR.tool.createMode({ id: MODES.poly, icons: [{ icon: "/barriers/poly.svg", label: "รูปหลายเหลี่ยม: คลิกต่อจุด · ดับเบิลคลิก/Enter = ปิดรูป", filter: F }], cursors: [{ cursor: "crosshair" }], ...clickMode("poly", true) });
  await OBR.tool.createMode({ id: MODES.free, icons: [{ icon: "/barriers/free.svg", label: "วาดอิสระ: ลากเส้นเอง (ลากกลับมาจุดเริ่ม = ปิดรูป)", filter: F }], cursors: [{ cursor: "crosshair" }], ...dragMode("free") });
}

OBR.onReady(async () => {
  [role, myId, myConn] = await Promise.all([OBR.player.getRole(), OBR.player.getId(), OBR.player.getConnectionId()]);
  OBR.player.onChange((p) => { if (p.role !== role) { role = p.role; OBR.scene.items.getItems().then((it) => syncGhosts(it.filter(isBarrier))).catch(() => {}); } });
  party = await OBR.party.getPlayers().catch(() => []);
  OBR.party.onChange((p) => { party = p; });
  OBR.scene.items.onChange(onItems);
  const readMeta = (m) => { enabled = m[ON] !== false; showToPlayers = m[SHOW] === true; };
  OBR.scene.onMetadataChange(readMeta);
  const start = async (ready) => {
    prev.clear(); walls = [];
    if (!ready) { ghosts.clear(); return; }
    try { const old = await OBR.scene.local.getItems((i) => i.name === "Barrier ghost" || i.name === "Barrier preview"); if (old.length) await OBR.scene.local.deleteItems(old.map((i) => i.id)); } catch { /* ignore */ }
    ghosts.clear();
    try { dpi = await OBR.scene.grid.getDpi(); readMeta(await OBR.scene.getMetadata()); onItems(await OBR.scene.items.getItems()); } catch { /* ignore */ }
  };
  OBR.scene.onReadyChange(start);
  start(await OBR.scene.isReady());
  try { await setupTool(); } catch (e) { console.error("Barriers tool", e); }
});
