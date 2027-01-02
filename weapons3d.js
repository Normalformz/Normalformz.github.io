// โมเดลอาวุธ 3D ตามลิสต์อาวุธ D&D (Attack FX) · หน่วย 1 = 1 ช่อง grid
// ทุกชิ้น: ปลาย/หัวอาวุธชี้ +x · ช่วงจับอยู่ฝั่ง -x · ด้ามอยู่บนแกน x · ด้านแบนของใบอยู่ในระนาบ xy (หน้าใบชี้ +z)
// โทนเดียวกับอาวุธเดิม: เหล็กเงา + ทองเหลือง/ทอง + หนัง + อัญมณีเรืองแสงเล็กน้อย
// ใช้: import { WEAPON_MODELS } from "./weapons3d.js?v=2.40.0" · WEAPON_MODELS[id](fx) → THREE.Group (fx ต้องมี fx.track(x) คืน x)
import * as THREE from "three";

const TAU = Math.PI * 2;
const metal = (fx, color = 0xd6dde8, rough = 0.3) => fx.track(new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: rough, emissive: 0x1c2430, emissiveIntensity: 0.35, transparent: true }));
const mat = (fx, color, rough = 0.8) => fx.track(new THREE.MeshStandardMaterial({ color, roughness: rough, transparent: true }));
const glow = (fx, color) => fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }));
const brass = (fx) => { const m = metal(fx, 0xc9973d, 0.35); m.emissive.set(0x3a2400); return m; };
const cylX = (fx, r, len, seg = 10, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, len, seg); g.rotateZ(-Math.PI / 2); return fx.track(g); };   // r = ฝั่ง -x, r2 = ฝั่ง +x
const coneX = (fx, r, len, seg = 8) => { const g = new THREE.ConeGeometry(r, len, seg); g.rotateZ(-Math.PI / 2); return fx.track(g); };
const box = (fx, w, h, d) => fx.track(new THREE.BoxGeometry(w, h, d));
const at = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
function flat(fx, pts, depth, m, bevel = 0.004) {            // รูปแบน (ใบมีด/ใบขวาน) จากจุด [x,y] ในระนาบ xy
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 12 });
  geo.translate(0, 0, -depth / 2);
  const o = new THREE.Mesh(fx.track(geo), m); o.userData.blade = depth; return o;
}
const gem = (fx, color, s, x, y = 0, z = 0) => at(fx.track(new THREE.OctahedronGeometry(s)), glow(fx, color), x, y, z);
const sphere = (fx, r, m, x, y = 0, z = 0) => at(fx.track(new THREE.SphereGeometry(r, 14, 10)), m, x, y, z);
const ring = (fx, r, t, m, x) => { const o = new THREE.Mesh(fx.track(new THREE.TorusGeometry(r, t, 6, 18)), m); o.rotation.y = Math.PI / 2; o.position.x = x; return o; };
// ด้ามไม้ + ช่วงจับพันหนัง + ปลอก · จาก x0 ถึง x1
function haft(fx, g, x0, x1, r, { grip = 0.22, wood = 0x6b4426, bands = [] } = {}) {
  g.add(at(cylX(fx, r, x1 - x0), mat(fx, wood, 0.75), (x0 + x1) / 2));
  if (grip) g.add(at(cylX(fx, r * 1.18, grip), mat(fx, 0x2b1c14, 0.95), x0 + grip / 2 + 0.03));
  const b = brass(fx); for (const x of bands) g.add(at(cylX(fx, r * 1.3, 0.025), b, x));
}
// ด้ามดาบ: การ์ดขวาง + ด้ามจับ + ปุ่มท้าย · การ์ดอยู่ที่ x = gx
function hilt(fx, g, gx, { guard = 0.2, grip = 0.17, pommel = 0.032, col = 0x2a1d16, gemColor = 0x3fb8ff } = {}) {
  const b = brass(fx);
  g.add(at(box(fx, 0.035, guard, 0.035), b, gx));
  for (const s of [1, -1]) g.add(sphere(fx, 0.022, b, gx, s * guard / 2));
  g.add(at(cylX(fx, 0.02, grip), mat(fx, col, 0.95), gx - grip / 2 - 0.015));
  g.add(sphere(fx, pommel, b, gx - grip - 0.04));
  if (gemColor) g.add(gem(fx, gemColor, 0.02, gx, 0, 0.022));
}
// ใบดาบตรงเรียว (ยาว len จาก x0) + ร่องกลาง
function straightBlade(fx, g, x0, len, w, { tip = 0.12, steel = 0xdde6f2, fuller = true } = {}) {
  const x1 = x0 + len;
  g.add(flat(fx, [[x0, w], [x1 - tip, w * 0.8], [x1 - tip * 0.4, w * 0.5, x1, 0], [x1 - tip * 0.4, -w * 0.5, x1 - tip, -w * 0.8], [x0, -w]], 0.012, metal(fx, steel)));
  if (fuller) { const d = metal(fx, 0x8f9aa8); for (const z of [0.0075, -0.0075]) g.add(at(box(fx, len * 0.7, w * 0.28, 0.002), d, x0 + len * 0.38, 0, z)); }
}

