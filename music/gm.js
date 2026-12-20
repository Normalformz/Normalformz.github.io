// แผง Scene Music: GM ถ่ายทอดเสียงจากแท็บ + คุมเปิด/ปิดและความดังของทุกคน · ผู้เล่นเห็นแค่คำอธิบาย
import OBR from "@owlbear-rodeo/sdk";
import { STATE, emptyState } from "./shared.js?v=2.0.1";

const $ = (id) => document.getElementById(id);
let state = emptyState();
async function setState(fn) {
  const m = await OBR.room.getMetadata();
  const st = structuredClone(m[STATE] || emptyState());
  fn(st); st.rev = (st.rev || 0) + 1;
  await OBR.room.setMetadata({ [STATE]: st });
}
function render() {
  $("sOn").checked = state.on !== false;
  if (document.activeElement !== $("sVol")) { const v = Math.round((state.vol ?? 0.8) * 100); $("sVol").value = v; $("sVolV").textContent = v; }
}
$("sOn").addEventListener("change", () => setState((st) => { st.on = $("sOn").checked; }));
$("sVol").addEventListener("input", () => ($("sVolV").textContent = $("sVol").value));
$("sVol").addEventListener("change", () => setState((st) => { st.vol = $("sVol").value / 100; }));

OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  const apply = (m) => { state = m[STATE] || emptyState(); render(); };
  apply(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(apply);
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
    else if (info && info.locked) el.textContent = "✅ พร้อม (GM ไม่ต้องแตะ ได้ยินจากแท็บตัวเอง)";
    else el.textContent = "✅ พร้อม";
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
