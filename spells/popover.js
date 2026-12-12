import OBR from "@owlbear-rodeo/sdk";
import { SPELL_LIST, BONUS, TOOL_ID, MODE_ID, CLASSES, DT_ICON, loadSel, saveSel, loadFav, saveFav, loadCls, saveCls, loadMult, saveMult } from "./shared.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let sel = loadSel(), fav = loadFav(), cls = loadCls(), lv = 0, favOnly = false, q = "";

function renderCls() {
  $("cls").innerHTML = `<button type="button" class="chip${favOnly ? " on" : ""}" data-fav="1">⭐ ของฉัน</button>` +
    CLASSES.map(([k, n]) => `<button type="button" class="chip${!favOnly && cls === k ? " on" : ""}" data-k="${k}">${n}</button>`).join("");
  $("cls").querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.fav) favOnly = !favOnly; else { cls = b.dataset.k; saveCls(cls); favOnly = false; }
    renderCls(); renderRows();
  }));
}
function renderLv() {
  const names = ["Cantrip", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const have = new Set(SPELL_LIST.map((s) => s.lv));
  $("lv").innerHTML = names.map((n, i) => `<button type="button" class="chip${lv === i ? " on" : ""}" data-lv="${i}" ${have.has(i) ? "" : "disabled title=\"เร็วๆ นี้\""}>${i ? "ระดับ " + n : n}</button>`).join("");
  $("lv").querySelectorAll(".chip:not([disabled])").forEach((b) => b.addEventListener("click", () => { lv = +b.dataset.lv; renderLv(); renderRows(); }));
}
function tags(s) {
  const out = [];
  if (s.dmg) out.push(`${s.dt.map((d) => DT_ICON[d] || "").join("") || "🎲"} ${s.dmg}${s.dt.length === 1 ? " " + s.dt[0] : ""}`);
  out.push(s.shape === "sphere" ? `💥 วงรัศมี ${s.size} ฟุต` : s.shape === "cone" ? `🔺 กรวย ${s.size} ฟุต` : s.shape === "line" ? `➖ เส้นตรง ${s.size} ฟุต` : s.shape === "cylinder" ? `🔵 ทรงกระบอก ${s.size} ฟุต` : s.shape === "cube" ? `⬛ ลูกบาศก์ ${s.size} ฟุต` : s.shape === "self" ? "🧍 ตัวเอง" : "🎯 เป้า");
  out.push(`📏 ${s.range.replace(" feet", " ฟุต").replace("Touch", "แตะ").replace("Self", "ตัวเอง")}`);
  if (s.atk) out.push("🎯 โจมตีเวท");
  if (s.save) out.push(`🛡 เซฟ ${s.save}`);
  if (s.conc) out.push("🌀 สมาธิ");
  if (s.ritual) out.push("📿 พิธี");
  const ba = BONUS.has(s.id) ? `<span class="tag ba" title="ร่ายด้วย Bonus Action">▲ Bonus</span>` : "";
  return ba + out.map((t) => `<span class="tag">${esc(t)}</span>`).join("");
}
function renderRows() {
  const qq = q.trim().toLowerCase();
  let list = SPELL_LIST.filter((s) => s.lv === lv);
  if (favOnly) list = list.filter((s) => fav.has(s.id));
  else if (cls !== "all") list = list.filter((s) => s.cls.includes(cls));
  if (qq) list = list.filter((s) => s.en.toLowerCase().includes(qq) || s.th.includes(q.trim()));
  list.sort((a, b) => (fav.has(b.id) - fav.has(a.id)) || a.en.localeCompare(b.en));
  $("rows").innerHTML = list.length ? list.map((s) => `
    <div class="row${s.id === sel ? " on" : ""}" data-id="${s.id}">
      <button type="button" class="star${fav.has(s.id) ? " on" : ""}" data-star="${s.id}" aria-label="เก็บเข้าสมุดเวท">${fav.has(s.id) ? "★" : "☆"}</button>
      <div><div class="nm">${esc(s.en)}<span class="th">${esc(s.th)}</span></div><div class="tags">${tags(s)}</div><div class="desc">${esc(s.desc)}</div></div>
    </div>`).join("") : `<div class="empty">${favOnly ? "ยังไม่มีเวทในสมุด กด ☆ ที่เวทเพื่อเก็บไว้" : "ไม่พบเวท"}</div>`;
  $("rows").querySelectorAll(".star").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation(); const id = b.dataset.star; fav.has(id) ? fav.delete(id) : fav.add(id); saveFav(fav); renderRows();
  }));
  $("rows").querySelectorAll(".row").forEach((r) => r.addEventListener("click", () => pick(r.dataset.id)));
}
async function pick(id) {
  sel = id; saveSel(id); renderRows();
  const s = SPELL_LIST.find((x) => x.id === id);
  try {
    await OBR.tool.activateTool(TOOL_ID); await OBR.tool.activateMode(TOOL_ID, MODE_ID);
    $("status").textContent = `พร้อมร่าย ${s.en}: ${s.aim === "bolt" ? "ลากจากผู้ร่ายไปเป้า" : s.aim === "cone" ? "ลากจากผู้ร่ายไปทิศที่จะปล่อย" : "แตะที่เป้า หรือลากจากผู้ร่ายไปจุดที่ต้องการ"}`;
  } catch { $("status").textContent = "เปิดฉากก่อน แล้วลองเลือกเวทอีกครั้ง"; }
}
// ปุ่มเพิ่ม/ลดขนาดเวท (0.5× – 3×, ทีละ 0.25) + ปุ่มลัด
const PRESETS = [1, 1.5, 2, 3];
function renderMult() {
  const v = loadMult();
  $("multVal").textContent = v + "×";
  $("minus").disabled = v <= 0.5; $("plus").disabled = v >= 3;
  $("presets").innerHTML = PRESETS.map((p) => `<button type="button" data-p="${p}" class="${p === v ? "on" : ""}">${p}×</button>`).join("");
  $("presets").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => setMult(+b.dataset.p)));
}
function setMult(v) { saveMult(Math.max(0.5, Math.min(3, Math.round(v * 4) / 4))); renderMult(); }
$("minus").addEventListener("click", () => setMult(loadMult() - 0.25));
$("plus").addEventListener("click", () => setMult(loadMult() + 0.25));
renderMult();
$("q").addEventListener("input", (e) => { q = e.target.value; renderRows(); });
renderCls(); renderLv(); renderRows();
OBR.onReady(() => {});
