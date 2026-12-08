import OBR from "@owlbear-rodeo/sdk";
import { TOOL_ID, MODE_ID, ZONES, ZONE_META, FIRE_COLORS, isZoneItem, getZoneItems, loadSel, saveSel, loadShape, saveShape, loadTint, saveTint, zoneTint } from "./shared.js";

const $ = (id) => document.getElementById(id);
let sel = loadSel();
let shape = loadShape();
const HOW = {
  circle: "วงกลม: ลากจากจุดกลางออกไปเพื่อกำหนดรัศมี · แตะเฉยๆ = รัศมี 10 ฟุต",
  rect: "สี่เหลี่ยม: ลากจากมุมหนึ่งไปอีกมุม (ยึดตามช่องกริด) · แตะเฉยๆ = 10×10 ฟุต",
  block: "บล็อก 5 ฟุต: ลากระบายช่องตามทางที่ต้องการ ลากยาว/เลี้ยวได้ · แตะเฉยๆ = 1 ช่อง",
};
const SH = { circle: "shCircle", rect: "shRect", block: "shBlock" };
function renderShape() {
  for (const [k, id] of Object.entries(SH)) { $(id).classList.toggle("on", shape === k); $(id).setAttribute("aria-selected", String(shape === k)); }
  $("sub").textContent = HOW[shape];
}
for (const [k, id] of Object.entries(SH)) $(id).addEventListener("click", () => { shape = k; saveShape(shape); renderShape(); pick(sel); });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function renderGrid() {
  $("grid").innerHTML = ZONES.map((z) => `<button type="button" class="spell zone${z.id === sel ? " on" : ""}" data-id="${z.id}">
    <span class="ico" aria-hidden="true">${z.icon}</span><span class="name">${z.name}</span><span class="en">${z.en}</span></button>`).join("");
  $("grid").querySelectorAll(".spell").forEach((b) => b.addEventListener("click", () => pick(b.dataset.id)));
}

// ---------- สีไฟ (เฉพาะชนิดที่เปลี่ยนสีได้) ----------
function renderTint() {
  const z = ZONES.find((x) => x.id === sel);
  $("tintBox").hidden = !(z && z.tint);
  if (!z || !z.tint) return;
  const cur = loadTint(z.id).toLowerCase();
  const named = FIRE_COLORS.find((c) => c.hex.toLowerCase() === cur);
  $("tintName").textContent = named ? named.name : cur;
  $("swatches").innerHTML = FIRE_COLORS.map((c) => `<button type="button" title="${c.name}" aria-label="${c.name}" data-hex="${c.hex}" class="${c.hex.toLowerCase() === cur ? "on" : ""}" style="background:${c.hex}"></button>`).join("")
    + `<label>กำหนดเอง <input type="color" id="tintCustom" value="${cur}"></label>`;
  $("swatches").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { saveTint(z.id, b.dataset.hex); renderTint(); }));
  $("tintCustom").addEventListener("input", (e) => { saveTint(z.id, e.target.value); $("tintName").textContent = e.target.value; });
  $("tintCustom").addEventListener("change", () => renderTint());
}
// เปลี่ยนสีพื้นที่ที่วางไปแล้ว
async function recolor(id, hex) {
  try {
    await OBR.scene.items.updateItems([id], (its) => { for (const it of its) {
      it.metadata[ZONE_META] = { ...it.metadata[ZONE_META], color: hex };
      if (it.style) { it.style.strokeColor = hex; it.style.fillColor = hex; }
    } });
  } catch { $("status").textContent = "เปลี่ยนสีไม่สำเร็จ"; }
}

