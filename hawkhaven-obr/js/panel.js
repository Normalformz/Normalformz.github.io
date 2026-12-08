/* GM control panel (action popover) */
import { SDK_URL, ID, K, BASE, MAPS, loadMap } from "./common.js";
import { CNAME } from "./fxcore.js";
const { default: OBR, buildImage } = await import(SDK_URL);

const $ = (s) => document.querySelector(s);
const app = $("#app");
let FX = {}, MAP = null, role = "PLAYER", sel = [], names = {};

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "on") e.onclick = v; else if (k === "cls") e.className = v; else e.setAttribute(k, v); }
  for (const k of kids) e.append(k);
  return e;
};
const btn = (label, fn, cls = "") => h("button", { on: fn, cls }, label);
const now = () => Date.now();

async function setFx(patch) {
  FX = Object.assign({}, FX, patch);
  await OBR.scene.setMetadata({ [K.fx]: FX });
  render();
}
const v4 = () => Object.assign({ vic: "", cs: 0, ct: 0, sv: 0, dead: [] }, FX.v4 || {});

async function refreshSel() {
  sel = (await OBR.player.getSelection()) || [];
  const ids = [...new Set([...sel, v4().vic, ...v4().dead, FX.tent && FX.tent.to].filter(Boolean))];
  if (ids.length) for (const it of await OBR.scene.items.getItems(ids)) names[it.id] = it.name || "ไม่มีชื่อ";
  render();
}

/* ---------- map placement ---------- */
async function placeMap(id) {
  const md = await loadMap(id), G = await OBR.scene.grid.getDpi();
  const old = await OBR.scene.items.getItems((it) => it.metadata && it.metadata[K.tile]);
  if (old.length) await OBR.scene.items.deleteItems(old.map((i) => i.id));
  const tiles = md.tiles.map(([c, r, w, hh], n) =>
    buildImage({ width: w * md.px, height: hh * md.px, url: `${BASE}maps/${id}/t_${c / md.tile}_${r / md.tile}.webp`, mime: "image/webp" },
      { dpi: md.px, offset: { x: 0, y: 0 } })
      .position({ x: c * G, y: r * G }).layer("MAP").locked(true).disableHit(false)
      .name(`${md.name} ${n + 1}/${md.tiles.length}`).metadata({ [K.tile]: id }).zIndex(n).build());
  await OBR.scene.items.addItems(tiles);
  await OBR.scene.setMetadata({ [K.map]: { id, x: 0, y: 0, G, v: now() }, [K.doors]: null,
    [K.fx]: Object.assign({}, FX, { lake: id === "hv00", round: 0, deb: {} }) });
  try { await OBR.viewport.animateToBounds({ min: { x: 0, y: 0 }, max: { x: md.cols * G, y: md.rows * G }, width: md.cols * G, height: md.rows * G, center: { x: md.cols * G / 2, y: md.rows * G / 2 } }); } catch (e) {}
  OBR.notification.show(`วางแผนที่ ${md.name} แล้ว · เปิดหมอก (Fog → Fill) แล้วคลิกขวา token → 👁 มองเห็น`);
}
async function removeMap() {
  const old = await OBR.scene.items.getItems((it) => it.metadata && it.metadata[K.tile]);
  if (old.length) await OBR.scene.items.deleteItems(old.map((i) => i.id));
  await OBR.scene.setMetadata({ [K.map]: null, [K.doors]: null });
}

