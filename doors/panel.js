import OBR from "@owlbear-rodeo/sdk";
import { META, LABEL, TOOL, MODE, NAV, MOVE, FX_CH, SHOW, isDoor } from "./shared.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let doors = [], labels = [], dragging = false, pending = false;

async function jump(p) {
  const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
  OBR.viewport.animateTo({ position: { x: -p.x * s + w / 2, y: -p.y * s + h / 2 }, scale: s });
}
function render() {
  const ae = document.activeElement;
  if (dragging || (ae && ae.classList && ae.classList.contains("name"))) { pending = true; return; }
  pending = false;
  const pairs = {};
  for (const d of doors) (pairs[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const keys = Object.keys(pairs).sort((a, b) => (pairs[a].A || pairs[a].B).metadata[META].name.localeCompare((pairs[b].A || pairs[b].B).metadata[META].name, "th", { numeric: true }));
  $("list").innerHTML = keys.length ? keys.map((k) => {
    const p = pairs[k], any = p.A || p.B, ok = p.A && p.B;
    const side = (sd) => { const d = p[sd]; if (!d) return ""; const pct = Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100);
      return `<div class="side" data-side="${sd}"><b>ฝั่ง ${sd === "A" ? 1 : 2}</b><button class="btn sm" data-pick type="button" title="ไปที่ประตูและเลือกไว้ ลากมุมย่อ/ขยายหรือลากย้ายได้ทันที">🎯 เลือก</button><button class="btn sm" data-sz="-1" type="button">－</button><input type="range" min="25" max="400" step="5" value="${pct}" /><span class="pct">${pct}%</span><button class="btn sm" data-sz="1" type="button">＋</button></div>`; };
    return `<div class="pair" data-pair="${k}"><input class="name" value="${esc(any.metadata[META].name)}" maxlength="40" />
      ${side("A")}${side("B")}
      <div class="row2"><button class="btn" data-both="-1" type="button">－ ทั้งคู่</button><button class="btn" data-both="1" type="button">＋ ทั้งคู่</button><button class="btn warn" data-del type="button">ลบ</button></div>
      ${ok ? "" : `<span class="tag bad">ยังวางไม่ครบ 2 ฝั่ง · กด "วางประตูคู่ใหม่" แล้วคลิกต่ออีกจุด หรือกดลบ</span>`}</div>`;
  }).join("") : `<div class="empty">ยังไม่มีประตู · กด "วางประตูคู่ใหม่"</div>`;
  const setScale = (ids, fn) => OBR.scene.items.updateItems(ids, (list) => { for (const it of list) { const v = Math.max(0.25, Math.min(4, fn(Math.abs(it.scale.x)))); it.scale = { x: v, y: v }; it.locked = false; } }).then(() => OBR.notification.show("ปรับขนาดประตูแล้ว", "SUCCESS")).catch((e) => OBR.notification.show("ปรับขนาดไม่ได้: " + (e && e.message || e), "ERROR"));
  $("list").querySelectorAll(".pair").forEach((el) => {
    const p = pairs[el.dataset.pair];
    el.querySelectorAll(".side").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), pct = row.querySelector(".pct");
      row.querySelector("[data-pick]").addEventListener("click", async () => {
        await jump(d.position);
        try { await OBR.tool.activateTool("rodeo.owlbear.tool/move"); } catch { /* ignore */ }
        try { await OBR.player.select([d.id]); } catch { /* ignore */ }
      });
      row.querySelectorAll("[data-sz]").forEach((b) => b.addEventListener("click", () => setScale([d.id], (v) => v * (b.dataset.sz === "1" ? 1.2 : 1 / 1.2))));
      range.addEventListener("pointerdown", () => (dragging = true));
      range.addEventListener("input", () => { pct.textContent = range.value + "%"; });
      range.addEventListener("change", () => { dragging = false; setScale([d.id], () => range.value / 100); });
    });
    el.querySelectorAll("[data-both]").forEach((b) => b.addEventListener("click", () => setScale([p.A, p.B].filter(Boolean).map((d) => d.id), (v) => v * (b.dataset.both === "1" ? 1.2 : 1 / 1.2))));
    el.querySelector("[data-del]").addEventListener("click", () => OBR.scene.items.deleteItems([...[p.A, p.B].filter(Boolean).map((d) => d.id), ...labels.filter((l) => l.metadata[LABEL].pair === el.dataset.pair).map((l) => l.id)]));
    el.querySelector("input.name").addEventListener("change", (e) => {
      const name = e.target.value.trim() || "ประตู";
      OBR.scene.items.updateItems([p.A, p.B].filter(Boolean).map((d) => d.id), (list) => { for (const it of list) { const m = it.metadata[META]; m.name = name; it.name = `🚪 ${name} (${m.side === "A" ? "ฝั่ง 1" : "ฝั่ง 2"})`; } });
    });
  });
  $("show").checked = doors.length > 0 && doors.every((d) => d.visible);
}
document.addEventListener("pointerup", () => { if (dragging) { dragging = false; } if (pending) setTimeout(render, 50); });
document.addEventListener("focusout", () => { if (pending) setTimeout(render, 50); });
$("place").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MODE); });
$("move").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MOVE); });
$("nav").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, NAV); });
$("idle").addEventListener("change", (e) => OBR.scene.setMetadata({ [SHOW]: e.target.checked }));
$("attach").addEventListener("click", () => OBR.broadcast.sendMessage(FX_CH, { kind: "attach" }, { destination: "ALL" }));
$("show").addEventListener("change", (e) => OBR.scene.items.updateItems([...doors, ...labels].map((d) => d.id), (l) => { for (const it of l) it.visible = e.target.checked; }));

OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  if (!gm) return;
  const isLabel = (i) => !!(i.metadata && i.metadata[LABEL]);
  const load = async (ready) => { const all = ready ? await OBR.scene.items.getItems() : []; doors = all.filter(isDoor); labels = all.filter(isLabel); render(); };
  OBR.scene.onReadyChange(load);
  OBR.scene.items.onChange((items) => { doors = items.filter(isDoor); labels = items.filter(isLabel); render(); });
  load(await OBR.scene.isReady().catch(() => false));
  const idleUI = (m) => ($("idle").checked = m[SHOW] !== false);
  OBR.scene.getMetadata().then(idleUI).catch(() => {});
  OBR.scene.onMetadataChange(idleUI);
});
