import OBR from "@owlbear-rodeo/sdk";
import { SPELLS, WEAPONS, WEAPON_GROUPS, MENU_TABS, tabOf, ORB_COLORS, TOOL_ID, MODE_ID, loadSettings, saveSettings, radiusFor, travelFor, getWalls, setWalls, wallsFromMeta } from "./spells.js?v=2.31.0";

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
// แท็บอาวุธ: ช่องสวมใส่ 2 ช่อง (มือหลัก / มือรอง) · แตะช่อง = เลือกอาวุธจากรายการ · ใต้ช่อง = ปุ่ม Action ของอาวุธที่สวมอยู่
const SLOT_NAMES = ["มือหลัก", "มือรอง"];
function slots() {
  if (!Array.isArray(settings.slots)) settings.slots = [curWeapon().id, null];
  return settings.slots;
}
function renderWeapons(grid) {
  const sl = slots();
  const head = (t) => { const h = document.createElement("div"); h.className = "grp"; h.textContent = t; grid.appendChild(h); };
  head("อาวุธที่สวมใส่ (แตะเพื่อเลือก/เปลี่ยน)");
  const row = document.createElement("div"); row.className = "slots"; grid.appendChild(row);
  sl.forEach((id, i) => {
    const wp = WEAPONS.find((x) => x.id === id);
    const b = document.createElement("button"); b.type = "button"; b.className = "slot" + (wp ? "" : " empty");
    b.innerHTML = wp ? `<small>${SLOT_NAMES[i]}</small><span class="ico">${wp.icon}</span><b>${wp.name}</b><em>${wp.en}</em>`
                     : `<small>${SLOT_NAMES[i]}</small><span class="ico">＋</span><b>เลือกอาวุธ</b><em>ว่าง</em>`;
    b.addEventListener("click", () => openPicker(i));
    row.appendChild(b);
  });
  head("Action");
  let any = false;
  sl.forEach((id) => {
    const wp = WEAPONS.find((x) => x.id === id); if (!wp) return;
    for (const [act, sid] of wp.acts) {
      const sp = SPELLS.find((x) => x.id === sid); if (!sp) continue;
      any = true;
      const b = document.createElement("button");
      b.className = "spell act" + (settings.weapon === wp.id && sid === settings.spell ? " on" : "");
      b.dataset.id = sid;
      b.innerHTML = `<span class="name">${wp.icon} ${act}</span><span class="en">${wp.name} · ${sp.cat === "ranged" ? "ระยะไกล" : "ระยะประชิด"}</span>`;
      b.addEventListener("click", () => { settings.weapon = wp.id; selectSpell(sid); renderGrid(); });
      grid.appendChild(b);
    }
  });
  if (!any) { const n = document.createElement("div"); n.className = "grp"; n.textContent = "ยังไม่ได้สวมอาวุธ แตะช่องด้านบนเพื่อเลือก"; grid.appendChild(n); }
}
// แผ่นเลือกอาวุธสำหรับช่อง i
function closePicker() { const s = $("picker"); if (s) s.remove(); }
function openPicker(i) {
  closePicker();
  const sl = slots();
  const sheet = document.createElement("div"); sheet.id = "picker"; sheet.className = "sheet";
  sheet.innerHTML = `<div class="card"><div class="ttl"><b>เลือกอาวุธ · ${SLOT_NAMES[i]}</b><small>แตะอาวุธเพื่อสวมใส่</small></div><div class="plist"></div><div class="pbtns"></div></div>`;
  const list = sheet.querySelector(".plist");
  for (const [g, label] of WEAPON_GROUPS) {
    const h = document.createElement("div"); h.className = "grp"; h.textContent = label; list.appendChild(h);
    const row = document.createElement("div"); row.className = "wrow"; list.appendChild(row);
    for (const wp of WEAPONS.filter((x) => x.g === g)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "wpn" + (sl[i] === wp.id ? " on" : ""); b.title = wp.en;
      b.innerHTML = `<span class="ico" aria-hidden="true">${wp.icon}</span><span>${wp.name}</span>`;
      b.addEventListener("click", () => {
        sl[i] = wp.id; settings.weapon = wp.id; closePicker(); selectSpell(wp.acts[0][1]); renderGrid();
      });
      row.appendChild(b);
    }
  }
  const btns = sheet.querySelector(".pbtns");
  if (sl[i]) { const off = document.createElement("button"); off.type = "button"; off.className = "cancel"; off.textContent = "ถอดอาวุธช่องนี้";
    off.addEventListener("click", () => { sl[i] = null; saveSettings(settings); closePicker(); renderGrid(); }); btns.appendChild(off); }
  const c = document.createElement("button"); c.type = "button"; c.className = "cancel"; c.textContent = "ยกเลิก"; c.addEventListener("click", closePicker); btns.appendChild(c);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closePicker(); });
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
