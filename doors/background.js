// Town Doors (ทำงานในเครื่องทุกคน):
// · GM: เครื่องมือ "วางประตู" คลิก 2 จุด = ประตู 1 คู่ (เชื่อมไปกลับ)
// · ใครลากตัวละครไปทับประตู เครื่องของคนนั้นจะย้ายตัวละครไปอีกฝั่ง แล้วส่งเอฟเฟกต์ให้ทุกคน
// · เจ้าของตัวละคร/คนที่ลาก จอเลื่อนตามไปที่ตัวละคร
import OBR, { buildShape, buildImage, buildLabel } from "@owlbear-rodeo/sdk";
import { META, LABEL, FX_CH, TOOL, MODE, NAV, MOVE, SHOW, FOGM, VIEW, SCENE, LINKS, PENDING, OUTLINE, isDoor, isX, dist } from "./shared.js?v=1.18.7";
let outline = false; // GM เห็นวงประของจุดประตูไหม
// ให้วงประของจุดประตูตรงกับค่าที่ตั้ง (เครื่อง GM ผู้จัดการทำ)
function syncOutline(doors) {
  if (role !== "GM" || !amHandler()) return;
  const fo = outline ? 0.35 : 0, so = outline ? 0.8 : 0;
  const bad = doors.filter((d) => d.style && (d.style.fillOpacity !== fo || d.style.strokeOpacity !== so));
  if (bad.length) OBR.scene.items.updateItems(bad.map((d) => d.id), (l) => { for (const it of l) { it.style.fillOpacity = fo; it.style.strokeOpacity = so; } }).catch(() => {});
}

let me = "", myConn = "", role = "PLAYER", dpi = 150, party = [];
// เครื่องที่จัดการวาร์ป: GM ที่ connectionId น้อยสุด (ถ้าไม่มี GM ใช้ผู้เล่นที่ connectionId น้อยสุด) → ย้ายครั้งเดียว ไม่ซ้ำ
function amHandler() {
  const all = [{ connectionId: myConn, role }, ...party];
  const gms = all.filter((p) => p.role === "GM");
  const pool = (gms.length ? gms : all).map((p) => p.connectionId).filter(Boolean).sort();
  return !pool.length || pool[0] === myConn;
}
const prev = new Map();          // tokenId -> {x,y} ตำแหน่งล่าสุดที่เห็น
const arrived = new Map();       // tokenId -> doorId ที่เพิ่งวาร์ปมาถึง (กันวาร์ปวน)
const uid = () => Math.random().toString(36).slice(2, 9);

// ---------- วางประตู (GM) ----------
let pending = null; // { pair, id, n }
async function nextName() {
  const doors = (await OBR.scene.items.getItems(isDoor)).filter((d) => d.metadata[META].side === "A");
  return `ประตู ${doors.length + 1}`;
}
// หาภาพแผนที่ (เลเยอร์ MAP) ที่ครอบจุดนี้ เลือกภาพเล็กสุด (ภาพภายในบ้านที่วางทับแผนที่เมือง)
async function mapAt(p) {
  const maps = await OBR.scene.items.getItems((i) => i.layer === "MAP" && i.type === "IMAGE");
  let best = null;
  for (const m of maps) {
    const b = await OBR.scene.items.getItemBounds([m.id]);
    if (p.x >= b.min.x && p.x <= b.max.x && p.y >= b.min.y && p.y <= b.max.y && (!best || b.width * b.height < best.b.width * best.b.height)) best = { m, b };
  }
  return best;
}
function doorShape(p, pair, side, name, mapId) {
  const d = dpi * 0.9;
  return buildShape().shapeType("CIRCLE").width(d).height(d).position(p)
    .fillColor(side === "A" ? "#c06bff" : "#ffb03a").fillOpacity(outline ? 0.35 : 0).strokeColor("#ffffff").strokeOpacity(outline ? 0.8 : 0).strokeWidth(4).strokeDash([12, 8])
    .layer("PROP").locked(false).visible(false).name(`🚪 ${name} (${side === "A" ? "ฝั่ง 1" : "ฝั่ง 2"})`)
    .attachedTo(mapId || undefined).disableAttachmentBehavior(["LOCKED"]) // ติดตามภาพแต่ไม่ถูกล็อกตามภาพแผนที่ที่ล็อกไว้
    .zIndex(Date.now()).metadata({ [META]: { pair, side, name } }).build();
}
// ป้ายชื่อเหนือจุดประตู (GM เห็นเท่านั้น) ติดไปกับจุดประตู
function doorLabel(door, name, side) {
  return buildLabel().plainText(`🚪 ${name} · ${side === "A" ? "1" : "2"}`).position({ x: door.position.x, y: door.position.y - dpi * 0.6 })
    .attachedTo(door.id).layer("TEXT").locked(true).visible(false).disableHit(true).pointerHeight(0)
    .metadata({ [LABEL]: { pair: door.metadata[META].pair, side } }).build();
}
// ขยับจุดประตูให้จุดกลางที่เห็นตรงกับจุดที่คลิกพอดี
async function fixCentre(id, p) {
  try {
    await new Promise((r) => setTimeout(r, 150));
    const b = await OBR.scene.items.getItemBounds([id]);
    const dx = p.x - b.center.x, dy = p.y - b.center.y;
    if (Math.hypot(dx, dy) < 1) return;
    await OBR.scene.items.updateItems([id], (l) => { for (const it of l) it.position = { x: it.position.x + dx, y: it.position.y + dy }; });
    offsets.delete(id);
  } catch { /* ignore */ }
}
async function placeDoor(pos) {
  const p = pos; // วางตรงจุดที่คลิก (ไม่ snap ช่อง)
  if (spending) return placeSceneDoor(p);
  if (!pending) {
    const mp = await mapAt(p);
    const pair = uid(), name = await nextName(), it = doorShape(p, pair, "A", name, mp && mp.m.id);
    await OBR.scene.items.addItems([it]); fixCentre(it.id, p);
    pending = { pair, name, id: it.id };
    OBR.notification.show(`วาง "${name}" ฝั่งแรกแล้ว · คลิกอีกจุดเพื่อวางฝั่งที่สอง (เช่น ประตูในบ้าน)`, "INFO");
  } else {
    const mp = await mapAt(p);
    const it = doorShape(p, pending.pair, "B", pending.name, mp && mp.m.id);
    await OBR.scene.items.addItems([it]); fixCentre(it.id, p);
    OBR.notification.show(`เชื่อม "${pending.name}" เรียบร้อย · ลากตัวละครทับจุดประตูเพื่อวาร์ป`, "SUCCESS");
    pending = null;
  }
}

