import OBR from "@owlbear-rodeo/sdk";
import { SPELLS, WEAPONS, WEAPON_GROUPS, MENU_TABS, tabOf, ORB_COLORS, TOOL_ID, MODE_ID, loadSettings, saveSettings, radiusFor, travelFor, getWalls, setWalls, wallsFromMeta } from "./spells.js?v=2.27.0";

const $ = (id) => document.getElementById(id);
let settings = loadSettings();
let tab = tabOf(SPELLS.find((x) => x.id === settings.spell) || SPELLS[0]);
const curWeapon = () => {   // อาวุธที่เลือกไว้ (ต้องมีท่าที่ตรงกับการโจมตีที่เลือกอยู่) · ไม่งั้นหาอาวุธแรกที่มีท่านั้น
  const w = WEAPONS.find((x) => x.id === settings.weapon);
  if (w && w.acts.some((a) => a[1] === settings.spell)) return w;
  return WEAPONS.find((x) => x.acts.some((a) => a[1] === settings.spell)) || w || WEAPONS[0];
};

function renderTabs() {
  const nav = $("tabs");
  nav.innerHTML = "";
  for (const c of MENU_TABS) {
    const b = document.createElement("button");
    b.className = "tab" + (c.id === tab ? " on" : "");
    b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(c.id === tab));
    b.textContent = c.name;
    b.addEventListener("click", () => { tab = c.id; renderTabs(); renderGrid(); });
    nav.appendChild(b);
  }
}

function renderGrid() {
  const grid = $("grid");
  grid.innerHTML = "";
  if (tab === "weapon") return renderWeapons(grid);
  for (const sp of SPELLS.filter((x) => x.cat === tab)) {
    const b = document.createElement("button");
    b.className = "spell" + (sp.id === settings.spell ? " on" : "");
    b.dataset.id = sp.id;
    if (sp.attack) {
      b.innerHTML = `<span class="ico" aria-hidden="true">${sp.icon}</span><span class="name">${sp.name}</span><span class="en">${sp.en}</span>`;
    } else {
      const orbs = [...sp.orbs].map((o) => `<span class="orb" style="background:${ORB_COLORS[o]};color:${ORB_COLORS[o]}"></span>`).join("");
      b.innerHTML = `<span class="orbs">${orbs}</span><span class="name">${sp.name}</span>`;
    }
    b.addEventListener("click", () => selectSpell(sp.id));
    grid.appendChild(b);
  }
}

// แท็บอาวุธ: แถวอาวุธ (ปุ่มเล็ก) → แถวท่าของอาวุธที่เลือก
function renderWeapons(grid) {
  const w = curWeapon();
  const cur = w.acts.find((a) => a[1] === settings.spell);
  const head = (t) => { const h = document.createElement("div"); h.className = "grp"; h.textContent = t; grid.appendChild(h); };
  // แถบบอกว่าตอนนี้ใช้อะไรอยู่ (แตะ = เลือกท่าใหม่)
  const now = document.createElement("button"); now.type = "button"; now.className = "now";
  now.innerHTML = `<span class="ico">${w.icon}</span><span><b>${w.name}</b> · ${cur ? cur[0] : "-"}<small>${w.en} · แตะเพื่อเปลี่ยนท่า</small></span>`;
  now.addEventListener("click", () => openActs(w));
  grid.appendChild(now);
  for (const [g, label] of WEAPON_GROUPS) {
    head(label);
    const row = document.createElement("div"); row.className = "wrow"; grid.appendChild(row);
    for (const wp of WEAPONS.filter((x) => x.g === g)) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "wpn" + (wp.id === w.id ? " on" : ""); b.title = wp.en;
      b.innerHTML = `<span class="ico" aria-hidden="true">${wp.icon}</span><span>${wp.name}</span>`;
      b.addEventListener("click", () => openActs(wp));
      row.appendChild(b);
    }
  }
}
// แตะอาวุธ → แผ่นเลือกท่าของอาวุธนั้น (ท่าเดียว = เลือกให้เลย)
function pickAct(wp, id) { settings.weapon = wp.id; closeActs(); selectSpell(id); renderGrid(); }
function closeActs() { const s = $("acts"); if (s) s.remove(); }
function openActs(wp) {
  if (wp.acts.length === 1) return pickAct(wp, wp.acts[0][1]);
  closeActs();
  const sheet = document.createElement("div"); sheet.id = "acts"; sheet.className = "sheet";
  sheet.innerHTML = `<div class="card"><div class="ttl"><span class="ico">${wp.icon}</span><b>${wp.name}</b><small>${wp.en} · จะทำอะไร?</small></div><div class="opts"></div><button type="button" class="cancel">ยกเลิก</button></div>`;
  const opts = sheet.querySelector(".opts");
  for (const [act, id] of wp.acts) {
    const sp = SPELLS.find((x) => x.id === id); if (!sp) continue;
    const b = document.createElement("button"); b.type = "button";
    b.className = "spell" + (settings.weapon === wp.id && id === settings.spell ? " on" : "");
    b.innerHTML = `<span class="name">${act}</span><span class="en">${sp.cat === "ranged" ? "ระยะไกล" : "ระยะประชิด"} · ${sp.en}</span>`;
    b.addEventListener("click", () => pickAct(wp, id));
    opts.appendChild(b);
  }
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeActs(); });
  sheet.querySelector(".cancel").addEventListener("click", closeActs);
  document.body.appendChild(sheet);
}

