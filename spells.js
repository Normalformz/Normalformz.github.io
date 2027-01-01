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

// แท็บอาวุธ (popover): เลือกอาวุธ → เลือกท่า · ท่าแต่ละท่าคือการโจมตีเดิมใน ATTACKS (ผูกด้วย weapon/act)
export const WEAPONS = [
  // อาวุธพื้นฐานระยะประชิด (Simple melee)
  { id: "club", g: "simple", name: "กระบอง", en: "Club", icon: "🏏", acts: [["ทุบ", "bludgeon"]] },
  { id: "dagger", g: "simple", name: "กริช", en: "Dagger", icon: "🔪", acts: [["แทง", "stab_knife"], ["ขว้าง", "knife"]] },
  { id: "greatclub", g: "simple", name: "กระบองใหญ่", en: "Greatclub", icon: "🪵", acts: [["ทุบ", "bludgeon"]] },
  { id: "handaxe", g: "simple", name: "ขวานมือ", en: "Handaxe", icon: "🪓", acts: [["สับ", "axechop"], ["ขว้าง", "axe"]] },
  { id: "javelin", g: "simple", name: "หอกซัด", en: "Javelin", icon: "🔱", acts: [["ขว้าง", "spear"], ["แทง", "stab_spear"]] },
  { id: "lighthammer", g: "simple", name: "ค้อนเล็ก", en: "Light Hammer", icon: "🔨", acts: [["ทุบ", "bludgeon"], ["ขว้าง", "hammerthrow"]] },
  { id: "mace", g: "simple", name: "ตะบอง", en: "Mace", icon: "⚙️", acts: [["ฟาด", "morningstar"]] },
  { id: "quarterstaff", g: "simple", name: "กระบองยาว", en: "Quarterstaff", icon: "🥢", acts: [["ควงฟาด", "quarterstaff"]] },
  { id: "sickle", g: "simple", name: "เคียว", en: "Sickle", icon: "🌙", acts: [["ฟัน", "slash"]] },
  { id: "spear", g: "simple", name: "หอก", en: "Spear", icon: "🔱", acts: [["แทง", "stab_spear"], ["ขว้าง", "spear"]] },
  // อาวุธสงครามระยะประชิด (Martial melee)
  { id: "battleaxe", g: "martial", name: "ขวานศึก", en: "Battleaxe", icon: "🪓", acts: [["สับ", "axechop"]] },
  { id: "flail", g: "martial", name: "ตะบองโซ่", en: "Flail", icon: "⛓️", acts: [["ฟาด", "morningstar"]] },
  { id: "glaive", g: "martial", name: "ง้าว", en: "Glaive", icon: "🗡️", acts: [["ฟัน", "slash"], ["แทง", "stab_spear"]] },
  { id: "greataxe", g: "martial", name: "ขวานใหญ่", en: "Greataxe", icon: "🪓", acts: [["สับ", "axechop"]] },
  { id: "greatsword", g: "martial", name: "ดาบใหญ่", en: "Greatsword", icon: "⚔️", acts: [["ฟัน", "slash"], ["แทง", "stab_sword"]] },
  { id: "halberd", g: "martial", name: "ง้าวขวาน", en: "Halberd", icon: "🪓", acts: [["สับ", "axechop"], ["แทง", "stab_spear"]] },
  { id: "lance", g: "martial", name: "ทวนทหารม้า", en: "Lance", icon: "🔱", acts: [["แทง", "stab_spear"]] },
  { id: "longsword", g: "martial", name: "ดาบยาว", en: "Longsword", icon: "🗡️", acts: [["ฟัน", "slash"], ["แทง", "stab_sword"], ["ขว้าง", "throwsword"]] },
  { id: "maul", g: "martial", name: "ค้อนใหญ่", en: "Maul", icon: "🔨", acts: [["ทุบ", "bludgeon"]] },
  { id: "morningstar", g: "martial", name: "ตะบองหนาม", en: "Morningstar", icon: "⚙️", acts: [["ฟาด", "morningstar"]] },
  { id: "pike", g: "martial", name: "ทวน", en: "Pike", icon: "🔱", acts: [["แทง", "stab_spear"]] },
  { id: "rapier", g: "martial", name: "ดาบเรเพียร์", en: "Rapier", icon: "🤺", acts: [["แทง", "stab_sword"]] },
  { id: "scimitar", g: "martial", name: "ดาบโค้ง", en: "Scimitar", icon: "🗡️", acts: [["ฟัน", "slash"]] },
  { id: "shortsword", g: "martial", name: "ดาบสั้น", en: "Shortsword", icon: "🗡️", acts: [["แทง", "stab_sword"], ["ฟัน", "slash"]] },
  { id: "trident", g: "martial", name: "สามง่าม", en: "Trident", icon: "🔱", acts: [["แทง", "stab_spear"], ["ขว้าง", "spear"]] },
  { id: "warpick", g: "martial", name: "ค้อนจอบ", en: "War Pick", icon: "⛏️", acts: [["ทุบ", "bludgeon"]] },
  { id: "warhammer", g: "martial", name: "ค้อนศึก", en: "Warhammer", icon: "🔨", acts: [["ทุบ", "bludgeon"]] },
  // ระยะไกล (Ranged)
  { id: "dart", g: "ranged", name: "ลูกดอก", en: "Dart", icon: "🎯", acts: [["ขว้าง", "knife"]] },
  { id: "sling", g: "ranged", name: "สลิง", en: "Sling", icon: "🪨", acts: [["ยิง", "slingshot"]] },
  { id: "blowgun", g: "ranged", name: "ท่อเป่าลูกดอก", en: "Blowgun", icon: "🎋", acts: [["เป่า", "blowdart"]] },
  { id: "net", g: "ranged", name: "ตาข่าย", en: "Net", icon: "🕸️", acts: [["เหวี่ยง", "netthrow"]] },
  { id: "shortbow", g: "ranged", name: "ธนูสั้น", en: "Shortbow", icon: "🏹", acts: [["ยิง", "arrow"]] },
  { id: "longbow", g: "ranged", name: "ธนูยาว", en: "Longbow", icon: "🏹", acts: [["ยิง", "arrow"]] },
  { id: "lightxbow", g: "ranged", name: "หน้าไม้เบา", en: "Light Crossbow", icon: "🏹", acts: [["ยิง", "arrow"]] },
  { id: "handxbow", g: "ranged", name: "หน้าไม้มือ", en: "Hand Crossbow", icon: "🏹", acts: [["ยิง", "arrow"]] },
  { id: "heavyxbow", g: "ranged", name: "หน้าไม้หนัก", en: "Heavy Crossbow", icon: "🏹", acts: [["ยิง", "arrow"]] },
  { id: "pistol", g: "ranged", name: "ปืนพก", en: "Pistol", icon: "🔫", acts: [["ยิง", "gunshot"]] },
  { id: "musket", g: "ranged", name: "ปืนคาบศิลา", en: "Musket", icon: "🔫", acts: [["ยิง", "gunshot"]] },
  // คู่มือ DM (DMG): ปืนยุคหลัง / ระเบิด
  { id: "revolver", g: "dmg", name: "ปืนลูกโม่", en: "Revolver", icon: "🔫", acts: [["ยิง", "gunshot"]] },
  { id: "huntingrifle", g: "dmg", name: "ไรเฟิลล่าสัตว์", en: "Hunting Rifle", icon: "🔫", acts: [["ยิง", "gunshot"]] },
  { id: "shotgun", g: "dmg", name: "ปืนลูกซอง", en: "Shotgun", icon: "🔫", acts: [["ยิง", "gunshot"]] },
  { id: "laserpistol", g: "dmg", name: "ปืนพกเลเซอร์", en: "Laser Pistol", icon: "🔫", acts: [["ยิง", "laser"]] },
  { id: "laserrifle", g: "dmg", name: "ไรเฟิลเลเซอร์", en: "Laser Rifle", icon: "🔫", acts: [["ยิง", "laser"]] },
  { id: "grenade", g: "dmg", name: "ระเบิดมือ", en: "Grenade", icon: "💣", acts: [["ขว้าง", "explosive"]] },
  { id: "bomb", g: "dmg", name: "ระเบิดลูกกลม", en: "Bomb", icon: "💣", acts: [["ขว้าง", "explosive"]] },
  { id: "dynamite", g: "dmg", name: "ไดนาไมต์", en: "Dynamite", icon: "🧨", acts: [["ขว้าง", "explosive"]] },
  // อื่น ๆ (โล่ / อาวุธธรรมชาติ)
  { id: "shield", g: "other", name: "โล่", en: "Shield", icon: "🛡️", acts: [["กระแทก", "shieldbash"]] },
  { id: "claw", g: "other", name: "กรงเล็บ", en: "Claw", icon: "🐾", acts: [["ข่วน", "claw"]] },
  { id: "bite", g: "other", name: "เขี้ยว", en: "Bite", icon: "🦷", acts: [["กัด", "bite"]] },
];
export const WEAPON_GROUPS = [["simple", "พื้นฐาน (ประชิด)"], ["martial", "สงคราม (ประชิด)"], ["ranged", "ระยะไกล"], ["dmg", "ปืน / ระเบิด (คู่มือ DM)"], ["other", "โล่ / ธรรมชาติ"]];
export const MENU_TABS = [{ id: "weapon", name: "อาวุธ" }, { id: "heal", name: "ฟื้นฟู" }, { id: "spell", name: "เวท Invoker" }];
export const tabOf = (sp) => (sp.cat === "melee" || sp.cat === "ranged" ? "weapon" : sp.cat);

