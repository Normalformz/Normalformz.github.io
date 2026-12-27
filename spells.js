export const EXT_ID = "th.invoker-fx";
export const TOOL_ID = `${EXT_ID}/tool`;
export const MODE_ID = `${EXT_ID}/cast-mode`;
export const CHANNEL = `${EXT_ID}/cast`;
export const WALLS_KEY = `${EXT_ID}/walls`;        // Ice Wall ที่ค้างอยู่ เก็บใน metadata ของฉาก
export const WALL_MODAL = `${EXT_ID}/walls-overlay`;
export const SOUND_CH = `${EXT_ID}/sound`;          // สั่งเล่นเสียงในเครื่องตัวเอง (background → หน้าต่างเสียง)
export const SOUND_POP = `${EXT_ID}/sound-popover`;
// เวทที่มีเสียงประกอบ (ไฟล์ตัดให้จังหวะตรงกับภาพแล้ว)
// skip = ข้ามต้นไฟล์ไปกี่วินาที ให้เสียงระเบิด (วินาทีที่ 1.27 ของไฟล์) ตรงกับลำแสงกระแทกพื้น (วินาทีที่ 1.1 ของภาพ)
// emp: ตัดต้นไฟล์ไว้แล้ว ให้เสียงระเบิดตรงกับลูกพลังแตก (วินาทีที่ 2.1 ของภาพ)
export const SOUNDS = {
  sunstrike: { src: "/sounds/sunstrike.mp3", vol: 0.85, skip: 0.17 },
  emp: { src: "/sounds/emp.mp3", vol: 0.85, skip: 0 },
  chaosmeteor: { src: "/sounds/chaosmeteor.mp3", vol: 0.85, skip: 0 },   // ตัดต้นไฟล์แล้ว ให้เสียงกระแทกตรงกับอุกกาบาตตกถึงพื้น (วินาทีที่ 1.15)
};

export async function getWalls(OBR) {
  try {
    const m = await OBR.scene.getMetadata();
    const w = m[WALLS_KEY];
    return w && typeof w === "object" ? w : {};
  } catch { return {}; }
}
export async function setWalls(OBR, walls) {
  await OBR.scene.setMetadata({ [WALLS_KEY]: walls });
}
export function wallsFromMeta(m) {
  const w = m && m[WALLS_KEY];
  return w && typeof w === "object" ? w : {};
}

// รายชื่อเวท Invoker ทั้ง 10 + ค่าเริ่มต้น
// radiusFt = รัศมี (หน่วยตาม grid ของแผนที่ ปกติคือ ft)
// directional = ใช้ค่าทิศทาง (องศา) จาก popover
// travelFt = ระยะที่เวทเคลื่อนที่ไปตามทิศ (หน่วยเดียวกับ grid) ไม่ขึ้นกับตัวคูณขนาด
export const CATEGORIES = [
  { id: "melee", name: "ระยะประชิด" },
  { id: "ranged", name: "ระยะไกล" },
  { id: "heal", name: "ฟื้นฟู" },
  { id: "spell", name: "เวท Invoker" },
];