/* ---------- actions ---------- */
const needSel = (n = 1) => { if (sel.length < n) { OBR.notification.show("เลือก token บนแผนที่ก่อนครับ", "WARNING"); return false; } return true; };
function setVictim() {
  if (!needSel()) return;
  const V = v4(), id = sel[sel.length - 1], dead = V.dead.slice();
  if (V.vic && V.vic !== id && V.cs === 5 && !V.sv && !dead.includes(V.vic)) dead.push(V.vic);
  setFx({ v4: { vic: id, cs: 1, ct: now(), sv: 0, dead: dead.filter((d) => d !== id).slice(-12) } });
}
const step = (n) => { const V = v4(); if (!V.vic) return; setFx({ v4: Object.assign(V, { cs: Math.max(1, Math.min(5, n)), ct: now(), sv: 0 }) }); };
function tentacle() {
  if (!needSel()) return;
  const to = sel[sel.length - 1], from = sel.length > 1 ? sel[0] : null;
  setFx({ tent: { to, from, t: now() } });
}
async function flayerAt() {
  let x, y;
  if (sel.length) { const it = (await OBR.scene.items.getItems([sel[0]]))[0]; x = it.position.x; y = it.position.y; }
  else if (MAP) {
    const md = await loadMap(MAP.id), a = (md.s4 && md.s4.mf) || (md.flayer && md.flayer.focal);
    if (a) { x = MAP.x + (a[0] + 0.5) * MAP.G; y = MAP.y + (a[1] + 0.5) * MAP.G; }
  }
  if (x == null) { OBR.notification.show("เลือก token หรือจุดที่จะให้ Mind Flayer โผล่ก่อนครับ", "WARNING"); return; }
  setFx({ mf: { on: true, x, y, k: (FX.mf && FX.mf.k) || 4, t: now() } });
}

