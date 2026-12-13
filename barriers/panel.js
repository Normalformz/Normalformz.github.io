import OBR from "@owlbear-rodeo/sdk";
import { ON, SHOW, TOOL, MODES, isBarrier } from "./shared.js";
const $ = (id) => document.getElementById(id);
let barriers = [];
function render() {
  $("count").textContent = barriers.length ? `สิ่งกีดขวางในซีน ${barriers.length} ชิ้น` : "ยังไม่มีสิ่งกีดขวาง";
  $("clear").disabled = !barriers.length;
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
