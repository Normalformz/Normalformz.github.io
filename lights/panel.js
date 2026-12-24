// แผง Flicker Lights: ตั้งค่าแสงดวงถัดไป หรือแก้แสงที่เลือกอยู่บนแผนที่
import OBR from "@owlbear-rodeo/sdk";
import { META, TOOL, PENDING, STYLES, defaults } from "./shared.js?v=1.9.2";

const $ = (id) => document.getElementById(id);
const SWATCH = ["#ff9636", "#ffc66e", "#e6f0ff", "#b56bff", "#5ab8ff", "#5dff9a", "#ff4d6d", "#ff7ae0"];
let cfg = (() => { try { return { ...defaults(), ...JSON.parse(localStorage.getItem(PENDING) || "{}") }; } catch { return defaults(); } })();
let selected = [];   // จุดแสงที่เลือกอยู่

function draw() {
  $("styles").innerHTML = Object.entries(STYLES).map(([k, s]) => `<button class="st${cfg.style === k ? " on" : ""}" data-k="${k}" type="button"><span>${s.icon}</span>${s.name}</button>`).join("");
  $("sw").innerHTML = SWATCH.map((c) => `<button data-c="${c}" style="background:${c}" class="${cfg.color.toLowerCase() === c ? "on" : ""}" type="button" title="${c}"></button>`).join("") + `<input type="color" id="pick" value="${cfg.color}" title="เลือกสีเอง" />`;
  $("ft").value = Math.min(120, cfg.ft); $("ftN").value = cfg.ft;
  $("br").value = Math.round((cfg.bright ?? 1) * 100); $("brV").textContent = $("br").value;
  $("winBox").classList.toggle("hide", cfg.style !== "window");
  $("dir").value = cfg.dir ?? 0; $("dirV").textContent = $("dir").value; $("win").value = cfg.win ?? 0.8; $("winV").textContent = $("win").value; $("cone").value = cfg.cone ?? 80; $("coneV").textContent = $("cone").value;
  $("glow").checked = cfg.glow !== false; $("reveal").checked = cfg.sight !== false;
  $("mode").textContent = selected.length ? `กำลังแก้แสงที่เลือก ${selected.length} ดวง` : "กำลังตั้งค่า: แสงดวงถัดไปที่จะวาง";
  $("mode").classList.toggle("sel", selected.length > 0);
}
async function save(patch) {
  cfg = { ...cfg, ...patch };
  draw();
  if (selected.length) {
    await OBR.scene.items.updateItems(selected, (list) => { for (const it of list) { it.metadata[META] = { ...it.metadata[META], ...patch }; if (patch.style) it.name = `${STYLES[patch.style].icon} ${STYLES[patch.style].name}`; } });
  } else { try { localStorage.setItem(PENDING, JSON.stringify(cfg)); } catch { /* ignore */ } }
}
$("styles").addEventListener("click", (e) => { const b = e.target.closest(".st"); if (!b) return; const s = STYLES[b.dataset.k]; save({ style: b.dataset.k, color: s.color, ft: s.ft }); });
$("sw").addEventListener("click", (e) => { const b = e.target.closest("button[data-c]"); if (b) save({ color: b.dataset.c }); });
$("sw").addEventListener("change", (e) => { if (e.target.id === "pick") save({ color: e.target.value }); });
$("ft").addEventListener("input", () => ($("ftN").value = $("ft").value));
$("ftN").addEventListener("change", () => { const v = Math.min(500, Math.max(1, +$("ftN").value || 1)); $("ftN").value = v; save({ ft: v }); });
$("ft").addEventListener("change", () => save({ ft: +$("ft").value }));
$("br").addEventListener("input", () => ($("brV").textContent = $("br").value));
$("br").addEventListener("change", () => save({ bright: $("br").value / 100 }));
$("glow").addEventListener("change", () => save({ glow: $("glow").checked }));
$("dir").addEventListener("input", () => { $("dirV").textContent = $("dir").value; save({ dir: +$("dir").value }); });
$("win").addEventListener("input", () => { $("winV").textContent = $("win").value; save({ win: +$("win").value }); });
$("cone").addEventListener("input", () => { $("coneV").textContent = $("cone").value; save({ cone: +$("cone").value }); });
$("reveal").addEventListener("change", () => save({ sight: $("reveal").checked }));
$("place").addEventListener("click", async () => {
  if (selected.length) { await OBR.player.deselect(); }
  try { localStorage.setItem(PENDING, JSON.stringify(cfg)); } catch { /* ignore */ }
  try { await OBR.tool.activateTool(TOOL); OBR.notification.show("คลิกบนแผนที่เพื่อวางแสง", "INFO"); }
  catch (e) { OBR.notification.show("เปิดเครื่องมือวางแสงไม่ได้: " + (e && e.message || e) + " · ลองรีเฟรชหน้า", "ERROR"); }
});
$("delAll").addEventListener("click", async () => {
  const items = await OBR.scene.items.getItems((i) => !!i.metadata[META]);
  if (!items.length) return;
  if (!confirm(`ลบแสงทั้งหมด ${items.length} ดวงในฉากนี้?`)) return;
  await OBR.scene.items.deleteItems(items.map((i) => i.id));
});
$("list").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.del) await OBR.scene.items.deleteItems([b.dataset.del]);
  if (b.dataset.sel) {   // เลือก + เลื่อนจอไปที่แสงดวงนั้น
    await OBR.player.select([b.dataset.sel]);
    try { const bb = await OBR.scene.items.getItemBounds([b.dataset.sel]), pad = 600;
      await OBR.viewport.animateToBounds({ ...bb, min: { x: bb.center.x - pad, y: bb.center.y - pad }, max: { x: bb.center.x + pad, y: bb.center.y + pad }, width: pad * 2, height: pad * 2 }); } catch (e) { console.warn(e); }
  }
});
async function renderList() {
  const items = await OBR.scene.items.getItems((i) => !!i.metadata[META]).catch(() => []);
  // ตรวจว่าเครื่องนี้สร้างแสงจริง (local) ไว้กี่ดวง + รัศมี เพื่อหาสาเหตุเวลาแสงไม่ขึ้น
  try {
    const ls = await OBR.scene.local.getItems((i) => i.name === "Flicker light");
    const dpi = await OBR.scene.grid.getDpi();
    $("diag").textContent = `ตรวจสอบ: จุด ${items.length} · แสงจริงในเครื่องนี้ ${ls.length} ดวง` + (ls[0] ? ` · รัศมี ${Math.round(ls[0].attenuationRadius)} px (1 ช่อง = ${Math.round(dpi)} px) · ${ls[0].lightType}` : "");
  } catch (e) { $("diag").textContent = "ตรวจสอบไม่ได้: " + (e && e.message || e); }
  $("list").innerHTML = items.length ? items.map((it) => { const m = it.metadata[META], s = STYLES[m.style] || STYLES.torch; return `<div class="li"><span><span class="dot" style="background:${m.color}"></span>${s.icon} ${s.name} · ${m.ft} ft</span><span><button class="ico" data-sel="${it.id}" title="ไปที่แสงนี้" type="button">🎯</button> <button class="ico" data-del="${it.id}" title="ลบ" type="button">✕</button></span></div>`; }).join("") : `<p class="note">ยังไม่มีแสง · กด "วางแสง" แล้วคลิกบนแผนที่</p>`;
}
async function onSelection(ids) {
  const items = ids && ids.length ? await OBR.scene.items.getItems(ids).catch(() => []) : [];
  const lights = items.filter((i) => i.metadata[META]);
  selected = lights.map((i) => i.id);
  if (lights.length) cfg = { ...defaults(lights[0].metadata[META].style), ...lights[0].metadata[META] };
  else { try { cfg = { ...defaults(), ...JSON.parse(localStorage.getItem(PENDING) || "{}") }; } catch { cfg = defaults(); } }
  draw();
}
OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  if (!gm) return;
  draw();
  onSelection(await OBR.player.getSelection());
  OBR.player.onChange((p) => onSelection(p.selection));
  renderList(); pReady = true;
  OBR.scene.items.onChange(() => renderList());
});

// ซ่อน/แสดงจุดแสงทั้งหมด (จุดเป็น item ที่ซ่อนจากผู้เล่นอยู่แล้ว ปุ่มนี้แค่ทำให้ GM มองไม่เห็นด้วย)
$("dots").addEventListener("click", async () => {
  const show = localStorage.getItem("th-lights-dots") !== "1";
  localStorage.setItem("th-lights-dots", show ? "1" : "0");
  const ids = (await OBR.scene.items.getItems((i) => !!i.metadata[META])).map((i) => i.id);
  if (ids.length) await OBR.scene.items.updateItems(ids, (l) => { for (const it of l) { it.style.fillColor = "#ffd27a"; it.style.fillOpacity = show ? 0.9 : 0; it.style.strokeOpacity = 0; it.style.strokeWidth = 1; } });
  OBR.notification.show(show ? "แสดงจุดแสงแล้ว" : "ซ่อนจุดแสงแล้ว (ยังคลิกตรงกลางแสงหรือกด 🎯 เพื่อเลือกได้)", "INFO");
});

let pReady = false;
setInterval(() => { if (pReady && document.visibilityState !== "hidden") renderList().catch(() => {}); }, 3000);