function renderPanel() {
  const sp = SPELLS.find((x) => x.id === settings.spell) || SPELLS[0];
  $("radiusRow").hidden = !!sp.attack;
  $("radius").value = radiusFor(settings, sp.id);
  $("travelRow").hidden = !(sp.travelFt && !sp.attack);
  $("travel").value = travelFor(settings, sp.id);
  $("travelLabel").textContent = sp.id === "chaosmeteor" ? "ระยะทางไฟ" : "ระยะเคลื่อนที่";
  $("hint").textContent = sp.attack
    ? sp.hint || (sp.cat === "melee" ? "ลากจากผู้โจมตีไปเป้า เอฟเฟกต์จะเกิดที่เป้า (แตะเฉยๆ = เกิดตรงที่แตะ)" : "ลากจากผู้โจมตีไปเป้า อาวุธจะบินไปปักที่เป้า")
    : (sp.hint || "");
  $("mult").value = settings.mult;
  $("multVal").textContent = settings.mult.toFixed(2) + "×";
  $("angleRow").style.display = sp.directional && !sp.attack ? "" : "none";
  $("angle").value = settings.angle;
  $("angleVal").textContent = settings.angle + "°";
  $("arrow").style.transform = `rotate(${settings.angle}deg)`;
  $("wallRow").hidden = !(sp.id === "icewall" || sp.persist);
}

// ---------- ลบ Ice Wall ----------
let walls = {};
function renderWalls() {
  const n = Object.keys(walls).length;
  $("wallCount").textContent = String(n);
  $("wallLast").disabled = n === 0;
  $("wallAll").disabled = n === 0;
}
async function removeWalls(which) {
  try {
    const cur = await getWalls(OBR);
    const ids = Object.keys(cur).sort((a, b) => (+cur[a].t || 0) - (+cur[b].t || 0));
    if (!ids.length) return;
    const drop = which === "all" ? ids : [ids[ids.length - 1]];
    for (const id of drop) delete cur[id];
    await setWalls(OBR, cur);
    $("status").textContent = which === "all" ? "ลบเวทค้างทั้งหมดแล้ว" : "ลบเวทค้างอันล่าสุดแล้ว";
  } catch (e) {
    $("status").textContent = "ลบไม่สำเร็จ ลองใหม่อีกครั้ง";
    console.warn(e);
  }
}
$("wallLast").addEventListener("click", () => removeWalls("last"));
$("wallAll").addEventListener("click", () => removeWalls("all"));

async function activateCastMode() {
  try {
    await OBR.tool.activateTool(TOOL_ID);
    await OBR.tool.activateMode(TOOL_ID, MODE_ID);
    const sp = SPELLS.find((x) => x.id === settings.spell);
    $("status").textContent = sp && sp.attack
      ? `พร้อมใช้ ${sp.name} แล้ว กดค้างที่ผู้โจมตีแล้วลากไปปล่อยที่เป้า`
      : `พร้อมร่าย ${sp ? sp.name : ""} แล้ว คลิกบนแผนที่ได้เลย หรือกดค้างแล้วลากเพื่อเล็งทิศ`;
  } catch (e) {
    $("status").textContent = "เข้าโหมดร่ายไม่ได้ ลองเปิดฉาก (scene) ก่อนนะครับ";
    console.warn(e);
  }
}

function selectSpell(id) {
  settings.spell = id;
  saveSettings(settings);
  document.querySelectorAll(".spell").forEach((el) => el.classList.toggle("on", el.dataset.id === id));
  renderPanel();
  activateCastMode();
}

$("travel").addEventListener("input", (e) => {
  const v = Number(e.target.value);
  if (!(v > 0)) return;
  settings.travel = { ...(settings.travel || {}), [settings.spell]: Math.min(500, v) };
  saveSettings(settings);
});
$("radius").addEventListener("input", (e) => {
  const v = parseFloat(e.target.value);
  if (v > 0) { settings.radius[settings.spell] = v; saveSettings(settings); }
});
$("mult").addEventListener("input", (e) => {
  settings.mult = parseFloat(e.target.value);
  $("multVal").textContent = settings.mult.toFixed(2) + "×";
  saveSettings(settings);
});
$("angle").addEventListener("input", (e) => {
  settings.angle = parseInt(e.target.value, 10);
  $("angleVal").textContent = settings.angle + "°";
  $("arrow").style.transform = `rotate(${settings.angle}deg)`;
  saveSettings(settings);
});

renderTabs();
renderGrid();
renderPanel();
renderWalls();

OBR.onReady(async () => {
  walls = await getWalls(OBR);
  renderWalls();
  OBR.scene.onMetadataChange((m) => { walls = wallsFromMeta(m); renderWalls(); });
  OBR.scene.onReadyChange(async () => { walls = await getWalls(OBR); renderWalls(); });
  try {
    const scale = await OBR.scene.grid.getScale();
    if (scale?.parsed?.unit) $("unit").textContent = `(${scale.parsed.unit})`;
  } catch { /* ยังไม่มีฉาก */ }
});
