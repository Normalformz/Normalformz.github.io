// Disasters · ภัยพิบัติ (ภาพ + เสียง) ทั้งแผนที่ หรือในโซนที่ GM วาด · ทุกคนเห็นพร้อมกัน
export const ID = "th.disasters";
export const STATE = `${ID}/state`;     // scene metadata: { list: [effect] }
export const TOOL = `${ID}/tool`;
export const MODES = { poly: `${ID}/poly`, rect: `${ID}/rect`, circle: `${ID}/circle` };
export const OVERLAY = `${ID}/overlay`;
export const AUDIO = `${ID}/audio`;
export const PENDING_KEY = "th-disasters-pending"; // localStorage (แผงกับ background อยู่ origin เดียวกัน)
// ชนิดที่มีทิศ (ลม/น้ำไหล)
export const FLOWS = new Set(["storm", "flood", "cloud", "sand", "fog", "snow", "hail", "blood", "sakura", "leaves"]);
// effect: { id, type, zone: null | { pts:[{x,y}] }, level 1–3, dir (องศา, 0 = ขวา), seed, t0 (ms), dur (วินาที, 0 = จนกว่าจะหยุด) }
export const TYPES = {
  fire:  { name: "ไฟไหม้",      icon: "🔥", dur: 0 },
  quake: { name: "แผ่นดินไหว",   icon: "🫨", dur: 8 },
  storm: { name: "ลมแรง / พายุ", icon: "⛈️", dur: 0 },
  flood: { name: "น้ำท่วม",      icon: "🌊", dur: 0 },
  rocks: { name: "ถ้ำถล่ม หินตก", icon: "🪨", dur: 8 },
  cloud: { name: "เมฆ",         icon: "☁️", dur: 0 },
  sand:  { name: "พายุทราย",    icon: "🏜️", dur: 0 },
  fog:   { name: "หมอก",        icon: "🌫️", dur: 0 },
  miasma:{ name: "ไอสีม่วง",     icon: "🟣", dur: 0 },
  volcano:{ name: "ภูเขาไฟระเบิด", icon: "🌋", dur: 0 },
  heat:  { name: "ไอร้อน",       icon: "♨️", dur: 0 },
  firefly:{ name: "หิ่งห้อย",     icon: "✨", dur: 0 },
  snow:  { name: "พายุหิมะ",     icon: "❄️", dur: 0 },
  hail:  { name: "ลูกเห็บ",       icon: "🧊", dur: 0 },
  meteor:{ name: "ฝนดาวตก",      icon: "☄️", dur: 0 },
  tornado:{ name: "ทอร์นาโด",    icon: "🌪️", dur: 0 },
  gas:   { name: "แก๊สพิษ",       icon: "☣️", dur: 0 },
  blood: { name: "ฝนเลือด",      icon: "🩸", dur: 0 },
  aurora:{ name: "แสงเหนือ",     icon: "🌌", dur: 0 },
  sakura:{ name: "ซากุระร่วง",    icon: "🌸", dur: 0 },
  leaves:{ name: "ใบไม้ร่วง",     icon: "🍂", dur: 0 },
};
export const uid = () => Math.random().toString(36).slice(2, 10);
export async function getList(OBR) { const m = await OBR.scene.getMetadata(); return ((m[STATE] || {}).list || []).slice(); }
export async function setList(OBR, list) { await OBR.scene.setMetadata({ [STATE]: { list } }); }
export const alive = (e, now = Date.now()) => !e.dur || now - e.t0 < e.dur * 1000;
// สุ่มแบบกำหนดค่าเริ่มได้ (ทุกเครื่องได้รอยแตก/ฟ้าผ่าเหมือนกัน)
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function inPoly(p, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
export const SOUND = `${ID}/sound`;      // scene metadata: { on: true|false, vol: 0–1 } ควบคุมเสียงของทุกคน (GM เท่านั้น)