// การโจมตี: ลากจากผู้โจมตีไปเป้า (แตะเฉยๆ = เกิดที่จุดที่แตะ) · ขนาดอิงช่อง grid × ตัวคูณ
const ATTACKS = [
  { id: "slash",      name: "ฟันดาบ",      en: "Slash",       cat: "melee",  icon: "🗡️" },
  { id: "stab_spear", name: "แทงหอก",      en: "Spear thrust", cat: "melee", icon: "🔱" },
  { id: "stab_sword", name: "แทงดาบ",      en: "Sword thrust", cat: "melee", icon: "🤺" },
  { id: "stab_knife", name: "แทงมีด",      en: "Dagger stab",  cat: "melee", icon: "🔪" },
  { id: "bludgeon",   name: "ทุบ / ค้อน",   en: "Bludgeon",    cat: "melee",  icon: "🔨" },
  { id: "axechop",    name: "สับขวาน",     en: "Axe chop",    cat: "melee",  icon: "🪓" },
  { id: "morningstar", name: "ตะบองหนาม",  en: "Morningstar", cat: "melee", icon: "⚙️" },
  { id: "quarterstaff", name: "กระบองยาว",  en: "Quarterstaff", cat: "melee", icon: "🥢" },
  { id: "shieldbash", name: "กระแทกโล่",   en: "Shield bash", cat: "melee",  icon: "🛡️" },
  { id: "claw",       name: "กรงเล็บ",      en: "Claw",        cat: "melee",  icon: "🐾" },
  { id: "bite",       name: "กัด",          en: "Bite",        cat: "melee",  icon: "🦷" },
  { id: "arrow",      name: "ยิงธนู",       en: "Arrow",       cat: "ranged", icon: "🏹" },
  { id: "knife",      name: "ขว้างมีด",     en: "Throw knife", cat: "ranged", icon: "🔪" },
  { id: "axe",        name: "ปาขวาน",      en: "Throw axe",   cat: "ranged", icon: "🪓" },
  { id: "throwsword", name: "ปาดาบ",       en: "Throw sword", cat: "ranged", icon: "⚔️" },
  { id: "spear",      name: "ปาหอก",       en: "Throw spear", cat: "ranged", icon: "🔱" },
  { id: "heal",       name: "รักษาบาดแผล",  en: "Cure wounds",  cat: "heal", icon: "💚", hint: "แตะที่เป้า หรือลากจากผู้ร่ายไปเป้า (มีลูกแสงไหลไปก่อน)" },
  { id: "massheal",   name: "รักษาหมู่",     en: "Mass heal",    cat: "heal", icon: "🌿", hint: "วงเวทรัศมี 3 ช่องรอบจุดที่แตะ/ปล่อย" },
  { id: "revive",     name: "ฟื้นคืนชีพ",    en: "Revivify",     cat: "heal", icon: "👼", hint: "ประตูสวรรค์เปิด วิญญาณกลับเข้าร่าง หัวใจเต้น แล้วคืนชีพพร้อมปีกแสงยักษ์" },
  { id: "divine",     name: "รักษาขั้นสูง",   en: "Greater heal", cat: "heal", icon: "✨", hint: "รักษาเลขเยอะ: แสงพุ่งเข้าหา สัญลักษณ์รักษายักษ์ ระเบิดแสงคู่แบบหัวใจเต้น (ตุ้บ-ตุ้บ)" },
  { id: "cleanse",    name: "ชำระล้าง",      en: "Restoration",  cat: "heal", icon: "💧", hint: "ล้างสภาพผิดปกติ: วงเวทศักดิ์สิทธิ์ เสาน้ำ 6 ต้น ลำแสงจากฟ้า ระเบิดชำระ + วงรุ้ง" },
].map((a) => ({ ...a, attack: true }));

const INVOKER = [
  { id: "coldsnap",       name: "Cold Snap",       orbs: "QQQ", radiusFt: 10 },
  { id: "ghostwalk",      name: "Ghost Walk",      orbs: "QQW", radiusFt: 10 },
  { id: "icewall",        name: "Ice Wall",        orbs: "QQE", radiusFt: 15, directional: true, hint: "รัศมี = ครึ่งความยาวกำแพง" },
  { id: "emp",            name: "E.M.P.",          orbs: "WWW", radiusFt: 20 },
  { id: "tornado",        name: "Tornado",         orbs: "WWQ", radiusFt: 10, directional: true, travelFt: 50, hint: "พายุวิ่งไปข้างหน้าตามทิศตามระยะที่กรอก" },
  { id: "alacrity",       name: "Alacrity",        orbs: "WWE", radiusFt: 5 },
  { id: "sunstrike",      name: "Sun Strike",      orbs: "EEE", radiusFt: 10 },
  { id: "forgespirit",    name: "Forge Spirit",    orbs: "EEQ", radiusFt: 5 },
  { id: "chaosmeteor",    name: "Chaos Meteor",    orbs: "EEW", radiusFt: 10, directional: true, persist: true, travelFt: 50, hint: "กลิ้งไปตามทิศตามระยะทางไฟที่กรอก (ลากเพื่อเลือกทิศ) ทิ้งทางไฟลุกไว้จนกว่าจะกดลบ" },
  { id: "deafeningblast", name: "Deafening Blast", orbs: "QWE", radiusFt: 30, directional: true, hint: "รัศมี = ความยาวคลื่นรูปกรวย" },
].map((s) => ({ ...s, cat: "spell" }));

export const SPELLS = [...ATTACKS, ...INVOKER];

export const ORB_COLORS = { Q: "#4fc3ff", W: "#c06bff", E: "#ff8a2a" };

const KEY = "invoker-fx-settings-v1";

export function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { s = {}; }
  return {
    spell: s.spell || "slash",
    mult: typeof s.mult === "number" ? s.mult : 1,
    angle: typeof s.angle === "number" ? s.angle : 0,
    radius: s.radius && typeof s.radius === "object" ? s.radius : {},
    travel: s.travel && typeof s.travel === "object" ? s.travel : {},
  };
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

// ระยะเคลื่อนที่ (ft) ของเวทที่เคลื่อนไปตามทิศ เช่น ทางไฟของ Chaos Meteor · ผู้ใช้กรอกเองได้
export function travelFor(settings, spellId) {
  const sp = SPELLS.find((x) => x.id === spellId);
  const v = (settings.travel || {})[spellId];
  return typeof v === "number" && v > 0 ? v : sp ? sp.travelFt || 0 : 0;
}

export function radiusFor(settings, spellId) {
  const sp = SPELLS.find((x) => x.id === spellId);
  const v = settings.radius[spellId];
  return typeof v === "number" && v > 0 ? v : sp ? sp.radiusFt : 10;
}