const RAW = {
  // ---------------- อาวุธพื้นฐาน ----------------
  club(fx) {                                  // กระบอง: ไม้ดำแกะสลักเรียวไปหาหัว · ร่องอักขระดินเรืองแสงพันเกลียว · ปลอกทอง 3 วง
    const g = new THREE.Group();                // หัวฝังคริสตัลอำพันแหลมรอบ + คริสตัลใหญ่ที่ปลาย + เศษหินลอยวน
    const wood = mat(fx, 0x3b2418, 0.55), gold = brass(fx), amber = glow(fx, 0xffa93a), core = glow(fx, 0xffe0a0);
    g.add(at(cylX(fx, 0.028, 0.8, 12, 0.075), wood, 0.06));
    g.add(at(cylX(fx, 0.034, 0.2), mat(fx, 0x1e130c, 0.95), -0.24));
    g.add(sphere(fx, 0.04, gold, -0.36));
    for (const [x, r] of [[-0.13, 0.036], [0.12, 0.05], [0.4, 0.077]]) g.add(ring(fx, r, 0.009, gold, x));
    const helix = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const k = i / 23, x = -0.1 + k * 0.52, r = 0.034 + k * 0.042; return new THREE.Vector3(x, Math.cos(k * 14) * r, Math.sin(k * 14) * r); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(helix, 80, 0.006, 5, false)), amber));
    for (let i = 0; i < 9; i++) {                // คริสตัลอำพันโผล่จากหัว
      const a = (i / 9) * TAU + (i % 2) * 0.3, x = 0.3 + (i % 3) * 0.04;
      const c = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(1, 0)), i % 3 ? amber : core);
      c.scale.set(0.022, 0.07 + (i % 3) * 0.015, 0.022);
      const d = new THREE.Vector3(0.3, Math.cos(a), Math.sin(a)).normalize();
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); c.position.set(x, Math.cos(a) * 0.065, Math.sin(a) * 0.065); g.add(c);
    }
    const tip = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(1, 0)), core); tip.scale.set(0.1, 0.045, 0.045); tip.position.x = 0.5; g.add(tip);
    const rock = mat(fx, 0x6b5340, 0.9);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const m = at(fx.track(new THREE.DodecahedronGeometry(0.018, 0)), rock, 0.36, Math.cos(a) * 0.13, Math.sin(a) * 0.13); m.rotation.set(a, a * 2, 0); g.add(m); }
    return g;
  },
  dagger(fx) {                                // กริชเงามืด: ใบคดแบบกริชเหล็กดำ ขอบคมเรืองม่วง ร่องกลางมีอักขระ
    const g = new THREE.Group();                // การ์ดเป็นพระจันทร์เสี้ยวทองหงายมีเขี้ยว · ด้ามพันหนังดำคาดม่วง · ปุ่มท้ายเป็นวงเสี้ยวโอบลูกแก้วม่วงลอย
    const dark = metal(fx, 0x3a3550, 0.22), gold = brass(fx), edge = glow(fx, 0xd9a6ff), orb = glow(fx, 0xb86bff);
    gold.color.set(0xd8b04a);
    const bl = [[0, 0.03], [0.06, 0.045, 0.11, 0.03], [0.16, 0.012, 0.21, 0.03], [0.27, 0.042, 0.33, 0.02], [0.38, 0.006, 0.42, 0],
      [0.37, -0.016, 0.31, -0.018], [0.25, -0.02, 0.19, -0.032], [0.13, -0.044, 0.07, -0.026], [0.03, -0.02, 0, -0.03]];
    g.add(flat(fx, bl, 0.01, dark, 0.003));
    // ขอบคมเรืองแสง (ตามขอบบน-ล่าง)
    const up = new THREE.CatmullRomCurve3([[0.01, 0.031], [0.08, 0.042], [0.13, 0.025], [0.2, 0.026], [0.28, 0.04], [0.35, 0.017], [0.42, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const dn = new THREE.CatmullRomCurve3([[0.01, -0.03], [0.07, -0.027], [0.14, -0.042], [0.2, -0.03], [0.27, -0.02], [0.33, -0.017], [0.42, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    for (const c of [up, dn]) g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(c, 40, 0.0035, 4, false)), edge));
    for (const z of [1, -1]) g.add(at(box(fx, 0.26, 0.006, 0.002), orb, 0.17, 0, z * 0.0065));
    // การ์ดพระจันทร์เสี้ยว + เขี้ยว
    const moon = new THREE.Shape(); moon.absarc(0, 0, 0.075, Math.PI * 0.15, Math.PI * 1.85, false); moon.absarc(0.03, 0, 0.06, Math.PI * 1.8, Math.PI * 0.2, true);
    const mg = new THREE.ExtrudeGeometry(moon, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 20 }); mg.translate(0, 0, -0.009);
    const mm = new THREE.Mesh(fx.track(mg), gold); mm.position.x = -0.005; g.add(mm);
    for (const sg of [1, -1]) { const f = at(coneX(fx, 0.01, 0.05, 5), gold, 0.03, sg * 0.068); f.rotation.z = sg * 0.35; g.add(f); }
    g.add(gem(fx, 0xb86bff, 0.02, -0.02, 0, 0.016));
    // ด้าม + ปุ่มท้าย
    g.add(at(cylX(fx, 0.017, 0.13), mat(fx, 0x15121c, 0.95), -0.1));
    for (const x of [-0.06, -0.1, -0.14]) g.add(ring(fx, 0.018, 0.004, orb, x));
    const cres = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.035, 0.006, 6, 20, Math.PI * 1.4)), gold);
    cres.position.x = -0.2; cres.rotation.z = Math.PI * 0.3; g.add(cres);
    g.add(sphere(fx, 0.02, orb, -0.2));
    return g;
  },
  greatclub(fx) {                             // กระบองใหญ่: กิ่งไม้โบราณบิดเป็นปุ่มปม มีมอสและเถาวัลย์พัน
    const g = new THREE.Group();                // หัวเป็นก้อนหินจีโอดผ่าซีก ข้างในคริสตัลอำพันเรืองแสง รัดด้วยปลอกเหล็กหนาม + รากไม้เกาะ
    const bark = mat(fx, 0x4a3020, 0.95), moss = mat(fx, 0x4f7a2a, 0.9), vine = mat(fx, 0x2f5a1e, 0.8);
    const iron = metal(fx, 0x4d535c), amber = glow(fx, 0xffa040), core = glow(fx, 0xfff0b0);
    // ลำกิ่ง: ต่อทรงกระบอกเอียงนิด ๆ ให้ดูบิด
    const segs = [[-0.6, -0.3, 0.045, 0.05], [-0.3, 0.0, 0.05, 0.058], [0.0, 0.3, 0.058, 0.075], [0.3, 0.52, 0.075, 0.1]];
    segs.forEach(([a, b, r1, r2], i) => { const m = at(cylX(fx, r1, b - a + 0.02, 9, r2), bark, (a + b) / 2, i % 2 ? 0.008 : -0.008); m.rotation.z = (i % 2 ? 1 : -1) * 0.03; g.add(m); });
    g.add(at(cylX(fx, 0.056, 0.26), mat(fx, 0x24160c, 0.95), -0.44));
    for (const [x, y, z, r] of [[-0.15, 0.05, 0.02, 0.025], [0.1, -0.055, 0.03, 0.03], [0.25, 0.06, -0.04, 0.032]]) g.add(sphere(fx, r, bark, x, y, z));   // ปุ่มปม
    for (const [x, z] of [[0.05, 0.05], [0.2, -0.06], [0.38, 0.07]]) { const m = sphere(fx, 0.04, moss, x, 0.02, z); m.scale.set(1.6, 0.5, 1); g.add(m); }
    const vc = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => { const k = i / 19, x = -0.25 + k * 0.7, r = 0.055 + k * 0.045; return new THREE.Vector3(x, Math.cos(k * 10 + 1) * r, Math.sin(k * 10 + 1) * r); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(vc, 70, 0.009, 5, false)), vine));
    for (let i = 0; i < 6; i++) { const p = vc.getPoint(0.15 + i * 0.14); const l = at(fx.track(new THREE.SphereGeometry(0.018, 6, 4)), moss, p.x, p.y, p.z); l.scale.set(1.6, 0.4, 1); g.add(l); }
    // หัวจีโอด
    const hx = 0.66;
    const geo = new THREE.Mesh(fx.track(new THREE.DodecahedronGeometry(0.16, 1)), mat(fx, 0x5e5048, 0.95)); geo.scale.set(1.15, 1, 1); geo.position.x = hx; g.add(geo);
    for (let i = 0; i < 12; i++) {                // คริสตัลแทงทะลุผิวหิน
      const v = new THREE.Vector3(Math.cos(i * 2.4) * Math.sin(0.6 + i * 0.5), Math.sin(i * 2.4) * Math.sin(0.6 + i * 0.5), Math.cos(0.6 + i * 0.5)).normalize();
      if (v.x < -0.3) v.x = -v.x;
      const c = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.03, 0.12 + (i % 3) * 0.04, 6)), i % 4 ? amber : core);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); c.position.set(hx + v.x * 0.17, v.y * 0.16, v.z * 0.16); g.add(c);
    }
    const heart = sphere(fx, 0.07, core, hx + 0.12); heart.scale.set(0.6, 1, 1); g.add(heart);
    for (const x of [hx - 0.13, hx - 0.03]) {     // ปลอกเหล็กหนามรัดหัว
      g.add(ring(fx, 0.15 - (hx - x) * 0.1, 0.016, iron, x));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const sp = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.014, 0.06, 5)), iron); sp.position.set(x, Math.cos(a) * 0.16, Math.sin(a) * 0.16); sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, Math.cos(a), Math.sin(a))); g.add(sp); }
    }
    for (let i = 0; i < 4; i++) {                 // รากไม้เกาะหัว
      const a = (i / 4) * TAU + 0.4;
      const rc = new THREE.CatmullRomCurve3([new THREE.Vector3(0.42, Math.cos(a) * 0.09, Math.sin(a) * 0.09), new THREE.Vector3(0.52, Math.cos(a) * 0.15, Math.sin(a) * 0.15), new THREE.Vector3(0.6, Math.cos(a + 0.4) * 0.17, Math.sin(a + 0.4) * 0.17)]);
      g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(rc, 12, 0.012, 5, false)), bark));
    }
    return g;
  },
  handaxe(fx) {                               // ขวานมือ: ด้ามสั้น ใบเดียวโค้ง
    const g = new THREE.Group();
    haft(fx, g, -0.3, 0.34, 0.022, { grip: 0.16, bands: [0.2] });
    const bl = flat(fx, [[0.2, 0.03], [0.32, 0.03], [0.34, 0.06], [0.42, 0.1, 0.43, 0.22], [0.32, 0.19, 0.2, 0.22], [0.24, 0.12, 0.2, 0.03]], 0.02, metal(fx, 0xc7cfda), 0.006);
    g.add(bl);
    g.add(at(box(fx, 0.08, 0.06, 0.05), metal(fx, 0x5a6270), 0.27));
    return g;
  },
  javelin(fx) {                               // หอกซัดสายฟ้า: ด้ามเงินขาวพันอักขระสายฟ้าเกลียว · ใบหอกทรงใบไม้ยาวคมคู่
    const g = new THREE.Group();                // ปีกข้างเป็นสายฟ้าหยัก 2 ข้าง · คอเป็นคริสตัลฟ้าในกรงทอง · ท้ายด้ามเป็นครีบเหล็กแบบขนนก 3 แฉก
    const shaft = metal(fx, 0xe6ecf5, 0.25), gold = brass(fx), steel = metal(fx, 0xdfe9f7, 0.2);
    const bolt = glow(fx, 0x8fd8ff), core = glow(fx, 0xe8f8ff);
    g.add(at(cylX(fx, 0.012, 1.1, 10, 0.015), shaft, 0.02));
    g.add(at(cylX(fx, 0.018, 0.16), mat(fx, 0x1d2a44, 0.9), -0.08));                       // ช่วงจับพันหนังน้ำเงิน
    for (const x of [-0.17, 0.01]) g.add(ring(fx, 0.02, 0.005, gold, x));
    const hx = new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => { const k = i / 29, x = -0.5 + k * 1.0; return new THREE.Vector3(x, Math.cos(k * 22) * 0.016, Math.sin(k * 22) * 0.016); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(hx, 120, 0.003, 4, false)), bolt));
    // คอ: กรงทองครอบคริสตัล
    g.add(at(cylX(fx, 0.02, 0.05, 8, 0.028), gold, 0.55));
    const cr = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(1, 0)), core); cr.scale.set(0.045, 0.024, 0.024); cr.position.x = 0.61; g.add(cr);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; const b = at(box(fx, 0.08, 0.006, 0.006), gold, 0.61, Math.cos(a) * 0.026, Math.sin(a) * 0.026); g.add(b); }
    // ใบหอก
    g.add(flat(fx, [[0.64, 0.016], [0.72, 0.05, 0.82, 0.042], [0.94, 0.02, 1.02, 0], [0.94, -0.02, 0.82, -0.042], [0.72, -0.05, 0.64, -0.016]], 0.01, steel));
    g.add(at(box(fx, 0.3, 0.006, 0.002), bolt, 0.81, 0, 0.0065)); g.add(at(box(fx, 0.3, 0.006, 0.002), bolt, 0.81, 0, -0.0065));
    // ปีกสายฟ้าหยัก
    for (const sg of [1, -1]) g.add(flat(fx, [[0.6, sg * 0.02], [0.66, sg * 0.07], [0.64, sg * 0.075], [0.7, sg * 0.12], [0.62, sg * 0.085], [0.64, sg * 0.08], [0.58, sg * 0.03]], 0.008, steel, 0.002));
    // ครีบท้ายแบบขนนก
    for (let i = 0; i < 3; i++) {
      const f = flat(fx, [[0, 0], [0.12, 0], [0.04, 0.05], [-0.02, 0.045]], 0.004, steel, 0.0015);
      f.position.set(-0.56, 0, 0); f.rotation.x = (i / 3) * TAU; g.add(f);
    }
    g.add(at(coneX(fx, 0.016, 0.05, 6), gold, -0.6)).rotation.z = Math.PI;
    return g;
  },
  lighthammer(fx) {                           // ค้อนเล็กสายฟ้า: หัวแปดเหลี่ยมเหล็กน้ำเงินเข้ม ปลอกทองสองหน้า วงสายฟ้าเรืองแสงรอบหัว
    const g = new THREE.Group();                // หน้าค้อนฝังคริสตัลฟ้า · ด้านหลังเป็นหนามรูปสายฟ้าหยัก · ด้ามพันหนังคาดทอง ปุ่มท้ายคริสตัล
    const head = metal(fx, 0x3e4f6e, 0.25), gold = brass(fx), bolt = glow(fx, 0x9fdcff), core = glow(fx, 0xeaf8ff);
    haft(fx, g, -0.3, 0.3, 0.02, { grip: 0.16, wood: 0x2a1c14, bands: [0.06, 0.24] });
    const hx = 0.32;
    const body = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8)), head); body.rotation.x = Math.PI / 2; body.position.set(hx, 0, 0.03); g.add(body);
    const face = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.075, 0.068, 0.035, 8)), gold); face.rotation.x = Math.PI / 2; face.position.set(hx, 0, 0.14); g.add(face);
    const fc = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.03)), core); fc.position.set(hx, 0, 0.165); g.add(fc);
    for (const z of [-0.02, 0.07]) { const r = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.064, 0.006, 5, 16)), bolt); r.position.set(hx, 0, z); g.add(r); }
    // หนามหลังรูปสายฟ้า (ชี้ -z)
    const zz = flat(fx, [[0, 0.03], [0.05, 0.02], [0.03, 0.005], [0.1, 0.0], [0.04, -0.008], [0.06, -0.025], [0, -0.03]], 0.02, gold, 0.003);
    zz.rotation.y = Math.PI / 2; zz.position.set(hx, 0, -0.07); g.add(zz);
    g.add(at(coneX(fx, 0.022, 0.08, 6), gold, hx + 0.08));
    const pc = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.03)), bolt); pc.scale.set(1.5, 1, 1); pc.position.x = -0.33; g.add(pc);
    return g;
  },
  mace(fx) {                                  // ตะบอง (Mace): ด้ามเหล็ก หัวมีครีบ 7 แฉก (flanged)
    const g = new THREE.Group();
    const iron = metal(fx, 0x8a919c), dark = metal(fx, 0x4a5058);
    g.add(at(cylX(fx, 0.022, 0.7), dark, 0.02));
    g.add(at(cylX(fx, 0.028, 0.2), mat(fx, 0x2b1c14, 0.95), -0.22));
    g.add(sphere(fx, 0.035, brass(fx), -0.35));
    g.add(at(cylX(fx, 0.05, 0.16, 12), iron, 0.42));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const f = flat(fx, [[0, 0], [0.18, 0], [0.16, 0.05, 0.09, 0.09], [0.03, 0.08, 0, 0]], 0.014, iron, 0.003);
      f.position.set(0.33, 0, 0); f.rotation.x = a; g.add(f);
    }
    g.add(at(coneX(fx, 0.03, 0.08, 8), iron, 0.54));
    return g;
  },
  sickle(fx) {                                // เคียวธรรมชาติ: ใบโค้งทรงพระจันทร์เสี้ยวมีเส้นใบไม้ ขอบคมเรืองเขียว
    const g = new THREE.Group();                // ด้ามไม้แกะมีเถาวัลย์พันและใบไม้ · คอเป็นดอกไม้ทองมีอัญมณีเขียว · ปุ่มท้ายเมล็ดคริสตัล
    const steel = metal(fx, 0xd7e3d0, 0.2), gold = brass(fx), leafG = glow(fx, 0x9cff7a), vine = mat(fx, 0x3f7a2a, 0.8), leaf = mat(fx, 0x5fae3a, 0.7);
    haft(fx, g, -0.27, 0.1, 0.022, { grip: 0, wood: 0x6b4a2a });
    const vc = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const k = i / 15; return new THREE.Vector3(-0.25 + k * 0.33, Math.cos(k * 12) * 0.025, Math.sin(k * 12) * 0.025); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(vc, 50, 0.005, 4, false)), vine));
    for (let i = 0; i < 4; i++) { const p = vc.getPoint(0.15 + i * 0.22); const l = sphere(fx, 0.014, leaf, p.x, p.y, p.z); l.scale.set(1.8, 0.5, 1); g.add(l); }
    // ใบเคียว
    const o = new THREE.Shape(); o.absarc(0.24, 0.13, 0.22, -Math.PI * 0.74, Math.PI * 0.58, false); o.absarc(0.275, 0.165, 0.16, Math.PI * 0.6, -Math.PI * 0.6, true);
    const geo = new THREE.ExtrudeGeometry(o, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 28 }); geo.translate(0, 0, -0.005);
    const blade = new THREE.Mesh(fx.track(geo), steel); g.add(blade);   /* ไม่ใส่ออร่าอัตโนมัติ (ใบโค้งมาก ออร่าจะเบี้ยว) มีขอบเรืองเขียวแล้ว */
    const ec = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => { const a = -Math.PI * 0.72 + (i / 19) * Math.PI * 1.28; return new THREE.Vector3(0.24 + Math.cos(a) * 0.222, 0.13 + Math.sin(a) * 0.222, 0); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(ec, 60, 0.004, 4, false)), leafG));   // ขอบคมเรืองเขียว
    for (let i = 0; i < 5; i++) {                // เส้นใบไม้บนใบเคียว
      const a = -Math.PI * 0.45 + i * 0.42, r0 = 0.17, r1 = 0.205;
      for (const z of [1, -1]) {
        const v = at(box(fx, r1 - r0, 0.004, 0.002), leafG, 0.24 + Math.cos(a) * (r0 + r1) / 2, 0.13 + Math.sin(a) * (r0 + r1) / 2, z * 0.0065); v.rotation.z = a; g.add(v);
      }
    }
    // คอดอกไม้ทอง
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const p = sphere(fx, 0.018, gold, 0.1 + Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0.01); p.scale.set(1, 1, 0.4); g.add(p); }
    g.add(gem(fx, 0x7eff5a, 0.016, 0.1, 0, 0.02));
    const seed = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.024)), leafG); seed.scale.set(1.5, 1, 1); seed.position.x = -0.3; g.add(seed);
    return g;
  },
  // ---------------- อาวุธสงคราม ----------------
  flail(fx) {                                 // ตะบองโซ่: ด้าม + โซ่ 5 ห่วง + ลูกตุ้มหนาม (ห้อยเฉียงลงไปทาง +x)
    const g = new THREE.Group();
    haft(fx, g, -0.3, 0.25, 0.024, { grip: 0.18, bands: [0.22] });
    const iron = metal(fx, 0x6e757f), dark = metal(fx, 0x3d4248);
    for (let i = 0; i < 5; i++) {
      const lk = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.022, 0.007, 6, 12)), iron);
      lk.scale.set(1.5, 1, 1); lk.position.set(0.29 + i * 0.05, -i * 0.02, 0); if (i % 2) lk.rotation.x = Math.PI / 2; g.add(lk);
    }
    const bx = 0.6, by = -0.11;
    g.add(sphere(fx, 0.085, dark, bx, by));
    for (let i = 0; i < 12; i++) {
      const v = new THREE.Vector3(Math.cos(i * 2.4) * Math.sin(1 + i * 0.7), Math.sin(i * 2.4) * Math.sin(1 + i * 0.7), Math.cos(1 + i * 0.7)).normalize();
      const s = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.022, 0.08, 5)), iron);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); s.position.set(bx + v.x * 0.1, by + v.y * 0.1, v.z * 0.1); g.add(s);
    }
    return g;
  },
  glaive(fx) {                                // ง้าวน้ำแข็ง: ด้ามยาวน้ำเงินเข้มพันเกลียวเงิน · ใบใหญ่โค้งคมเดียวสีเงินฟ้า ขอบคมเรืองฟ้า
    const g = new THREE.Group();                // สันหลังใบมีหนามน้ำแข็งหยัก 3 ซี่ · คอเป็นกระจุกคริสตัลน้ำแข็งในปลอกเงิน · ผ้าพู่ฟ้า · ท้ายด้ามคริสตัลแหลม
    const steel = metal(fx, 0xe4f0fb, 0.15), silver = metal(fx, 0xb8c8dc, 0.25), ice = glow(fx, 0xbff2ff), core = glow(fx, 0xffffff);
    const ic = fx.track(new THREE.MeshStandardMaterial({ color: 0xa8e8ff, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85, emissive: 0x2a8ab0, emissiveIntensity: 0.6 }));
    g.add(at(cylX(fx, 0.02, 1.45), mat(fx, 0x16233a, 0.6), -0.17));
    const hc = new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => { const k = i / 29, x = -0.85 + k * 1.3; return new THREE.Vector3(x, Math.cos(k * 26) * 0.021, Math.sin(k * 26) * 0.021); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(hc, 120, 0.004, 4, false)), silver));
    g.add(at(cylX(fx, 0.026, 0.25), mat(fx, 0x0e1626, 0.95), -0.35));
    for (const x of [-0.5, -0.2, 0.25]) g.add(ring(fx, 0.026, 0.006, silver, x));
    // ใบหลัก
    g.add(flat(fx, [[0.52, -0.03], [0.52, 0.05], [0.66, 0.13, 0.86, 0.15], [1.0, 0.15, 1.1, 0.05], [1.12, 0.0], [1.02, 0.02, 0.9, 0.0], [0.72, -0.04, 0.52, -0.03]], 0.016, steel, 0.005));
    const ec = new THREE.CatmullRomCurve3([[0.56, 0.055], [0.7, 0.12], [0.86, 0.145], [1.0, 0.13], [1.09, 0.06], [1.12, 0.0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(ec, 40, 0.005, 4, false)), ice));
    for (let i = 0; i < 4; i++) for (const z of [1, -1]) {   // ลายเกล็ดน้ำแข็งบนใบ
      const f = at(box(fx, 0.04, 0.005, 0.002), ice, 0.68 + i * 0.09, 0.06 + Math.sin(i) * 0.015, z * 0.0095); f.rotation.z = 0.5 + i * 0.3; g.add(f);
      const f2 = at(box(fx, 0.04, 0.005, 0.002), ice, 0.68 + i * 0.09, 0.06 + Math.sin(i) * 0.015, z * 0.0095); f2.rotation.z = -0.5 + i * 0.3; g.add(f2);
    }
    // หนามน้ำแข็งที่สันหลังใบ (ฝั่ง -y)
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.018, 0.08 + i * 0.015, 5)), ic);
      c.position.set(0.62 + i * 0.1, -0.05 - i * 0.008, 0); c.rotation.z = Math.PI + 0.5; g.add(c);
    }
    // คอ: ปลอกเงิน + กระจุกคริสตัล
    g.add(at(cylX(fx, 0.03, 0.1, 8, 0.036), silver, 0.48));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, v = new THREE.Vector3(0.35, Math.cos(a), Math.sin(a)).normalize();
      const c = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.014, 0.07, 5)), ic);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); c.position.set(0.47 + v.x * 0.03, v.y * 0.04, v.z * 0.04); g.add(c);
    }
    const cc = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.026)), core); cc.position.set(0.48, 0, 0.04); g.add(cc);
    // พู่ผ้าฟ้า
    const cloth = fx.track(new THREE.MeshStandardMaterial({ color: 0x3f8fd0, roughness: 0.8, transparent: true, side: THREE.DoubleSide }));
    for (let k = 0; k < 3; k++) { const t = at(box(fx, 0.18, 0.01, 0.02), cloth, 0.34 - k * 0.01, -0.03 - k * 0.012, (k - 1) * 0.012); t.rotation.z = -0.25 - k * 0.08; g.add(t); }
    // ท้ายด้าม
    const bt = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.022, 0.12, 6)), ic); bt.rotation.z = Math.PI / 2; bt.position.x = -0.96; g.add(bt);
    return g;
  },
  greataxe(fx) {                              // ขวานใหญ่: ด้ามยาว ใบเดียวขนาดใหญ่ทรงพระจันทร์ + หนามหลัง
    const g = new THREE.Group();
    haft(fx, g, -0.7, 0.55, 0.03, { grip: 0.3, wood: 0x4a301c, bands: [-0.1, 0.25, 0.5] });
    const steel = metal(fx, 0xbfc8d4);
    g.add(flat(fx, [[0.36, 0.03], [0.52, 0.03], [0.55, 0.08], [0.72, 0.18, 0.7, 0.46], [0.55, 0.34, 0.4, 0.38], [0.2, 0.44, 0.18, 0.4], [0.32, 0.24, 0.34, 0.08]], 0.026, steel, 0.008));
    g.add(at(box(fx, 0.18, 0.08, 0.07), metal(fx, 0x4c535c), 0.45));
    const sp = at(coneX(fx, 0.03, 0.16, 4), steel, 0.45, -0.1); sp.rotation.z = -Math.PI / 2; g.add(sp);
    g.add(at(coneX(fx, 0.025, 0.12, 6), steel, 0.6));
    return g;
  },
  greatsword(fx) {                            // ดาบใหญ่ศักดิ์สิทธิ์: ใบกว้างยาว ขอบทองลายเถา · สันกลางเรืองทอง
    const g = new THREE.Group();                // การ์ดเป็นปีกเทวดาทองแผ่ 2 ข้าง · อัญมณีดวงอาทิตย์กลางการ์ด · ด้ามยาวพันหนังขาว · ปุ่มท้ายมีวงรัศมี
    const steel = metal(fx, 0xf2f4fa, 0.18), gold = brass(fx), holy = glow(fx, 0xfff0a0), sun = glow(fx, 0xffffff);
    gold.color.set(0xe6b84a);
    const L = 1.25, w = 0.085;
    g.add(flat(fx, [[0, w * 0.9], [0.18, w * 1.05, 0.5, w * 0.92], [L - 0.24, w * 0.75], [L - 0.08, w * 0.45, L, 0], [L - 0.08, -w * 0.45, L - 0.24, -w * 0.75], [0.5, -w * 0.92, 0.18, -w * 1.05], [0, -w * 0.9]], 0.016, steel, 0.005));
    for (const sg of [1, -1]) {                 // ขอบทองบาง ๆ ตามคมทั้งสองข้าง
      const e = new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, sg * w * 0.93, 0), new THREE.Vector3(0.5, sg * w * 0.9, 0), new THREE.Vector3(L - 0.24, sg * w * 0.73, 0), new THREE.Vector3(L - 0.03, sg * w * 0.18, 0)]);
      g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(e, 40, 0.006, 5, false)), gold));
    }
    for (const z of [1, -1]) {
      g.add(at(box(fx, L * 0.78, 0.018, 0.002), metal(fx, 0xb9c2d0), L * 0.42, 0, z * 0.0095));
      g.add(at(box(fx, L * 0.74, 0.007, 0.002), holy, L * 0.42, 0, z * 0.0105));
      for (let i = 0; i < 4; i++) {             // ลายเถาทองที่โคนใบ
        const c = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.03, 0.004, 4, 12, Math.PI * 1.2)), gold);
        c.position.set(0.07 + i * 0.07, (i % 2 ? 1 : -1) * 0.035, z * 0.01); c.rotation.z = (i % 2 ? Math.PI : 0) + 0.3; g.add(c);
      }
    }
    // การ์ดปีกเทวดา
    g.add(at(box(fx, 0.06, 0.2, 0.05), gold, -0.02));
    for (const sg of [1, -1]) for (let k = 0; k < 4; k++) {
      const f = flat(fx, [[0, 0], [0.05, 0.02], [0.13 - k * 0.02, 0.17 - k * 0.025], [0.02, 0.05]], 0.012, gold, 0.003);
      f.position.set(-0.05 + k * 0.014, sg * (0.08 + k * 0.014), 0); f.scale.set(1.7, sg * 1.7, 1); f.rotation.z = sg * (0.2 + k * 0.16); g.add(f);
    }
    g.add(gem(fx, 0xffe07a, 0.04, -0.02, 0, 0.04)); g.add(gem(fx, 0xffe07a, 0.04, -0.02, 0, -0.04));
    g.add(sphere(fx, 0.03, sun, -0.02, 0, 0));
    // ด้ามยาว + ปุ่มท้ายวงรัศมี
    g.add(at(cylX(fx, 0.024, 0.34), mat(fx, 0xeee6d6, 0.8), -0.22));
    for (let i = 0; i < 6; i++) g.add(ring(fx, 0.025, 0.004, gold, -0.08 - i * 0.055));
    g.add(sphere(fx, 0.045, gold, -0.43));
    const halo = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.065, 0.006, 6, 24)), holy); halo.rotation.y = Math.PI / 2; halo.position.x = -0.43; g.add(halo);
    g.add(gem(fx, 0xfff4c0, 0.03, -0.48));
    return g;
  },
  halberd(fx) {                               // ง้าวขวานพายุ: ด้ามเหล็กดำพันเกลียวสายฟ้า · ใบขวานพระจันทร์เสี้ยวใหญ่มีรอยแตกสายฟ้าเรืองฟ้า
    const g = new THREE.Group();                // หนามหลังหยักรูปสายฟ้า · ปลายหอกยาวขอบเรืองแสง · คอทองฝังคริสตัลพายุ + ปีกทองเล็ก
    const steel = metal(fx, 0xd2dceb, 0.18), dark = metal(fx, 0x2a3140, 0.3), gold = brass(fx), bolt = glow(fx, 0x8fd0ff), core = glow(fx, 0xeef8ff);
    g.add(at(cylX(fx, 0.02, 1.7), dark, -0.1));
    const hc = new THREE.CatmullRomCurve3(Array.from({ length: 34 }, (_, i) => { const k = i / 33, x = -0.9 + k * 1.45; return new THREE.Vector3(x, Math.cos(k * 30) * 0.021, Math.sin(k * 30) * 0.021); }));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(hc, 140, 0.0035, 4, false)), bolt));
    g.add(at(cylX(fx, 0.026, 0.26), mat(fx, 0x121826, 0.95), -0.5));
    for (const x of [-0.65, -0.35, 0.2]) g.add(ring(fx, 0.026, 0.006, gold, x));
    // ใบขวาน (ฝั่ง +y)
    g.add(flat(fx, [[0.5, 0.025], [0.76, 0.025], [0.82, 0.1, 0.8, 0.38], [0.66, 0.3, 0.46, 0.36], [0.52, 0.2, 0.5, 0.025]], 0.02, steel, 0.006));
    const ec = new THREE.CatmullRomCurve3([[0.8, 0.07], [0.82, 0.18], [0.8, 0.38], [0.66, 0.31], [0.46, 0.36]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(ec, 40, 0.005, 4, false)), bolt));
    for (const z of [1, -1]) {                   // รอยแตกสายฟ้าบนใบ
      const pts = [[0.56, 0.06], [0.6, 0.12], [0.58, 0.16], [0.64, 0.22], [0.62, 0.26], [0.7, 0.32]].map(([x, y]) => new THREE.Vector3(x, y, z * 0.012));
      g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0), 30, 0.004, 4, false)), core));
      const br = [[0.6, 0.12], [0.68, 0.14], [0.72, 0.2]].map(([x, y]) => new THREE.Vector3(x, y, z * 0.012));
      g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(br, false, "catmullrom", 0), 12, 0.003, 4, false)), bolt));
    }
    // หนามหลังรูปสายฟ้า (ฝั่ง -y)
    g.add(flat(fx, [[0.56, -0.025], [0.7, -0.025], [0.64, -0.08], [0.7, -0.09], [0.6, -0.22], [0.62, -0.11], [0.56, -0.1]], 0.016, steel, 0.004));
    // ปลายหอกยาว
    g.add(flat(fx, [[0.76, 0.018], [0.9, 0.03, 1.02, 0.02], [1.14, 0], [1.02, -0.02, 0.9, -0.03], [0.76, -0.018]], 0.014, steel, 0.004));
    g.add(at(box(fx, 0.3, 0.005, 0.002), bolt, 0.94, 0, 0.0085)); g.add(at(box(fx, 0.3, 0.005, 0.002), bolt, 0.94, 0, -0.0085));
    // คอทอง + คริสตัล + ปีกทอง
    g.add(at(cylX(fx, 0.032, 0.2, 8), gold, 0.62));
    const cr = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.03)), core); cr.scale.set(1.3, 1, 1); cr.position.set(0.62, 0, 0.035); g.add(cr);
    for (const sg of [1, -1]) { const w = flat(fx, [[0, 0], [-0.08, 0.05], [-0.04, 0.0]], 0.008, gold, 0.002); w.position.set(0.52, sg * 0.03, 0); w.scale.y = sg; g.add(w); }
    g.add(at(coneX(fx, 0.022, 0.1, 6), gold, -0.98)).rotation.z = Math.PI;
    return g;
  },
  lance(fx) {                                 // ทวนทหารม้า: ยาวมาก ทรงกรวยเรียว มีโล่มือรูปกรวย (vamplate)
    const g = new THREE.Group();
    g.add(at(cylX(fx, 0.03, 0.4), mat(fx, 0x5e3d22), -0.85));
    g.add(at(cylX(fx, 0.026, 0.12), mat(fx, 0x2b1c14, 0.95), -0.7));
    const paint = mat(fx, 0xd9d2c0, 0.6), red = mat(fx, 0x8a1c1c, 0.6);
    g.add(at(cylX(fx, 0.07, 1.5, 12, 0.018), paint, 0.15));
    for (let i = 0; i < 4; i++) g.add(at(cylX(fx, 0.068 - i * 0.012, 0.08, 12, 0.062 - i * 0.012), red, -0.45 + i * 0.32));
    g.add(at(coneX(fx, 0.15, 0.12, 16), metal(fx, 0x9aa4b2), -0.55));
    g.add(at(coneX(fx, 0.022, 0.12, 8), metal(fx, 0xd6dde8), 0.96));
    return g;
  },
  maul(fx) {                                  // ค้อนใหญ่ "ค้อนหินรูน": หัวเหล็กดำแปดเหลี่ยม ขอบทอง อักษรรูนอำพันเรืองแสง อัญมณีกลาง หนามยอด
    const g = new THREE.Group();                // ด้ามไม้มะเกลือพันลวดทองเกลียว · ช่วงจับหนังพันไขว้ · ปลอกคอกลีบทอง · ปุ่มท้ายทองมีอัญมณี
    const ebony = mat(fx, 0x24160f, 0.45), leather = mat(fx, 0x3a2216, 0.9), strap = mat(fx, 0x1c110b, 0.95);
    const gold = brass(fx), iron = metal(fx, 0x2e343d, 0.32), stone = metal(fx, 0x56606e, 0.5), amber = glow(fx, 0xffb347), core = glow(fx, 0xfff0c0);
    for (const m of [iron, stone]) { m.metalness = 0.28; m.emissive.set(0x141a24); }   // < 0.3 = ไม่ถูกย้อมสีธาตุ คงสีเหล็กดำ
    // ด้าม
    g.add(at(cylX(fx, 0.024, 1.22, 12, 0.03), ebony, -0.1));
    const pts = []; for (let i = 0; i <= 160; i++) { const u = i / 160, a = u * TAU * 6; pts.push(new THREE.Vector3(-0.32 + u * 0.76, Math.cos(a) * 0.03, Math.sin(a) * 0.03)); }
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.0045, 5)), gold));
    for (const x of [-0.05, 0.2]) g.add(ring(fx, 0.031, 0.006, amber, x));            // วงรูนเรืองแสงบนด้าม
    // ช่วงจับหนัง + สายพันไขว้
    g.add(at(cylX(fx, 0.031, 0.3), leather, -0.53));
    for (let i = 0; i < 7; i++) { const r = ring(fx, 0.032, 0.005, strap, -0.66 + i * 0.044); r.rotation.z = (i % 2 ? 0.35 : -0.35); g.add(r); }
    for (const x of [-0.37, -0.69]) g.add(ring(fx, 0.034, 0.007, gold, x));
    // ปุ่มท้าย: กลีบทอง + อัญมณี
    g.add(at(coneX(fx, 0.045, 0.06, 8), gold, -0.73).rotateZ(Math.PI));
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; const f = at(box(fx, 0.06, 0.012, 0.03), gold, -0.75, Math.cos(a) * 0.035, Math.sin(a) * 0.035); f.rotation.x = a; g.add(f); }
    g.add(sphere(fx, 0.03, gold, -0.79)); g.add(gem(fx, 0xffb347, 0.02, -0.82));
    // ปลอกคอใต้หัว: ชั้นทอง + กลีบยาว 4 แฉกลงมาตามด้าม
    for (const [x, r] of [[0.44, 0.036], [0.47, 0.042], [0.5, 0.036]]) g.add(ring(fx, r, 0.008, gold, x));
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + TAU / 8, l = flat(fx, [[0.5, 0.014], [0.33, 0], [0.5, -0.014]], 0.004, gold, 0.002);
      delete l.userData.blade; const p = new THREE.Group(); p.rotation.x = a; l.position.z = 0.03; p.add(l); g.add(p);
    }
    // หัวค้อน (ยาวตามแกน y)
    const H = 0.64;
    g.add(at(box(fx, 0.2, 0.36, 0.17), iron, H));
    g.add(at(box(fx, 0.215, 0.06, 0.185), gold, H));                                     // แถบทองกลาง
    for (const s of [1, -1]) {
      const cap = at(fx.track(new THREE.CylinderGeometry(0.135, 0.12, 0.06, 8)), gold, H, s * 0.2); cap.rotation.y = Math.PI / 8; g.add(cap);
      const face = at(fx.track(new THREE.CylinderGeometry(0.115, 0.13, 0.05, 8)), stone, H, s * 0.245); face.rotation.y = Math.PI / 8; g.add(face);
      const rr = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.075, 0.006, 5, 8)), amber); rr.rotation.set(Math.PI / 2, 0, Math.PI / 8); rr.position.set(H, s * 0.272, 0); g.add(rr);
      g.add(at(fx.track(new THREE.OctahedronGeometry(0.03)), amber, H, s * 0.272));
      for (const z of [0.088, -0.088]) g.add(at(box(fx, 0.205, 0.018, 0.006), gold, H, s * 0.158, z));   // ขอบทองบางใกล้หน้าค้อน
      // รูนบนหน้าข้าง (หันหากล้อง)
      for (const [dx, dy, w, h] of [[0, 0.02, 0.008, 0.07], [-0.03, 0.04, 0.05, 0.007], [0.03, 0.0, 0.05, 0.007]]) g.add(at(box(fx, w, h, 0.004), amber, H + dx, s * (0.125 + dy - 0.02), 0.093));
    }
    // อัญมณีกลางหัว (หน้าหันกล้อง) + กรอบทอง
    { const fr = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.045, 0.008, 6, 18)), gold); fr.position.set(H, 0, 0.095); g.add(fr); }
    g.add(at(fx.track(new THREE.OctahedronGeometry(0.042)), amber, H, 0, 0.1)); g.add(at(fx.track(new THREE.OctahedronGeometry(0.02)), core, H, 0, 0.13));
    // หนามยอด + หนามมุม
    g.add(at(coneX(fx, 0.05, 0.16, 6), gold, H + 0.17));
    for (const s of [1, -1]) { const c = at(coneX(fx, 0.025, 0.08, 6), gold, H + 0.11, s * 0.15); c.rotation.z = s * 0.5; g.add(c); }
    return g;
  },
  pike(fx) {                                  // ทวน: ด้ามยาวมาก ปลายใบแคบยาว + ลังกาเหล็ก (langet)
    const g = new THREE.Group();
    haft(fx, g, -1.2, 0.9, 0.018, { grip: 0.3, wood: 0x6b4426, bands: [0.0] });
    const steel = metal(fx, 0xd6dde8);
    g.add(flat(fx, [[0.88, 0.02], [1.08, 0.016], [1.2, 0], [1.08, -0.016], [0.88, -0.02]], 0.014, steel));
    for (const s of [1, -1]) g.add(at(box(fx, 0.2, 0.006, 0.012), metal(fx, 0x5a6270), 0.8, 0, s * 0.02));
    return g;
  },
  rapier(fx) {                                // ดาบเรเพียร์: ใบยาวแคบมาก โกร่งมือเป็นห่วงโค้ง (swept hilt)
    const g = new THREE.Group();
    straightBlade(fx, g, 0.0, 0.85, 0.014, { tip: 0.08, fuller: false });
    const b = brass(fx);
    g.add(at(box(fx, 0.02, 0.24, 0.02), b, 0.0));
    for (const [r, x, rot] of [[0.09, -0.07, 0], [0.07, -0.02, 0.5], [0.06, 0.03, -0.4]]) {
      const t = new THREE.Mesh(fx.track(new THREE.TorusGeometry(r, 0.008, 5, 20, Math.PI)), b);
      t.position.set(x, 0, 0); t.rotation.set(Math.PI / 2, rot, Math.PI / 2); g.add(t);
    }
    const cup = new THREE.Mesh(fx.track(new THREE.SphereGeometry(0.06, 14, 8, 0, TAU, 0, Math.PI / 2.6)), b);
    cup.rotation.z = -Math.PI / 2; cup.position.x = 0.02; g.add(cup);
    g.add(at(cylX(fx, 0.017, 0.15), mat(fx, 0x3a1a12, 0.9), -0.09));
    g.add(sphere(fx, 0.03, b, -0.19));
    return g;
  },
  scimitar(fx) {                              // ดาบโค้งแห่งสายลม (แบบชัมชีร์): ใบเงินโค้งเรียบสม่ำเสมอ ปลายกว้างขึ้นเล็กน้อย
    const g = new THREE.Group();                // คมฝั่งนอกโค้งเรืองเขียวมรกต · อักขระลมเรียงตามแนวโค้งของใบ · การ์ดทองปลายม้วน · ด้ามพันหนังเขียวเข้ม ปุ่มท้ายทรงหยดน้ำ
    const steel = metal(fx, 0xe8eef2, 0.16), gold = brass(fx), wind = glow(fx, 0x7fffd0), soft = glow(fx, 0xd8fff2);
    const N = 18, Lb = 0.74;
    const cy = (x) => 0.2 * (x / Lb) ** 2.2;                 // แนวกลางใบโค้งขึ้นไปทางปลาย
    const wd = (x) => 0.036 + 0.016 * (x / Lb) ** 1.5;       // กว้างขึ้นนิด ๆ ตรงปลาย
    const top = [], bot = [];
    for (let i = 0; i <= N; i++) { const x = (i / N) * (Lb - 0.06); top.push([x, cy(x) + wd(x) * 0.45]); bot.push([x, cy(x) - wd(x) * 0.55]); }
    const tipX = Lb, tipY = cy(Lb) + 0.01;
    const pts = [...top, [tipX, tipY], ...bot.reverse()];
    const blade = flat(fx, pts, 0.011, steel, 0.003); delete blade.userData.blade; g.add(blade);   // ตกแต่งเอง ไม่ใช้ออร่าอัตโนมัติ
    // คมเรืองแสงตามขอบโค้งด้านนอก (ล่าง) + ประกายจาง ๆ ตามสัน
    const edgeC = new THREE.CatmullRomCurve3([...bot.slice().reverse().map(([x, y]) => new THREE.Vector3(x, y, 0)), new THREE.Vector3(tipX, tipY, 0)]);
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(edgeC, 60, 0.0045, 5, false)), wind));
    const spineC = new THREE.CatmullRomCurve3(top.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(spineC, 40, 0.0025, 4, false)), gold));
    for (let i = 1; i < 9; i++) {                 // อักขระลมตามแนวกลางใบ (ทั้งสองหน้า)
      const x = 0.05 + i * 0.07, y = cy(x), ang = Math.atan(0.2 * 2.2 * (x / Lb) ** 1.2 / Lb);
      for (const z of [1, -1]) { const r = at(box(fx, 0.026, 0.006, 0.002), i % 3 ? wind : soft, x, y, z * 0.0072); r.rotation.z = ang + (i % 2 ? 0.5 : -0.5); g.add(r); }
    }
    // การ์ดทองปลายม้วน
    g.add(at(box(fx, 0.03, 0.11, 0.03), gold, -0.005));
    for (const sg of [1, -1]) { const c = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.02, 0.006, 5, 12, Math.PI * 1.5)), gold); c.position.set(0.012, sg * 0.062, 0); c.rotation.z = sg > 0 ? -0.6 : Math.PI * 0.35; g.add(c); }
    g.add(gem(fx, 0x5fffc0, 0.018, -0.005, 0, 0.018));
    // ด้ามโค้งลงเล็กน้อย + ปุ่มท้าย
    const grip = at(cylX(fx, 0.018, 0.15), mat(fx, 0x123a2c, 0.9), -0.09, -0.004); grip.rotation.z = 0.06; g.add(grip);
    for (const x of [-0.04, -0.09, -0.14]) g.add(ring(fx, 0.019, 0.003, gold, x));
    const pm = sphere(fx, 0.026, gold, -0.185, -0.01); pm.scale.set(1.4, 1, 1); g.add(pm);
    g.add(gem(fx, 0x5fffc0, 0.014, -0.205, -0.01));
    return g;
  },
  shortsword(fx) {                            // ดาบสั้น: ใบกว้างทรงใบไม้ (แบบกลาดิอุส) การ์ดสั้น
    const g = new THREE.Group();
    g.add(flat(fx, [[0, 0.035], [0.3, 0.03, 0.4, 0.04], [0.48, 0.03, 0.54, 0], [0.48, -0.03, 0.4, -0.04], [0.3, -0.03, 0, -0.035]], 0.012, metal(fx, 0xdde6f2)));
    g.add(at(box(fx, 0.3, 0.008, 0.002), metal(fx, 0x8f9aa8), 0.2, 0, 0.0075));
    hilt(fx, g, -0.01, { guard: 0.12, grip: 0.13, pommel: 0.035, gemColor: null });
    return g;
  },
  trident(fx) {                               // สามง่าม: ด้ามยาว ง่ามกลางยาว ง่ามข้างโค้ง มีเงี่ยง
    const g = new THREE.Group();
    haft(fx, g, -0.8, 0.5, 0.018, { grip: 0.22, wood: 0x2f4a5a, bands: [0.0] });
    const steel = metal(fx, 0xc4d2dc), b = brass(fx);
    g.add(at(box(fx, 0.04, 0.2, 0.03), b, 0.52));
    g.add(at(cylX(fx, 0.012, 0.32), steel, 0.7)); g.add(at(coneX(fx, 0.022, 0.08, 4), steel, 0.89));
    for (const s of [1, -1]) {
      g.add(flat(fx, [[0.52, s * 0.09], [0.6, s * 0.13, 0.75, s * 0.12], [0.8, s * 0.1], [0.73, s * 0.1], [0.6, s * 0.11, 0.54, s * 0.07]], 0.012, steel));
      g.add(at(coneX(fx, 0.015, 0.06, 4), steel, 0.82, s * 0.1));
    }
    g.add(gem(fx, 0x3fe0d0, 0.025, 0.52, 0, 0.02));
    return g;
  },
  warpick(fx) {                               // ค้อนจอบ: ด้ามกลาง หัวเป็นจะงอยแหลมยาวด้านหนึ่ง ค้อนเล็กอีกด้าน
    const g = new THREE.Group();
    haft(fx, g, -0.45, 0.5, 0.022, { grip: 0.2, wood: 0x4e3320, bands: [0.4] });
    const steel = metal(fx, 0x9aa4b2);
    g.add(at(box(fx, 0.08, 0.08, 0.08), metal(fx, 0x4c535c), 0.5));
    const pick = flat(fx, [[0, 0.03], [0.2, 0.01, 0.34, -0.04], [0.2, -0.01], [0, -0.03]], 0.04, steel, 0.006);
    pick.rotation.y = -Math.PI / 2; pick.position.set(0.5, 0, 0.03); g.add(pick);
    g.add(at(box(fx, 0.06, 0.06, 0.08), steel, 0.5, 0, -0.08));
    return g;
  },

  // ---------------- ระยะไกล ----------------
  dart(fx) {                                  // ลูกดอก: ตัวสั้น หัวแหลม หางขนนก 3 แฉก
    const g = new THREE.Group();
    g.add(at(cylX(fx, 0.008, 0.18), mat(fx, 0x6b4426), 0));
    g.add(at(coneX(fx, 0.014, 0.07, 6), metal(fx, 0xd6dde8), 0.12));
    const f = mat(fx, 0x2f7a3a, 0.7);
    for (let i = 0; i < 3; i++) { const v = at(box(fx, 0.07, 0.04, 0.002), f, -0.08); v.rotation.x = (i / 3) * Math.PI; v.position.y = 0; g.add(v); }
    return g;
  },
  pistol(fx) { return gun(fx, 0.32, false); },
  musket(fx) { return gun(fx, 0.95, true); },

  // ---------------- ยิงไกลเพิ่ม ----------------
  sling(fx) {                                 // สลิง: ห่วงจับหนัง + เชือกถักสองเส้น + กระเปาะหนังใส่ลูกหินเรืองอำพัน
    const g = new THREE.Group();
    const cord = mat(fx, 0x8a6a44, 0.9), leather = mat(fx, 0x5a3a22, 0.85), gold = brass(fx), stone = glow(fx, 0xffc070);
    const loop = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.03, 0.007, 6, 14)), leather); loop.position.x = -0.03; g.add(loop);
    for (const sg of [1, -1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, sg * 0.005, 0), new THREE.Vector3(0.2, sg * 0.02, 0.01), new THREE.Vector3(0.36, sg * 0.04, 0)]); g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(c, 16, 0.004, 4, false)), cord)); }
    const pouch = sphere(fx, 0.05, leather, 0.42); pouch.scale.set(0.9, 1, 0.45); g.add(pouch);
    g.add(sphere(fx, 0.026, stone, 0.42, 0, 0.02));
    for (const x of [0.03, 0.34]) g.add(ring(fx, 0.012, 0.004, gold, x));
    return g;
  },
  blowgun(fx) {                               // ท่อเป่าลูกดอก: ท่อไม้ไผ่ยาวมีปล้อง สลักลายเถา · ปากเป่าทองเหลือง · พู่ขนนก
    const g = new THREE.Group();
    const bamboo = mat(fx, 0x9a8a4a, 0.6), node = mat(fx, 0x6a5a2a, 0.7), gold = brass(fx);
    g.add(at(cylX(fx, 0.016, 0.85), bamboo, 0.1));
    for (let i = 0; i < 5; i++) g.add(ring(fx, 0.017, 0.004, node, -0.25 + i * 0.17));
    g.add(at(cylX(fx, 0.022, 0.06, 10, 0.016), gold, -0.35));
    g.add(at(cylX(fx, 0.018, 0.03, 10, 0.022), gold, 0.54));
    const vc = new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => { const k = i / 13; return new THREE.Vector3(-0.2 + k * 0.6, Math.cos(k * 14) * 0.018, Math.sin(k * 14) * 0.018); }));
    const vin = new THREE.Mesh(fx.track(new THREE.TubeGeometry(vc, 50, 0.0025, 4, false)), glow(fx, 0xffffff)); vin.name = "inlay"; g.add(vin);
    const fe = mat(fx, 0x3f9a4a, 0.7);
    for (let i = 0; i < 3; i++) { const f = at(box(fx, 0.09, 0.02, 0.003), fe, -0.3, -0.04 - i * 0.012, 0); f.rotation.z = -0.6 - i * 0.15; g.add(f); }
    return g;
  },
  net(fx) {                                   // ตาข่าย: ห่อตาข่ายเชือกพับเป็นก้อน + ลูกตุ้มตะกั่ว 4 ลูก + เชือกจับ
    const g = new THREE.Group();
    const rope = mat(fx, 0xc8b07a, 0.9), lead = metal(fx, 0x6a6f78, 0.4);
    const ball = new THREE.Mesh(fx.track(new THREE.SphereGeometry(0.1, 10, 8)), fx.track(new THREE.MeshStandardMaterial({ color: 0xc8b07a, roughness: 0.9, wireframe: true, transparent: true })));
    ball.position.x = 0.12; ball.scale.set(1.2, 1, 0.7); g.add(ball);
    const core = sphere(fx, 0.07, mat(fx, 0x8a7448, 0.95), 0.12); core.scale.set(1.1, 0.9, 0.6); g.add(core);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.add(sphere(fx, 0.022, lead, 0.12 + Math.cos(a) * 0.13, Math.sin(a) * 0.12, 0)); }
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.15, 0, 0), new THREE.Vector3(-0.05, 0.02, 0), new THREE.Vector3(0.02, 0, 0)]);
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(c, 10, 0.006, 4, false)), rope));
    return g;
  },
  revolver(fx) { const g = gun(fx, 0.3, false); const drum = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 6)), brass(fx)); drum.rotation.z = Math.PI / 2; drum.position.set(0.03, 0, 0.02); g.add(drum); return g; },
  huntingrifle(fx) {
    const g = gun(fx, 1.05, true);
    const scope = at(cylX(fx, 0.022, 0.32), metal(fx, 0x2a2e36, 0.3), 0.18, 0, 0.07); g.add(scope);
    for (const x of [0.02, 0.34]) g.add(at(cylX(fx, 0.03, 0.03, 10), brass(fx), x, 0, 0.07));
    const lens = at(fx.track(new THREE.CircleGeometry(0.02, 12)), glow(fx, 0xffffff), 0.35, 0, 0.07); lens.rotation.y = Math.PI / 2; lens.name = "inlay"; g.add(lens);
    return g;
  },
  shotgun(fx) {
    const g = gun(fx, 0.72, true);
    const b2 = new THREE.CylinderGeometry(0.024, 0.024, 0.72, 8); b2.rotateZ(-Math.PI / 2);
    g.add(at(fx.track(b2), brass(fx), 0.36, 0.045, 0.02));
    return g;
  },
  laserpistol(fx) { return laser(fx, 0.3, false); },
  laserrifle(fx) { return laser(fx, 0.85, true); },
  grenade(fx) {                               // ระเบิดมือ: ลูกเหล็กลายตารางสีเขียวเข้ม + หัวทองเหลือง + สลักห่วง
    const g = new THREE.Group();
    const body = new THREE.Mesh(fx.track(new THREE.IcosahedronGeometry(0.08, 1)), metal(fx, 0x3f4a32, 0.6)); body.scale.set(1.2, 1, 1); g.add(body);
    g.add(at(cylX(fx, 0.03, 0.06, 8), brass(fx), 0.11));
    const pin = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.025, 0.005, 5, 14)), metal(fx, 0xd6dde8)); pin.position.set(0.12, 0.04, 0); g.add(pin);
    return g;
  },
  bomb(fx) {                                  // ระเบิดลูกกลม: ลูกเหล็กดำ ปลอกทองเหลือง สายชนวนมีประกายไฟ
    const g = new THREE.Group();
    g.add(sphere(fx, 0.11, metal(fx, 0x1e2024, 0.5), 0));
    g.add(at(cylX(fx, 0.035, 0.04, 10), brass(fx), 0.11));
    const fc = new THREE.CatmullRomCurve3([new THREE.Vector3(0.13, 0, 0), new THREE.Vector3(0.18, 0.03, 0.02), new THREE.Vector3(0.22, 0.01, 0.03)]);
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(fc, 10, 0.006, 4, false)), mat(fx, 0xd8c8a0, 0.9)));
    g.add(sphere(fx, 0.02, glow(fx, 0xffd060), 0.225, 0.01, 0.03));
    return g;
  },
  dynamite(fx) {                              // ไดนาไมต์: แท่งแดง 3 แท่งพันเทป + สายชนวนมีประกาย
    const g = new THREE.Group();
    const red = mat(fx, 0xb02a22, 0.6), tape = mat(fx, 0x2a2a2a, 0.8);
    for (const [y, z] of [[0.025, 0], [-0.025, 0], [0, 0.04]]) g.add(at(cylX(fx, 0.024, 0.26), red, 0, y, z));
    for (const x of [-0.07, 0.07]) g.add(at(box(fx, 0.03, 0.1, 0.09), tape, x, 0, 0.015));
    const fc = new THREE.CatmullRomCurve3([new THREE.Vector3(0.13, 0, 0.02), new THREE.Vector3(0.18, 0.04, 0.04), new THREE.Vector3(0.22, 0.02, 0.05)]);
    g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(fc, 10, 0.005, 4, false)), mat(fx, 0xd8c8a0, 0.9)));
    g.add(sphere(fx, 0.018, glow(fx, 0xffd060), 0.225, 0.02, 0.05));
    return g;
  },
  shortbow(fx) { return bow(fx, 0.38, 0x7a5030); },
  longbow(fx) { return bow(fx, 0.62, 0x5e3d22); },
  lightxbow(fx) { return crossbow(fx, 0.55, 0.32, 0x6b4426); },
  handxbow(fx) { return crossbow(fx, 0.32, 0.2, 0x3a2416, true); },
  heavyxbow(fx) { return crossbow(fx, 0.75, 0.42, 0x4a301c, false, true); },
};


