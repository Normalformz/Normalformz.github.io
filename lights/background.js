// Flicker Lights · ทุกเครื่องสร้างแสงของตัวเอง (local) จากจุดแสงในฉาก แล้วกระพริบเองในเครื่อง ไม่ส่งข้อมูลระหว่างกัน
// แต่ละดวง = แสงจริงของ Dynamic Fog (เปิดหมอก กำแพงบังได้) + วงเรืองแสง 6 ชั้นบนเลเยอร์ PROP (อยู่ใต้หมอก ผู้เล่นไม่เห็นถ้ายังมืด)
import OBR, { buildCurve, buildLight } from "@owlbear-rodeo/sdk";
import { META, TOOL, MODE, PENDING, STYLES, defaults, flicker, seedOf, RINGS, RING_A, lightK, ringScale, ringAlpha, waver } from "./shared.js?v=1.9.2";

const errText = (e) => { try { return (e && (e.message || (e.error && (e.error.message || e.error.name)))) || JSON.stringify(e).slice(0, 160); } catch { return String(e); } };
let warned = false, role = "PLAYER", dpi = 150, ftPx = 30, ready = false;
const built = new Map();   // markerId → { sig, light, rings: [ids], cfg, seed, px }
const circle = (r) => { const n = 28, pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); } return pts; };
const lighten = (hex, k) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, m = (v) => Math.round(v + (255 - v) * k); return "#" + ((m(r) << 16) | (m(g) << 8) | m(b)).toString(16).padStart(6, "0"); };

