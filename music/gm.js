// หน้าต่างควบคุมของ GM: คลังเพลง ปุ่มเพลงด่วน เพลงที่กำลังเล่น และเพลย์ลิสต์ประจำซีน
import OBR from "@owlbear-rodeo/sdk";
import { STATE, LIB, SCENE, CATS, catOf, parseSource, uid, emptyState } from "./shared.js?v=1.9.0";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let state = emptyState(), lib = [], files = [], scene = null, sceneReady = false;

$("cat").innerHTML = CATS.map((c) => `<option value="${c.id}">${c.icon} ${c.th}</option>`).join("");
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll("section").forEach((s) => s.classList.toggle("hide", s.dataset.sec !== b.dataset.tab));
}));

// ---------- เขียนสถานะ ----------
async function setState(fn) {
  const m = await OBR.room.getMetadata();
  const st = structuredClone(m[STATE] || emptyState());
  fn(st); st.rev = (st.rev || 0) + 1;
  await OBR.room.setMetadata({ [STATE]: st });
}
const live = (t) => ({ key: uid(), title: t.title, src: t.src, cat: t.cat, vol: t.vol ?? 0.8, loop: t.loop !== false, startedAt: Date.now() });
const isAmb = (t) => t.cat === "ambient";
// ▶ เล่นแทน: เพลงหลักทั้งหมดถูกเฟดออก (เสียงบรรยากาศยังอยู่) · ถ้าเป็นเสียงบรรยากาศ แทนเฉพาะเสียงบรรยากาศ
const playReplace = (t) => setState((st) => { st.tracks = st.tracks.filter((x) => isAmb(x) !== isAmb(t)); st.tracks.push(live(t)); });
const playLayer = (t) => setState((st) => { st.tracks.push(live(t)); });

// ---------- ปุ่มเพลงด่วน ----------
function allTracks() { return [...lib, ...files]; }
function renderQuick() {
  $("quick").innerHTML = CATS.map((c) => { const n = allTracks().filter((t) => t.cat === c.id).length; return `<button class="q" data-cat="${c.id}" type="button" ${n ? "" : "disabled title=\"ยังไม่มีเพลงหมวดนี้ในคลัง\""}><span>${c.icon}</span>${c.th.split("/")[0]}</button>`; }).join("")
    + `<button class="q" id="qstop" type="button"><span>⏹</span>หยุดเพลง</button>`;
  $("quick").querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => {
    const pool = allTracks().filter((t) => t.cat === b.dataset.cat);
    const playing = new Set(state.tracks.map((t) => JSON.stringify(t.src)));
    const fresh = pool.filter((t) => !playing.has(JSON.stringify(t.src)));
    const pickFrom = fresh.length ? fresh : pool;
    const t = pickFrom[(Math.random() * pickFrom.length) | 0];
    if (t) (t.cat === "ambient" ? playLayer : playReplace)(t);
  }));
  $("qstop").addEventListener("click", () => setState((st) => { st.tracks = st.tracks.filter(isAmb); }));
}