// ---------- ตรวจการลากทับประตู ----------
async function freeSpot(target, tokenId, chars) {
  const occupied = (q) => chars.some((c) => c.id !== tokenId && dist(c.position, q) < dpi * 0.5);
  if (!occupied(target)) return target;
  for (let r = 1; r <= 3; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const q = { x: target.x + dx * dpi, y: target.y + dy * dpi };
    if (!occupied(q)) return q;
  }
  return target;
}
// จุดที่ตัวละครไปโผล่: กลางวงวาร์ปปลายทาง (ถ้ามีคนยืนอยู่ ไปช่องข้าง ๆ)
// ไม่ล็อกถาวรแล้ว (กันแค่ 0.8 วิหลังมาถึง) → ลากออกแล้ววางกลับบนวาร์ป วาร์ปกลับได้เสมอ
const arrivalSpot = (door, tokenId, chars) => freeSpot(cen(door), tokenId, chars);
// รัศมีจุดประตู (GM ขยายจุดให้คลุมทั้งบ้านได้)
// ขนาดจุดประตู (GM ลากย่อ/ขยายได้): รัศมีจริง และอัตราส่วนเทียบขนาดตั้งต้น 0.9 ช่อง (ใช้ย่อขยายเอฟเฟกต์)
const doorR = (d) => Math.max(dpi * 0.15, ((d.width || dpi * 0.9) * Math.abs((d.scale && d.scale.x) || 1)) / 2);
const doorK = (d) => Math.max(0.25, Math.min(4, (2 * doorR(d)) / (dpi * 0.9)));
let doorsNow = [];
// จุดกลางที่เห็นจริงของจุดประตู (วัดจากกรอบ getItemBounds) · ไม่ถือว่า position คือจุดกลาง
const offsets = new Map(); // doorId → ระยะจาก position ถึงจุดกลาง ต่อ scale 1
const sc = (d) => Math.abs((d.scale && d.scale.x) || 1);
const cen = (d) => { const o = offsets.get(d.id); return o ? { x: d.position.x + o.x * sc(d), y: d.position.y + o.y * sc(d) } : d.position; };
async function measure(d) {
  try { const b = await OBR.scene.items.getItemBounds([d.id]); offsets.set(d.id, { x: (b.center.x - d.position.x) / sc(d), y: (b.center.y - d.position.y) / sc(d) }); syncPortals(doorsNow); } catch { /* ignore */ }
}
const measureAll = (doors) => { for (const d of doors) if (!offsets.has(d.id)) measure(d); };
// position ที่ทำให้จุดกลางตรงกับจุดที่ต้องการ
const posFor = (d, p) => { const o = offsets.get(d.id); return o ? { x: p.x - o.x * sc(d), y: p.y - o.y * sc(d) } : p; };
let busy = false;
// หน้าต่างวงวาร์ปค้างที่ประตู: เปิดเมื่อมีประตูในซีน ปิดเมื่อไม่มี
const IDLE = "th.town-doors/idle";
let idleOpen = false;
// วงวาร์ปแบบวางในฉาก (ค่าเริ่มต้น): local item วิดีโอโปร่งใสบนเลเยอร์ MOUNT → หมอกของ Owlbear บังได้ อยู่ใต้ตัวละคร
const VERSION = "1.18.7";
const VID = (n) => new URL(`./${n}.webm?v=${VERSION}`, location.href).href;
let fogMode = true, showIdle = true;
const portals = new Map(); // doorId → { id, x, y, k, r, v }
// วิดีโอ 512×640 · กลางแท่นอยู่ที่ (304, 480) · รัศมีแท่น 150px = ครึ่งช่อง → 300px ต่อช่อง
// view "tilt" = แท่นมุมเฉียง ลำแสงตั้งขึ้น (กลางแท่น 256,520) · "top" = มองจากบน ลำแสงเฉียง (กลางแท่น 304,480)
let view = "tilt";
const rotOf = (d) => (d && d.metadata && d.metadata[META] && +d.metadata[META].rot) || 0;
function portalImg(name, at, k, layer, rot = 0, label = "Town Doors FX") {
  const tilt = view !== "top";
  return buildImage({ width: 512, height: 640, url: VID(tilt ? name + "-tilt" : name), mime: "video/webm" }, { dpi: 300, offset: tilt ? { x: 256, y: 520 } : { x: 304, y: 480 } })
    .position(at).scale({ x: k, y: k }).rotation(rot).layer(layer).disableHit(true).locked(true).name(label).build();
}
let portalBusy = false, portalAgain = false;
async function syncPortals(doors) {
  if (portalBusy) { portalAgain = true; return; }
  portalBusy = true;
  try {
    const pairs = {};
    for (const d of doors) (pairs[d.metadata[META].pair] ||= []).push(d);
    // วาร์ปที่ GM ซ่อนไว้ (hid) ผู้เล่นไม่เห็นวงวาร์ป แต่ยังวาร์ปได้ (ทางลับ)
    const want = fogMode && showIdle ? doors.filter((d) => (isX(d) || pairs[d.metadata[META].pair].length >= 2) && (role === "GM" || !d.metadata[META].hid)) : [];
    const add = [], upd = [], del0 = [];
    for (const d of want) {
      const c = cen(d), k = doorK(d), r = rotOf(d), p = portals.get(d.id);
      if (p && p.v !== view) { del0.push(p.id); portals.delete(d.id); }
      if (!portals.get(d.id)) { const it = portalImg("warp-idle", c, k, "MOUNT", r, "Town Doors Portal"); add.push([d.id, it, c, k, r]); }
      else if (dist(p, c) > 0.5 || Math.abs(p.k - k) > 0.001 || p.r !== r) upd.push([p.id, c, k, d.id, r]);
    }
    const keep = new Set(want.map((d) => d.id));
    const del = [...portals].filter(([id]) => !keep.has(id));
    if (del0.length) await OBR.scene.local.deleteItems(del0).catch(() => {});
    if (del.length) { await OBR.scene.local.deleteItems(del.map(([, p]) => p.id)).catch(() => {}); for (const [id] of del) portals.delete(id); }
    if (add.length) { await OBR.scene.local.addItems(add.map((a) => a[1])); for (const [id, it, c, k, r] of add) portals.set(id, { id: it.id, x: c.x, y: c.y, k, r, v: view }); }
    if (upd.length) {
      await OBR.scene.local.updateItems(upd.map((u) => u[0]), (l) => { for (const it of l) { const u = upd.find((x) => x[0] === it.id); it.position = u[1]; it.scale = { x: u[2], y: u[2] }; it.rotation = u[4]; } }).catch(() => {});
      for (const [lid, c, k, did, r] of upd) portals.set(did, { id: lid, x: c.x, y: c.y, k, r, v: view });
    }
  } catch (e) { console.error("Town Doors portals", e); }
  finally { portalBusy = false; if (portalAgain) { portalAgain = false; syncPortals(doorsNow); } }
}
// ซ่อมตัวเอง: ถ้าวงวาร์ปถูกลบหายไป (เปลี่ยนซีน/ส่วนเสริมอื่นล้าง local item ฯลฯ) → สร้างใหม่อัตโนมัติ
async function healPortals(localItems) {
  if (!portals.size) return;
  try {
    const have = new Set((localItems || (await OBR.scene.local.getItems())).map((i) => i.id));
    let lost = false;
    for (const [did, p] of [...portals]) if (!have.has(p.id)) { portals.delete(did); lost = true; }
    if (lost) syncPortals(doorsNow);
  } catch { /* ignore */ }
}
async function clearPortals() { const ids = [...portals.values()].map((p) => p.id); portals.clear(); if (ids.length) await OBR.scene.local.deleteItems(ids).catch(() => {}); }
let idleClosedOnce = false;
function syncIdle(doors) {
  syncPortals(doors);
  if (fogMode) doors = []; // แบบวางในฉากไม่ต้องใช้หน้าต่างวาดทับ
  const want = doors.length > 0;
  // หน้าต่างวาดทับจากรอบก่อน (ก่อนรีโหลดส่วนเสริม) อาจค้างอยู่ → ปิดทิ้งครั้งแรกเสมอ
  if (!want && !idleClosedOnce) { idleClosedOnce = true; idleOpen = false; OBR.modal.close(IDLE).catch(() => {}); return; }
  if (want === idleOpen) return;
  idleOpen = want;
  if (want) OBR.modal.open({ id: IDLE, url: "/doors/overlay.html?v=1.18.7", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true }).catch(() => { idleOpen = false; });
  else OBR.modal.close(IDLE).catch(() => {});
}
// รัศมีที่นับว่า "วางบนวาร์ป": ขนาดจุดประตู + เผื่อ 0.4 ช่อง เพราะ Owlbear ดูดโทเคนเข้ากลางช่องตาราง
// (ประตูที่ไม่ได้อยู่กลางช่องพอดี กลางช่องที่ใกล้ที่สุดอาจห่างได้ถึง ~0.7 ช่อง → เดิมวาร์ปบ้างไม่วาร์ปบ้าง)
const hitR = (d) => doorR(d) + dpi * 0.4;
const queued = new Set(); // โทเคนที่วางบนวาร์ประหว่างที่กำลังวาร์ปตัวอื่นอยู่ → ทำต่อทีหลัง ไม่ทิ้ง
// เครื่องที่ลากโทเคนเอง (เลือกโทเคนนั้นอยู่) วาร์ปให้ทันที · GM ผู้จัดการเป็นตัวสำรองหลัง 0.7 วิ
// เดิมให้ GM ผู้จัดการทำคนเดียว → ถ้าเครื่องนั้นพับจอ/อยู่แท็บหลัง (มือถือ) หรือใช้ไฟล์เก่า จะไม่วาร์ป
const claimed = new Map(); // tokenId → เวลาที่มีเครื่องรับไปวาร์ปแล้ว
const isClaimed = (id) => Date.now() - (claimed.get(id) || 0) < 4000 || Date.now() - (arrivedAt.get(id) || 0) < 800;
const arrivedAt = new Map(); // tokenId → เวลาที่เพิ่งวาร์ปมาถึง (กันการย้ายตอนมาถึงถูกนับเป็นการวางบนวาร์ป)
function claim(ids) { const t = Date.now(); for (const id of ids) claimed.set(id, t); try { Promise.resolve(OBR.broadcast.sendMessage(FX_CH, { kind: "claim", ids }, { destination: "REMOTE" })).catch(() => {}); } catch { /* ignore */ } }
function evalMove(c, doors, byPair) {
  const hit = doors.filter((d) => dist(cen(d), c.position) < hitR(d)).sort((x, y) => dist(cen(x), c.position) - dist(cen(y), c.position))[0];
  // ตัวละครโผล่ข้างวาร์ปแล้ว จึงไม่ต้องล็อกถาวร · กันเฉพาะช่วง 0.8 วิหลังมาถึง
  if (!hit || Date.now() - (arrivedAt.get(c.id) || 0) < 800) return null;
  if (isX(hit)) return { c, from: hit, x: true };
  const pr = byPair[hit.metadata[META].pair] || {};
  const to = hit.metadata[META].side === "A" ? pr.B : pr.A;
  return to ? { c, from: hit, to } : null;
}
async function onItems(items) {
  const doors = items.filter(isDoor); doorsNow = doors; syncIdle(doors); measureAll(doors); syncOutline(doors);
  const chars = items.filter((i) => (i.layer === "CHARACTER" || i.layer === "MOUNT") && !isDoor(i));
  const byPair = {};
  for (const d of doors) (byPair[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const moves = [], xmoves = [];
  let mySel = [];
  try { mySel = (await OBR.player.getSelection()) || []; } catch { /* ignore */ }
  for (const c of chars) {
    const old = prev.get(c.id); prev.set(c.id, { x: c.position.x, y: c.position.y });
    // ออกจากประตูที่เพิ่งมาถึงแล้ว → ปลดล็อกให้วาร์ปได้อีก
    const arr = arrived.get(c.id);
    const moved = old && (old.x !== c.position.x || old.y !== c.position.y);
    if (arr) { const d = doors.find((x) => x.id === arr); if (!d || dist(cen(d), c.position) > hitR(d) + dpi * 0.15 || (moved && dist(cen(d), c.position) > doorR(d))) arrived.delete(c.id); }
    if (!moved) continue;
    const mine = mySel.includes(c.id);
    if (!mine && !amHandler()) continue;
    const mv = evalMove(c, doors, byPair);
    if (!mv || isClaimed(c.id)) continue;
    if (!mine) { backup(c.id, { ...c.position }); continue; }
    if (busy) { queued.add(c.id); continue; }
    (mv.x ? xmoves : moves).push(mv);
  }
  if (xmoves.length) { sendAcross(xmoves, items).catch((e) => { console.error(e); OBR.notification.show("ส่งข้ามซีนไม่ได้: " + (e && e.message || e), "ERROR"); }).finally(flushLater); }
  if (moves.length) await doMoves(moves, chars);
}
// GM ผู้จัดการ: รอดูว่าเครื่องที่ลากวาร์ปให้แล้วหรือยัง ถ้ายังและโทเคนยังอยู่บนวาร์ป → วาร์ปเอง
function backup(id, at) {
  setTimeout(async () => {
    if (isClaimed(id)) return;
    const items = await OBR.scene.items.getItems().catch(() => []);
    const c = items.find((i) => i.id === id);
    if (!c || dist(c.position, at) > 1) return;
    if (busy) { queued.add(id); flushLater(); return; }
    const doors = items.filter(isDoor), chars = items.filter((i) => (i.layer === "CHARACTER" || i.layer === "MOUNT") && !isDoor(i));
    const byPair = {};
    for (const d of doors) (byPair[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
    const mv = evalMove(c, doors, byPair);
    if (!mv) return;
    if (mv.x) await sendAcross([mv], items).catch(() => {}); else await doMoves([mv], chars);
  }, 700);
}
function flushLater() { if (queued.size) setTimeout(flushQueued, 80); }
async function flushQueued() {
  if (busy || !queued.size) { if (queued.size) flushLater(); return; }
  const ids = [...queued]; queued.clear();
  const items = await OBR.scene.items.getItems().catch(() => []);
  const doors = items.filter(isDoor), chars = items.filter((i) => (i.layer === "CHARACTER" || i.layer === "MOUNT") && !isDoor(i));
  const byPair = {};
  for (const d of doors) (byPair[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const moves = [], xmoves = [];
  for (const id of ids) { const c = chars.find((x) => x.id === id); const mv = c && !isClaimed(id) && evalMove(c, doors, byPair); if (mv) (mv.x ? xmoves : moves).push(mv); }
  if (xmoves.length) await sendAcross(xmoves, items).catch(() => {});
  if (moves.length) await doMoves(moves, chars);
}
async function doMoves(moves, chars) {
  moves = moves.filter((m) => !isClaimed(m.c.id));
  if (!moves.length) return;
  claim(moves.map((m) => m.c.id));
  busy = true;
  try {
    const plan = [];
    for (const m of moves) { const q = await arrivalSpot(m.to, m.c.id, chars); chars = [...chars, { ...m.c, position: q }]; plan.push({ ...m, q }); }
    // เอฟเฟกต์ประตูเปิดที่ต้นทาง แล้ววาร์ปหลังประตูเปิด
    for (const m of plan) OBR.broadcast.sendMessage(FX_CH, { kind: "open", at: m.c.position, door: cen(m.from), k: doorK(m.from), rot: rotOf(m.from), name: m.from.metadata[META].name }, { destination: "ALL" });
    await new Promise((r) => setTimeout(r, 900)); // รอให้บานประตูเปิดก่อนตัวละครหายเข้าไป
    const top = Date.now();
    // กำแพงหมอก (Dynamic Fog / Smoke & Spectre) กันตัวละครที่มองเห็นได้ไม่ให้ทะลุ → ซ่อนตัวละครก่อน ย้าย แล้วค่อยแสดงกลับ
    const ids = plan.map((m) => m.c.id), wasVisible = new Map(plan.map((m) => [m.c.id, m.c.visible !== false]));
    let hid = false;
    try { await OBR.scene.items.updateItems(ids, (list) => { for (const it of list) it.visible = false; }); hid = true; } catch { /* ผู้เล่นอาจซ่อนไม่ได้ */ }
    await new Promise((r) => setTimeout(r, 60));
    await OBR.scene.items.updateItems(ids, (list) => { list.forEach((it, i) => { const m = plan.find((x) => x.c.id === it.id); it.position = m.q; it.zIndex = top + i; }); });
    if (hid) { await new Promise((r) => setTimeout(r, 60)); await OBR.scene.items.updateItems(ids, (list) => { for (const it of list) it.visible = wasVisible.get(it.id); }).catch(() => {}); }
    for (const m of plan) {
      arrived.set(m.c.id, m.to.id); arrivedAt.set(m.c.id, Date.now()); prev.set(m.c.id, { ...m.q });
      OBR.broadcast.sendMessage(FX_CH, { kind: "arrive", at: m.q, door: cen(m.to), k: doorK(m.to), rot: rotOf(m.to), token: m.c.id, toId: m.to.id, owner: m.c.createdUserId, mover: m.c.lastModifiedUserId, name: m.to.metadata[META].name }, { destination: "ALL" });
    }
  } catch (e) { console.error("Town Doors teleport", e); }
  finally { for (const m of moves) claimed.delete(m.c.id); busy = false; flushLater(); }
}

// ประตูเปิดแบบวางในฉาก (หมอกบังได้) · วิดีโอยาว 2.2 วิ แล้วลบทิ้ง
async function sceneFx(at, mode, k = 1, rot = 0) {
  const it = portalImg(mode === "out" ? "warp-out" : "warp-in", at, k || 1, "ATTACHMENT", rot || 0);
  try { await OBR.scene.local.addItems([it]); } catch { return; }
  setTimeout(() => OBR.scene.local.deleteItems([it.id]).catch(() => {}), 2200);
}
// ---------- เอฟเฟกต์ (local items เห็นเฉพาะเครื่องตัวเอง แต่ทุกเครื่องเล่นพร้อมกัน) ----------
async function portalFx(at, big) {
  const size = dpi * (big ? 2.2 : 1.8);
  const img = buildImage({ width: 200, height: 200, url: new URL("./portal.svg", location.href).href, mime: "image/svg+xml" }, { dpi: 200 * dpi / size, offset: { x: 100, y: 100 } })
    .position(at).layer("POPOVER").disableHit(true).locked(true).scale({ x: 0.01, y: 0.01 }).build();
  try { await OBR.scene.local.addItems([img]); } catch { return; }
  const T = 1100, t0 = performance.now();
  await new Promise((done) => {
    const step = async () => {
      const k = Math.min(1, (performance.now() - t0) / T);
      const grow = k < 0.3 ? k / 0.3 : 1, fade = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      const s = Math.max(0.01, (0.4 + 0.6 * (1 - Math.pow(1 - grow, 3))) * (0.6 + 0.4 * fade));
      try { await OBR.scene.local.updateItems([img.id], (l) => { for (const it of l) { it.scale = { x: s, y: s }; it.rotation = k * 90; it.style && (it.style.opacity = fade); } }); } catch { /* ignore */ }
      if (k < 1) setTimeout(step, 40); else done();
    };
    step();
  });
  OBR.scene.local.deleteItems([img.id]).catch(() => {});
}
async function follow(at) {
  try {
    const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
    await OBR.viewport.animateTo({ position: { x: -at.x * s + w / 2, y: -at.y * s + h / 2 }, scale: s });
  } catch { /* ignore */ }
}
// ผูกประตูเดิมทั้งหมดเข้ากับภาพแผนที่ที่อยู่ข้างใต้ (ขอจากแผง GM)
async function attachAll() {
  const doors = await OBR.scene.items.getItems(isDoor);
  const plan = [];
  for (const d of doors) { const mp = await mapAt(cen(d)); if (mp && d.attachedTo !== mp.m.id) plan.push([d.id, mp.m.id]); }
  if (plan.length) await OBR.scene.items.updateItems(plan.map((x) => x[0]), (l) => { for (const it of l) { it.attachedTo = plan.find((x) => x[0] === it.id)[1]; it.disableAttachmentBehavior = [...new Set([...(it.disableAttachmentBehavior || []), "LOCKED"])]; } });
  OBR.notification.show(plan.length ? `ผูกประตู ${plan.length} จุดเข้ากับภาพแผนที่แล้ว · ย้ายภาพแล้วประตูจะไปด้วย` : "ประตูทุกจุดผูกกับภาพแผนที่อยู่แล้ว", "SUCCESS");
}
// ประตูวาร์ปเคลื่อนไหว: ใช้หน้าต่างเอฟเฟกต์โปร่งใสเต็มจอ (/fx.html เดียวกับ Attack FX) ตามตำแหน่งบนแผนที่แม้เลื่อน/ซูมจอ
function doorFx(at, mode, k = 1, rot = 0) {
  if (fogMode) { sceneFx(at, mode, k, rot); return; }
  const cast = { id: uid(), spell: mode === "out" ? "warpdoor_out" : "warpdoor_in", x: at.x, y: at.y, r: dpi * (k || 1), top: true };
  OBR.modal.open({ id: `th.invoker-fx/fx-${cast.id}`, url: "/fx.html?c=" + encodeURIComponent(JSON.stringify(cast)), fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true })
    .catch(() => portalFx(at, mode === "out"));
}
function onFx(msg) {
  const d = msg.data || {};
  if (d.kind === "claim") { const t = Date.now(); for (const id of d.ids || []) claimed.set(id, t); return; }
  if (d.kind === "arrive" && d.token) { claimed.delete(d.token); arrivedAt.set(d.token, Date.now()); if (d.toId) arrived.set(d.token, d.toId); }
  if (d.kind === "pick" && role === "GM") {
    picked = d.id; pickKeep = true;
    OBR.tool.activateTool(TOOL).then(() => OBR.tool.activateMode(TOOL, MOVE)).then(() => { picked = d.id; }).catch(() => {});
    OBR.notification.show("คลิกหรือลากไปวางที่จุดใหม่บนแผนที่ได้อิสระ", "INFO");
    return;
  }
  if (d.kind === "ver?") { OBR.broadcast.sendMessage(FX_CH, { kind: "ver", v: VERSION }, { destination: "LOCAL" }); return; }
  if (d.kind === "splace" && role === "GM") {
    spending = { link: d.link, end: d.end, name: d.name };
    OBR.tool.activateTool(TOOL).then(() => OBR.tool.activateMode(TOOL, MODE)).catch(() => {});
    OBR.notification.show(`คลิกจุดที่จะวางประตูข้ามซีน "${d.name}"`, "INFO");
    return;
  }
  if (d.kind === "xgone") { OBR.notification.show(`${d.names} เข้าประตูไปซีน "${d.to}" แล้ว · รอ GM เปิดซีนนั้น`, "INFO"); return; }
  if (d.kind === "attach" && role === "GM" && amHandler()) { attachAll().catch((e) => OBR.notification.show("ผูกประตูไม่ได้: " + e.message, "ERROR")); return; }
  if (d.kind === "open") doorFx(d.door || d.at, "in", d.k, d.rot);
  if (d.kind === "arrive") {
    doorFx(d.door, "out", d.k, d.rot);
    const mine = role !== "GM" ? d.owner === me || d.mover === me : d.owner === me && d.mover === me;
    if (mine) follow(d.at);
  }
}

// ---------- กดที่ประตูแล้วจอไปโผล่อีกภาพ ----------
const otherSide = (d) => doorsNow.find((x) => x.id !== d.id && x.metadata[META].pair === d.metadata[META].pair);
async function goTo(door) {
  const to = otherSide(door);
  if (!to && isX(door)) { const l = links[door.metadata[META].x] || {}, o = l[door.metadata[META].side === "A" ? "B" : "A"]; OBR.notification.show(o ? `ประตูนี้ไปซีน "${o.sceneName}" · เปิดซีนนั้นจากรายการซีนของ Owlbear` : "ประตูข้ามซีนนี้ยังไม่ได้วางปลายทาง", "INFO"); return; }
  if (!to) { OBR.notification.show("ประตูนี้ยังไม่ได้เชื่อมอีกฝั่ง", "WARNING"); return; }
  doorFx(cen(door), "in", doorK(door), rotOf(door));
  // หาภาพแผนที่ (เลเยอร์ MAP) ที่มีจุดปลายทางอยู่ แล้วซูมให้เห็นทั้งภาพ
  try {
    const best = await mapAt(cen(to));
    if (best) await OBR.viewport.animateToBounds(best.b); else await follow(cen(to));
  } catch { follow(cen(to)); }
  setTimeout(() => doorFx(cen(to), "out", doorK(to), rotOf(to)), 350);
}
let lastSel = "";
async function onPlayer(p) {
  role = p.role;
  const sel = p.selection || [];
  const key = sel.join(",");
  if (key === lastSel) return; lastSel = key;
  // เลือกจุดประตูได้ตามปกติ (ลากย้าย/ย่อขยายด้วยเครื่องมือปกติของ Owlbear) · ไปอีกฝั่งใช้โหมดเดินทางหรือคลิกขวา
}

// ---------- เริ่ม ----------
OBR.onReady(async () => {
  [me, myConn, role] = await Promise.all([OBR.player.getId(), OBR.player.getConnectionId(), OBR.player.getRole()]);
  party = await OBR.party.getPlayers().catch(() => []);
  OBR.party.onChange((p) => { party = p; });
  OBR.player.onChange(onPlayer);
  // ฟังการเปลี่ยนแปลงของซีนก่อน เผื่อการสร้างเครื่องมือ/เมนูล้มเหลว
  const start = async (ready) => {
    if (!ready) { prev.clear(); portals.clear(); syncIdle([]); return; }
    try { const m = await OBR.scene.getMetadata(); fogMode = m[FOGM] !== false; showIdle = m[SHOW] !== false; view = m[VIEW] === "top" ? "top" : "tilt"; outline = m[OUTLINE] === true; } catch { /* ignore */ }
    try { const old = await OBR.scene.local.getItems((i) => i.name === "Town Doors FX" || i.name === "Town Doors Portal"); if (old.length) await OBR.scene.local.deleteItems(old.map((i) => i.id)); } catch { /* ignore */ }
    portals.clear(); // ล้างแล้วค่อยสร้างใหม่ (เดิมอาจลบวงที่เพิ่งสร้าง แต่ยังจำว่ามีอยู่ → วงหาย)
    dpi = await OBR.scene.grid.getDpi();
    const items = await OBR.scene.items.getItems();
    prev.clear(); for (const i of items) prev.set(i.id, { x: i.position.x, y: i.position.y });
    doorsNow = items.filter(isDoor); syncIdle(doorsNow);
    try { await ensureScene(); measureAll(doorsNow); setTimeout(arrivals, 600); } catch (e) { console.error("Town Doors scene", e); }
    // เอาป้ายชื่อเหนือประตูที่เคยสร้างไว้ออก (ผู้ใช้ไม่อยากให้มีป้าย)
    const oldLabels = items.filter((i) => i.metadata && i.metadata[LABEL]);
    if (oldLabels.length && role === "GM" && amHandler()) OBR.scene.items.deleteItems(oldLabels.map((i) => i.id)).catch(() => {});
    // ปลดล็อกจุดประตูเก่า ให้ GM ลากย้าย/ย่อขยายได้อิสระ
    // (ประตูที่ผูกกับภาพแผนที่ที่ล็อก จะถูกล็อกตามภาพ → ปิดพฤติกรรม LOCKED ของการผูก)
    const fix = doorsNow.filter((d) => d.locked || !(d.disableAttachmentBehavior || []).includes("LOCKED"));
    if (fix.length && role === "GM" && amHandler()) OBR.scene.items.updateItems(fix.map((d) => d.id), (l) => { for (const it of l) { it.locked = false; it.disableAttachmentBehavior = [...new Set([...(it.disableAttachmentBehavior || []), "LOCKED"])]; } }).catch(() => {});
    if (role === "GM" && amHandler() && doorsNow.length) {
      const topProp = Math.max(0, ...items.filter((i) => i.layer === "PROP" && !isDoor(i)).map((i) => i.zIndex || 0));
      const low = doorsNow.filter((d) => (d.zIndex || 0) <= topProp);
      if (low.length) OBR.scene.items.updateItems(low.map((d) => d.id), (l) => { l.forEach((it, i) => { it.zIndex = Date.now() + i; }); }).catch(() => {});
    }
  };
  const readMeta = (m) => {
    const ol = m[OUTLINE] === true; if (ol !== outline) { outline = ol; syncOutline(doorsNow); }
    const f = m[FOGM] !== false, sh = m[SHOW] !== false, v = m[VIEW] === "top" ? "top" : "tilt";
    if (f === fogMode && sh === showIdle && v === view) return;
    fogMode = f; showIdle = sh; view = v;
    if (!fogMode) clearPortals();
    syncIdle(doorsNow);
  };
  OBR.scene.onMetadataChange((m) => { readMeta(m); if (m[SCENE]) sceneInfo = m[SCENE]; });
  OBR.room.onMetadataChange((m) => { links = m[LINKS] || {}; pendingList = m[PENDING] || []; arrivals(); });
  try { const rm = await OBR.room.getMetadata(); links = rm[LINKS] || {}; pendingList = rm[PENDING] || []; } catch { /* ignore */ }
  OBR.scene.local.onChange((l) => healPortals(l));
  setInterval(() => { OBR.scene.isReady().then((r) => { if (r) healPortals(); }).catch(() => {}); }, 4000);
  OBR.scene.onReadyChange(start);
  OBR.scene.items.onChange((items) => onItems(items).catch((e) => console.error("Town Doors", e)));
  OBR.scene.grid.onChange((g) => { dpi = g.dpi; });
  OBR.broadcast.onMessage(FX_CH, onFx);
  start(await OBR.scene.isReady().catch(() => false));
  try { await setupTools(); } catch (e) { console.error("Town Doors tools", e); }
});
async function setupTools() {
  await OBR.contextMenu.create({
    id: "th.town-doors/go",
    icons: [{ icon: "/doors/icon.svg", label: "ไปยังอีกฝั่งของประตู", filter: { every: [{ key: ["metadata", META], value: undefined, operator: "!=" }], max: 1 } }],
    onClick(ctx) { const d = ctx.items[0]; if (d) goTo(d); },
  });
  await OBR.tool.create({ id: TOOL, icons: [{ icon: "/doors/icon.svg", label: "ประตูเชื่อมบ้าน", filter: { roles: ["GM"] } }], defaultMode: NAV });
  await OBR.tool.createMode({
    id: NAV, icons: [{ icon: "/doors/nav.svg", label: "คลิกบ้าน/ประตู = ไปภาพอีกฝั่ง", filter: { activeTools: [TOOL] } }], cursors: [{ cursor: "pointer" }],
    onToolClick(_ctx, ev) {
      const p = ev.pointerPosition;
      const d = doorsNow.filter((x) => dist(cen(x), p) < doorR(x)).sort((a, b) => dist(cen(a), p) - dist(cen(b), p))[0];
      if (d) goTo(d); else OBR.notification.show("ตรงนี้ไม่มีประตู · คลิกที่จุดประตู หรือสลับไปโหมด \"วางประตู\" เพื่อสร้าง", "INFO");
      return false;
    },
  });
  await OBR.tool.createMode({
    id: MODE, icons: [{ icon: "/doors/place.svg", label: "วางประตู: คลิก 2 จุด = 1 คู่", filter: { activeTools: [TOOL] } }], cursors: [{ cursor: "crosshair" }],
    onToolClick(_ctx, ev) { placeDoor(ev.pointerPosition).catch((e) => { console.error(e); OBR.notification.show("วางประตูไม่ได้: " + (e && e.message || e), "ERROR"); }); return false; },
    onDeactivate() { if (pending) OBR.notification.show("ยังวางประตูฝั่งที่สองไม่เสร็จ · กลับมาคลิกต่อได้", "WARNING"); },
  });
  await OBR.tool.createMode({
    id: MOVE, icons: [{ icon: "/doors/move.svg", label: "ย้ายประตู: ลากจุดประตูไปวางได้อิสระ (หรือคลิกประตู แล้วคลิกจุดใหม่)", filter: { activeTools: [TOOL] } }], cursors: [{ cursor: "move" }],
    onToolClick(_ctx, ev) { moveClick(ev.pointerPosition).catch((e) => OBR.notification.show("ย้ายประตูไม่ได้: " + (e && e.message || e), "ERROR")); return false; },
    onToolDragStart(_ctx, ev) { dragStart(ev.pointerPosition); },
    onToolDragMove(_ctx, ev) { dragMove(ev.pointerPosition); },
    onToolDragEnd(_ctx, ev) { dragEnd(ev.pointerPosition).catch((e) => OBR.notification.show("ย้ายประตูไม่ได้: " + (e && e.message || e), "ERROR")); },
    onToolDragCancel() { if (drag) { const { d } = drag; drag = null; OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) it.position = d.position; }).catch(() => {}); } },
    onDeactivate() { setTimeout(() => { if (!pickKeep) picked = null; pickKeep = false; }, 0); },
  });
}
// สร้างจุดประตูใหม่แทนตัวเดิม (ใช้เมื่อแก้ไอเท็มเดิมไม่ได้) · คงขนาด ชื่อ คู่ การแสดง
async function recreateDoor(d, o = {}) {
  const m = d.metadata[META], s = Math.abs((d.scale && d.scale.x) || 1);
  const it = doorShape(o.position || d.position, m.pair, m.side, m.name, o.mapId !== undefined ? o.mapId : d.attachedTo);
  it.scale = { x: o.scale || s, y: o.scale || s }; it.visible = d.visible;
  await OBR.scene.items.deleteItems([d.id]);
  await OBR.scene.items.addItems([it]);
  return it;
}
// ---------- ย้ายประตู (GM): คลิกประตูเพื่อเลือก แล้วคลิกจุดใหม่ ----------
let picked = null, pickKeep = false;
const doorAt = (p) => doorsNow.filter((x) => dist(cen(x), p) < doorR(x)).sort((a, b) => dist(cen(a), p) - dist(cen(b), p))[0];
const sideTxt = (d) => (d.metadata[META].side === "A" ? "ฝั่ง 1" : "ฝั่ง 2");
async function moveClick(pos) {
  const hit = doorAt(pos);
  if (!picked || (hit && hit.id !== picked)) {
    if (!hit) { OBR.notification.show("คลิกที่จุดประตูที่ต้องการย้ายก่อน", "INFO"); return; }
    picked = hit.id;
    OBR.notification.show(`เลือก "${hit.metadata[META].name}" ${sideTxt(hit)} แล้ว · คลิกจุดใหม่ที่จะย้ายไป`, "INFO");
    return;
  }
  const d = doorsNow.find((x) => x.id === picked);
  if (!d) { picked = null; return; }
  if (hit && hit.id === picked) { OBR.notification.show("คลิกจุดใหม่ที่ว่างอยู่ (คลิกประตูเดิมซ้ำ = ยังไม่ย้าย)", "INFO"); return; }
  await commitMove(d, pos);
  picked = null;
}
// วางประตูที่จุดใหม่แบบอิสระ (ไม่ snap ช่อง) · ผูกกับภาพ MAP ที่อยู่ใต้จุดใหม่ · ถ้า Owlbear ไม่ยอมแก้ไอเท็มเดิม → สร้างใหม่
async function commitMove(d, target, raw) {
  const p = raw ? target : posFor(d, target);
  const mp = await mapAt(raw ? cen({ ...d, position: p }) : target);
  const mid = mp ? mp.m.id : undefined;
  let ok = false;
  try {
    await OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) { it.position = p; it.attachedTo = mid; it.locked = false; it.zIndex = Date.now(); it.disableAttachmentBehavior = [...new Set([...(it.disableAttachmentBehavior || []), "LOCKED"])]; } });
    await new Promise((r) => setTimeout(r, 300));
    const [now] = await OBR.scene.items.getItems([d.id]);
    ok = !!now && dist(now.position, p) < 1;
  } catch { ok = false; }
  if (!ok) await recreateDoor(d, { position: p, mapId: mid });
  else if (!raw) fixCentre(d.id, target);
  OBR.notification.show(`ย้าย "${d.metadata[META].name}" ${sideTxt(d)} แล้ว`, "SUCCESS");
}
// ลากประตูอิสระด้วยเครื่องมือย้ายประตู (ไม่ติดกำแพงหมอก/ภาพบ้านที่บัง เพราะย้ายผ่าน API)
let drag = null, lastPush = 0;
function dragStart(p) {
  const wide = doorsNow.filter((x) => dist(cen(x), p) < doorR(x) + dpi * 0.35).sort((a, b) => dist(cen(a), p) - dist(cen(b), p))[0];
  const d = wide || (picked && doorsNow.find((x) => x.id === picked));
  if (!d) { drag = null; return; }
  const pp = posFor(d, p); drag = { d, off: wide ? { x: d.position.x - p.x, y: d.position.y - p.y } : { x: pp.x - p.x, y: pp.y - p.y }, q: null };
}
function dragMove(p) {
  if (!drag) return;
  drag.q = { x: p.x + drag.off.x, y: p.y + drag.off.y };
  const t = Date.now();
  if (t - lastPush < 60) return;
  lastPush = t;
  OBR.scene.items.updateItems([drag.d.id], (l) => { for (const it of l) it.position = drag.q; }).catch(() => {});
}
async function dragEnd(p) {
  if (!drag) return;
  const { d } = drag; dragMove(p); const q = drag.q || d.position; drag = null; picked = null;
  await commitMove(d, q, true);
}