// ปืนแฟนตาซี (คาบศิลา): ลำกล้องทองเหลืองแปดเหลี่ยม มีวงอักขระเรืองแสงรอบลำกล้อง (สีธาตุใส่ใน enchant) · ปากกระบอกบานทรงดอกไม้
// ไกนกสับ (flintlock) · พานท้ายไม้แกะลาย · ปืนพก = ด้ามโค้งลงแบบปืนพก · ปืนยาว = พานท้ายยาว + ปลอกทอง 3 วง
// ปากกระบอกอยู่ที่ x = barrel (ชี้ +x) · userData.muzzle = ระยะ x ของปากกระบอก
function gun(fx, barrel, long) {
  const g = new THREE.Group();
  const gold = brass(fx), dark = metal(fx, 0x3a3e46, 0.3), wood = mat(fx, 0x5a3320, 0.55);
  const bg = new THREE.CylinderGeometry(0.022, 0.026, barrel, 8); bg.rotateZ(-Math.PI / 2);
  g.add(at(fx.track(bg), gold, barrel / 2, 0, 0.02));
  const flare = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.036, 0.022, 0.05, 10, 1, true)), gold); flare.rotation.z = -Math.PI / 2; flare.position.set(barrel - 0.01, 0, 0.02); g.add(flare);
  for (let i = 0; i < (long ? 4 : 2); i++) { const r = ring(fx, 0.027, 0.005, glow(fx, 0xffffff), barrel * (0.3 + i * 0.18)); r.name = "inlay"; r.position.z = 0.02; g.add(r); }
  const lk = at(box(fx, 0.09, 0.03, 0.05), dark, -0.02, 0, 0.02); g.add(lk);                       // กลไกไก
  const ham = at(box(fx, 0.012, 0.05, 0.012), dark, -0.04, 0, 0.055); ham.rotation.y = 0.5; g.add(ham);
  if (long) {
    g.add(at(box(fx, barrel * 0.85, 0.035, 0.03), wood, barrel * 0.38, 0, -0.005));                  // ไม้รองลำกล้อง
    for (const k of [0.25, 0.55, 0.8]) g.add(ring(fx, 0.03, 0.006, gold, barrel * k));
    g.add(flat(fx, [[-0.06, 0.02], [-0.36, 0.035], [-0.42, 0.06], [-0.44, -0.07], [-0.3, -0.05], [-0.06, -0.02]], 0.04, wood, 0.006));
  } else {
    const gp = flat(fx, [[-0.05, 0.02], [-0.1, 0.0], [-0.2, -0.09], [-0.18, -0.13], [-0.12, -0.11], [-0.04, -0.03], [-0.02, -0.015]], 0.04, wood, 0.006); g.add(gp);
    g.add(sphere(fx, 0.025, gold, -0.19, -0.12));
  }
  const tg = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI)), gold); tg.position.set(-0.02, -0.03, 0.02); tg.rotation.z = Math.PI; g.add(tg);
  const gm = gem(fx, 0xffffff, 0.018, -0.01, 0, 0.05); gm.name = "inlay"; g.add(gm);
  g.userData.muzzle = barrel + 0.02;
  return g;
}


