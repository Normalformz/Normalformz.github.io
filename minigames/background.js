// ทำงานเบื้องหลังในเครื่องของทุกคน
//  - ได้รับคำสั่งเริ่มเกม และตัวเองอยู่ในรายชื่อ → เปิดเกมเต็มจอ
//  - DM: เก็บคะแนนที่ผู้เล่นส่งมา + แจ้งเตือน
//  - ได้รับประกาศผล → แสดงแจ้งเตือน
import OBR from "@owlbear-rodeo/sdk";
import { CH_START, CH_RESULT, CH_ANNOUNCE, PLAY_MODAL, BASE, GAMES, loadResults, saveResults } from "./shared.js";

export function openGame(msg) {
  const g = GAMES.find((x) => x.id === msg.game);
  if (!g) return;
  const url = `${BASE}/play.html?game=${encodeURIComponent(g.id)}&s=${encodeURIComponent(msg.session)}`;
  OBR.modal.open({ id: PLAY_MODAL, url, fullScreen: true });
}

OBR.onReady(async () => {
  const myId = await OBR.player.getId();

  OBR.broadcast.onMessage(CH_START, (e) => {
    const msg = e.data || {};
    if (Array.isArray(msg.targets) && msg.targets.includes(myId)) openGame(msg);
  });

  OBR.broadcast.onMessage(CH_RESULT, async (e) => {
    const r = e.data || {};
    if ((await OBR.player.getRole()) !== "GM") return;
    const store = loadResults();
    if (store.session !== r.session) return; // ผลของรอบเก่า
    store.results = store.results.filter((x) => x.playerId !== r.playerId);
    store.results.push({ playerId: String(r.playerId), name: String(r.name || "ผู้เล่น").slice(0, 40), score: Number(r.score) || 0, detail: r.detail || {}, t: Date.now() });
    saveResults(store);
    const g = GAMES.find((x) => x.id === store.game);
    OBR.notification.show(`${g ? g.icon + " " : ""}${String(r.name || "ผู้เล่น").slice(0, 40)} ได้ ${Number(r.score) || 0} คะแนน`, "INFO").catch(() => {});
  });

  OBR.broadcast.onMessage(CH_ANNOUNCE, (e) => {
    const text = String((e.data && e.data.text) || "").slice(0, 300);
    if (text) OBR.notification.show(text, "SUCCESS").catch(() => {});
  });
});