/* ---------- UI ---------- */
function render() {
  app.innerHTML = "";
  $("#sub").textContent = role === "GM" ? (MAP ? "แผนที่: " + (MAPS.find((m) => m.id === MAP.id) || {}).n : "ยังไม่ได้วางแผนที่") : "ผู้เล่น";
  if (role !== "GM") {
    app.append(h("section", {}, h("h3", {}, "สำหรับผู้เล่น"),
      h("div", { cls: "lab" }, "แผงนี้ให้ DM เป็นคนควบคุมเอฟเฟกต์ · คุณจะเห็นเอฟเฟกต์บนแผนที่เองอัตโนมัติ"),
      h("div", { cls: "tip" }, "คลิกขวาที่ตัวละครของคุณ → 👁 มองเห็น เพื่อให้ token ส่องเห็นรอบตัว (ถ้า DM เปิดหมอกไว้)")));
    return;
  }
  /* map */
  const sm = h("section", {}, h("h3", {}, "🗺️ แผนที่"));
  const rm = h("div", { cls: "row" });
  for (const m of MAPS) rm.append(btn(m.n, () => placeMap(m.id), MAP && MAP.id === m.id ? "on" : ""));
  sm.append(rm);
  if (MAP) sm.append(h("div", { cls: "row" }, btn("🗑 เอาแผนที่ออก", removeMap)));
  sm.append(h("div", { cls: "tip" }, "วางแผนที่ + กำแพง + ประตู + ไฟ ให้อัตโนมัติ · เปิดหมอก Fog → Fill ให้ฉากมืด · ประตูใช้เครื่องมือ 🚪 ในแถบเครื่องมือ"));
  app.append(sm);
  /* selection */
  const sn = sel.map((i) => names[i] || "…").join(", ");
  app.append(h("div", { cls: "lab" }, sel.length ? "เลือกอยู่: " + sn : "ยังไม่ได้เลือก token (คลิก token บนแผนที่)"));
  /* curse */
  const V = v4(), sc = h("section", {}, h("h3", {}, "🧍 คำสาป Vecna"));
  sc.append(h("div", { cls: "row" }, btn("🩸 ตั้ง token ที่เลือกเป็นเหยื่อ", setVictim)));
  if (V.vic) {
    sc.append(h("div", { cls: "lab" }, "เหยื่อ: ", h("span", { cls: "who" }, names[V.vic] || "…"), ` · ขั้น ${V.cs}/5 · ${CNAME[V.cs] || ""}${V.sv ? " · 🎵 รอดแล้ว" : ""}`));
    const r = h("div", { cls: "row" }, btn("◀", () => step(V.cs - 1)), btn("▶ ขั้นถัดไป", () => step(V.cs + 1), "on"));
    if (V.cs < 4 && !V.sv) r.append(btn("🎵 รอด (เพลงโปรด)", () => setFx({ v4: Object.assign(V, { sv: now() }) }), "gold"));
    r.append(btn("⛓️ ปลดคำสาป", () => setFx({ v4: Object.assign(V, { vic: "", cs: 0, sv: 0 }) })));
    sc.append(r);
  }
  if (V.dead.length) sc.append(h("div", { cls: "lab" }, "💀 ร่างที่ตาย: " + V.dead.map((d) => names[d] || "…").join(", ")),
    h("div", { cls: "row" }, btn("🧹 เก็บร่างทั้งหมด", () => setFx({ v4: Object.assign(V, { dead: [] }) }))));
  sc.append(h("div", { cls: "tip" }, "ชุดแต่งตามชื่อ token: ครู · ดร./หมอ · นายอำเภอ/ตำรวจ · ทหาร/Trooper · EXP- · เหยื่อรายที่ N · นักเรียน"));
  app.append(sc);
  /* tentacle + flash */
  app.append(h("section", {}, h("h3", {}, "🦑 หนวด · 💥 แฟลช"),
    h("div", { cls: "row" }, btn("🦑 ฟาด token ที่เลือก", tentacle), btn("💥 แฟลชแดง + สั่น", () => setFx({ flash: now() }))),
    h("div", { cls: "tip" }, "เลือก 2 ตัว: ตัวแรก = ต้นหนวด ตัวหลัง = เป้า")));
  /* mind flayer */
  const mf = FX.mf || {}, smf = h("section", {}, h("h3", {}, "🌩️ Mind Flayer · พายุ · ไฟ"));
  smf.append(h("div", { cls: "row" }, btn(mf.on ? "📍 ย้ายมาที่ที่เลือก" : "👁️ เรียก Mind Flayer", flayerAt, mf.on ? "" : "on"),
    mf.on ? btn("✖ ซ่อน", () => setFx({ mf: Object.assign({}, mf, { on: false }) })) : ""));
  if (mf.on) {
    const g = h("div", { cls: "grid4" });
    for (let k = 1; k <= 6; k++) g.append(btn("ขนาด " + k, () => setFx({ mf: Object.assign({}, mf, { k }) }), mf.k === k ? "on" : ""));
    smf.append(g);
  }
  smf.append(h("div", { cls: "row" }, btn("⚡ พายุแดง " + (FX.storm ? "เปิด" : "ปิด"), () => setFx({ storm: !FX.storm }), FX.storm ? "on" : ""),
    btn("💡 ไฟกะพริบ " + (FX.flick ? "เปิด" : "ปิด"), () => setFx({ flick: !FX.flick }), FX.flick ? "on" : "")));
  app.append(smf);
  /* session 4 */
  if (MAP && MAP.id === "hv00") {
    const s4 = h("section", {}, h("h3", {}, "⏳ Session 4 · Curse of 001"));
    const rr = h("div", { cls: "row" }, h("span", { cls: "lab" }, "รอบหนี: "));
    for (let r = 0; r <= 4; r++) rr.append(btn(String(r), () => setFx({ round: r }), (FX.round || 0) === r ? "on" : ""));
    const dd = h("div", { cls: "row" }, h("span", { cls: "lab" }, "ถล่ม: "));
    for (let i = 0; i < 4; i++) dd.append(btn("🪨 " + (i + 1), () => setFx({ deb: Object.assign({}, FX.deb || {}, { [i]: now() }) })));
    s4.append(rr, dd, h("div", { cls: "row" }, btn("🌀 น้ำวนทะเลสาบ " + (FX.lake ? "เปิด" : "ปิด"), () => setFx({ lake: !FX.lake }), FX.lake ? "on" : "")));
    app.append(s4);
  }
  app.append(h("div", { cls: "row" }, btn("♻️ ล้างเอฟเฟกต์ทั้งหมด", () => setFx({ v4: null, tent: null, mf: null, storm: false, flick: false, round: 0, deb: {}, flash: 0 }))));
}

OBR.onReady(async () => {
  role = await OBR.player.getRole();
  const load = async () => {
    const meta = await OBR.scene.getMetadata();
    FX = meta[K.fx] || {}; MAP = meta[K.map] || null;
    await refreshSel();
  };
  if (await OBR.scene.isReady()) await load();
  OBR.scene.onReadyChange((r) => r && load());
  OBR.scene.onMetadataChange((meta) => { FX = meta[K.fx] || {}; MAP = meta[K.map] || null; refreshSel(); });
  OBR.player.onChange(async (p) => { role = p.role; await refreshSel(); });
  render();
});