// ปืนเลเซอร์ (ไซไฟแฟนตาซี): ตัวปืนเพรียวสีขาวมุก ขดลวดเรืองแสงรอบลำกล้อง 3 วง แกนพลังงานกลางตัวปืน ปากกระบอกเป็นเลนส์
function laser(fx, barrel, long) {
  const g = new THREE.Group();
  const shell = metal(fx, 0xeef0f4, 0.2), dark = metal(fx, 0x2a2e38, 0.3);
  g.add(at(box(fx, barrel, 0.05, 0.05), shell, barrel / 2 - 0.05, 0, 0.02));
  g.add(at(cylX(fx, 0.018, 0.12), dark, barrel, 0, 0.02));
  const lens = at(fx.track(new THREE.CircleGeometry(0.02, 14)), glow(fx, 0xffffff), barrel + 0.061, 0, 0.02); lens.rotation.y = Math.PI / 2; lens.name = "inlay"; g.add(lens);
  for (let i = 0; i < 3; i++) { const r = ring(fx, 0.032, 0.006, glow(fx, 0xffffff), barrel * (0.35 + i * 0.2)); r.name = "inlay"; r.position.z = 0.02; g.add(r); }
  const cell = at(box(fx, 0.08, 0.02, 0.055), glow(fx, 0xffffff), barrel * 0.2, 0.03, 0.02); cell.name = "inlay"; g.add(cell);
  if (long) g.add(flat(fx, [[-0.05, 0.025], [-0.35, 0.03], [-0.38, -0.06], [-0.25, -0.05], [-0.05, -0.025]], 0.04, shell, 0.006));
  else { const gp = flat(fx, [[-0.03, 0.0], [-0.06, -0.01], [-0.14, -0.1], [-0.1, -0.12], [-0.02, -0.03]], 0.04, dark, 0.006); g.add(gp); }
  g.userData.muzzle = barrel + 0.07;
  return g;
}