async function gridInfo() {
  dpi = await OBR.scene.grid.getDpi().catch(() => 150);
  const sc = await OBR.scene.grid.getScale().catch(() => null);
  const mult = (sc && sc.parsed && sc.parsed.multiplier) || 5;
  ftPx = dpi / mult;   // 1 ft (หรือ 1 หน่วยของกริด) = กี่พิกเซล
}
function makeLocal(m, cfg) {
  const px = Math.max(dpi * 0.05, cfg.ft * ftPx), items = [], rings = [];
  const cone = cfg.style === "window" ? Math.min(360, Math.max(10, cfg.cone ?? 80)) : 360;
  const light = buildLight().position(m.position).rotation(((cfg.dir ?? 0) + (m.rotation || 0)) % 360).outerAngle(cone).innerAngle(cone >= 360 ? 360 : cone * 0.3)   // ไม่ attach กับจุดที่ซ่อน (แบบเดียวกับแสงของ Hawkhaven ที่ใช้ได้) · ย้ายจุด = สร้างใหม่
    .attenuationRadius(px).sourceRadius(cfg.style === "window" ? dpi * (cfg.win ?? 0.8) : dpi * 0.12).falloff(1)   /* ต้นแสงมีขนาด = ขอบ/เงานุ่ม ไม่เป็นเหลี่ยม */.lightType(cfg.sight === false ? "PRIMARY" : "SECONDARY")   /* SECONDARY = เห็นเมื่อตัวละครมองเห็น (ประตูปิด = ไม่เห็น) · PRIMARY = เห็นเสมอ */.zIndex(0)   /* zIndex ของแสง = ระดับความสูง: 0 = กำแพงทุกระดับบังได้ และยังตัดหมอก (≥0) · ค่าสูงจะทะลุกำแพง */.name("Flicker light").build();
  items.push(light);
  // v1.1.0: ไม่มีวงเรืองแสงสี เอาแค่แสงที่เปิดแผนที่
  if (false) RINGS.forEach((k, i) => {
    const col = i >= 7 ? lighten(cfg.color, 0.25 + 0.12 * (i - 7)) : cfg.color;   // แกนกลางสว่างขึ้น
    const it = buildCurve().points(circle(px * k)).position(m.position).closed(true).tension(0.4).strokeWidth(1).strokeOpacity(0)
      .fillColor(col).fillOpacity(RING_A[i]).layer("PROP").zIndex(-1e6 + i).disableHit(true).locked(true)
      .attachedTo(m.id).disableAttachmentBehavior(["VISIBLE", "SCALE", "ROTATION", "LOCKED"]).name("Flicker glow").build();
    items.push(it); rings.push(it.id);
  });
  return { items, light: light.id, rings, px };
}
let syncing = false, again = false;
async function sync() {
  if (!ready) return;
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    const marks = await OBR.scene.items.getItems((i) => !!i.metadata[META]);
    // GM ย่อ/ขยายจุดแสงด้วยที่จับของ Owlbear → เอาสเกลไปคูณรัศมี แล้วคืนสเกลเป็น 1 (แผงจะแสดง ft ถูกต้อง)
    const scaled = role === "GM" ? marks.filter((m) => m.scale && Math.abs(Math.abs(m.scale.x) - 1) > 0.01) : [];
    if (scaled.length) OBR.scene.items.updateItems(scaled.map((m) => m.id), (l) => { for (const it of l) {
      const k = (Math.abs(it.scale.x) + Math.abs(it.scale.y)) / 2, c = it.metadata[META];
      it.metadata[META] = { ...c, ft: Math.min(500, Math.max(1, Math.round((c.ft || 20) * k * 2) / 2)) }; it.scale = { x: 1, y: 1 };
    } }).catch(() => {});
    const want = new Map(marks.map((m) => [m.id, m]));
    const del = [], add = [];
    for (const [id, b] of built) if (!want.has(id)) { del.push(b.light, ...b.rings); built.delete(id); }
    for (const m of marks) {
      const cfg = { ...defaults(m.metadata[META].style), ...m.metadata[META] }, sc = m.scale ? (Math.abs(m.scale.x) + Math.abs(m.scale.y)) / 2 : 1;
      cfg.ft = cfg.ft * sc;   // ระหว่างกำลังย่อ/ขยาย ให้แสงตามทันที
      const sig = JSON.stringify(cfg) + "|" + ftPx + "|" + Math.round(m.position.x) + "," + Math.round(m.position.y) + "," + Math.round(m.rotation || 0);
      const b = built.get(m.id);
      if (b && b.sig === sig) continue;
      if (b) del.push(b.light, ...b.rings);
      const L = makeLocal(m, cfg);
      add.push(...L.items);
      built.set(m.id, { sig, light: L.light, rings: L.rings, cfg, seed: seedOf(m.id), px: L.px, pos: { x: m.position.x, y: m.position.y }, rot: ((cfg.dir ?? 0) + (m.rotation || 0)) % 360 });
    }
    if (del.length) await OBR.scene.local.deleteItems(del).catch(() => {});
    if (add.length) await OBR.scene.local.addItems(add).catch((e) => { console.warn("lights add", e); if (role === "GM" && !warned) { warned = true; OBR.notification.show("สร้างแสงไม่ได้: " + errText(e), "ERROR"); } });
  } finally { syncing = false; if (again) { again = false; sync(); } }
}
// ---------- กระพริบ: อัปเดตเฉพาะของในเครื่อง 10 ครั้ง/วิ ----------
let ticking = false;
setInterval(async () => {   // 12 ครั้ง/วิ
  if (!ready || ticking || !built.size || document.visibilityState === "hidden") return;
  ticking = true;
  const t = Date.now() / 1000, vals = new Map(), ids = [];
  for (const [, b] of built) {
    const v = Math.max(0.02, flicker(b.cfg.style, t + b.seed, b.seed) * (b.cfg.bright ?? 1));
    vals.set(b.light, { kind: "L", v, b }); ids.push(b.light);
    b.rings.forEach((r, i) => { vals.set(r, { kind: "R", v, i, b }); ids.push(r); });
  }
  try {
    await OBR.scene.local.updateItems(ids, (list) => {
      for (const it of list) {
        const x = vals.get(it.id); if (!x) continue;
        if (x.kind === "L") {
          it.attenuationRadius = Math.max(1, x.b.px * lightK(x.b.cfg.style, x.v));
          const wv = waver(x.b.cfg.style, t, x.b.seed);
          it.falloff = wv.falloff;
          if (wv.drot && x.b.rot != null) it.rotation = x.b.rot + wv.drot;
          if (x.b.pos) it.position = { x: x.b.pos.x + wv.dx * dpi, y: x.b.pos.y + wv.dy * dpi };
        }
        else { const s = ringScale(x.b.cfg.style, x.v); it.scale = { x: s, y: s }; it.style.fillOpacity = ringAlpha(x.i, x.v); }
      }
    });
  } catch { /* ignore */ }
  ticking = false;
}, 80);