// การโจมตี: ลากจากผู้โจมตีไปเป้า (แตะเฉยๆ = เกิดที่จุดที่แตะ) · ขนาดอิงช่อง grid × ตัวคูณ
const ATTACKS = [
  { id: "slash",      name: "ฟันดาบ",      en: "Slash",       cat: "melee",  icon: "🗡️", weapon: "sword", act: "ฟัน" },
  { id: "stab_spear", name: "แทงหอก",      en: "Spear thrust", cat: "melee", icon: "🔱", weapon: "spear", act: "แทง" },
  { id: "stab_sword", name: "แทงดาบ",      en: "Sword thrust", cat: "melee", icon: "🤺", weapon: "sword", act: "แทง" },
  { id: "stab_knife", name: "แทงมีด",      en: "Dagger stab",  cat: "melee", icon: "🔪", weapon: "knife", act: "แทง" },
  { id: "bludgeon",   name: "ทุบ / ค้อน",   en: "Bludgeon",    cat: "melee",  icon: "🔨", weapon: "hammer", act: "ทุบ" },
  { id: "axechop",    name: "สับขวาน",     en: "Axe chop",    cat: "melee",  icon: "🪓", weapon: "axe", act: "สับ" },
  { id: "morningstar", name: "ตะบองหนาม",  en: "Morningstar", cat: "melee", icon: "⚙️", weapon: "mstar", act: "ฟาด" },
  { id: "quarterstaff", name: "กระบองยาว",  en: "Quarterstaff", cat: "melee", icon: "🥢", weapon: "staff", act: "ควงฟาด" },
  { id: "shieldbash", name: "กระแทกโล่",   en: "Shield bash", cat: "melee",  icon: "🛡️", weapon: "shield", act: "กระแทก" },
  { id: "claw",       name: "กรงเล็บ",      en: "Claw",        cat: "melee",  icon: "🐾", weapon: "claw", act: "ข่วน" },
  { id: "bite",       name: "กัด",          en: "Bite",        cat: "melee",  icon: "🦷", weapon: "bite", act: "กัด" },
  { id: "arrow",      name: "ยิงธนู",       en: "Arrow",       cat: "ranged", icon: "🏹", weapon: "bow", act: "ยิง" },
  { id: "knife",      name: "ขว้างมีด",     en: "Throw knife", cat: "ranged", icon: "🔪", weapon: "knife", act: "ขว้าง" },
  { id: "axe",        name: "ปาขวาน",      en: "Throw axe",   cat: "ranged", icon: "🪓", weapon: "axe", act: "ขว้าง" },
  { id: "throwsword", name: "ปาดาบ",       en: "Throw sword", cat: "ranged", icon: "⚔️", weapon: "sword", act: "ขว้าง" },
  { id: "spear",      name: "ปาหอก",       en: "Throw spear", cat: "ranged", icon: "🔱", weapon: "spear", act: "ขว้าง" },
  { id: "gunshot",    name: "ยิงปืน",       en: "Gunshot",     cat: "ranged", icon: "🔫", weapon: "pistol", act: "ยิง" },
  { id: "slingshot",  name: "ยิงสลิง",      en: "Sling shot",  cat: "ranged", icon: "🪨" },
  { id: "blowdart",   name: "เป่าลูกดอก",    en: "Blowgun dart", cat: "ranged", icon: "🎋" },
  { id: "hammerthrow", name: "ขว้างค้อน",    en: "Throw hammer", cat: "ranged", icon: "🔨" },
  { id: "netthrow",   name: "เหวี่ยงตาข่าย",  en: "Throw net",   cat: "ranged", icon: "🕸️" },
  { id: "laser",      name: "ยิงเลเซอร์",     en: "Laser",       cat: "ranged", icon: "🔫" },
  { id: "explosive",  name: "ขว้างระเบิด",    en: "Explosive",   cat: "ranged", icon: "💣" },
  { id: "heal",       name: "รักษาบาดแผล",  en: "Cure wounds",  cat: "heal", icon: "💚", hint: "แตะที่เป้า หรือลากจากผู้ร่ายไปเป้า (มีลูกแสงไหลไปก่อน)" },
  { id: "massheal",   name: "รักษาหมู่",     en: "Mass heal",    cat: "heal", icon: "🌿", hint: "วงเวทรัศมี 3 ช่องรอบจุดที่แตะ/ปล่อย" },
  { id: "revive",     name: "ฟื้นคืนชีพ",    en: "Revivify",     cat: "heal", icon: "👼", hint: "ประตูสวรรค์เปิด วิญญาณกลับเข้าร่าง หัวใจเต้น แล้วคืนชีพพร้อมปีกแสงยักษ์" },
  { id: "divine",     name: "รักษาขั้นสูง",   en: "Greater heal", cat: "heal", icon: "✨", hint: "รักษาเลขเยอะ: แสงพุ่งเข้าหา สัญลักษณ์รักษายักษ์ ระเบิดแสงคู่แบบหัวใจเต้น (ตุ้บ-ตุ้บ)" },
  { id: "cleanse",    name: "ชำระล้าง",      en: "Restoration",  cat: "heal", icon: "💧", hint: "ล้างสภาพผิดปกติ: วงเวทศักดิ์สิทธิ์ เสาน้ำ 6 ต้น ลำแสงจากฟ้า ระเบิดชำระ + วงรุ้ง" },
].map((a) => ({ ...a, attack: true }));

const INVOKER = [
  { id: "coldsnap",       name: "Cold Snap",       orbs: "QQQ", radiusFt: 10, fromCaster: true, hint: "ลากจากตัวผู้ร่ายไปหาเป้า (ลูกศรน้ำแข็งยิงขึ้นฟ้าแล้วดิ่งลงใส่เป้า) · แตะเฉย ๆ = ร่ายตรงนั้น" },
  { id: "ghostwalk",      name: "Ghost Walk",      orbs: "QQW", radiusFt: 10 },
  { id: "icewall",        name: "Ice Wall",        orbs: "QQE", radiusFt: 15, directional: true, hint: "รัศมี = ครึ่งความยาวกำแพง" },
  { id: "emp",            name: "E.M.P.",          orbs: "WWW", radiusFt: 20, fromCaster: true, hint: "ลากจากตัวผู้ร่ายไปจุดที่จะให้ระเบิด (ลูกพลังจะออกจากผู้ร่าย) · แตะเฉย ๆ = ระเบิดตรงนั้น" },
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
    weapon: typeof s.weapon === "string" ? s.weapon : "longsword",
    slots: Array.isArray(s.slots) && s.slots.length === 2 ? s.slots : null,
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
