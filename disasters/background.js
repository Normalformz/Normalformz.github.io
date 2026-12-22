import OBR, { buildCurve } from "@owlbear-rodeo/sdk";
import { STATE, TOOL, MODES, OVERLAY, AUDIO, PENDING_KEY, TYPES, uid, getList, setList, alive } from "./shared.js?v=2.0.0";

let role = "PLAYER", myConn = "", party = [], dpi = 150, overlayOpen = false, audioOpen = false;
function amHandler() {
  const gms = [{ connectionId: myConn, role }, ...party].filter((p) => p.role === "GM").map((p) => p.connectionId).filter(Boolean).sort();
  return role === "GM" && gms[0] === myConn;
}
// ---------- เริ่มภัยพิบัติ ----------
function pending() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PENDING_KEY) || "{}"); } catch { /* ignore */ }
  const type = TYPES[p.type] ? p.type : "fire";
  return { type, level: Math.min(3, Math.max(1, +p.level || 2)), dir: +p.dir || 0, dur: p.dur === undefined ? TYPES[type].dur : Math.max(0, +p.dur || 0) };
}
async function start(zone) {
  const p = pending();
  const list = (await getList(OBR)).filter((e) => alive(e));
  list.push({ id: uid(), type: p.type, zone, level: p.level, dir: p.dir, dur: p.dur, seed: Math.floor(Math.random() * 1e9), t0: Date.now() });
  await setList(OBR, list);
  OBR.notification.show(`${TYPES[p.type].icon} เริ่ม${TYPES[p.type].name}${zone ? "ในโซนที่วาด" : "ทั้งแผนที่"}`, "SUCCESS");
}
// ---------- วาดโซน (GM) ----------
let draft = null;
function curve(pts, closed) {
  const o = pts[0];
  return buildCurve().points(pts.map((p) => ({ x: p.x - o.x, y: p.y - o.y }))).position(o).closed(closed).tension(0)
    .strokeColor("#ffb03a").strokeWidth(Math.max(3, dpi * 0.04)).strokeDash([dpi * 0.12, dpi * 0.08]).fillColor("#ff7a1a").fillOpacity(0.12)
    .layer("RULER").disableHit(true).locked(true).name("Disaster zone preview").build();
}
let pvBusy = false, pvNext = null;
function preview(pts, closed) {
  pvNext = [pts, closed];
  if (pvBusy || pts.length < 2) return;
  pvBusy = true;
  (async () => {
    while (pvNext) {
      const [a, c] = pvNext; pvNext = null;
      if (a.length < 2) continue;
      const it = curve(a, c);
      if (draft && draft.pv) await OBR.scene.local.deleteItems([draft.pv]).catch(() => {});
      if (!draft) break;
      draft.pv = it.id; await OBR.scene.local.addItems([it]).catch(() => {});
    }
    pvBusy = false;
  })();
}
async function clearDraft() { const pv = draft && draft.pv; draft = null; pvNext = null; if (pv) await OBR.scene.local.deleteItems([pv]).catch(() => {}); }
async function finish(pts) {
  const clean = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 2);
  await clearDraft();
  if (clean.length < 3) { OBR.notification.show("โซนต้องมีอย่างน้อย 3 จุด", "WARNING"); return; }
  await start({ pts: clean });
}
const circlePts = (c, r) => Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }; });
const rectPts = (a, b) => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
async function setupTool() {
  const F = { activeTools: [TOOL] };
  await OBR.tool.create({ id: TOOL, icons: [{ icon: "/disasters/icon.svg", label: "โซนสภาพแวดล้อม", filter: { roles: ["GM"] } }], defaultMode: MODES.poly });
  await OBR.tool.createMode({
    id: MODES.poly, icons: [{ icon: "/disasters/poly.svg", label: "โซนหลายเหลี่ยม: คลิกต่อจุด · ดับเบิลคลิก/Enter = เริ่ม", filter: F }], cursors: [{ cursor: "crosshair" }],
    onToolClick(_c, ev) { if (!draft) { draft = { pts: [], pv: null }; OBR.notification.show("คลิกต่อจุดรอบพื้นที่ · ดับเบิลคลิกหรือ Enter = เริ่มภัยพิบัติ · Esc = ยกเลิก", "INFO"); } draft.pts.push(ev.pointerPosition); preview(draft.pts, true); return false; },
    onToolMove(_c, ev) { if (draft && draft.pts.length) preview([...draft.pts, ev.pointerPosition], true); },
    onToolDoubleClick() { if (draft) finish(draft.pts); return false; },
    onKeyDown(_c, ev) { if (!draft) return; if (ev.key === "Enter") finish(draft.pts); else if (ev.key === "Escape") clearDraft(); else if (ev.key === "Backspace" && draft.pts.length) { draft.pts.pop(); preview(draft.pts, true); } },
    onDeactivate() { clearDraft(); },
  });
  for (const kind of ["rect", "circle"]) {
    await OBR.tool.createMode({
      id: MODES[kind], icons: [{ icon: `/disasters/${kind}.svg`, label: kind === "rect" ? "โซนสี่เหลี่ยม: ลากมุมถึงมุม" : "โซนวงกลม: ลากจากจุดกลางออกไป", filter: F }], cursors: [{ cursor: "crosshair" }],
      onToolDragStart(_c, ev) { clearDraft(); draft = { start: ev.pointerPosition, pv: null }; },
      onToolDragMove(_c, ev) { if (!draft) return; const s = draft.start, p = ev.pointerPosition; preview(kind === "rect" ? rectPts(s, p) : circlePts(s, Math.hypot(p.x - s.x, p.y - s.y)), true); },
      onToolDragEnd(_c, ev) {
        if (!draft) return; const s = draft.start, p = ev.pointerPosition;
        if (Math.hypot(p.x - s.x, p.y - s.y) < 8) { clearDraft(); return; }
        finish(kind === "rect" ? rectPts(s, p) : circlePts(s, Math.hypot(p.x - s.x, p.y - s.y)));
      },
      onToolDragCancel() { clearDraft(); },
      onDeactivate() { clearDraft(); },
    });
  }
}
// ---------- เปิด/ปิดหน้าต่างเอฟเฟกต์และเสียงตามสถานะ ----------
async function sync(list) {
  const want = list.some((e) => alive(e));
  if (want && !overlayOpen) { overlayOpen = true; OBR.modal.open({ id: OVERLAY, url: "/disasters/overlay.html", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true }).catch(() => { overlayOpen = false; }); }
  if (want && !audioOpen) {
    audioOpen = true;
    const w = await OBR.viewport.getWidth().catch(() => 1200);
    OBR.popover.open({ id: AUDIO, url: "/disasters/audio.html", width: 168, height: 40, anchorReference: "POSITION", anchorPosition: { left: w - 12, top: 64 },
      anchorOrigin: { horizontal: "RIGHT", vertical: "TOP" }, transformOrigin: { horizontal: "RIGHT", vertical: "TOP" }, disableClickAway: true, hidePaper: true }).catch(() => { audioOpen = false; });
  }
  if (!want && overlayOpen) { overlayOpen = false; OBR.modal.close(OVERLAY).catch(() => {}); }
  if (!want && audioOpen) { audioOpen = false; OBR.popover.close(AUDIO).catch(() => {}); }
}
OBR.onReady(async () => {
  [role, myConn] = await Promise.all([OBR.player.getRole(), OBR.player.getConnectionId()]);
  OBR.player.onChange((p) => { role = p.role; });
  party = await OBR.party.getPlayers().catch(() => []);
  OBR.party.onChange((p) => { party = p; });
  OBR.broadcast.onMessage(`${STATE}/start`, (m) => { if (role === "GM" && m.data && m.data.whole) start(null); });
  OBR.scene.onMetadataChange((m) => sync(((m[STATE] || {}).list) || []));
  const ready = async (r) => {
    if (!r) { overlayOpen = audioOpen = false; OBR.modal.close(OVERLAY).catch(() => {}); OBR.popover.close(AUDIO).catch(() => {}); return; }
    // ปิดหน้าต่างค้างจากรอบก่อนแล้วค่อยเปิดใหม่ตามสถานะ
    await OBR.modal.close(OVERLAY).catch(() => {}); await OBR.popover.close(AUDIO).catch(() => {}); overlayOpen = audioOpen = false;
    try { dpi = await OBR.scene.grid.getDpi(); sync(await getList(OBR)); } catch { /* ignore */ }
  };
  OBR.scene.onReadyChange(ready);
  ready(await OBR.scene.isReady());
  // GM ผู้จัดการลบภัยพิบัติที่หมดเวลาแล้ว
  setInterval(async () => {
    try {
      if (!(await OBR.scene.isReady())) return;
      const list = await getList(OBR);
      if (role === "GM" && amHandler() && list.some((e) => !alive(e))) await setList(OBR, list.filter((e) => alive(e)));
      else sync(list);
    } catch { /* ignore */ }
  }, 2000);
  try { await setupTool(); } catch (e) { console.error("Disasters tool", e); }
});
