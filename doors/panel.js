import OBR, { buildShape } from "@owlbear-rodeo/sdk";
import { META, LABEL, TOOL, MODE, NAV, MOVE, FX_CH, SHOW, FOGM, VIEW, isDoor } from "./shared.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let doors = [], labels = [], dragging = false, pending = false;

async function jump(p) {
  const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
  OBR.viewport.animateTo({ position: { x: -p.x * s + w / 2, y: -p.y * s + h / 2 }, scale: s });
}
// จุดประตูใหม่ที่เหมือนตัวเดิม (ขนาด ตำแหน่ง ชื่อ คู่ การผูก) แต่ไม่ติดล็อก
function shapeLike(d, all) {
  const m = d.metadata[META], s = Math.abs((d.scale && d.scale.x) || 1), w = d.width || 135;
  const parent = d.attachedTo && (!all || all.some((i) => i.id === d.attachedTo)) ? d.attachedTo : undefined;
  return buildShape().shapeType("CIRCLE").width(w).height(w).position(d.position).scale({ x: s, y: s })
    .fillColor(m.side === "A" ? "#c06bff" : "#ffb03a").fillOpacity(0.35).strokeColor("#ffffff").strokeOpacity(0.8).strokeWidth(4).strokeDash([12, 8])
    .layer("PROP").locked(false).visible(d.visible).name(d.name || `🚪 ${m.name}`)
    .attachedTo(parent).disableAttachmentBehavior(["LOCKED"])
    .zIndex(Date.now()).metadata({ [META]: { ...m } }).build();
}
let lastSig = "";
function render(force) {
  const sig = JSON.stringify(doors.map((d) => [d.id, d.metadata[META].name, d.metadata[META].side, d.metadata[META].pair, Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100), d.visible, d.metadata[META].rot || 0]).sort());
  if (!force && sig === lastSig) return;
  const ae = document.activeElement;
  if (dragging || (ae && ae.classList && ae.classList.contains("name"))) { pending = true; return; }
  pending = false; lastSig = sig;
  const pairs = {};
  for (const d of doors) (pairs[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const keys = Object.keys(pairs).sort((a, b) => (pairs[a].A || pairs[a].B).metadata[META].name.localeCompare((pairs[b].A || pairs[b].B).metadata[META].name, "th", { numeric: true }));
  $("list").innerHTML = keys.length ? keys.map((k) => {
    const p = pairs[k], any = p.A || p.B, ok = p.A && p.B;
    const side = (sd) => { const d = p[sd]; if (!d) return ""; const pct = Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100), rot = Math.round(+d.metadata[META].rot || 0);
      return `<div class="side" data-side="${sd}"><span class="lbl"><i class="dot ${sd}"></i>ฝั่ง ${sd === "A" ? 1 : 2}</span><button class="ico" data-pick type="button" title="ไปที่ประตูและเลือกไว้">🎯</button><button class="ico" data-mv type="button" title="ย้าย: ลากหรือคลิกจุดใหม่บนแผนที่">✥</button><input type="range" min="25" max="400" step="5" value="${pct}" title="ขนาด" /><span class="pct">${pct}%</span></div><div class="rot" data-side="${sd}"><span class="lbl sm">↻ หมุน</span><input type="range" min="0" max="359" step="1" value="${rot}" title="หมุนวงวาร์ป" /><span class="pct">${rot}°</span></div>`; };
    return `<div class="pair" data-pair="${k}"><div class="head"><input class="name" value="${esc(any.metadata[META].name)}" maxlength="40" /><button class="ico warn" data-del type="button" title="ลบประตูคู่นี้">🗑</button></div>
      ${side("A")}${side("B")}
      ${ok ? `<div class="foot"><span class="tag">ขนาดทั้งคู่</span><button class="ico" data-both="-1" type="button" title="เล็กลงทั้ง 2 ฝั่ง">－</button><button class="ico" data-both="1" type="button" title="ใหญ่ขึ้นทั้ง 2 ฝั่ง">＋</button></div>` : `<span class="tag bad">ยังวางไม่ครบ 2 ฝั่ง · กด "วางคู่ใหม่" แล้วคลิกอีกจุด หรือกด 🗑</span>`}</div>`;
  }).join("") : `<div class="empty">ยังไม่มีประตู · กด "วางคู่ใหม่"</div>`;
  const setScale = async (ids, fn) => {
    const before = new Map(doors.filter((d) => ids.includes(d.id)).map((d) => [d.id, d]));
    const want = new Map([...before].map(([id, d]) => [id, Math.max(0.25, Math.min(4, fn(Math.abs((d.scale && d.scale.x) || 1))))]));
    try {
      await Promise.race([OBR.scene.items.updateItems(ids, (list) => { for (const it of list) { const v = want.get(it.id); it.scale = { x: v, y: v }; it.locked = false; } }), new Promise((r) => setTimeout(r, 2500))]);
      await new Promise((r) => setTimeout(r, 300));
      const now = await OBR.scene.items.getItems(ids);
      const bad = [...before.values()].filter((d) => { const n = now.find((x) => x.id === d.id); return !n || Math.abs(Math.abs(n.scale.x) - want.get(d.id)) > 0.01; });
      if (bad.length) { // Owlbear ไม่ยอมแก้ไอเท็มเดิม → สร้างจุดประตูใหม่ด้วยขนาดใหม่
        const fresh = bad.map((d) => { const it = shapeLike(d); it.scale = { x: want.get(d.id), y: want.get(d.id) }; return it; });
        await OBR.scene.items.deleteItems(bad.map((d) => d.id));
        await OBR.scene.items.addItems(fresh);
      }
      OBR.notification.show("ปรับขนาดประตูแล้ว", "SUCCESS");
    } catch (e) { OBR.notification.show("ปรับขนาดไม่ได้: " + (e && e.message || e), "ERROR"); }
  };
  $("list").querySelectorAll(".pair").forEach((el) => {
    const p = pairs[el.dataset.pair];
    el.querySelectorAll(".side").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), pct = row.querySelector(".pct");
      row.querySelector("[data-pick]").addEventListener("click", async () => {
        jump(d.position).catch(() => {});
        OBR.tool.activateTool("rodeo.owlbear.tool/move").catch(() => {});
        OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) { it.zIndex = Date.now(); it.locked = false; } }).catch(() => {}); // ยกขึ้นบนสุด กันภาพบ้านบังตอนลาก
        try { await OBR.player.select([d.id], true); OBR.notification.show(`เลือกประตูฝั่ง ${row.dataset.side === "A" ? 1 : 2} แล้ว · ลากมุมกรอบเพื่อย่อ/ขยาย`, "INFO"); }
        catch (e) { OBR.notification.show("เลือกประตูไม่ได้: " + (e && e.message || e) + " · ลองกด 🔧 สร้างจุดประตูใหม่", "ERROR"); }
      });
      row.querySelector("[data-mv]").addEventListener("click", () => { jump(d.position).catch(() => {}); OBR.broadcast.sendMessage(FX_CH, { kind: "pick", id: d.id }, { destination: "LOCAL" }); });
      row.querySelectorAll("[data-sz]").forEach((b) => b.addEventListener("click", () => setScale([d.id], (v) => v * (b.dataset.sz === "1" ? 1.2 : 1 / 1.2))));
      range.addEventListener("pointerdown", () => (dragging = true));
      range.addEventListener("input", () => { pct.textContent = range.value + "%"; });
      range.addEventListener("change", () => { dragging = false; setScale([d.id], () => range.value / 100); });
    });
    el.querySelectorAll(".rot").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), lab = row.querySelector(".pct");
      range.addEventListener("pointerdown", () => (dragging = true));
      range.addEventListener("input", () => { lab.textContent = range.value + "°"; });
      range.addEventListener("change", () => {
        dragging = false;
        OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) it.metadata[META] = { ...it.metadata[META], rot: +range.value }; }).catch((e) => OBR.notification.show("หมุนไม่ได้: " + (e && e.message || e), "ERROR"));
      });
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
    const fresh = doors.map((d) => shapeLike(d, all));
    await OBR.scene.items.deleteItems(doors.map((d) => d.id));
    await OBR.scene.items.addItems(fresh);
    OBR.notification.show(`สร้างจุดประตูใหม่ ${fresh.length} จุดแล้ว`, "SUCCESS");
  } catch (e) { OBR.notification.show("สร้างใหม่ไม่ได้: " + (e && e.message || e), "ERROR"); }
});
$("place").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MODE); });
$("move").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MOVE); });
$("nav").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, NAV); });
$("idle").addEventListener("change", (e) => OBR.scene.setMetadata({ [SHOW]: e.target.checked }));
$("fog").addEventListener("change", (e) => OBR.scene.setMetadata({ [FOGM]: e.target.checked }));
$("tilt").addEventListener("change", (e) => OBR.scene.setMetadata({ [VIEW]: e.target.checked ? "tilt" : "top" }));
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
  const idleUI = (m) => { $("idle").checked = m[SHOW] !== false; $("fog").checked = m[FOGM] !== false; $("tilt").checked = m[VIEW] !== "top"; };
  OBR.scene.getMetadata().then(idleUI).catch(() => {});
  OBR.scene.onMetadataChange(idleUI);
});