// ---------- กำลังเล่น ----------
function trackRow(t, ctl) {
  const c = catOf(t.cat);
  return `<div class="tr" data-key="${t.key}"><span class="ic">${t.src.type === "yt" ? "▶️" : c.icon}</span><div class="nm">${esc(t.title || "เพลง")}<small>${c.th}${t.src.type === "yt" ? " · YouTube" : " · ไฟล์"}${t.loop !== false ? " · วนซ้ำ" : ""}</small></div>${ctl}</div>`;
}
function renderNow() {
  const html = state.tracks.length ? state.tracks.map((t) => trackRow(t, `<div class="ctl"><button class="ib ${t.loop !== false ? "on" : ""}" data-act="loop" title="วนซ้ำ" type="button">🔁</button><button class="ib" data-act="stop" title="เฟดออก" type="button">⏹</button></div><div class="vol">🔉<input type="range" min="0" max="100" value="${Math.round((t.vol ?? 0.8) * 100)}" data-act="vol" /></div>`)).join("") : `<div class="empty">ยังไม่มีเพลง · กดปุ่มเพลงด่วนด้านบน หรือเลือกจากคลังเพลง</div>`;
  $("now").innerHTML = html;
  $("pnow").innerHTML = state.tracks.length ? state.tracks.map((t) => trackRow(t, "")).join("") : `<div class="empty">ยังไม่มีเพลง</div>`;
  $("now").querySelectorAll(".tr").forEach((row) => {
    const key = row.dataset.key;
    row.querySelector("[data-act=stop]").addEventListener("click", () => setState((st) => { st.tracks = st.tracks.filter((x) => x.key !== key); }));
    row.querySelector("[data-act=loop]").addEventListener("click", () => setState((st) => { const x = st.tracks.find((y) => y.key === key); if (x) x.loop = x.loop === false; }));
    row.querySelector("[data-act=vol]").addEventListener("change", (e) => setState((st) => { const x = st.tracks.find((y) => y.key === key); if (x) x.vol = e.target.value / 100; }));
  });
  $("fade").value = state.fade || 2.5; $("fadeV").textContent = state.fade || 2.5;
  $("sOn").checked = state.on !== false; if (document.activeElement !== $("sVol")) { const v = Math.round((state.vol ?? 0.8) * 100); $("sVol").value = v; $("sVolV").textContent = v; }
}
$("fade").addEventListener("input", () => ($("fadeV").textContent = $("fade").value));
$("fade").addEventListener("change", () => setState((st) => { st.fade = +$("fade").value; }));
$("sOn").addEventListener("change", () => setState((st) => { st.on = $("sOn").checked; }));
$("sVol").addEventListener("input", () => ($("sVolV").textContent = $("sVol").value));
$("sVol").addEventListener("change", () => setState((st) => { st.vol = $("sVol").value / 100; }));
$("stopAll").addEventListener("click", () => setState((st) => { st.tracks = []; }));

// ---------- คลังเพลง ----------
function readForm() {
  const src = parseSource($("url").value);
  if (!src) { $("msg").textContent = "ลิงก์ไม่ถูกต้อง"; return null; }
  let title = $("title").value.trim();
  if (!title) title = src.type === "yt" ? (src.list && !src.v ? "เพลย์ลิสต์ YouTube" : "YouTube " + src.v) : decodeURIComponent(src.url.split("/").pop().split("?")[0]).replace(/\.\w+$/, "") || "เพลง";
  return { id: uid(), title, src, cat: $("cat").value, loop: $("loop").checked, vol: 0.8 };
}
$("add").addEventListener("click", async () => {
  const t = readForm(); if (!t) return;
  lib = [...lib, t];
  try { await OBR.room.setMetadata({ [LIB]: lib }); $("msg").textContent = `เก็บ "${t.title}" แล้ว`; $("url").value = ""; $("title").value = ""; }
  catch (e) { $("msg").textContent = "บันทึกไม่ได้ (คลังเต็ม?)"; lib = lib.slice(0, -1); }
  renderLib(); renderQuick();
});
$("playNow").addEventListener("click", () => { const t = readForm(); if (t) { playReplace(t); $("msg").textContent = `กำลังเล่น "${t.title}"`; } });

