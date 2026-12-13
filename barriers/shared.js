// Barriers · สิ่งกีดขวางที่กันการเดินแต่ไม่บังการมองเห็น (ไม่ใช่ Wall ของ Dynamic Fog จึงไม่มีเงา)
export const ID = "th.barriers";
export const META = `${ID}/b`;          // metadata บนไอเท็มเส้น/รูป: { kind }
export const ON = `${ID}/on`;           // scene metadata: false = ปิดการกันชั่วคราว
export const SHOW = `${ID}/show`;       // scene metadata: true = ผู้เล่นเห็นเส้น
export const TOOL = `${ID}/tool`;
export const MODES = { line: `${ID}/line`, rect: `${ID}/rect`, circle: `${ID}/circle`, poly: `${ID}/poly`, free: `${ID}/free` };
export const isBarrier = (i) => !!(i.metadata && i.metadata[META]) && i.type === "CURVE";
export const isClosed = (b) => !!(b.style && b.style.closed);
// จุดของเส้นในพิกัดฉาก (คิด position / rotation / scale ของไอเท็ม)
export function worldPts(b) {
  const r = ((b.rotation || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const sx = (b.scale && b.scale.x) || 1, sy = (b.scale && b.scale.y) || 1;
  return (b.points || []).map((p) => { const x = p.x * sx, y = p.y * sy; return { x: b.position.x + x * c - y * s, y: b.position.y + x * s + y * c }; });
}
export function segs(b) {
  const p = worldPts(b), out = [];
  for (let i = 0; i + 1 < p.length; i++) out.push([p[i], p[i + 1]]);
  if (isClosed(b) && p.length > 2) out.push([p[p.length - 1], p[0]]);
  return out;
}
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const onSeg = (p, a, b) => Math.min(a.x, b.x) - 1e-6 <= p.x && p.x <= Math.max(a.x, b.x) + 1e-6 && Math.min(a.y, b.y) - 1e-6 <= p.y && p.y <= Math.max(a.y, b.y) + 1e-6;
export function hit(p1, p2, q1, q2) {
  const d1 = cross(q1, q2, p1), d2 = cross(q1, q2, p2), d3 = cross(p1, p2, q1), d4 = cross(p1, p2, q2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (Math.abs(d1) < 1e-9 && onSeg(p1, q1, q2)) return true;
  if (Math.abs(d2) < 1e-9 && onSeg(p2, q1, q2)) return true;
  if (Math.abs(d3) < 1e-9 && onSeg(q1, p1, p2)) return true;
  if (Math.abs(d4) < 1e-9 && onSeg(q2, p1, p2)) return true;
  return false;
}
// ทางเดินตรงจาก a ไป b ตัดเส้นสิ่งกีดขวางเส้นใดไหม
export const crosses = (a, b, all) => all.some(([q1, q2]) => hit(a, b, q1, q2));
