// Flicker Lights · ค่าที่ใช้ร่วมกันระหว่างแผงและ background
export const ID = "th.lights";
export const META = `${ID}/light`;        // metadata บนจุดแสง (scene item): { style, color, ft, bright, reveal, glow }
export const TOOL = `${ID}/tool`;
export const MODE = `${ID}/place`;
export const PENDING = "th-lights-pending"; // localStorage: ค่าที่จะใช้ตอนวางแสงดวงถัดไป
export const STYLES = {
  torch:  { name: "คบเพลิง/กองไฟ", icon: "🔥", color: "#ff9636", ft: 20 },
  candle: { name: "เทียน",          icon: "🕯️", color: "#ffc66e", ft: 10 },
  broken: { name: "หลอดไฟเสีย",     icon: "💡", color: "#e6f0ff", ft: 25 },
  magic:  { name: "แสงเวทมนตร์",    icon: "✨", color: "#b56bff", ft: 20 },
  window: { name: "แสงจากหน้าต่าง", icon: "🪟", color: "#dfe9ff", ft: 25 },
};
export const defaults = (style = "torch") => ({ style, color: STYLES[style].color, ft: STYLES[style].ft, bright: 1, sight: true, glow: false, dir: 0, cone: 80, win: 0.8 });

// ---------- การกระพริบ: คำนวณจากเวลาจริง + seed ของแต่ละดวง (ทุกเครื่องเห็นใกล้เคียงกัน ไม่ต้องส่งข้อมูล) ----------
const h1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };   // value noise 0..1
export function seedOf(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 10000) / 10; }
// คืนค่า 0..~1.1 = ความสว่างตอนนี้
export function flicker(style, t, s) {
  if (style === "torch") {
    let v = 0.6 + 0.26 * vn(t * 4.1 + s) + 0.16 * vn(t * 12.7 + s * 2);
    if (vn(t * 0.8 + s * 3) > 0.8) v -= 0.22 * vn(t * 9 + s);            // วูบเป็นช่วง ๆ
    return v;
  }
  if (style === "candle") {
    let v = 0.82 + 0.1 * vn(t * 2.3 + s) + 0.08 * vn(t * 8.9 + s * 2);
    if (vn(t * 0.45 + s * 5) > 0.88) v -= 0.3 * vn(t * 18 + s);          // เปลวเทียนสะดุด
    return v;
  }
  if (style === "broken") {
    const w = Math.floor(t / 2.2), r = h1(w * 7.3 + s), u = (t / 2.2) - w;
    if (r < 0.5) return 0.97 + 0.03 * vn(t * 40 + s);                    // ติดปกติ (สั่นนิด ๆ)
    if (r < 0.82) { const b = Math.floor(t / 0.07); return h1(b * 3.1 + s) > 0.42 ? 1 : 0.06; }   // กระตุกถี่ ๆ
    if (r < 0.93) return u > 0.55 && h1(Math.floor(t / 0.09) + s) > 0.5 ? 1 : 0.04;              // ดับแล้วพยายามติด
    return u < 0.12 ? 1 : 0.04;                                            // ดับไปช่วงหนึ่ง
  }
  if (style === "window") return 0.82 + 0.1 * vn(t * 0.25 + s) + 0.08 * vn(t * 1.6 + s * 2);   // แสงนอกหน้าต่าง: นิ่ง ๆ มีเมฆผ่านช้า ๆ
  // magic: เต้นเป็นจังหวะแปลก ๆ
  return 0.72 + 0.18 * Math.sin(t * 2.1 + s) + 0.08 * Math.sin(t * 7.7 + s * 3) + 0.07 * vn(t * 5 + s);
}

// ค่าความสว่าง → ขนาดแสงจริง / ขนาดและความเข้มของวงเรือง
export const RINGS = Array.from({ length: 10 }, (_, i) => 1 - i * 0.09);                 // 1 → 0.19
export const RING_A = RINGS.map((k, i) => 0.035 + 0.022 * i);                            // ข้างนอกจาง ข้างในเข้ม
export const lightK = (style, v) => (style === "broken" ? v : style === "window" ? v : 0.3 + 0.7 * v);   // v1.6: กระพริบแรงขึ้น (รัศมีขยับ ~ 65–100%)
// ขอบแสงฟุ้ง/คมสลับกัน + ต้นแสงส่ายเล็กน้อย (เปลวไฟพริ้ว) · คืน { falloff, dx, dy } (dx,dy เป็นสัดส่วนของ 1 ช่อง)
export function waver(style, t, s) {
  const w = (f, p) => Math.sin(t * f + s * p);
  const amp = { torch: 0.09, candle: 0.05, broken: 0, magic: 0.06, window: 0 }[style] ?? 0.06;
  const dx = amp * (0.6 * w(5.3, 1.7) + 0.4 * w(11.9, 4.1)), dy = amp * (0.6 * w(4.7, 2.9) + 0.4 * w(13.1, 0.7));
  const falloff = style === "window" ? 2.6 : style === "broken" ? 0.6 : 1 + 0.6 * (0.5 + 0.5 * w(7.3, 3.3)) * (0.5 + 0.5 * w(2.1, 5.9));
  // หน้าต่าง: ลำแสงส่ายช้า ๆ (เหมือนกิ่งไม้/ผ้าม่านไหว) ±7° + เลื่อนนิด ๆ
  const drot = style === "window" ? 5 * Math.sin(t * 0.35 + s) + 2 * Math.sin(t * 0.83 + s * 2.3) : 0;
  const wdx = style === "window" ? 0.06 * Math.sin(t * 0.27 + s * 1.3) : 0;
  return { falloff, dx: dx + wdx, dy, drot };
}
export const ringScale = (style, v) => (style === "broken" ? 0.92 + 0.08 * v : 0.85 + 0.17 * v);
export const ringAlpha = (i, v) => Math.min(0.6, RING_A[i] * Math.pow(Math.max(0, v), 1.4) * 1.2);