// ---------- พรีวิวแสงตามเมาส์ระหว่างใช้เครื่องมือวาง (เฉพาะเครื่อง GM, local) ----------
let prevOn = false, prevIds = [], prevPos = null, prevBusy = false, prevDirty = false, prevSig = "";
async function clearPreview() {
  const ids = prevIds; prevIds = []; prevSig = "";
  const stale = await OBR.scene.local.getItems((i) => i.name === "Flicker preview").catch(() => []);
  const all = [...new Set([...ids, ...stale.map((i) => i.id)])];
  if (all.length) await OBR.scene.local.deleteItems(all).catch(() => {});
}
async function movePreview() {
  if (prevBusy) { prevDirty = true; return; }
  if (!prevOn || !prevPos) return;
  prevBusy = true;
  try {
    const cfg = pending(), sig = JSON.stringify(cfg) + "|" + ftPx;
    if (!prevIds.length || sig !== prevSig) {
      await clearPreview();
      const L = makeLocal({ id: "preview", position: prevPos, rotation: 0 }, { ...cfg, sight: false });   // พรีวิวให้ GM เห็นเสมอ
      const px = L.px;
      const ring = buildCurve().points(circle(px)).position(prevPos).closed(true).tension(0)
        .strokeColor("#ffd27a").strokeOpacity(0.85).strokeWidth(Math.max(2, dpi * 0.03)).strokeDash([dpi * 0.15, dpi * 0.1])
        .fillColor("#ffd27a").fillOpacity(0.06).layer("CONTROL").disableHit(true).name("Flicker preview").build();
      const light = { ...L.items[0], name: "Flicker preview" };
      const add = [light, ring];
      await OBR.scene.local.addItems(add).catch(async () => { await OBR.scene.local.addItems([light]).catch(() => {}); add.pop(); });
      prevIds = add.map((i) => i.id); prevSig = sig;
    } else {
      const p = prevPos;
      await OBR.scene.local.updateItems(prevIds, (l) => { for (const it of l) it.position = { x: p.x, y: p.y }; }).catch(() => {});
    }
  } finally {
    prevBusy = false;
    if (prevDirty) { prevDirty = false; setTimeout(movePreview, 16); }
  }
}
addEventListener("storage", (e) => { if (e.key === PENDING && prevOn) { prevSig = "x"; movePreview(); } });   // ปรับค่าในแผงระหว่างพรีวิว

