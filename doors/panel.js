import OBR, { buildShape } from "@owlbear-rodeo/sdk";
import { META, LABEL, TOOL, MODE, NAV, MOVE, FX_CH, SHOW, isDoor } from "./shared.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let doors = [], labels = [], dragging = false, pending = false;

async function jump(p) {
  const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
  OBR.viewport.animateTo({ position: { x: -p.x * s + w / 2, y: -p.y * s + h / 2 }, scale: s });
}
let lastSig = "";
function render(force) {
  const sig = JSON.stringify(doors.map((d) => [d.id, d.metadata[META].name, d.metadata[META].side, d.metadata[META].pair, Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100), d.visible]).sort());
  if (!force && sig === lastSig) return;
  const ae = document.activeElement;
  if (dragging || (ae && ae.classList && ae.classList.contains("name"))) { pending = true; return; }
  pending = false; lastSig = sig;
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
  const setScale = (ids, fn) => {
    let done = false;
    setTimeout(() => { if (!done) OBR.notification.show("Owlbear ไม่ตอบสนองการปรับขนาด · ลองกด 🔧 สร้างจุดประตูใหม่", "WARNING"); }, 4000);
    return OBR.scene.items.updateItems(ids, (list) => { for (const it of list) { const v = Math.max(0.25, Math.min(4, fn(Math.abs(it.scale.x)))); it.scale = { x: v, y: v }; it.locked = false; } })
      .then(() => { done = true; OBR.notification.show("ปรับขนาดประตูแล้ว", "SUCCESS"); })
      .catch((e) => { done = true; OBR.notification.show("ปรับขนาดไม่ได้: " + (e && e.message || e), "ERROR"); });
  };
  $("list").querySelectorAll(".pair").forEach((el) => {
    const p = pairs[el.dataset.pair];
    el.querySelectorAll(".side").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), pct = row.querySelector(".pct");
      row.querySelector("[data-pick]").addEventListener("click", async () => {
        jump(d.position).catch(() => {});
        OBR.tool.activateTool("rodeo.owlbear.tool/move").catch(() => {});
        try { await OBR.player.select([d.id], true); OBR.notification.show(`เลือกประตูฝั่ง ${row.dataset.side === "A" ? 1 : 2} แล้ว · ลากมุมกรอบเพื่อย่อ/ขยาย`, "INFO"); }
        catch (e) { OBR.notification.show("เลือกประตูไม่ได้: " + (e && e.message || e) + " · ลองกด 🔧 สร้างจุดประตูใหม่", "ERROR"); }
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
document.addEventListener("pointerup", () => { if (dragging) { dragging = false; } if (pending) setTimeout(() => render(true), 50); });
document.addEventListener("focusout", () => { if (pending) setTimeout(() => render(true), 50); });
$("rebuild").addEventListener("click", async () => {
  if (!doors.length) return;
  OBR.notification.show("กำลังสร้างจุดประตูใหม่…", "INFO");
  try {
    const all = await OBR.scene.items.getItems();
    const dpi = await OBR.scene.grid.getDpi();
    const fresh = doors.map((d) => {
      const m = d.metadata[META], s = Math.abs((d.scale && d.scale.x) || 1), w = (d.width || dpi * 0.9) * s;
      const parent = d.attachedTo && all.find((i) => i.id === d.attachedTo);
      return buildShape().shapeType("CIRCLE").width(w).height(w).position(d.position)
        .fillColor(m.side === "A" ? "#c06bff" : "#ffb03a").fillOpacity(0.35).strokeColor("#ffffff").strokeOpacity(0.8).strokeWidth(4).strokeDash([12, 8])
        .layer("PROP").locked(false).visible(d.visible).name(d.name || `🚪 ${m.name}`)
        .attachedTo(parent ? parent.id : undefined).disableAttachmentBehavior(["LOCKED"])
        .metadata({ [META]: { ...m } }).build();
    });
    await OBR.scene.items.deleteItems(doors.map((d) => d.id));
    await OBR.scene.items.addItems(fresh);
    OBR.notification.show(`สร้างจุดประตูใหม่ ${fresh.length} จุดแล้ว`, "SUCCESS");
  } catch (e) { OBR.notification.show("สร้างใหม่ไม่ได้: " + (e && e.message || e), "ERROR"); }
});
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