async function pick(id) {
  sel = id; saveSel(id); renderGrid(); renderTint();
  const z = ZONES.find((x) => x.id === id);
  try {
    await OBR.tool.activateTool(TOOL_ID);
    await OBR.tool.activateMode(TOOL_ID, MODE_ID);
    $("status").textContent = shape === "block" ? `พร้อมวาง ${z.name} แบบบล็อก: ลากระบายช่องบนแผนที่`
      : shape === "rect" ? `พร้อมวาง ${z.name} แบบสี่เหลี่ยม: ลากจากมุมหนึ่งไปอีกมุม หรือแตะ = 10×10 ฟุต`
      : `พร้อมวาง ${z.name}: ลากจากจุดกลางออกไป หรือแตะ = 10 ฟุต`;
  } catch { $("status").textContent = "เข้าโหมดวางไม่ได้ ลองเปิดฉากก่อนนะครับ"; }
}

let items = [];   // ไอเทมพื้นที่ในฉาก
function renderList() {
  const arr = [...items].sort((a, b) => (+(a.metadata[ZONE_META].t) || 0) - (+(b.metadata[ZONE_META].t) || 0));
  $("count").textContent = String(arr.length);
  $("last").disabled = $("all").disabled = arr.length === 0;
  $("list").innerHTML = arr.length ? arr.map((it) => {
    const m = it.metadata[ZONE_META] || {};
    const d = ZONES.find((x) => x.id === m.type) || { icon: "❔", name: "พื้นที่", color: "#888" };
    const size = m.rect ? "สี่เหลี่ยม" : m.shape === "cells" ? `บล็อก ${(m.cells || []).length} ช่อง` : "วงกลม";
    return `<div class="zrow"><span class="dot" style="background:${d.color}"></span><span class="nm">${d.icon} ${esc(d.name)}</span>
      <span class="ft">${size}${it.visible === false ? " · ซ่อน" : ""}</span>
      ${d.tint ? `<input type="color" class="rc" data-id="${esc(it.id)}" value="${zoneTint(m) || d.color}" title="เปลี่ยนสีไฟ">` : ""}
      <button type="button" class="pick" data-id="${esc(it.id)}" style="border-color:var(--line);color:var(--text)">เลือก</button>
      <button type="button" class="del" data-id="${esc(it.id)}">ลบ</button></div>`;
  }).join("") : `<div class="empty">ยังไม่มีพื้นที่ในฉากนี้</div>`;
  $("list").querySelectorAll(".del").forEach((b) => b.addEventListener("click", () => remove([b.dataset.id])));
  $("list").querySelectorAll(".rc").forEach((inp) => inp.addEventListener("change", () => recolor(inp.dataset.id, inp.value)));
  $("list").querySelectorAll(".pick").forEach((b) => b.addEventListener("click", () => selectZone(b.dataset.id)));
}

async function remove(ids) {
  try { await OBR.scene.items.deleteItems(ids); } catch { $("status").textContent = "ลบไม่สำเร็จ ลองใหม่อีกครั้ง"; }
}
// เลือกพื้นที่ให้พร้อมย้าย/ปรับขนาด (สลับไปเครื่องมือเลือกของ Owlbear)
async function selectZone(id) {
  try {
    await OBR.tool.activateTool("rodeo.owlbear.tool/move");
    await OBR.player.select([id]);
    $("status").textContent = "เลือกแล้ว: ลากเพื่อย้าย · ลากมุมเพื่อปรับขนาด · กด Delete เพื่อลบ";
  } catch { $("status").textContent = "ใช้เครื่องมือเลือก (Move) ของ Owlbear คลิกที่เส้นประของพื้นที่ เพื่อย้าย/ปรับขนาด"; }
}

$("last").addEventListener("click", () => {
  const arr = [...items].sort((a, b) => (+(a.metadata[ZONE_META].t) || 0) - (+(b.metadata[ZONE_META].t) || 0));
  if (arr.length) remove([arr[arr.length - 1].id]);
});
$("all").addEventListener("click", () => remove(items.map((it) => it.id)));

renderShape(); renderGrid(); renderTint(); renderList();
OBR.onReady(async () => {
  items = await getZoneItems(OBR); renderList();
  OBR.scene.items.onChange((all) => { items = all.filter(isZoneItem); renderList(); });
  OBR.scene.onReadyChange(async () => { items = await getZoneItems(OBR); renderList(); });
});