// ---------- เครื่องมือวางแสง (GM) ----------
function pending() { try { return { ...defaults(), ...JSON.parse(localStorage.getItem(PENDING) || "{}") }; } catch { return defaults(); } }
function marker(pos, cfg) {
  const r = dpi * 0.1, st = STYLES[cfg.style] || STYLES.torch, show = localStorage.getItem("th-lights-dots") === "1";   // ค่าเริ่มต้น: ซ่อนจุด
  return buildCurve().points(circle(r)).position(pos).closed(true).tension(0.4).strokeColor("#ffffff").strokeOpacity(0).strokeWidth(1)
    .fillColor("#ffd27a").fillOpacity(show ? 0.9 : 0)   /* จุดเล็ก ๆ เห็นแค่ GM (ซ่อน/แสดงได้จากแผง) */
    .layer("PROP").visible(false).locked(false).name(`${st.icon} ${st.name}`).metadata({ [META]: cfg }).build();
}
async function setupTool() {
  await OBR.tool.create({ id: TOOL, icons: [{ icon: "/lights/icon.svg", label: "วางแสงกระพริบ", filter: { roles: ["GM"] } }], defaultMode: MODE });
  await OBR.tool.createMode({
    id: MODE, icons: [{ icon: "/lights/icon.svg", label: "คลิกบนแผนที่เพื่อวางแสง (ค่าตามแผง Flicker Lights)", filter: { activeTools: [TOOL] } }], cursors: [{ cursor: "crosshair" }],
    onActivate() { prevOn = true; },
    onDeactivate() { prevOn = false; clearPreview(); },
    onToolMove(_c, ev) { prevPos = ev.pointerPosition; movePreview(); },
    onToolClick(_c, ev) {   // ต้องเป็นฟังก์ชันธรรมดา คืน false ทันที (แบบ Town Doors) · ถ้าพังให้ขึ้นข้อความ
      let cfg;
      try { cfg = pending(); } catch (e) { cfg = defaults(); }
      Promise.resolve().then(() => OBR.scene.items.addItems([marker(ev.pointerPosition, cfg)]))
        .then(() => OBR.notification.show(`วาง${(STYLES[cfg.style] || STYLES.torch).name}แล้ว`, "SUCCESS"))
        .catch((e) => {   // ลองอีกครั้งด้วยจุดแบบพื้นฐานที่สุด แล้วแสดงสาเหตุให้อ่านออก
          console.error("lights place", e);
          const why = errText(e);
          const basic = buildCurve().points(circle(dpi * 0.12)).position(ev.pointerPosition).closed(true)
            .fillColor("#ffd27a").fillOpacity(localStorage.getItem("th-lights-dots") === "1" ? 0.9 : 0).strokeColor("#ffd27a").strokeOpacity(0).strokeWidth(1)
            .layer("PROP").visible(false).name("Flicker light point").metadata({ [META]: JSON.parse(JSON.stringify(cfg)) }).build();
          return OBR.scene.items.addItems([basic])
            .then(() => OBR.notification.show(`วาง${(STYLES[cfg.style] || STYLES.torch).name}แล้ว (แบบสำรอง)`, "SUCCESS"))
            .catch((e2) => OBR.notification.show("วางแสงไม่ได้: " + why + " / " + errText(e2), "ERROR"));
        });
      return false;
    },
  });
}
async function onScene(isReady) {
  ready = isReady;
  if (!isReady) { built.clear(); return; }
  const old = await OBR.scene.local.getItems((i) => i.name === "Flicker light" || i.name === "Flicker glow" || i.name === "Flicker preview").catch(() => []);
  if (old.length) await OBR.scene.local.deleteItems(old.map((i) => i.id)).catch(() => {});
  built.clear();
  if (role === "GM") {   // ทำทุกจุดให้ตรงกับปุ่ม 👁️ (ค่าเริ่มต้น = ซ่อน)
    const show = localStorage.getItem("th-lights-dots") === "1", op = show ? 0.9 : 0;
    const ms = await OBR.scene.items.getItems((i) => !!i.metadata[META] && i.style && (i.style.fillOpacity !== op || i.style.strokeOpacity !== 0)).catch(() => []);
    if (ms.length) await OBR.scene.items.updateItems(ms.map((i) => i.id), (l) => { for (const it of l) { it.style.fillColor = "#ffd27a"; it.style.fillOpacity = op; it.style.strokeOpacity = 0; it.style.strokeWidth = 1; } }).catch(() => {});
  }
  await gridInfo();
  sync();
}
OBR.onReady(async () => {
  role = await OBR.player.getRole().catch(() => "PLAYER");
  if (role === "GM") setupTool().catch((e) => console.warn("lights tool", e));
  OBR.scene.items.onChange(() => sync());
  OBR.scene.grid.onChange(async () => { await gridInfo(); sync(); });
  OBR.scene.onReadyChange(onScene);
  onScene(await OBR.scene.isReady());
});