function renderLib() {
  const sections = [];
  for (const c of CATS) {
    const items = allTracks().filter((t) => t.cat === c.id);
    if (!items.length) continue;
    sections.push(`<div class="sec">${c.icon} ${c.th}</div><div class="list">${items.map((t) => `<div class="tr" data-id="${t.id}"><span class="ic">${t.src.type === "yt" ? "▶️" : "🎧"}</span><div class="nm">${esc(t.title)}<small>${t.file ? "ไฟล์ในเว็บ" : t.src.type === "yt" ? "YouTube" : "ลิงก์ไฟล์"}</small></div><div class="ctl"><button class="ib" data-act="play" title="เล่นแทน" type="button">▶</button><button class="ib" data-act="layer" title="เล่นซ้อน" type="button">＋</button>${t.file ? "" : `<button class="ib" data-act="del" title="ลบ" type="button">✕</button>`}</div></div>`).join("")}</div>`);
  }
  $("lib").innerHTML = sections.join("") || `<div class="empty" style="margin-top:12px">คลังยังว่าง · วางลิงก์ด้านบนเพื่อเพิ่มเพลง</div>`;
  $("lib").querySelectorAll(".tr").forEach((row) => {
    const t = allTracks().find((x) => x.id === row.dataset.id);
    row.querySelector("[data-act=play]").addEventListener("click", () => playReplace(t));
    row.querySelector("[data-act=layer]").addEventListener("click", () => playLayer(t));
    const d = row.querySelector("[data-act=del]");
    if (d) d.addEventListener("click", async () => { lib = lib.filter((x) => x.id !== t.id); await OBR.room.setMetadata({ [LIB]: lib }); renderLib(); renderQuick(); });
  });
}

// ---------- ซีน ----------
function renderScene() {
  const ok = sceneReady;
  ["saveScene", "playScene", "clearScene", "auto"].forEach((id) => ($(id).disabled = !ok));
  if (!ok) { $("sceneList").innerHTML = `<div class="empty">เปิดซีนก่อน</div>`; return; }
  const tr = (scene && scene.tracks) || [];
  $("sceneList").innerHTML = tr.length ? tr.map((t) => trackRow({ ...t, key: "" }, "")).join("") : `<div class="empty">ซีนนี้ยังไม่ได้ผูกเพลง</div>`;
  $("auto").checked = !!(scene && scene.auto);
  $("playScene").disabled = !tr.length; $("clearScene").disabled = !tr.length;
}
const strip = (t) => ({ title: t.title, src: t.src, cat: t.cat, vol: t.vol, loop: t.loop });
$("saveScene").addEventListener("click", async () => { scene = { tracks: state.tracks.map(strip), auto: scene ? scene.auto !== false : true }; await OBR.scene.setMetadata({ [SCENE]: scene }); renderScene(); });
$("auto").addEventListener("change", async () => { scene = { ...(scene || { tracks: [] }), auto: $("auto").checked }; await OBR.scene.setMetadata({ [SCENE]: scene }); });
$("playScene").addEventListener("click", () => setState((st) => { st.tracks = scene.tracks.map(live); }));
$("clearScene").addEventListener("click", async () => { scene = null; await OBR.scene.setMetadata({ [SCENE]: undefined }); renderScene(); });

// ---------- เริ่ม ----------
OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  try { files = (await (await fetch("./tracks/tracks.json", { cache: "no-cache" })).json()).map((f, i) => ({ id: "f" + i, title: f.title, cat: f.cat || "explore", loop: f.loop !== false, vol: f.vol ?? 0.8, file: true, src: { type: "file", url: new URL("./tracks/" + f.file, location.href).href } })); } catch { files = []; }
  const applyRoom = (m) => { state = m[STATE] || emptyState(); lib = m[LIB] || []; renderNow(); renderLib(); renderQuick(); };
  applyRoom(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(applyRoom);
  const applyScene = async (ready) => { sceneReady = ready; scene = ready ? ((await OBR.scene.getMetadata())[SCENE] || null) : null; renderScene(); };
  OBR.scene.onReadyChange(applyScene);
  OBR.scene.onMetadataChange((m) => { scene = m[SCENE] || null; renderScene(); });
  applyScene(await OBR.scene.isReady().catch(() => false));
});

