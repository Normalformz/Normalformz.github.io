import OBR from "@owlbear-rodeo/sdk";
import { META, LABEL, TOOL, MODE, NAV, MOVE, FX_CH, SHOW, isDoor } from "./shared.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let doors = [], labels = [];

async function jump(p) {
  const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
  OBR.viewport.animateTo({ position: { x: -p.x * s + w / 2, y: -p.y * s + h / 2 }, scale: s });
}
function render() {
  const pairs = {};
  for (const d of doors) (pairs[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const keys = Object.keys(pairs).sort((a, b) => (pairs[a].A || pairs[a].B).metadata[META].name.localeCompare((pairs[b].A || pairs[b].B).metadata[META].name, "th", { numeric: true }));
  $("list").innerHTML = keys.length ? keys.map((k) => {
    const p = pairs[k], any = p.A || p.B, ok = p.A && p.B;
    return `<div class="pair" data-pair="${k}"><input value="${esc(any.metadata[META].name)}" maxlength="40" />
      <div class="row2">${p.A ? `<button class="btn" data-go="A" type="button">👁 ฝั่ง 1</button>` : ""}${p.B ? `<button class="btn" data-go="B" type="button">👁 ฝั่ง 2</button>` : ""}<button class="btn" data-size="-1" title="เล็กลง" type="button">－</button><button class="btn" data-size="1" title="ใหญ่ขึ้น" type="button">＋</button><button class="btn warn" data-del type="button">ลบ</button></div>
      ${ok ? "" : `<span class="tag bad">ยังวางไม่ครบ 2 ฝั่ง · กด "วางประตูคู่ใหม่" แล้วคลิกต่ออีกจุด หรือกดลบ</span>`}</div>`;
  }).join("") : `<div class="empty">ยังไม่มีประตู · กด "วางประตูคู่ใหม่"</div>`;
  $("list").querySelectorAll(".pair").forEach((el) => {
    const p = pairs[el.dataset.pair];
    el.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => jump(p[b.dataset.go].position)));
    el.querySelectorAll("[data-size]").forEach((b) => b.addEventListener("click", () => {
      const f = b.dataset.size === "1" ? 1.2 : 1 / 1.2;
      OBR.scene.items.updateItems([p.A, p.B].filter(Boolean).map((d) => d.id), (list) => { for (const it of list) { const s = Math.max(0.25, Math.min(4, Math.abs(it.scale.x) * f)); it.scale = { x: s, y: s }; } });
    }));
    el.querySelector("[data-del]").addEventListener("click", () => OBR.scene.items.deleteItems([...[p.A, p.B].filter(Boolean).map((d) => d.id), ...labels.filter((l) => l.metadata[LABEL].pair === el.dataset.pair).map((l) => l.id)]));
    el.querySelector("input").addEventListener("change", (e) => {
      const name = e.target.value.trim() || "ประตู";
      OBR.scene.items.updateItems([p.A, p.B].filter(Boolean).map((d) => d.id), (list) => { for (const it of list) { const m = it.metadata[META]; m.name = name; it.name = `🚪 ${name} (${m.side === "A" ? "ฝั่ง 1" : "ฝั่ง 2"})`; } });
      const ls = labels.filter((l) => l.metadata[LABEL].pair === el.dataset.pair);
      if (ls.length) OBR.scene.items.updateItems(ls.map((l) => l.id), (list) => { for (const it of list) it.text.plainText = `🚪 ${name} · ${it.metadata[LABEL].side === "A" ? "1" : "2"}`; });
    });
  });
  $("show").checked = doors.length > 0 && doors.every((d) => d.visible);
}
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