// ธนู: คันโค้งในระนาบ xy (คันอยู่ที่ x ≈ 0 โค้งไปทาง +x) สาย + ลูกธนูพาด (ชี้ +x)
function bow(fx, half, wood) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; pts.push(new THREE.Vector3(0.1 * (1 - t * t) - 0.03 * Math.abs(t) ** 3 * 0, t * half, 0)); }
  const tipCurl = (s) => new THREE.Vector3(-0.015, s * (half + 0.04), 0);
  const curve = new THREE.CatmullRomCurve3([tipCurl(-1), ...pts, tipCurl(1)]);
  g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(curve, 40, 0.014, 6, false)), mat(fx, wood, 0.6)));
  g.add(at(box(fx, 0.03, 0.1, 0.035), mat(fx, 0x2b1c14, 0.95), 0.1));
  // แฟนตาซี: เส้นอักขระเรืองแสงตามแขนธนู (สีธาตุใส่ใน enchant) · ปลอกทองกลางคัน + อัญมณี · ปีกใบมีดทองที่ปลายแขนทั้งสองข้าง
  const inlayPts = pts.map((p) => new THREE.Vector3(p.x + 0.012, p.y * 0.96, 0.012));
  const inlay = new THREE.Mesh(fx.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inlayPts), 40, 0.005, 4, false)), glow(fx, 0xffffff)); inlay.name = "inlay"; g.add(inlay);
  const gb = brass(fx);
  for (const y of [0.07, -0.07]) g.add(at(box(fx, 0.045, 0.025, 0.045), gb, 0.1, y));
  const gm = gem(fx, 0xffffff, 0.022, 0.12, 0, 0.026); gm.name = "inlay"; g.add(gm);
  for (const sg of [1, -1]) {
    const w = flat(fx, [[0, 0], [0.09, 0.03], [0.04, 0.0], [0.08, -0.05], [0.0, -0.02]], 0.008, gb, 0.002);
    w.position.set(-0.01, sg * (half - 0.02), 0); w.scale.y = sg; w.rotation.z = sg * 0.5; g.add(w);
    const w2 = flat(fx, [[0, 0], [0.07, 0.05], [0.02, 0.01]], 0.008, gb, 0.002);
    w2.position.set(0.05, sg * (half * 0.55), 0); w2.scale.y = sg; g.add(w2);
  }
  const str = fx.track(new THREE.BufferGeometry().setFromPoints([tipCurl(-1), new THREE.Vector3(-0.03, 0, 0), tipCurl(1)]));
  const strLine = new THREE.Line(str, fx.track(new THREE.LineBasicMaterial({ color: 0xe8e2d0, transparent: true }))); strLine.name = "string"; g.add(strLine);
  const arr = new THREE.Group(); arr.position.x = -0.03; arr.name = "nock";
  arr.add(at(cylX(fx, 0.007, 0.5), mat(fx, 0x8a5a32), 0.25));
  arr.add(at(coneX(fx, 0.018, 0.06, 6), metal(fx), 0.52));
  const fl = mat(fx, 0xd23a2a, 0.6);
  arr.add(at(box(fx, 0.08, 0.002, 0.035), fl, 0.05)); { const f2 = at(box(fx, 0.08, 0.002, 0.035), fl, 0.05); f2.rotation.x = Math.PI / 2; arr.add(f2); }
  g.add(arr);
  return g;
}
// หน้าไม้: ราง (stock) ตามแกน x · คันขวางที่ปลาย · สาย · ลูกดอกหน้าไม้ (bolt) · ไกปืน
function crossbow(fx, len, span, wood, pistol = false, heavy = false) {
  const g = new THREE.Group();
  const w = mat(fx, wood, 0.7), steel = metal(fx, 0x8f99a6), b = brass(fx);
  g.add(at(box(fx, len, 0.05, 0.04), w, len / 2 - 0.1));
  if (pistol) { const gr = at(box(fx, 0.05, 0.12, 0.035), w, -0.06, -0.07); gr.rotation.z = 0.35; g.add(gr); }
  else g.add(flat(fx, [[-0.1, 0.025], [-0.1, -0.025], [-0.3, -0.07], [-0.32, -0.02], [-0.3, 0.02]], 0.04, w, 0.005));
  const bx = len - 0.12;
  const arc = new THREE.CatmullRomCurve3([new THREE.Vector3(bx - 0.06, -span, 0), new THREE.Vector3(bx + 0.02, -span * 0.5, 0), new THREE.Vector3(bx + 0.04, 0, 0), new THREE.Vector3(bx + 0.02, span * 0.5, 0), new THREE.Vector3(bx - 0.06, span, 0)]);
  g.add(new THREE.Mesh(fx.track(new THREE.TubeGeometry(arc, 30, heavy ? 0.02 : 0.013, 6, false)), steel));
  const sx = bx - len * 0.45;
  const str = fx.track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(bx - 0.06, -span, 0.02), new THREE.Vector3(sx, 0, 0.02), new THREE.Vector3(bx - 0.06, span, 0.02)]));
  g.add(new THREE.Line(str, fx.track(new THREE.LineBasicMaterial({ color: 0xe8e2d0, transparent: true }))));
  const nock = new THREE.Group(); nock.name = "nock"; g.add(nock);
  nock.add(at(cylX(fx, 0.008, len * 0.5), mat(fx, 0x8a5a32), sx + len * 0.25, 0, 0.03));
  nock.add(at(coneX(fx, 0.016, 0.05, 6), metal(fx), sx + len * 0.5 + 0.02, 0, 0.03));
  g.add(at(box(fx, 0.05, 0.03, 0.05), b, sx, 0, 0.0));
  if (heavy) { g.add(at(cylX(fx, 0.03, 0.05, 10), steel, -0.05, 0, 0.05)); g.add(ring(fx, 0.04, 0.008, steel, bx + 0.08)); }
  g.add(at(box(fx, 0.01, 0.05, 0.01), steel, sx - 0.02, -0.045));
  const inl = at(box(fx, len * 0.8, 0.008, 0.003), glow(fx, 0xffffff), len * 0.4 - 0.1, 0, 0.022); inl.name = "inlay"; g.add(inl);
  const gm = gem(fx, 0xffffff, 0.026, bx - 0.02, 0, 0.035); gm.name = "inlay"; g.add(gm);
  for (const sg of [1, -1]) {
    const w = flat(fx, [[0, 0], [0.1, 0.02], [0.05, 0.0], [0.09, -0.04], [0.0, -0.015]], 0.008, b, 0.002);
    w.position.set(bx - 0.07, sg * span, 0); w.scale.y = sg; w.rotation.z = sg * 0.9; g.add(w);
  }
  return g;
}