// ---------- สถานะแถบเพลงบนเครื่องนี้ ----------
{
  const mk = (n) => { try { return new BroadcastChannel(n); } catch { return null; } };
  const hb = mk("th.scene-music/hb"), st = mk("th.scene-music/status"), cmd = mk("th.scene-music/cmd");
  let beat = 0, info = null, err = "";
  if (hb) hb.onmessage = (e) => { beat = Date.now(); info = e.data; };
  if (st) st.onmessage = (e) => { err = (e.data && e.data.err) || ""; };
  const show = () => {
    const el = $("barSt"); if (!el) return;
    if (Date.now() - beat > 3000) el.textContent = err ? `❌ เปิดไม่ได้ (${err})` : "❌ ไม่พบแถบเพลง";
    else if (info && info.locked) el.textContent = "🟠 ยังไม่ได้แตะเปิดเสียง";
    else if (info && info.tap) el.textContent = "🟠 รอแตะที่คลิป YouTube";
    else el.textContent = "✅ เปิดเสียงแล้ว";
  };
  setInterval(show, 1000); setTimeout(() => cmd && cmd.postMessage("status"), 300);
  $("reBar").addEventListener("click", () => { cmd && cmd.postMessage("open"); });
  $("reAll").addEventListener("click", () => { OBR.broadcast.sendMessage("th.scene-music/reopen", 1, { destination: "ALL" }).catch(() => { cmd && cmd.postMessage("open"); }); });
}

// ---------- ถ่ายทอดเสียงจากแท็บ ----------
// เปิดหน้าต่าง relay (หน้าปกติ นอก Owlbear จึงจับเสียงแท็บได้) แล้วเชื่อม relay ↔ background ของ GM ด้วย MessagePort
{
  const liveCh = (() => { try { return new BroadcastChannel("th.scene-music/live"); } catch { return null; } })();
  let relayWin = null, bgWin = null, nonce = "", relayReady = false;
  const st = (s) => { $("liveSt").textContent = s; };
  if (liveCh) liveCh.onmessage = (e) => { const s = e.data && e.data.status; if (!s) return; st(s.on ? `🟢 กำลังถ่ายทอด · ผู้เล่นที่ได้ยิน ${s.n} คน` : s.bridged ? "หน้าต่างถ่ายทอดพร้อม · เลือกแท็บในหน้าต่างนั้น" : "ยังไม่ได้ถ่ายทอด"); };
  setTimeout(() => liveCh && liveCh.postMessage({ cmd: "status" }), 400);
  const findBg = () => { nonce = Math.random().toString(36).slice(2); const walk = (w, d) => { for (let i = 0; i < w.frames.length; i++) { const f = w.frames[i]; try { f.postMessage({ smFind: nonce }, location.origin); } catch { /* ignore */ } if (d < 2) try { walk(f, d + 1); } catch { /* ignore */ } } }; try { walk(window.top, 0); } catch { /* ignore */ } };
  const bridge = () => { if (!relayWin || !bgWin || !relayReady || relayWin.closed) return; const ch = new MessageChannel(); relayWin.postMessage({ smPort: 1 }, location.origin, [ch.port1]); bgWin.postMessage({ smPort: 1 }, location.origin, [ch.port2]); st("เชื่อมแล้ว · เลือกแท็บเพลงในหน้าต่างถ่ายทอด"); };
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.smHere && e.data.nonce === nonce) { bgWin = e.source; bridge(); }
    if (e.data.smRelayReady && e.source) { relayWin = e.source; relayReady = true; bridge(); }
  });
  $("liveGo").addEventListener("click", () => {
    // ถ้าหน้าต่างถ่ายทอดเปิดอยู่แล้ว ใช้อันเดิม (ไม่โหลดใหม่ เสียงจะได้ไม่หยุด)
    const w = window.open("", "smRelay", "popup,width=480,height=520");
    if (!w) return st("⚠️ เบราว์เซอร์บล็อกหน้าต่างใหม่ · อนุญาตป๊อปอัปให้ Owlbear แล้วกดอีกครั้ง");
    let fresh = true; try { fresh = !/relay\.html/.test(w.location.href); } catch { fresh = false; }
    relayWin = w; relayReady = !fresh;
    if (fresh) { w.location.href = location.origin + "/music/relay.html?t=" + Date.now(); st("กำลังเปิดหน้าต่างถ่ายทอด…"); } else { w.focus(); }
    findBg();
  });
  $("liveStop").addEventListener("click", () => { liveCh && liveCh.postMessage({ cmd: "stop" }); st("หยุดถ่ายทอดแล้ว"); });
}