// ---------- ประตูข้ามซีน ----------
// Owlbear สลับซีนเองไม่ได้ และทั้งห้องอยู่ซีนเดียวกัน → ตัวละครที่เข้าประตูจะถูกเก็บไว้ (room metadata)
// แล้วไปโผล่ที่ประตูปลายทางเองเมื่อ GM เปิดซีนนั้น
let sceneInfo = null, spending = null, links = {}, pendingList = [], arriving = false;
async function ensureScene() {
  const m = await OBR.scene.getMetadata();
  sceneInfo = m[SCENE] || null;
  if ((!sceneInfo || !sceneInfo.id) && role === "GM" && amHandler()) {
    sceneInfo = { id: uid() + uid(), name: "ซีนนี้" };
    await OBR.scene.setMetadata({ [SCENE]: sceneInfo });
  }
  // ลบปลายประตูที่อ้างซีนนี้แต่ไม่มีประตูแล้ว
  if (sceneInfo && role === "GM" && amHandler()) {
    const here = new Set((await OBR.scene.items.getItems()).filter(isX).map((d) => d.metadata[META].x + ":" + d.metadata[META].side));
    const rm = await OBR.room.getMetadata(); links = rm[LINKS] || {};
    let changed = false; const nl = JSON.parse(JSON.stringify(links));
    for (const [k, l] of Object.entries(nl)) for (const e of ["A", "B"]) if (l[e] && l[e].scene === sceneInfo.id && !here.has(k + ":" + e)) { delete l[e]; changed = true; }
    for (const [k, l] of Object.entries(nl)) if (!l.A && !l.B) { delete nl[k]; changed = true; }
    if (changed) { links = nl; await OBR.room.setMetadata({ [LINKS]: nl }); }
  }
}
async function placeSceneDoor(p) {
  const sp = spending; spending = null;
  if (!sceneInfo) await ensureScene();
  if (!sceneInfo) { OBR.notification.show("ซีนนี้ยังไม่พร้อม ลองใหม่อีกครั้ง", "WARNING"); return; }
  const mp = await mapAt(p);
  const it = doorShape(p, "x:" + sp.link, sp.end, sp.name, mp && mp.m.id);
  it.metadata[META].x = sp.link;
  it.name = `🌀 ${sp.name} (ข้ามซีน)`;
  await OBR.scene.items.addItems([it]); fixCentre(it.id, p);
  const rm = await OBR.room.getMetadata(); const nl = { ...(rm[LINKS] || {}) };
  nl[sp.link] = { ...(nl[sp.link] || {}), name: sp.name, [sp.end]: { scene: sceneInfo.id, sceneName: sceneInfo.name } };
  links = nl; await OBR.room.setMetadata({ [LINKS]: nl });
  const other = nl[sp.link][sp.end === "A" ? "B" : "A"];
  OBR.notification.show(other ? `เชื่อม "${sp.name}" กับซีน "${other.sceneName}" แล้ว` : `วาง "${sp.name}" แล้ว · ไปเปิดซีนปลายทาง แล้วกด "วางปลายทางที่นี่" ในแผง`, "SUCCESS");
  setTimeout(arrivals, 400);
}
// ตัวละคร + ของที่ผูกติดตัว (ป้ายเลือด สถานะ ฯลฯ)
function withChildren(root, items) {
  const out = [root], seen = new Set([root.id]);
  for (let i = 0; i < out.length; i++) for (const it of items) if (it.attachedTo === out[i].id && !seen.has(it.id)) { seen.add(it.id); out.push(it); }
  return out;
}
const plain = (it) => { const o = JSON.parse(JSON.stringify(it)); delete o.lastModified; delete o.lastModifiedUserId; return o; };
async function sendAcross(xmoves, items) {
  xmoves = xmoves.filter((m) => !isClaimed(m.c.id));
  if (!xmoves.length) return;
  claim(xmoves.map((m) => m.c.id));
  busy = true;
  try {
    const rm = await OBR.room.getMetadata();
    const L = rm[LINKS] || {}; let pend = [...(rm[PENDING] || [])];
    const go = [];
    for (const m of xmoves) {
      const mm = m.from.metadata[META], to = mm.side === "A" ? "B" : "A", dest = (L[mm.x] || {})[to];
      if (!dest) { OBR.notification.show(`ประตู "${mm.name}" ยังไม่ได้วางปลายทางในซีนอื่น`, "WARNING"); continue; }
      go.push({ ...m, to, dest, list: withChildren(m.c, items).map(plain) });
    }
    if (!go.length) return;
    for (const m of go) OBR.broadcast.sendMessage(FX_CH, { kind: "open", at: m.c.position, door: cen(m.from), k: doorK(m.from), rot: rotOf(m.from) }, { destination: "ALL" });
    await new Promise((r) => setTimeout(r, 900));
    for (const m of go) pend.push({ id: uid(), link: m.from.metadata[META].x, to: m.to, from: m.from.metadata[META].side, name: m.c.name || "ตัวละคร", fromScene: sceneInfo && sceneInfo.name, owner: m.c.createdUserId, mover: m.c.lastModifiedUserId, items: m.list });
    let size = JSON.stringify(pend).length;
    if (size > 12000) { // room metadata จำกัด 16KB → ตัด metadata ของส่วนเสริมอื่นออก
      pend = pend.map((e) => ({ ...e, items: e.items.map((it) => ({ ...it, metadata: Object.fromEntries(Object.entries(it.metadata || {}).filter(([k]) => k.startsWith("th.town-doors"))) })) }));
      size = JSON.stringify(pend).length;
      OBR.notification.show("ข้อมูลตัวละครใหญ่เกิน ตัดข้อมูลของส่วนเสริมอื่นบนโทเคนออกบางส่วน", "WARNING");
    }
    if (size > 15000) { OBR.notification.show("ส่งข้ามซีนไม่ได้: ตัวละครที่รออยู่มากเกินไป เปิดซีนปลายทางก่อน", "ERROR"); return; }
    await OBR.room.setMetadata({ [PENDING]: pend });
    pendingList = pend;
    await OBR.scene.items.deleteItems(go.flatMap((m) => m.list.map((i) => i.id)));
    for (const m of go) prev.delete(m.c.id);
    const byScene = {};
    for (const m of go) (byScene[m.dest.sceneName] ||= []).push(m.c.name || "ตัวละคร");
    for (const [sn, names] of Object.entries(byScene)) {
      OBR.notification.show(`${names.join(", ")} รอไปซีน "${sn}" · เปิดซีนนั้นจากรายการซีนได้เลย`, "SUCCESS");
      OBR.broadcast.sendMessage(FX_CH, { kind: "xgone", names: names.join(", "), to: sn }, { destination: "REMOTE" });
    }
    if (go.some((m) => sceneInfo && m.dest.scene === sceneInfo.id)) setTimeout(arrivals, 300);
  } finally { busy = false; }
}
// วางตัวละครที่รออยู่ ถ้าประตูปลายทางอยู่ในซีนที่เปิดอยู่
async function arrivals() {
  if (arriving || role !== "GM" || !amHandler() || !sceneInfo) return;
  const mine = pendingList.filter((e) => ((links[e.link] || {})[e.to] || {}).scene === sceneInfo.id);
  if (!mine.length) return;
  arriving = true;
  try {
    const items = await OBR.scene.items.getItems();
    const doors = items.filter(isX);
    const chars = items.filter((i) => (i.layer === "CHARACTER" || i.layer === "MOUNT") && !isDoor(i));
    const done = [];
    for (const e of mine) {
      const door = doors.find((d) => d.metadata[META].x === e.link && d.metadata[META].side === e.to);
      if (!door) continue;
      const main = e.items[0];
      const q = await arrivalSpot(door, main.id, chars);
      const dx = q.x - main.position.x, dy = q.y - main.position.y, top = Date.now();
      const add = e.items.map((it, i) => ({ ...it, position: { x: it.position.x + dx, y: it.position.y + dy }, zIndex: i === 0 ? top : it.zIndex }));
      const exist = new Set(items.map((i) => i.id));
      const clash = add.filter((i) => exist.has(i.id)).map((i) => i.id);
      if (clash.length) await OBR.scene.items.deleteItems(clash);
      await OBR.scene.items.addItems(add);
      chars.push({ ...main, position: q });
      arrived.set(main.id, door.id); prev.set(main.id, { ...q });
      done.push(e.id);
      OBR.broadcast.sendMessage(FX_CH, { kind: "arrive", at: q, door: cen(door), k: doorK(door), rot: rotOf(door), token: main.id, toId: door.id, owner: e.owner, mover: e.mover }, { destination: "ALL" });
    }
    if (done.length) {
      const rm = await OBR.room.getMetadata();
      pendingList = (rm[PENDING] || []).filter((x) => !done.includes(x.id));
      await OBR.room.setMetadata({ [PENDING]: pendingList });
      OBR.notification.show(`ตัวละครข้ามซีนมาถึงแล้ว ${done.length} ตัว`, "SUCCESS");
    }
  } catch (e) { console.error("Town Doors arrivals", e); }
  finally { arriving = false; }
}