// ---------------- ธาตุ + ตกแต่งแฟนตาซี ----------------
// [ธาตุ, สี] ของแต่ละอาวุธ (ใช้ทั้งโมเดลและเอฟเฟกต์ตอนโดนใน effects.js)
export const WEAPON_THEME = {
  club: ["earth", 0xd08a3a], greatclub: ["earth", 0xc2763a], handaxe: ["fire", 0xff6a2a], javelin: ["storm", 0x8fd8ff],
  lighthammer: ["storm", 0x9fc8ff], mace: ["holy", 0xffd66a], sickle: ["nature", 0x7ee05a], spear: ["wind", 0xcff6ff],
  quarterstaff: ["arcane", 0x5fe0ff], dagger: ["shadow", 0xb86bff],
  battleaxe: ["fire", 0xff5a1a], flail: ["blood", 0xff3a4a], glaive: ["frost", 0x9fe6ff], greataxe: ["blood", 0xff2a2a],
  greatsword: ["holy", 0xfff0a0], halberd: ["storm", 0x7fb8ff], lance: ["holy", 0xffe08a], longsword: ["frost", 0x8fdcff],
  maul: ["earth", 0xe09a4a], morningstar: ["fire", 0xff7a3a], pike: ["wind", 0xd8fff4], rapier: ["arcane", 0xff7ad8],
  scimitar: ["wind", 0x7fffd0], shortsword: ["arcane", 0x6aa8ff], trident: ["water", 0x3fc8ff], warpick: ["shadow", 0x9a6bff],
  warhammer: ["storm", 0x6fe3ff],
  dart: ["poison", 0x8cff5a], shortbow: ["nature", 0x8fe06a], longbow: ["wind", 0xe0fff8], lightxbow: ["fire", 0xff8a3a],
  handxbow: ["shadow", 0xc07aff], heavyxbow: ["storm", 0x8fc8ff], pistol: ["arcane", 0x6fd8ff], musket: ["fire", 0xff8a3a],
  sling: ["earth", 0xffb060], blowgun: ["poison", 0x8cff5a], net: ["nature", 0xd8c08a],
  revolver: ["fire", 0xffa040], huntingrifle: ["wind", 0xd8fff4], shotgun: ["fire", 0xff7030],
  laserpistol: ["storm", 0xff3a5a], laserrifle: ["storm", 0x4affd0], grenade: ["fire", 0xff8a2a], bomb: ["fire", 0xff6a1a], dynamite: ["fire", 0xffb02a],
  shield: ["holy", 0x8fe8ff], claw: ["blood", 0xff4a5a], bite: ["poison", 0x9aff6a],
};
// ตกแต่ง: ใบมีด/ใบขวานมีออร่าสีธาตุรอบขอบ + อักขระเรืองแสงกลางใบ 2 หน้า + เหล็กอมสีธาตุ
// + อัญมณีสีธาตุที่ท้ายด้าม + ประกายเล็ก ๆ ลอยรอบหัวอาวุธ · userData.aura = วัสดุออร่า (effects ใช้ทำให้กระพริบ)
function enchant(fx, g, color) {
  const auraMat = fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  auraMat.userData.glowBase = 0.5;   // setOpacity ใน effects คูณค่านี้แทนการตั้งเป็น 1
  const runeMat = fx.track(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35), transparent: true, opacity: 0.95 }));
  g.traverse((o) => { if (o.isMesh && o.name === "inlay") o.material = runeMat; });
  const blades = [];
  g.traverse((o) => { if (o.isMesh && o.userData.blade) blades.push(o); });
  for (const b of blades) {
    b.geometry.computeBoundingBox();
    const bb = b.geometry.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    if (b.material.emissive) { b.material = b.material.clone(); fx.track(b.material); b.material.emissive.set(color); b.material.emissiveIntensity = 0.22; }
    for (const [s, op] of [[1.18, 1], [1.4, 0.45]]) {           // ออร่า 2 ชั้นรอบขอบใบ
      const m = new THREE.Mesh(b.geometry, op === 1 ? auraMat : auraMat.clone());
      if (op !== 1) { fx.track(m.material); m.material.opacity = 0.2; m.material.userData = { glowBase: 0.2 }; }
      m.scale.set(1 + (s - 1) * 0.5, s, 1.3); m.position.copy(c).multiply(new THREE.Vector3(1 - m.scale.x, 1 - m.scale.y, 0));
      m.renderOrder = -1; b.add(m);
    }
    // อักขระ: ขีดสั้นเรียงตามแกนยาวของใบ
    const long = sz.x >= sz.y, n = Math.max(3, Math.min(9, Math.round((long ? sz.x : sz.y) / 0.06)));
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      for (const z of [1, -1]) {
        const r = new THREE.Mesh(fx.track(new THREE.BoxGeometry(long ? 0.022 : 0.008, long ? 0.008 : 0.022, 0.002)), runeMat);
        r.position.set(long ? bb.min.x + sz.x * (0.12 + 0.7 * k) : c.x, long ? c.y : bb.min.y + sz.y * (0.12 + 0.7 * k), z * (b.userData.blade / 2 + 0.006));
        r.rotation.z = (i % 3 - 1) * 0.6; b.add(r);
      }
    }
  }
  // เหล็ก/ทองเหลืองทุกชิ้นอมสีธาตุนิด ๆ (อาวุธทื่อที่ไม่มีใบก็ดูมีมนตร์)
  const seen = new Set();
  g.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.emissive || seen.has(o.material) || o.material.metalness < 0.3) return;
    seen.add(o.material); o.material.emissive.lerp(new THREE.Color(color), 0.5); o.material.emissiveIntensity = Math.max(o.material.emissiveIntensity, 0.3);
  });
  const box = new THREE.Box3().setFromObject(g), len = box.max.x - box.min.x;
  const gemM = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(Math.max(0.025, len * 0.025))), runeMat);
  gemM.position.set(box.min.x + 0.01, 0, 0); gemM.scale.set(1.4, 1, 1); g.add(gemM);
  const halo = new THREE.Mesh(fx.track(new THREE.SphereGeometry(Math.max(0.04, len * 0.04), 10, 8)), auraMat); halo.position.copy(gemM.position); g.add(halo);
  // ประกายลอยรอบหัวอาวุธ (ส่วน 30% หน้าสุด)
  const motes = new THREE.Group(); motes.name = "motes";
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.012)), runeMat);
    const a = (i / 6) * Math.PI * 2;
    m.position.set(box.max.x - len * (0.08 + 0.22 * ((i * 0.37) % 1)), Math.cos(a) * (box.max.y - box.min.y) * 0.7, Math.sin(a) * 0.06);
    motes.add(m);
  }
  g.add(motes);
  g.userData.aura = auraMat;
  return g;
}
export const WEAPON_MODELS = Object.fromEntries(Object.entries(RAW).map(([id, make]) => [id, (fx) => enchant(fx, make(fx), (WEAPON_THEME[id] || [0, 0x9fe8ff])[1])]));
