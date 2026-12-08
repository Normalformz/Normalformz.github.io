// ค่าที่ใช้ร่วมกันของ Area FX (พื้นที่ค้าง)
export const AX = "th.area-fx";
export const TOOL_ID = `${AX}/tool`;
export const MODE_ID = `${AX}/place`;
export const ZONES_KEY = `${AX}/zones`;       // (รุ่นเก่า) เคยเก็บใน metadata ของฉาก · ตอนนี้ย้ายไปเป็นไอเทม
export const ZONE_META = `${AX}/zone`;        // metadata ของไอเทมพื้นที่: { type, shape, cells?, cols?, rows? }
export const OVERLAY = `${AX}/overlay`;
export const SEL_KEY = `${AX}/selected-v1`;   // ชนิดที่เลือกไว้ (เก็บในเครื่อง)

export const ZONES = [
  { id: "zone_fire",  name: "พื้นที่ไฟไหม้", en: "Burning ground", icon: "🔥", color: "#ff7a1a", tint: true },
  { id: "zone_ritual", name: "ไฟพิธีกรรม",  en: "Ritual fire",    icon: "🕯️", color: "#ffb020", tint: true },
  { id: "zone_ice",   name: "พื้นน้ำแข็ง",   en: "Ice field",      icon: "🧊", color: "#7fd8ff" },
  { id: "zone_shock", name: "ไฟฟ้าช็อต",    en: "Shock field",    icon: "⚡", color: "#a07bff" },
  { id: "zone_dark",  name: "ไอดำพลังมืด",   en: "Dark miasma",    icon: "🌑", color: "#b04ae0" },
  { id: "zone_smoke", name: "ควันไฟ",       en: "Smoke cloud",    icon: "💨", color: "#9a9a9e" },
];

export function zonesFromMeta(m) {
  const z = m && m[ZONES_KEY];
  return z && typeof z === "object" ? z : {};
}
export async function getZones(OBR) {
  try { return zonesFromMeta(await OBR.scene.getMetadata()); } catch { return {}; }
}
export async function setZones(OBR, zones) {
  await OBR.scene.setMetadata({ [ZONES_KEY]: zones });
}
export function loadSel() {
  try { const v = localStorage.getItem(SEL_KEY); return ZONES.some((z) => z.id === v) ? v : ZONES[0].id; } catch { return ZONES[0].id; }
}
export function saveSel(v) { try { localStorage.setItem(SEL_KEY, v); } catch { /* ignore */ } }
const SHAPE_KEY = `${AX}/shape-v1`;          // "circle" | "rect" | "block"
export function loadShape() { try { const v = localStorage.getItem(SHAPE_KEY); return v === "block" || v === "rect" ? v : "circle"; } catch { return "circle"; } }
export function saveShape(v) { try { localStorage.setItem(SHAPE_KEY, v); } catch { /* ignore */ } }
export const MAX_CELLS = 300;
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// พื้นที่ = ไอเทมรูปทรงในฉาก (ย้าย/ปรับขนาด/ลบ/Undo ได้ด้วยเครื่องมือปกติของ Owlbear)
export const isZoneItem = (it) => !!(it && it.metadata && it.metadata[ZONE_META]);
export async function getZoneItems(OBR) {
  try { return await OBR.scene.items.getItems(isZoneItem); } catch { return []; }
}

// สีไฟ (ใช้กับไฟไหม้/ไฟพิธีกรรม) · เลือกแยกตามชนิด เก็บในเครื่อง
export const FIRE_COLORS = [
  { hex: "#ff7a1a", name: "ส้ม" }, { hex: "#ffb020", name: "ทอง" }, { hex: "#e8241a", name: "แดง" },
  { hex: "#2f9bff", name: "ฟ้า" }, { hex: "#38e070", name: "เขียว" }, { hex: "#a050ff", name: "ม่วง" },
  { hex: "#ff4fb0", name: "ชมพู" }, { hex: "#e8f4ff", name: "ขาว" },
];
const TINT_KEY = `${AX}/tint-v1`;
const okHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export function loadTint(type) {
  const z = ZONES.find((x) => x.id === type);
  try { const all = JSON.parse(localStorage.getItem(TINT_KEY) || "{}"); if (okHex(all[type])) return all[type]; } catch { /* ignore */ }
  return z ? z.color : "#ff7a1a";
}
export function saveTint(type, hex) {
  if (!okHex(hex)) return;
  try { const all = JSON.parse(localStorage.getItem(TINT_KEY) || "{}"); all[type] = hex; localStorage.setItem(TINT_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}
export const zoneTint = (meta) => (meta && okHex(meta.color) ? meta.color : null);
