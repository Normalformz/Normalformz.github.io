// หน้าต่างของ DM: เลือกเกม → เลือกผู้เล่น → เริ่ม → ดูคะแนน → ประกาศผล
// ผู้เล่นทั่วไปเห็นแค่ข้อความ "รอ DM"
import OBR from "@owlbear-rodeo/sdk";
import { CH_START, CH_ANNOUNCE, PLAY_MODAL, BASE, GAMES, loadResults, saveResults, newId } from "./shared.js";

const $ = (id) => document.getElementById(id);
let gameId = GAMES[0].id;
let me = null, party = [];
const picked = new Set();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function renderGames() {
  $("games").innerHTML = GAMES.map((g) => `<button type="button" class="game${g.id === gameId ? " on" : ""}" data-id="${g.id}">
    <span class="ic" aria-hidden="true">${g.icon}</span><b>${esc(g.title)}</b><span class="d">${esc(g.desc)}</span></button>`).join("");
  $("games").querySelectorAll(".game").forEach((b) => b.addEventListener("click", () => { gameId = b.dataset.id; renderGames(); }));
}

function everyone() {
  return me ? [me, ...party.filter((p) => p.id !== me.id)] : party;
}

function renderPlayers() {
  const list = everyone();
  $("players").innerHTML = list.length ? list.map((p) => `<label class="pl">
      <input type="checkbox" data-id="${esc(p.id)}" ${picked.has(p.id) ? "checked" : ""} />
      <span class="dot" style="background:${/^#[0-9a-f]{3,8}$/i.test(p.color || "") ? p.color : "#888"}"></span>
      <span>${esc(p.name || "ผู้เล่น")}</span><span class="r">${p.id === me?.id ? "คุณ (DM)" : p.role === "GM" ? "GM" : ""}</span></label>`).join("")
    : `<div class="empty">ยังไม่มีผู้เล่นคนอื่นในห้อง</div>`;
  $("players").querySelectorAll("input").forEach((c) => c.addEventListener("change", () => {
    c.checked ? picked.add(c.dataset.id) : picked.delete(c.dataset.id);
    $("start").disabled = picked.size === 0;
  }));
  $("start").disabled = picked.size === 0;
}

function renderResults() {
  const store = loadResults();
  const g = GAMES.find((x) => x.id === store.game);
  $("rg").textContent = g ? `· ${g.icon} ${g.title}` : "";
  const names = Object.fromEntries(everyone().map((p) => [p.id, p.name]));
  const done = [...store.results].sort((a, b) => b.score - a.score);
  const waiting = (store.targets || []).filter((id) => !store.results.some((r) => r.playerId === id));
  const medal = ["🥇", "🥈", "🥉"];
  const rows = done.map((r, i) => `<tr><td>${medal[i] || i + 1 + "."}</td><td>${esc(r.name)}</td><td class="n">${r.score}${g && g.max ? `<span class="w"> / ${g.max}</span>` : ""}</td></tr>`)
    .concat(waiting.map((id) => `<tr><td>⏳</td><td>${esc(names[id] || "ผู้เล่น")}</td><td class="n w">กำลังเล่น…</td></tr>`));
  $("results").innerHTML = rows.length ? rows.join("") : `<tr><td class="empty">ยังไม่มีผล · เริ่มเกมก่อนนะครับ</td></tr>`;
  $("announce").disabled = done.length === 0;
}

async function start() {
  const targets = [...picked];
  if (!targets.length) return;
  const session = newId();
  saveResults({ session, game: gameId, targets, results: [] });
  const msg = { session, game: gameId, targets };
  await OBR.broadcast.sendMessage(CH_START, msg).catch(() => {});
  if (me && targets.includes(me.id)) {
    OBR.modal.open({ id: PLAY_MODAL, url: `${BASE}/play.html?game=${encodeURIComponent(gameId)}&s=${encodeURIComponent(session)}`, fullScreen: true });
  }
  const g = GAMES.find((x) => x.id === gameId);
  OBR.notification.show(`เริ่ม ${g.icon} ${g.title} แล้ว (${targets.length} คน)`, "INFO").catch(() => {});
  renderResults();
}

async function announce() {
  const store = loadResults();
  const g = GAMES.find((x) => x.id === store.game);
  const done = [...store.results].sort((a, b) => b.score - a.score);
  if (!done.length) return;
  const text = `${g ? g.icon + " " + g.title + ": " : ""}` + done.slice(0, 5).map((r, i) => `${["🥇", "🥈", "🥉"][i] || i + 1 + "."} ${r.name} ${r.score}`).join(" · ");
  await OBR.broadcast.sendMessage(CH_ANNOUNCE, { text }).catch(() => {});
  OBR.notification.show(text, "SUCCESS").catch(() => {});
}

OBR.onReady(async () => {
  const role = await OBR.player.getRole();
  if (role !== "GM") { $("player").hidden = false; $("sub").textContent = "มินิเกมของโต๊ะ"; return; }
  $("gm").hidden = false;
  me = { id: await OBR.player.getId(), name: await OBR.player.getName(), color: await OBR.player.getColor(), role: "GM" };
  party = await OBR.party.getPlayers();
  renderGames(); renderPlayers(); renderResults();
  OBR.party.onChange((p) => { party = p; renderPlayers(); renderResults(); });
  $("all").addEventListener("click", () => { everyone().forEach((p) => { if (p.id !== me.id) picked.add(p.id); }); renderPlayers(); });
  $("start").addEventListener("click", start);
  $("announce").addEventListener("click", announce);
  addEventListener("storage", renderResults);       // background บันทึกคะแนนใหม่
  setInterval(renderResults, 1500);                  // กันพลาด event
});
