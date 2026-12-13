import OBR from "@owlbear-rodeo/sdk";
import { META, ON, SHOW, TOOL, MODES, isBarrier } from "./shared.js";
const $ = (id) => document.getElementById(id);
let barriers = [];
const KIND = { line: "เส้น", rect: "สี่เหลี่ยม", circle: "วงกลม", poly: "หลายเหลี่ยม", free: "วาดเอง" };
function render() {
  $("count").textContent = barriers.length ? `สิ่งกีดขวางในซีน ${barriers.length} ชิ้น` : "ยังไม่มีสิ่งกีดขวาง";
  $("clear").disabled = !barriers.length;
  const n = {};
  $("list").innerHTML = barriers.map((b) => { const k = (b.metadata[META] || {}).kind || "line"; n[k] = (n[k] || 0) + 1; return `<div class="brow" data-id="${b.id}"><span>🚧 ${KIND[k] || k} ${n[k]}</span><span class="acts"><button class="ico" data-go type="button" title="ไปดู + เลือก">🎯</button><button class="ico warn" data-del type="button" title="ลบชิ้นนี้">🗑</button></span></div>`; }).join("");
  $("list").querySelectorAll(".brow").forEach((row) => {
    const b = barriers.find((x) => x.id === row.dataset.id);
    row.querySelector("[data-go]").addEventListener("click", async () => {
      try { const bb = await OBR.scene.items.getItemBounds([b.id]); await OBR.viewport.animateToBounds({ ...bb, min: { x: bb.min.x - 200, y: bb.min.y - 200 }, max: { x: bb.max.x + 200, y: bb.max.y + 200 }, width: bb.width + 400, height: bb.height + 400 }); } catch { /* ignore */ }
      OBR.player.select([b.id]).catch(() => {});
    });
    row.querySelector("[data-del]").addEventListener("click", () => OBR.scene.items.deleteItems([b.id]));
  });
}
OBR.onReady(async () => {
  const role = await OBR.player.getRole();
  $(role === "GM" ? "gm" : "player").classList.remove("hide");
  if (role !== "GM") return;
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", async () => {
    await OBR.tool.activateTool(TOOL).catch(() => {});
    await OBR.tool.activateMode(TOOL, MODES[b.dataset.mode]).catch(() => {});
  }));
  $("select").addEventListener("click", () => OBR.tool.activateTool("rodeo.owlbear.tool/move").catch(() => {}));
  $("on").addEventListener("change", (e) => OBR.scene.setMetadata({ [ON]: e.target.checked }));
  $("show").addEventListener("change", async (e) => {
    const v = e.target.checked;
    await OBR.scene.setMetadata({ [SHOW]: v });
    if (barriers.length) await OBR.scene.items.updateItems(barriers.map((b) => b.id), (l) => { for (const it of l) it.visible = v; });
  });
  $("clear").addEventListener("click", async () => {
    if (!barriers.length) return;
    await OBR.scene.items.deleteItems(barriers.map((b) => b.id));
    OBR.notification.show("ลบสิ่งกีดขวางทั้งหมดแล้ว", "INFO");
  });
  const meta = (m) => { $("on").checked = m[ON] !== false; $("show").checked = m[SHOW] === true; };
  const load = async () => {
    try { meta(await OBR.scene.getMetadata()); barriers = (await OBR.scene.items.getItems()).filter(isBarrier); render(); } catch { /* scene not ready */ }
  };
  OBR.scene.onMetadataChange(meta);
  OBR.scene.items.onChange((items) => { barriers = items.filter(isBarrier); render(); });
  OBR.scene.onReadyChange((r) => r && load());
  load();
});
