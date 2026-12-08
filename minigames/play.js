// หน้าต่างเกมบนเครื่องผู้เล่น: โหลดเกม แล้วส่งคะแนนรอบแรกที่เล่นจบกลับไปหา DM
import OBR from "@owlbear-rodeo/sdk";
import { CH_RESULT, PLAY_MODAL, GAMES, loadResults, saveResults } from "./shared.js";

const q = new URLSearchParams(location.search);
const game = GAMES.find((g) => g.id === q.get("game")) || GAMES[0];
const session = q.get("s") || "";
const $ = (id) => document.getElementById(id);
$("title").textContent = `${game.icon} ${game.title}`;
$("game").src = `./${game.file}`;

function toast(t) {
  const el = $("toast"); el.textContent = t; el.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2600);
}

let sent = false;
OBR.onReady(async () => {
  $("close").addEventListener("click", () => OBR.modal.close(PLAY_MODAL).catch(() => {}));
  const [playerId, name, role] = await Promise.all([OBR.player.getId(), OBR.player.getName(), OBR.player.getRole()]);
  addEventListener("message", (e) => {
    const d = e.data;
    if (!d || d.type !== "mg-result" || e.source !== $("game").contentWindow) return;
    if (sent) { toast("รอบนี้เล่นเพื่อความสนุก (ส่งคะแนนรอบแรกไปแล้ว)"); return; }
    sent = true;
    const r = { session, game: game.id, playerId, name, score: Number(d.score) || 0, detail: d.detail || {} };
    OBR.broadcast.sendMessage(CH_RESULT, r).catch(() => {});
    if (role === "GM") { // DM เล่นเอง: บันทึกตรงในเครื่อง
      const store = loadResults();
      if (store.session === session) {
        store.results = store.results.filter((x) => x.playerId !== playerId);
        store.results.push({ playerId, name, score: r.score, detail: r.detail, t: Date.now() });
        saveResults(store);
      }
    }
    toast(`ส่งคะแนน ${r.score} ให้ DM แล้ว`);
  });
});
