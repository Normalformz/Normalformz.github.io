import OBR from "@owlbear-rodeo/sdk";
import { STATE, SOUND, TOOL, MODES, PENDING_KEY, TYPES, uid, getList, setList, alive } from "./shared.js?v=1.2.0";
const $ = (id) => document.getElementById(id);
let P = { type: "fire", level: 2, dir: 0, dur: {} };
try { P = { ...P, ...JSON.parse(localStorage.getItem(PENDING_KEY) || "{}") }; if (typeof P.dur !== "object") P.dur = {}; } catch { /* ignore */ }
const durOf = (t) => (P.dur && typeof P.dur[t] === "number" ? P.dur[t] : TYPES[t].dur);
// background อ่านค่าเดียวกันจาก localStorage ตอนวาดโซนเสร็จ (dur เป็นตัวเลขของชนิดที่เลือก)
const save = () => { try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ...P, dur: durOf(P.type), durs: P.dur })); } catch { /* ignore */ } };
function renderForm() {
  $("types").innerHTML = Object.entries(TYPES).map(([k, t]) => `<button class="type${P.type === k ? " on" : ""}" data-t="${k}" type="button"><b>${t.icon}</b>${t.name}</button>`).join("");
  $("types").querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => { P.type = b.dataset.t; save(); renderForm(); }));
  $("level").querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.v === P.level));
  const flows = P.type === "storm" || P.type === "flood";
  $("dirRow").classList.toggle("hide", !flows);
  $("dirLabel").textContent = P.type === "flood" ? "ทิศน้ำไหล" : "ทิศลม";
  $("dir").value = P.dir; $("dirVal").textContent = P.dir + "°"; $("arrow").style.transform = `rotate(${P.dir}deg)`;
  $("dur").value = durOf(P.type);
}
let list = [];
function renderList() {
  const now = Date.now(), live = list.filter((e) => alive(e, now));
  $("stopAll").disabled = !live.length;
  $("list").innerHTML = live.length ? live.map((e) => {
    const t = TYPES[e.type] || { icon: "?", name: e.type }, left = e.dur ? Math.max(0, Math.ceil(e.dur - (now - e.t0) / 1000)) + " วิ" : "จนกว่าจะหยุด";
    return `<div class="item"><b>${t.icon}</b><div>${t.name}<div class="meta">${e.zone ? "ในโซน" : "ทั้งแผนที่"} · ${["", "เบา", "กลาง", "รุนแรง"][e.level]} · ${left}</div></div><button class="ico" data-stop="${e.id}" type="button" title="หยุด">⏹</button></div>`;
  }).join("") : `<div class="empty">ยังไม่มีภัยพิบัติ</div>`;
  $("list").querySelectorAll("[data-stop]").forEach((b) => b.addEventListener("click", async () => { const l = await getList(OBR); await setList(OBR, l.filter((e) => e.id !== b.dataset.stop && alive(e))); }));
}
OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  if (!gm) return;
  renderForm(); save();
  $("level").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { P.level = +b.dataset.v; save(); renderForm(); }));
  $("dir").addEventListener("input", (e) => { P.dir = +e.target.value; save(); $("dirVal").textContent = P.dir + "°"; $("arrow").style.transform = `rotate(${P.dir}deg)`; });
  $("dur").addEventListener("input", (e) => { const v = Math.max(0, Math.min(600, +e.target.value || 0)); P.dur = { ...P.dur, [P.type]: v }; save(); });
  $("whole").addEventListener("click", async () => {
    const l = (await getList(OBR)).filter((e) => alive(e));
    l.push({ id: uid(), type: P.type, zone: null, level: P.level, dir: P.dir, dur: durOf(P.type), seed: Math.floor(Math.random() * 1e9), t0: Date.now() });
    await setList(OBR, l);
    OBR.notification.show(`${TYPES[P.type].icon} เริ่ม${TYPES[P.type].name}ทั้งแผนที่`, "SUCCESS");
  });
  document.querySelectorAll("[data-zone]").forEach((b) => b.addEventListener("click", async () => {
    save();
    await OBR.tool.activateTool(TOOL).catch(() => {});
    await OBR.tool.activateMode(TOOL, MODES[b.dataset.zone]).catch(() => {});
    OBR.notification.show(b.dataset.zone === "poly" ? "คลิกต่อจุดรอบพื้นที่ · ดับเบิลคลิกหรือ Enter = เริ่ม" : b.dataset.zone === "rect" ? "ลากจากมุมถึงมุม" : "ลากจากจุดกลางออกไป", "INFO");
  }));
  $("stopAll").addEventListener("click", () => setList(OBR, []));
  // เสียงของทุกคน (GM คุมคนเดียว)
  let snd = { on: true, vol: 0.8 };
  const sndUI = () => { $("sndOn").checked = snd.on !== false; $("vol").value = Math.round((snd.vol === undefined ? 0.8 : snd.vol) * 100); $("volVal").textContent = $("vol").value + "%"; $("vol").disabled = snd.on === false; };
  const putSnd = (v) => { snd = { ...snd, ...v }; OBR.scene.setMetadata({ [SOUND]: snd }); sndUI(); };
  $("sndOn").addEventListener("change", (e) => putSnd({ on: e.target.checked }));
  $("vol").addEventListener("input", (e) => { $("volVal").textContent = e.target.value + "%"; });
  $("vol").addEventListener("change", (e) => putSnd({ vol: +e.target.value / 100 }));
  const read = (m) => { list = ((m[STATE] || {}).list) || []; snd = m[SOUND] || { on: true, vol: 0.8 }; sndUI(); renderList(); };
  try { read(await OBR.scene.getMetadata()); } catch { /* ignore */ }
  OBR.scene.onMetadataChange(read);
  setInterval(renderList, 1000);
});
