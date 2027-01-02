// ===============================================================
//  Invoker FX — เอนจินเอฟเฟกต์ 3D (Three.js)
//  ทุกเวทสร้างใน "หน่วยรัศมี": รัศมีเวท = 1, แกน z = ความสูงจากพื้น
//  แล้ว stage จะย่อ/ขยายตามขนาดจริงบนจอ (pixel) ให้เอง
// ===============================================================
import * as THREE from "three";
import { WEAPON_MODELS, WEAPON_THEME } from "./weapons3d.js?v=2.46.1";

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => (x !== x ? 0 : Math.max(0, Math.min(1, x))); // NaN → 0
const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);
const easeIn = (k) => Math.pow(clamp01(k), 3);
const easeOutBack = (k) => {
  k = clamp01(k);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};
const seg = (t, a, b) => (a === Infinity ? 0 : clamp01((t - a) / (b - a))); // 0..1 ระหว่างเวลา a→b (ยังไม่ถึงเวลาที่ไม่มีกำหนด = 0)
const C = (hex) => new THREE.Color(hex);

// ---------------------------------------------------------------
//  Textures (วาดด้วย canvas ไม่ต้องโหลดไฟล์)
// ---------------------------------------------------------------
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}
let TEX = null;
function textures() {
  if (TEX) return TEX;
  TEX = {
    glow: canvasTex(64, 64, (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.2, "rgba(255,255,255,0.75)");
      gr.addColorStop(0.5, "rgba(255,255,255,0.2)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }),
    smoke: canvasTex(128, 128, (g, s) => {
      for (let i = 0; i < 14; i++) {
        const x = s / 2 + rand(-s * 0.18, s * 0.18), y = s / 2 + rand(-s * 0.18, s * 0.18);
        const r = rand(s * 0.15, s * 0.32);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, "rgba(255,255,255,0.22)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
      }
    }),
    ring: canvasTex(256, 256, (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(0.7, "rgba(255,255,255,0)");
      gr.addColorStop(0.86, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.92, "rgba(255,255,255,0.5)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }),
    // สี่เหลี่ยมขอบนุ่ม (ใช้กับพื้นที่แบบบล็อก)
    square: canvasTex(64, 64, (g, s) => {
      const e = 5;
      for (let i = 0; i < e; i++) { g.fillStyle = `rgba(255,255,255,${((i + 1) / e) * 0.9})`; g.fillRect(i, i, s - 2 * i, s - 2 * i); }
      g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(e, e, s - 2 * e, s - 2 * e);
    }),
    disc: canvasTex(128, 128, (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.6, "rgba(255,255,255,0.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }),
    // วงเวทพิธีกรรม: วงซ้อน 2 ชั้น ดาวหกแฉก และอักษรรูนรอบวง
    sigil: canvasTex(512, 512, (g, s) => {
      const c = s / 2;
      g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineCap = "round";
      const circ = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); };
      circ(s * 0.47, 6); circ(s * 0.43, 3); circ(s * 0.3, 4); circ(s * 0.27, 2);
      // อักษรรูนระหว่างวงนอก
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, r = s * 0.39;
        g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a + Math.PI / 2);
        g.lineWidth = 3; g.beginPath();
        const k = i % 4, h = s * 0.03;
        g.moveTo(0, -h); g.lineTo(0, h);
        if (k === 0) { g.moveTo(-h * 0.6, -h * 0.3); g.lineTo(h * 0.6, h * 0.3); }
        if (k === 1) { g.moveTo(0, -h); g.lineTo(h * 0.7, -h * 0.2); g.lineTo(0, h * 0.4); }
        if (k === 2) { g.moveTo(-h * 0.6, h); g.lineTo(0, 0); g.lineTo(h * 0.6, h); }
        if (k === 3) { g.moveTo(-h * 0.6, -h * 0.5); g.lineTo(h * 0.6, -h * 0.5); g.moveTo(-h * 0.6, h * 0.5); g.lineTo(h * 0.6, h * 0.5); }
        g.stroke(); g.restore();
      }
      // ดาวหกแฉก (สามเหลี่ยมสองอันซ้อน)
      g.lineWidth = 4;
      for (const off of [0, Math.PI]) {
        g.beginPath();
        for (let i = 0; i <= 3; i++) { const a = off - Math.PI / 2 + (i / 3) * Math.PI * 2; const x = c + Math.cos(a) * s * 0.3, y = c + Math.sin(a) * s * 0.3; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      circ(s * 0.07, 3);
    }),
    // ไล่จากล่าง (ทึบ) ไปบน (โปร่ง) — ใช้กับลำแสง
    beam: canvasTex(8, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.6, "rgba(255,255,255,0.7)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }),
  };
  return TEX;
}

// ---------------------------------------------------------------
//  Particle system (CPU) — จุดเรืองแสงขนาดตามมุมมอง 3D
// ---------------------------------------------------------------
const PVS = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 color;
  uniform float uPx;
  uniform float uD;
  uniform float uDpr;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(0.0, size * uPx * uD * uDpr / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;
const PFS = /* glsl */ `
  uniform sampler2D map;
  uniform float uFade;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha * uFade);
    if (gl_FragColor.a < 0.003) discard;
  }
`;

class Particles {
  constructor(max, { tex, blending = THREE.AdditiveBlending } = {}) {
    this.max = max;
    this.next = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.orbit = new Float32Array(max);
    this.dead = new Uint8Array(max).fill(1);
    this.aliveCount = 0;

    const geo = new THREE.BufferGeometry();
    const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", dyn(this.pos, 3));
    geo.setAttribute("color", dyn(this.col, 3));
    geo.setAttribute("size", dyn(this.size, 1));
    geo.setAttribute("alpha", dyn(this.alpha, 1));
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex || textures().glow },
        uPx: { value: 1 }, uD: { value: 1 }, uDpr: { value: 1 }, uFade: { value: 1 },
      },
      vertexShader: PVS,
      fragmentShader: PFS,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
  }

  emit(o) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    const i3 = i * 3;
    if (this.dead[i]) this.aliveCount++;
    this.pos[i3] = o.x || 0; this.pos[i3 + 1] = o.y || 0; this.pos[i3 + 2] = o.z || 0;
    this.vel[i3] = o.vx || 0; this.vel[i3 + 1] = o.vy || 0; this.vel[i3 + 2] = o.vz || 0;
    // ShaderMaterial ไม่แปลงสีให้อัตโนมัติ จึงแปลงกลับเป็น sRGB เอง
    const c = TMP_COLOR.copy(o.color || WHITE).convertLinearToSRGB();
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.life[i] = 0;
    this.ttl[i] = o.ttl || 1;
    this.s0[i] = o.size ?? 0.1;
    this.s1[i] = o.size1 ?? this.s0[i];
    this.a0[i] = o.alpha ?? 1;
    this.drag[i] = o.drag || 0;
    this.grav[i] = o.grav || 0;
    this.orbit[i] = o.orbit || 0;
    this.dead[i] = 0;
  }

  update(dt) {
    const { pos, vel } = this;
    for (let i = 0; i < this.max; i++) {
      if (this.dead[i]) continue;
      this.life[i] += dt;
      const k = this.life[i] / this.ttl[i];
      if (k >= 1) { this.dead[i] = 1; this.alpha[i] = 0; this.aliveCount--; continue; }
      const i3 = i * 3;
      if (this.orbit[i] !== 0) {
        const a = this.orbit[i] * dt, ca = Math.cos(a), sa = Math.sin(a);
        const x = pos[i3], y = pos[i3 + 1];
        pos[i3] = x * ca - y * sa; pos[i3 + 1] = x * sa + y * ca;
        const vx = vel[i3], vy = vel[i3 + 1];
        vel[i3] = vx * ca - vy * sa; vel[i3 + 1] = vx * sa + vy * ca;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      vel[i3] *= d; vel[i3 + 1] *= d; vel[i3 + 2] *= d;
      vel[i3 + 2] += this.grav[i] * dt;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 2] < 0 && this.grav[i] < 0) { pos[i3 + 2] = 0; vel[i3 + 2] *= -0.3; }
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      this.alpha[i] = this.a0[i] * Math.min(1, k * 7) * (1 - k);
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = true; a.color.needsUpdate = true;
    a.size.needsUpdate = true; a.alpha.needsUpdate = true;
  }
}
const WHITE = new THREE.Color(1, 1, 1);
const TMP_COLOR = new THREE.Color();

// ---------------------------------------------------------------
//  Helper objects
// ---------------------------------------------------------------
function flatMat(tex, color, opacity = 1, blending = THREE.AdditiveBlending) {
  return new THREE.MeshBasicMaterial({
    map: tex, color, transparent: true, opacity, blending,
    depthWrite: false, side: THREE.DoubleSide,
  });
}
// แผ่นเรียบบนพื้น (หันหน้าเข้ากล้อง)
// ---- พอร์ตจาก RitualVFX (HLSL → GLSL): RV_Heat, RV_Grow, RV_Constellation
// MIT License · Copyright (c) 2026 Mert Yorulmaz (Devotia 3D) · github.com/MertYorulmaz/RitualVFX (Shaders/RitualFX.ush)
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files
// (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge,
// publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
// subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or
// substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
const rvGrow = (t, len) => { const x = Math.min(1, Math.max(0, t / len)); return x <= 0 ? 0 : 1 + 1.9 * Math.pow(x - 1, 3) + 0.9 * Math.pow(x - 1, 2); };   // โตแบบสปริง เกินนิดเดียว
const RV_GLSL = `
float RV_Band(float x, float e) { return smoothstep(e - .075, e + .075, x); }
vec3 RV_Hash3(float n) { return fract(sin(vec3(n, n + 17.3, n + 41.9) * vec3(127.1, 311.7, 74.7)) * 43758.5453); }
vec3 RV_Heat(float h, vec3 Ink, vec3 Body, vec3 Hot, float Gain) {
  vec3 c = Ink * .6; c = mix(c, Body * .62, RV_Band(h, .13)); c = mix(c, Body * 1.15, RV_Band(h, .34));
  c = mix(c, mix(Body, Hot, .48) * 1.7, RV_Band(h, .58)); return mix(c, Hot * (1.1 + Gain * .24), RV_Band(h, .80));
}
vec2 RV_Constellation(vec2 p, float Width, float Time) {
  vec2 o = vec2(0.); vec2 i = floor(p);
  for (int k = 0; k < 9; ++k) {
    vec2 a = i + vec2(float(k - (k / 3) * 3) - 1., float(k / 3) - 1.);
    vec3 h = RV_Hash3(dot(a, vec2(7.13, 57.7)) + 3.1);
    vec2 A = a + .5 + (h.xy - .5) * .8; float d = length(p - A); float on = step(.35, h.z);
    o.x += on * exp(-d * d / (Width * Width * (1.5 + 14. * h.z * h.z))) * (.6 + .4 * sin(Time * (1.5 + 3. * h.x) + h.y * 40.));
    for (int q = 0; q < 2; ++q) {
      vec2 b = a + (q == 1 ? vec2(0., 1.) : vec2(1., 0.));
      vec3 g = RV_Hash3(dot(b, vec2(7.13, 57.7)) + 3.1);
      if (on < .5 || g.z < .35 || fract(h.x * 13. + float(q) * .37) > .62) continue;
      vec2 B = b + .5 + (g.xy - .5) * .8, e = B - A; float t = clamp(dot(p - A, e) / dot(e, e), 0., 1.);
      o.y = max(o.y, exp(-length(p - A - e * t) / (Width * .55)));
    }
  }
  return o;
}`;
// แกนวงเวท: จานแดงเข้ม + กลุ่มดาวเชื่อมเส้น (RV_Constellation) ลงสีด้วย RV_Heat
function ritualCoreMat(fx) {
  return fx.track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: RV_GLSL + `
      uniform float uTime, uOpacity, uHeat; varying vec2 vUv;
      void main(){
        vec2 q = vUv * 2. - 1.; float r = length(q);
        float disc = smoothstep(1., .93, r);
        vec2 c = RV_Constellation(q * 3.2 + 7.3, .09, uTime);
        float h = .16 + .22 * (1. - r) + .55 * c.y + .9 * c.x + .35 * uHeat;
        vec3 col = RV_Heat(h, vec3(.16, .01, .05), vec3(.62, .07, .16), vec3(1., .78, .45), 1. + uHeat * 2.);
        float rim = smoothstep(.82, .97, r) * disc;
        col += vec3(1., .6, .25) * rim * .6;
        gl_FragColor = vec4(col, disc * uOpacity);
      }`,
  }));
}
// วงเวทพิธีกรรม (Sun Strike v2.37) — 4 ชั้นแยกกันหมุน: หนามแสงอาทิตย์+แถบกากบาท+เหรียญวง / วงอักษรรูน / ดาว+วงใน / แกนแดงเข้ม+เส้นสายฟ้า
let RITUAL = null;
function ritualTex() {
  if (RITUAL) return RITUAL;
  const S = 1024, c = S / 2, R = S / 2;
  const glowStroke = (g, path, w) => {           // เส้นเรือง: ชั้นเบลอกว้าง + เส้นคม
    g.save(); g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = w * 3.2; g.shadowColor = "#fff"; g.shadowBlur = w * 5; path(); g.stroke(); g.restore();
    g.save(); g.strokeStyle = "#fff"; g.lineWidth = w; path(); g.stroke(); g.restore();
  };
  const circ = (g, r, w) => glowStroke(g, () => { g.beginPath(); g.arc(c, c, r, 0, TAU); }, w);
  const outer = canvasTex(S, S, (g) => {
    g.lineCap = "round"; g.lineJoin = "round";
    // หนามแสงอาทิตย์รอบนอก (เปลวแหลมสลับยาวสั้น)
    glowStroke(g, () => {
      g.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU, a2 = ((i + 0.5) / 72) * TAU, a3 = ((i + 1) / 72) * TAU;
        const tip = R * (i % 3 === 0 ? 0.985 : i % 3 === 1 ? 0.93 : 0.9), base = R * 0.84;
        const p = (ang, r) => [c + Math.cos(ang) * r, c + Math.sin(ang) * r];
        const [x0, y0] = p(a, base), [x1, y1] = p(a2 + 0.02, tip), [x2, y2] = p(a3, base);
        g.moveTo(x0, y0); g.quadraticCurveTo(...p(a2 - 0.01, base + (tip - base) * 0.55), x1, y1); g.quadraticCurveTo(...p(a2 + 0.03, base + (tip - base) * 0.4), x2, y2);
      }
    }, 3);
    circ(g, R * 0.835, 5); circ(g, R * 0.8, 2.5); circ(g, R * 0.7, 2.5); circ(g, R * 0.67, 5);
    // แถบกากบาท XXXX ระหว่างวง
    glowStroke(g, () => {
      g.beginPath();
      const n = 110, r0 = R * 0.705, r1 = R * 0.795;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        if (i % 14 >= 12) continue;          // ช่องว่างให้เหรียญวง
        g.moveTo(c + Math.cos(a0) * r0, c + Math.sin(a0) * r0); g.lineTo(c + Math.cos(a1) * r1, c + Math.sin(a1) * r1);
        g.moveTo(c + Math.cos(a0) * r1, c + Math.sin(a0) * r1); g.lineTo(c + Math.cos(a1) * r0, c + Math.sin(a1) * r0);
      }
    }, 2.2);
    // เหรียญวงเล็ก 8 จุด (วงซ้อน + ดาวแปดแฉก)
    for (let k = 0; k < 8; k++) {
      const a = ((k * 14 + 13) / 110) * TAU, x = c + Math.cos(a) * R * 0.75, y = c + Math.sin(a) * R * 0.75, m = R * 0.055;
      glowStroke(g, () => { g.beginPath(); g.arc(x, y, m, 0, TAU); g.moveTo(x + m * 0.65, y); g.arc(x, y, m * 0.65, 0, TAU); }, 2.5);
      glowStroke(g, () => { g.beginPath(); for (let j = 0; j < 8; j++) { const b = (j / 8) * TAU; g.moveTo(x, y); g.lineTo(x + Math.cos(b) * m * 0.62, y + Math.sin(b) * m * 0.62); } }, 1.6);
    }
  });
  const runes = canvasTex(S, S, (g) => {
    g.lineCap = "round"; g.lineJoin = "round";
    circ(g, R * 0.63, 2.5); circ(g, R * 0.6, 1.5); circ(g, R * 0.47, 1.5); circ(g, R * 0.445, 3);
    // อักษรรูนสุ่มแบบเส้น (คงที่ด้วย seed)
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, r = R * 0.535, h = R * 0.038;
      g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a + Math.PI / 2);
      glowStroke(g, () => {
        g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h);
        const k = (rnd() * 6) | 0;
        if (k === 0) { g.moveTo(0, -h * 0.3); g.lineTo(h * 0.7, -h); g.moveTo(0, h * 0.2); g.lineTo(-h * 0.7, -h * 0.4); }
        if (k === 1) { g.moveTo(-h * 0.7, -h * 0.6); g.lineTo(h * 0.7, -h * 0.6); g.moveTo(0, h); g.lineTo(h * 0.6, h * 0.4); }
        if (k === 2) { g.moveTo(0, -h); g.lineTo(h * 0.7, -h * 0.3); g.lineTo(0, h * 0.3); }
        if (k === 3) { g.moveTo(-h * 0.6, h); g.lineTo(0, 0); g.lineTo(h * 0.6, h); g.moveTo(-h * 0.5, -h * 0.5); g.lineTo(h * 0.5, -h * 0.5); }
        if (k === 4) { g.moveTo(h * 0.7, -h); g.lineTo(-h * 0.5, 0); g.lineTo(h * 0.7, h); }
        if (k === 5) { g.moveTo(-h * 0.6, -h * 0.2); g.lineTo(h * 0.6, h * 0.2); g.moveTo(-h * 0.6, h * 0.5); g.lineTo(h * 0.6, h * 0.9); }
      }, 2.4);
      g.restore();
    }
  });
  const inner = canvasTex(S, S, (g) => {
    g.lineCap = "round"; g.lineJoin = "round";
    circ(g, R * 0.42, 3); circ(g, R * 0.29, 5); circ(g, R * 0.265, 2);
    // ดาวแปดแฉก {8/3} + สามเหลี่ยมแหลมยาวยื่นออก
    glowStroke(g, () => {
      g.beginPath();
      for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + ((i * 3) % 8) / 8 * TAU, x = c + Math.cos(a) * R * 0.42, y = c + Math.sin(a) * R * 0.42; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    }, 3);
    glowStroke(g, () => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i / 8) * TAU + TAU / 16, w = 0.09;
        g.moveTo(c + Math.cos(a - w) * R * 0.3, c + Math.sin(a - w) * R * 0.3); g.lineTo(c + Math.cos(a) * R * 0.44, c + Math.sin(a) * R * 0.44); g.lineTo(c + Math.cos(a + w) * R * 0.3, c + Math.sin(a + w) * R * 0.3);
      }
    }, 2);
  });
  const core = canvasTex(512, 512, (g, s) => {      // แกนแดงเข้ม (NormalBlending) + ลายเส้นสายฟ้า/กลุ่มดาว
    const k = s / 2;
    const gr = g.createRadialGradient(k, k, 0, k, k, k);
    gr.addColorStop(0, "rgba(120,20,40,0.95)"); gr.addColorStop(0.85, "rgba(70,8,24,0.95)"); gr.addColorStop(1, "rgba(40,4,14,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(k, k, k, 0, TAU); g.fill();
  });
  const veins = canvasTex(512, 512, (g, s) => {
    const k = s / 2; let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.lineCap = "round"; g.strokeStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = 8;
    const pts = []; for (let i = 0; i < 16; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * k * 0.8; pts.push([k + Math.cos(a) * r, k + Math.sin(a) * r]); }
    g.lineWidth = 2;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < k * 0.45 && rnd() < 0.6) { g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[j]); g.stroke(); }
    }
    for (const p of pts) { g.beginPath(); g.arc(p[0], p[1], 4, 0, TAU); g.fillStyle = "#fff"; g.fill(); }
  });
  RITUAL = { outer, runes, inner, core, veins };
  return RITUAL;
}
function plane(tex, color, size = 1, opacity = 1, blending) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flatMat(tex, color, opacity, blending));
  m.scale.setScalar(size);
  return m;
}
// ทรงกระบอกเปิดหัวท้าย แกนชี้ขึ้น z, ฐานอยู่ที่ z=0
function beam(color, opacity = 1) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.5);
  return new THREE.Mesh(geo, flatMat(textures().beam, color, opacity));
}
// ทรงกลมขอบเรือง (fresnel)
function fresnelSphere(color, opacity = 1) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: C(color).convertLinearToSRGB() }, uOpacity: { value: opacity } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
        gl_FragColor = vec4(uColor * (0.35 + f * 1.6), (0.12 + f * 0.9) * uOpacity);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat);
}

// ---------- EMP แบบริบบิ้นพลังรุ้ง (v2.31) ----------
// ทรงกลม/โดมพลังผิวลายหินอ่อนรุ้ง ฟ้า-ชมพู-ม่วง ขอบเรืองแสง ไหลวนตามเวลา · uDark = เปลี่ยนเป็นม่วงเข้มตอนท้าย
function iriSphere() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uDark: { value: 0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vP = position; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime, uOpacity, uDark; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float n3(vec3 p) { return sin(p.x * 3.1 + sin(p.y * 2.3 + uTime * 1.3) * 1.7) * sin(p.y * 2.7 + sin(p.z * 3.3 - uTime) * 1.5) * sin(p.z * 2.9 + sin(p.x * 1.9 + uTime * 0.7) * 1.3); }
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 2.0);
        float m = n3(vP * 2.2) * 0.5 + 0.5, m2 = n3(vP * 4.7 + 3.0) * 0.5 + 0.5;
        vec3 cyan = vec3(0.45, 0.95, 1.0), pink = vec3(1.0, 0.45, 0.85), vio = vec3(0.55, 0.35, 1.0), deep = vec3(0.35, 0.08, 0.6);
        vec3 col = mix(mix(cyan, pink, smoothstep(0.3, 0.7, m)), vio, smoothstep(0.55, 0.95, m2));
        col = mix(col, deep, uDark * 0.85);
        float vein = smoothstep(0.92, 1.0, 1.0 - abs(m - 0.5) * 2.0) * 0.8;   // เส้นสายพลังเรืองแสงบนผิว
        gl_FragColor = vec4(col * (0.4 + f * 0.95 + vein * 0.8) , (0.2 + f * 0.6 + vein * 0.4) * uOpacity);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), mat);
}
// ริบบิ้นแสงแบน ๆ ตามเส้นทางจุด (อัปเดตทุกเฟรม) · หัวสว่าง หางจางหาย · สีไล่จาก c0 (หัว) ไป c1
class Ribbon {
  constructor(n, c0, c1) {
    this.n = n; this.c0 = C(c0); this.c1 = C(c1);
    this.pos = new Float32Array(n * 2 * 3); this.col = new Float32Array(n * 2 * 3);
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.t = new THREE.Vector3(); this.s = new THREE.Vector3(); this.view = new THREE.Vector3(0, -0.35, 1).normalize(); this.tmp = new THREE.Color();
  }
  // pts: Vector3[n] จากหัว (0) ไปหาง · width(k) ความกว้างที่สัดส่วน k · bright 0..1
  set(pts, width, bright = 1) {
    const { n, pos, col, t, s, view, tmp } = this;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      t.subVectors(q, o); if (t.lengthSq() < 1e-9) t.set(1, 0, 0); t.normalize();
      s.crossVectors(t, view); if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize();
      const k = i / (n - 1), w = width(k);
      pos[i * 6] = p.x + s.x * w; pos[i * 6 + 1] = p.y + s.y * w; pos[i * 6 + 2] = p.z + s.z * w;
      pos[i * 6 + 3] = p.x - s.x * w; pos[i * 6 + 4] = p.y - s.y * w; pos[i * 6 + 5] = p.z - s.z * w;
      tmp.copy(this.c0).lerp(this.c1, Math.min(1, k * 1.6)).multiplyScalar(bright * (1 - k) ** 1.4 * (k < 0.05 ? k / 0.05 * 0.6 + 0.4 : 1));
      for (const j of [0, 3]) { col[i * 6 + j] = tmp.r; col[i * 6 + j + 1] = tmp.g; col[i * 6 + j + 2] = tmp.b; }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

// เส้นสายฟ้า
class Bolt {
  constructor(color, segs = 14) {
    this.segs = segs;
    this.arr = new Float32Array((segs + 1) * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.arr, 3).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.line.frustumCulled = false;
    this.pts = [];
  }
  set(a, b, jitter) {
    this.pts.length = 0;
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const p1 = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
    if (p1.lengthSq() < 1e-6) p1.set(1, 0, 0);
    const p2 = new THREE.Vector3().crossVectors(dir, p1).normalize();
    for (let i = 0; i <= this.segs; i++) {
      const t = i / this.segs;
      const amp = Math.sin(Math.PI * t) * jitter * len;
      const p = new THREE.Vector3().lerpVectors(a, b, t)
        .addScaledVector(p1, rand(-amp, amp)).addScaledVector(p2, rand(-amp, amp));
      this.pts.push(p);
      this.arr[i * 3] = p.x; this.arr[i * 3 + 1] = p.y; this.arr[i * 3 + 2] = p.z;
    }
    this.line.geometry.attributes.position.needsUpdate = true;
  }
}
function iceMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xc8f2ff, emissive: 0x2f7fc4, emissiveIntensity: 0.55,
    roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.88, flatShading: true,
  });
}
// หนาม/แท่งที่ชี้ไปทาง dir, ฐานอยู่ที่ (x,y,0)
function spike(geo, mat, x, y, dir, width) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.5;
  m.scale.set(width, 1, width);
  g.add(m);
  g.position.set(x, y, 0);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.scale.set(1, 0.0001, 1);
  return g;
}

// ===============================================================
//  เวททั้ง 10 — แต่ละตัวรับ fx (context) แล้วคืน {duration, update}
// ===============================================================

// ===============================================================
//  อาวุธ D&D: โมเดลเฉพาะ + ธาตุแฟนตาซีของแต่ละอาวุธ (Attack FX v2.25)
//  fx.weapon = id อาวุธจากเมนู (spells.js WEAPONS) · ท่าโจมตีเดิมเรียก wmodel(fx, buildXxx) แทน buildXxx(fx)
//  → ถ้าอาวุธมีโมเดลใหม่ จะย่อ/ขยายให้ยาวเท่าโมเดลเดิมและปลายตรงกัน (ท่าทางเดิมใช้ได้ทันที)
//  → ธาตุ (THEME): เรืองแสงที่ปลายอาวุธ + ประกายตามรอยปลาย + ระเบิดธาตุตอนโดน (ทับบนเอฟเฟกต์เดิม)
// ===============================================================
const THEME = WEAPON_THEME;
const FIT = new Map();
function fitBox(builder) {
  if (!FIT.has(builder)) FIT.set(builder, new THREE.Box3().setFromObject(builder({ track: (x) => x })));
  return FIT.get(builder);
}
function wmodel(fx, builder, ...args) {
  const fb = fitBox(builder);
  const make = builder !== buildArrow && builder !== buildStone && builder !== buildNeedle && fx.weapon && WEAPON_MODELS[fx.weapon];   // ธนู/หน้าไม้: ลูกที่บินยังเป็นลูกธนู
  let g;
  if (!make) g = builder(fx, ...args);
  else {
    const HEAD = builder === buildHammer ? { maul: 0.64 }[fx.weapon] : undefined;   // ค้อนหัวทุบ: x กลางหัวในโมเดลใหม่
    const inner = make(fx);
    if (HEAD != null) inner.rotation.x = Math.PI / 2;   // หัวยาวตามแกน y → หมุนให้หน้าค้อนหันลงพื้น (ท่าทุบหมุนรอบแกน y)
    const mb = new THREE.Box3().setFromObject(inner);
    const BIG = { greatsword: 1.4, greataxe: 1.25, maul: 1.5, greatclub: 1.25, halberd: 1.15, glaive: 1.15 };   // อาวุธสองมือ: ใหญ่กว่าโมเดลเดิม (ปลายยังตรงเป้า)
    const k = (fb.max.x - fb.min.x) / Math.max(0.01, mb.max.x - mb.min.x) * (BIG[fx.weapon] || 1);
    if (HEAD != null) {   // กลางหัวค้อนใหม่ = ตำแหน่งหัวค้อนเดิม → หน้าค้อนลงตรงจุดโดนพอดี
      const kk = (HAMMER.headX - fb.min.x) / (HEAD - mb.min.x) * (BIG[fx.weapon] || 1);
      inner.scale.multiplyScalar(kk); inner.position.x = HAMMER.headX - HEAD * kk;
    } else { inner.scale.multiplyScalar(k); inner.position.x = fb.max.x - mb.max.x * k; }
    g = new THREE.Group(); g.add(inner);
    const th = THEME[fx.weapon], gm = gem(fx, th ? th[1] : 0x9fe8ff, 0.028, fb.max.x - (fb.max.x - fb.min.x) * 0.14, 0, 0.035);
    g.add(gm);
    g.userData = { rune: gm.material, glint: gm.material, runes: [gm.material], glows: [] };
  }
  if (!fx.model) { fx.model = g; fx.tipX = fb.max.x; }
  return g;
}
// เลเยอร์ธาตุ: ห่อ logic เดิม · จับจังหวะโดนจาก fx.flash / fx.shake ครั้งแรก (ไม่มี = 40% ของเวลา)
function elementLayer(fx, logic) {
  const th = THEME[fx.weapon]; if (!th || !logic) return logic;
  const [el, hex] = th, col = C(hex), white = C("#ffffff");
  const T = textures(), L = fx.travel || 0;
  const add = fx.particles(260), soft = fx.particles(90, { tex: T.smoke, blending: THREE.NormalBlending });
  const halo = fx.add(plane(T.glow, col, 0.01, 0)); halo.position.set(L, 0, 0.03);
  const rng = fx.add(plane(T.ring, col, 0.01, 0)); rng.position.set(L, 0, 0.02);
  const tipGlow = fx.add(plane(T.glow, col, 0.09, 0));
  const bolts = [];
  let hitAt = null, pend = false, lastT = 0;
  const of = fx.flash, os = fx.shake;
  fx.flash = (...a) => { pend = true; return of(...a); };
  fx.shake = (...a) => { pend = true; return os(...a); };
  const V = new THREE.Vector3(), prev = new THREE.Vector3(); let hasPrev = false;
  const tipPos = () => {
    if (!fx.model || !fx.model.parent) return null;
    V.set(fx.tipX || 0.5, 0, 0); fx.model.localToWorld(V); fx.root.worldToLocal(V); return V;
  };
  const r = Math.random;
  function burst() {
    const x = L, y = 0;
    for (let i = 0; i < 70; i++) {
      const a = r() * TAU, sp = 0.4 + r() * 1.8;
      const base = { x, y, z: 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: 0.5 + r() * 0.7, size: 0.04 + r() * 0.05, size1: 0, color: r() < 0.3 ? white : col };
      if (el === "fire") Object.assign(base, { vz: 0.6 + r() * 1.4, grav: 0.8, drag: 1.5, color: r() < 0.5 ? C("#ffd27a") : col });
      else if (el === "frost") Object.assign(base, { vz: r() * 0.8, drag: 3, size: 0.03 + r() * 0.04, color: r() < 0.5 ? white : col });
      else if (el === "holy") Object.assign(base, { vz: 0.5 + r() * 1.5, drag: 2, color: r() < 0.5 ? C("#fff6c8") : col });
      else if (el === "nature") Object.assign(base, { vz: 0.3 + r() * 0.8, grav: -0.6, drag: 1.2, size: 0.05 + r() * 0.04 });
      else if (el === "blood") Object.assign(base, { vz: 0.8 + r() * 1.8, grav: -6, drag: 0.6, size: 0.03 + r() * 0.03, color: r() < 0.6 ? C("#b3001b") : col });
      else if (el === "poison") Object.assign(base, { vz: 0.2 + r() * 0.6, grav: 0.4, drag: 2.5, size: 0.05 + r() * 0.06 });
      else if (el === "earth") Object.assign(base, { vz: 1 + r() * 2, grav: -7, drag: 0.4, size: 0.025 + r() * 0.03, color: r() < 0.6 ? C("#6b5340") : col });
      else if (el === "water") Object.assign(base, { vz: 1 + r() * 1.8, grav: -6, drag: 0.5, color: r() < 0.5 ? C("#e8fbff") : col });
      else if (el === "wind") { const b = a + Math.PI / 2; Object.assign(base, { vx: Math.cos(b) * sp * 1.4 + Math.cos(a) * 0.5, vy: Math.sin(b) * sp * 1.4 + Math.sin(a) * 0.5, drag: 2.2 }); }
      else if (el === "shadow") Object.assign(base, { vz: 0.2 + r() * 0.6, drag: 2.4, color: r() < 0.5 ? C("#2a0f3a") : col });
      else Object.assign(base, { vz: r() * 1.2, drag: 1.8 });   // arcane / storm
      add.emit(base);
    }
    const smokeCol = { fire: "#5a2a14", frost: "#dff6ff", poison: "#3f7a2a", shadow: "#1a0a26", earth: "#7a6450", water: "#bfeaff", holy: "#fff2c0", blood: "#4a0a10" }[el];
    if (smokeCol) for (let i = 0; i < 18; i++) {
      const a = r() * TAU;
      soft.emit({ x: x + Math.cos(a) * 0.1, y: y + Math.sin(a) * 0.1, z: 0.05, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6, vz: 0.2, drag: 2, ttl: 0.9 + r() * 0.6, size: 0.25, size1: 0.6, color: C(smokeCol), alpha: 0.5 });
    }
    if (el === "storm" || el === "arcane") for (let i = 0; i < (el === "storm" ? 5 : 3); i++) {
      const pts = [], a = r() * TAU, len = 0.4 + r() * 0.5;
      for (let k = 0; k <= 7; k++) pts.push(new THREE.Vector3(x + Math.cos(a) * len * k / 7 + (r() - 0.5) * 0.08, y + Math.sin(a) * len * k / 7 + (r() - 0.5) * 0.08, 0.06 + (el === "storm" ? 0 : k * 0.04)));
      const ln = new THREE.Line(fx.track(new THREE.BufferGeometry().setFromPoints(pts)), fx.track(new THREE.LineBasicMaterial({ color: hex, transparent: true, blending: THREE.AdditiveBlending })));
      fx.add(ln); bolts.push({ ln, a, len });
    }
  }
  const dur = logic.duration;
  return {
    ...logic,
    update(t) {
      const dt = Math.max(0, t - lastT); lastT = t;
      logic.update(t);
      if (fx.model) {   // ประกายรอบหัวอาวุธหมุน + ออร่ากระพริบ
        const mo = fx.model.getObjectByName("motes"); if (mo) mo.rotation.x = t * 3;
      }
      if (hitAt == null && (pend || (dur && t > dur * 0.4))) { hitAt = t; burst(); }
      // ปลายอาวุธเรืองแสง + ประกายตามรอย
      const p = tipPos();
      const fade = dur ? 1 - Math.min(1, Math.max(0, (t - dur * 0.7) / (dur * 0.25))) : 1;
      if (p && fx.model.visible !== false) {
        tipGlow.position.copy(p); tipGlow.position.z += 0.02;
        tipGlow.material.opacity = 0.55 * fade * (0.8 + 0.2 * Math.sin(t * 20));
        if (hasPrev) {
          const d = p.distanceTo(prev), n = Math.min(4, Math.floor(d * 30) + (r() < 0.4 ? 1 : 0));
          for (let i = 0; i < n; i++) {
            const k = r();
            add.emit({ x: prev.x + (p.x - prev.x) * k, y: prev.y + (p.y - prev.y) * k, z: prev.z + (p.z - prev.z) * k, vx: (r() - 0.5) * 0.3, vy: (r() - 0.5) * 0.3, vz: el === "fire" || el === "holy" ? 0.4 : 0.05,
              drag: 2, ttl: 0.25 + r() * 0.3, size: 0.035, size1: 0, color: r() < 0.25 ? white : col, alpha: fade });
          }
        }
        prev.copy(p); hasPrev = true;
      } else tipGlow.material.opacity = 0;
      if (hitAt != null) {
        const k = (t - hitAt) / 0.7;
        halo.scale.setScalar(0.1 + 0.55 * Math.min(1, k * 2.5)); halo.material.opacity = Math.max(0, 0.85 * (1 - k));
        rng.scale.setScalar(0.15 + 0.9 * Math.min(1, k)); rng.material.opacity = Math.max(0, 0.8 * (1 - k)); rng.rotation.z = t * 2;
        for (const b of bolts) {
          const pos = b.ln.geometry.attributes.position;
          for (let i = 1; i < pos.count - 1; i++) pos.setXY(i, L + Math.cos(b.a) * b.len * i / 7 + (r() - 0.5) * 0.09, Math.sin(b.a) * b.len * i / 7 + (r() - 0.5) * 0.09);
          pos.needsUpdate = true; b.ln.material.opacity = Math.max(0, 1 - (t - hitAt) / 0.4);
        }
      }
    },
  };
}

const SPELL_FX = {
  // ------------------------------ EEE
  sunstrike(fx) {
    // v2.43: หลุมดำเกิดก่อน → ค่อยๆ ขยาย ลาวา/ไฟถูกดูดเข้าเพิ่มขึ้นเรื่อยๆ → หดตัวแวบ → ระเบิดครั้งใหญ่ (E)
    const T = textures();
    const H = Math.min(10, fx.zCap);
    const gold = C("#ffc14d"), white = C("#fff8e4"), orange = C("#ff7a1a"), red = C("#ff3d0a"), rock = C("#2a1a10");
    const BZ = 0.4, E = 2.65, END = 5.8;           // E = วินาทีระเบิด (เสียงหน่วงให้ตรง)
    // ---- หลุมดำ
    const core = fx.add(new THREE.Mesh(fx.track(new THREE.SphereGeometry(1, 28, 20)), fx.track(new THREE.MeshBasicMaterial({ color: 0x000000 }))));
    core.position.z = BZ; core.scale.setScalar(0.001);
    const diskMat = fx.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uHeat: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: RV_GLSL + `
        uniform float uTime, uOpacity, uHeat; varying vec2 vUv;
        void main(){
          vec2 q = vUv * 2. - 1.; float r = length(q), a = atan(q.y, q.x);
          float mask = smoothstep(.3, .36, r) * smoothstep(1., .5, r);
          float sw = a * 3. + 4.5 * log(max(r, .01)) - uTime * (4. + 6. * uHeat);
          float st = .5 + .5 * sin(sw) * (.6 + .4 * sin(sw * 2.3 + uTime));
          float h = mask * (.12 + .5 * st * st) + mask * smoothstep(.6, .33, r) * .45 + uHeat * .35 * mask;
          vec3 col = RV_Heat(h, vec3(.2, .02, .04), vec3(.9, .3, .06), vec3(1., .9, .7), .5 + uHeat) * mask * .8;
          float ph = exp(-abs(r - .33) * 55.);
          col += vec3(1., .86, .6) * ph * (1.6 + uHeat * 2.);
          gl_FragColor = vec4(col, uOpacity * clamp(max(mask, ph * 1.6), 0., 1.));
        }`,
    }));
    const disk = fx.add(new THREE.Mesh(fx.track(new THREE.PlaneGeometry(2, 2)), diskMat)); disk.position.z = BZ; disk.rotation.x = 0.45;
    const dark = fx.add(plane(T.disc, C("#000000"), 0.01, 0, THREE.NormalBlending)); dark.position.z = 0.02;
    const rim = fx.add(plane(T.ring, C("#ffb46a"), 0.01, 0)); rim.position.z = BZ;
    const fireRing = fx.add(plane(T.glow, orange, 0.01, 0)); fireRing.position.z = 0.03;
    // ---- ลาวาบนพื้น: บ่อหลอมกลาง + รอยแยกยาวขึ้นเรื่อยๆ
    const molten = fx.add(plane(T.disc, red, 0.01, 0)); molten.position.z = 0.012;
    const cracks = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + rand(-0.2, 0.2), len = rand(0.6, 1.2);
      const c = fx.add(plane(T.glow, red, 1, 0)); c.rotation.z = a; c.position.z = 0.013;
      cracks.push({ c, a, len, w: rand(0.018, 0.03), d: rand(0, 0.6) });
    }
    // ---- อุกกาบาตโคจร
    const rockMat = fx.track(new THREE.MeshStandardMaterial({ color: 0x3a302a, roughness: 0.9, flatShading: true, emissive: 0x7a2200, emissiveIntensity: 0.15, transparent: true }));
    const rockGeos = [fx.track(new THREE.DodecahedronGeometry(1, 0)), fx.track(new THREE.IcosahedronGeometry(1, 0)), fx.track(new THREE.OctahedronGeometry(1, 0))];
    const meteors = [];
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(rockGeos[i % 3], rockMat); m.visible = false; fx.root.add(m);
      meteors.push({ m, sz: rand(0.025, 0.075), a: rand(0, TAU), r: rand(0.7, 1.6), z: rand(-0.15, 0.3), d: rand(0.2, 1.4), sq: rand(0.6, 1), spin: [rand(-6, 6), rand(-6, 6), rand(-6, 6)] });
    }
    const arcs = []; for (let i = 0; i < 5; i++) { const b = new Bolt(i % 2 ? gold : white, 12); b.line.material.opacity = 0; fx.add(b.line); arcs.push(b); }
    const V0 = new THREE.Vector3(), V1 = new THREE.Vector3();
    // ---- ระเบิด
    const ball = fx.add(fresnelSphere("#ffd07a", 0)); fx.track(ball.material); fx.track(ball.geometry); ball.position.z = BZ;
    const ballCore = fx.add(new THREE.Mesh(fx.track(new THREE.SphereGeometry(1, 24, 16)), fx.track(new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))));
    ballCore.position.z = BZ;
    const flashP = fx.add(plane(T.glow, white, 0.01, 0)); flashP.position.z = 0.05;
    const waves = [0, 1, 2].map((i) => { const m = fx.add(plane(T.ring, i === 1 ? orange : white, 0.01, 0)); m.position.z = 0.025 + i * 0.002; return m; });
    const column = fx.add(beam(gold, 0)); column.scale.set(0.001, 0.001, H * 0.6);
    const columnCore = fx.add(beam(white, 0)); columnCore.scale.set(0.001, 0.001, H * 0.6);
    const scorch = fx.add(plane(T.disc, C("#1e0b00"), 0.01, 0, THREE.NormalBlending)); scorch.position.z = 0.011;
    const rays = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + rand(-0.15, 0.15), len = rand(1.6, 2.8);
      const r = fx.add(plane(T.glow, i % 2 ? gold : white, 1, 0)); r.scale.set(len / 2, rand(0.06, 0.1), 1); r.rotation.z = a; r.position.set(Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0.02);
      rays.push(r);
    }
    // ---- ซูเปอร์โนวา (v2.44): แกนขาวฟ้าจ้า · เปลือกก๊าซขยาย · เส้นใยสสารพุ่งออก · เนบิวลาหลากสีค้าง
    const cyan = C("#8fe8ff"), magenta = C("#ff5ad0"), violet = C("#9a6bff");
    const nova = fx.add(plane(T.glow, C("#eaf8ff"), 0.01, 0)); nova.position.z = BZ + 0.05;
    const novaHalo = fx.add(plane(T.glow, cyan, 0.01, 0)); novaHalo.position.z = BZ;
    const shell = fx.add(fresnelSphere("#bfe6ff", 0)); fx.track(shell.material); fx.track(shell.geometry); shell.position.z = BZ;
    const shell2 = fx.add(fresnelSphere("#ff8a3a", 0)); fx.track(shell2.material); fx.track(shell2.geometry); shell2.position.z = BZ;
    const fil = [];
    for (let i = 0; i < 70; i++) {
      const a = rand(0, TAU), m = fx.add(plane(T.glow, [white, cyan, gold, orange, magenta][i % 5], 1, 0));
      m.rotation.z = a; m.position.z = 0.03 + rand(0, 0.3); fil.push({ m, a, sp: rand(1.6, 4.2), len: rand(0.3, 0.9), w: rand(0.02, 0.05) });
    }
    const neb = [0, 1, 2].map((i) => { const m = fx.add(plane(T.ring, [magenta, cyan, orange][i], 0.01, 0)); m.position.z = 0.02 + i * 0.002; return m; });
    const nebula = fx.particles(260, { tex: T.smoke });
    const streak = fx.particles(500);
    const suck = fx.particles(700), embers = fx.particles(1200), trail = fx.particles(300);
    const debris = fx.particles(200, { blending: THREE.NormalBlending });
    const smoke = fx.particles(220, { tex: T.smoke, blending: THREE.NormalBlending });
    const flames = fx.particles(500, { tex: T.smoke });
    let boom = false, last = 0;
    return {
      duration: END,
      update(t) {
        const dt = Math.max(0, t - last); last = t;
        const grow = easeIn(seg(t, 0.3, E - 0.2));              // 0→1 ขยายขึ้นเรื่อยๆ
        const implode = easeIn(seg(t, E - 0.2, E));             // หดตัวแวบก่อนระเบิด
        const alive = t < E;
        const R = alive ? (0.18 * rvGrow(t, 0.4) + 0.62 * grow) * (1 - 0.85 * implode) * (1 + 0.04 * Math.sin(t * (10 + 30 * grow))) : 0;
        core.scale.setScalar(Math.max(0.001, R * 0.3));
        disk.scale.setScalar(Math.max(0.001, R)); disk.rotation.z = -t * (1.5 + 4 * grow);
        diskMat.uniforms.uTime.value = t; diskMat.uniforms.uHeat.value = grow + implode;
        diskMat.uniforms.uOpacity.value = alive ? Math.min(1, t / 0.25) : 0;
        dark.scale.setScalar(Math.max(0.01, R * 2.6)); dark.material.opacity = alive ? 0.55 * Math.min(1, t / 0.3) : 0.55 * (1 - seg(t, E, E + 0.1));
        rim.scale.setScalar(Math.max(0.01, R * (0.42 + 0.04 * Math.sin(t * 20)))); rim.material.opacity = alive ? 0.5 + 0.4 * grow : 0;
        fireRing.scale.setScalar(Math.max(0.01, R * 2 + 0.2)); fireRing.material.opacity = alive ? 0.15 + 0.5 * grow : 0;
        if (alive && t > 0.5) fx.shake(0.01 + 0.05 * grow, 0.1);    // พื้นสั่นแรงขึ้นเรื่อยๆ
        // ไฟ/ลาวาไหลเข้าหลุม: อัตราเพิ่มตาม grow
        if (alive) {
          const n = Math.floor(3 + 14 * grow);
          for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), r0 = rand(0.9, 1.8), sp = rand(0.9, 1.7) * (1 + grow);
            suck.emit({ x: Math.cos(a) * r0, y: Math.sin(a) * r0, z: rand(0.02, 0.5), vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, vz: (BZ - 0.25) * sp / r0,
              orbit: rand(2.5, 4.5), ttl: r0 / sp * 0.9, size: rand(0.035, 0.08), size1: 0.005, color: Math.random() < 0.3 ? white : Math.random() < 0.5 ? gold : orange });
          }
          if (Math.random() < 0.3 + grow) {       // ลิ้นไฟลุกจากพื้นลาวาวนเข้าหลุม
            const a = rand(0, TAU), r0 = rand(0.3, 1.1) * (0.5 + grow);
            flames.emit({ x: Math.cos(a) * r0, y: Math.sin(a) * r0, z: 0.03, vx: -Math.cos(a) * 0.6, vy: -Math.sin(a) * 0.6, vz: rand(0.3, 0.8), orbit: 3,
              ttl: rand(0.5, 0.9), size: rand(0.12, 0.2) * (0.6 + grow), size1: 0.02, color: Math.random() < 0.5 ? orange : red, alpha: 0.8 });
          }
        }
        // ลาวาบนพื้น
        const lv = seg(t, 0.4, E);
        molten.scale.setScalar(Math.max(0.01, 0.2 + 0.7 * lv + (t >= E ? 0.3 * seg(t, E, E + 0.3) : 0)));
        molten.material.opacity = (0.25 + 0.6 * lv) * (0.85 + 0.15 * Math.sin(t * 15)) * (1 - seg(t, E + 0.8, END - 0.3));
        for (const k of cracks) {
          const g = easeOut(seg(t, 0.6 + k.d, E)) * (t >= E ? 1 + 0.4 * seg(t, E, E + 0.3) : 1);
          const L = k.len * g;
          k.c.scale.set(Math.max(0.001, L / 2), k.w * (1 + 0.5 * grow), 1); k.c.position.set(Math.cos(k.a) * L / 2, Math.sin(k.a) * L / 2, 0.013);
          k.c.material.opacity = Math.min(1, g * 2) * (0.7 + 0.3 * Math.sin(t * 18 + k.len * 9)) * (1 - seg(t, E + 0.8, END - 0.3));
        }
        // อุกกาบาต
        const pull = implode;
        for (const k of meteors) {
          const on = t >= k.d && t < E && k.r > 0.02;
          k.m.visible = on; if (!on) continue;
          const ap = Math.min(1, seg(t, k.d, k.d + 0.35));
          k.r -= dt * (0.1 + 0.03 / Math.max(0.15, k.r) + 0.15 * grow + pull * 6 * k.r);
          if (k.r < Math.max(0.1, R * 0.35) && pull === 0) { k.r = rand(1.1, 1.6); k.a = rand(0, TAU); }
          k.a += dt * (0.6 / Math.pow(Math.max(0.12, k.r), 1.5)) * (1 + grow + pull * 2);
          const zz = BZ + k.z * Math.min(1, k.r);
          k.m.position.set(Math.cos(k.a) * k.r, Math.sin(k.a) * k.r * 0.9, zz);
          const near = 1 - Math.min(1, k.r / Math.max(0.35, R * 0.8)), s = k.sz * ap * (1 - near * 0.85);
          k.m.lookAt(0, 0, BZ); k.m.rotateX(k.spin[0] * t * 0.3); k.m.rotateY(k.spin[1] * t * 0.3);
          k.m.scale.set(Math.max(0.0001, s * (1 + near * 1.5)), Math.max(0.0001, s * k.sq), Math.max(0.0001, s * (1 - near * 0.4)));
          if (Math.random() < 0.2 + near) trail.emit({ x: k.m.position.x, y: k.m.position.y, z: zz, ttl: rand(0.2, 0.4), size: s + 0.01, size1: 0, color: near > 0.3 ? white : orange });
        }
        rockMat.emissiveIntensity = 0.15 + 0.5 * grow + pull;
        // สายฟ้าไม่เสถียรช่วงท้าย
        arcs.forEach((b) => {
          const on = alive && grow > 0.45 && Math.random() < grow * 0.8;
          b.line.material.opacity = on ? 0.9 : 0;
          if (on) { const a = rand(0, TAU); V0.set(Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.35, BZ); V1.set(Math.cos(a + rand(-0.8, 0.8)) * R * rand(1.3, 2.2), Math.sin(a + rand(-0.8, 0.8)) * R * rand(1.3, 2.2), rand(0.02, BZ * 2)); b.set(V0, V1, 0.3); }
        });
        // ---- ระเบิดครั้งใหญ่
        if (!boom && t >= E) {
          boom = true;
          fx.flash(1, 1.0); fx.shake(0.75, 1.5);
          for (let i = 0; i < 480; i++) { const a = rand(0, TAU), sp = rand(5, 11); streak.emit({ x: 0, y: 0, z: BZ + rand(-0.1, 0.2), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-1, 3), drag: 2.2, ttl: rand(0.5, 1.2), size: rand(0.04, 0.09), size1: 0, color: Math.random() < 0.5 ? white : Math.random() < 0.5 ? cyan : gold }); }
          for (let i = 0; i < 1000; i++) {
            const a = rand(0, TAU), sp = rand(1, 7);
            embers.emit({ x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: BZ + rand(-0.2, 0.3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1, 7),
              grav: -7, drag: 1.1, ttl: rand(0.8, 2.0), size: rand(0.05, 0.15), size1: 0.01, color: Math.random() < 0.4 ? white : Math.random() < 0.6 ? gold : orange });
          }
          for (let i = 0; i < 140; i++) {
            const a = rand(0, TAU), sp = rand(1.5, 4.5);
            debris.emit({ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: 0.15, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(2, 6), grav: -9, drag: 0.6, ttl: rand(0.8, 1.5), size: rand(0.03, 0.07), size1: 0.03, color: rock, alpha: 1 });
          }
        }
        if (t >= E) {
          // แกนซูเปอร์โนวา: จ้าขาวฟ้า กระพริบ แล้วหรี่
          const nv = seg(t, E, E + 1.2);
          nova.scale.setScalar(0.6 + 3.5 * easeOut(seg(t, E, E + 0.25))); nova.material.opacity = (1 - nv) * (0.85 + 0.15 * Math.sin(t * 50));
          novaHalo.scale.setScalar(1 + 6 * easeOut(seg(t, E, E + 0.6))); novaHalo.material.opacity = 0.8 * (1 - seg(t, E + 0.1, E + 1.4));
          // เปลือกก๊าซสองชั้น (ฟ้าเร็ว / ส้มตาม)
          const s1 = seg(t, E, E + 1.3), s2 = seg(t, E + 0.1, E + 1.9);
          shell.scale.setScalar(0.2 + 3.6 * easeOut(s1)); shell.material.uniforms.uOpacity.value = 1.3 * (1 - s1);
          shell2.scale.setScalar(0.2 + 2.8 * easeOut(s2)); shell2.material.uniforms.uOpacity.value = 1.1 * (1 - s2);
          // เส้นใยสสารพุ่งออกรอบทิศ
          for (const f of fil) {
            const k = seg(t, E, E + 1.6), d = f.sp * easeOut(k) * 0.9, L = f.len * (0.4 + 1.6 * k);
            f.m.scale.set(Math.max(0.001, L / 2), f.w, 1); f.m.position.x = Math.cos(f.a) * (d + L / 2); f.m.position.y = Math.sin(f.a) * (d + L / 2);
            f.m.material.opacity = k > 0 ? (1 - k) * 0.9 : 0;
          }
          // เนบิวลาที่เหลือ: วงก๊าซหลากสีขยายช้าๆ
          neb.forEach((m, i) => { const k = seg(t, E + 0.2 + i * 0.15, END); m.scale.setScalar(0.8 + (2.6 + i * 0.6) * easeOut(k)); m.material.opacity = 0.55 * Math.min(1, k * 6) * (1 - k); m.rotation.z = t * (i % 2 ? -0.2 : 0.15); });
          if (t < END - 1.2 && Math.random() < 0.8) {
            const a = rand(0, TAU), r = rand(0.6, 2.2) * (0.5 + seg(t, E, END));
            nebula.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.3, orbit: 0.15, ttl: rand(1.2, 2), size: rand(0.4, 0.7), size1: 1.1, color: [magenta, cyan, violet, orange][(Math.random() * 4) | 0], alpha: 0.28 });
          }
          const b = seg(t, E, E + 0.55), bf = 1 - seg(t, E + 0.25, E + 1.0);
          ball.scale.setScalar(0.1 + 2.0 * easeOut(b)); ball.material.uniforms.uOpacity.value = bf;
          ballCore.scale.setScalar(0.1 + 1.3 * easeOut(seg(t, E, E + 0.35))); ballCore.material.opacity = 0.9 * (1 - seg(t, E + 0.1, E + 0.6));
          const f = seg(t, E, E + 0.7); flashP.scale.setScalar(0.8 + 5 * easeOut(f)); flashP.material.opacity = 1 - f;
          waves.forEach((m, i) => { const s = seg(t, E + i * 0.1, E + 0.8 + i * 0.3); m.scale.setScalar(0.2 + (3 + i * 1.1) * easeOut(s)); m.material.opacity = s > 0 ? (1 - s) * 0.95 : 0; });
          const c = seg(t, E, E + 1.1), cr = (1 - easeOut(c)) * 0.9;
          column.scale.set(Math.max(0.001, cr), Math.max(0.001, cr), H * 0.6); column.material.opacity = 0.8 * (1 - c);
          columnCore.scale.set(Math.max(0.001, cr * 0.45), Math.max(0.001, cr * 0.45), H * 0.6); columnCore.material.opacity = 1 - c;
          const rk = seg(t, E, E + 0.8); rays.forEach((r, i) => { r.material.opacity = (1 - rk) * (0.7 + 0.3 * Math.sin(t * 40 + i)); });
          scorch.scale.setScalar(1.3); scorch.material.opacity = 0.6 * seg(t, E, E + 0.2) * (1 - seg(t, END - 0.8, END));
          if (t < END - 1 && Math.random() < 0.6) {
            const a = rand(0, TAU), r = rand(0, 0.8);
            smoke.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vz: rand(0.4, 0.9), orbit: 0.4, ttl: rand(1.2, 1.8), size: 0.3, size1: 0.9, color: C("#3a2a22"), alpha: 0.45 });
          }
        }
      },
    };
  },


  // ------------------------------ QQQ
  coldsnap(fx) {
    const T = textures();
    const ice = C("#bdf1ff"), deep = C("#3fb3ff"), white = C("#ffffff");
    const mat = fx.track(iceMaterial());
    const geo = fx.track(new THREE.ConeGeometry(1, 1, 5));
    const spikes = [];
    for (let i = 0; i < 18; i++) {
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 0.85;
      const tilt = 0.25 + r * 0.9;
      const dir = new THREE.Vector3(Math.cos(a) * tilt, Math.sin(a) * tilt, 1);
      const s = spike(geo, mat, Math.cos(a) * r, Math.sin(a) * r, dir, rand(0.06, 0.13));
      fx.add(s);
      spikes.push({ s, h: rand(0.35, 0.85) * (1.1 - r * 0.4), d: rand(0, 0.18) });
    }
    const frost = fx.add(plane(T.disc, deep, 0.01, 0));
    const ring = fx.add(plane(T.ring, ice, 0.01, 0));
    const shards = fx.particles(500);
    const mist = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
    // ไอน้ำแข็ง (v2.33.1): ไอเย็นขาวฟ้าไหลเรี่ยพื้นออกจากวง + ไอระเหยลอยขึ้นจากผลึก + ไอเย็นก้อนใหญ่ตอนผลึกผุด
    const vapor = fx.particles(360, { tex: T.smoke, blending: THREE.NormalBlending });
    const frostGlow = fx.add(plane(T.glow, ice, 0.01, 0)); frostGlow.position.z = 0.05;
    const ticks = [0.0, 0.8, 1.5, 2.2];
    const done = new Set();
    return {
      duration: 3.2,
      update(t) {
        for (const p of spikes) {
          const grow = easeOutBack(seg(t, p.d, p.d + 0.3));
          const sink = seg(t, 2.5, 3.2);
          p.s.scale.set(1, Math.max(0.0001, p.h * grow * (1 - sink * 0.6)), 1);
        }
        mat.opacity = 0.88 * (1 - seg(t, 2.6, 3.2));
        const f = seg(t, 0, 0.5);
        frost.scale.setScalar(0.3 + 1.0 * easeOut(f));
        frost.material.opacity = 0.45 * (1 - seg(t, 2.2, 3.2));
        ring.scale.setScalar(0.2 + 1.2 * easeOut(seg(t, 0, 0.45)));
        ring.material.opacity = 1 - seg(t, 0.1, 0.7);
        // ไอน้ำแข็งต่อเนื่อง
        const vOn = 1 - seg(t, 2.4, 3.1);
        if (vOn > 0) {
          for (let i = 0; i < 3; i++) {                                           // ไอเรี่ยพื้นไหลออก
            const a = rand(0, TAU), r = rand(0.15, 0.8);
            vapor.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.02, 0.08), vx: Math.cos(a) * rand(0.15, 0.4), vy: Math.sin(a) * rand(0.15, 0.4), vz: 0.02,
              drag: 0.8, ttl: rand(1.2, 2), size: rand(0.18, 0.3), size1: rand(0.5, 0.8), color: Math.random() < 0.5 ? C("#e6f8ff") : C("#bfe6ff"), alpha: 0.32 * vOn });
          }
          if (Math.random() < 0.7) {                                              // ไอระเหยลอยขึ้นจากผลึก
            const p = spikes[(Math.random() * spikes.length) | 0], sp = p.s.position;
            vapor.emit({ x: sp.x + rand(-0.05, 0.05), y: sp.y + rand(-0.05, 0.05), z: rand(0.1, 0.5) * p.h, vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(0.15, 0.35),
              drag: 0.5, ttl: rand(0.9, 1.5), size: rand(0.08, 0.14), size1: rand(0.3, 0.45), color: C("#f2fbff"), alpha: 0.38 * vOn });
          }
        }
        frostGlow.scale.setScalar(0.6 + 0.6 * easeOut(seg(t, 0, 0.5)) + 0.04 * Math.sin(t * 3)); frostGlow.material.opacity = 0.35 * vOn * seg(t, 0, 0.3);
        ticks.forEach((tk, idx) => {
          if (t >= tk && !done.has(idx)) {
            done.add(idx);
            const n = idx === 0 ? 220 : 60;
            for (let i = 0; i < n; i++) {
              const a = rand(0, TAU), sp = rand(0.3, idx === 0 ? 2.6 : 1.2);
              shards.emit({ x: Math.cos(a) * 0.15, y: Math.sin(a) * 0.15, z: rand(0.05, 0.4),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.5, 3),
                grav: -5, drag: 1.2, ttl: rand(0.6, 1.4), size: rand(0.03, 0.08), size1: 0.01,
                color: Math.random() < 0.5 ? ice : white });
            }
            for (let i = 0; i < (idx === 0 ? 40 : 18); i++) {
              const a = rand(0, TAU), r = rand(0.2, 0.9);
              mist.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: Math.cos(a) * 0.15, vy: Math.sin(a) * 0.15, vz: 0.1,
                ttl: rand(1, 1.8), size: rand(0.35, 0.5), size1: 0.8, color: C("#d8f6ff"), alpha: 0.6 });
            }
          }
        });
      },
    };
  },

  // ------------------------------ QQW
  ghostwalk(fx) {
    const T = textures();
    const violet = C("#9b8cff"), pale = C("#cfd8ff"), dark = C("#5b5185");
    const mist = fx.particles(260, { tex: T.smoke, blending: THREE.NormalBlending });
    const wisps = fx.particles(400);
    const ring = fx.add(plane(T.ring, violet, 0.3, 0));
    const ghost = fx.add(plane(T.glow, pale, 0.5, 0));
    ghost.position.z = 0.5;
    return {
      duration: 3.4,
      update(t) {
        ring.scale.setScalar(0.3 + 0.9 * easeOut(seg(t, 0, 1.2)));
        ring.material.opacity = 0.8 * (1 - seg(t, 0.5, 2.0));
        ghost.material.opacity = 0.9 * (1 - seg(t, 0.2, 1.6));
        ghost.scale.setScalar(0.5 + 0.3 * Math.sin(t * 6));
        if (t < 2.4) {
          for (let i = 0; i < 3; i++) {
            const a = rand(0, TAU), r = rand(0.1, 0.7);
            mist.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.2),
              vx: Math.cos(a) * 0.35, vy: Math.sin(a) * 0.35, vz: rand(0.05, 0.3),
              orbit: 0.6, ttl: rand(1.2, 2.0), size: rand(0.3, 0.5), size1: 1.0,
              color: Math.random() < 0.5 ? dark : violet, alpha: 0.55 });
          }
          for (let i = 0; i < 4; i++) {
            const a = rand(0, TAU), r = rand(0.15, 0.8);
            wisps.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.3), vz: rand(0.4, 1.2),
              orbit: rand(1.5, 3), drag: 0.3, ttl: rand(0.8, 1.6), size: rand(0.03, 0.07), size1: 0.0,
              color: Math.random() < 0.5 ? pale : violet });
          }
        }
      },
    };
  },

  // ------------------------------ QQE  (แนวกำแพงตามแกน x ของทิศที่เลือก)
  // Ice Wall (ฉบับอลังการ): เส้นน้ำแข็งวิ่งบนพื้นจากกลางออกไปสองข้าง → กำแพงผลึก 3 แถวระเบิดขึ้นเป็นคลื่นจากกลางออกข้าง
  //   ผลึกยักษ์ 5 แท่งพุ่งสูงตรงกลางแนว เศษน้ำแข็งกระจาย แสงวาบเย็น จอสั่น พื้นเป็นน้ำแข็ง
  //   ค้างอยู่: ผลึกเรืองแสงเต้นช้าๆ ประกายวิบวับบนยอด หิมะโปรย ไอเย็นไหลต่ำสองฝั่ง · ตอนลบ: แตกกระจายแล้วจมหาย
  icewall(fx) {
    const T = textures();
    const ice = C("#8cc8ff"), white = C("#eaf6ff"), deep = C("#2f7dff"), frost = C("#7fb0ff");   // v2.46: โทนน้ำเงิน
    // v2.46: ผลึกน้ำแข็งน้ำเงินเข้มแบบควอตซ์ปลายแหลม · ลายรอยร้าวเรืองแสงบนผิว (Voronoi 3D ใน shader) · ขอบเหลี่ยมฟ้าสว่าง
    const crystalMat = (base, hi, vein) => fx.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: true, side: THREE.FrontSide,
      uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uBase: { value: C(base) }, uHi: { value: C(hi) }, uVein: { value: C(vein) } },
      vertexShader: `varying vec3 vW; varying vec3 vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = position; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uOpacity, uTime; uniform vec3 uBase, uHi, uVein; varying vec3 vW; varying vec3 vL;
        vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
        float edgeV(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 g = vec3(float(x), float(y), float(z)); vec3 o = h3(i + g); float d = length(g + o - f);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }
        void main(){
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
          vec3 V = normalize(cameraPosition - vW);
          float lam = .35 + .65 * clamp(dot(n, normalize(vec3(.4, .5, .8))), 0., 1.);
          float fres = pow(1. - abs(dot(n, V)), 2.);
          vec3 q = vL * vec3(1.8, 1.2, 1.8) + floor(vW.x * .02) * 7.31;   // v2.46.1: เซลล์ใหญ่ขึ้น ลายน้อยลง   // สเกลตามตัวผลึก (ไม่ใช่พิกเซล) ไม่ให้ลายแตกเป็นจุด
          float c1 = 1. - smoothstep(.0, .035, edgeV(q));                 // รอยร้าวใหญ่
          float c2 = 0.;       // รอยร้าวเล็ก
          float cloud = .5 + .5 * sin(q.x * 1.6 + q.y * 2.1) * sin(q.z * 1.7 - q.x * .9 + q.y);   // ลายเมฆน้ำเงินเข้ม-อ่อนนุ่มๆ   // ลายหินอ่อนเข้ม-อ่อน
          vec3 col = mix(uBase, uHi, clamp(lam * (.35 + .75 * cloud), 0., 1.));
          float shim = .8 + .2 * sin(uTime * 2. + vW.x * 6.);
          col += uVein * c1 * .45 * shim;
          col += uHi * fres * .9;
          gl_FragColor = vec4(col, uOpacity * (.88 + .12 * fres));
        }`,
    }));
    const deepM = crystalMat("#0a2466", "#4a8ae8", "#cfe6ff"), royalM = crystalMat("#10338a", "#6aa6f5", "#e6f3ff");
    const MATS = [deepM, deepM, royalM];
    const edgeM = fx.track(new THREE.LineBasicMaterial({ color: 0xb8e0ff, transparent: true, opacity: 0.6 }));
    // ทรงผลึกควอตซ์: ปริซึมหกเหลี่ยม + ยอดแหลม (Lathe 6 ด้าน)
    const geo = fx.track(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.8, 0), new THREE.Vector2(1, 0.45), new THREE.Vector2(0.001, 1)], 6));
    const edges = fx.track(new THREE.EdgesGeometry(geo, 20));
    const pick = () => MATS[(Math.random() * MATS.length) | 0];
    const dress = (sp) => { sp.children[0].add(new THREE.LineSegments(edges, edgeM)); return sp; };
    const blocks = [];
    const N = 21;
    const ROWS = [{ y: -0.09, h: [0.55, 0.85], w: [0.08, 0.12] }, { y: 0.0, h: [0.38, 0.6], w: [0.07, 0.1] }, { y: 0.1, h: [0.16, 0.3], w: [0.05, 0.08] }];
    for (let i = 0; i < N; i++) {
      const x = -1 + (2 * i) / (N - 1);
      for (const r of ROWS) {
        const dir = new THREE.Vector3(rand(-0.3, 0.3) + x * 0.25, rand(-0.3, 0.3) + r.y * 3, 1);   // เอียงออกเป็นพุ่มผลึก
        const m = pick();
        const sp = dress(spike(geo, m, x + rand(-0.04, 0.04), r.y + rand(-0.03, 0.03), dir, rand(r.w[0], r.w[1]) * 0.85));
        fx.add(sp);
        blocks.push({ s: sp, h: rand(r.h[0], r.h[1]) * 1.2, d: 0.25 + Math.abs(x) * 0.45 + rand(0, 0.04), x, y: r.y });
      }
    }
    // ผลึกยักษ์กลางแนว
    for (const x of [-0.78, -0.4, 0, 0.4, 0.78]) {
      const dir = new THREE.Vector3(rand(-0.08, 0.08), rand(-0.12, 0.05), 1);
      const m = x === 0 ? royalM : pick();
      const sp = dress(spike(geo, m, x, -0.03, dir, rand(0.13, 0.17)));
      fx.add(sp);
      blocks.push({ s: sp, h: x === 0 ? 1.5 : rand(0.95, 1.2), d: 0.35 + Math.abs(x) * 0.45, x, y: -0.03, big: true });
    }
    const tops = blocks.filter((b) => b.big || b.h > 0.5);
    const mist = fx.particles(360, { tex: T.smoke, blending: THREE.NormalBlending });
    const chips = fx.particles(900);
    const snow = fx.particles(300);
    const glints = fx.particles(160);
    const runner = fx.particles(400);
    const glowLine = fx.add(plane(T.disc, deep, 1, 0)); glowLine.scale.set(1.2, 0.22, 1); glowLine.position.z = 0.006;
    const frostFloor = fx.add(plane(T.disc, frost, 1, 0, THREE.NormalBlending)); frostFloor.scale.set(1.45, 0.5, 1); frostFloor.position.z = 0.004;
    const shock = fx.add(plane(T.ring, white, 0.01, 0)); shock.position.z = 0.02;
    let flashed = false, shattered = false;
    const endAt = () => (fx.endAt != null ? fx.endAt : fx.persist ? Infinity : 3.6);
    return {
      get duration() { return endAt() + 1.0; },
      update(t) {
        const E = endAt();
        // เส้นน้ำแข็งวิ่งบนพื้นจากกลางออกสองข้าง (ก่อนกำแพงขึ้น)
        if (t < 0.75) {
          const reach = Math.min(1.05, t / 0.6 * 1.05);
          for (let i = 0; i < 6; i++) {
            const x = (Math.random() < 0.5 ? -1 : 1) * reach * rand(0.85, 1);
            runner.emit({ x, y: rand(-0.04, 0.04), z: 0.02, vx: rand(-0.1, 0.1), vy: rand(-0.2, 0.2), vz: rand(0.1, 0.5), ttl: rand(0.3, 0.6), size: rand(0.05, 0.09), size1: 0.01, color: Math.random() < 0.5 ? white : ice });
          }
        }
        for (const b of blocks) {
          const g = easeOutBack(seg(t, b.d, b.d + (b.big ? 0.32 : 0.22)));
          const sink = seg(t, E + 0.15, E + 0.9);
          b.s.scale.set(1, Math.max(0.0001, b.h * g * (1 - sink)), 1);
          if (t >= b.d && t < b.d + 0.05) {
            for (let i = 0; i < (b.big ? 22 : 6); i++) {
              chips.emit({ x: b.x, y: b.y, z: 0.05, vx: rand(-0.8, 0.8), vy: rand(-0.8, 0.8), vz: rand(1, b.big ? 3.2 : 2.2), grav: -5,
                ttl: rand(0.5, 1.1), size: rand(0.03, b.big ? 0.08 : 0.06), size1: 0.01, color: Math.random() < 0.5 ? ice : white });
            }
          }
        }
        // จังหวะผลึกยักษ์กลางขึ้น: แสงวาบเย็น จอสั่น คลื่นเย็น
        if (!flashed && t >= 0.4) {
          flashed = true;
          if (t < 1) { fx.flash(0.35, 0.4); fx.shake(0.07, 0.35); }   // กำแพงเก่าที่โหลดตอนรีโหลด ไม่ต้องวาบซ้ำ
          for (let i = 0; i < (t < 1 ? 90 : 0); i++) {
            const a = rand(0, TAU), sp = rand(0.8, 2.4);
            chips.emit({ x: 0, y: 0, z: rand(0.1, 0.5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(0.5, 2), grav: -5, ttl: rand(0.6, 1.1), size: rand(0.04, 0.07), size1: 0.01, color: Math.random() < 0.5 ? white : ice });
          }
        }
        const sk = seg(t, 0.4, 1.3);
        shock.scale.set(0.2 + 2.6 * easeOut(sk), 0.2 + 1.2 * easeOut(sk), 1); shock.material.opacity = t >= 0.4 ? 0.8 * (1 - sk) : 0;
        // ผลึกเรืองแสงเต้นช้าๆ ขณะค้าง
        const fadeOut = 1 - seg(t, E + 0.2, E + 0.9);
        const pulse = t > 1.5 ? 0.06 * Math.sin(t * 1.6) : 0;
        for (const m of [deepM, royalM]) { m.uniforms.uOpacity.value = fadeOut * Math.min(1, t / 0.2); m.uniforms.uTime.value = t; }
        edgeM.opacity = (0.4 + pulse) * fadeOut;
        const lineIn = seg(t, 0, 0.5);
        glowLine.material.opacity = (0.45 + 0.12 * Math.sin(t * 2)) * lineIn * (1 - seg(t, E - 0.1, E + 0.9));
        frostFloor.material.opacity = 0.35 * seg(t, 0.2, 1.0) * fadeOut;
        // แตกกระจายตอนถูกลบ
        if (!shattered && t >= E) {
          shattered = true; fx.shake(0.05, 0.3);
          for (let i = 0; i < 260; i++) {
            const b = blocks[(Math.random() * blocks.length) | 0];
            chips.emit({ x: b.x + rand(-0.05, 0.05), y: b.y + rand(-0.05, 0.05), z: rand(0.05, b.h * 0.9), vx: rand(-1.2, 1.2), vy: rand(-1.2, 1.2), vz: rand(0.2, 1.8), grav: -6,
              ttl: rand(0.5, 1.0), size: rand(0.03, 0.08), size1: 0.01, color: Math.random() < 0.5 ? ice : white });
          }
        }
        if (t < E) {
          const calm = fx.persist && t > 3;
          // ไอเย็นไหลต่ำสองฝั่ง
          if (Math.random() < (calm ? 0.45 : 0.9)) {
            const side = Math.random() < 0.5 ? -1 : 1;
            mist.emit({ x: rand(-1.1, 1.1), y: side * rand(0.05, 0.2), z: rand(0, 0.12), vx: rand(-0.05, 0.05), vy: side * rand(0.08, 0.25), vz: rand(0.01, 0.06),
              ttl: rand(1.4, 2.2), size: rand(0.22, 0.36), size1: 0.7, color: frost, alpha: 0.5 });
          }
          // หิมะโปรย
          if (t > 0.6 && Math.random() < (calm ? 0.5 : 0.9)) {
            snow.emit({ x: rand(-1.2, 1.2), y: rand(-0.35, 0.35), z: rand(1.2, 1.8), vx: rand(-0.08, 0.08), vy: rand(-0.08, 0.08), vz: -rand(0.25, 0.45), orbit: rand(-0.5, 0.5),
              ttl: rand(2.5, 3.5), size: rand(0.025, 0.045), size1: 0.02, color: white });
          }
          // ประกายวิบวับบนยอดผลึก
          if (t > 1 && Math.random() < (calm ? 0.35 : 0.6)) {
            const b = tops[(Math.random() * tops.length) | 0];
            glints.emit({ x: b.x + rand(-0.03, 0.03), y: b.y + rand(-0.03, 0.03), z: b.h * rand(0.6, 0.95), ttl: rand(0.25, 0.5), size: rand(0.06, 0.1), size1: 0, color: white });
          }
        }
      },
    };
  },

  // ------------------------------ WWW
  // EMP (v2.31 ตามคลิปตัวอย่าง): ลูกพลังริบบิ้นรุ้ง ฟ้า-ชมพู-ม่วง ก่อตัวหมุนวนที่พื้น → แสงวาบดาวสี่แฉก
  // → ดาวหางริบบิ้นบิดเกลียวพุ่งขึ้นฟ้าแล้วโค้งดิ่งลงกลางวง → ตูม (2.1 วิ ตรงเสียง): โดมพลังผิวลายรุ้งขยายเต็มรัศมี
  //   มีใบมีดพลังหมุนวนข้างใน ขอบเรืองแสง คลื่นกระแทก ประกายกระจาย → โดมเปลี่ยนเป็นม่วงเข้มแล้วจางหาย
  emp(fx) {
    const T = textures();
    const cyan = C("#7fefff"), pink = C("#ff79d8"), vio = C("#9b6bff"), white = C("#ffffff");
    const H = Math.min(2.4, fx.zCap || 2.4);
    const FORM = 0.9, BOOM = 2.1, END = 3.9;
    // ลากจากผู้ร่าย (travel > 0): ลูกพลังก่อตัวที่ผู้ร่าย (จุดเริ่ม 0,0) แล้วไประเบิดที่ปลายทาง (DX,0)
    // แตะเฉย ๆ: ระเบิดตรงจุดที่แตะ ลูกพลังก่อตัวข้างวง
    const DX = fx.travel > 0.3 ? fx.travel : 0;
    const SX = DX ? 0 : -1.55, SY = DX ? 0 : 0.35;
    // --- ช่วงก่อตัว: ลูกพลังเล็ก + ริบบิ้นวงโค้งหมุนรอบ
    const orb = fx.add(iriSphere()); orb.position.set(SX, SY, 0.32);
    const arcs = new THREE.Group(); arcs.position.set(SX, SY, 0.32); fx.root.add(arcs);
    const arcCols = ["#7fefff", "#ff79d8", "#c9b6ff", "#ffffff", "#7fefff", "#ff9be6"];
    const arcM = arcCols.map((c, i) => {
      const m = new THREE.Mesh(fx.track(new THREE.TorusGeometry(1, 0.035, 4, 40, Math.PI * (1.1 + (i % 3) * 0.25))), fx.track(new THREE.MeshBasicMaterial({ color: C(c), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
      m.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU)); m.userData.spin = new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(2, 5)); arcs.add(m); return m;
    });
    const sparkle = fx.particles(700);
    const star = fx.add(plane(T.glow, white, 0.01, 0)); star.position.set(SX, SY, 0.35);
    const starH = fx.add(plane(T.glow, white, 0.01, 0)); starH.position.set(SX, SY, 0.36);
    const gring = fx.add(plane(T.ring, vio, 0.01, 0)); gring.position.set(SX, SY, 0.02);
    // --- ดาวหางริบบิ้น
    const N = 40, strands = [0, 1, 2, 3, 4, 5].map((i) => { const r = new Ribbon(N, i % 2 ? "#ffffff" : "#d8fbff", ["#7fefff", "#ff79d8", "#9b6bff"][i % 3]); fx.add(r.mesh); return r; });
    const pts = Array.from({ length: N }, () => new THREE.Vector3());
    const path = (u) => {                                                     // จากจุดก่อตัว (ข้างวง) พุ่งโค้งขึ้นฟ้าแล้วดิ่งลงกลางวง
      u = Math.min(1, u);
      const z = (0.32 * (1 - u) + 0.05 * u) + (H - 0.3) * Math.sin(u * Math.PI) ** 0.9;
      const e2 = 1 - (1 - u) ** 1.3;
      return new THREE.Vector3(SX + (DX - SX) * e2, SY * (1 - u) + Math.sin(u * Math.PI * 2) * 0.12, Math.max(0.05, z));
    };
    const head = fx.add(plane(T.glow, white, 0.01, 0));
    // --- โดมหลังระเบิด
    const dome = fx.add(iriSphere()); dome.visible = false;
    const blades = new THREE.Group(); fx.root.add(blades);
    const bladeM = [0, 1, 2, 3, 4].map((i) => {
      const m = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.75, 0.05, 3, 48, Math.PI * 0.9)), fx.track(new THREE.MeshBasicMaterial({ color: C(["#e8fbff", "#7fefff", "#ff9be6", "#c9b6ff", "#ffffff"][i]), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
      m.scale.set(1, 0.35, 1); m.rotation.set(rand(0.3, 1.2), rand(0, TAU), rand(0, TAU)); m.userData.w = rand(1.5, 3) * (i % 2 ? 1 : -1); blades.add(m); return m;
    });
    const rim = fx.add(plane(T.ring, cyan, 0.01, 0)); rim.position.z = 0.03;
    const shock = fx.add(plane(T.ring, pink, 0.01, 0)); shock.position.z = 0.025;
    const flash = fx.add(plane(T.glow, white, 0.01, 0)); flash.position.z = 0.5;
    const burst = fx.particles(600);
    for (const o of [dome, blades, rim, shock, flash]) o.position.x += DX;   // จุดระเบิดอยู่ที่ปลายทาง
    let boomed = false, flashed = false;
    const colOf = () => [cyan, pink, vio, white][(Math.random() * 4) | 0];
    return {
      duration: END,
      update(t) {
        orb.material.uniforms.uTime.value = t; dome.material.uniforms.uTime.value = t;
        // ---------- ก่อตัว
        if (t < FORM + 0.15) {
          const k = seg(t, 0, FORM), r = 0.08 + 0.2 * easeOut(k);
          orb.scale.setScalar(r * (1 + Math.sin(t * 20) * 0.05)); orb.material.uniforms.uOpacity.value = 0.9 * seg(t, 0, 0.2) * (1 - seg(t, FORM, FORM + 0.12));
          arcs.scale.setScalar(r * 1.25);
          for (const m of arcM) { m.rotation.x += m.userData.spin.x * 0.016; m.rotation.y += m.userData.spin.y * 0.016; m.rotation.z += m.userData.spin.z * 0.016; m.material.opacity = 0.85 * seg(t, 0, 0.25) * (1 - seg(t, FORM, FORM + 0.1)); }
          for (let i = 0; i < 4; i++) {                                      // ประกายถูกดูดเข้าหาลูกพลัง
            const a = rand(0, TAU), rr = rand(0.5, 0.9);
            sparkle.emit({ x: SX + Math.cos(a) * rr, y: SY + Math.sin(a) * rr, z: 0.32 + rand(-0.3, 0.3), vx: -Math.cos(a) * rr * 2, vy: -Math.sin(a) * rr * 2, vz: 0, ttl: 0.45, size: rand(0.02, 0.04), size1: 0, color: colOf() });
          }
          gring.scale.setScalar(0.18 + 0.12 * k); gring.material.opacity = 0.5 * k;
        } else { orb.material.uniforms.uOpacity.value = 0; for (const m of arcM) m.material.opacity = 0; }
        // ---------- แสงวาบดาวสี่แฉกตอนพุ่งขึ้น
        if (t >= FORM && !flashed) { flashed = true; for (let i = 0; i < 60; i++) { const a = rand(0, TAU), s = rand(0.5, 2); sparkle.emit({ x: SX, y: SY, z: 0.35, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(-0.5, 1), drag: 2.5, ttl: rand(0.4, 0.8), size: rand(0.02, 0.05), size1: 0, color: colOf() }); } }
        { const k = seg(t, FORM, FORM + 0.35), on = t >= FORM ? 1 - k : 0;
          star.scale.set(0.9 * on + 0.001, 0.06 * on + 0.001, 1); star.material.opacity = on;
          starH.scale.setScalar(0.35 * on + 0.001); starH.material.opacity = on;
          if (t >= FORM) { gring.scale.setScalar(0.3 + 0.4 * k); gring.material.opacity = 0.5 * (1 - seg(t, FORM, BOOM)); } }
        // ---------- ดาวหางริบบิ้น
        const fly = t >= FORM && t < BOOM + 0.25;
        if (fly) {
          const uh = Math.min(1, seg(t, FORM, BOOM)), tailLen = 0.42;
          strands.forEach((rb, si) => {
            const ph = (si / strands.length) * TAU;
            for (let i = 0; i < N; i++) {
              const k = i / (N - 1), u = Math.max(0, uh - k * tailLen);
              const p = path(u), rad = (0.03 + 0.22 * k ** 0.9) * (1 + 0.3 * Math.sin(si * 1.7)), ang = ph + u * 26 - t * 6 + k * 3;
              pts[i].set(p.x + Math.cos(ang) * rad * 0.6, p.y + Math.sin(ang) * rad, p.z + Math.cos(ang + 1.3) * rad * 0.5);
            }
            const fade = 1 - seg(t, BOOM, BOOM + 0.2);
            rb.set(pts, (k) => (0.018 + 0.03 * (1 - Math.abs(k - 0.35) * 2)) * (si % 2 ? 0.7 : 1), fade * (si % 2 ? 0.9 : 1.3));
          });
          const hp = path(uh); head.position.set(hp.x, hp.y, hp.z + 0.02); head.scale.setScalar(0.18 + 0.04 * Math.sin(t * 30)); head.material.opacity = 1 - seg(t, BOOM, BOOM + 0.1);
          if (Math.random() < 0.9) sparkle.emit({ x: hp.x + rand(-0.08, 0.08), y: hp.y + rand(-0.08, 0.08), z: hp.z, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(-0.6, 0.1), ttl: rand(0.3, 0.7), size: rand(0.02, 0.04), size1: 0, color: colOf() });
        } else { for (const rb of strands) rb.mesh.visible = t < FORM ? false : rb.mesh.visible && false; head.material.opacity = 0; }
        if (t >= FORM && t < BOOM + 0.25) for (const rb of strands) rb.mesh.visible = true;
        // ---------- ตูม: โดมพลัง
        if (t >= BOOM) {
          if (!boomed) {
            boomed = true; dome.visible = true; fx.shake(0.35, 0.5); fx.flash(0.5, 0.35);
            for (let i = 0; i < 360; i++) { const a = rand(0, TAU), sp = rand(1, 3.5); burst.emit({ x: DX, y: 0, z: rand(0.05, 0.6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-0.3, 1.6), drag: 2.2, ttl: rand(0.6, 1.3), size: rand(0.03, 0.08), size1: 0, color: colOf() }); }
          }
          const q = t - BOOM, grow = easeOut(seg(q, 0, 0.35)), fade = 1 - seg(t, END - 0.7, END);
          const wob = 1 + Math.sin(q * 7) * 0.03;
          dome.scale.set(1.02 * grow * wob, 0.95 * grow / wob, 0.78 * grow); dome.position.set(DX, 0, 0.02);
          dome.material.uniforms.uOpacity.value = Math.min(1, q / 0.12) * fade;
          dome.material.uniforms.uDark.value = seg(t, BOOM + 0.9, END - 0.5);
          blades.scale.setScalar(grow); blades.position.z = 0.35 * grow;
          for (const m of bladeM) { m.rotation.z += m.userData.w * 0.016; m.material.opacity = 0.75 * Math.min(1, q / 0.2) * (1 - seg(t, BOOM + 0.9, END - 0.6)); }
          rim.scale.setScalar(1.05 * grow); rim.material.opacity = 0.8 * fade;
          const s = seg(q, 0, 0.7); shock.scale.setScalar(0.4 + 1.6 * easeOut(s)); shock.material.opacity = 0.9 * (1 - s);
          const f = seg(q, 0, 0.35); flash.scale.setScalar(0.6 + 1.8 * easeOut(f)); flash.material.opacity = 1 - f;
          if (q < 1.2 && Math.random() < 0.7) { const a = rand(0, TAU), rr = rand(0.2, 0.95); burst.emit({ x: DX + Math.cos(a) * rr, y: Math.sin(a) * rr, z: rand(0.05, 0.6), vx: 0, vy: 0, vz: rand(0.1, 0.5), ttl: rand(0.3, 0.6), size: rand(0.03, 0.05), size1: 0, color: colOf() }); }
        }
      },
    };
  },

  // ------------------------------ WWQ
  tornado(fx) {
    const T = textures();
    const H = Math.min(3.2, fx.zCap);
    const TRAVEL = fx.travel || 0;            // ระยะเคลื่อนที่ (หน่วยรัศมี) ไปทาง +x = ทิศที่เลือก
    const WARM = 0.4, MOVE = TRAVEL > 0 ? Math.min(4, Math.max(2.2, TRAVEL * 0.6)) : 2.6;
    const STOP = WARM + MOVE, END = STOP + 0.8;
    const wind = C("#dff3ff"), blue = C("#9fd8ff"), dust = C("#8a7a66"), debris = C("#3c3328");
    const swirl = fx.particles(1000, { tex: T.smoke, blending: THREE.NormalBlending });
    const streaks = fx.particles(700);
    const ground = fx.particles(400, { tex: T.smoke, blending: THREE.NormalBlending });
    const bits = fx.particles(200, { blending: THREE.NormalBlending });
    const base = fx.add(plane(T.ring, blue, 0.5, 0));
    const sway = new THREE.Group();
    fx.root.add(sway);
    for (const p of [swirl, streaks, bits]) { fx.root.remove(p.points); sway.add(p.points); }
    // ลูกศรจางๆ บนพื้นบอกทางที่พายุจะวิ่งไป
    const path = TRAVEL > 0 ? fx.add(plane(T.disc, blue, 1, 0)) : null;
    if (path) { path.scale.set(TRAVEL / 2 + 0.3, 0.18, 1); path.position.x = TRAVEL / 2; }
    return {
      duration: END,
      update(t) {
        const on = t < STOP;
        const k = seg(t, WARM, STOP);
        const cx = TRAVEL * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); // ออกตัวช้า-เร่ง-ชะลอ
        sway.position.set(cx + Math.sin(t * 2.3) * 0.12, Math.cos(t * 1.7) * 0.08, 0);
        base.position.x = cx;
        base.scale.setScalar(0.5 + 0.1 * Math.sin(t * 9));
        base.material.opacity = 0.5 * seg(t, 0, 0.3) * (1 - seg(t, STOP - 0.2, END - 0.2));
        if (path) path.material.opacity = 0.18 * seg(t, 0, 0.3) * (1 - seg(t, WARM, STOP));
        if (!on) return;
        const ramp = seg(t, 0, 0.5);
        for (let i = 0; i < 10 * ramp + 2; i++) {
          const a = rand(0, TAU), r = rand(0.12, 0.25);
          const ttl = rand(0.9, 1.3);
          swirl.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.1),
            vx: Math.cos(a) * 0.55, vy: Math.sin(a) * 0.55, vz: H / ttl,
            orbit: rand(7, 10), ttl, size: rand(0.12, 0.2), size1: 0.45,
            color: Math.random() < 0.6 ? wind : blue, alpha: 0.42 });
        }
        for (let i = 0; i < 5; i++) {
          const a = rand(0, TAU), r = rand(0.1, 0.3), ttl = rand(0.5, 0.9);
          streaks.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, H * 0.3),
            vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.7, vz: (H * 0.8) / ttl,
            orbit: 11, ttl, size: 0.035, size1: 0.01, color: wind, alpha: 0.9 });
        }
        // ฝุ่นบนพื้นอยู่ในพิกัดโลก จึงทิ้งเป็นรอยตามทางที่พายุผ่าน
        for (let i = 0; i < 2; i++) {
          const a = rand(0, TAU), r = rand(0.25, 0.55);
          ground.emit({ x: sway.position.x + Math.cos(a) * r, y: sway.position.y + Math.sin(a) * r, z: 0.02,
            vx: Math.cos(a) * 0.5 - Math.sin(a) * 0.8, vy: Math.sin(a) * 0.5 + Math.cos(a) * 0.8, drag: 1.2,
            ttl: rand(1.0, 1.6), size: 0.25, size1: 0.6, color: dust, alpha: 0.32 });
        }
        if (Math.random() < 0.6) {
          const a = rand(0, TAU), r = rand(0.15, 0.35), ttl = rand(0.8, 1.4);
          bits.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: Math.cos(a) * 0.4, vy: Math.sin(a) * 0.4,
            vz: (H * 0.7) / ttl, orbit: 8, ttl, size: rand(0.03, 0.05), color: debris, alpha: 1 });
        }
      },
    };
  },

  // ------------------------------ WWE
  alacrity(fx) {
    const T = textures();
    const orange = C("#ff8a2a"), violet = C("#b46bff"), gold = C("#ffd27a");
    const streams = fx.particles(900);
    const sparkle = fx.particles(200);
    const ringA = fx.add(plane(T.ring, orange, 0.8, 0));
    const ringB = fx.add(plane(T.ring, violet, 0.8, 0));
    const aura = fx.add(plane(T.glow, gold, 0.9, 0));
    let burst = false;
    return {
      duration: 3.0,
      update(t) {
        const fade = seg(t, 0, 0.3) * (1 - seg(t, 2.3, 3.0));
        ringA.scale.setScalar(0.8 + 0.12 * Math.sin(t * 8));
        ringB.scale.setScalar(0.95 + 0.12 * Math.sin(t * 8 + Math.PI));
        ringA.rotation.z = t * 2; ringB.rotation.z = -t * 2;
        ringA.material.opacity = 0.8 * fade; ringB.material.opacity = 0.8 * fade;
        aura.material.opacity = (0.35 + 0.15 * Math.sin(t * 12)) * fade;
        if (t < 2.2) {
          for (let s = 0; s < 2; s++) {
            const a = t * 7 + s * Math.PI;
            for (let i = 0; i < 4; i++) {
              const r = 0.75 + rand(-0.06, 0.06);
              streams.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.05), vz: rand(1.0, 1.6),
                orbit: 5, ttl: rand(0.7, 1.0), size: rand(0.05, 0.09), size1: 0.01, color: s ? violet : orange });
            }
          }
        }
        if (!burst && t > 2.0) {
          burst = true;
          for (let i = 0; i < 150; i++) {
            const a = rand(0, TAU), sp = rand(0.3, 1.2);
            sparkle.emit({ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: rand(0.2, 1.2),
              vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.5, 2), drag: 1.5,
              ttl: rand(0.5, 1), size: rand(0.03, 0.07), size1: 0, color: Math.random() < 0.5 ? gold : violet });
          }
        }
      },
    };
  },

  // ------------------------------ EEQ
  forgespirit(fx) {
    const T = textures();
    const yellow = C("#ffd36b"), orange = C("#ff7a1a"), red = C("#e8340f"), blue = C("#9fe8ff");
    const gather = fx.particles(500);
    const flames = fx.particles(900);
    const smoke = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
    const spirit = new THREE.Group();
    fx.root.add(spirit);
    const bodyMat = fx.track(new THREE.MeshBasicMaterial({ color: 0xff9b3a, transparent: true, opacity: 1 }));
    const body = new THREE.Mesh(fx.track(new THREE.SphereGeometry(1, 24, 16)), bodyMat);
    body.scale.set(0.17, 0.17, 0.24); body.position.z = 0.45;
    const head = new THREE.Mesh(body.geometry, bodyMat);
    head.scale.setScalar(0.12); head.position.z = 0.8;
    spirit.add(body, head);
    const bodyGlow = plane(T.glow, orange, 0.55, 1); bodyGlow.position.z = 0.5; spirit.add(bodyGlow);
    const eyeL = plane(T.glow, blue, 0.05, 1), eyeR = plane(T.glow, blue, 0.05, 1);
    eyeL.position.set(-0.045, -0.06, 0.84); eyeR.position.set(0.045, -0.06, 0.84);
    spirit.add(eyeL, eyeR);
    spirit.scale.setScalar(0.0001);
    const flash = fx.add(plane(T.glow, yellow, 0.01, 0));
    const ring = fx.add(plane(T.ring, orange, 1, 0));
    const APPEAR = 1.2;
    return {
      duration: 3.6,
      update(t) {
        if (t < APPEAR) {
          ring.material.opacity = 0.8 * seg(t, 0, 0.3);
          ring.scale.setScalar(1.1 - 0.6 * seg(t, 0, APPEAR));
          for (let i = 0; i < 9; i++) {
            const a = rand(0, TAU), r = rand(0.9, 1.15);
            gather.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.15),
              vx: -Math.cos(a) * r * 1.4, vy: -Math.sin(a) * r * 1.4, vz: rand(0.2, 0.6),
              orbit: 3, ttl: 0.7, size: rand(0.05, 0.1), size1: 0.02, color: Math.random() < 0.5 ? orange : red });
          }
        } else {
          ring.material.opacity = 0.8 * (1 - seg(t, APPEAR, APPEAR + 0.4));
          const f = seg(t, APPEAR, APPEAR + 0.45);
          flash.scale.setScalar(0.4 + 1.6 * easeOut(f));
          flash.material.opacity = 1 - f;
          const vanish = seg(t, 3.0, 3.6);
          const sc = easeOutBack(seg(t, APPEAR, APPEAR + 0.4)) * (1 - vanish);
          spirit.scale.setScalar(Math.max(0.0001, sc));
          spirit.position.z = Math.sin(t * 4) * 0.04;
          bodyMat.opacity = 1 - vanish;
          if (t < 3.1) {
            for (let i = 0; i < 7; i++) {
              const a = rand(0, TAU), r = rand(0, 0.15);
              const z = rand(0.3, 0.85);
              flames.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: z + spirit.position.z,
                vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.1), vz: rand(0.5, 1.1),
                ttl: rand(0.35, 0.7), size: rand(0.08, 0.16), size1: 0.02,
                color: z > 0.65 ? yellow : Math.random() < 0.5 ? orange : red });
            }
            if (Math.random() < 0.3) {
              smoke.emit({ x: rand(-0.1, 0.1), y: rand(-0.1, 0.1), z: 1.0, vz: 0.5, ttl: 1.2,
                size: 0.15, size1: 0.4, color: C("#3b2a22"), alpha: 0.35 });
            }
          }
        }
      },
    };
  },

  // ------------------------------ EEW  Chaos Meteor (ตกจากฟ้าแล้วกลิ้งไปตามทิศ +x เป็นระยะ fx.travel)
  // รอยแยกนรกเปิดบนฟ้า → อุกกาบาตหินลาวาขนาดใหญ่ลุกเป็นไฟพุ่งเฉียงลงพร้อมควันดำหนา จอสั่นแรงขึ้นเรื่อยๆ
  // → กระแทก: แสงวาบ จอสั่นหนัก คลื่น 2 ชั้น เสาไฟพุ่ง เศษหินกระเด็น หลุมลาวา
  // → กลิ้งไปตามทาง ระเบิดไฟเป็นจังหวะ ทิ้ง "ทางไฟลุก" ไว้ตลอดทาง · persist = ทางไฟค้างจนกว่าจะ release()
  chaosmeteor(fx) {
    const T = textures();
    const H = Math.min(6, fx.zCap);
    const orange = C("#ff6a1a"), yellow = C("#ffcf5a"), red = C("#d9260b"), crimson = C("#8a0a05"), smokeC = C("#1d1512"), rockC = C("#2a1408");
    const L = Math.max(0.8, fx.travel || 2);                 // ระยะกลิ้ง (หน่วยรัศมี)
    const FALL = 1.15, ROLL = Math.min(4.2, Math.max(1.2, L * 0.55)), ROLL_END = FALL + ROLL;
    const rockMat = fx.track(new THREE.MeshStandardMaterial({
      color: 0x1e0d05, emissive: 0xff3a08, emissiveIntensity: 1.6, roughness: 0.9, flatShading: true, transparent: true,
    }));
    const rock = new THREE.Mesh(fx.track(new THREE.IcosahedronGeometry(0.42, 1)), rockMat);
    // ขรุขระ: ดันจุดยอดเข้าออกแบบสุ่ม
    { const pa = rock.geometry.attributes.position; for (let k = 0; k < pa.count; k++) { const f = rand(0.82, 1.12); pa.setXYZ(k, pa.getX(k) * f, pa.getY(k) * f, pa.getZ(k) * f); } rock.geometry.computeVertexNormals(); }
    fx.add(rock);
    const halo = fx.add(plane(T.glow, orange, 1.0, 0));
    const aura = fx.add(plane(T.glow, red, 1.4, 0));
    // รอยแยกนรกบนฟ้า
    const riftZ = H * 0.95;
    const rift = fx.add(plane(T.sigil, red, 0.01, 0)); rift.position.set(-2.4, 0, riftZ);
    const riftGlow = fx.add(plane(T.glow, crimson, 0.01, 0)); riftGlow.position.set(-2.4, 0, riftZ - 0.01);
    const warn = fx.add(plane(T.disc, red, 0.6, 0)); warn.position.z = 0.01;
    const warnRing = fx.add(plane(T.ring, orange, 0.6, 0)); warnRing.position.z = 0.012;
    const shock = fx.add(plane(T.ring, yellow, 0.01, 0)); shock.position.z = 0.02;
    const shock2 = fx.add(plane(T.ring, red, 0.01, 0)); shock2.position.z = 0.021;
    const flash = fx.add(plane(T.glow, yellow, 0.01, 0)); flash.position.z = 0.4;
    const pillar = fx.add(beam(orange, 0)); pillar.scale.set(0.001, 0.001, H);
    const crater = fx.add(plane(T.disc, red, 0.7, 0)); crater.position.z = 0.009;
    // ทางไฟลุก: พื้นไหม้ + ลาวาเรือง ยืดตามระยะที่กลิ้งไปแล้ว
    const endPit = fx.add(plane(T.disc, orange, 0.55, 0)); endPit.position.set(L, 0, 0.011);
    // ตอนจบ: อุกกาบาตแตกเป็นก้อนหินลาวากระเด็น
    const fragGeo = fx.track(new THREE.IcosahedronGeometry(0.1, 0));
    const frags = Array.from({ length: 14 }, () => {
      const m = new THREE.Mesh(fragGeo, rockMat); m.visible = false; fx.add(m);
      const a = rand(0, TAU), sp = rand(1.2, 3);
      return { m, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.5, 3.8), sc: rand(0.6, 1.5), spin: rand(4, 12) };
    });
    const endShock = fx.add(plane(T.ring, yellow, 0.01, 0)); endShock.position.set(L, 0, 0.022);
    const endFlash = fx.add(plane(T.glow, yellow, 0.01, 0)); endFlash.position.set(L, 0, 0.45);
    let shattered = false;
    const trail = fx.particles(1400);
    const embers = fx.particles(700);
    const smoke = fx.particles(420, { tex: T.smoke, blending: THREE.NormalBlending });
    const debris = fx.particles(160, { blending: THREE.NormalBlending });
    const PK = Math.min(4, Math.max(1, L / 5));             // ทางไฟยาวขึ้น → เพิ่มจำนวนอนุภาคให้ไฟยังหนาแน่นตลอดทาง
    const flames = fx.particles(Math.round(2000 * PK));
    const flares = fx.particles(Math.round(600 * PK));
    const sparks = fx.particles(400);
    const W = 0.34;                                           // ครึ่งความกว้างทางไฟ
    let impacted = false, lastPulse = 0;
    const start = new THREE.Vector3(-2.4, 0, riftZ), land = new THREE.Vector3(0, 0, 0.4);
    const endAt = () => (fx.endAt != null ? fx.endAt : fx.persist ? Infinity : ROLL_END + 6);
    const p = new THREE.Vector3();
    const burst = (x, n, big) => {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), sp = rand(0.6, big ? 3.4 : 2);
        embers.emit({ x, y: 0, z: 0.15, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1, big ? 4 : 2.5), grav: -6, drag: 0.8,
          ttl: rand(0.6, 1.3), size: rand(0.05, 0.11), size1: 0.01, color: Math.random() < 0.4 ? yellow : Math.random() < 0.6 ? orange : red });
      }
    };
    return {
      get duration() { return endAt() + 1.2; },
      update(t, dt) {
        const E = endAt();
        const fresh = fx._fresh != null ? fx._fresh : (fx._fresh = t < 0.5);   // false = โหลดกลับมาตอนรีโหลด (ข้ามฉากตก/กลิ้ง/แตก)                      // false = โหลดกลับมาตอนรีโหลด (ข้ามฉากตก/กลิ้ง)
        // รอยแยกนรกบนฟ้า
        const rk0 = easeOut(seg(t, 0, 0.5)), rf0 = 1 - seg(t, FALL, FALL + 0.8);
        rift.scale.setScalar(1.6 * rk0); rift.rotation.z = t * 1.2; rift.material.opacity = 0.85 * rk0 * rf0;
        riftGlow.scale.setScalar(2.2 * rk0 * (1 + 0.1 * Math.sin(t * 9))); riftGlow.material.opacity = 0.7 * rk0 * rf0;
        if (t < FALL) {
          const k = seg(t, 0.25, FALL);
          p.lerpVectors(start, land, k * k);
          if (k > 0) {
            warn.material.opacity = 0.55 * k; warn.scale.setScalar(0.35 + 0.5 * k);
            warnRing.material.opacity = 0.8 * k * (0.6 + 0.4 * Math.sin(t * 25)); warnRing.scale.setScalar(0.9 - 0.4 * k);
            fx.shake(0.012 + 0.04 * k, 0.05);
            for (let i = 0; i < 22; i++) {
              trail.emit({ x: p.x + rand(-0.15, 0.15), y: p.y + rand(-0.15, 0.15), z: p.z + rand(-0.15, 0.15),
                vx: rand(-0.3, 0.3) - 0.6, vy: rand(-0.3, 0.3), vz: rand(0, 0.6),
                ttl: rand(0.3, 0.7), size: rand(0.18, 0.34), size1: 0.03, color: Math.random() < 0.35 ? yellow : Math.random() < 0.7 ? orange : red });
            }
            for (let i = 0; i < 3; i++) smoke.emit({ x: p.x + rand(-0.1, 0.1), y: p.y + rand(-0.1, 0.1), z: p.z, vx: -0.4, vz: 0.25, ttl: rand(1.2, 1.8), size: 0.32, size1: 0.9, color: smokeC, alpha: 0.6 });
          } else p.copy(start);
        } else {
          if (!impacted) {
            impacted = true;
            if (fresh) {
              fx.flash(0.8, 0.5); fx.shake(0.22, 0.6);
              burst(0, 320, true);
              for (let i = 0; i < 70; i++) {
                const a = rand(0, TAU), sp = rand(1, 3.2);
                debris.emit({ x: 0, y: 0, z: 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.5, 3.5), grav: -7,
                  ttl: rand(0.8, 1.4), size: rand(0.05, 0.1), size1: 0.04, color: rockC, alpha: 1 });
              }
              for (let i = 0; i < 40; i++) {
                const a = rand(0, TAU);
                smoke.emit({ x: Math.cos(a) * 0.25, y: Math.sin(a) * 0.25, z: 0.05, vx: Math.cos(a) * 1, vy: Math.sin(a) * 1, vz: 0.3,
                  drag: 1.5, ttl: rand(1.2, 2), size: 0.35, size1: 1.0, color: smokeC, alpha: 0.55 });
              }
            }
          }
          warn.material.opacity = 0.55 * (1 - seg(t, FALL, FALL + 0.3)); warnRing.material.opacity = 0;
          const s1 = seg(t, FALL, FALL + 0.7), s2 = seg(t, FALL + 0.12, FALL + 0.95);
          shock.scale.setScalar(0.2 + 2.2 * easeOut(s1)); shock.material.opacity = fresh ? 1 - s1 : 0;
          shock2.scale.setScalar(0.2 + 3 * easeOut(s2)); shock2.material.opacity = fresh ? 0.8 * (1 - s2) : 0;
          const f = seg(t, FALL, FALL + 0.45);
          flash.scale.setScalar(0.5 + 2.4 * easeOut(f)); flash.material.opacity = fresh ? 1 - f : 0;
          const pk = seg(t, FALL, FALL + 0.15), pf = 1 - seg(t, FALL + 0.2, FALL + 0.8);
          pillar.scale.set(0.5 * pk + 0.001, 0.5 * pk + 0.001, H); pillar.material.opacity = fresh ? 0.75 * pk * pf : 0;
          const rk = easeOut(seg(t, FALL, ROLL_END));
          p.set(L * rk, Math.sin(rk * 11) * 0.05, 0.4);
          if (t < ROLL_END) {
            rock.rotation.y += dt * 8;
            // ระเบิดไฟเป็นจังหวะระหว่างกลิ้ง
            if (t - lastPulse > 0.4) { lastPulse = t; burst(p.x, 50, false); fx.shake(0.04, 0.15); }
            for (let i = 0; i < 8; i++) {
              trail.emit({ x: p.x + rand(-0.25, 0.25), y: p.y + rand(-0.25, 0.25), z: p.z + rand(-0.1, 0.3), vx: rand(-0.3, 0.1), vz: rand(0.4, 1),
                ttl: rand(0.3, 0.55), size: rand(0.14, 0.26), size1: 0.02, color: Math.random() < 0.5 ? yellow : orange });
            }
            if (Math.random() < 0.6) smoke.emit({ x: p.x, y: p.y, z: 0.6, vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.1), vz: 0.35, ttl: rand(1.2, 1.8), size: 0.3, size1: 0.9, color: smokeC, alpha: 0.5 });
          }
        }
        rock.position.copy(p);
        rock.rotation.x += dt * 4;
        rockMat.emissiveIntensity = 1.4 + 0.6 * Math.sin(t * 13);
        // แตกกระจายที่ปลายทาง
        if (!shattered && t >= ROLL_END) {
          shattered = true;
          if (fresh) {
            fx.flash(0.55, 0.4); fx.shake(0.15, 0.45);
            burst(L, 260, true);
            for (let i = 0; i < 60; i++) {
              const a = rand(0, TAU), sp = rand(1, 3);
              debris.emit({ x: L, y: 0, z: 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.2, 3.2), grav: -7, ttl: rand(0.7, 1.3), size: rand(0.04, 0.09), size1: 0.03, color: rockC, alpha: 1 });
            }
            for (let i = 0; i < 24; i++) {
              const a = rand(0, TAU);
              smoke.emit({ x: L + Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: 0.1, vx: Math.cos(a) * 0.8, vy: Math.sin(a) * 0.8, vz: 0.3, drag: 1.5, ttl: rand(1.2, 1.9), size: 0.3, size1: 0.9, color: smokeC, alpha: 0.5 });
            }
            for (const fr of frags) fr.m.visible = true;
          }
        }
        if (shattered && fresh) {
          const ft = t - ROLL_END;
          for (const fr of frags) {
            if (!fr.m.visible) continue;
            const z = 0.4 + fr.vz * ft - 4.5 * ft * ft;
            fr.m.position.set(L + fr.vx * ft, fr.vy * ft, Math.max(0.05, z));
            fr.m.rotation.set(ft * fr.spin, ft * fr.spin * 0.7, 0);
            const k = Math.max(0.0001, fr.sc * (1 - seg(ft, 0.7, 1.3)));
            fr.m.scale.setScalar(k);
            if (ft > 1.3) fr.m.visible = false;
            else if (Math.random() < 0.5) trail.emit({ x: fr.m.position.x, y: fr.m.position.y, z: fr.m.position.z, vz: 0.2, ttl: 0.3, size: 0.08, size1: 0.01, color: Math.random() < 0.5 ? orange : yellow });
          }
        }
        const es = seg(t, ROLL_END, ROLL_END + 0.7);
        endShock.scale.setScalar(0.2 + 2 * easeOut(es)); endShock.material.opacity = shattered && fresh ? 0.9 * (1 - es) : 0;
        const ef = seg(t, ROLL_END, ROLL_END + 0.4);
        endFlash.scale.setScalar(0.4 + 1.8 * easeOut(ef)); endFlash.material.opacity = shattered && fresh ? 1 - ef : 0;
        const vanish = seg(t, ROLL_END, ROLL_END + 0.08);   // ก้อนหลักหายทันทีตอนแตก
        const rs = Math.max(0.0001, 1 - vanish);
        rock.scale.setScalar(rs); rockMat.opacity = 1 - vanish;
        halo.position.set(p.x, p.y, p.z); halo.material.opacity = 0.85 * (1 - vanish) * seg(t, 0.25, 0.45);
        aura.position.set(p.x, p.y, p.z - 0.02); aura.material.opacity = 0.5 * (1 - vanish) * seg(t, 0.25, 0.45) * (0.8 + 0.2 * Math.sin(t * 11));
        // ทางไฟลุก (ยาวตามระยะที่กลิ้งไปแล้ว) — ค้างจนกว่าจะลบ
        const reached = t < FALL ? 0 : L * easeOut(seg(t, FALL, ROLL_END));
        const fade = 1 - seg(t, E, E + 1.0);
        const span = Math.max(0.001, reached + 0.4);
        crater.material.opacity = 0; endPit.material.opacity = 0;   // ไม่มีแผ่นพื้น: ทางไฟเป็นเปลวไฟล้วน
        if (t < E && reached > 0) {
          const calm = t > ROLL_END + 4;
          // พื้นไฟแบบเดิม
          const n = nEmit((calm ? 2.2 : 3.5) * span, 1);
          for (let i = 0; i < n; i++) {
            const x = rand(-0.2, reached + 0.2), y = rand(-W, W) * (1 - Math.abs(Math.random() - 0.5) * 0.4);
            flames.emit({ x, y, z: 0.02, vx: rand(-0.06, 0.06), vy: rand(-0.06, 0.06), vz: rand(0.45, 1.05), ttl: rand(0.45, 0.9),
              size: rand(0.11, 0.2), size1: 0.02, color: Math.random() < 0.3 ? yellow : Math.random() < 0.65 ? orange : red });
          }
          // + เปลวไฟลุกโชน: ลิ้นไฟสูงพุ่งขึ้นแทรกเป็นระยะ เอนตามลมเล็กน้อย
          const sway = Math.sin(t * 1.7) * 0.1;
          for (let i = 0, m = nEmit((calm ? 1.0 : 1.4) * span, 1); i < m; i++) {
            const x = rand(0, reached), y = rand(-W, W) * 0.6;
            flames.emit({ x, y, z: 0.02, vx: rand(-0.06, 0.06) + sway, vy: rand(-0.06, 0.06), vz: rand(1.6, 2.4), ttl: rand(0.55, 0.9),
              size: rand(0.18, 0.28), size1: 0.03, color: Math.random() < 0.35 ? yellow : Math.random() < 0.7 ? orange : red });
          }
          // เปลวพวยพุ่งเป็นระยะ (ไฟปะทุ)
          if (Math.random() < (calm ? 0.05 : 0.09) * span) {
            const x = rand(0, reached), y = rand(-W, W) * 0.6;
            for (let i = 0; i < 26; i++) {
              flares.emit({ x: x + rand(-0.08, 0.08), y: y + rand(-0.08, 0.08), z: 0.02, vx: rand(-0.15, 0.15) + sway, vy: rand(-0.15, 0.15), vz: rand(2, 3.4), ttl: rand(0.4, 0.75),
                size: rand(0.18, 0.32), size1: 0.03, color: Math.random() < 0.4 ? yellow : orange });
            }
          }
          if (Math.random() < 0.35 * span) { const x = rand(0, reached); sparks.emit({ x, y: rand(-W, W), z: 0.1, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0.8, 1.6), drag: 0.6, ttl: rand(0.6, 1.1), size: 0.035, size1: 0, color: yellow }); }
          if (Math.random() < (calm ? 0.12 : 0.25) * span) { const x = rand(0, reached); smoke.emit({ x, y: rand(-W, W), z: 0.55, vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(0.2, 0.4), ttl: rand(1.6, 2.4), size: 0.3, size1: 0.8, color: smokeC, alpha: 0.32 }); }
        }
      },
    };
  },

  // ------------------------------ QWE  (คลื่นรูปกรวยไปทาง +x)
  deafeningblast(fx) {
    const T = textures();
    const cols = [C("#4fc3ff"), C("#c06bff"), C("#ff9a3c")];
    const HALF = Math.PI / 5;
    const waves = cols.map((c, i) => {
      const m = new THREE.Mesh(
        fx.track(new THREE.RingGeometry(0.78, 1, 48, 1, -HALF, HALF * 2)),
        fx.track(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })),
      );
      m.position.z = 0.06 + i * 0.03;
      fx.add(m);
      return { m, d: i * 0.13 };
    });
    const flash = fx.add(plane(T.glow, C("#f4eaff"), 0.01, 0));
    const notes = fx.particles(700);
    return {
      duration: 2.4,
      update(t) {
        for (const w of waves) {
          const k = seg(t, w.d, w.d + 1.1);
          const s = 0.05 + 0.98 * easeOut(k);
          w.m.scale.setScalar(s);
          w.m.material.opacity = k > 0 ? 0.9 * (1 - k) * Math.min(1, k * 10) : 0;
        }
        const f = seg(t, 0, 0.35);
        flash.scale.setScalar(0.2 + 0.4 * easeOut(f));
        flash.material.opacity = 1 - f;
        if (t < 1.2) {
          for (let i = 0; i < 9; i++) {
            const a = rand(-HALF, HALF), sp = rand(0.7, 1.1);
            notes.emit({ x: 0, y: 0, z: rand(0.05, 0.3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-0.05, 0.15),
              ttl: rand(0.6, 1.0), size: rand(0.03, 0.07), size1: 0.01, color: cols[(Math.random() * 3) | 0] });
          }
        }
      },
    };
  },
};

// ===============================================================
//  การโจมตี (ระยะประชิด + ระยะไกล)
//  หน่วย: 1 = 1 ช่อง grid · ผู้โจมตีอยู่ที่ (0,0) · เป้าอยู่ที่ (L,0) · +x = ทิศไปหาเป้า
//  L มาจาก fx.travel (ระยะที่ลาก) · ถ้าแตะเฉยๆ L = 0
// ===============================================================
const atkMetal = (fx, color = 0xdfe5ee) => fx.track(new THREE.MeshStandardMaterial({
  color, metalness: 0.35, roughness: 0.28, emissive: 0x2a3644, emissiveIntensity: 0.35, transparent: true,
}));
const atkMat = (fx, color, rough = 0.8) => fx.track(new THREE.MeshStandardMaterial({ color, roughness: rough, transparent: true }));
const gBox = (fx, w, h, d) => fx.track(new THREE.BoxGeometry(w, h, d));
const gCylX = (fx, r, len, seg = 8) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return fx.track(g); };
const gConeX = (fx, r, len, seg = 6) => { const g = new THREE.ConeGeometry(r, len, seg); g.rotateZ(-Math.PI / 2); return fx.track(g); };
const meshAt = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
function setOpacity(group, o) { group.traverse((m) => { if (m.material) m.material.opacity = (m.material.userData && m.material.userData.glowBase != null ? m.material.userData.glowBase : 1) * o; }); }

// ---- อาวุธ 3D (ปลายชี้ +x) ----
function buildArrow(fx) {
  const g = new THREE.Group();
  g.add(meshAt(gCylX(fx, 0.012, 0.8), atkMat(fx, 0x8a5a32)));
  g.add(meshAt(gConeX(fx, 0.035, 0.12), atkMetal(fx), 0.46));
  const fl = atkMat(fx, 0xd23a2a, 0.6);
  g.add(meshAt(gBox(fx, 0.15, 0.003, 0.07), fl, -0.34));
  const f2 = meshAt(gBox(fx, 0.15, 0.003, 0.07), fl, -0.34); f2.rotation.x = Math.PI / 2; g.add(f2);
  return g;
}
// ---- ชิ้นส่วนแฟนตาซีใช้ร่วมกัน ----
const glowMat = (fx, color) => fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }));
const goldMat = (fx) => { const m = atkMetal(fx, 0xd9a93f); m.emissive.set(0x5a3a00); return m; };
function extrudeXY(fx, shape, depth, mat, bevel = 0.006) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(fx.track(geo), mat);
}
function gem(fx, color, size, x, y = 0, z = 0) {
  const m = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(size)), glowMat(fx, color));
  m.position.set(x, y, z); return m;
}

// มีดสั้นแฟนตาซี: ใบคดแบบกริช อักขระม่วงเรืองแสง การ์ดทองมีเขี้ยว ปุ่มอัญมณี · ปลายที่ x = 0.29
function buildKnife(fx) {
  const g = new THREE.Group();
  const steel = atkMetal(fx, 0xcfd5e6), gold = goldMat(fx), rune = glowMat(fx, 0xc77dff);
  const sh = new THREE.Shape();
  sh.moveTo(-0.02, 0.03);
  sh.quadraticCurveTo(0.05, 0.05, 0.09, 0.028);
  sh.quadraticCurveTo(0.14, 0.008, 0.19, 0.026);
  sh.quadraticCurveTo(0.24, 0.035, 0.29, 0.0);
  sh.quadraticCurveTo(0.22, -0.02, 0.16, -0.02);
  sh.quadraticCurveTo(0.1, -0.03, 0.05, -0.012);
  sh.quadraticCurveTo(0.01, -0.03, -0.02, -0.03);
  sh.lineTo(-0.02, 0.03);
  g.add(extrudeXY(fx, sh, 0.008, steel, 0.003));
  for (const z of [0.0075, -0.0075]) g.add(meshAt(gBox(fx, 0.17, 0.007, 0.002), rune, 0.1, 0.004, z));
  // การ์ดทอง: แท่งกลาง + เขี้ยวโค้ง 2 ข้าง
  g.add(meshAt(gBox(fx, 0.025, 0.1, 0.025), gold, -0.03));
  for (const sgn of [1, -1]) {
    const fang = meshAt(gConeX(fx, 0.012, 0.06, 5), gold, -0.005, sgn * 0.055); fang.rotation.z = sgn * 0.6; g.add(fang);
  }
  g.add(meshAt(gCylX(fx, 0.016, 0.12, 8), atkMat(fx, 0x2a1630), -0.1));
  g.add(meshAt(gCylX(fx, 0.02, 0.012, 8), gold, -0.07));
  g.add(gem(fx, 0xb44dff, 0.026, -0.18));
  return g;
}

// ขวานใหญ่ 2 คมแฟนตาซี · ด้ามตามแกน x · หัวขวานที่ x = AXE.headX · คมหลักฝั่ง +y คมรองฝั่ง -y
const AXE = { scale: 1.2, headX: 0.4, edgeY: 0.41 };   // edgeY = กลางคม (ก่อนคูณ scale)
function buildAxe(fx) {
  const g = new THREE.Group();
  const gold = goldMat(fx), rune = glowMat(fx, 0xff7a2a);
  g.add(meshAt(gCylX(fx, 0.03, 1.05), atkMat(fx, 0x3a2416)));
  for (const x of [-0.18, 0.05, 0.25]) g.add(meshAt(gCylX(fx, 0.038, 0.025, 10), gold, x));     // ปลอกทอง
  g.add(meshAt(gCylX(fx, 0.037, 0.18), atkMat(fx, 0x24150d), -0.36));                               // ด้ามจับพันหนัง
  g.add(gem(fx, 0xff5a1a, 0.05, -0.55));                                                          // อัญมณีไฟท้ายด้าม
  const sh = new THREE.Shape();                    // ใบขวานครึ่งบน (ปีกกว้างแบบขวานศึก)
  sh.moveTo(-0.06, 0.0);
  sh.lineTo(0.06, 0.0);
  sh.lineTo(0.07, 0.07);
  sh.quadraticCurveTo(0.2, 0.15, 0.24, 0.43);
  sh.quadraticCurveTo(0.0, 0.36, -0.24, 0.43);
  sh.quadraticCurveTo(-0.2, 0.15, -0.07, 0.07);
  sh.lineTo(-0.06, 0.0);
  const steel = atkMetal(fx, 0x5c636d);           // เหล็กดำ ให้อักขระเรืองแสงเด่น
  for (const side of [1, -1]) {
    const blade = extrudeXY(fx, sh, 0.036, steel, 0.01);
    blade.position.set(AXE.headX, side * 0.03, 0); blade.scale.y = side;
    g.add(blade);
    // คมเรืองแสงไฟ + อักขระบนใบ 2 หน้า
    const edge = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.33, 0.009, 4, 20, 1.45)), rune);
    edge.position.set(AXE.headX, side * 0.06, 0); edge.rotation.z = side > 0 ? Math.PI / 2 - 0.72 : -Math.PI / 2 - 0.72;
    edge.scale.z = 3; g.add(edge);
    for (const z of [0.03, -0.03]) {
      for (let k = 0; k < 3; k++) {
        const r = meshAt(gBox(fx, 0.025, 0.06, 0.003), rune, AXE.headX - 0.06 + k * 0.06, side * (0.17 + (k % 2) * 0.04), z);
        r.rotation.z = (k - 1) * 0.5; g.add(r);
      }
    }
  }
  g.add(meshAt(gBox(fx, 0.15, 0.11, 0.08), gold, AXE.headX));                                     // ปลอกกลางทอง
  g.add(gem(fx, 0xff5a1a, 0.04, AXE.headX, 0, 0.045));
  g.add(gem(fx, 0xff5a1a, 0.04, AXE.headX, 0, -0.045));
  g.add(meshAt(gConeX(fx, 0.035, 0.16, 6), gold, AXE.headX + 0.14));                             // หนามปลายทอง
  g.scale.setScalar(AXE.scale);
  return g;
}

// ดาบยาวแฟนตาซี: ใบเหล็กฟ้าอ่อน ร่องกลางเรืองแสงฟ้า การ์ดทองปีกโค้ง อัญมณีกลาง · ปลายที่ x = 0.7
function buildSword(fx) {
  const g = new THREE.Group();
  const steel = atkMetal(fx, 0xdde8f6), gold = goldMat(fx), rune = glowMat(fx, 0x5fd8ff);
  const sh = new THREE.Shape();                    // ใบดาบเรียวจากโคนกว้างไปปลายแหลม
  sh.moveTo(-0.19, 0.042);
  sh.lineTo(0.5, 0.03);
  sh.quadraticCurveTo(0.62, 0.025, 0.7, 0.0);
  sh.quadraticCurveTo(0.62, -0.025, 0.5, -0.03);
  sh.lineTo(-0.19, -0.042);
  sh.lineTo(-0.19, 0.042);
  g.add(extrudeXY(fx, sh, 0.012, steel, 0.004));
  for (const z of [0.0105, -0.0105]) g.add(meshAt(gBox(fx, 0.6, 0.012, 0.002), rune, 0.16, 0, z));   // ร่องอักขระ
  // การ์ด: แกนทอง + ปีกโค้ง (ครึ่งวง) ชี้ไปทางใบดาบ
  g.add(meshAt(gBox(fx, 0.04, 0.12, 0.04), gold, -0.205));
  for (const sgn of [1, -1]) {
    const wing = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.07, 0.016, 6, 12, Math.PI * 0.8)), gold);
    wing.position.set(-0.17, sgn * 0.12, 0); wing.rotation.z = sgn > 0 ? -Math.PI * 0.9 : Math.PI * 0.1; wing.scale.z = 1.4;
    g.add(wing);
  }
  g.add(gem(fx, 0x3fb8ff, 0.032, -0.205, 0, 0.022));
  g.add(gem(fx, 0x3fb8ff, 0.032, -0.205, 0, -0.022));
  g.add(meshAt(gCylX(fx, 0.02, 0.18), atkMat(fx, 0x1e2a3a), -0.32));
  for (const x of [-0.26, -0.32, -0.38]) g.add(meshAt(gCylX(fx, 0.023, 0.012, 8), gold, x));
  g.add(gem(fx, 0x3fb8ff, 0.04, -0.44));
  return g;
}

// หอกสงครามแฟนตาซี: ใบหอกกว้างยาวสันกลางเรืองแสงฟ้า ปีกเหล็กโค้งพุ่งไปข้างหน้า 2 ข้าง (แบบ partisan)
// ปลอกคอทองฝังอัญมณีฟ้า ครีบทองเล็ก ผ้าแถบแดงเข้ม ด้ามเหล็กดำมีอักขระเรืองแสงพันเป็นเกลียว ท้ายด้ามเป็นหนามแหลม · ปลายที่ x = 0.99
function buildSpear(fx) {
  const g = new THREE.Group();
  const steel = atkMetal(fx, 0xc9d1de), dark = atkMetal(fx, 0x5a6270), gold = goldMat(fx), rune = glowMat(fx, 0x5fd0ff);
  // ด้าม
  g.add(meshAt(gCylX(fx, 0.02, 1.48), atkMat(fx, 0x16161d), -0.02));
  for (const x of [-0.7, -0.35, 0.0, 0.3]) g.add(meshAt(gCylX(fx, 0.026, 0.03, 10), gold, x));
  g.add(meshAt(gCylX(fx, 0.024, 0.22, 10), atkMat(fx, 0x2b1c14), -0.5));          // ด้ามจับพันหนัง
  for (let k = 0; k < 14; k++) {                                                      // อักขระเรืองแสงพันเกลียว
    const a = k * 0.9, x = -0.25 + k * 0.035;
    const r = meshAt(gBox(fx, 0.012, 0.006, 0.004), rune, x, Math.cos(a) * 0.021, Math.sin(a) * 0.021);
    r.rotation.x = a; g.add(r);
  }
  // ใบหอกหลัก
  const blade = new THREE.Shape();
  blade.moveTo(0.64, 0.035);
  blade.quadraticCurveTo(0.72, 0.075, 0.8, 0.06);
  blade.quadraticCurveTo(0.9, 0.04, 0.99, 0);
  blade.quadraticCurveTo(0.9, -0.04, 0.8, -0.06);
  blade.quadraticCurveTo(0.72, -0.075, 0.64, -0.035);
  blade.lineTo(0.64, 0.035);
  g.add(extrudeXY(fx, blade, 0.016, steel, 0.005));
  // สันกลางเรืองแสง + ร่องเหล็กเข้ม
  for (const z of [0.0125, -0.0125]) {
    g.add(meshAt(gBox(fx, 0.27, 0.012, 0.002), dark, 0.8, 0, z));
    g.add(meshAt(gBox(fx, 0.25, 0.005, 0.003), rune, 0.8, 0, z * 1.08));
  }
  // ปีกเหล็กโค้งพุ่งไปข้างหน้า 2 ข้าง
  const wing = new THREE.Shape();
  wing.moveTo(0.0, 0.0);
  wing.quadraticCurveTo(0.02, 0.09, 0.12, 0.13);
  wing.quadraticCurveTo(0.05, 0.07, 0.04, 0.0);
  wing.lineTo(0.0, 0.0);
  for (const sgn of [1, -1]) {
    const w = extrudeXY(fx, wing, 0.012, steel, 0.004);
    w.position.set(0.6, sgn * 0.025, 0); w.scale.y = sgn; g.add(w);
    const edge = meshAt(gBox(fx, 0.07, 0.004, 0.003), rune, 0.67, sgn * 0.085, 0.009); edge.rotation.z = sgn * 0.75; g.add(edge);
  }
  // ปลอกคอทอง + อัญมณีฟ้า + ครีบเล็ก
  g.add(meshAt(gCylX(fx, 0.036, 0.07, 8), gold, 0.58));
  { const c = meshAt(gConeX(fx, 0.036, 0.05, 8), gold, 0.525); c.rotation.z = Math.PI; g.add(c); }
  g.add(gem(fx, 0x3fb3ff, 0.024, 0.58, 0, 0.034));
  g.add(gem(fx, 0x3fb3ff, 0.024, 0.58, 0, -0.034));
  for (const sgn of [1, -1]) { const fin = meshAt(gConeX(fx, 0.012, 0.06, 4), gold, 0.52, sgn * 0.04); fin.rotation.z = Math.PI - sgn * 0.5; g.add(fin); }
  // ผ้าแถบแดงเข้ม
  const cloth = fx.track(new THREE.MeshStandardMaterial({ color: 0x7a0f14, roughness: 0.8, transparent: true, side: THREE.DoubleSide }));
  for (let k = 0; k < 3; k++) {
    const t = meshAt(gBox(fx, 0.2, 0.01, 0.022), cloth, 0.42 - k * 0.01, (k - 1) * 0.016, (k % 2 ? 1 : -1) * 0.012);
    t.rotation.z = (k - 1) * 0.1; g.add(t);
  }
  // ท้ายด้ามหนามแหลม
  g.add(meshAt(gCylX(fx, 0.028, 0.04, 8), gold, -0.75));
  { const c = meshAt(gConeX(fx, 0.026, 0.1, 6), steel, -0.82); c.rotation.z = Math.PI; g.add(c); }
  return g;
}

// โล่แฟนตาซีทรงเฮเทอร์: พื้นเคลือบน้ำเงินเข้ม ขอบทอง ปุ่มกลางทองฝังอัญมณี วงอักขระฟ้าเรืองแสง
// รูปทรงอยู่ในระนาบ xy (หน้าโล่ชี้ +z) · ยอดโล่อยู่ฝั่ง -x ปลายแหลมฝั่ง +x
function buildShield(fx) {
  const g = new THREE.Group();
  const gold = goldMat(fx), rune = glowMat(fx, 0x6fe3ff);
  const enamel = fx.track(new THREE.MeshStandardMaterial({ color: 0x1d3f7a, metalness: 0.3, roughness: 0.4, emissive: 0x0a1a33, emissiveIntensity: 0.6, transparent: true }));
  const sh = new THREE.Shape();
  sh.moveTo(-0.3, -0.26);
  sh.lineTo(-0.3, 0.26);
  sh.quadraticCurveTo(-0.1, 0.28, 0.34, 0);
  sh.quadraticCurveTo(-0.1, -0.28, -0.3, -0.26);
  const rim = extrudeXY(fx, sh, 0.03, gold, 0.006); rim.scale.set(1.09, 1.09, 1); rim.position.z = -0.012; g.add(rim);
  g.add(extrudeXY(fx, sh, 0.04, enamel, 0.008));
  // ปุ่มกลาง + อัญมณี + วงอักขระ
  const boss = new THREE.Mesh(fx.track(new THREE.SphereGeometry(0.075, 16, 10, 0, TAU, 0, Math.PI / 2)), gold);
  boss.rotation.x = Math.PI / 2; boss.position.set(-0.03, 0, 0.025); g.add(boss);
  g.add(gem(fx, 0x6fe3ff, 0.04, -0.03, 0, 0.09));
  const ring = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.15, 0.008, 6, 32)), rune); ring.position.set(-0.03, 0, 0.032); g.add(ring);
  for (let k = 0; k < 6; k++) {                      // อักขระรอบวง
    const a = (k / 6) * TAU;
    const r = meshAt(gBox(fx, 0.03, 0.012, 0.003), rune, -0.03 + Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.031);
    r.rotation.z = a + Math.PI / 2; g.add(r);
  }
  // แถบทองแนวตั้ง-แนวนอน (ลายกากบาท)
  g.add(meshAt(gBox(fx, 0.5, 0.025, 0.006), gold, 0.0, 0, 0.023));
  g.add(meshAt(gBox(fx, 0.025, 0.42, 0.006), gold, -0.12, 0, 0.023));
  g.userData.rune = rune;
  return g;
}

// ค้อนศึกแฟนตาซี: หัวแปดเหลี่ยมเหล็กดำ ขอบทอง วงอักขระเรืองแสง หนามบน ปุ่มคริสตัลท้ายด้าม
// ด้ามตามแกน x · แกนหัวค้อนตามแกน z (หน้าค้อนชี้ลงพื้นตอนทุบโดน) · กลางหัวที่ x = HAMMER.headX
const HAMMER = { headX: 0.5, faceZ: 0.27, scale: 1.15 };
function buildHammer(fx) {
  const g = new THREE.Group();
  const iron = atkMetal(fx, 0x4a5058), gold = atkMetal(fx, 0xd9a93f);
  gold.emissive.set(0x5a3a00);
  const rune = fx.track(new THREE.MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 1 }));
  // ด้าม
  g.add(meshAt(gCylX(fx, 0.032, 1.05), atkMat(fx, 0x3a2416)));
  for (const x of [-0.05, 0.18, 0.34]) g.add(meshAt(gCylX(fx, 0.04, 0.03, 10), gold, x));
  g.add(meshAt(gCylX(fx, 0.04, 0.2, 10), atkMat(fx, 0x24150d), -0.36));
  const gem = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.06)), rune);
  gem.position.x = -0.53; gem.scale.set(1.3, 0.8, 0.8); g.add(gem);
  // หัวค้อน
  const head = new THREE.Group(); head.position.x = HAMMER.headX; g.add(head);
  const body = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 8)), iron);
  body.rotation.x = Math.PI / 2; head.add(body);                       // แกนตาม z
  for (const z of [-0.22, 0.22]) {
    const face = new THREE.Mesh(fx.track(new THREE.CylinderGeometry(0.17, 0.155, 0.07, 8)), iron);
    face.rotation.x = Math.PI / 2; face.position.z = z; head.add(face);
    const band = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.155, 0.018, 6, 16)), gold);
    band.position.z = z * 0.72; head.add(band);
  }
  const glow = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.145, 0.012, 6, 24)), rune); head.add(glow);
  for (let i = 0; i < 4; i++) {                                         // แผ่นอักขระ 4 ด้าน
    const a = (i / 4) * TAU + Math.PI / 8;
    const r = meshAt(gBox(fx, 0.012, 0.05, 0.12), rune, Math.cos(a) * 0.142, Math.sin(a) * 0.142, 0);
    r.rotation.z = a; head.add(r);
  }
  const spike = meshAt(gConeX(fx, 0.05, 0.2, 8), gold, 0.23); head.add(spike);   // หนามบนหัว
  g.userData.rune = rune;
  g.scale.setScalar(HAMMER.scale);
  return g;
}


// ตะบองหนาม (Morningstar): ด้ามไม้พันหนัง + ปลอกเหล็ก · หัวเหล็กทรงกลมมีหนามแหลม 14 อันรอบทิศ + หนามยอด
// ด้ามตามแกน x · กลางหัวที่ x = MSTAR.headX · userData.glint = วัสดุประกายร้อน (แดงส้ม)
const MSTAR = { headX: 0.5, faceZ: 0.24, scale: 1.15 };
function buildMorningstar(fx) {
  const g = new THREE.Group();
  const iron = atkMetal(fx, 0x5a5f66), dark = atkMetal(fx, 0x2f3338), brass = atkMetal(fx, 0xb8893a);
  brass.emissive.set(0x3a2200);
  const glint = fx.track(new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0 }));
  g.add(meshAt(gCylX(fx, 0.03, 1.0), atkMat(fx, 0x3b2615)));                         // ด้ามไม้
  g.add(meshAt(gCylX(fx, 0.036, 0.3, 10), atkMat(fx, 0x1f140c, 0.95), -0.3));         // ช่วงจับพันหนัง
  for (const x of [-0.46, -0.14, 0.2]) g.add(meshAt(gCylX(fx, 0.042, 0.035, 10), brass, x));
  g.add(meshAt(fx.track(new THREE.SphereGeometry(0.05, 10, 8)), dark, -0.52));              // ปุ่มท้ายด้าม
  g.add(meshAt(gCylX(fx, 0.05, 0.16, 8), iron, 0.36));                                 // คอเหล็กใต้หัว
  const head = new THREE.Group(); head.position.x = MSTAR.headX; g.add(head);
  head.add(new THREE.Mesh(fx.track(new THREE.SphereGeometry(0.15, 16, 12)), iron));
  const band = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.152, 0.016, 6, 20)), brass); band.rotation.y = Math.PI / 2; head.add(band);
  // หนามกระจายรอบทรงกลม (จุดบน icosahedron = กระจายสม่ำเสมอ)
  const ico = new THREE.IcosahedronGeometry(1, 0), pos = ico.attributes.position, seen = new Set(), dirs = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i).normalize(), k = v.toArray().map((n) => n.toFixed(2)).join();
    if (!seen.has(k)) { seen.add(k); dirs.push(v); }
  }
  ico.dispose();
  const spikeGeo = fx.track(new THREE.ConeGeometry(0.038, 0.16, 6));
  const up = new THREE.Vector3(0, 1, 0);
  for (const d of dirs) {
    if (d.x < -0.75) continue;                                                          // ไม่มีหนามฝั่งที่ต่อกับด้าม
    const sp = new THREE.Mesh(spikeGeo, dark);
    sp.quaternion.setFromUnitVectors(up, d); sp.position.copy(d).multiplyScalar(0.19); head.add(sp);
    const tip = new THREE.Mesh(spikeGeo, glint); tip.scale.setScalar(0.55);
    tip.quaternion.copy(sp.quaternion); tip.position.copy(d).multiplyScalar(0.235); head.add(tip);
  }
  const top = new THREE.Mesh(fx.track(new THREE.ConeGeometry(0.045, 0.22, 6)), dark);
  top.rotation.z = -Math.PI / 2; top.position.x = 0.24; head.add(top);
  g.userData.glint = glint;
  g.scale.setScalar(MSTAR.scale);
  return g;
}

// กระบองยาว (Quarterstaff) แบบประดับ: ไม้วอลนัทขัดเงาทรงกลึง (หนาตรงช่วงจับ เพรียวตรงกลาง)
// ลายเกลียวคู่ทองฝังสลับอักขระเรืองฟ้า · ช่วงจับพันหนังลายไขว้ · ปลายสองข้างเป็นครอบทองทรงมงกุฎ มีหนาม 4 แฉก
// และอัญมณีเรืองแสงที่ปลาย + แสงฟุ้ง · กึ่งกลางที่ x=0 ยาว 1.6 ช่อง · userData: runes (วัสดุเรือง), glows (แสงฟุ้งปลาย)
function buildQuarterstaff(fx, glowColor = 0x5fe0ff) {
  const T = textures();
  const g = new THREE.Group();
  const wood = atkMat(fx, 0x5a2e18, 0.4), leather = atkMat(fx, 0x22140c, 0.9), lace = atkMat(fx, 0x7a5232, 0.7);
  const gold = goldMat(fx), rune = glowMat(fx, glowColor);
  // ด้ามทรงกลึง (LatheGeometry หมุนให้แกนตาม x)
  const prof = [];
  for (let i = 0; i <= 32; i++) {
    const x = -0.72 + (i / 32) * 1.44, u = Math.abs(x);
    const r = 0.021 + 0.007 * Math.exp(-Math.pow((u - 0.24) / 0.1, 2)) + 0.004 * Math.pow(u / 0.72, 3);
    prof.push(new THREE.Vector2(r, x));
  }
  const shaftGeo = new THREE.LatheGeometry(prof, 14); shaftGeo.rotateZ(-Math.PI / 2);
  g.add(new THREE.Mesh(fx.track(shaftGeo), wood));
  // เกลียวคู่: เส้นทองฝัง + อักขระเรืองแสงสลับกัน
  for (let h = 0; h < 2; h++) for (let k = 0; k < 40; k++) {
    const x = -0.5 + k * 0.025;
    if (Math.abs(x) > 0.13 && Math.abs(x) < 0.35) continue;              // เว้นช่วงจับ
    const a = k * 0.55 + h * Math.PI, r = 0.0235;
    const glowBit = k % 4 === 0;
    const m = meshAt(gBox(fx, 0.02, glowBit ? 0.007 : 0.005, 0.003), glowBit ? rune : gold, x, Math.cos(a) * r, Math.sin(a) * r);
    m.rotation.x = a; m.rotation.z = 0.5; g.add(m);
  }
  // ช่วงจับพันหนัง + เชือกไขว้ + แหวนทองขอบ
  for (const cx of [-0.24, 0.24]) {
    g.add(meshAt(gCylX(fx, 0.031, 0.19, 12), leather, cx));
    for (let k = 0; k < 6; k++) {
      const t = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.031, 0.004, 5, 14)), lace);
      t.rotation.y = Math.PI / 2; t.rotation.x = k % 2 ? 0.35 : -0.35; t.position.x = cx - 0.08 + k * 0.032; g.add(t);
    }
    for (const e of [-0.105, 0.105]) { const ring = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.032, 0.006, 6, 16)), gold); ring.rotation.y = Math.PI / 2; ring.position.x = cx + e; g.add(ring); }
  }
  // แหวนทองกลางด้าม + อัญมณีเล็ก
  { const ring = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.026, 0.007, 6, 16)), gold); ring.rotation.y = Math.PI / 2; g.add(ring); }
  const glows = [];
  for (const sgn of [-1, 1]) {
    // ครอบปลายทรงมงกุฎ
    const capProf = [[0.0, 0], [0.03, 0], [0.036, 0.02], [0.03, 0.04], [0.04, 0.07], [0.034, 0.09], [0.0, 0.1]].map(([r, x]) => new THREE.Vector2(r, x));
    const capGeo = new THREE.LatheGeometry(capProf, 14); capGeo.rotateZ(-Math.PI / 2);
    const cap = new THREE.Mesh(fx.track(capGeo), gold); cap.position.x = sgn * 0.7; cap.scale.x = sgn; g.add(cap);
    for (let k = 0; k < 4; k++) {                                         // หนาม 4 แฉกโค้งออก
      const a = (k / 4) * TAU + Math.PI / 4;
      const sp = new THREE.Mesh(gConeX(fx, 0.008, 0.06, 5), gold);
      sp.position.set(sgn * 0.79, Math.cos(a) * 0.03, Math.sin(a) * 0.03);
      sp.rotation.set(a, 0, sgn > 0 ? Math.cos(a) * 0.5 : Math.PI - Math.cos(a) * 0.5); g.add(sp);
    }
    const gem = new THREE.Mesh(fx.track(new THREE.OctahedronGeometry(0.026)), rune);
    gem.position.x = sgn * 0.83; gem.scale.set(1.5, 1, 1); g.add(gem);
    const halo = plane(T.glow, C(glowColor), 0.16, 0.85); halo.position.set(sgn * 0.83, 0, 0.01);
    fx.track(halo.geometry); fx.track(halo.material); g.add(halo); glows.push(halo);
  }
  g.userData.runes = [rune];
  g.userData.glows = glows;
  return g;
}

// ---- แสงกระทบ ----
function makeImpact(fx, color, { ring = 1, sparks = 50, size = 1 } = {}) {
  const T = textures();
  const flash = fx.add(plane(T.glow, C("#ffffff"), 0.01, 0));
  const shock = fx.add(plane(T.ring, color, 0.01, 0));
  const sp = fx.particles(Math.max(60, sparks * 2));
  let t0 = -1, px = 0, py = 0, pz = 0;
  return {
    fire(x, y, z, t, dirA = null, spread = Math.PI) {
      t0 = t; px = x; py = y; pz = z;
      flash.position.set(x, y, z + 0.02); shock.position.set(x, y, 0.02);
      for (let i = 0; i < sparks; i++) {
        const a = dirA == null ? rand(0, TAU) : dirA + rand(-spread / 2, spread / 2), s = rand(1, 4) * size;
        sp.emit({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.5, 3) * size, grav: -8, drag: 2,
          ttl: rand(0.25, 0.6), size: rand(0.03, 0.06) * size, size1: 0.005, color: Math.random() < 0.5 ? color : WHITE });
      }
    },
    update(t) {
      if (t0 < 0) return;
      const f = seg(t, t0, t0 + 0.25), s = seg(t, t0, t0 + 0.4);
      flash.scale.setScalar((0.15 + 0.6 * easeOut(f)) * size); flash.material.opacity = 1 - f;
      shock.scale.setScalar((0.1 + 0.7 * easeOut(s)) * size * ring); shock.material.opacity = ring ? 0.9 * (1 - s) : 0;
    },
  };
}

// ส่วนโค้งที่ "ปาด" ตามเวลา (shader คุมว่าเห็นช่วงไหนของโค้ง)
function sweepArc(fx, color, r0, r1, start, len) {
  const mat = fx.track(new THREE.ShaderMaterial({
    uniforms: { uColor: { value: C(color).convertLinearToSRGB() }, uP: { value: 0 }, uFade: { value: 1 }, uR0: { value: r0 }, uR1: { value: r1 }, uS: { value: start }, uL: { value: len } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uP, uFade, uR0, uR1, uS, uL; varying vec2 vP;
      void main(){
        float a = atan(vP.y, vP.x);
        float u = (a - uS) / uL;
        float r = (length(vP) - uR0) / (uR1 - uR0);
        float tail = smoothstep(uP - 0.55, uP, u) * step(u, uP);
        float edge = smoothstep(0.0, 0.35, r) * smoothstep(1.0, 0.55, r);
        float core = smoothstep(0.35, 0.7, r) * smoothstep(0.95, 0.75, r);
        float al = tail * edge * uFade;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), core * tail) * (1.0 + core), al);
        if (al < 0.01) discard;
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  return new THREE.Mesh(fx.track(new THREE.RingGeometry(r0, r1, 64, 1, start, len)), mat);
}

// วงลมอัด: ขอบนำสว่าง + แถบมืดตามหลัง (หลอกตาให้ดูเหมือนอากาศบิดเบี้ยว) · ใช้กับ RingGeometry(0.8, 1, …)
function pressureRingMat(fx, HALF) {
  return fx.track(new THREE.ShaderMaterial({
      uniforms: { uO: { value: 0 }, uHalf: { value: HALF } },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uO, uHalf; varying vec2 vP;
        void main(){
          float r = (length(vP) - 0.8) / 0.2;              // 0 = ขอบใน, 1 = ขอบนอก
          float a = abs(atan(vP.y, vP.x));
          float side = uHalf > 3.0 ? 1.0 : smoothstep(uHalf, uHalf * 0.55, a);
          float bright = smoothstep(0.55, 0.8, r) * smoothstep(1.0, 0.85, r);   // ขอบนำสว่าง
          float dark = smoothstep(0.05, 0.3, r) * smoothstep(0.6, 0.4, r);      // แถบมืดตามหลัง
          vec3 col = mix(vec3(0.12, 0.16, 0.24), vec3(0.95, 0.98, 1.0), bright / max(0.001, bright + dark));
          float al = (bright * 0.55 + dark * 0.28) * side * uO;
          gl_FragColor = vec4(col, al);
          if (al < 0.004) discard;
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
}

const ATTACK_FX = {
  // ====================== ระยะประชิด ======================
  // ฟันดาบแบบรุนแรง: ง้างเต็มแรง → ฟาดเร็ว (มีเบลอตามปลายดาบ) → ชะงักตอนโดน (hit-stop)
  // → ประกายเหล็กสาดตามแนวฟัน ฝุ่น แผลบนพื้น จอสั่นแรง · ไม่มีเลือด ไม่มีคลื่นพลัง/แสงเวท
  slash(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const white = C("#ffffff"), spark = C("#ffc070");
    const side = Math.random() < 0.5 ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(L - 0.5, 0, 0.4);
    g.rotation.x = side * rand(0.3, 0.45);
    g.scale.y = side;
    fx.root.add(g);
    const S = -1.9, LEN = 3.5;
    // เบลอตามปลายดาบ (สีเหล็ก หางสั้น) — ไม่ใช่แสงพลัง
    const blurA = sweepArc(fx, "#c8d2dc", 0.7, 1.08, S, LEN);
    const blurB = sweepArc(fx, "#ffffff", 0.98, 1.05, S, LEN); blurB.position.z = 0.01;
    g.add(blurA, blurB);
    const mkBlade = (op) => {
      const piv = new THREE.Group();
      const sw = wmodel(fx, buildSword); sw.position.x = 0.5; sw.scale.set(1.05, 1.15, 1.15); piv.add(sw);
      if (op < 1) setOpacity(sw, op);
      g.add(piv);
      return { piv, sw, o: op };
    };
    const blade = mkBlade(1);
    const ghosts = [0.22, 0.12].map((o) => mkBlade(o));
    const cut = fx.add(plane(T.glow, white, 1, 0)); cut.position.set(L, 0, 0.37); cut.rotation.z = side * 0.3;
    const scar = fx.add(plane(T.glow, C("#140b06"), 1, 0, THREE.NormalBlending)); scar.position.set(L + 0.05, 0, 0.012); scar.rotation.z = side * 0.3;
    const hit = makeImpact(fx, spark, { sparks: 60, ring: 0.7, size: 1.2 });
    const shards = fx.particles(160);
    const dust = fx.particles(40, { tex: T.smoke, blending: THREE.NormalBlending });
    const SW0 = 0.12, HIT = 0.21, STOP = 0.07, SW1 = 0.3 + STOP;
    let fired = false;
    return {
      duration: 1.7,
      update(t) {
        // hit-stop: เวลาของดาบหยุดชั่วครู่ตอนโดน
        const te = t < HIT ? t : t < HIT + STOP ? HIT + (t - HIT) * 0.08 : t - STOP * 0.92;
        const windup = easeOut(seg(te, 0, SW0));
        const sw = seg(te, SW0, SW1 - STOP);
        const p = sw * sw;                                        // เร่งเรื่อยๆ = รู้สึกหนัก
        const ang = S - 0.45 * windup * (1 - sw) + LEN * p;
        blade.piv.rotation.z = ang;
        ghosts.forEach((gh, i) => { gh.piv.rotation.z = Math.max(S, ang - (i + 1) * 0.22); setOpacity(gh.sw, gh.o * (sw > 0 && sw < 1 ? 1 : 0)); });
        setOpacity(blade.sw, 1 - seg(t, 0.85, 1.15));
        const fade = 1 - seg(t, SW1, SW1 + 0.18);
        for (const a of [blurA, blurB]) { a.material.uniforms.uP.value = p * 1.12; a.material.uniforms.uFade.value = fade * (sw > 0 ? 1 : 0); }
        if (!fired && t >= HIT) {
          fired = true;
          hit.fire(L, 0, 0.35, t, side * Math.PI / 2, Math.PI * 0.8);
          fx.shake(0.24, 0.4);
          // ประกายเหล็กสาดตามทิศที่ดาบเหวี่ยง + ลมฟันพัดฝุ่น (ไม่มีเลือด)
          for (let i = 0; i < 90; i++) {
            const a = side * rand(0.2, 1.5), sp = rand(1.2, 4.2);
            shards.emit({ x: L, y: rand(-0.06, 0.06), z: 0.35, vx: Math.cos(a) * sp * 0.7, vy: Math.sin(a) * sp, vz: rand(0.2, 1.8),
              grav: -6, drag: 1.6, ttl: rand(0.25, 0.6), size: rand(0.025, 0.05), size1: 0.003, color: Math.random() < 0.5 ? spark : white });
          }
          for (let i = 0; i < 12; i++) {
            const a = side * rand(0.2, 1.4);
            dust.emit({ x: L, y: 0, z: 0.05, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 1.1, vz: 0.1, drag: 2,
              ttl: rand(0.5, 0.8), size: 0.14, size1: 0.38, color: C("#8a7a66"), alpha: 0.35 });
          }
        }
        hit.update(t);
        const c = seg(t, HIT, HIT + 0.22);
        cut.scale.set(0.035, 0.25 + 0.9 * easeOut(c), 1);
        cut.material.opacity = fired ? 1 - c : 0;
        scar.scale.set(0.05, 0.8 * easeOut(seg(t, HIT, HIT + 0.06)), 1);
        scar.material.opacity = fired ? 0.65 * (1 - seg(t, 1.1, 1.7)) : 0;
      },
    };
  },

  // กระแทกโล่: ถอยง้าง → พุ่งโล่เข้าเป้า → ชะงัก ดันต่ออีกนิด → ถอยกลับ
  // แรงกระแทกเป็นคลื่นรูปกรวยพุ่งไปข้างหน้า วงอักขระบนโล่สว่างวาบ ฝุ่นถูกดันไปข้างหน้า จอสั่น
  shieldbash(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const holder = new THREE.Group(); fx.root.add(holder);
    const shield = wmodel(fx, buildShield); shield.scale.setScalar(1.15); shield.rotation.y = Math.PI / 2 - 0.75; holder.add(shield);
    const rune = shield.userData.rune;
    const runeFlash = fx.add(plane(T.glow, C("#9feeff"), 0.01, 0));
    // ระลอกลมอัดพุ่งไปข้างหน้าจากจุดกระแทก (แทนคลื่นแสงแบบเดิม)
    const WHALF = 0.8;
    const wGeo = fx.track(new THREE.RingGeometry(0.8, 1, 60, 1, -WHALF, WHALF * 2));
    const waves = [0, 0.06, 0.13].map((d, i) => {
      const m = new THREE.Mesh(wGeo, pressureRingMat(fx, WHALF));
      m.position.set(L - 0.25, 0, 0.1 + i * 0.03); fx.root.add(m);
      return { m, d };
    });
    const streaks = fx.particles(200);
    const hit = makeImpact(fx, C("#bfeaff"), { sparks: 45, ring: 1.0, size: 1.1 });
    const dust = fx.particles(80, { tex: T.smoke, blending: THREE.NormalBlending });
    const motes = fx.particles(140);
    const X0 = L - 1.15, XH = L - 0.3, HIT = 0.24, STOP = 0.05;
    let fired = false;
    return {
      duration: 1.4,
      update(t) {
        let x;
        if (t < 0.12) x = X0 - 0.18 * easeOut(t / 0.12);                                   // ถอยง้าง
        else if (t < HIT) { const k = seg(t, 0.12, HIT); x = X0 - 0.18 + (XH - X0 + 0.18) * k * k; } // พุ่ง
        else if (t < HIT + STOP) x = XH;                                                    // ชะงัก
        else if (t < 0.55) x = XH + 0.1 * easeOut(seg(t, HIT + STOP, 0.4)) * (1 - seg(t, 0.4, 0.55)); // ดันต่อ
        else x = XH - 0.35 * easeOut(seg(t, 0.55, 1.0));                                    // ถอยกลับ
        holder.position.set(x, 0, 0.32);
        holder.rotation.x = Math.sin(t * 3) * 0.04;
        rune.opacity = fired ? 0.6 + 0.4 * (1 - seg(t, HIT, HIT + 0.5)) : 0.55 + 0.25 * Math.sin(t * 14);
        setOpacity(shield, 1 - seg(t, 1.0, 1.35));
        if (t > 0.12 && t < HIT) {
          for (let i = 0; i < 4; i++) motes.emit({ x: x - 0.1, y: rand(-0.3, 0.3), z: rand(0.1, 0.55), vx: -0.6, ttl: 0.2, size: 0.04, size1: 0, color: C("#bfeaff"), alpha: 0.7 });
        }
        if (!fired && t >= HIT) {
          fired = true;
          hit.fire(L, 0, 0.3, t, 0, Math.PI * 0.8);
          fx.shake(0.2, 0.35); fx.flash(0.15, 0.15);
          for (let i = 0; i < 22; i++) {
            const a = rand(-0.8, 0.8), sp = rand(0.8, 2);
            dust.emit({ x: L - 0.1, y: rand(-0.2, 0.2), z: 0.03, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 0.1, drag: 2.2,
              ttl: rand(0.5, 0.9), size: 0.14, size1: 0.4, color: C("#8a7a66"), alpha: 0.4 });
          }
          for (let i = 0; i < 50; i++) {
            const a = rand(-0.7, 0.7), sp = rand(1.5, 3.5);
            motes.emit({ x: L - 0.1, y: rand(-0.25, 0.25), z: rand(0.15, 0.5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.5,
              ttl: rand(0.3, 0.6), size: rand(0.03, 0.06), size1: 0, color: Math.random() < 0.5 ? C("#8fdcff") : C("#ffffff") });
          }
        }
        hit.update(t);
        const rf = seg(t, HIT, HIT + 0.35);
        runeFlash.position.set(x, 0, 0.45); runeFlash.scale.setScalar(0.3 + 0.5 * easeOut(rf)); runeFlash.material.opacity = fired ? 0.9 * (1 - rf) : 0;
        for (const w of waves) {
          const k = seg(t, HIT + w.d, HIT + w.d + 0.5);
          w.m.scale.setScalar(0.2 + 1.9 * easeOut(k));
          w.m.material.uniforms.uO.value = fired && t >= HIT + w.d ? Math.min(1, k * 8) * (1 - k) : 0;
        }
        if (fired && t < HIT + 0.3) {
          for (let i = 0; i < 4; i++) {
            const a = rand(-0.7, 0.7), sp = rand(2.5, 4);
            streaks.emit({ x: L - 0.2 + Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: rand(0.08, 0.45), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.5,
              ttl: rand(0.18, 0.3), size: 0.035, size1: 0, color: C("#eef6ff"), alpha: 0.6 });
          }
        }
      },
    };
  },

  // คลื่นกระแทก (ระลอกลมอัด): วงลมโปร่งใสหลายวงซ้อนกัน ขอบสว่าง+ขอบมืดหลอกตาให้ดูเหมือนอากาศบิดเบี้ยว
  // ลากเพื่อกำหนดทิศและระยะ (คลื่นรูปกรวย) · แตะเฉยๆ = คลื่นวงกลมรอบจุด รัศมี 3 ช่อง
  shockwave(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const cone = L >= 0.5;
    const R = cone ? Math.max(1.2, L) : 3;
    const HALF = cone ? 0.7 : Math.PI;
    const ringMat = () => pressureRingMat(fx, HALF);
    const geo = fx.track(new THREE.RingGeometry(0.8, 1, 72, 1, -HALF, HALF * 2));
    const rings = [0, 0.07, 0.15, 0.24].map((d, i) => {
      const m = new THREE.Mesh(geo, ringMat()); m.position.z = 0.08 + i * 0.03; fx.root.add(m);
      return { m, d, h: 0.08 + i * 0.03 };
    });
    const pop = fx.add(plane(T.glow, C("#eaf6ff"), 0.01, 0)); pop.position.z = 0.2;
    const popRing = fx.add(plane(T.ring, C("#ffffff"), 0.01, 0)); popRing.position.z = 0.21;
    const streaks = fx.particles(500);
    const dust = fx.particles(140, { tex: T.smoke, blending: THREE.NormalBlending });
    const bits = fx.particles(100, { blending: THREE.NormalBlending });
    const dir = () => (cone ? rand(-HALF * 0.85, HALF * 0.85) : rand(0, TAU));
    let fired = false;
    const DUR = 0.55 + R * 0.06;
    return {
      duration: DUR + 0.6,
      update(t) {
        if (!fired) {
          fired = true;
          fx.shake(0.12, 0.3);
          for (let i = 0; i < 40; i++) {
            const a = dir(), sp = rand(0.6, 1.2) * R / DUR;
            dust.emit({ x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: 0.03, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 0.05, drag: 2.2,
              ttl: rand(0.6, 1.0), size: 0.16, size1: 0.45, color: C("#a59886"), alpha: 0.32 });
          }
          for (let i = 0; i < 30; i++) {
            const a = dir(), sp = rand(0.8, 1.4) * R / DUR;
            bits.emit({ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 1.2), grav: -4, drag: 1.5,
              ttl: rand(0.6, 1.0), size: rand(0.02, 0.04), color: Math.random() < 0.5 ? C("#6b8a3a") : C("#7a5a3a"), alpha: 1 });
          }
        }
        if (t < DUR * 0.7) {
          for (let i = 0; i < 6; i++) {
            const a = dir(), r0 = rand(0.2, 0.6), sp = rand(1.2, 1.8) * R / DUR;
            streaks.emit({ x: Math.cos(a) * r0, y: Math.sin(a) * r0, z: rand(0.05, 0.4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.2,
              ttl: rand(0.2, 0.4), size: rand(0.03, 0.05), size1: 0, color: C("#eef6ff"), alpha: 0.6 });
          }
        }
        for (const w of rings) {
          const k = seg(t, w.d, w.d + DUR);
          w.m.scale.setScalar(0.15 + R * easeOut(k));
          w.m.material.uniforms.uO.value = t >= w.d ? Math.min(1, k * 8) * (1 - k) : 0;
        }
        const f = seg(t, 0, 0.25);
        pop.scale.setScalar(0.2 + 0.5 * easeOut(f)); pop.material.opacity = 0.7 * (1 - f);
        popRing.scale.setScalar(0.1 + 0.6 * easeOut(f)); popRing.material.opacity = cone ? 0 : 0.6 * (1 - f);
      },
    };
  },

  // สับขวาน: ยกขวานเหนือหัวแล้วสับลง คมฝังพื้น พื้นแยกเป็นรอยยาว เศษหิน/ไม้กระเด็น แล้วดึงขวานออก
  axechop(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const SC = AXE.scale;
    const pivot = new THREE.Group(); pivot.position.set(L - 0.95, 0, 0.15); fx.root.add(pivot);
    const axe = wmodel(fx, buildAxe);
    axe.rotation.x = -Math.PI / 2;                 // คมขวานหันลงพื้น
    axe.position.set(0.95 - AXE.headX * SC, 0, -0.13 + AXE.edgeY * SC);
    pivot.add(axe);
    // ภาพติดตา 2 ชั้นตามหลังขวานตอนเหวี่ยง
    const ghosts = [0.18, 0.36].map((lag) => {
      const pg = new THREE.Group(); pg.position.copy(pivot.position); fx.root.add(pg);
      const ga = wmodel(fx, buildAxe); ga.rotation.copy(axe.rotation); ga.position.copy(axe.position); pg.add(ga); setOpacity(ga, 0);
      return { pg, ga, lag };
    });
    const swoosh = fx.particles(1600), swooshCore = fx.particles(600), air = fx.particles(200, { tex: T.smoke, blending: THREE.NormalBlending });
    const chargeGlow = fx.add(plane(T.glow, C("#ffb35c"), 0.01, 0));
    const blast = fx.add(plane(T.ring, C("#fff2d0"), 0.01, 0)); blast.position.set(L, 0, 0.03);
    const blast2 = fx.add(plane(T.ring, C("#ffb35c"), 0.01, 0)); blast2.position.set(L, 0, 0.031);
    const edgeLocal = new THREE.Vector3(AXE.headX, AXE.edgeY, 0), tmp = new THREE.Vector3();
    const trail = fx.particles(400);
    const hit = makeImpact(fx, C("#ffcf8a"), { sparks: 60, ring: 1.2, size: 1.2 });
    const dust = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
    const debris = fx.particles(100, { blending: THREE.NormalBlending });
    const blood = fx.particles(60, { blending: THREE.NormalBlending });
    // รอยพื้นแยก: เส้นหลักตามแนวสับ + กิ่งเล็ก
    const cracks = [];
    const addCrack = (x, y, a, len, w) => {
      const c = fx.add(plane(T.glow, C("#120a05"), 1, 0, THREE.NormalBlending));
      c.position.set(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, 0.011); c.rotation.z = a;
      cracks.push({ c, len, w });
    };
    addCrack(L - 0.45, 0, 0, 1.1, 0.05);
    for (let i = 0; i < 6; i++) addCrack(L + rand(-0.35, 0.45), 0, (i % 2 ? 1 : -1) * rand(0.6, 1.3), rand(0.15, 0.32), 0.025);
    const glowLine = fx.add(plane(T.glow, C("#ff9a3c"), 1, 0)); glowLine.position.set(L + 0.1, 0, 0.015);
    const HIT = 0.36;
    let fired = false;
    return {
      duration: 1.8,
      update(t) {
        // ยกขึ้น → ค้างนิด → สับลงแรง → ฝัง → ดึงออก
        const up = easeOut(seg(t, 0, 0.18));
        const down = seg(t, 0.22, HIT);
        const pull = easeOut(seg(t, 1.0, 1.25));
        const rotAt = (tt) => { const u = easeOut(seg(tt, 0, 0.18)), dn = seg(tt, 0.22, HIT), pl = easeOut(seg(tt, 1.0, 1.25)); return -1.6 - 0.35 * u + 1.95 * dn * dn * dn - 0.5 * pl; };
        pivot.rotation.y = rotAt(t); // เริ่มจากท่ายกค้างไว้
        // จังหวะง้างสุด: คมขวานเรืองแสงสะสมแรง
        fx.root.updateMatrixWorld(true);
        tmp.copy(edgeLocal); axe.localToWorld(tmp); fx.root.worldToLocal(tmp);
        const ch = seg(t, 0.1, 0.22) * (1 - seg(t, HIT, HIT + 0.05));
        chargeGlow.position.copy(tmp); chargeGlow.scale.setScalar(0.15 + 0.35 * ch); chargeGlow.material.opacity = 0.9 * ch;
        // ภาพติดตาตามหลังตอนเหวี่ยงลง
        const swing = t > 0.22 && t < HIT + 0.06;
        for (const g of ghosts) {
          g.pg.rotation.y = swing ? Math.max(rotAt(0.22), rotAt(t) - g.lag * seg(t, 0.22, 0.3)) : rotAt(t);
          setOpacity(g.ga, swing ? (g.lag < 0.3 ? 0.4 : 0.2) * (1 - seg(t, HIT, HIT + 0.06)) : 0);
        }
        if (swing) {
          // แรงเหวี่ยง: ทางแสงหนาเป็นแนวโค้งตามคมขวาน (ขอบนอกส้ม แกนกลางขาว)
          for (let i = 0; i < 24; i++) {
            const sp = rand(-0.18, 0.18);
            swoosh.emit({ x: tmp.x + rand(-0.06, 0.06), y: tmp.y + sp, z: tmp.z + rand(-0.04, 0.04), ttl: rand(0.22, 0.4),
              size: rand(0.08, 0.16), size1: 0.01, color: Math.random() < 0.35 ? C("#ffffff") : Math.random() < 0.6 ? C("#ffb35c") : C("#ff7a2a") });
          }
          for (let i = 0; i < 8; i++) swooshCore.emit({ x: tmp.x, y: tmp.y + rand(-0.08, 0.08), z: tmp.z, ttl: rand(0.12, 0.2), size: rand(0.1, 0.16), size1: 0.02, color: C("#fff6e0") });
          // ลมถูกผลักไปข้างหน้า
          if (Math.random() < 0.7) air.emit({ x: tmp.x, y: tmp.y + rand(-0.25, 0.25), z: Math.max(0.05, tmp.z), vx: rand(1.5, 2.8), vy: rand(-0.4, 0.4), vz: -0.2, drag: 2.5, ttl: rand(0.35, 0.6), size: 0.14, size1: 0.4, color: C("#e8dccb"), alpha: 0.3 });
        }
        setOpacity(axe, 1 - seg(t, 1.2, 1.5));
        if (!fired && t >= HIT) {
          fired = true;
          hit.fire(L, 0, 0.04, t);
          fx.shake(0.3, 0.5); fx.flash(0.28, 0.22);
          // คลื่นลมกระแทกพื้นแผ่ออก + ฝุ่นถูกพัดกระจาย
          for (let i = 0; i < 30; i++) {
            const a = rand(0, TAU);
            air.emit({ x: L, y: 0, z: 0.04, vx: Math.cos(a) * rand(1.8, 3), vy: Math.sin(a) * rand(1.8, 3), vz: 0.1, drag: 3, ttl: rand(0.4, 0.7), size: 0.16, size1: 0.5, color: C("#d8cdbb"), alpha: 0.35 });
          }
          for (let i = 0; i < 24; i++) {
            const a = rand(0, TAU);
            dust.emit({ x: L + Math.cos(a) * 0.1, y: Math.sin(a) * 0.1, z: 0.03, vx: Math.cos(a) * 1.1, vy: Math.sin(a) * 1.1, vz: 0.25,
              drag: 2.4, ttl: rand(0.6, 1.1), size: 0.18, size1: 0.45, color: C("#8a7a66"), alpha: 0.42 });
          }
          for (let i = 0; i < 40; i++) {
            const a = rand(-1.4, 1.4) + (Math.random() < 0.5 ? 0 : Math.PI), s2 = rand(0.8, 2.6);
            debris.emit({ x: L, y: 0, z: 0.05, vx: Math.cos(a) * s2 * 0.5, vy: Math.sin(a) * s2, vz: rand(1.5, 3.8), grav: -9,
              ttl: rand(0.5, 0.9), size: rand(0.025, 0.05), color: Math.random() < 0.5 ? C("#3a2c22") : C("#a8743f"), alpha: 1 });
          }
          for (let i = 0; i < 22; i++) {
            const a = rand(0, TAU), s2 = rand(0.5, 1.8);
            blood.emit({ x: L, y: 0, z: 0.25, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2, vz: rand(0.8, 2.2), grav: -8,
              ttl: rand(0.4, 0.8), size: rand(0.025, 0.05), size1: 0.02, color: C("#8a0f12"), alpha: 1 });
          }
        }
        hit.update(t);
        const bk = seg(t, HIT, HIT + 0.45), bk2 = seg(t, HIT + 0.06, HIT + 0.6);
        blast.scale.setScalar(0.2 + 1.8 * easeOut(bk)); blast.material.opacity = fired ? 0.9 * (1 - bk) : 0;
        blast2.scale.setScalar(0.2 + 2.6 * easeOut(bk2)); blast2.material.opacity = fired ? 0.6 * (1 - bk2) : 0;
        const ck = fired ? easeOut(seg(t, HIT, HIT + 0.1)) * (1 - seg(t, 1.3, 1.8)) : 0;
        cracks.forEach(({ c, len, w }) => { c.scale.set(len / 2, w, 1); c.material.opacity = 0.8 * ck; });
        const gl = seg(t, HIT, HIT + 0.5);
        glowLine.scale.set(0.6, 0.06, 1); glowLine.material.opacity = fired ? 0.8 * (1 - gl) : 0;
      },
    };
  },

  // แทง 3 แบบ: หอก (ยาว แรง) · ดาบ (แทงตรง มีคลื่นทะลุ) · มีด (จิ้มเร็ว 2 ครั้ง)
  stab_spear: (fx) => thrust(fx, { build: buildSpear, tip: 0.99, reach: 1.15, jabs: 1, color: "#ffe6b0", heavy: true }),
  stab_sword: (fx) => thrust(fx, { build: buildSword, tip: 0.7, reach: 0.95, jabs: 1, color: "#cfe6ff", heavy: false, wave: true }),
  stab_knife: (fx) => thrust(fx, { build: buildKnife, tip: 0.29, reach: 0.7, jabs: 2, color: "#ffd9a0", streak: "#fff1d6", heavy: false, scale: 2.1 }),
  pierce: (fx) => thrust(fx, { build: buildSpear, tip: 0.99, reach: 1.15, jabs: 1, color: "#ffe6b0", heavy: true }), // ชื่อเก่า

  // ทุบค้อนแบบสมจริง: ง้างเหนือหัว (มีจังหวะเตรียม) → ฟาดลงเร่งแรง → ชะงักตอนโดน → ค้อนเด้งกลับนิดหนึ่ง
  // พื้นยุบเป็นหลุม รอยร้าวแตกรอบทิศ ก้อนหิน 3D กระเด็น ฝุ่นฟุ้งเป็นวง วงอักขระเรืองแสงบนพื้น จอสั่นแรง
  bludgeon(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const SC = HAMMER.scale;
    const reach = HAMMER.headX * SC;
    const pivot = new THREE.Group(); pivot.position.set(L - reach, 0, HAMMER.faceZ * SC + 0.02); fx.root.add(pivot);
    const hammer = wmodel(fx, buildHammer); pivot.add(hammer);
    const rune = hammer.userData.rune;
    const hit = makeImpact(fx, C("#ffe2b0"), { sparks: 50, ring: 1.6, size: 1.3 });
    const crater = fx.add(plane(T.disc, C("#120b07"), 0.01, 0, THREE.NormalBlending)); crater.position.set(L, 0, 0.011);
    const circleA = fx.add(plane(T.ring, C("#6fe3ff"), 0.01, 0)); circleA.position.set(L, 0, 0.016);
    const circleB = fx.add(plane(T.ring, C("#c8f4ff"), 0.01, 0)); circleB.position.set(L, 0, 0.017);
    const shock2 = fx.add(plane(T.ring, C("#c9b49a"), 0.01, 0)); shock2.position.set(L, 0, 0.015);
    const dust = fx.particles(160, { tex: T.smoke, blending: THREE.NormalBlending });
    const grit = fx.particles(120, { blending: THREE.NormalBlending });
    const runeSparks = fx.particles(120);
    const cracks = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rand(-0.25, 0.25), len = rand(0.45, 0.95);
      const c = fx.add(plane(T.glow, C("#120a05"), 1, 0, THREE.NormalBlending));
      c.rotation.z = a; c.position.set(L + Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0.012);
      cracks.push({ c, len, w: rand(0.025, 0.045) });
    }
    // ก้อนหิน 3D (จำลองฟิสิกส์ง่ายๆ: กระเด็น ตก เด้ง)
    const rockMat = fx.track(new THREE.MeshStandardMaterial({ color: 0x6b5f52, roughness: 0.95, flatShading: true, transparent: true }));
    const rockGeo = fx.track(new THREE.DodecahedronGeometry(1, 0));
    const rocks = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(rockGeo, rockMat); m.visible = false; m.scale.setScalar(rand(0.03, 0.07));
      fx.root.add(m);
      const a = rand(0, TAU), sp = rand(0.8, 2.4);
      rocks.push({ m, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.5, 3.5), rx: rand(-12, 12), ry: rand(-12, 12) });
    }
    const UP = 0.3, HOLD = 0.36, HIT = 0.48, STOP = 0.06;
    let fired = false, lastT = 0;
    return {
      duration: 2.0,
      update(t) {
        const dt = Math.max(0, t - lastT); lastT = t;
        // มุมค้อน: ลบ = เชิดขึ้น · 0 = นอนราบ (หน้าค้อนกระแทกพื้น)
        let ang;
        if (t < UP) ang = -2.1 * easeOut(t / UP) - 0.05 * Math.sin((t / UP) * Math.PI);  // ง้าง
        else if (t < HOLD) ang = -2.1 - 0.08 * seg(t, UP, HOLD);                         // ค้างแป๊บ เอนไปหลังอีกนิด
        else if (t < HIT) { const k = seg(t, HOLD, HIT); ang = -2.18 * (1 - k * k * k); } // ฟาดลงเร่งแรง
        else if (t < HIT + STOP) ang = 0;                                                 // ชะงัก
        else { const k = seg(t, HIT + STOP, HIT + 0.4); ang = -0.28 * Math.sin(k * Math.PI) * (1 - k * 0.5); } // เด้ง
        pivot.rotation.y = ang;
        rune.opacity = (0.55 + 0.45 * Math.sin(t * 18)) * (1 - seg(t, 1.3, 1.7));
        setOpacity(hammer, 1 - seg(t, 1.3, 1.7));
        if (!fired && t >= HIT) {
          fired = true;
          hit.fire(L, 0, 0.05, t);
          fx.shake(0.32, 0.55); fx.flash(0.3, 0.22);
          for (let i = 0; i < 36; i++) {
            const a = rand(0, TAU);
            dust.emit({ x: L + Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: 0.04, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, vz: rand(0.1, 0.4),
              drag: 2.6, ttl: rand(0.8, 1.4), size: 0.22, size1: 0.6, color: Math.random() < 0.5 ? C("#8a7a66") : C("#a39580"), alpha: 0.45 });
          }
          for (let i = 0; i < 50; i++) {
            const a = rand(0, TAU), sp = rand(0.6, 2.2);
            grit.emit({ x: L, y: 0, z: 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1, 3), grav: -9,
              ttl: rand(0.4, 0.8), size: rand(0.015, 0.03), color: C("#3a2c22"), alpha: 1 });
          }
          for (let i = 0; i < 60; i++) {
            const a = rand(0, TAU), r = rand(0.5, 0.9);
            runeSparks.emit({ x: L + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.02, vz: rand(0.6, 1.6), drag: 0.5,
              ttl: rand(0.5, 1.0), size: rand(0.03, 0.06), size1: 0, color: Math.random() < 0.5 ? C("#6fe3ff") : C("#ffffff") });
          }
          rocks.forEach((r) => { r.m.visible = true; r.m.position.set(L, 0, 0.06); });
        }
        hit.update(t);
        // หิน
        if (fired) {
          const fade = 1 - seg(t, 1.4, 1.9);
          rockMat.opacity = fade;
          for (const r of rocks) {
            r.vz -= 9 * dt;
            r.m.position.x += r.vx * dt; r.m.position.y += r.vy * dt; r.m.position.z += r.vz * dt;
            if (r.m.position.z < 0.03) { r.m.position.z = 0.03; r.vz *= -0.35; r.vx *= 0.6; r.vy *= 0.6; r.rx *= 0.6; r.ry *= 0.6; }
            r.m.rotation.x += r.rx * dt; r.m.rotation.y += r.ry * dt;
          }
        }
        const ck = fired ? easeOut(seg(t, HIT, HIT + 0.08)) * (1 - seg(t, 1.4, 2.0)) : 0;
        cracks.forEach(({ c, len, w }) => { c.scale.set(len / 2, w, 1); c.material.opacity = 0.8 * ck; });
        crater.scale.setScalar(0.32 * easeOut(seg(t, HIT, HIT + 0.05)) + 0.0001);
        crater.material.opacity = 0.7 * ck;
        const ca = seg(t, HIT, HIT + 0.9);
        circleA.scale.setScalar(0.4 + 0.55 * easeOut(ca)); circleA.rotation.z = t * 1.5; circleA.material.opacity = fired ? 0.9 * (1 - ca) : 0;
        circleB.scale.setScalar(0.25 + 0.35 * easeOut(ca)); circleB.rotation.z = -t * 2; circleB.material.opacity = fired ? 0.7 * (1 - ca) : 0;
        const s2 = seg(t, HIT + 0.04, HIT + 0.8);
        shock2.scale.setScalar(0.1 + 1.6 * easeOut(s2)); shock2.material.opacity = fired ? 0.75 * (1 - s2) : 0;
      },
    };
  },

  // ตะบองหนาม (Morningstar): ง้างเหนือหัว ฟาดลงแรง ชะงัก แล้วกระชากออก · หนามทิ้งรอยเจาะรอบจุดโดน + ประกายไฟแดงส้ม
  morningstar(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const SC = MSTAR.scale;
    const reach = MSTAR.headX * SC;
    const pivot = new THREE.Group(); pivot.position.set(L - reach, 0, MSTAR.faceZ * SC + 0.02); fx.root.add(pivot);
    const hammer = wmodel(fx, buildMorningstar); pivot.add(hammer);
    const rune = hammer.userData.glint;
    const hit = makeImpact(fx, C("#ffe2b0"), { sparks: 50, ring: 1.6, size: 1.3 });
    const crater = fx.add(plane(T.disc, C("#120b07"), 0.01, 0, THREE.NormalBlending)); crater.position.set(L, 0, 0.011);
    const circleA = fx.add(plane(T.ring, C("#ff8a4a"), 0.01, 0)); circleA.position.set(L, 0, 0.016);
    const circleB = fx.add(plane(T.ring, C("#ffd0a0"), 0.01, 0)); circleB.position.set(L, 0, 0.017);
    const shock2 = fx.add(plane(T.ring, C("#c9b49a"), 0.01, 0)); shock2.position.set(L, 0, 0.015);
    const dust = fx.particles(160, { tex: T.smoke, blending: THREE.NormalBlending });
    const grit = fx.particles(120, { blending: THREE.NormalBlending });
    const runeSparks = fx.particles(120);
    const cracks = [];
    for (let i = 0; i < 14; i++) {   // รอยหนามเจาะ: สั้น ๆ รอบจุดโดน
      const a = (i / 14) * TAU + rand(-0.15, 0.15), len = rand(0.18, 0.34);
      const c = fx.add(plane(T.glow, C("#120a05"), 1, 0, THREE.NormalBlending));
      c.rotation.z = a; c.position.set(L + Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0.012);
      cracks.push({ c, len, w: rand(0.025, 0.045) });
    }
    // ก้อนหิน 3D (จำลองฟิสิกส์ง่ายๆ: กระเด็น ตก เด้ง)
    const rockMat = fx.track(new THREE.MeshStandardMaterial({ color: 0x6b5f52, roughness: 0.95, flatShading: true, transparent: true }));
    const rockGeo = fx.track(new THREE.DodecahedronGeometry(1, 0));
    const rocks = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(rockGeo, rockMat); m.visible = false; m.scale.setScalar(rand(0.03, 0.07));
      fx.root.add(m);
      const a = rand(0, TAU), sp = rand(0.8, 2.4);
      rocks.push({ m, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.5, 3.5), rx: rand(-12, 12), ry: rand(-12, 12) });
    }
    const UP = 0.3, HOLD = 0.36, HIT = 0.48, STOP = 0.06;
    let fired = false, lastT = 0;
    return {
      duration: 2.0,
      update(t) {
        const dt = Math.max(0, t - lastT); lastT = t;
        // มุมค้อน: ลบ = เชิดขึ้น · 0 = นอนราบ (หน้าค้อนกระแทกพื้น)
        let ang;
        if (t < UP) ang = -2.1 * easeOut(t / UP) - 0.05 * Math.sin((t / UP) * Math.PI);  // ง้าง
        else if (t < HOLD) ang = -2.1 - 0.08 * seg(t, UP, HOLD);                         // ค้างแป๊บ เอนไปหลังอีกนิด
        else if (t < HIT) { const k = seg(t, HOLD, HIT); ang = -2.18 * (1 - k * k * k); } // ฟาดลงเร่งแรง
        else if (t < HIT + STOP) ang = 0;                                                 // ชะงัก
        else { const k = seg(t, HIT + STOP, HIT + 0.4); ang = -0.28 * Math.sin(k * Math.PI) * (1 - k * 0.5); } // เด้ง
        pivot.rotation.y = ang;
        rune.opacity = (t < HOLD ? 0.15 : t < HIT + 0.3 ? 0.9 : 0.9 * (1 - seg(t, HIT + 0.3, 1.2))) * (1 - seg(t, 1.3, 1.7));   // หนามร้อนวาบตอนฟาด
        setOpacity(hammer, 1 - seg(t, 1.3, 1.7));
        if (!fired && t >= HIT) {
          fired = true;
          hit.fire(L, 0, 0.05, t);
          fx.shake(0.32, 0.55); fx.flash(0.3, 0.22);
          for (let i = 0; i < 36; i++) {
            const a = rand(0, TAU);
            dust.emit({ x: L + Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: 0.04, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, vz: rand(0.1, 0.4),
              drag: 2.6, ttl: rand(0.8, 1.4), size: 0.22, size1: 0.6, color: Math.random() < 0.5 ? C("#8a7a66") : C("#a39580"), alpha: 0.45 });
          }
          for (let i = 0; i < 50; i++) {
            const a = rand(0, TAU), sp = rand(0.6, 2.2);
            grit.emit({ x: L, y: 0, z: 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1, 3), grav: -9,
              ttl: rand(0.4, 0.8), size: rand(0.015, 0.03), color: C("#3a2c22"), alpha: 1 });
          }
          for (let i = 0; i < 60; i++) {
            const a = rand(0, TAU), r = rand(0.5, 0.9);
            runeSparks.emit({ x: L + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.02, vz: rand(0.6, 1.6), drag: 0.5,
              ttl: rand(0.5, 1.0), size: rand(0.03, 0.06), size1: 0, color: Math.random() < 0.5 ? C("#ff8a3a") : C("#ffe0a0") });
          }
          rocks.forEach((r) => { r.m.visible = true; r.m.position.set(L, 0, 0.06); });
        }
        hit.update(t);
        // หิน
        if (fired) {
          const fade = 1 - seg(t, 1.4, 1.9);
          rockMat.opacity = fade;
          for (const r of rocks) {
            r.vz -= 9 * dt;
            r.m.position.x += r.vx * dt; r.m.position.y += r.vy * dt; r.m.position.z += r.vz * dt;
            if (r.m.position.z < 0.03) { r.m.position.z = 0.03; r.vz *= -0.35; r.vx *= 0.6; r.vy *= 0.6; r.rx *= 0.6; r.ry *= 0.6; }
            r.m.rotation.x += r.rx * dt; r.m.rotation.y += r.ry * dt;
          }
        }
        const ck = fired ? easeOut(seg(t, HIT, HIT + 0.08)) * (1 - seg(t, 1.4, 2.0)) : 0;
        cracks.forEach(({ c, len, w }) => { c.scale.set(len / 2, w, 1); c.material.opacity = 0.8 * ck; });
        crater.scale.setScalar(0.32 * easeOut(seg(t, HIT, HIT + 0.05)) + 0.0001);
        crater.material.opacity = 0.7 * ck;
        const ca = seg(t, HIT, HIT + 0.9);
        circleA.scale.setScalar(0.4 + 0.55 * easeOut(ca)); circleA.rotation.z = t * 1.5; circleA.material.opacity = fired ? 0.9 * (1 - ca) : 0;
        circleB.scale.setScalar(0.25 + 0.35 * easeOut(ca)); circleB.rotation.z = -t * 2; circleB.material.opacity = fired ? 0.7 * (1 - ca) : 0;
        const s2 = seg(t, HIT + 0.04, HIT + 0.8);
        shock2.scale.setScalar(0.1 + 1.6 * easeOut(s2)); shock2.material.opacity = fired ? 0.75 * (1 - s2) : 0;
      },
    };
  },

  // กระบองยาว (Quarterstaff): ควงกระบองรอบตัว 1 รอบ (จับกลาง) → เลื่อนมือไปจับค่อนปลาย แล้วกวาดฟาดปลายเข้าเป้า
  // (ชะงักตอนโดน) → หมุนต่อครึ่งรอบ สลับมือ กระทุ้งด้วยปลายอีกข้างซ้ำ · แรงกระแทกแบบทื่อ: ฝุ่น เศษไม้ วงลม จอสั่น ไม่มีใบมีด/เลือด
  quarterstaff(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const R = 1.15;                                          // ระยะจากมือถึงปลายตอนฟาด
    const pivot = new THREE.Group(); pivot.position.set(L - R + 0.05, 0, 0.42); fx.root.add(pivot);
    const ENERGY = 0x5fe0ff, energy = C("#5fe0ff"), goldC = C("#ffd27a");
    const staff = buildQuarterstaff(fx, ENERGY); staff.scale.set(1.1, 1.55, 1.55); pivot.add(staff);
    const runeMat = staff.userData.runes[0], tipGlows = staff.userData.glows;
    const ghosts = [0.26, 0.14].map((o) => { const p = new THREE.Group(); const s = buildQuarterstaff(fx, ENERGY); s.scale.set(1.1, 1.55, 1.55); setOpacity(s, o); p.add(s); pivot.add(p); return { p, s, o }; });
    const S0 = -2.1;
    const blurA = sweepArc(fx, "#2a8fd0", 0.78, 1.3, S0, -S0);
    const blurB = sweepArc(fx, "#bff4ff", 1.18, 1.28, S0, -S0); blurB.position.z = 0.01;
    const arcs = new THREE.Group(); arcs.position.copy(pivot.position); arcs.add(blurA, blurB); fx.root.add(arcs); // ไม่หมุนตามกระบอง
    const wood = C("#c89a62"), white = C("#fff4e0");
    const hit1 = makeImpact(fx, energy, { sparks: 40, ring: 1.2, size: 1.0 });
    const hit2 = makeImpact(fx, goldC, { sparks: 26, ring: 0.9, size: 0.8 });
    const eRing = fx.add(plane(T.ring, energy, 0.01, 0)); eRing.position.set(L, 0, 0.02);
    const eRing2 = fx.add(plane(T.ring, goldC, 0.01, 0)); eRing2.position.set(L, 0, 0.021);
    const motes = fx.particles(220);
    const shock = fx.add(plane(T.ring, C("#cdbb9e"), 0.01, 0)); shock.position.set(L, 0, 0.015);
    const bruise = fx.add(plane(T.disc, C("#140c07"), 0.01, 0, THREE.NormalBlending)); bruise.position.set(L, 0, 0.011);
    const trail = fx.particles(500);
    const chips = fx.particles(140, { blending: THREE.NormalBlending });
    const dust = fx.particles(80, { tex: T.smoke, blending: THREE.NormalBlending });
    // จังหวะ: ควง 0–0.42 · ค้าง 0.42–0.5 · ฟาด 0.5–0.64 (โดน) · ชะงัก 0.06 · หมุนสลับปลาย 0.76–1.0 (โดนครั้งที่ 2)
    const TW = 0.42, HOLD = 0.5, HIT1 = 0.64, STOP = 0.06, R0 = 0.76, HIT2 = 1.0;
    let f1 = false, f2 = false, lastT = 0;
    // ระดับพลังของกระบอง: สว่างขึ้นตอนควง/ฟาด
    const fast2 = (t) => Math.max(1 - Math.abs(t - TW * 0.5) / (TW * 0.6), seg(t, HOLD - 0.1, HIT1) * (1 - seg(t, HIT1, HIT1 + 0.3)), seg(t, R0, HIT2) * (1 - seg(t, HIT2, HIT2 + 0.3)), 0);
    const burst = (x, power, dirA) => {
      fx.shake(0.16 * power + 0.06, 0.35);
      for (let i = 0; i < 26 * power; i++) {
        const a = dirA + rand(-1.1, 1.1), sp = rand(0.8, 2.6) * power;
        chips.emit({ x, y: rand(-0.05, 0.05), z: 0.35, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.6, 2.2), grav: -8, drag: 1.2,
          ttl: rand(0.35, 0.7), size: rand(0.018, 0.034), size1: 0.006, color: Math.random() < 0.6 ? wood : C("#5a3a20"), alpha: 1 });
      }
      for (let i = 0; i < 14 * power; i++) {
        const a = rand(0, TAU);
        dust.emit({ x: x + Math.cos(a) * 0.12, y: Math.sin(a) * 0.12, z: 0.05, vx: Math.cos(a) * 1.1 * power, vy: Math.sin(a) * 1.1 * power, vz: rand(0.05, 0.3),
          drag: 2.4, ttl: rand(0.6, 1.0), size: 0.16, size1: 0.45, color: Math.random() < 0.5 ? C("#8a7a66") : C("#a39580"), alpha: 0.4 });
      }
    };
    return {
      duration: 1.9,
      update(t) {
        const dt = Math.max(0, t - lastT); lastT = t;
        // มุม (รอบแกนตั้ง) และตำแหน่งมือบนกระบอง (grip: 0 = จับกลาง, +0.36 = ปลาย +x ยื่นยาว, -0.36 = ปลาย -x ยื่นยาว)
        let ang, grip;
        if (t < TW) { const k = easeOut(t / TW); ang = S0 - TAU * (1 - k); grip = 0; }
        else if (t < HOLD) { ang = S0 - 0.12 * seg(t, TW, HOLD); grip = 0.36 * seg(t, TW, HOLD); }
        else if (t < HIT1) { const k = seg(t, HOLD, HIT1); ang = (S0 - 0.12) * (1 - k * k); grip = 0.36; }
        else if (t < HIT1 + STOP) { ang = 0; grip = 0.36; }
        else if (t < R0) { const k = seg(t, HIT1 + STOP, R0); ang = 0.35 * Math.sin(k * Math.PI) ; grip = 0.36 - 0.36 * k; }
        else if (t < HIT2) { const k = seg(t, R0, HIT2); ang = Math.PI * k * k; grip = -0.36 * k; }
        else { const k = seg(t, HIT2, HIT2 + 0.35); ang = Math.PI + 0.25 * easeOut(k) * (1 - k * 0.6); grip = -0.36; }
        staff.position.x = grip * 1.1;
        pivot.rotation.z = ang;
        ghosts.forEach((gh, i) => {
          gh.s.position.x = staff.position.x;
          const lag = (i + 1) * (t < TW ? 0.5 : 0.25);
          gh.p.rotation.z = -lag;
          const moving = t < TW || (t > HOLD && t < HIT1) || (t > R0 && t < HIT2);
          setOpacity(gh.s, moving ? gh.o : 0);
        });
        setOpacity(staff, 1 - seg(t, 1.45, 1.8));
        const charge = fast2(t);
        runeMat.opacity = (0.55 + 0.45 * Math.sin(t * 16)) * (0.6 + 0.4 * charge) * (1 - seg(t, 1.45, 1.8));
        tipGlows.forEach((h) => { h.scale.setScalar(0.14 + 0.1 * charge + 0.02 * Math.sin(t * 22)); h.material.opacity = (0.55 + 0.45 * charge) * (1 - seg(t, 1.45, 1.8)); });
        // เบลอตอนกวาดฟาด (ครั้งแรก)
        const sw = seg(t, HOLD, HIT1);
        for (const a of [blurA, blurB]) { a.material.uniforms.uP.value = sw * sw * 1.1; a.material.uniforms.uFade.value = (sw > 0 ? 1 : 0) * (1 - seg(t, HIT1, HIT1 + 0.2)); }
        // ลมตามปลายกระบองทั้งสองข้างตอนควง/ฟาด
        const fast = t < TW || (t > HOLD && t < HIT1) || (t > R0 && t < HIT2);
        if (fast && dt > 0) {
          for (const end of [-0.8, 0.8]) {
            const lx = (end + grip) * 1.1, c = Math.cos(ang), s = Math.sin(ang);
            const wx = pivot.position.x + lx * c, wy = lx * s;
            for (let i = 0; i < 4; i++) trail.emit({ x: wx + rand(-0.02, 0.02), y: wy + rand(-0.02, 0.02), z: 0.42, ttl: rand(0.16, 0.3), size: rand(0.05, 0.08), size1: 0.005, color: Math.random() < 0.6 ? energy : Math.random() < 0.5 ? goldC : white });
            if (Math.random() < 0.5) motes.emit({ x: wx, y: wy, z: 0.42, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0.3, 0.8), drag: 1, ttl: rand(0.5, 0.9), size: rand(0.02, 0.035), size1: 0, color: Math.random() < 0.5 ? energy : goldC });
          }
        }
        if (!f1 && t >= HIT1) {
          f1 = true;
          for (let i = 0; i < 50; i++) { const a = rand(0, TAU), r = rand(0.25, 0.6); motes.emit({ x: L + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: Math.cos(a) * 0.5, vy: Math.sin(a) * 0.5, vz: rand(0.6, 1.6), drag: 0.6, ttl: rand(0.5, 1.0), size: rand(0.03, 0.055), size1: 0, color: Math.random() < 0.6 ? energy : WHITE }); }
          hit1.fire(L, 0, 0.35, t, Math.PI / 2 + 0.3, Math.PI * 0.9);
          burst(L, 1.0, Math.PI / 2);
          fx.flash(0.12, 0.15);
        }
        if (!f2 && t >= HIT2) {
          f2 = true;
          for (let i = 0; i < 30; i++) { const a = rand(-0.9, 0.9), sp = rand(0.8, 2); motes.emit({ x: L, y: 0, z: 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.2, 1), drag: 1.4, ttl: rand(0.4, 0.8), size: rand(0.03, 0.05), size1: 0, color: Math.random() < 0.6 ? goldC : WHITE }); }
          hit2.fire(L, 0, 0.35, t, 0, Math.PI * 0.8);
          burst(L, 0.7, 0);
        }
        hit1.update(t); hit2.update(t);
        const s1 = seg(t, HIT1, HIT1 + 0.6), s2 = seg(t, HIT2, HIT2 + 0.5);
        const ringK = f2 ? Math.max(1 - s1, 1 - s2) : f1 ? 1 - s1 : 0;
        shock.scale.setScalar(0.15 + 1.1 * easeOut(f2 && s2 < 1 ? s2 : s1)); shock.material.opacity = 0.7 * ringK * (f1 ? 1 : 0);
        const e1 = seg(t, HIT1, HIT1 + 0.7), e2 = seg(t, HIT2, HIT2 + 0.6);
        eRing.scale.setScalar(0.2 + 0.75 * easeOut(e1)); eRing.rotation.z = t * 2; eRing.material.opacity = f1 ? 0.9 * (1 - e1) : 0;
        eRing2.scale.setScalar(0.15 + 0.6 * easeOut(e2)); eRing2.rotation.z = -t * 2.5; eRing2.material.opacity = f2 ? 0.85 * (1 - e2) : 0;
        bruise.scale.setScalar(0.22 * easeOut(seg(t, HIT1, HIT1 + 0.05)) + 0.0001);
        bruise.material.opacity = f1 ? 0.45 * (1 - seg(t, 1.3, 1.9)) : 0;
      },
    };
  },

  // กรงเล็บ (น่ากลัว รุนแรง): ตะปบ 2 ครั้งไขว้กันเป็นรูป X · ครั้งละ 3 รอยยาวลึก ขอบแดงเรือง แกนขาว
  // ทุกครั้ง: จอสั่นหนัก แสงวาบแดง เลือดพุ่ง หมอกเลือด เศษพลังดำแดง · ทิ้งรอยกรงเล็บดำบนพื้นสักพัก
  claw(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const red = C("#ff2a2a"), white = C("#ffe6e6"), dark = C("#2a0005"), blood = C("#7a0a0e");
    const swipes = [{ a: 0.8, t0: 0.0 }, { a: -0.8, t0: 0.32 }];
    const gashes = [];
    for (const sw of swipes) {
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Group(); g.position.set(L, (i - 1) * 0.17, 0.25); g.rotation.z = sw.a + (i - 1) * 0.06; fx.root.add(g);
        const glow = plane(T.glow, red, 1, 0); glow.scale.set(0.001, 0.08, 1); g.add(glow);
        const core = plane(T.glow, white, 1, 0); core.scale.set(0.001, 0.025, 1); core.position.z = 0.005; g.add(core);
        const scar = fx.add(plane(T.glow, dark, 1, 0, THREE.NormalBlending)); scar.position.set(L, (i - 1) * 0.17, 0.011); scar.rotation.z = g.rotation.z;
        gashes.push({ g, glow, core, scar, d: sw.t0 + i * 0.035, a: g.rotation.z, len: rand(0.85, 1.0) });
      }
    }
    const aura = fx.add(plane(T.glow, C("#ff1a1a"), 0.01, 0)); aura.position.set(L, 0, 0.3);
    const drops = fx.particles(320, { blending: THREE.NormalBlending });
    const mist = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
    const sparks = fx.particles(260);
    const wisps = fx.particles(200);
    const fired = [false, false];
    return {
      duration: 1.6,
      update(t) {
        for (const l of gashes) {
          const k = easeOut(seg(t, l.d, l.d + 0.08));
          const fade = 1 - seg(t, l.d + 0.3, l.d + 0.7);
          l.glow.scale.set(Math.max(0.001, k * l.len / 2), 0.08 * (1 + 0.4 * (1 - k)), 1);
          l.core.scale.set(Math.max(0.001, k * l.len * 0.46), 0.025, 1);
          l.glow.material.opacity = fade; l.core.material.opacity = fade;
          l.scar.scale.set(Math.max(0.001, k * l.len / 2), 0.035, 1);
          l.scar.material.opacity = 0.75 * Math.min(1, k * 2) * (1 - seg(t, 1.1, 1.6));
        }
        swipes.forEach((sw, si) => {
          if (!fired[si] && t > sw.t0 + 0.06) {
            fired[si] = true; fx.shake(si ? 0.16 : 0.12, 0.25); fx.flash(si ? 0.22 : 0.15, 0.15);
            const dir = sw.a;
            for (let i = 0; i < 70; i++) {
              const a = dir + rand(-0.5, 0.5) + (Math.random() < 0.5 ? 0 : Math.PI) * 0, s2 = rand(0.8, 2.6);
              drops.emit({ x: L + rand(-0.25, 0.25), y: rand(-0.3, 0.3), z: 0.25, vx: Math.cos(a + Math.PI / 2) * s2 * (Math.random() < 0.5 ? 1 : -1), vy: Math.sin(a + Math.PI / 2) * s2, vz: rand(0.6, 2.4), grav: -9,
                ttl: rand(0.4, 0.9), size: rand(0.03, 0.06), size1: 0.02, color: Math.random() < 0.7 ? blood : C("#b0141a"), alpha: 1 });
            }
            for (let i = 0; i < 40; i++) {
              const a = rand(0, TAU), s2 = rand(1, 3);
              sparks.emit({ x: L, y: rand(-0.25, 0.25), z: 0.25, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2, vz: rand(0, 1.2), drag: 2.5, ttl: rand(0.25, 0.45), size: 0.05, size1: 0, color: Math.random() < 0.6 ? red : white });
            }
            for (let i = 0; i < 10; i++) mist.emit({ x: L + rand(-0.15, 0.15), y: rand(-0.2, 0.2), z: 0.25, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(0.1, 0.4), drag: 1.5, ttl: rand(0.7, 1.1), size: 0.2, size1: 0.55, color: C("#5a0408"), alpha: 0.45 });
            for (let i = 0; i < 30; i++) {
              const a = rand(0, TAU);
              wisps.emit({ x: L + Math.cos(a) * 0.1, y: Math.sin(a) * 0.1, z: 0.2, vx: Math.cos(a) * rand(0.5, 1.4), vy: Math.sin(a) * rand(0.5, 1.4), vz: rand(0.3, 1), orbit: rand(-3, 3), drag: 1.2, ttl: rand(0.4, 0.8), size: rand(0.05, 0.09), size1: 0, color: Math.random() < 0.5 ? dark : red, alpha: 0.9 });
            }
          }
        });
        const af = Math.max(1 - seg(t, 0.06, 0.3), t > 0.38 ? 1 - seg(t, 0.38, 0.65) : 0);
        aura.scale.setScalar(0.6 + 0.6 * (1 - af)); aura.material.opacity = (t > 0.06 ? 0.55 : 0) * af;
      },
    };
  },

  // กัด: ขากรรไกรสัตว์ร้ายแบบแบน มองจากด้านบนชัด (เหงือกแดงคล้ำ ฟันขาวแหลม เขี้ยวคู่ยาว)
  // อ้ากว้างพร้อมเงามืด → งับ! แรงจนเด้ง จอสั่น แสงแดงวาบ คลื่นแดง เลือดพุ่ง → เหลือรอยเขี้ยวแดงเป็นสองแถวโค้ง
  bite(fx) {
    const L = fx.travel || 0;
    const T = textures();
    const flat = (color, opacity = 1) => fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    const toothMat = flat(0xf6ecd8), gumMat = flat(0x5a0a12), lipMat = flat(0x1a0204);
    const N = 9, HALF = 0.36, BOW = 0.14;
    const curve = (x) => BOW * Math.pow(x / HALF, 2);           // แนวโค้งของขากรรไกร (ยิ่งปลายยิ่งเปิดออก)
    const tips = [];                                                // ตำแหน่งปลายเขี้ยว (สำหรับรอยกัด)
    const jaw = (sign) => {
      const g = new THREE.Group();
      // เหงือก/ริมฝีปาก: แถบโค้งหนา
      const band = new THREE.Shape();
      const steps = 20;
      for (let k = 0; k <= steps; k++) { const x = -HALF - 0.04 + (k / steps) * (2 * HALF + 0.08); const y = sign * (curve(x) + 0.0); k ? band.lineTo(x, y) : band.moveTo(x, y); }
      for (let k = steps; k >= 0; k--) { const x = -HALF - 0.04 + (k / steps) * (2 * HALF + 0.08); band.lineTo(x, sign * (curve(x) + 0.09)); }
      const lip = new THREE.Mesh(fx.track(new THREE.ShapeGeometry(band)), lipMat); lip.scale.set(1.06, 1.25, 1); lip.position.z = -0.002; g.add(lip);
      g.add(new THREE.Mesh(fx.track(new THREE.ShapeGeometry(band)), gumMat));
      // ฟันสามเหลี่ยม ชี้เข้าหาเส้นกลาง
      for (let i = 0; i < N; i++) {
        const x = -HALF + (i * 2 * HALF) / (N - 1), base = sign * curve(x);
        const fang = i === 1 || i === N - 2;
        const w = fang ? 0.055 : rand(0.032, 0.045), h = fang ? 0.2 : rand(0.07, 0.11);
        const tri = new THREE.Shape();
        tri.moveTo(x - w, base + sign * 0.01); tri.lineTo(x + w, base + sign * 0.01); tri.lineTo(x + rand(-0.008, 0.008), base - sign * h); tri.lineTo(x - w, base + sign * 0.01);
        const m = new THREE.Mesh(fx.track(new THREE.ShapeGeometry(tri)), toothMat); m.position.z = 0.002; g.add(m);
        tips.push({ x, y: base - sign * h * 0.6, fang });
      }
      return g;
    };
    const center = new THREE.Group(); center.position.set(L, 0, 0.3); fx.root.add(center);
    const upper = jaw(1), lower = jaw(-1); center.add(upper, lower);
    const maw = fx.add(plane(T.disc, C("#0c0002"), 0.01, 0, THREE.NormalBlending)); maw.position.set(L, 0, 0.012);
    const flash = fx.add(plane(T.glow, C("#ff2a2a"), 0.01, 0)); flash.position.set(L, 0, 0.34);
    const ring = fx.add(plane(T.ring, C("#ff2a2a"), 0.01, 0)); ring.position.set(L, 0, 0.03);
    const marks = tips.map((p) => { const m = fx.add(plane(T.glow, C("#c4101a"), p.fang ? 0.06 : 0.04, 0)); m.position.set(L + p.x * 1.1, p.y * 1.1, 0.02); return m; });
    const drops = fx.particles(300, { blending: THREE.NormalBlending });
    const mist = fx.particles(80, { tex: T.smoke, blending: THREE.NormalBlending });
    const SNAP = 0.34;
    let fired = false;
    return {
      duration: 1.5,
      update(t) {
        const appear = easeOut(seg(t, 0, 0.12));
        const open = easeOut(seg(t, 0.02, 0.2)), close = seg(t, 0.2, SNAP);
        let gap = 0.04 + 0.42 * open * (1 - close * close * close);
        if (t > SNAP) gap = 0.02 + 0.05 * Math.max(0, Math.sin((t - SNAP) * 22)) * Math.max(0, 1 - (t - SNAP) * 4);   // เด้งหลังงับ
        upper.position.y = gap; lower.position.y = -gap;
        const s = 0.85 + 0.25 * appear + (t > SNAP ? 0.08 * Math.max(0, 1 - (t - SNAP) * 6) : 0);
        center.scale.setScalar(s);
        center.rotation.z = t > SNAP ? Math.sin((t - SNAP) * 35) * 0.12 * Math.max(0, 1 - (t - SNAP) * 3) : 0;   // สะบัดฉีก
        const fade = appear * (1 - seg(t, 0.75, 1.05));
        toothMat.opacity = fade; gumMat.opacity = fade; lipMat.opacity = 0.85 * fade;
        maw.scale.setScalar(0.5 * appear); maw.material.opacity = 0.55 * (1 - seg(t, 0.75, 1.1));
        if (!fired && t >= SNAP) {
          fired = true; fx.shake(0.18, 0.35); fx.flash(0.25, 0.18);
          for (let i = 0; i < 90; i++) {
            const a = rand(0, TAU), s2 = rand(0.6, 2.4);
            drops.emit({ x: L, y: rand(-0.05, 0.05), z: 0.3, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2, vz: rand(0.6, 2.2), grav: -9,
              ttl: rand(0.45, 0.9), size: rand(0.03, 0.06), size1: 0.02, color: Math.random() < 0.7 ? C("#7a0a0e") : C("#b0141a"), alpha: 1 });
          }
          for (let i = 0; i < 10; i++) mist.emit({ x: L + rand(-0.1, 0.1), y: rand(-0.12, 0.12), z: 0.3, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(0.1, 0.4), drag: 1.5, ttl: rand(0.7, 1.1), size: 0.2, size1: 0.55, color: C("#5a0408"), alpha: 0.45 });
        }
        const tl = seg(t, SNAP, SNAP + 0.3);
        flash.scale.setScalar(0.1 + 0.8 * easeOut(tl)); flash.material.opacity = fired ? 0.85 * (1 - tl) : 0;
        const rk = seg(t, SNAP, SNAP + 0.5);
        ring.scale.setScalar(0.2 + 1.3 * easeOut(rk)); ring.material.opacity = fired ? 0.75 * (1 - rk) : 0;
        // รอยเขี้ยว
        const mk = fired ? Math.min(1, (t - SNAP) * 8) * (1 - seg(t, 1.0, 1.5)) : 0;
        for (const m of marks) m.material.opacity = 0.9 * mk;
      },
    };
  },

  // ====================== ระยะไกล (อาวุธบิน) ======================
  arrow: (fx) => bowShot(fx),
  gunshot: (fx) => gunShot(fx),
  laser: (fx) => laserShot(fx),
  slingshot: (fx) => windupThrow(fx, { model: "sling", scale: 1.1, WIND: 0.55, proj: (f) => projectile(f, { build: buildStone, spin: 8, arc: 0.16, speed: 18, trail: "#ffd9a0", stick: 0, hitColor: "#ffcf8a" }) }),
  blowdart: (fx) => windupThrow(fx, { model: "blowgun", scale: 1.0, WIND: 0.3, spinAxis: "none", proj: (f) => projectile(f, { build: buildNeedle, spin: 0, arc: 0.03, speed: 26, trail: "#c8ffb0", stick: 0.05, hitColor: "#b8ff9a" }) }),
  hammerthrow: (fx) => projectile(fx, { build: buildHammer, spin: 16, arc: 0.14, speed: 14, trail: "#cfe6ff", stick: 0, hitColor: "#cfe6ff", heavy: true }),
  netthrow: (fx) => windupThrow(fx, { model: null, WIND: 0, proj: (f) => projectile(f, { build: buildRound, spin: 4, arc: 0.22, speed: 11, trail: "#e8d8b0", stick: 0, hitColor: "#e8d8b0" }), after: (f) => netCover(f, 11) }),
  explosive: (fx) => windupThrow(fx, { model: null, WIND: 0, proj: (f) => projectile(f, { build: buildRound, spin: 6, arc: 0.3, speed: 10, trail: "#ffb060", stick: 0, hitColor: "#ffb060", heavy: true }), after: (f) => blast(f, 10) }),
  knife: (fx) => projectile(fx, { build: buildKnife, spin: 22, arc: 0.1, speed: 16, trail: "#cfe6ff", stick: 0.08, hitColor: "#e0f0ff" }),
  axe: (fx) => axeThrow(fx),
  throwsword: (fx) => projectile(fx, { build: buildSword, spin: 12, arc: 0.14, speed: 13, trail: "#cfe6ff", stick: 0.2, hitColor: "#e0f0ff", heavy: true }),
  spear: (fx) => projectile(fx, { build: buildSpear, spin: 0, arc: 0.18, speed: 15, trail: "#ffffff", stick: 0.35, hitColor: "#ffe6b0", heavy: true, ground: true, wind: true }),
};

// อาวุธบินจากผู้โจมตีไปเป้าเป็นโค้ง แล้วปักค้างไว้สักพัก


// ยิงปืน: ปืนของอาวุธที่เลือก (ปืนพก/ปืนยาว) ปรากฏที่ผู้ยิง เล็ง → อักขระที่ลำกล้องสว่างขึ้น พลังรวมที่ปากกระบอก
// → ปัง: ไฟวาบปากกระบอก + วงกระแทก + ควันดินปืน + ปืนสะบัด · กระสุนเวทเรืองแสงพุ่งไปเป้าเร็วพร้อมทางแสงสั้น ๆ → โดน (ระเบิดธาตุ)
function gunShot(fx) {
  const GUNS = { pistol: 1.25, musket: 1.0, revolver: 1.25, huntingrifle: 0.95, shotgun: 1.05 };
  const id = GUNS[fx.weapon] ? fx.weapon : "pistol";
  const pellets = id === "shotgun" ? 7 : 1;
  const T = textures(), th = THEME[id], tc = C(th[1]);
  let L = fx.travel || 0; if (L < 0.5) L = 3;
  const AIM = 0.32;
  const holder = new THREE.Group(); holder.position.set(0.1, 0, 0.35); fx.root.add(holder);
  const gunM = WEAPON_MODELS[id](fx); gunM.scale.setScalar(GUNS[id]); holder.add(gunM);
  const mx = 0.1 + gunM.userData.muzzle * GUNS[id];
  fx.model = gunM; fx.tipX = gunM.userData.muzzle;
  const charge = fx.add(plane(T.glow, tc, 0.01, 0));
  const flash = fx.add(plane(T.glow, C("#fff2c0"), 0.01, 0));
  const flash2 = fx.add(plane(T.glow, tc, 0.01, 0));
  const blast = [0, 1].map(() => { const m = fx.add(plane(T.ring, tc, 0.01, 0)); m.rotation.order = "YXZ"; m.rotation.y = 1.0; return m; });
  const smoke = fx.particles(80, { tex: T.smoke, blending: THREE.NormalBlending });
  const sparks = fx.particles(120);
  const bullet = new THREE.Mesh(fx.track(new THREE.SphereGeometry(pellets > 1 ? 0.022 : 0.035, 10, 8)), fx.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })));
  bullet.visible = false; fx.root.add(bullet);
  // ลูกซอง: เม็ดลูกปรายกระจายเป็นกรวย (เม็ดแรก = bullet หลัก)
  const extra = Array.from({ length: pellets - 1 }, (_, i) => { const m = bullet.clone(); m.visible = false; fx.root.add(m); return { m, dy: (i - (pellets - 2) / 2) * 0.09 + (Math.random() - 0.5) * 0.04 }; });
  const bglow = fx.add(plane(T.glow, tc, 0.12, 0));
  const trail = fx.add(plane(T.glow, tc, 1, 0)), trail2 = fx.add(plane(T.glow, C("#ffffff"), 1, 0));
  const hit = makeImpact(fx, tc, { sparks: 40, ring: 0.8 });
  const FLY = Math.max(0.08, (L - mx) / 30);
  let fired = false, landed = false;
  return {
    duration: AIM + FLY + 1.3,
    update(t) {
      const appear = Math.min(1, t / 0.12);
      setOpacity(gunM, appear * (1 - Math.min(1, Math.max(0, (t - AIM - 0.5) / 0.4))));
      if (t < AIM) {
        const k = t / AIM;
        holder.rotation.y = -0.25 * (1 - k);                               // ยกปืนขึ้นเล็ง
        charge.position.set(mx, 0, 0.37); charge.scale.setScalar(0.03 + 0.07 * k); charge.material.opacity = 0.8 * k;
        if (Math.random() < 0.6) sparks.emit({ x: mx + (Math.random() - 0.5) * 0.15, y: (Math.random() - 0.5) * 0.15, z: 0.37 + (Math.random() - 0.5) * 0.15, vx: 0, ttl: 0.25, size: 0.025, size1: 0, color: tc });
        return;
      }
      const r = t - AIM;
      if (!fired) {
        fired = true; charge.material.opacity = 0; bullet.visible = true;
        for (let i = 0; i < 22; i++) {
          const a = (Math.random() - 0.5) * 1.4;
          smoke.emit({ x: mx + 0.05, y: 0, z: 0.37, vx: Math.cos(a) * (0.4 + Math.random() * 0.8), vy: Math.sin(a) * 0.6, vz: 0.1 + Math.random() * 0.2, drag: 2.2, ttl: 0.9 + Math.random() * 0.6, size: 0.12, size1: 0.45, color: C("#c9c2b8"), alpha: 0.5 });
          sparks.emit({ x: mx, y: 0, z: 0.37, vx: Math.cos(a) * (1.5 + Math.random() * 2.5), vy: Math.sin(a) * 1.5, vz: (Math.random() - 0.3) * 1, drag: 3, ttl: 0.3 + Math.random() * 0.3, size: 0.03, size1: 0, color: Math.random() < 0.5 ? C("#ffd27a") : tc });
        }
      }
      // ไฟวาบปากกระบอก + วงกระแทก + ปืนสะบัด
      const f = Math.max(0, 1 - r / 0.12);
      flash.position.set(mx + 0.05, 0, 0.37); flash.scale.set(0.22 * f + 0.001, 0.12 * f + 0.001, 1); flash.material.opacity = f;
      flash2.position.copy(flash.position); flash2.scale.setScalar(0.3 * Math.max(0, 1 - r / 0.25) + 0.001); flash2.material.opacity = 0.7 * Math.max(0, 1 - r / 0.25);
      blast.forEach((m, i) => { const q = Math.min(1, Math.max(0, (r - i * 0.05) / 0.4)); m.position.set(mx + 0.05 + q * 0.3, 0, 0.37); m.scale.setScalar(0.05 + 0.25 * q); m.material.opacity = q > 0 ? 0.8 * (1 - q) : 0; m.rotation.z = r * 4; });
      holder.rotation.y = 0.35 * Math.exp(-r * 9) * Math.sin(Math.min(Math.PI, r * 25));   // สะบัดขึ้นแล้วลง
      holder.position.x = 0.1 - 0.05 * Math.exp(-r * 10);
      // กระสุน
      const k = Math.min(1, r / FLY), bx = mx + (L - mx) * k, bz = 0.37 + (0.1 - 0.37) * k;
      if (!landed) {
        bullet.position.set(bx, 0, bz); bglow.position.set(bx, 0, bz + 0.01); bglow.material.opacity = 0.9; fx.model = bullet; fx.tipX = 0;
        for (const p of extra) { p.m.visible = true; p.m.position.set(bx, p.dy * k * (L - mx), bz); }
        const tl = Math.min(0.6, bx - mx), tx = bx - tl / 2;
        for (const [m, wd, op] of [[trail, 0.04, 0.7], [trail2, 0.012, 0.9]]) { m.position.set(tx, 0, (bz + 0.37) / 2); m.scale.set(tl / 2 + 0.001, wd, 1); m.material.opacity = op; }
        if (k >= 1) { landed = true; bullet.visible = false; extra.forEach((p) => { p.m.visible = false; }); bglow.material.opacity = 0; hit.fire(L, 0, 0.08, t); fx.shake(pellets > 1 ? 0.25 : 0.18, 0.3); }
      } else {
        const q = Math.min(1, (t - AIM - FLY) / 0.3);
        trail.material.opacity = 0.7 * (1 - q); trail2.material.opacity = 0.9 * (1 - q);
      }
      hit.update(t);
    },
  };
}


// ปืนเลเซอร์: เล็ง → ขดลวดเรืองแสงชาร์จ → ลำแสงเลเซอร์พุ่งถึงเป้าทันที (แกนขาว + ขอบสี) ค้างสั้น ๆ แล้วหด → จุดไหม้ที่เป้า
function laserShot(fx) {
  const id = fx.weapon === "laserrifle" ? "laserrifle" : "laserpistol", sc = id === "laserrifle" ? 1.0 : 1.3;
  const T = textures(), tc = C(THEME[id][1]);
  let L = fx.travel || 0; if (L < 0.5) L = 3;
  const AIM = 0.35, BEAM = 0.32;
  const holder = new THREE.Group(); holder.position.set(0.1, 0, 0.35); fx.root.add(holder);
  const gunM = WEAPON_MODELS[id](fx); gunM.scale.setScalar(sc); holder.add(gunM);
  const mx = 0.1 + gunM.userData.muzzle * sc;
  fx.model = gunM; fx.tipX = gunM.userData.muzzle;
  const charge = fx.add(plane(T.glow, tc, 0.01, 0));
  const beam = fx.add(plane(T.glow, tc, 1, 0)), core = fx.add(plane(T.glow, C("#ffffff"), 1, 0));
  const scorch = fx.add(plane(T.disc, C("#1a0a08"), 0.01, 0, THREE.NormalBlending)); scorch.position.set(L, 0, 0.012);
  const sparks = fx.particles(160);
  let fired = false;
  return {
    duration: AIM + BEAM + 1.0,
    update(t) {
      setOpacity(gunM, Math.min(1, t / 0.12) * (1 - Math.min(1, Math.max(0, (t - AIM - BEAM - 0.2) / 0.4))));
      if (t < AIM) {
        const k = t / AIM; holder.rotation.y = -0.2 * (1 - k);
        charge.position.set(mx, 0, 0.37); charge.scale.setScalar(0.03 + 0.1 * k * (0.8 + 0.2 * Math.sin(t * 60))); charge.material.opacity = 0.9 * k;
        return;
      }
      const r = t - AIM;
      if (!fired) { fired = true; fx.shake(0.12, 0.25); }
      const on = r < BEAM ? 1 : Math.max(0, 1 - (r - BEAM) / 0.12);
      const jit = 0.85 + 0.15 * Math.sin(t * 90);
      const len = (L - mx) / 2, cx = (mx + L) / 2, z = (0.37 + 0.12) / 2;
      beam.position.set(cx, 0, z); beam.scale.set(len, 0.06 * on * jit + 0.001, 1); beam.material.opacity = 0.85 * on;
      core.position.set(cx, 0, z); core.scale.set(len, 0.018 * on + 0.001, 1); core.material.opacity = on;
      charge.scale.setScalar(0.12 * on + 0.001); charge.material.opacity = on;
      holder.position.x = 0.1 - 0.02 * on * Math.sin(t * 80);
      if (on > 0) for (let i = 0; i < 4; i++) { const a = Math.random() * TAU; sparks.emit({ x: L, y: 0, z: 0.1, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, vz: Math.random() * 1.5, grav: -4, drag: 1.5, ttl: 0.3 + Math.random() * 0.3, size: 0.025, size1: 0, color: Math.random() < 0.4 ? C("#ffffff") : tc }); }
      scorch.scale.setScalar(0.15 * Math.min(1, r / 0.2) + 0.001); scorch.material.opacity = 0.6 * Math.max(0, 1 - Math.max(0, r - 0.6) / 0.5);
    },
  };
}
// ยิงสลิง: สลิงหมุนเหนือหัว 2 รอบ (เร็วขึ้นเรื่อย ๆ) → ปล่อยลูกหินเรืองอำพันบินโค้งไปเป้า
function buildStone(fx) { const m = new THREE.Mesh(fx.track(new THREE.DodecahedronGeometry(0.05, 0)), fx.track(new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 0.9, emissive: 0x5a3000, emissiveIntensity: 0.6, transparent: true }))); const g = new THREE.Group(); g.add(m); return g; }
function buildNeedle(fx) { const g = new THREE.Group(); g.add(meshAt(gCylX(fx, 0.004, 0.14), atkMat(fx, 0x6a5a3a))); g.add(meshAt(gConeX(fx, 0.008, 0.03, 5), atkMetal(fx), 0.08)); const f = meshAt(gBox(fx, 0.04, 0.02, 0.002), atkMat(fx, 0x3f9a4a, 0.7), -0.06); g.add(f); return g; }
function buildRound(fx) { const g = new THREE.Group(); g.add(new THREE.Mesh(fx.track(new THREE.SphereGeometry(0.1, 10, 8)), atkMat(fx, 0x333333))); return g; }
function windupThrow(fx, { model, scale = 1, WIND = 0.5, spinAxis = "z", proj, after }) {
  const holder = new THREE.Group(); holder.position.set(0, 0, 0.5); fx.root.add(holder);
  const m = model ? WEAPON_MODELS[model](fx) : null;
  if (m) { m.scale.setScalar(scale); holder.add(m); fx.model = m; fx.tipX = 0.42; }
  const keep = fx.model, ktip = fx.tipX; fx.model = null;
  const P = proj(fx);
  const pm = fx.model; if (pm) pm.visible = false;
  const ptip = fx.tipX;
  fx.model = keep || pm; if (keep) fx.tipX = ktip;
  let released = false;
  const A = after ? after(fx) : null;
  return {
    duration: WIND + P.duration + (A ? 0.6 : 0),
    update(t) {
      if (m) {
        const k = Math.min(1, t / WIND);
        if (spinAxis === "z") holder.rotation.z = (k * k) * TAU * 2.2;            // หมุนเหนือหัวเร็วขึ้นเรื่อย ๆ
        setOpacity(m, Math.min(1, t / 0.1) * (1 - Math.min(1, Math.max(0, (t - WIND) / 0.25))));
      }
      if (t < WIND) return;
      if (!released) { released = true; if (pm) { pm.visible = true; fx.model = pm; fx.tipX = ptip; } }
      P.update(t - WIND);
      if (A) A.update(t - WIND);
    },
  };
}
// เวลาที่ projectile ใช้บินถึงเป้า (สูตรเดียวกับใน projectile)
const flyTime = (fx, speed) => { const L = fx.travel || 0, from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0; return Math.max(0.18, Math.min(1.1, Math.max(0.5, to - from) / speed + 0.08)); };
// ตาข่ายกางคลุมเป้า: ตารางเชือกขยายออกแล้วค่อย ๆ ยุบลงพื้น + ลูกตุ้ม 4 มุม
function netCover(fx, speed) {
  const T0 = flyTime(fx, speed), L = fx.travel >= 0.5 ? fx.travel : 0;
  const grp = new THREE.Group(); grp.position.set(L, 0, 0.3); grp.visible = false; fx.root.add(grp);
  const ropeM = fx.track(new THREE.LineBasicMaterial({ color: 0xd8c08a, transparent: true }));
  const pts = [], N = 8;
  for (let i = 0; i <= N; i++) { const u = i / N - 0.5; pts.push(new THREE.Vector3(-0.5, u, 0), new THREE.Vector3(0.5, u, 0), new THREE.Vector3(u, -0.5, 0), new THREE.Vector3(u, 0.5, 0)); }
  grp.add(new THREE.LineSegments(fx.track(new THREE.BufferGeometry().setFromPoints(pts)), ropeM));
  const lead = atkMetal(fx, 0x6a6f78);
  for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) grp.add(meshAt(fx.track(new THREE.SphereGeometry(0.04, 8, 6)), lead, x, y, 0));
  return {
    update(r) {
      if (r < T0 - 0.05) return;
      grp.visible = true;
      const k = Math.min(1, (r - T0 + 0.05) / 0.35);
      grp.scale.setScalar(0.2 + 0.9 * (1 - (1 - k) ** 3));
      grp.position.z = 0.3 - 0.25 * k; grp.rotation.z = (1 - k) * 0.8;
      const f = 1 - Math.min(1, Math.max(0, (r - T0 - 1.2) / 0.5));
      ropeM.opacity = f; lead.opacity = f;
    },
  };
}
// ระเบิด: ลูกระเบิดบินโค้ง (มีประกายชนวน) → ระเบิดใหญ่ที่เป้า: แสงวาบ ลูกไฟ วงกระแทก 2 ชั้น ควันดำ เศษกระเด็น จอสั่นแรง
function blast(fx, speed) {
  const T0 = flyTime(fx, speed), L = fx.travel >= 0.5 ? fx.travel : 0, T = textures();
  const fire = fx.add(plane(T.glow, C("#ffb040"), 0.01, 0)), core = fx.add(plane(T.glow, C("#fff4d0"), 0.01, 0));
  const rings = [0, 1].map((i) => { const m = fx.add(plane(T.ring, C(i ? "#ffd080" : "#ff6a1a"), 0.01, 0)); m.position.set(L, 0, 0.03); return m; });
  const scorch = fx.add(plane(T.disc, C("#120804"), 0.01, 0, THREE.NormalBlending)); scorch.position.set(L, 0, 0.011);
  const smoke = fx.particles(90, { tex: T.smoke, blending: THREE.NormalBlending }), embers = fx.particles(200);
  let boom = false;
  return {
    update(r) {
      if (r < T0) return;
      const q = r - T0;
      if (!boom) {
        boom = true; fx.shake(0.45, 0.6);
        for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, s = 0.3 + Math.random() * 1.2; smoke.emit({ x: L, y: 0, z: 0.1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 0.3 + Math.random() * 0.8, drag: 1.8, ttl: 1.2 + Math.random() * 0.8, size: 0.3, size1: 0.9, color: C(Math.random() < 0.5 ? "#2a2420" : "#4a3a30"), alpha: 0.6 }); }
        for (let i = 0; i < 120; i++) { const a = Math.random() * TAU, s = 1 + Math.random() * 3; embers.emit({ x: L, y: 0, z: 0.1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 1 + Math.random() * 3, grav: -6, drag: 0.8, ttl: 0.5 + Math.random() * 0.8, size: 0.03 + Math.random() * 0.03, size1: 0, color: C(Math.random() < 0.5 ? "#ffd27a" : "#ff6a1a") }); }
      }
      const k1 = Math.min(1, q / 0.18), k2 = Math.min(1, q / 0.7);
      fire.position.set(L, 0, 0.15); fire.scale.setScalar(0.2 + 0.9 * k1); fire.material.opacity = Math.max(0, 1 - q / 0.6);
      core.position.set(L, 0, 0.16); core.scale.setScalar(0.1 + 0.5 * k1); core.material.opacity = Math.max(0, 1 - q / 0.3);
      rings.forEach((m, i) => { const k = Math.min(1, Math.max(0, (q - i * 0.08) / 0.6)); m.scale.setScalar(0.2 + 1.6 * k); m.material.opacity = k > 0 ? 0.9 * (1 - k) : 0; });
      scorch.scale.setScalar(0.5 * Math.min(1, q / 0.1) + 0.001); scorch.material.opacity = 0.75 * Math.max(0, 1 - Math.max(0, q - 1) / 0.6);
    },
  };
}

// ยิงธนู/หน้าไม้: ตัวธนูของอาวุธที่เลือกปรากฏที่ผู้ยิง หันไปทางเป้า → ง้างสาย (หน้าไม้ = เล็ง) แสงธาตุรวมที่หัวลูก
// → ปล่อย: ลูกธนูบินไปเป้า (projectile เดิม) ธนูดีดสะท้อน แล้วจางหาย · ไม่ได้เลือกธนู = ธนูยาว
function bowShot(fx) {
  const id = ["shortbow", "longbow", "lightxbow", "handxbow", "heavyxbow"].includes(fx.weapon) ? fx.weapon : "longbow";
  const xbow = id.endsWith("xbow");
  const DRAW = xbow ? 0.28 : 0.45;
  const holder = new THREE.Group(); holder.position.set(0.12, 0, 0.4); fx.root.add(holder);
  const bow = WEAPON_MODELS[id](fx); bow.scale.setScalar(xbow ? 1.0 : 1.1); holder.add(bow);
  const nock = bow.getObjectByName("nock"), string = bow.getObjectByName("string");
  const sp = string && string.geometry.attributes.position, sx0 = sp ? sp.getX(1) : 0;
  const nx0 = nock ? nock.position.x : 0;
  // ลูกที่บินจริง (projectile เดิม) · ซ่อนไว้จนกว่าจะปล่อย
  const keep = fx.model; fx.model = null;
  const proj = projectile(fx, { build: buildArrow, spin: 0, arc: xbow ? 0.06 : 0.12, speed: xbow ? 28 : 22, trail: "#ffffff", stick: 0.12, hitColor: "#ffe6b0", wind: !xbow, heavy: id === "heavyxbow" });
  const arrowModel = fx.model; arrowModel.visible = false;
  const tipX = fx.tipX;
  fx.model = bow; fx.tipX = nock ? 0.55 : 0.5;
  const T = textures(), th = THEME[fx.weapon] || THEME.longbow;
  const tc = C(th[1]), L = fx.travel >= 0.5 ? fx.travel : 0;
  // วงเวทแนวตั้ง 2 วงหน้าคันธนู (หมุนสวนกัน) + ลำแสงจากธนูถึงเป้าตอนปล่อย + คลื่นกระแทก
  const sig = [0.75, 0.95].map((x, i) => { const m = fx.add(plane(T.sigil, i ? C("#ffffff") : tc, 0.01, 0)); m.rotation.order = "YXZ"; m.rotation.y = 1.0; /* เอียงให้เห็นเป็นวงรีจากมุมบน */ m.position.set(x, 0, 0.42); return m; });
  const streak = fx.add(plane(T.glow, tc, 1, 0)); streak.position.set((0.7 + Math.max(L, 0.7)) / 2, 0, 0.42);
  const streak2 = fx.add(plane(T.glow, C("#ffffff"), 1, 0)); streak2.position.copy(streak.position);
  const waves = [0, 1, 2].map(() => { const m = fx.add(plane(T.ring, tc, 0.01, 0)); m.rotation.y = 1.0; m.position.set(0.3, 0, 0.42); return m; });
  const gring = fx.add(plane(T.ring, tc, 0.01, 0)); gring.position.set(0.12, 0, 0.02);
  const motes = fx.particles(220);
  const charge = fx.add(plane(T.glow, C(th[1]), 0.01, 0));
  const ringC = fx.add(plane(T.ring, C(th[1]), 0.01, 0)); ringC.rotation.y = Math.PI / 2;
  let released = false, headX = 0.7; const AV = new THREE.Vector3();
  return {
    duration: DRAW + proj.duration,
    update(t) {
      const appear = Math.min(1, t / 0.15);
      setOpacity(bow, appear * (1 - Math.min(1, Math.max(0, (t - DRAW - 0.35) / 0.4))));
      bow.scale.setScalar((xbow ? 1.0 : 1.1) * (0.7 + 0.3 * appear));
      if (t < DRAW) {
        const k = t / DRAW, pull = xbow ? 0 : 0.16 * (k * k * (3 - 2 * k));
        if (sp) { sp.setX(1, sx0 - pull); sp.needsUpdate = true; }
        if (nock) nock.position.x = nx0 - pull;
        holder.position.x = 0.12 - (xbow ? 0.02 * k : 0);
        charge.position.set(0.12 + 0.55 - pull, 0, 0.42); charge.scale.setScalar(0.04 + 0.12 * k); charge.material.opacity = 0.8 * k;
        ringC.position.copy(charge.position); ringC.scale.setScalar(0.05 + 0.1 * k); ringC.material.opacity = 0.6 * k; ringC.rotation.x = t * 6;
        sig.forEach((m, i) => { m.scale.setScalar((0.08 + 0.16 * k) * (i ? 0.7 : 1)); m.material.opacity = 0.85 * k; m.rotation.z = (i ? -1 : 1) * t * 3; });
        gring.scale.setScalar(0.1 + 0.3 * k); gring.material.opacity = 0.5 * k; gring.rotation.z = t * 2;
        for (let i = 0; i < 3; i++) {             // ประกายถูกดูดเข้าหาหัวลูก
          const a = Math.random() * TAU, r = 0.25 + Math.random() * 0.2;
          motes.emit({ x: charge.position.x + Math.cos(a) * r * 0.3, y: Math.cos(a) * r, z: 0.42 + Math.sin(a) * r, vx: -Math.cos(a) * r * 0.9, vy: -Math.cos(a) * r * 3, vz: -Math.sin(a) * r * 3,
            ttl: 0.3, size: 0.03, size1: 0, color: Math.random() < 0.3 ? C("#ffffff") : tc });
        }
      } else {
        if (!released) {
          released = true;
          if (nock) nock.visible = false;
          if (sp) { sp.setX(1, sx0); sp.needsUpdate = true; }
          arrowModel.visible = true; fx.model = arrowModel; fx.tipX = tipX;
          charge.material.opacity = 0; ringC.material.opacity = 0;
        }
        const r = t - DRAW;
        holder.position.x = 0.12 - 0.06 * Math.exp(-r * 10) * Math.cos(r * 40);   // ดีดสะท้อนหลังปล่อย
        if (sp) { sp.setX(1, sx0 + 0.03 * Math.exp(-r * 12) * Math.sin(r * 70)); sp.needsUpdate = true; }   // สายสั่น
        proj.update(r);
        // ทางแสงวิ่งตามหลังลูกธนู (จากคันธนูถึงตำแหน่งลูกตอนนี้) แล้วค่อย ๆ จาง · ไม่วิ่งนำหน้าลูก
        if (arrowModel.parent) { AV.set(0, 0, 0); arrowModel.localToWorld(AV); fx.root.worldToLocal(AV); headX = Math.max(headX, AV.x); }
        const f = Math.max(0, 1 - r / 0.6), x0 = 0.7, len = Math.max(0.01, headX - x0);
        for (const [m, w, op] of [[streak, 0.05, 0.7], [streak2, 0.015, 0.9]]) { m.position.set(x0 + len / 2, 0, 0.42); m.scale.set(len / 2, w * f + 0.002, 1); m.material.opacity = op * f; }
        sig.forEach((m, i) => { const q = Math.min(1, r / 0.5); m.scale.setScalar((0.24 + 0.35 * q) * (i ? 0.7 : 1)); m.material.opacity = 0.85 * (1 - q); m.rotation.z = (i ? -1 : 1) * (DRAW + r) * 3; });
        waves.forEach((m, i) => { const q = Math.min(1, Math.max(0, (r - i * 0.06) / 0.5)); m.position.x = 0.3 + q * (0.4 + i * 0.25); m.scale.setScalar(0.08 + 0.35 * q); m.material.opacity = q > 0 ? 0.8 * (1 - q) : 0; });
        { const q = Math.min(1, r / 0.6); gring.scale.setScalar(0.4 + 0.9 * q); gring.material.opacity = 0.5 * (1 - q); }
      }
    },
  };
}

function projectile(fx, o) {
  const T = textures();
  let L = fx.travel || 0;
  const from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0; // แตะเฉยๆ = บินเข้ามาจาก 4 ช่องข้างหลัง
  const dist = Math.max(0.5, to - from);
  const FLY = Math.max(0.18, Math.min(1.1, dist / o.speed + 0.08));
  const H = Math.min(o.arc * dist + 0.1, fx.zCap * 0.5, 3);
  const z0 = 0.4, z1 = o.ground ? 0.06 : 0.3;
  const pivot = new THREE.Group(); fx.root.add(pivot);
  const spinner = new THREE.Group(); pivot.add(spinner);
  const weapon = wmodel(fx, o.build); spinner.add(weapon);
  const shadow = fx.add(plane(T.disc, C("#000000"), 0.18, 0, THREE.NormalBlending));
  const trail = fx.particles(500);
  const hit = makeImpact(fx, C(o.hitColor), { sparks: o.heavy ? 45 : 30, ring: o.heavy ? 0.9 : 0.5 });
  const dust = fx.particles(60, { tex: T.smoke, blending: THREE.NormalBlending });
  const trailC = C(o.trail);
  const pos = (k) => new THREE.Vector3(from + (to - from) * k, 0, z0 + (z1 - z0) * k + 4 * H * k * (1 - k));
  let fired = false, endPitch = 0, stickZ = 0;
  // สายลม (wind): วงลมระเบิดตอนยิง เกลียวลมหมุนรอบอาวุธ เส้นลมพัดตามหลัง และวงลมตอนถึงเป้า
  const windC = C("#d8f6ff"), windC2 = C("#9fe6ff");
  const W = o.wind ? {
    gusts: [0, 1, 2].map((i) => { const m = fx.add(plane(T.ring, i === 1 ? windC2 : windC, 0.01, 0)); m.rotation.y = Math.PI / 2; m.position.set(from + 0.05 + i * 0.12, 0, z0); return m; }),
    ground: (() => { const m = fx.add(plane(T.ring, windC, 0.01, 0)); m.position.set(from, 0, 0.02); return m; })(),
    streaks: Array.from({ length: 5 }, (_, i) => { const m = fx.add(plane(T.glow, i % 2 ? windC2 : windC, 1, 0)); return { m, ph: (i / 5) * TAU, r: rand(0.05, 0.11) }; }),
    swirl: fx.particles(600),
    end: (() => { const m = fx.add(plane(T.ring, windC, 0.01, 0)); m.rotation.y = Math.PI / 2; m.position.set(to, 0, z1 + 0.1); return m; })(),
  } : null;
  const STAY = 1.1;
  return {
    duration: FLY + STAY + 0.35,
    update(t) {
      const k = Math.min(1, t / FLY);
      const p = pos(k);
      if (k < 1) {
        const q = pos(Math.min(1, k + 0.01));
        const pitch = Math.atan2(q.z - p.z, Math.max(1e-4, q.x - p.x));
        pivot.position.copy(p);
        pivot.rotation.set(0, -pitch, 0);
        spinner.rotation.y = -o.spin * t; // หมุนตีลังกา (ถ้ามี)
        endPitch = pitch;
        for (let i = 0; i < 3; i++) {
          trail.emit({ x: p.x - rand(0, 0.15), y: p.y + rand(-0.02, 0.02), z: p.z, ttl: rand(0.12, 0.25),
            size: o.spin ? 0.07 : 0.04, size1: 0.0, color: trailC, alpha: 0.7 });
        }
        shadow.position.set(p.x, 0, 0.005);
        shadow.material.opacity = 0.35;
        shadow.scale.setScalar(0.18 + p.z * 0.05);
        if (W) {
          // เกลียวลมหมุนรอบอาวุธ
          for (let i = 0; i < 4; i++) {
            const a = t * 34 + i * (TAU / 4), r = o.heavy ? 0.13 : 0.09;
            W.swirl.emit({ x: p.x - rand(0, 0.08), y: Math.cos(a) * r, z: p.z + Math.sin(a) * r, vx: -rand(0.3, 0.8), ttl: rand(0.18, 0.32), size: rand(0.03, 0.05), size1: 0.0, color: i % 2 ? windC2 : windC, alpha: 0.8 });
          }
          // เส้นลมพัดตามหลัง
          for (const st of W.streaks) {
            const a = t * 12 + st.ph, len = (o.heavy ? 0.9 : 0.7) * (0.6 + 0.4 * Math.sin(t * 20 + st.ph));
            st.m.position.set(p.x - len * 0.55, Math.cos(a) * st.r, p.z + Math.sin(a) * st.r * 0.6);
            st.m.scale.set(len / 2, 0.012, 1); st.m.rotation.set(0, -pitch, 0);
            st.m.material.opacity = 0.55 * Math.min(1, t / 0.08);
          }
        }
      } else {
        if (W) for (const st of W.streaks) st.m.material.opacity *= 0.8;
        if (!fired) {
          fired = true;
          hit.fire(to, 0, z1, t, Math.PI, Math.PI * 0.9);
          fx.shake(o.heavy ? 0.1 : 0.04, o.heavy ? 0.3 : 0.15);
          if (o.ground || o.heavy) {
            for (let i = 0; i < 14; i++) {
              const a = rand(0, TAU);
              dust.emit({ x: to, y: 0, z: 0.03, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6, vz: 0.15, drag: 2,
                ttl: rand(0.5, 0.9), size: 0.12, size1: 0.3, color: C("#8a7a66"), alpha: 0.4 });
            }
          }
          // ปักเข้าเป้า: หยุดหมุน ปลายจมเข้าไปเล็กน้อย
          spinner.rotation.y = 0;
          stickZ = rand(-0.15, 0.15);
          pivot.rotation.set(0, o.ground ? 0.85 : Math.max(0.25, -endPitch * 0.6 + 0.25), stickZ);
          pivot.position.set(to - o.stick * 0.6, 0, z1 + (o.ground ? o.stick * 0.5 : 0));
        }
        const wob = Math.sin((t - FLY) * 60) * 0.05 * Math.max(0, 1 - (t - FLY) * 5);
        pivot.rotation.z = stickZ + wob;
        const fade = 1 - seg(t, FLY + STAY, FLY + STAY + 0.35);
        setOpacity(weapon, fade);
        shadow.material.opacity = 0.3 * fade;
        shadow.position.set(to, 0, 0.005);
      }
      if (W) {
        // วงลมระเบิดตอนยิง (หันหน้าตามทิศยิง) ขยายออกทีละวง
        W.gusts.forEach((m, i) => {
          const g = seg(t, i * 0.05, i * 0.05 + 0.35);
          m.scale.setScalar(0.05 + (o.heavy ? 0.42 : 0.32) * easeOut(g) * (1 + i * 0.2));
          m.position.x = from + 0.05 + i * 0.12 + 0.3 * easeOut(g);
          m.material.opacity = g > 0 ? 0.85 * (1 - g) : 0;
        });
        const gg = seg(t, 0, 0.45);
        W.ground.scale.setScalar(0.1 + 0.6 * easeOut(gg)); W.ground.material.opacity = 0.5 * (1 - gg);
        const ek = seg(t, FLY, FLY + 0.35);
        W.end.scale.setScalar(0.05 + 0.35 * easeOut(ek)); W.end.material.opacity = t >= FLY ? 0.7 * (1 - ek) : 0;
      }
      hit.update(t);
    },
  };
}

// ท่าแทง: อาวุธพุ่งไปข้างหน้าแล้วชักกลับ (jabs = จำนวนครั้ง)
function thrust(fx, o) {
  const L = fx.travel || 0;
  const T = textures();
  const sc = o.scale || 1;
  const holder = new THREE.Group(); holder.position.set(L, 0, 0.32); fx.root.add(holder);
  const w = wmodel(fx, o.build); w.scale.setScalar(sc); w.position.x = -o.tip * sc; holder.add(w);   // ปลายอาวุธอยู่ที่จุดหมุน
  const streak = fx.add(plane(T.glow, C(o.streak || "#e6f3ff"), 1, 0)); streak.position.set(L - 0.3, 0, 0.32);
  const cone = new THREE.Mesh(fx.track(new THREE.RingGeometry(0.15, 0.3, 32, 1, -0.6, 1.2)),
    fx.track(new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  cone.position.set(L, 0, 0.32); fx.root.add(cone);
  const hit = makeImpact(fx, C(o.color), { sparks: o.heavy ? 60 : 40, ring: o.heavy ? 0.8 : 0.5, size: o.heavy ? 1.1 : 0.9 });
  const JAB = o.jabs > 1 ? 0.2 : 0.32;            // เวลาต่อครั้ง
  const hits = new Set();
  return {
    duration: JAB * o.jabs + 0.9,
    update(t) {
      const n = Math.min(o.jabs - 1, Math.floor(t / JAB));
      const lt = t - n * JAB;
      const out = easeOut(seg(lt, 0.04, 0.12)), back = seg(lt, 0.14, JAB);
      const wind = 1 - seg(lt, 0, 0.04);
      const x = -o.reach - 0.15 * wind * (n === 0 ? 1 : 0) + o.reach * out * (1 - back * (n < o.jabs - 1 ? 1 : 0.6));
      holder.position.x = L + x;
      holder.position.y = n % 2 ? 0.06 : 0;
      setOpacity(w, 1 - seg(t, JAB * o.jabs + 0.25, JAB * o.jabs + 0.55));
      streak.scale.set(0.15 + o.reach * 0.5 * out, 0.035, 1);
      streak.position.x = L - o.reach * 0.5 * (1 - out * 0.4);
      streak.material.opacity = 0.9 * out * (1 - seg(lt, 0.12, 0.28));
      if (!hits.has(n) && lt >= 0.11) {
        hits.add(n);
        hit.fire(L, holder.position.y, 0.32, t, 0, Math.PI * 0.55);
        fx.shake(o.heavy ? 0.1 : 0.05, 0.2);
      }
      hit.update(t);
      if (o.wave) {
        const k = seg(t, 0.11, 0.5);
        cone.position.x = L + 0.9 * easeOut(k);
        cone.scale.setScalar(1 + 1.5 * k);
        cone.material.opacity = t >= 0.11 ? 0.8 * (1 - k) : 0;
      }
    },
  };
}

// ปาขวาน: หมุนเป็นวงรอบตัวเอง (ระนาบหมุนเอียงเข้าหากล้องให้เห็นชัดจากมุมบน)
// มีรอยแสงเป็นเกลียวจากคมขวาน แล้วฉับคมเข้าเป้า เศษไม้กระเด็น ด้ามสั่นค้าง
function axeThrow(fx) {
  const T = textures();
  const L = fx.travel || 0;
  const from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0;
  const dist = Math.max(0.5, to - from);
  const FLY = Math.max(0.3, Math.min(1.3, dist / 10 + 0.12));
  const H = Math.min(0.13 * dist + 0.15, fx.zCap * 0.5, 2.5);
  const z0 = 0.45, z1 = 0.32;
  const SPIN = 17;                 // rad/s ≈ 2.7 รอบ/วินาที
  const SC = AXE.scale;
  const pivot = new THREE.Group(); fx.root.add(pivot);
  const tilt = new THREE.Group(); pivot.add(tilt);
  const spinner = new THREE.Group(); tilt.add(spinner);
  const axe = wmodel(fx, buildAxe); spinner.add(axe);
  axe.position.x = -0.2 * SC;      // จุดหมุนอยู่ค่อนไปทางหัวขวาน (จุดศูนย์ถ่วง)
  const blur = fx.add(plane(T.ring, C("#e8eef6"), 0.75, 0));
  const shadow = fx.add(plane(T.disc, C("#000000"), 0.3, 0, THREE.NormalBlending));
  const trail = fx.particles(700);
  const chips = fx.particles(80, { blending: THREE.NormalBlending });
  const dust = fx.particles(40, { tex: T.smoke, blending: THREE.NormalBlending });
  const hit = makeImpact(fx, C("#ffd9a0"), { sparks: 40, ring: 0.8 });
  const tipLocal = new THREE.Vector3(AXE.headX, AXE.edgeY, 0);   // กลางคมขวาน (ในพิกัดขวานก่อน scale)
  const tmp = new THREE.Vector3();
  const pos = (k) => new THREE.Vector3(from + (to - from) * k, 0, z0 + (z1 - z0) * k + 4 * H * k * (1 - k));
  let fired = false, stickZ = 0;
  const STAY = 1.2;
  return {
    duration: FLY + STAY + 0.4,
    update(t) {
      const k = Math.min(1, t / FLY);
      if (k < 1) {
        const p = pos(k);
        pivot.position.copy(p);
        pivot.rotation.set(0, 0, 0);
        tilt.rotation.set(0.5 + Math.sin(t * 3) * 0.08, 0, 0);  // ระนาบหมุนเอียง ให้ดูเป็น 3D
        spinner.rotation.z = -SPIN * t;
        // รอยแสงจากคมขวาน → เป็นเกลียวตามทางบิน
        fx.root.updateMatrixWorld(true);
        tmp.copy(tipLocal);
        axe.localToWorld(tmp); fx.root.worldToLocal(tmp);
        for (let i = 0; i < 3; i++) {
          trail.emit({ x: tmp.x + rand(-0.02, 0.02), y: tmp.y + rand(-0.02, 0.02), z: tmp.z, ttl: rand(0.14, 0.24),
            size: 0.06, size1: 0.0, color: Math.random() < 0.6 ? C("#ffffff") : C("#ffd9a0"), alpha: 0.85 });
        }
        blur.position.set(p.x, p.y, p.z);
        blur.rotation.z = -SPIN * t;
        blur.material.opacity = 0.16;
        shadow.position.set(p.x, 0, 0.005);
        shadow.scale.setScalar(0.28 + p.z * 0.06);
        shadow.material.opacity = 0.32;
      } else {
        if (!fired) {
          fired = true;
          blur.material.opacity = 0;
          // หยุดหมุนให้คมขวานหันเข้าเป้า แล้ววางให้กลางคมอยู่ที่เป้าพอดี
          tilt.rotation.set(0, 0, 0);
          stickZ = rand(-0.12, 0.12);
          spinner.rotation.z = -Math.PI / 2;
          pivot.rotation.set(0, -0.35, stickZ);   // ด้ามเชิดขึ้นเล็กน้อย
          pivot.position.set(to, 0, z1);
          fx.root.updateMatrixWorld(true);
          tmp.copy(tipLocal); axe.localToWorld(tmp); fx.root.worldToLocal(tmp);
          pivot.position.x += to + 0.04 - tmp.x;  // คมจมเข้าเป้าเล็กน้อย
          pivot.position.y += 0 - tmp.y;
          pivot.position.z += z1 - tmp.z;
          hit.fire(to, 0, z1, t, Math.PI, Math.PI * 0.9);
          fx.shake(0.14, 0.32);
          for (let i = 0; i < 26; i++) {
            const a = Math.PI + rand(-1.2, 1.2), sp = rand(0.8, 2.4);
            chips.emit({ x: to, y: rand(-0.05, 0.05), z: z1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.8, 2.4), grav: -9,
              ttl: rand(0.4, 0.8), size: rand(0.02, 0.045), size1: 0.02, color: Math.random() < 0.6 ? C("#a8743f") : C("#6b4a2a"), alpha: 1 });
          }
          for (let i = 0; i < 10; i++) {
            const a = rand(0, TAU);
            dust.emit({ x: to, y: 0, z: 0.05, vx: Math.cos(a) * 0.5, vy: Math.sin(a) * 0.5, vz: 0.1, drag: 2,
              ttl: rand(0.5, 0.8), size: 0.12, size1: 0.28, color: C("#8a7a66"), alpha: 0.35 });
          }
        }
        // ด้ามสั่นหลังปัก (ค่อยๆ หยุด)
        const e = t - FLY;
        pivot.rotation.z = stickZ + Math.sin(e * 55) * 0.09 * Math.max(0, 1 - e * 2.5);
        const fade = 1 - seg(t, FLY + STAY, FLY + STAY + 0.4);
        setOpacity(axe, fade);
        shadow.material.opacity = 0.3 * fade;
        shadow.position.set(to - 0.2, 0, 0.005);
      }
      hit.update(t);
    },
  };
}

Object.assign(SPELL_FX, ATTACK_FX);

// ===============================================================
//  ฟื้นฟู (เกิดที่เป้า (L,0) · ถ้าลากจากผู้ร่าย จะมีลูกแสงไหลจากผู้ร่ายไปหาเป้าก่อน)
// ===============================================================
// fit = ย่อแนวราบของเอฟเฟกต์ให้วงหลักบนพื้นมีรัศมี ≈ 1 ช่องเท่ากับเวทรักษาอื่น (ไม่ย่อความสูง)
function healBase(fx, palette, fit = 1) {
  const L = fx.travel || 0;
  const tg = new THREE.Group(); tg.position.set(L, 0, 0); tg.scale.set(fit, fit, 1); fx.root.add(tg);
  const own = (p) => { fx.root.remove(p.points); tg.add(p.points); return p; };   // อนุภาคหมุนรอบเป้า
  const stream = fx.particles(300);
  const PRE = L >= 0.5 ? Math.min(0.7, 0.25 + L * 0.05) : 0;
  return {
    L, tg, own, PRE,
    flow(t) {                                     // ลูกแสงไหลเป็นโค้งจากผู้ร่ายไปหาเป้า
      if (PRE <= 0 || t > PRE) return;
      for (let i = 0; i < 5; i++) {
        const k = Math.min(1, t / PRE + rand(-0.15, 0));
        stream.emit({ x: L * k + rand(-0.06, 0.06), y: Math.sin(k * Math.PI) * 0.35 + rand(-0.06, 0.06), z: 0.3 + Math.sin(k * Math.PI) * 0.4,
          vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2), vz: rand(0, 0.3), ttl: rand(0.25, 0.45), size: rand(0.06, 0.11), size1: 0,
          color: Math.random() < 0.5 ? palette[0] : palette[1] });
      }
    },
  };
}
function plusMesh(fx, color, s = 0.12) {
  const g = new THREE.Group();
  const m = fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const geo = fx.track(new THREE.PlaneGeometry(1, 1));
  const a = new THREE.Mesh(geo, m); a.scale.set(s, s * 0.32, 1);
  const b = new THREE.Mesh(geo, m); b.scale.set(s * 0.32, s, 1);
  g.add(a, b); g.userData.mat = m;
  return g;
}

const HEAL_FX = {
  // รักษาบาดแผล: ลำแสงเขียวทองลงจากฟ้า วงอักขระ 2 ชั้น เครื่องหมาย + ลอยขึ้น กลีบแสงหมุนเป็นเกลียว
  heal(fx) {
    const T = textures();
    const green = C("#7dff9a"), gold = C("#ffe58a"), white = C("#ffffff");
    const b = healBase(fx, [green, gold]);
    const H = Math.min(7, fx.zCap);
    const beamO = beam(green, 0); beamO.scale.set(0.001, 0.001, H); b.tg.add(beamO);
    const beamI = beam(white, 0); beamI.scale.set(0.001, 0.001, H); b.tg.add(beamI);
    const ringA = plane(T.ring, green, 0.01, 0); ringA.position.z = 0.015; b.tg.add(ringA);
    const ringB = plane(T.ring, gold, 0.01, 0); ringB.position.z = 0.016; b.tg.add(ringB);
    const disc = plane(T.disc, green, 0.01, 0); disc.position.z = 0.012; b.tg.add(disc);
    const glow = plane(T.glow, C("#d8ffe0"), 0.01, 0); glow.position.z = 0.5; b.tg.add(glow);
    const crosses = [];
    for (let i = 0; i < 7; i++) {
      const c = plusMesh(fx, i % 2 ? 0xffe58a : 0x8dffaa, rand(0.1, 0.17)); b.tg.add(c);
      const a = rand(0, TAU), r = rand(0.15, 0.6);
      crosses.push({ c, x: Math.cos(a) * r, y: Math.sin(a) * r, d: rand(0, 0.8), sp: rand(0.5, 0.9) });
    }
    const petals = b.own(fx.particles(700));
    const motes = b.own(fx.particles(300));
    const T0 = b.PRE;
    return {
      duration: T0 + 2.6,
      update(t) {
        b.flow(t);
        const lt = t - T0;
        if (lt < 0) return;
        const bk = seg(lt, 0, 0.25), bf = 1 - seg(lt, 0.9, 1.8);
        const rad = 0.55 * easeOut(bk) * (0.7 + 0.3 * bf) + 0.001;
        beamO.scale.set(rad, rad, H); beamI.scale.set(rad * 0.4, rad * 0.4, H);
        beamO.material.opacity = 0.7 * bf; beamI.material.opacity = 0.9 * bf;
        const rk = easeOut(seg(lt, 0, 0.5)), rf = 1 - seg(lt, 1.8, 2.6);
        ringA.scale.setScalar(0.95 * rk); ringA.rotation.z = lt * 1.2; ringA.material.opacity = 0.9 * rf;
        ringB.scale.setScalar(0.65 * rk); ringB.rotation.z = -lt * 1.8; ringB.material.opacity = 0.8 * rf;
        disc.scale.setScalar(0.9 * rk); disc.material.opacity = 0.3 * rf;
        const g = seg(lt, 0, 0.4); glow.scale.setScalar(0.3 + 1.4 * easeOut(g)); glow.material.opacity = lt < 0.4 ? 0.9 * (1 - g) : 0;
        if (lt < 1.6) {
          for (let i = 0; i < 6; i++) {
            const a = rand(0, TAU), r = rand(0.2, 0.75);
            petals.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.1), vz: rand(0.5, 1.2), orbit: rand(2.5, 4),
              vx: -Math.cos(a) * 0.15, vy: -Math.sin(a) * 0.15, ttl: rand(0.8, 1.4), size: rand(0.04, 0.08), size1: 0,
              color: Math.random() < 0.6 ? green : gold });
          }
          motes.emit({ x: rand(-0.3, 0.3), y: rand(-0.3, 0.3), z: rand(0, H * 0.4), vz: -rand(0.5, 1.5), ttl: 0.6, size: 0.05, size1: 0, color: white });
        }
        for (const p of crosses) {
          const k = seg(lt, p.d, p.d + 1.4);
          p.c.position.set(p.x, p.y, 0.2 + k * 1.2 * p.sp);
          p.c.userData.mat.opacity = k > 0 ? Math.min(1, k * 6) * (1 - k) : 0;
          p.c.scale.setScalar(0.8 + 0.4 * Math.sin(k * Math.PI));
        }
      },
    };
  },

  // รักษาหมู่: วงเวทยักษ์รัศมี 3 ช่อง เสาแสงลงหลายจุดทีละต้น กลีบแสงทั่ววง
  massheal(fx) {
    const T = textures();
    const green = C("#7dff9a"), gold = C("#ffe58a"), white = C("#ffffff");
    const b = healBase(fx, [green, gold]);
    const R = 3, H = Math.min(7, fx.zCap);
    const big = plane(T.ring, green, 0.01, 0); big.position.z = 0.015; b.tg.add(big);
    const big2 = plane(T.ring, gold, 0.01, 0); big2.position.z = 0.016; b.tg.add(big2);
    const fill = plane(T.disc, green, 0.01, 0); fill.position.z = 0.012; b.tg.add(fill);
    const runes = [];
    for (let i = 0; i < 12; i++) {
      const r = plusMesh(fx, 0xffe58a, 0.22); const a = (i / 12) * TAU;
      r.position.set(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, 0.02); r.rotation.z = a; b.tg.add(r); runes.push(r);
    }
    const pillars = [];
    const spots = [[0, 0]];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rand(-0.3, 0.3), r = rand(1.1, 2.4); spots.push([Math.cos(a) * r, Math.sin(a) * r]); }
    spots.forEach(([x, y], i) => {
      const o = beam(i === 0 ? white : green, 0); o.position.set(x, y, 0); o.scale.set(0.001, 0.001, H); b.tg.add(o);
      const g = plane(T.glow, C("#d8ffe0"), 0.01, 0); g.position.set(x, y, 0.3); b.tg.add(g);
      pillars.push({ o, g, d: i === 0 ? 0.15 : 0.25 + i * 0.09, w: i === 0 ? 0.55 : 0.3 });
    });
    const petals = b.own(fx.particles(1200));
    const T0 = b.PRE;
    return {
      duration: T0 + 3.4,
      update(t) {
        b.flow(t);
        const lt = t - T0; if (lt < 0) return;
        const rk = easeOut(seg(lt, 0, 0.6)), rf = 1 - seg(lt, 2.5, 3.4);
        big.scale.setScalar(R * 1.08 * rk); big.rotation.z = lt * 0.5; big.material.opacity = 0.9 * rf;
        big2.scale.setScalar(R * 0.8 * rk); big2.rotation.z = -lt * 0.8; big2.material.opacity = 0.7 * rf;
        fill.scale.setScalar(R * rk); fill.material.opacity = 0.22 * rf * (0.85 + 0.15 * Math.sin(lt * 6));
        runes.forEach((r, i) => { r.userData.mat.opacity = rf * seg(lt, 0.3 + i * 0.03, 0.5 + i * 0.03) * (0.6 + 0.4 * Math.sin(lt * 5 + i)); });
        for (const p of pillars) {
          const k = seg(lt, p.d, p.d + 0.2), f = 1 - seg(lt, p.d + 0.8, p.d + 1.6);
          const r = p.w * easeOut(k) * (0.6 + 0.4 * f) + 0.001;
          p.o.scale.set(r, r, H); p.o.material.opacity = 0.75 * f * (k > 0 ? 1 : 0);
          const gk = seg(lt, p.d, p.d + 0.4); p.g.scale.setScalar(0.2 + 0.9 * easeOut(gk)); p.g.material.opacity = k > 0 ? 0.8 * (1 - gk) : 0;
        }
        if (lt < 2.3) {
          for (let i = 0; i < 12; i++) {
            const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R;
            petals.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.1), vz: rand(0.4, 1.1), orbit: rand(0.4, 1),
              ttl: rand(0.8, 1.5), size: rand(0.05, 0.1), size1: 0, color: Math.random() < 0.15 ? white : Math.random() < 0.6 ? green : gold });
          }
        }
      },
    };
  },

  // ฟื้นคืนชีพ (ฉบับอลังการ ~4.6 วิ):
  //  1) ประตูสวรรค์: วงเวททองใต้ร่าง วงแหวนสวรรค์ 2 วงหมุนสวนกันบนฟ้า ดวงวิญญาณลอยจากพื้นรอบทิศเข้ารวมที่ร่าง แสงโปรยลงจากประตู
  //  2) หัวใจกลับมาเต้น: ตุ้บ…ตุ้บ..ตุ้บ (เร็วขึ้น) วงคลื่นตามจังหวะ ลำแสงบางๆ ลงจากฟ้า
  //  3) คืนชีพ: แสงวาบขาวเต็มจอ จอสั่นหนัก เสาแสงทองยักษ์ คลื่น 5 ชั้น น้ำพุประกายทอง ปีกแสงยักษ์ 2 ชั้นกางพรึบ รัศมีเหนือหัว
  //  4) ปีกขยับช้าๆ ขนนกร่วงหนัก รังสีแสงหมุนบนพื้น ประกายลอยขึ้น แล้วจางหาย
  revive(fx) {
    const T = textures();
    const gold = C("#ffd76a"), white = C("#fffbea"), warm = C("#ffb84a"), pale = C("#fff3c8"), soul = C("#cfe8ff");
    const b = healBase(fx, [gold, white]);
    const H = Math.min(10, fx.zCap);
    const GATE = Math.min(H * 0.8, 4.2);
    const add = (m, z) => { m.position.z = z; b.tg.add(m); return m; };
    // พื้นและประตูสวรรค์
    const sigA = add(plane(T.sigil, gold, 0.01, 0), 0.014);
    const sigB = add(plane(T.sigil, white, 0.01, 0), 0.015);
    const floor = add(plane(T.disc, warm, 0.01, 0), 0.011);
    const gate1 = add(plane(T.sigil, gold, 0.01, 0), GATE);
    const gate2 = add(plane(T.ring, pale, 0.01, 0), GATE + 0.01);
    const gateGlow = add(plane(T.glow, C("#fff6dc"), 0.01, 0), GATE + 0.02);
    const beats = [0, 1, 2].map(() => add(plane(T.ring, pale, 0.01, 0), 0.02));
    // เสาแสง
    const corona = beam(warm, 0), pillar = beam(gold, 0), core = beam(white, 0), thin = beam(pale, 0);
    for (const m of [corona, pillar, core, thin]) { m.scale.set(0.001, 0.001, H); b.tg.add(m); }
    // รัศมีเหนือหัว
    const halo = new THREE.Mesh(fx.track(new THREE.TorusGeometry(0.34, 0.03, 8, 48)),
      fx.track(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    halo.position.z = 1.25; b.tg.add(halo);
    const haloGlow = add(plane(T.ring, gold, 0.55, 0), 1.24);
    // ปีกแสงยักษ์ 2 ชั้น (ชั้นนอกทอง ชั้นในขาว)
    const wings = [];
    for (const side of [1, -1]) {
      for (const layer of [0, 1]) {
        const w = new THREE.Group(); w.position.set(0, 0, 0.8 + layer * 0.03); w.rotation.z = -Math.PI / 2; b.tg.add(w);
        const n = layer ? 9 : 13;
        for (let i = 0; i < n; i++) {
          const f = plane(T.glow, layer ? white : i % 3 === 0 ? pale : gold, 1, 0);
          f.userData = { len: (layer ? 0.55 : 0.8) + i * (layer ? 0.06 : 0.09) };
          w.add(f);
        }
        wings.push({ w, side, layer });
      }
    }
    const rays = [];
    for (let i = 0; i < 20; i++) {
      const r = add(plane(T.glow, i % 2 ? gold : white, 1, 0), 0.012);
      r.userData.a = (i / 20) * TAU; rays.push(r);
    }
    const flash = add(plane(T.glow, white, 0.01, 0), 0.7);
    const waves = [white, gold, pale, warm, white].map((c, i) => add(plane(T.ring, c, 0.01, 0), 0.02 + i * 0.001));
    const souls = b.own(fx.particles(700));
    const fall = b.own(fx.particles(500));
    const fountain = b.own(fx.particles(1200));
    const feathers = b.own(fx.particles(400));
    const sparks = b.own(fx.particles(800));
    const T0 = b.PRE, RISE = 1.9, END = 4.6;
    const BEATS = [0.95, 1.35, 1.65];
    let risen = false;
    return {
      duration: T0 + END,
      update(t) {
        b.flow(t);
        const lt = t - T0; if (lt < 0) return;
        const open = easeOut(seg(lt, 0, 0.5)), close = 1 - seg(lt, RISE + 1.6, END - 0.1);
        const charge = seg(lt, 0.3, RISE);
        // วงเวทพื้น
        sigA.scale.setScalar(2 * open); sigA.rotation.z = lt * 0.5; sigA.material.opacity = (0.5 + 0.4 * charge) * close;
        sigB.scale.setScalar(1.3 * open); sigB.rotation.z = -lt * 1.1; sigB.material.opacity = (0.35 + 0.5 * charge) * close;
        floor.scale.setScalar(2.1 * open); floor.material.opacity = (0.2 + 0.25 * charge) * close;
        // ประตูสวรรค์บนฟ้า
        const gk = easeOut(seg(lt, 0.1, 0.9)), gf = 1 - seg(lt, RISE + 0.8, RISE + 1.8);
        gate1.scale.setScalar(2.4 * gk); gate1.rotation.z = -lt * 0.6; gate1.material.opacity = 0.75 * gk * gf;
        gate2.scale.setScalar(2.9 * gk); gate2.rotation.z = lt * 0.9; gate2.material.opacity = 0.8 * gk * gf;
        gateGlow.scale.setScalar(3.2 * gk * (1 + 0.12 * Math.sin(lt * 5))); gateGlow.material.opacity = 0.55 * gk * gf;
        // ดวงวิญญาณลอยเข้ารวมที่ร่าง + แสงโปรยจากประตู
        if (lt < RISE) {
          for (let i = 0; i < 4; i++) {
            const a = rand(0, TAU), r = rand(1.4, 2.4), sp = rand(1.2, 1.8);
            souls.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.05, 0.3), vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, vz: rand(0.2, 0.6), orbit: 1.4,
              ttl: (r / sp) * 0.95, size: rand(0.06, 0.1), size1: 0.03, color: Math.random() < 0.5 ? soul : pale });
          }
          for (let i = 0; i < 3; i++) {
            const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 1.2;
            fall.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: GATE, vz: -rand(2.2, 3.4), ttl: rand(1, 1.6), size: rand(0.04, 0.07), size1: 0.02, color: Math.random() < 0.5 ? gold : white });
          }
        }
        // หัวใจกลับมาเต้น
        beats.forEach((m, i) => {
          const k = seg(lt, BEATS[i], BEATS[i] + 0.5);
          m.scale.setScalar(0.3 + (1.6 + i * 0.4) * easeOut(k)); m.material.opacity = k > 0 ? 0.85 * (1 - k) : 0;
        });
        for (const bt of BEATS) if (lt >= bt && lt - bt < 0.05) fx.shake(0.04, 0.12);
        // ลำแสงบางลงจากฟ้า → เสาแสงยักษ์ตอนคืนชีพ
        const tk = easeOut(seg(lt, 0.8, 1.4)), tf = 1 - seg(lt, RISE, RISE + 0.3);
        thin.scale.set(0.09 * tk + 0.001, 0.09 * tk + 0.001, H); thin.material.opacity = 0.8 * tk * tf;
        const pk = easeOutBack(seg(lt, RISE - 0.05, RISE + 0.3)), pf = 1 - seg(lt, RISE + 1.2, RISE + 2.4);
        const swell = 1 + 0.7 * Math.max(0, 1 - Math.abs(lt - RISE) * 2.5);
        const rr = 0.85 * pk * swell + 0.001;
        corona.scale.set(rr * 1.7, rr * 1.7, H); pillar.scale.set(rr, rr, H); core.scale.set(rr * 0.4, rr * 0.4, H);
        corona.material.opacity = 0.4 * pf * Math.min(1, pk); pillar.material.opacity = 0.8 * pf * Math.min(1, pk); core.material.opacity = 0.95 * pf * Math.min(1, pk);
        // คืนชีพ!
        if (!risen && lt >= RISE) {
          risen = true; fx.flash(1, 0.8); fx.shake(0.2, 0.6);
          for (let i = 0; i < 450; i++) {
            const a = rand(0, TAU), sp = rand(0.2, 1.4);
            fountain.emit({ x: rand(-0.2, 0.2), y: rand(-0.2, 0.2), z: 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(3.5, 7.5), grav: -4.5,
              ttl: rand(1.2, 2.0), size: rand(0.06, 0.12), size1: 0.02, color: Math.random() < 0.45 ? gold : Math.random() < 0.6 ? white : warm });
          }
          for (let i = 0; i < 380; i++) {
            const a = rand(0, TAU), sp = rand(1.2, 4.2);
            fountain.emit({ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: rand(0.2, 0.9), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 1.8), drag: 1,
              ttl: rand(0.8, 1.4), size: rand(0.06, 0.12), size1: 0, color: Math.random() < 0.5 ? white : gold });
          }
        }
        const fk = seg(lt, RISE, RISE + 0.7);
        flash.scale.setScalar(0.6 + 4 * easeOut(fk)); flash.material.opacity = lt >= RISE ? 0.95 * (1 - fk) : 0;
        waves.forEach((m, i) => {
          const k = seg(lt, RISE + i * 0.08, RISE + 0.9 + i * 0.1);
          m.scale.setScalar(0.4 + (5.5 - i * 0.7) * easeOut(k)); m.material.opacity = k > 0 ? (0.95 - i * 0.1) * (1 - k) : 0;
        });
        // ปีกแสงยักษ์กางพรึบ แล้วขยับช้าๆ
        const ok = easeOutBack(seg(lt, RISE + 0.05, RISE + 0.6)), of = 1 - seg(lt, END - 1.0, END - 0.15);
        const flap = 0.08 * Math.sin((lt - RISE) * 3);
        for (const { w, side, layer } of wings) {
          w.children.forEach((f, i) => {
            const len = f.userData.len * (lt >= RISE ? 1 : 0);
            const ang = Math.PI / 2 * side + side * (ok * (0.15 + i * (layer ? 0.13 : 0.1)) + flap) - side * 0.9;
            f.rotation.z = ang;
            f.scale.set(Math.max(0.001, len / 2), layer ? 0.07 : 0.085, 1);
            f.position.set(Math.cos(ang) * len * 0.5 - 0.15, Math.sin(ang) * len * 0.5, 0.02 * i);
            f.material.opacity = (layer ? 0.85 : 0.7) * Math.min(1, ok) * of * (0.8 + 0.2 * Math.sin(lt * 6 + i));
          });
          w.position.z = 0.8 + layer * 0.03 + Math.sin(lt * 2.2) * 0.06;
        }
        // รัศมีเหนือหัว
        const hk = easeOut(seg(lt, RISE + 0.1, RISE + 0.6)), hf = 1 - seg(lt, END - 1.0, END - 0.15);
        halo.material.opacity = hk * hf; halo.rotation.z = lt; halo.position.z = 1.25 + Math.sin(lt * 2) * 0.05;
        haloGlow.material.opacity = 0.7 * hk * hf; haloGlow.position.z = halo.position.z - 0.01;
        // รังสีแสงหมุนบนพื้น
        rays.forEach((r, i) => {
          const a = r.userData.a + lt * 0.5, len = 2.6 + 0.5 * Math.sin(lt * 3 + i);
          r.rotation.z = a; r.scale.set(len / 2, 0.045, 1); r.position.set(Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0.012);
          r.material.opacity = 0.55 * easeOut(seg(lt, RISE, RISE + 0.4)) * (1 - seg(lt, RISE + 1.4, END - 0.2));
        });
        // ขนนกร่วงหนัก + ประกายลอยขึ้น
        if (lt > RISE && lt < END - 0.7) {
          for (let i = 0; i < 2; i++) {
            const a = rand(0, TAU), r = rand(0.2, 1.6);
            feathers.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(1.4, 2.8), vx: rand(-0.25, 0.25), vy: rand(-0.25, 0.25), vz: -rand(0.35, 0.65),
              orbit: rand(-0.8, 0.8), ttl: rand(1.4, 2.2), size: rand(0.08, 0.13), size1: 0.04, color: Math.random() < 0.75 ? white : gold, alpha: 0.95 });
          }
          for (let i = 0; i < 4; i++) {
            const a = rand(0, TAU), r = rand(0, 0.9);
            sparks.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.2), vz: rand(1.2, 2.8), orbit: 2,
              ttl: rand(0.6, 1.2), size: rand(0.04, 0.08), size1: 0, color: Math.random() < 0.5 ? gold : white });
          }
        }
      },
    };
  },

  // ชำระล้าง: น้ำใสหมุนเป็นเกลียวรอบเป้า ดูดเอาหมอกม่วงดำออกไปแล้วสลายบนฟ้า วงน้ำกระเซ็น
  // รักษาขั้นสูง (สั้น กระชับ แต่หนัก ~3.4 วิ):
  //  1) วงเวททอง-เขียว 3 ชั้นกางพรึบ แสงจากรอบทิศพุ่งเข้าหาเป้า หัวใจเต้นเร็วขึ้นเรื่อยๆ
  //  2) วงแหวนแสงพุ่งขึ้นรอบตัวรัวๆ สัญลักษณ์ + ยักษ์ก่อตัวเหนือหัว ใบไม้แสงหมุนขึ้น
  //  3) ระเบิดคู่ (ตุ้บ-ตุ้บ แบบหัวใจ): ลำแสงสวรรค์ รังสี 2 ชั้น 24 เส้น คลื่น 5+3 ชั้น ประกายทอง-เขียวมหาศาล
  //  4) สัญลักษณ์ + 18 อันกระจายพุ่งขึ้นฟ้า
  divine(fx) {
    const T = textures();
    const gold = C("#ffd65a"), light = C("#fff3c0"), white = C("#ffffff"), green = C("#7dff9a"), lime = C("#c8ff8a"), warm = C("#ffb84a");
    const R = 1.5;
    const b = healBase(fx, [gold, green], 1 / R);     // ขนาดบนพื้นเท่าเวทรักษาอื่น
    const H = Math.min(8, fx.zCap);
    const add = (m, z) => { m.position.z = z; b.tg.add(m); return m; };
    const sigA = add(plane(T.sigil, gold, 0.01, 0), 0.014);
    const sigB = add(plane(T.sigil, green, 0.01, 0), 0.015);
    const sigC = add(plane(T.sigil, white, 0.01, 0), 0.016);
    const floor = add(plane(T.disc, warm, 0.01, 0), 0.011);
    const beatRing = add(plane(T.ring, light, 0.01, 0), 0.02);
    const halos = [0, 1, 2].map((i) => add(plane(T.ring, i === 1 ? green : gold, 0.01, 0), 0.1));
    const crown = add(plane(T.glow, light, 0.01, 0), 0.8);
    const bigPlus = plusMesh(fx, 0xfff0a0, 1); bigPlus.position.z = 1.6; b.tg.add(bigPlus);
    const plusGlow = add(plane(T.glow, gold, 0.01, 0), 1.59);
    const colO = beam(gold, 0), colI = beam(white, 0);
    for (const m of [colO, colI]) { m.scale.set(0.001, 0.001, H); b.tg.add(m); }
    const rays = new THREE.Group(); rays.position.z = 0.05; b.tg.add(rays);
    const rayMeshes = Array.from({ length: 16 }, (_, i) => {
      const m = plane(T.glow, i % 2 ? light : gold, 1, 0); m.scale.set(0.001, 0.001, 1);
      const piv = new THREE.Group(); piv.rotation.z = (i / 16) * TAU; piv.add(m); rays.add(piv); return m;
    });
    const rays2 = new THREE.Group(); rays2.position.z = 0.06; b.tg.add(rays2);
    const ray2Meshes = Array.from({ length: 8 }, (_, i) => {
      const m = plane(T.glow, white, 1, 0); m.scale.set(0.001, 0.001, 1);
      const piv = new THREE.Group(); piv.rotation.z = (i / 8) * TAU + 0.2; piv.add(m); rays2.add(piv); return m;
    });
    const waves2 = [light, green, white].map((c, i) => add(plane(T.ring, c, 0.01, 0), 0.04 + i * 0.001));
    const waves = [white, gold, green, light, warm].map((c, i) => add(plane(T.ring, c, 0.01, 0), 0.03 + i * 0.001));
    const crosses = Array.from({ length: 18 }, (_, i) => {
      const c = plusMesh(fx, i % 2 ? 0xffe58a : 0x8dffaa, rand(0.14, 0.24)); b.tg.add(c);
      const a = (i / 18) * TAU + rand(-0.15, 0.15);
      return { c, a, sp: rand(0.6, 1.2), up: rand(0.6, 1.1), d: rand(0, 0.25) };
    });
    const inflow = b.own(fx.particles(1600));
    const leaves = b.own(fx.particles(1200));
    const sparks = b.own(fx.particles(1600));
    const motes = b.own(fx.particles(500));
    const T0 = b.PRE, PEAK = 1.45, END = 3.4, PEAK2 = PEAK + 0.32;
    let burst = false, burst2 = false;
    return {
      duration: T0 + END,
      update(t) {
        b.flow(t);
        const lt = t - T0; if (lt < 0) return;
        const open = easeOut(seg(lt, 0, 0.35)), close = 1 - seg(lt, PEAK + 1.1, END - 0.1);
        const charge = seg(lt, 0.3, PEAK);
        const beat = Math.pow(Math.max(0, Math.sin(lt * Math.PI * (3 + 4 * charge))), 6);   // จังหวะหัวใจ เร็วขึ้นเรื่อยๆ
        sigA.scale.setScalar(2 * R * open); sigA.rotation.z = lt * 0.45; sigA.material.opacity = (0.5 + 0.4 * charge + 0.1 * beat) * close;
        sigB.scale.setScalar(2 * R * 0.66 * open); sigB.rotation.z = -lt * 0.8; sigB.material.opacity = (0.4 + 0.45 * charge) * close;
        sigC.scale.setScalar(2 * R * 0.34 * open); sigC.rotation.z = lt * 1.5; sigC.material.opacity = (0.3 + 0.6 * charge) * close;
        floor.scale.setScalar(2 * R * 1.05 * open); floor.material.opacity = (0.22 + 0.15 * beat) * close;
        beatRing.scale.setScalar(0.4 + 2 * R * beat); beatRing.material.opacity = lt < PEAK ? 0.6 * beat * open : 0;
        // แสงไหลวนเข้าหาเป้าจากรอบทิศ
        if (lt < PEAK) {
          for (let i = 0; i < 7; i++) {
            const a = rand(0, TAU), r = rand(2.2, 3.2), sp = rand(2.8, 3.8);
            inflow.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.05, 0.9), vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, vz: rand(0, 0.4), orbit: 1.6,
              ttl: r / sp * 0.9, size: rand(0.05, 0.09), size1: 0.02, color: Math.random() < 0.55 ? gold : Math.random() < 0.6 ? light : green });
          }
        }
        // วงแหวนแสงลอยขึ้นรอบตัวพร้อมหดเข้า (วนซ้ำ)
        halos.forEach((m, i) => {
          const ph = ((lt * 1.7 + i / 3) % 1);
          const on = lt > 0.25 && lt < PEAK + 0.05 ? 1 : 0;
          m.position.z = 0.1 + ph * 2.4; m.scale.setScalar((1.25 - 0.75 * ph) * open); m.rotation.z = lt * (i % 2 ? -1.5 : 1.5);
          m.material.opacity = on * 0.85 * Math.sin(ph * Math.PI);
        });
        // สัญลักษณ์ + ยักษ์เหนือหัว
        const pk = easeOut(seg(lt, 0.35, 0.95)), pf = 1 - seg(lt, PEAK2, PEAK2 + 0.35);
        const ps = (0.55 + 0.25 * charge + 0.12 * beat) * pk;
        bigPlus.scale.setScalar(Math.max(0.001, ps)); bigPlus.position.z = 1.4 + 0.3 * pk + 0.05 * Math.sin(lt * 3);
        bigPlus.userData.mat.opacity = 0.95 * pk * pf;
        plusGlow.position.z = bigPlus.position.z - 0.01; plusGlow.scale.setScalar(0.9 * ps * (1 + 0.3 * beat)); plusGlow.material.opacity = 0.6 * pk * pf;
        // ใบไม้แสงหมุนขึ้น
        if (lt > 0.2 && lt < PEAK) {
          for (let i = 0; i < 5; i++) {
            const a = rand(0, TAU), r = rand(0.3, 1.1);
            leaves.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.03, vz: rand(0.9, 1.7), orbit: rand(2.5, 3.5),
              vx: -Math.cos(a) * 0.15, vy: -Math.sin(a) * 0.15, ttl: rand(0.9, 1.4), size: rand(0.06, 0.11), size1: 0.01, color: Math.random() < 0.5 ? green : Math.random() < 0.5 ? lime : gold });
          }
        }
        // ลำแสง: บางตอนชาร์จ แล้วหนามากตอนจุดสูงสุด
        const ck = seg(lt, 0.25, PEAK), cf = 1 - seg(lt, PEAK2 + 0.3, PEAK2 + 1.2);
        const swell = 1 + 0.7 * Math.max(Math.max(0, 1 - Math.abs(lt - PEAK) * 3), 0.8 * Math.max(0, 1 - Math.abs(lt - PEAK2) * 3));
        const rad = (0.12 + 0.35 * ck) * (lt >= PEAK - 0.15 ? swell : 1);
        colO.scale.set(rad, rad, H); colI.scale.set(rad * 0.42, rad * 0.42, H);
        colO.material.opacity = (0.3 + 0.35 * ck) * cf * open; colI.material.opacity = (0.5 + 0.45 * ck) * cf * open;
        crown.scale.setScalar((0.7 + 1.8 * ck) * (lt >= PEAK ? swell : 1)); crown.material.opacity = (0.25 + 0.4 * ck) * cf * open;
        // จุดสูงสุด
        if (!burst && lt >= PEAK) {
          burst = true; fx.flash(0.36, 0.45); fx.shake(0.056, 0.35);
          for (let i = 0; i < 208; i++) {
            const a = rand(0, TAU), sp = rand(1, 4);
            sparks.emit({ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: rand(0.2, 1.4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.2, 2.2), drag: 0.9,
              ttl: rand(0.8, 1.5), size: rand(0.06, 0.13), size1: 0, color: Math.random() < 0.45 ? gold : Math.random() < 0.5 ? light : Math.random() < 0.6 ? green : white });
          }
          for (let i = 0; i < 104; i++) {
            const a = rand(0, TAU), sp = rand(0.1, 0.6);
            sparks.emit({ x: rand(-0.2, 0.2), y: rand(-0.2, 0.2), z: 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(3.5, 6.5), drag: 0.4,
              ttl: rand(0.9, 1.5), size: rand(0.07, 0.12), size1: 0, color: Math.random() < 0.6 ? light : gold });
          }
        }
        // ระเบิดลูกที่ 2 (จังหวะหัวใจ ตุ้บ-ตุ้บ)
        if (!burst2 && lt >= PEAK2) {
          burst2 = true; fx.flash(0.41, 0.55); fx.shake(0.072, 0.4);
          for (let i = 0; i < 168; i++) {
            const a = rand(0, TAU), sp = rand(2, 5);
            sparks.emit({ x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.4, z: rand(0.1, 0.6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.4, 1.6), drag: 1.3,
              ttl: rand(0.6, 1.1), size: rand(0.07, 0.14), size1: 0, color: Math.random() < 0.5 ? white : Math.random() < 0.5 ? gold : lime });
          }
        }
        // รังสีแสงแผ่ออก หมุนช้าๆ
        const rk = easeOut(seg(lt, PEAK - 0.05, PEAK + 0.25)), rf = 1 - seg(lt, PEAK2 + 0.3, PEAK2 + 1.2);
        rays.rotation.z = lt * 0.9; rays2.rotation.z = -lt * 1.3;
        rayMeshes.forEach((m, i) => {
          const len = (i % 2 ? 2.6 : 3.6) * rk;
          m.scale.set(Math.max(0.001, len / 2), 0.07, 1); m.position.x = len / 2; m.material.opacity = 0.4 * rk * rf;
        });
        const r2 = easeOut(seg(lt, PEAK2 - 0.05, PEAK2 + 0.25));
        ray2Meshes.forEach((m) => { const len = 4.2 * r2; m.scale.set(Math.max(0.001, len / 2), 0.05, 1); m.position.x = len / 2; m.material.opacity = 0.4 * r2 * rf; });
        waves.forEach((m, i) => {
          const k = seg(lt, PEAK + i * 0.07, PEAK + 0.8 + i * 0.1);
          m.scale.setScalar(0.4 + (3.60 - i * 0.48) * easeOut(k)); m.material.opacity = k > 0 ? (0.95 - i * 0.12) * (1 - k) : 0;
        });
        waves2.forEach((m, i) => {
          const k = seg(lt, PEAK2 + i * 0.06, PEAK2 + 0.7 + i * 0.08);
          m.scale.setScalar(0.4 + (3.00 - i * 0.36) * easeOut(k)); m.material.opacity = k > 0 ? 0.9 * (1 - k) : 0;
        });
        // สัญลักษณ์ + เล็กกระจายลอยขึ้น
        for (const c of crosses) {
          const k = seg(lt, PEAK2 + c.d * 0.5, PEAK2 + c.d * 0.5 + 1.3);
          const r = 0.3 + c.sp * 2.4 * easeOut(k);
          c.c.position.set(Math.cos(c.a) * r, Math.sin(c.a) * r, 0.4 + c.up * 2.4 * k);
          c.c.userData.mat.opacity = k > 0 ? 0.95 * Math.min(1, k * 8) * (1 - seg(k, 0.6, 1)) : 0;
        }
        // ประกายลอยค้าง
        if (lt > PEAK && lt < END - 0.5) {
          for (let i = 0; i < 1; i++) {
            const a = rand(0, TAU), r = rand(0.1, 1.4);
            motes.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.05, 0.5), vz: rand(0.4, 0.9), orbit: 1.4, ttl: rand(1, 1.6), size: rand(0.04, 0.08), size1: 0, color: Math.random() < 0.5 ? gold : green });
          }
        }
      },
    };
  },

  // ชำระล้าง (ฉบับอลังการ):
  //  1) วงเวทศักดิ์สิทธิ์ 3 ชั้นกางออกกว้าง พื้นเป็นระลอกน้ำ วงแสงสวรรค์เปิดอยู่เหนือหัว
  //  2) เสาน้ำ 6 ต้นพุ่งขึ้นรอบวงทีละต้น ส่งสายน้ำแสงไหลวนเข้าหาตัวเป้า แสงโปรยลงจากวงสวรรค์
  //  3) ลำแสงยักษ์กระแทกลงจากฟ้า → ระเบิดชำระ: แสงวาบ จอสั่น คลื่น 4 ชั้น + วงรุ้ง น้ำพุยักษ์ หยดน้ำฝนกลับลงมา
  //  4) ขนนกแสงร่วงโปรย ประกายบริสุทธิ์ลอยค้าง วงรุ้งจางช้าๆ
  cleanse(fx) {
    const T = textures();
    const aqua = C("#6fe6ff"), white = C("#ffffff"), pale = C("#d2f8ff"), gold = C("#fff0b0"), deep = C("#2aa8e0"), sky = C("#9fd8ff");
    const RING = 1.35;                                  // รัศมีวงเสาน้ำ
    const b = healBase(fx, [aqua, white], 1 / (RING * 1.15));   // วงเวทนอกสุด = รัศมี 1 ช่อง เท่าเวทรักษาอื่น
    const H = Math.min(8, fx.zCap);
    const add = (m, z) => { m.position.z = z; b.tg.add(m); return m; };
    const sigA = add(plane(T.sigil, aqua, 0.01, 0), 0.014);
    const sigB = add(plane(T.sigil, white, 0.01, 0), 0.015);
    const sigC = add(plane(T.sigil, gold, 0.01, 0), 0.016);
    const pool = add(plane(T.disc, deep, 0.01, 0), 0.011);
    const ripples = Array.from({ length: 4 }, () => add(plane(T.ring, pale, 0.01, 0), 0.018));
    const heaven = add(plane(T.ring, gold, 0.01, 0), Math.min(H * 0.8, 4));
    const heavenGlow = add(plane(T.glow, C("#fff6d8"), 0.01, 0), Math.min(H * 0.8, 4) + 0.01);
    const halo = add(plane(T.glow, pale, 0.01, 0), 0.7);
    const mainO = beam(aqua, 0), mainI = beam(white, 0);
    for (const m of [mainO, mainI]) { m.scale.set(0.001, 0.001, H); b.tg.add(m); }
    const pillars = Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * TAU + 0.26, x = Math.cos(a) * RING, y = Math.sin(a) * RING;
      const m = beam(aqua, 0); m.scale.set(0.001, 0.001, 0.001); m.position.set(x, y, 0); b.tg.add(m);
      return { a, x, y, m, t0: 0.45 + k * 0.17 };
    });
    const waves = [aqua, white, gold, sky].map((c, i) => add(plane(T.ring, c, 0.01, 0), 0.02 + i * 0.001));
    const rainbow = ["#ff6b6b", "#ffb347", "#fff275", "#7dff9a", "#6fd3ff", "#b28dff"].map((h, i) => add(plane(T.ring, C(h), 0.01, 0), 0.03 + i * 0.001));
    const jets = b.own(fx.particles(1600));
    const streams = b.own(fx.particles(1400));
    const light = b.own(fx.particles(500));
    const drops = b.own(fx.particles(900));
    const feathers = b.own(fx.particles(260));
    const motes = b.own(fx.particles(500));
    const T0 = b.PRE, SLAM = 2.5, END = 5.4;
    let burst = false;
    return {
      duration: T0 + END,
      update(t) {
        b.flow(t);
        const lt = t - T0; if (lt < 0) return;
        const open = easeOut(seg(lt, 0, 0.7)), close = 1 - seg(lt, SLAM + 1.4, END - 0.3);
        const charge = seg(lt, 0.7, SLAM);
        // วงเวท 3 ชั้น
        sigA.scale.setScalar(2 * RING * 1.15 * open); sigA.rotation.z = lt * 0.5;
        sigA.material.opacity = (0.5 + 0.4 * charge) * close;
        sigB.scale.setScalar(2 * RING * 0.72 * open); sigB.rotation.z = -lt * 0.9;
        sigB.material.opacity = (0.4 + 0.45 * charge) * close;
        sigC.scale.setScalar(2 * RING * 0.38 * open); sigC.rotation.z = lt * 1.6;
        sigC.material.opacity = (0.3 + 0.6 * charge) * close;
        pool.scale.setScalar(2 * RING * 1.1 * open); pool.material.opacity = (0.28 + 0.08 * Math.sin(lt * 6)) * close;
        // ระลอกน้ำบนพื้นเป็นจังหวะ
        ripples.forEach((m, i) => {
          const ph = ((lt + i * 0.35) % 1.4) / 1.4;
          m.scale.setScalar(0.2 + 2 * RING * 1.2 * ph); m.material.opacity = lt < SLAM ? 0.45 * (1 - ph) * open : 0;
        });
        // วงแสงสวรรค์เหนือหัว
        const hk = easeOut(seg(lt, 0.2, 1.0)), hf = 1 - seg(lt, SLAM, SLAM + 0.5);
        heaven.scale.setScalar(1.8 * hk); heaven.rotation.z = -lt * 0.7; heaven.material.opacity = 0.5 * hk * hf;
        heavenGlow.scale.setScalar(2.8 * hk * (1 + 0.15 * Math.sin(lt * 5))); heavenGlow.material.opacity = 0.45 * hk * hf;
        // เสาน้ำ 6 ต้นพุ่งขึ้นทีละต้น
        for (const p of pillars) {
          const k = easeOut(seg(lt, p.t0, p.t0 + 0.35)), f = 1 - seg(lt, SLAM - 0.1, SLAM + 0.25);
          p.m.scale.set(Math.max(0.001, 0.17 * k), Math.max(0.001, 0.17 * k), Math.max(0.001, Math.min(H, 3.2) * k));
          p.m.material.opacity = 0.7 * k * f;
          if (k > 0 && lt < SLAM) {
            for (let i = 0; i < 3; i++) {
              jets.emit({ x: p.x + rand(-0.08, 0.08), y: p.y + rand(-0.08, 0.08), z: 0.02, vx: rand(-0.15, 0.15), vy: rand(-0.15, 0.15), vz: rand(2.8, 4.2),
                grav: -2, ttl: rand(0.6, 0.95), size: rand(0.07, 0.13), size1: 0.02, color: Math.random() < 0.55 ? aqua : Math.random() < 0.6 ? white : pale });
            }
            // สายน้ำแสงไหลวนจากยอดเสาเข้าหาเป้า
            if (lt > p.t0 + 0.3) {
              for (let i = 0; i < 2; i++) {
                const z = rand(0.8, 2.2), sp = rand(1.1, 1.7);
                streams.emit({ x: p.x, y: p.y, z, vx: -p.x * sp * 0.6, vy: -p.y * sp * 0.6, vz: -z * 0.35, orbit: 1.8,
                  ttl: rand(0.8, 1.1), size: rand(0.05, 0.09), size1: 0.01, color: Math.random() < 0.5 ? pale : aqua });
              }
            }
          }
        }
        // แสงโปรยลงจากวงสวรรค์
        if (lt > 0.6 && lt < SLAM) {
          for (let i = 0; i < 2; i++) {
            const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 1.1;
            light.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: Math.min(H * 0.8, 4), vz: -rand(2, 3.2), ttl: rand(0.9, 1.4), size: rand(0.04, 0.07), size1: 0.02, color: Math.random() < 0.5 ? gold : white });
          }
        }
        // ลำแสงยักษ์กระแทกลงจากฟ้า
        const mk = easeOut(seg(lt, SLAM - 0.2, SLAM)), mf = 1 - seg(lt, SLAM + 0.5, SLAM + 1.6);
        const swell = 1 + 0.35 * Math.max(0, 1 - Math.abs(lt - SLAM) * 3);
        const rad = 0.75 * mk * swell;
        mainO.scale.set(Math.max(0.001, rad), Math.max(0.001, rad), H); mainI.scale.set(Math.max(0.001, rad * 0.45), Math.max(0.001, rad * 0.45), H);
        mainO.material.opacity = 0.6 * mk * mf; mainI.material.opacity = 0.95 * mk * mf;
        halo.scale.setScalar((0.6 + 3.2 * mk * swell) * (lt < SLAM - 0.2 ? 0.6 + 0.4 * charge : 1));
        halo.material.opacity = (lt < SLAM - 0.2 ? 0.25 * charge : 0.7 * mf) * close;
        // ระเบิดชำระ
        if (!burst && lt >= SLAM) {
          burst = true; fx.flash(0.34, 0.6); fx.shake(0.056, 0.45);
          for (let i = 0; i < 128; i++) {   // หยดน้ำกระจายรอบทิศ
            const a = rand(0, TAU), sp = rand(1, 3.6);
            drops.emit({ x: Math.cos(a) * 0.35, y: Math.sin(a) * 0.35, z: rand(0.2, 0.7), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1, 3), grav: -7,
              ttl: rand(0.7, 1.3), size: rand(0.05, 0.1), size1: 0.015, color: Math.random() < 0.5 ? aqua : Math.random() < 0.6 ? white : gold });
          }
          for (let i = 0; i < 104; i++) {   // น้ำพุยักษ์พุ่งกลาง แล้วตกกลับลงมาเป็นฝน
            const a = rand(0, TAU), sp = rand(0.2, 1.1);
            drops.emit({ x: rand(-0.15, 0.15), y: rand(-0.15, 0.15), z: 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(4.5, 7), grav: -6,
              ttl: rand(1.3, 2.0), size: rand(0.06, 0.11), size1: 0.02, color: Math.random() < 0.6 ? pale : white });
          }
          for (let i = 0; i < 48; i++) {   // ประกายทองระเบิดออก
            const a = rand(0, TAU), sp = rand(0.8, 2.2);
            motes.emit({ x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, z: rand(0.3, 1.5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 1.6), drag: 1.1,
              ttl: rand(0.9, 1.6), size: rand(0.07, 0.13), size1: 0, color: Math.random() < 0.5 ? gold : white });
          }
        }
        waves.forEach((m, i) => {
          const k = seg(lt, SLAM + i * 0.1, SLAM + 1.0 + i * 0.12);
          m.scale.setScalar(0.4 + (3.12 - i * 0.42) * easeOut(k)); m.material.opacity = k > 0 ? (0.95 - i * 0.12) * (1 - k) : 0;
        });
        // วงรุ้งขยายออกแล้วค้างจางช้าๆ
        const rk = easeOut(seg(lt, SLAM + 0.15, SLAM + 1.3)), rf = 1 - seg(lt, SLAM + 1.6, END);
        rainbow.forEach((m, i) => { m.scale.setScalar((1.6 + i * 0.07) * rk); m.material.opacity = 0.35 * rk * rf; m.rotation.z = lt * 0.2; });
        // ขนนกแสงร่วงโปรย + ประกายลอยค้าง
        if (lt > SLAM && lt < END - 0.8) {
          if (Math.random() < 0.8) {
            const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 1.6;
            feathers.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(1.8, 3), vx: rand(-0.25, 0.25), vy: rand(-0.25, 0.25), vz: -rand(0.35, 0.6), orbit: rand(-0.6, 0.6),
              ttl: rand(1.6, 2.4), size: rand(0.08, 0.13), size1: 0.04, color: Math.random() < 0.7 ? white : gold });
          }
          if (Math.random() < 0.9) {
            const a = rand(0, TAU), r = rand(0.1, 1.2);
            motes.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.05, 0.4), vz: rand(0.3, 0.7), orbit: 1.2, ttl: rand(1, 1.6), size: rand(0.04, 0.08), size1: 0, color: Math.random() < 0.5 ? pale : gold });
          }
        }
      },
    };
  },
};
Object.assign(SPELL_FX, HEAL_FX);



// ===============================================================
//  พื้นที่ค้าง (Area FX): รัศมี 1 = ขอบวง · เล่นวนไม่หยุดจนกว่าจะ release() แล้วจางหาย 0.9 วิ
// ===============================================================
function zoneLife(fx) {
  const E = () => (fx.endAt != null ? fx.endAt : fx.persist ? Infinity : 6);
  return {
    E,
    on: (t) => t < E(),                                   // ยังปล่อยอนุภาคอยู่ไหม
    fade: (t) => seg(t, 0, 0.6) * (1 - seg(t, E(), E() + 0.9)),   // จางเข้า-ออก
    duration: () => E() + 1.2,
    // ให้อนุภาคทั้งหมดของโซนจางตามไปด้วย (ไม่หายวับตอนลบ)
    fadeParts: (t, ...ps) => { const f = seg(t, 0, 0.6) * (1 - seg(t, E(), E() + 0.9)); for (const p of ps) p.mat.uniforms.uFade.value = f; },
  };
}
const nEmit = (base, dens) => { const v = base * dens; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); };
const inDisc = (r = 1) => { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r; return [Math.cos(a) * d, Math.sin(a) * d]; };

// รูปทรงพื้นที่: วงกลม (รัศมี 1) หรือบล็อกช่องสี่เหลี่ยม (แต่ละช่องกว้าง 0.5 หน่วย = 1 ช่อง grid)
function makeArea(fx) {
  const T = textures();
  // สี่เหลี่ยมผืนเดียว: กว้าง w สูง h (หน่วยเดียวกับ cells: 0.5 = 1 ช่อง) จุดกลางที่ 0,0
  if (fx.area && fx.area.kind === "rect" && fx.area.w > 0 && fx.area.h > 0) {
    const W = fx.area.w, Hh = fx.area.h, hw = W / 2, hh = Hh / 2;
    const per = 2 * (W + Hh);
    return {
      cells: true,
      sample: (m = 1) => { const k = Math.min(1, m + 0.05); return [rand(-hw, hw) * k, rand(-hh, hh) * k]; },
      edge: () => {
        let d = Math.random() * per;
        if (d < W) return [-hw + d, -hh]; d -= W;
        if (d < Hh) return [hw, -hh + d]; d -= Hh;
        if (d < W) return [hw - d, hh]; d -= W;
        return [-hw, hh - d];
      },
      ground(tex, color, size, blending) {
        const mat = flatMat(T.square, color, 0, blending || THREE.AdditiveBlending);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.02, Hh * 1.02), mat);
        fx.root.add(m);
        return m;
      },
      rim(color) {
        const g = new THREE.Group(); fx.root.add(g);
        const mat = flatMat(T.glow, color, 0);
        for (const [x, y, sx, sy] of [[0, -hh, W * 1.06, 0.07], [0, hh, W * 1.06, 0.07], [-hw, 0, 0.07, Hh * 1.06], [hw, 0, 0.07, Hh * 1.06]]) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
          m.position.set(x, y, 0.01); m.scale.set(sx, sy, 1); g.add(m);
        }
        g.material = mat;
        return g;
      },
      rings: false,
      fit: Math.min(W, Hh) / 2,   // รัศมีวงใหญ่สุดที่ใส่ในสี่เหลี่ยมได้
      anchors: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], [0, -hh], [hw, 0], [0, hh], [-hw, 0]],
      count: Math.max(1, Math.round((W * Hh) / 0.25)),
      dens: Math.max(0.25, Math.min(3, (W * Hh) / (12 * 0.25))),
    };
  }
  const cellsIn = fx.area && fx.area.kind === "cells" && Array.isArray(fx.area.cells) ? fx.area.cells : null;
  if (!cellsIn) {
    return {
      cells: false,
      sample: (m = 1) => inDisc(m),
      edge: () => { const a = rand(0, TAU), r = rand(0.9, 1.02); return [Math.cos(a) * r, Math.sin(a) * r]; },
      ground(tex, color, size, blending) { const m = fx.add(plane(tex, color, size, 0, blending)); return m; },
      rim(color) { const m = fx.add(plane(T.ring, color, 1.02, 0)); return m; },
      rings: true,
      fit: 1,
      anchors: Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; return [Math.cos(a) * 0.88, Math.sin(a) * 0.88]; }),
      dens: 1,
    };
  }
  const H = 0.25;
  const cells = cellsIn.map(([x, y]) => [x, y]);
  const key = (x, y) => `${Math.round(x / (2 * H))},${Math.round(y / (2 * H))}`;
  const has = new Set(cells.map(([x, y]) => key(x, y)));
  const edges = [];   // ขอบนอกของกลุ่มช่อง: [x1,y1,x2,y2]
  for (const [x, y] of cells) {
    if (!has.has(key(x + 2 * H, y))) edges.push([x + H, y - H, x + H, y + H]);
    if (!has.has(key(x - 2 * H, y))) edges.push([x - H, y - H, x - H, y + H]);
    if (!has.has(key(x, y + 2 * H))) edges.push([x - H, y + H, x + H, y + H]);
    if (!has.has(key(x, y - 2 * H))) edges.push([x - H, y - H, x + H, y - H]);
  }
  const pick = () => cells[(Math.random() * cells.length) | 0];
  return {
    cells: true,
    sample: (m = 1) => { const [x, y] = pick(); return [x + rand(-H, H) * Math.min(1, m + 0.05), y + rand(-H, H) * Math.min(1, m + 0.05)]; },
    edge: () => { const [x1, y1, x2, y2] = edges[(Math.random() * edges.length) | 0] || [0, 0, 0, 0]; const k = Math.random(); return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k]; },
    // พื้นทั้งกลุ่มช่อง: ทุกช่องใช้วัสดุเดียวกัน → ตั้งค่าความทึบที่เดียว
    ground(tex, color, size, blending) {
      const g = new THREE.Group(); fx.root.add(g);
      const mat = flatMat(T.square, color, 0, blending || THREE.AdditiveBlending);
      const geo = new THREE.PlaneGeometry(2 * H * 1.04, 2 * H * 1.04);
      for (const [x, y] of cells) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); g.add(m); }
      g.material = mat;   // ให้โค้ดเดิมใช้ .material.opacity ได้เหมือนแผ่นเดียว
      return g;
    },
    rim(color) {
      const g = new THREE.Group(); fx.root.add(g);
      const mat = flatMat(T.glow, color, 0);
      for (const [x1, y1, x2, y2] of edges) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.01);
        m.scale.set(x1 === x2 ? 0.07 : 2 * H * 1.15, x1 === x2 ? 2 * H * 1.15 : 0.07, 1);
        g.add(m);
      }
      g.material = mat;
      return g;
    },
    rings: false,
    fit: 0,
    anchors: (() => { const n = Math.min(8, Math.max(2, Math.round(edges.length / 3))); const out = []; for (let i = 0; i < n; i++) { const e = edges[Math.floor((i / n) * edges.length)] || [0, 0, 0, 0]; out.push([(e[0] + e[2]) / 2, (e[1] + e[3]) / 2]); } return out; })(),
    count: cells.length,
    // ความหนาแน่นของอนุภาคตามจำนวนช่อง (วงกลม 10 ฟุต ≈ 12 ช่อง)
    dens: Math.max(0.25, Math.min(3, cells.length / 12)),
  };
}

// สีไฟที่ผู้เล่นเลือก (hex) → โทนร้อน/กลาง/ลึก · ไม่ได้เลือก = ใช้ค่าเดิม
function firePalette(tint, base) {
  if (!tint || !/^#[0-9a-f]{6}$/i.test(tint)) return base;
  const mid = new THREE.Color(tint);
  const hot = mid.clone().lerp(new THREE.Color("#ffffff"), 0.55);
  const deep = mid.clone().multiplyScalar(0.62);
  const glow = mid.clone().multiplyScalar(0.85);
  const ash = mid.clone().multiplyScalar(0.08);
  return { hot, mid, deep, glow, ash };
}

const AREA_FX = {
  // พื้นที่ไฟไหม้: พื้นไหม้เกรียม ถ่านแดงเต้นเป็นจังหวะ เปลวไฟลุกทั่วพื้นที่ ขอบไฟหนา ควันดำลอย ประกายไฟ
  zone_fire(fx) {
    // ไฟนรกลุกโชน: พื้นถ่านแดงเดือด เปลวไฟสูงท่วมหัวหนาแน่น ลิ้นไฟยักษ์พุ่งสูง ไฟปะทุบ่อย
    // ควันดำทะมึนพวยพุ่งสูง ถ่านไฟหมุนวนขึ้นฟ้า ประกายแตกปะทุ ขอบไฟโหมกระพือ
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const P = firePalette(fx.tint, { hot: C("#ffd36b"), mid: C("#ff7a1a"), deep: C("#e8340f"), glow: C("#ff4a10"), ash: C("#1a0d06") });
    const yellow = P.hot, orange = P.mid, red = P.deep, blood = P.deep.clone().multiplyScalar(0.55), smokeC = C("#120c0a");
    const scorch = A.ground(T.disc, P.ash, 1.05, THREE.NormalBlending); scorch.position.z = 0.004;
    const embers = A.ground(T.disc, P.glow, 0.95); embers.position.z = 0.008;
    const rim = A.rim(orange);
    const flames = fx.particles(2200), edge = fx.particles(900), sparks = fx.particles(500), tongues = fx.particles(1600), flares = fx.particles(900), swirl = fx.particles(500);
    const smoke = fx.particles(420, { tex: T.smoke, blending: THREE.NormalBlending });
    const k = A.cells ? 0.6 : 1;   // บล็อกเล็กกว่า → ขนาดอนุภาคเล็กลง
    const H = Math.min(4, fx.zCap);
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t); z.fadeParts(t, flames, edge, sparks, smoke, tongues, flares, swirl);
        // พื้นถ่านเดือด: เต้นแรงไม่สม่ำเสมอ
        const roar = 0.5 + 0.5 * Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1);
        scorch.material.opacity = 0.7 * f;
        embers.material.opacity = (0.4 + 0.12 * Math.sin(t * 7) + 0.08 * Math.sin(t * 17) + 0.1 * roar) * f;
        rim.material.opacity = (0.6 + 0.2 * Math.sin(t * 11)) * f;
        if (!z.on(t)) return;
        const sway = Math.sin(t * 1.7) * 0.12 + Math.sin(t * 4.3) * 0.04;
        // พื้นไฟหนาแน่น
        for (let i = 0, n = nEmit(9, A.dens); i < n; i++) {
          const [x, y] = A.sample(0.95);
          flames.emit({ x, y, z: 0.02, vx: rand(-0.08, 0.08) + sway * 0.5, vy: rand(-0.08, 0.08), vz: rand(0.6, 1.3), ttl: rand(0.5, 1.0),
            size: rand(0.13, 0.24) * k, size1: 0.02, color: Math.random() < 0.3 ? yellow : Math.random() < 0.6 ? orange : red });
        }
        // ลิ้นไฟยักษ์สูงท่วมหัว (เต้นแรงขึ้นเป็นระลอก)
        for (let i = 0, n = nEmit(5 + 3 * roar, A.dens); i < n; i++) {
          const [x, y] = A.sample(0.85);
          const tall = Math.random() < 0.3 ? rand(2.8, 3.8) : rand(1.8, 2.8);
          tongues.emit({ x, y, z: 0.02, vx: rand(-0.06, 0.06) + sway, vy: rand(-0.06, 0.06), vz: tall * Math.min(1, H / 3), ttl: rand(0.55, 0.95),
            size: rand(0.22, 0.38) * k, size1: 0.03, color: Math.random() < 0.3 ? yellow : Math.random() < 0.65 ? orange : Math.random() < 0.8 ? red : blood });
        }
        // ไฟปะทุบ่อยและสูงมาก
        if (Math.random() < 0.14 * A.dens) {
          const [fx0, fy0] = A.sample(0.8);
          for (let i = 0; i < 40; i++) {
            flares.emit({ x: fx0 + rand(-0.08, 0.08), y: fy0 + rand(-0.08, 0.08), z: 0.02, vx: rand(-0.2, 0.2) + sway, vy: rand(-0.2, 0.2), vz: rand(3, 4.6) * Math.min(1, H / 3), ttl: rand(0.45, 0.8),
              size: rand(0.22, 0.4) * k, size1: 0.03, color: Math.random() < 0.45 ? yellow : orange });
          }
          for (let i = 0; i < 12; i++) sparks.emit({ x: fx0, y: fy0, z: 0.2, vx: rand(-0.8, 0.8), vy: rand(-0.8, 0.8), vz: rand(1.5, 3), drag: 0.5, ttl: rand(0.6, 1.2), size: 0.04, size1: 0, color: yellow });
        }
        // ขอบไฟโหมกระพือ
        for (let i = 0, n = nEmit(7, A.dens); i < n; i++) {
          const [x, y] = A.edge();
          edge.emit({ x, y, z: 0.02, vx: sway * 0.6, vz: rand(0.8, 1.6), ttl: rand(0.4, 0.8), size: rand(0.15, 0.27) * k, size1: 0.03, color: Math.random() < 0.5 ? orange : Math.random() < 0.6 ? yellow : red });
        }
        // ถ่านไฟหมุนวนขึ้นฟ้า
        if (Math.random() < 0.9 * A.dens) { const [x, y] = A.sample(0.8); swirl.emit({ x, y, z: 0.3, vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.1), vz: rand(0.9, 1.6), orbit: rand(1.2, 2.4), ttl: rand(1.4, 2.2), size: rand(0.03, 0.055), size1: 0, color: Math.random() < 0.6 ? yellow : orange }); }
        // ประกายแตกปะทุ
        if (Math.random() < 0.8) { const [x, y] = A.sample(0.9); sparks.emit({ x, y, z: 0.1, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(1, 2), drag: 0.6, ttl: rand(0.6, 1.1), size: 0.035, size1: 0, color: yellow }); }
        // ควันดำทะมึนพวยพุ่งสูง
        if (Math.random() < 0.55 * Math.max(0.5, A.dens)) {
          const [x, y] = A.sample(0.75);
          smoke.emit({ x, y, z: 0.9, vx: rand(-0.06, 0.06) + sway * 0.4, vy: rand(-0.06, 0.06), vz: rand(0.4, 0.7), ttl: rand(2, 3), size: 0.4 * k, size1: 1.2 * k, color: smokeC, alpha: 0.5 });
        }
      },
    };
  },

  // ไฟพิธีกรรม: วงเวทหมุนช้าๆ บนพื้น เสาไฟสูงรอบขอบ เปลวไฟกลางพุ่งหมุนวน อักษรประกายลอยขึ้น
  zone_ritual(fx) {
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const P = firePalette(fx.tint, { hot: C("#fff0b0"), mid: C("#ffb020"), deep: C("#ff5a10"), glow: C("#ff8a1a"), ash: C("#160b04") });
    const scorch = A.ground(T.disc, P.ash, 1.05, THREE.NormalBlending); scorch.position.z = 0.004;
    const glowFloor = A.ground(T.disc, P.glow, 0.95); glowFloor.position.z = 0.007;
    const fit = A.fit || 0;
    const sig = fit > 0 ? fx.add(plane(T.sigil, P.mid, 2 * fit * 0.94, 0)) : null;
    const sig2 = fit > 0 ? fx.add(plane(T.sigil, P.hot, 2 * fit * 0.62, 0)) : null;
    if (sig) sig.position.z = 0.012; if (sig2) sig2.position.z = 0.013;
    const rim = A.rim(P.mid);
    const pillars = fx.particles(1100), core = fx.particles(700), runes = fx.particles(260), sparks = fx.particles(260);
    const smoke = fx.particles(140, { tex: T.smoke, blending: THREE.NormalBlending });
    const k = A.cells ? 0.65 : 1, smokeC = C("#2a1e18");
    const anchors = A.anchors && A.anchors.length ? A.anchors : [[0, 0]];
    const coreR = fit > 0 ? fit * 0.22 : 0;
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t); z.fadeParts(t, pillars, core, runes, sparks, smoke);
        const beat = 0.5 + 0.5 * Math.sin(t * 3.2);
        scorch.material.opacity = 0.55 * f;
        glowFloor.material.opacity = (0.22 + 0.1 * beat) * f;
        rim.material.opacity = (0.5 + 0.2 * beat) * f;
        if (sig) { sig.rotation.z = t * 0.25; sig.material.opacity = (0.55 + 0.3 * beat) * f; }
        if (sig2) { sig2.rotation.z = -t * 0.4; sig2.material.opacity = (0.35 + 0.25 * (1 - beat)) * f; }
        if (!z.on(t)) return;
        // เสาไฟรอบขอบ
        for (const [ax, ay] of anchors) {
          for (let i = 0, n = nEmit(1.6, 1); i < n; i++) {
            pillars.emit({ x: ax + rand(-0.04, 0.04) * k, y: ay + rand(-0.04, 0.04) * k, z: 0.02, vx: rand(-0.03, 0.03), vy: rand(-0.03, 0.03), vz: rand(1.0, 1.7) * k,
              ttl: rand(0.45, 0.8), size: rand(0.12, 0.2) * k, size1: 0.02, color: Math.random() < 0.35 ? P.hot : Math.random() < 0.7 ? P.mid : P.deep });
          }
        }
        // เปลวไฟกลาง หมุนวนขึ้น
        if (coreR > 0) {
          for (let i = 0; i < 5; i++) {
            const a = rand(0, TAU), r = Math.sqrt(Math.random()) * coreR;
            core.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.03, vz: rand(1.4, 2.4) * Math.max(0.6, fit), orbit: 2.2, ttl: rand(0.5, 0.9),
              size: rand(0.16, 0.28) * Math.max(0.6, fit), size1: 0.03, color: Math.random() < 0.45 ? P.hot : P.mid });
          }
        } else {
          for (let i = 0, n = nEmit(4, A.dens); i < n; i++) {
            const [x, y] = A.sample(0.8);
            core.emit({ x, y, z: 0.02, vz: rand(0.5, 1.0), ttl: rand(0.4, 0.8), size: rand(0.1, 0.18) * k, size1: 0.02, color: Math.random() < 0.4 ? P.hot : P.mid });
          }
        }
        // ประกายอักษรรูนลอยขึ้นช้าๆ จากวงเวท
        if (Math.random() < 0.6) {
          let x, y;
          if (fit > 0) { const a = rand(0, TAU), r = fit * rand(0.74, 0.86); x = Math.cos(a) * r; y = Math.sin(a) * r; } else [x, y] = A.edge();
          runes.emit({ x, y, z: 0.05, vz: rand(0.25, 0.5), orbit: fit > 0 ? 0.5 : 0, ttl: rand(1.4, 2.2), size: 0.06 * k, size1: 0.0, color: P.hot });
        }
        if (Math.random() < 0.5) { const [x, y] = A.sample(0.9); sparks.emit({ x, y, z: 0.15, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0.9, 1.7), drag: 0.6, ttl: rand(0.6, 1.1), size: 0.035, size1: 0, color: P.hot }); }
        if (Math.random() < 0.18) { const [x, y] = A.sample(0.7); smoke.emit({ x, y, z: 0.7, vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(0.2, 0.4), ttl: rand(1.6, 2.4), size: 0.3 * k, size1: 0.8 * k, color: smokeC, alpha: 0.28 }); }
      },
    };
  },

  // พื้นน้ำแข็ง: พื้นน้ำแข็งฟ้าใส ลายน้ำแข็ง ผลึกน้ำแข็งงอกกระจาย ไอเย็นลอยต่ำ เกล็ดน้ำแข็งระยิบ
  zone_ice(fx) {
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const ice = C("#bdf1ff"), deep = C("#3fb3ff"), white = C("#ffffff");
    const floor = A.ground(T.disc, C("#8fdcff"), 1.02, THREE.NormalBlending); floor.position.z = 0.004;
    const sheen = A.ground(T.disc, deep, 0.9); sheen.position.z = 0.008;
    const rings = A.rings ? [0.35, 0.6, 0.85].map((r, i) => { const m = fx.add(plane(T.ring, i % 2 ? white : ice, r, 0)); m.position.z = 0.01 + i * 0.001; return m; }) : [A.rim(white)];
    const mat = fx.track(iceMaterial()), geo = fx.track(new THREE.ConeGeometry(1, 1, 5));
    const crystals = [];
    const nC = A.cells ? Math.min(40, Math.max(3, Math.round((A.count || 1) * 1.5))) : 16;
    for (let i = 0; i < nC; i++) {
      const [x, y] = A.sample(0.85), tilt = 0.3;
      const s = spike(geo, mat, x, y, new THREE.Vector3(rand(-tilt, tilt), rand(-tilt, tilt), 1), rand(0.03, 0.06));
      fx.add(s); crystals.push({ s, h: rand(0.12, 0.3), d: rand(0, 0.5) });
    }
    const mist = fx.particles(160, { tex: T.smoke, blending: THREE.NormalBlending });
    const glints = fx.particles(200);
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t), E = z.E(); z.fadeParts(t, mist, glints);
        floor.material.opacity = 0.42 * f;
        sheen.material.opacity = (0.18 + 0.06 * Math.sin(t * 2)) * f;
        rings.forEach((m, i) => { m.material.opacity = (0.35 + 0.15 * Math.sin(t * 1.5 + i)) * f; if (A.rings) m.rotation.z = t * 0.1 * (i % 2 ? -1 : 1); });
        mat.opacity = 0.85 * f;
        for (const c of crystals) {
          const g = easeOutBack(seg(t, c.d, c.d + 0.4)) * (1 - seg(t, E, E + 0.8));
          c.s.scale.set(1, Math.max(0.0001, c.h * g), 1);
        }
        if (!z.on(t)) return;
        for (let i = 0, n = nEmit(0.5, A.dens); i < n; i++) { const [x, y] = A.sample(0.95); mist.emit({ x, y, z: 0.03, vx: rand(-0.08, 0.08), vy: rand(-0.08, 0.08), vz: 0.03, ttl: rand(2, 3), size: 0.25, size1: 0.55, color: C("#e3f8ff"), alpha: 0.4 }); }
        for (let i = 0, n = nEmit(2, A.dens); i < n; i++) { const [x, y] = A.sample(0.95); glints.emit({ x, y, z: rand(0.02, 0.25), vz: 0.05, ttl: rand(0.4, 0.9), size: rand(0.03, 0.05), size1: 0, color: Math.random() < 0.5 ? white : ice }); }
      },
    };
  },

  // ไฟฟ้าช็อต: พื้นเรืองม่วงฟ้า สายฟ้ากระโดดไปมา ประกายไฟตรงปลายสาย บางจังหวะฟ้าผ่าลงจากฟ้า
  zone_shock(fx) {
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const cyan = C("#7fe3ff"), violet = C("#a07bff"), white = C("#f2eaff");
    const H = Math.min(6, fx.zCap);
    const field = A.ground(T.disc, violet, 1); field.position.z = 0.006;
    const rim = A.rim(cyan);
    const bolts = [];
    for (let i = 0; i < 6; i++) { const b = new Bolt(i % 2 ? cyan : white, 12); fx.add(b.line); bolts.push(b); }
    const sky = new Bolt(white, 18); fx.add(sky.line);
    const skyGlow = fx.add(plane(T.glow, white, 0.4, 0));
    const sparks = fx.particles(500), motes = fx.particles(200);
    const a = new THREE.Vector3(), b2 = new THREE.Vector3();
    let next = 0, nextSky = 1.2, skyT = -9, skyX = 0, skyY = 0;
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t), on = z.on(t); z.fadeParts(t, sparks, motes);
        const flick = 0.75 + 0.25 * Math.random();
        field.material.opacity = 0.28 * f * flick;
        rim.material.opacity = 0.6 * f * flick;
        if (on && t > next) {
          next = t + rand(0.05, 0.12);
          for (const bo of bolts) {
            if (Math.random() < 0.65) {
              const [x1, y1] = A.sample(0.95);
              let [x2, y2] = A.sample(0.95);
              if (A.cells && Math.hypot(x2 - x1, y2 - y1) > 1.2) [x2, y2] = [x1 + rand(-0.4, 0.4), y1 + rand(-0.4, 0.4)];  // เส้นทางยาว: กระโดดเป็นช่วงสั้น
              bo.set(a.set(x1, y1, 0.04), b2.set(x2, y2, rand(0.04, 0.3)), 0.22);
              bo.line.material.opacity = f;
              if (Math.random() < 0.4) for (let i = 0; i < 4; i++) sparks.emit({ x: x2, y: y2, z: 0.05, vx: rand(-1.2, 1.2), vy: rand(-1.2, 1.2), vz: rand(0.3, 1.5), grav: -6, drag: 1.5, ttl: rand(0.2, 0.45), size: 0.035, size1: 0, color: Math.random() < 0.5 ? cyan : white });
            } else bo.line.material.opacity = 0;
          }
        }
        if (!on) bolts.forEach((bo) => (bo.line.material.opacity = 0));
        if (on && t > nextSky) {
          nextSky = t + rand(1.4, 2.8); skyT = t;
          [skyX, skyY] = A.sample(0.7);
          sky.set(a.set(skyX + rand(-0.3, 0.3), skyY + rand(-0.3, 0.3), H), b2.set(skyX, skyY, 0.02), 0.12);
          fx.shake(0.04, 0.15);
          for (let i = 0; i < 25; i++) sparks.emit({ x: skyX, y: skyY, z: 0.05, vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(0.5, 2.5), grav: -6, drag: 1.5, ttl: rand(0.3, 0.6), size: 0.045, size1: 0, color: white });
        }
        const sk = seg(t, skyT, skyT + 0.3);
        sky.line.material.opacity = t - skyT < 0.3 ? (1 - sk) * (Math.random() < 0.7 ? 1 : 0.3) : 0;
        skyGlow.position.set(skyX, skyY, 0.03); skyGlow.scale.setScalar(0.3 + 0.5 * sk); skyGlow.material.opacity = t - skyT < 0.3 ? 0.9 * (1 - sk) : 0;
        if (on && Math.random() < 0.6) { const [x, y] = A.sample(0.95); motes.emit({ x, y, z: 0.03, vz: rand(0.2, 0.6), ttl: rand(0.5, 1), size: 0.03, size1: 0, color: violet }); }
      },
    };
  },

  // ไอดำพลังมืด: หมอกดำม่วงหมุนวนช้าๆ วงอักขระม่วง (แบบวงกลม) หนวดเงาไหลเข้ากลาง ละอองม่วงลอยขึ้น
  zone_dark(fx) {
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const black = C("#0c0612"), purple = C("#3a1450"), violet = C("#a04ae0"), pink = C("#e070ff");
    const pit = A.ground(T.disc, black, 1.05, THREE.NormalBlending); pit.position.z = 0.004;
    const runeA = A.rings ? fx.add(plane(T.ring, violet, 0.9, 0)) : A.rim(violet); runeA.position.z = 0.01;
    const runeB = A.rings ? fx.add(plane(T.ring, pink, 0.62, 0)) : null; if (runeB) runeB.position.z = 0.011;
    const fog = fx.particles(260, { tex: T.smoke, blending: THREE.NormalBlending });
    const tendril = fx.particles(500), motes = fx.particles(200);
    const k = A.cells ? 0.7 : 1;
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t); z.fadeParts(t, fog, tendril, motes);
        pit.material.opacity = 0.55 * f;
        runeA.material.opacity = (0.3 + 0.12 * Math.sin(t * 2)) * f; if (A.rings) runeA.rotation.z = t * 0.3;
        if (runeB) { runeB.material.opacity = (0.25 + 0.1 * Math.sin(t * 3 + 1)) * f; runeB.rotation.z = -t * 0.5; }
        if (!z.on(t)) return;
        for (let i = 0, n = nEmit(2, A.dens); i < n; i++) {
          const [x, y] = A.sample(0.95);
          fog.emit({ x, y, z: rand(0.02, 0.2), vx: rand(-0.04, 0.04), vy: rand(-0.04, 0.04), vz: rand(0.02, 0.1), orbit: A.cells ? 0 : rand(0.3, 0.6),
            ttl: rand(2, 3.2), size: rand(0.3, 0.45) * k, size1: 0.8 * k, color: Math.random() < 0.6 ? black : purple, alpha: 0.6 });
        }
        if (A.cells) {
          // บล็อก: หนวดเงาไหลจากขอบเข้ามาในช่อง
          for (let q = 0, n = nEmit(2, A.dens); q < n; q++) {
            const [ex, ey] = A.edge(), [cx, cy] = A.sample(0.6);
            tendril.emit({ x: ex, y: ey, z: 0.05, vx: (cx - ex) * 1.2, vy: (cy - ey) * 1.2, vz: 0.05, ttl: 0.9, size: 0.05, size1: 0.01, color: Math.random() < 0.5 ? violet : pink, alpha: 0.8 });
          }
        } else {
          for (let q = 0; q < 3; q++) {
            const a = t * 1.3 + (q * TAU) / 3, r = 0.95;
            tendril.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: -Math.cos(a) * 0.7, vy: -Math.sin(a) * 0.7, vz: 0.05, orbit: 1.6,
              ttl: 1.2, size: 0.05, size1: 0.01, color: Math.random() < 0.5 ? violet : pink, alpha: 0.8 });
          }
        }
        if (Math.random() < 0.5) { const [x, y] = A.sample(0.8); motes.emit({ x, y, z: 0.05, vz: rand(0.3, 0.7), ttl: rand(0.8, 1.4), size: 0.04, size1: 0, color: pink }); }
      },
    };
  },

  // ควันไฟ: ควันเทาหนาม้วนตัว ก้อนใหญ่ซ้อนหลายชั้น ลอยช้าๆ ขอบนุ่ม
  zone_smoke(fx) {
    const T = textures(), z = zoneLife(fx), A = makeArea(fx);
    const greys = [C("#5a5a5e"), C("#77777c"), C("#3e3d40"), C("#8e8c88")];
    const base = A.ground(T.disc, C("#4a4a4e"), 1.05, THREE.NormalBlending); base.position.z = 0.004;
    const puffs = fx.particles(320, { tex: T.smoke, blending: THREE.NormalBlending });
    const top = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
    const k = A.cells ? 0.6 : 1;
    const orb = () => (A.cells ? 0 : rand(-0.2, 0.2));
    for (let i = 0, n = Math.round(70 * A.dens); i < n; i++) {
      const [x, y] = A.sample(0.9);
      puffs.emit({ x, y, z: rand(0.05, 0.5), vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(0.02, 0.08), orbit: orb(), ttl: rand(2.5, 4), size: rand(0.35, 0.55) * k, size1: 0.85 * k, color: greys[(Math.random() * 4) | 0], alpha: 0.5 });
    }
    return {
      get duration() { return z.duration(); },
      update(t) {
        const f = z.fade(t); z.fadeParts(t, puffs, top);
        base.material.opacity = 0.35 * f;
        if (!z.on(t)) return;
        for (let i = 0, n = nEmit(2, A.dens); i < n; i++) {
          const [x, y] = A.sample(0.92);
          puffs.emit({ x, y, z: rand(0.05, 0.4), vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(0.03, 0.1), orbit: orb(),
            ttl: rand(2.8, 4.2), size: rand(0.35, 0.55) * k, size1: 0.9 * k, color: greys[(Math.random() * 4) | 0], alpha: 0.5 });
        }
        if (Math.random() < 0.35) { const [x, y] = A.sample(0.7); top.emit({ x, y, z: 0.6, vx: rand(-0.06, 0.06), vy: rand(-0.06, 0.06), vz: rand(0.15, 0.3), ttl: rand(2.5, 3.5), size: 0.4 * k, size1: 1.0 * k, color: greys[3], alpha: 0.32 }); }
      },
    };
  },
};
Object.assign(SPELL_FX, AREA_FX);

// ===============================================================
//  Spell FX · แม่แบบเวท D&D (รูปทรง × ธาตุ) — ตอนนี้ใช้กับ Cantrip ทั้ง 27 เวทของ SRD 5.2
//  หน่วย: 1 = 1 ช่องกริด (5 ฟุต) · travel = ระยะผู้ร่าย→เป้า (ช่อง) · fx.area?.r = รัศมีพื้นที่ (ช่อง)
// ===============================================================
const EL = {
  fire: ["#ffd36b", "#ff7a1a", "#e8340f"], cold: ["#ffffff", "#9fe6ff", "#3fb3ff"], lightning: ["#ffffff", "#bfe8ff", "#7a8cff"],
  acid: ["#eaff9a", "#9dff3a", "#3fa80f"], poison: ["#d6ff9a", "#7ad13a", "#2f6b1a"], necrotic: ["#c9a8ff", "#6a2a9a", "#1a0626"],
  radiant: ["#ffffff", "#fff0a0", "#ffd34a"], force: ["#f0e0ff", "#b07bff", "#6a3aff"], psychic: ["#ffd0ff", "#ff6bd6", "#9a2ab0"],
  thunder: ["#ffffff", "#cfd8ff", "#8a9cff"], arcane: ["#ffffff", "#9fd8ff", "#6a8cff"], nature: ["#eaffc0", "#8ee05a", "#3a8a2a"],
};
const elc = (k) => (EL[k] || EL.arcane).map((h) => C(h));
const pick3 = (cs) => (Math.random() < 0.3 ? cs[0] : Math.random() < 0.65 ? cs[1] : cs[2]);

// ระเบิดตามธาตุตรงจุด (ใช้ร่วมกันทุกแม่แบบ) · แต่ละธาตุมีรูปลักษณ์เฉพาะ
//  fire = ลูกไฟพองตัว เปลวพวยพุ่ง ควัน · cold = หนามน้ำแข็ง 3D แตกออก เกล็ดหิมะ ไอเย็น · lightning = สายฟ้าแตกกิ่ง
//  acid/poison = หยดใหญ่กระเซ็น ฟองเดือด หมอก · necrotic = ควันดำม่วงม้วนวน · radiant = รังสีแสงอาทิตย์ ประกายทอง
//  force/arcane = วงคลื่นคม แสงแตกเป็นเศษ · psychic = วงคลื่นชมพูหมุนเกลียว · thunder = วงคลื่นเสียงซ้อน
function elementHit(fx, el, size = 1) {
  size *= 1.6;
  const T = textures(), cs = elc(el);
  const flash = fx.add(plane(T.glow, cs[0], 0.01, 0)), bloom = fx.add(plane(T.glow, cs[1], 0.01, 0));
  const rings = [0, 1].map((i) => fx.add(plane(T.ring, i ? cs[2] : cs[1], 0.01, 0)));
  const rune = fx.add(plane(T.sigil, cs[1], 0.01, 0)), decal = fx.add(plane(T.disc, cs[2], 0.01, 0));
  const big = fx.particles(500), small = fx.particles(500), cloud = fx.particles(80, { tex: T.smoke, blending: THREE.NormalBlending });
  const rays = el === "radiant" || el === "force" || el === "arcane" ? Array.from({ length: 12 }, (_, i) => { const m = fx.add(plane(T.glow, i % 2 ? cs[0] : cs[1], 1, 0)); m.userData.a = (i / 12) * TAU + rand(-0.1, 0.1); m.userData.l = rand(0.7, 1.2); return m; }) : [];
  const shards = [];
  if (el === "cold") {
    const mat = fx.track(iceMaterial()), geo = fx.track(new THREE.ConeGeometry(0.06, 0.4, 5));
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; fx.add(m); const a = (i / 9) * TAU + rand(-0.2, 0.2); shards.push({ m, a, l: rand(0.6, 1.1), tilt: rand(0.5, 1.1) }); }
    shards.mat = mat;
  }
  const bolts = el === "lightning" ? [0, 1, 2, 3, 4].map(() => { const b = new Bolt(cs[0], 10); b.line.material.opacity = 0; fx.add(b.line); return b; }) : [];
  let t0 = -1, X = 0, Y = 0, Z = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const S = size;
  return {
    fire(x, y, z, t) {
      t0 = t; X = x; Y = y; Z = z;
      flash.position.set(x, y, z + 0.03); bloom.position.set(x, y, z + 0.02);
      rings.forEach((m, i) => m.position.set(x, y, 0.02 + i * 0.002)); rune.position.set(x, y, 0.015); decal.position.set(x, y, 0.009);
      for (const r of rays) r.position.set(x, y, z);
      fx.flash(0.16 * S, 0.22); fx.shake(0.05 * S, 0.22);
      const P = (o) => big.emit(o), Q = (o) => small.emit(o);
      if (el === "fire") {
        for (let i = 0; i < 70 * S; i++) { const an = rand(0, TAU), sp = rand(0.3, 1.4) * S; P({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.6, 2.2) * S, drag: 2, ttl: rand(0.4, 0.8), size: rand(0.25, 0.45) * S, size1: 0.05, color: pick3(cs) }); }
        for (let i = 0; i < 60 * S; i++) { const an = rand(0, TAU), sp = rand(1, 3) * S; Q({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(1, 3), grav: -4, ttl: rand(0.6, 1.2), size: rand(0.04, 0.07), size1: 0, color: cs[0] }); }
        for (let i = 0; i < 10; i++) { const an = rand(0, TAU); cloud.emit({ x: x + Math.cos(an) * 0.15, y: y + Math.sin(an) * 0.15, z: z + 0.2, vx: Math.cos(an) * 0.5, vy: Math.sin(an) * 0.5, vz: 0.6, drag: 1.2, ttl: rand(1, 1.6), size: 0.3 * S, size1: 0.8 * S, color: C("#2a1f1a"), alpha: 0.5 }); }
      } else if (el === "cold") {
        for (const s of shards) s.m.visible = true;
        for (let i = 0; i < 70 * S; i++) { const an = rand(0, TAU), sp = rand(0.6, 2.4) * S; Q({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.4, 2), grav: -5, ttl: rand(0.5, 1), size: rand(0.06, 0.12), size1: 0.03, color: Math.random() < 0.6 ? cs[0] : cs[1] }); }
        for (let i = 0; i < 14; i++) { const an = rand(0, TAU); cloud.emit({ x, y, z: 0.05, vx: Math.cos(an) * 0.7 * S, vy: Math.sin(an) * 0.7 * S, vz: 0.1, drag: 1.5, ttl: rand(1, 1.6), size: 0.3 * S, size1: 0.8 * S, color: C("#e3f8ff"), alpha: 0.45 }); }
      } else if (el === "acid" || el === "poison") {
        for (let i = 0; i < 60 * S; i++) { const an = rand(0, TAU), sp = rand(0.6, 2.4) * S; P({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.8, 2.4), grav: -8, ttl: rand(0.5, 0.9), size: rand(0.1, 0.2) * S, size1: 0.06, color: pick3(cs), alpha: 1 }); }
        for (let i = 0; i < 16; i++) { const an = rand(0, TAU); cloud.emit({ x: x + Math.cos(an) * 0.2, y: y + Math.sin(an) * 0.2, z: 0.1, vx: Math.cos(an) * 0.5 * S, vy: Math.sin(an) * 0.5 * S, vz: 0.25, drag: 1.2, ttl: rand(1.2, 1.9), size: 0.3 * S, size1: 0.9 * S, color: cs[1], alpha: 0.4 }); }
      } else if (el === "necrotic") {
        for (let i = 0; i < 50 * S; i++) { const an = rand(0, TAU), sp = rand(0.5, 1.6) * S; P({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.3, 1.2), drag: 1.5, ttl: rand(0.6, 1.1), size: rand(0.18, 0.32) * S, size1: 0.04, color: Math.random() < 0.6 ? cs[1] : cs[0] }); }
        for (let i = 0; i < 18; i++) { const an = rand(0, TAU); cloud.emit({ x: x + Math.cos(an) * 0.1, y: y + Math.sin(an) * 0.1, z: z, vx: Math.cos(an) * 0.6 * S, vy: Math.sin(an) * 0.6 * S, vz: 0.4, drag: 1, ttl: rand(1, 1.6), size: 0.3 * S, size1: 0.9 * S, color: C("#140418"), alpha: 0.65 }); }
      } else {
        for (let i = 0; i < 60 * S; i++) { const an = rand(0, TAU), sp = rand(0.8, 2.6) * S; P({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.2, 1.6), drag: 2, ttl: rand(0.35, 0.75), size: rand(0.12, 0.24) * S, size1: 0.02, color: pick3(cs) }); }
        for (let i = 0; i < 50 * S; i++) { const an = rand(0, TAU), sp = rand(1.5, 3.5) * S; Q({ x, y, z, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, vz: rand(0.5, 2), drag: 1.5, ttl: rand(0.5, 1), size: rand(0.04, 0.08), size1: 0, color: cs[0] }); }
      }
    },
    update(t) {
      if (t0 < 0) return;
      const lt = t - t0;
      const f = seg(lt, 0, 0.3); flash.scale.setScalar((0.25 + 0.6 * easeOut(f)) * S); flash.material.opacity = 1 - f;
      const bk = seg(lt, 0, 0.55); bloom.scale.setScalar((0.4 + 0.9 * easeOut(bk)) * S); bloom.material.opacity = 0.85 * (1 - bk);
      rings.forEach((m, i) => { const k = seg(lt, 0, 0.5); m.scale.setScalar(0.1 + 0.9 * S * easeOut(k)); m.material.opacity = i ? 0 : 0.7 * (1 - k); });
      rune.material.opacity = 0;
      decal.scale.setScalar(0.5 * S); decal.material.opacity = 0.4 * Math.min(1, lt * 8) * (1 - seg(lt, 0.5, 1.5));
      for (const r of rays) {
        const k = seg(lt, 0, 0.5), len = r.userData.l * S * easeOut(k), an = r.userData.a + lt * 0.5;
        r.rotation.z = an; r.scale.set(Math.max(0.001, len / 2), 0.035 * S, 1); r.position.set(X + Math.cos(an) * len / 2, Y + Math.sin(an) * len / 2, Z);
        r.material.opacity = 0.9 * (1 - seg(lt, 0.25, 0.7));
      }
      if (shards.length) {
        const k = easeOutBack(seg(lt, 0, 0.18)), sink = seg(lt, 0.7, 1.2);
        for (const s of shards) {
          const d = 0.25 * S * k;
          s.m.position.set(X + Math.cos(s.a) * d, Y + Math.sin(s.a) * d, 0.1 * S);
          s.m.rotation.set(0, 0, 0); s.m.rotateZ(s.a - Math.PI / 2); s.m.rotateX(-s.tilt);
          s.m.scale.set(S, Math.max(0.001, s.l * S * k * (1 - sink)), S);
        }
        shards.mat.opacity = 0.9 * (1 - sink);
      }
      for (const bo of bolts) {
        if (lt > 0.5) { bo.line.material.opacity = 0; continue; }
        if (Math.random() < 0.6) {
          const an = rand(0, TAU), r = rand(0.5, 1.1) * S;
          a.set(X, Y, Z); b.set(X + Math.cos(an) * r, Y + Math.sin(an) * r, Math.max(0.02, Z + rand(-0.3, 0.3)));
          bo.set(a, b, 0.3); bo.line.material.opacity = 1;
        }
      }
    },
  };
}

// หัวลูกพลังแบบดาวหาง: ชั้นแสงยืดตามทิศบิน (แกนขาว → สีธาตุ → ขอบเข้ม) + หางยาว
function comet(fx, cs, size) {
  const T = textures();
  const g = new THREE.Group(); fx.root.add(g);
  const layers = [[cs[2], 0.75, 1.9, 0.55], [cs[1], 0.5, 1.6, 0.8], [cs[0], 0.26, 1.3, 1]].map(([c, w, l, op]) => {
    const m = plane(T.glow, c, 1, 0); m.scale.set(w * l * size, w * size, 1); m.position.x = -w * (l - 1) * size; m.userData.op = op; g.add(m); return m;
  });
  const tail = plane(T.glow, cs[1], 1, 0); tail.scale.set(1.2 * size, 0.18 * size, 1); tail.position.x = -1.1 * size; tail.userData.op = 0.6; g.add(tail);
  layers.push(tail);
  return {
    g,
    set(x, z, on, t) {
      g.position.set(x, 0, z);
      for (const m of layers) m.material.opacity = on * m.userData.op * (0.85 + 0.15 * Math.sin(t * 50 + m.userData.op * 10));
    },
  };
}

// ยิงจากผู้ร่ายไปเป้า: style = orb (ลูกพลัง) · ray (ลำแสง) · beam (ลำพลังแตกปะทุ) · spray (พ่นละออง)
function spBolt(fx, el, o = {}) {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0;
  const from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0;
  const dist = Math.max(0.5, to - from);
  const style = o.style || "orb";
  const FLY = style === "orb" ? Math.max(0.15, Math.min(0.8, dist / (o.speed || 16) + 0.05)) : style === "spray" ? 0.3 : 0.1;
  const Z = 0.35;
  const hit = elementHit(fx, el, o.size || 1);
  const trail = fx.particles(1600);
  const mist = style === "spray" ? fx.particles(400, { tex: T.smoke, blending: THREE.NormalBlending }) : null;
  const head = fx.add(plane(T.glow, cs[1], 0.25 * (o.size || 1), 0)); const core = fx.add(plane(T.glow, cs[0], 0.1 * (o.size || 1), 0));
  const cm = style === "orb" ? comet(fx, cs, 0.55 * (o.size || 1)) : null;
  const beamO = fx.add(plane(T.glow, cs[1], 1, 0)), beamI = fx.add(plane(T.glow, cs[0], 1, 0));
  beamO.position.z = Z; beamI.position.z = Z + 0.01;
  const cracks = style === "beam" ? [0, 1, 2].map(() => { const b = new Bolt(cs[0], 16); fx.add(b.line); return b; }) : [];
  // วงเวทตรงผู้ร่าย (เห็นชัดว่าใครร่าย)
  const castRune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); castRune.position.set(from, 0, 0.015);
  const castGlow = fx.add(plane(T.glow, cs[1], 0.01, 0)); castGlow.position.set(from, 0, Z);
  const halo = fx.add(plane(T.glow, cs[2], 0.5, 0));
  const A = new THREE.Vector3(from, 0, Z), B = new THREE.Vector3(to, 0, Z);
  // ลำแสงเยือกแข็ง: หนามน้ำแข็งงอกตามแนวลำแสง + พื้นเป็นน้ำแข็ง
  const iceRow = [];
  let frostLine = null;
  if (style === "ray" && el === "cold") {
    const mat = fx.track(iceMaterial()), geo = fx.track(new THREE.ConeGeometry(0.05, 0.3, 5));
    const n = Math.max(4, Math.round(dist * 2.2));
    for (let k = 0; k < n; k++) { const m = new THREE.Mesh(geo, mat); m.visible = false; fx.add(m); iceRow.push({ m, x: from + ((k + 0.5) / n) * dist, y: rand(-0.12, 0.12), tilt: rand(-0.5, 0.5), h: rand(0.6, 1.3) }); }
    iceRow.mat = mat;
    frostLine = fx.add(plane(T.disc, cs[1], 1, 0)); frostLine.position.set((from + to) / 2, 0, 0.01);
  }
  let fired = false;
  const CH = 0.25;                                               // ช่วงรวมพลังก่อนปล่อย
  const charge = fx.particles(400);
  return {
    duration: CH + FLY + 1.4,
    update(t) {
      // รวมพลัง: ประกายหมุนวนเข้าหามือผู้ร่าย
      if (t < CH) for (let i = 0; i < 10; i++) {
        const a = rand(0, TAU), r = rand(0.4, 0.8);
        charge.emit({ x: from + Math.cos(a) * r, y: Math.sin(a) * r, z: Z + rand(-0.1, 0.2), vx: -Math.cos(a) * r * 4, vy: -Math.sin(a) * r * 4, ttl: 0.22, size: rand(0.05, 0.09), size1: 0.01, color: pick3(cs) });
      }
      t -= CH;
      const ck = easeOut(seg(t, -CH, 0.1)), cf = 1 - seg(t, FLY + 0.1, FLY + 0.6);
      castRune.scale.setScalar(0.45 * ck); castRune.rotation.z = -t * 3; castRune.material.opacity = from === 0 ? 0.9 * ck * cf : 0;
      castGlow.scale.setScalar(0.5 * ck * (1 + 0.2 * Math.sin(t * 30))); castGlow.material.opacity = from === 0 ? 0.8 * ck * cf : 0;
      if (t < 0) { head.material.opacity = 0; core.material.opacity = 0; if (cm) cm.set(from, Z, 0, 0); return; }
      if (style === "orb") {
        const k = Math.min(1, t / FLY), x = from + (to - from) * k, z = Z + Math.sin(k * Math.PI) * 0.15 * dist * 0.1;
        const on = k < 1 ? 1 : 0;
        head.position.set(x, 0, z); core.position.set(x, 0, z + 0.01);
        head.material.opacity = 0; core.material.opacity = 0;
        cm.set(x, z, on, t);
        halo.position.set(x, 0, 0.012); halo.scale.setScalar(0.9 * (o.size || 1)); halo.material.opacity = 0.3 * on;   // แสงส่องพื้นใต้ลูกพลัง
        if (on) for (let i = 0; i < 18; i++) trail.emit({ x: x - rand(0.1, 0.5), y: rand(-0.12, 0.12), z: z + rand(-0.1, 0.1), vx: -rand(0.5, 1.5), vy: rand(-0.3, 0.3), vz: el === "fire" ? rand(0.4, 1.2) : rand(-0.15, 0.15), drag: 1, ttl: rand(0.25, 0.55), size: rand(0.18, 0.34) * (o.size || 1), size1: 0.02, color: pick3(cs) });
      } else if (style === "spray") {
        if (t < FLY + 0.25) {
          for (let i = 0; i < 20; i++) {          // ละอองพิษเป็นรูปกรวย
            const a = rand(-0.28, 0.28), sp = rand(0.85, 1.1) * dist / FLY;
            trail.emit({ x: from, y: rand(-0.05, 0.05), z: Z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-0.1, 0.15), drag: 0.6, ttl: FLY * rand(0.9, 1.2), size: rand(0.1, 0.18), size1: 0.3, color: pick3(cs), alpha: 0.9 });
          }
          for (let i = 0; i < 5; i++) {
            const a = rand(-0.3, 0.3), sp = rand(0.7, 1.0) * dist / FLY;
            mist.emit({ x: from, y: 0, z: Z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.8, ttl: FLY * rand(1.1, 1.6), size: 0.2, size1: 0.75, color: cs[1], alpha: 0.4 });
          }
        }
      } else {
        // ray / beam: ลำแสงพุ่งถึงทันที ค้างสั้นๆ แล้วจาง
        const k = easeOut(seg(t, 0, 0.1)), f = 1 - seg(t, 0.3, 0.55);
        const len = dist * k, mid = from + len / 2;
        const w = style === "beam" ? 0.24 : 0.2;
        halo.position.set(mid, 0, 0.012); halo.scale.set(Math.max(0.001, len / 2 + 0.2), w * 2.2, 1); halo.material.opacity = 0.35 * f;
        beamO.position.x = mid; beamO.scale.set(Math.max(0.001, len / 2), w * (1 + 0.2 * Math.sin(t * 50)), 1); beamO.material.opacity = 0.9 * f;
        beamI.position.x = mid; beamI.scale.set(Math.max(0.001, len / 2), w * 0.35, 1); beamI.material.opacity = f;
        for (const ic of iceRow) {
          const g = easeOutBack(seg(t, (ic.x - from) / dist * 0.12, (ic.x - from) / dist * 0.12 + 0.15)), sink = seg(t, 0.9, 1.4);
          ic.m.visible = g > 0.001; ic.m.position.set(ic.x, ic.y, 0.04); ic.m.rotation.set(Math.PI / 2 + ic.tilt, 0, ic.tilt);
          ic.m.scale.set(1.2, Math.max(0.001, ic.h * g * (1 - sink)), 1.2);
        }
        if (iceRow.mat) iceRow.mat.opacity = 0.9 * (1 - seg(t, 0.9, 1.4));
        if (frostLine) { frostLine.scale.set(dist / 2 * k, 0.22, 1); frostLine.material.opacity = 0.35 * (1 - seg(t, 0.6, 1.4)); }
        for (const cr of cracks) { if (t < 0.5 && Math.random() < 0.6) { B.set(from + len, 0, Z); cr.set(A, B, 0.04); } cr.line.material.opacity = f; }
        if (t < 0.45) for (let i = 0; i < 10; i++) {
          const x = from + rand(0, len);
          trail.emit({ x, y: rand(-0.05, 0.05), z: Z + rand(-0.03, 0.03), vx: rand(-0.1, 0.1), vy: rand(-0.2, 0.2), vz: el === "cold" ? -0.2 : 0.1, ttl: rand(0.25, 0.5), size: rand(0.04, 0.07), size1: el === "cold" ? 0.03 : 0, color: pick3(cs) });
        }
      }
      if (!fired && t >= FLY) { fired = true; hit.fire(to, 0, Z, t); fx.shake(0.06 * (o.size || 1), 0.2); }
      hit.update(t);
    },
  };
}

// แตะเป้า (Shocking Grasp, Chill Touch): วงพลังบีบเข้าหาเป้า แล้วระเบิดตามธาตุ
function spTouch(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const ring = fx.add(plane(T.ring, cs[1], 0.9, 0)); ring.position.set(X, 0, 0.3);
  const ring2 = fx.add(plane(T.sigil, cs[2], 0.9, 0)); ring2.position.set(X, 0, 0.015);
  const glow = fx.add(plane(T.glow, cs[1], 0.4, 0)); glow.position.set(X, 0, 0.32);
  const gather = fx.particles(500);
  const hit = elementHit(fx, el, 1.5);
  // มือพลังงานขนาดใหญ่ตะปบเป้า (นิ้วงุ้มเข้าตอนบีบ)
  const hmat = fx.track(new THREE.MeshBasicMaterial({ color: cs[1], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const hand = new THREE.Group(); hand.position.set(X, 0, 0.45); fx.root.add(hand);
  hand.add(new THREE.Mesh(fx.track(new THREE.CircleGeometry(0.2, 20)), hmat));
  const fingers = [[-0.15, 0.06, 0.2], [-0.05, 0.055, 0.26], [0.05, 0.055, 0.26], [0.14, 0.05, 0.2]].map(([x, w, h]) => {
    const pv = new THREE.Group(); pv.position.set(x, 0.14, 0); hand.add(pv);
    const f = new THREE.Mesh(fx.track(new THREE.PlaneGeometry(w, h)), hmat); f.position.y = h / 2; pv.add(f);
    const tip = new THREE.Mesh(fx.track(new THREE.CircleGeometry(w * 0.6, 10)), hmat); tip.position.y = h; pv.add(tip);
    return pv;
  });
  const thumb = new THREE.Group(); thumb.position.set(-0.2, -0.02, 0); hand.add(thumb);
  const tm = new THREE.Mesh(fx.track(new THREE.PlaneGeometry(0.06, 0.18)), hmat); tm.position.y = 0.09; thumb.add(tm); thumb.rotation.z = 0.9;
  const handGlow = fx.add(plane(T.glow, cs[1], 0.9, 0)); handGlow.position.set(X, 0, 0.44);
  const HIT = 0.3; let fired = false;
  return {
    duration: 1.3,
    update(t) {
      const k = seg(t, 0, HIT);
      ring.scale.setScalar(1.3 - 1.0 * easeOut(k)); ring.material.opacity = t < HIT ? 0.6 * k : 0;
      const hk = easeOut(seg(t, 0, 0.18)), grip = easeOut(seg(t, 0.15, HIT)), hf = 1 - seg(t, HIT + 0.15, HIT + 0.5);
      hand.scale.setScalar(3.4 - 0.9 * hk - 0.3 * grip); hand.rotation.z = -Math.PI / 2 + Math.sin(t * 30) * 0.03;
      for (const fp of fingers) fp.rotation.x = 1.3 * grip;    // งุ้มนิ้วเข้า
      thumb.rotation.x = 1.0 * grip;
      hmat.opacity = 0.75 * hk * hf; handGlow.scale.setScalar(1.1); handGlow.material.opacity = 0.45 * hk * hf;
      ring2.scale.setScalar(0.7); ring2.rotation.z = t * 3; ring2.material.opacity = 0.8 * k * (1 - seg(t, HIT + 0.2, HIT + 0.8));
      glow.scale.setScalar(0.4 + 0.4 * k); glow.material.opacity = t < HIT ? 0.8 * k : 0;
      if (t < HIT) for (let i = 0; i < 14; i++) {
        const a = rand(0, TAU), r = rand(0.7, 1.1);
        gather.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.3, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, ttl: 0.3, size: 0.05, size1: 0.01, color: pick3(cs) });
      }
      if (!fired && t >= HIT) { fired = true; hit.fire(X, 0, 0.3, t); fx.shake(0.08, 0.25); }
      hit.update(t);
    },
  };
}

// ระเบิดเป็นทรงกลมรัศมี R ช่อง (Acid Splash)
function spBurst(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const R = (fx.area && fx.area.r) || 1;
  const bubble = fx.add(fresnelSphere(EL[el] ? EL[el][1] : "#9dff3a", 0)); bubble.position.set(X, 0, 0.1);
  const stain = fx.add(plane(T.disc, cs[2], 0.01, 0)); stain.position.set(X, 0, 0.01);
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.02);
  const drops = fx.particles(400), fizz = fx.particles(200), smoke = fx.particles(60, { tex: T.smoke, blending: THREE.NormalBlending });
  const POP = 0.35; let popped = false;
  return {
    duration: 2.2,
    update(t) {
      const g = easeOut(seg(t, 0, POP));
      const r = Math.max(0.001, 0.3 * R * g * (1 + 0.08 * Math.sin(t * 30)));
      bubble.scale.set(r * 2.4, r * 2.4, r * 2.4); bubble.material.uniforms.uOpacity.value = t < POP ? 0.95 * g : 0;
      if (!popped && t >= POP) {
        popped = true; fx.shake(0.05, 0.2);
        fx.flash(0.15, 0.2);
        for (let i = 0; i < 450; i++) {
          const a = rand(0, TAU), sp = rand(0.5, 1.3) * R * 2.6;
          drops.emit({ x: X, y: 0, z: 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.5, 2.2), grav: -7, ttl: rand(0.4, 0.7), size: rand(0.1, 0.2), size1: 0.05, color: pick3(cs), alpha: 1 });
        }
        for (let i = 0; i < 12; i++) { const a = rand(0, TAU); smoke.emit({ x: X + Math.cos(a) * 0.3 * R, y: Math.sin(a) * 0.3 * R, z: 0.05, vz: 0.25, ttl: rand(0.9, 1.4), size: 0.2 * R, size1: 0.5 * R, color: cs[2], alpha: 0.35 }); }
      }
      const sk = seg(t, POP, POP + 0.4);
      ring.scale.setScalar(0.2 + R * easeOut(sk)); ring.material.opacity = popped ? 0.85 * (1 - sk) : 0;
      stain.scale.setScalar(1.3 * R * easeOut(seg(t, POP, POP + 0.2))); stain.material.opacity = popped ? 0.6 * (1 - seg(t, 1.2, 2.2)) : 0;
      if (popped && t < 1.6 && Math.random() < 0.7) { const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * R * 0.9; fizz.emit({ x: X + Math.cos(a) * rr, y: Math.sin(a) * rr, z: 0.02, vz: rand(0.2, 0.5), ttl: rand(0.3, 0.6), size: 0.04, size1: 0.07, color: cs[0] }); }
    },
  };
}

// เปลวไฟศักดิ์สิทธิ์ลงจากฟ้า (Sacred Flame)
function spPillar(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const H = Math.min(5, fx.zCap);
  const col = fx.add(beam(cs[1], 0)); col.position.x = X; col.scale.set(0.001, 0.001, H);
  const coreB = fx.add(beam(cs[0], 0)); coreB.position.x = X; coreB.scale.set(0.001, 0.001, H);
  const mark = fx.add(plane(T.sigil, cs[2], 0.01, 0)); mark.position.set(X, 0, 0.012);
  const flames = fx.particles(900), glints = fx.particles(160);
  const sun = Array.from({ length: 16 }, (_, i) => { const m = fx.add(plane(T.glow, i % 2 ? cs[0] : cs[2], 1, 0)); m.userData.a = (i / 16) * TAU; return m; });
  const hit = elementHit(fx, el, 0.9);
  const HIT = 0.35; let fired = false;
  return {
    duration: 1.6,
    update(t) {
      const mk = easeOut(seg(t, 0, HIT)), mf = 1 - seg(t, 0.9, 1.4);
      mark.scale.setScalar(0.85 * mk); mark.rotation.z = t * 2; mark.material.opacity = 0.8 * mk * mf;
      const dk = seg(t, HIT - 0.12, HIT), df = 1 - seg(t, HIT + 0.2, HIT + 0.8);
      col.scale.set(0.56 * dk + 0.001, 0.56 * dk + 0.001, H); col.material.opacity = 0.85 * dk * df;
      coreB.scale.set(0.16 * dk + 0.001, 0.16 * dk + 0.001, H); coreB.material.opacity = 0.6 * dk * df;
      if (t > HIT - 0.05 && t < HIT + 0.8) for (let i = 0; i < 16; i++) {
        const a = rand(0, TAU), r = rand(0, 0.38);
        flames.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.02, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.3, vz: rand(0.8, 1.8), ttl: rand(0.4, 0.8), size: rand(0.2, 0.36), size1: 0.03, color: pick3(cs) });
      }
      if (t < HIT && Math.random() < 0.8) glints.emit({ x: X + rand(-0.2, 0.2), y: rand(-0.2, 0.2), z: H * rand(0.3, 0.8), vz: -rand(2, 4), ttl: 0.4, size: 0.05, size1: 0, color: cs[0] });
      for (const r of sun) {
        const k = easeOut(seg(t, HIT - 0.05, HIT + 0.25)), ff = 1 - seg(t, HIT + 0.4, HIT + 1.0), a = r.userData.a + t * 0.6, len = 1.1 * k;
        r.rotation.z = a; r.scale.set(Math.max(0.001, len / 2), 0.04, 1); r.position.set(X + Math.cos(a) * (0.25 + len / 2), Math.sin(a) * (0.25 + len / 2), 0.015); r.material.opacity = 0.8 * k * ff;
      }
      if (!fired && t >= HIT) { fired = true; hit.fire(X, 0, 0.1, t); fx.flash(0.25, 0.25); fx.shake(0.07, 0.25); }
      hit.update(t);
    },
  };
}

// โจมตีจิตใจ (Vicious Mockery): วงคลื่นจิตสีชมพูม่วงเต้นรอบหัว 3 ระลอก ประกายแหลมหยัก
function spMind(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const rings = [0, 1, 2].map((i) => { const m = fx.add(plane(T.ring, i % 2 ? cs[2] : cs[1], 0.01, 0)); m.position.set(X, 0, 0.6 + i * 0.01); return m; });
  const spikes = fx.particles(240), glow = fx.add(plane(T.glow, cs[1], 0.5, 0)); glow.position.set(X, 0, 0.6);
  const words = fx.particles(60);
  const jag = Array.from({ length: 10 }, (_, i) => { const m = fx.add(plane(T.glow, i % 2 ? cs[0] : cs[1], 1, 0)); m.userData.a = (i / 10) * TAU + rand(-0.15, 0.15); m.userData.l = rand(0.5, 0.9); return m; });
  const spiral = fx.particles(400);
  return {
    duration: 1.5,
    update(t) {
      rings.forEach((m, i) => { const k = seg(t, i * 0.18, i * 0.18 + 0.55); m.scale.setScalar(0.05 + 1.8 * easeOut(k)); m.material.opacity = k > 0 ? 0.95 * (1 - k) : 0; });
      glow.scale.setScalar(0.7 + 0.2 * Math.sin(t * 20)); glow.material.opacity = 0.75 * (1 - seg(t, 0.4, 1.0)) * seg(t, 0, 0.1);
      if (t < 0.7 && Math.random() < 0.95) for (let i = 0; i < 9; i++) {
        const a = rand(0, TAU), sp = rand(1, 2);
        spikes.emit({ x: X, y: 0, z: 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-0.3, 0.6), drag: 3, ttl: rand(0.25, 0.45), size: rand(0.04, 0.08), size1: 0, color: pick3(cs) });
      }
      if (t < 0.5 && Math.random() < 0.4) words.emit({ x: X + rand(-0.4, 0.4), y: rand(-0.4, 0.4), z: 0.8, vz: 0.6, ttl: 0.7, size: 0.09, size1: 0.02, color: cs[0] });
      if (t > 0.15 && t < 0.2) { fx.shake(0.06, 0.25); fx.flash(0.1, 0.15); }
      // หนามจิตหยักแผ่ออกเป็นจังหวะ + เกลียวชมพูหมุนเข้าหัวเป้า
      const pul = Math.max(0, Math.sin(t * 14)) * (1 - seg(t, 0.6, 1.0));
      for (const j of jag) { const a = j.userData.a + t * 1.5, l = j.userData.l * (0.6 + 0.6 * pul); j.rotation.z = a; j.scale.set(l / 2, 0.03 + 0.02 * pul, 1); j.position.set(X + Math.cos(a) * (0.2 + l / 2), Math.sin(a) * (0.2 + l / 2), 0.62); j.material.opacity = 0.9 * pul; }
      if (t < 0.7) for (let i = 0; i < 6; i++) { const a = t * 12 + i * (TAU / 6), r = 0.9 * (1 - seg(t, 0, 0.7)) + 0.1; spiral.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.6, ttl: 0.3, size: rand(0.08, 0.13), size1: 0, color: pick3(cs) }); }
    },
  };
}

// บัฟ/ยูทิลิตี้บนเป้า: เสาแสง + วงอักขระจางๆ ใต้ตัว + สัญลักษณ์ใหญ่เฉพาะเวท (motif)
//  eye = ดาวนำทางสีฟ้าลอยลงมาพร้อมรัศมีแสง · orb = ดวงแสงใหญ่ + แสงส่องพื้นกว้าง · shield = โดมพลังครอบตัว
//  cross = เป้าเล็งทองหมุนบีบเข้า · leaves = เถาวัลย์เขียวพันเกลียวขึ้น ใบไม้ปลิว · heart = หัวใจเต้นตุบ + เส้นชีพจร
//  stars = ประกายหลากสีพุ่ง · stitch = ด้ายแสงเย็บเป็นวง · tremor = พื้นสั่น คลื่นเสียงก้อง
function flatShapeMesh(fx, shape, color) {
  const m = new THREE.Mesh(fx.track(new THREE.ShapeGeometry(shape, 24)), fx.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  return m;
}
function spBuff(fx, el, motif) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const sig = fx.add(plane(T.sigil, cs[1], 0.01, 0)); sig.position.set(X, 0, 0.012);
  const pulse = fx.add(plane(T.ring, cs[0], 0.01, 0)); pulse.position.set(X, 0, 0.02);
  const column = fx.add(beam(cs[1], 0)); column.position.x = X; column.scale.set(0.001, 0.001, 2.4);
  const motes = fx.particles(900), extra = fx.particles(700);
  const glow = fx.add(plane(T.glow, cs[1], 0.01, 0)); glow.position.set(X, 0, 0.6);
  const pool = fx.add(plane(T.disc, cs[0], 0.01, 0)); pool.position.set(X, 0, 0.01);
  let icon = null, parts = [], bubble = null;
  if (motif === "eye") {                                   // ดาว 4 แฉก
    const sh = new THREE.Shape(); const R1 = 0.62, R2 = 0.14;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + Math.PI / 2, r = k % 2 ? R2 : R1; const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    icon = flatShapeMesh(fx, sh, cs[0]); icon.position.set(X, 0, 1.2); fx.add(icon);
  } else if (motif === "heart") {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.32); sh.bezierCurveTo(-0.08, -0.22, -0.42, -0.02, -0.38, 0.16); sh.bezierCurveTo(-0.34, 0.36, -0.08, 0.38, 0, 0.2);
    sh.bezierCurveTo(0.08, 0.38, 0.34, 0.36, 0.38, 0.16); sh.bezierCurveTo(0.42, -0.02, 0.08, -0.22, 0, -0.32);
    icon = flatShapeMesh(fx, sh, C("#ff6b8a")); icon.position.set(X, 0, 0.9); icon.rotation.z = -Math.PI / 2; fx.add(icon);
  } else if (motif === "cross") {
    const ring = plane(T.ring, cs[2], 1, 0); ring.position.set(X, 0, 0.5); fx.add(ring); parts.push(ring);
    for (let k = 0; k < 4; k++) { const m = plane(T.glow, cs[0], 1, 0); m.userData.a = k * Math.PI / 2; m.position.z = 0.5; fx.add(m); parts.push(m); }
  } else if (motif === "shield") {
    bubble = fx.add(fresnelSphere(EL[el] ? EL[el][1] : "#9fd8ff", 0)); bubble.position.set(X, 0, 0);
  }
  const DUR = motif === "orb" ? 3.4 : motif === "tremor" ? 1.8 : motif === "heart" ? 2.6 : 2.2;
  return {
    duration: DUR,
    update(t) {
      const k = easeOut(seg(t, 0, 0.35)), f = 1 - seg(t, DUR - 0.8, DUR - 0.2);
      sig.scale.setScalar(0.7 * k); sig.rotation.z = t * 1.2; sig.material.opacity = 0.45 * k * f;
      const cl = easeOut(seg(t, 0.05, 0.35));
      column.scale.set(0.4 * cl + 0.001, 0.4 * cl + 0.001, 2.4); column.material.opacity = 0.3 * cl * (1 - seg(t, 0.6, 1.5));
      if (t > 0.05 && t < 0.1) fx.flash(0.1, 0.2);
      const pk = seg(t, 0.1, 0.7); pulse.scale.setScalar(0.2 + 1.5 * easeOut(pk)); pulse.material.opacity = 0.4 * (1 - pk);
      if (t < DUR - 0.8) for (let i = 0; i < 3; i++) {
        const a = rand(0, TAU), r = rand(0.1, 0.6);
        motes.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: rand(0.6, 1.4), ttl: rand(0.7, 1.2), size: rand(0.06, 0.11), size1: 0, color: pick3(cs) });
      }
      if (motif === "eye") {
        const d = easeOut(seg(t, 0, 0.6));
        icon.position.z = 1.4 - 0.7 * d; icon.rotation.z = t * 1.5; icon.scale.setScalar(0.7 + 0.5 * d + 0.08 * Math.sin(t * 8)); icon.material.opacity = 0.95 * k * f;
        glow.position.z = icon.position.z - 0.01; glow.scale.setScalar(0.9 + 0.1 * Math.sin(t * 8)); glow.material.opacity = 0.6 * k * f;
        pool.scale.setScalar(0.9); pool.material.opacity = 0.25 * k * f;
      }
      if (motif === "orb") {
        glow.position.z = 0.75 + 0.05 * Math.sin(t * 2); glow.scale.setScalar(0.9 * k * (1 + 0.06 * Math.sin(t * 6))); glow.material.opacity = 0.95 * k * f;
        pool.scale.setScalar(2.4 * k); pool.material.opacity = 0.3 * k * f;      // แสงส่องพื้น 20 ฟุต
        if (Math.random() < 0.6 * f) extra.emit({ x: X + rand(-0.2, 0.2), y: rand(-0.2, 0.2), z: 0.75, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(-0.2, 0.2), ttl: 0.8, size: 0.08, size1: 0, color: cs[0] });
      }
      if (motif === "shield") {
        const bk = easeOutBack(seg(t, 0.05, 0.4)), r = 0.95 * bk * (1 + 0.03 * Math.sin(t * 9));
        bubble.scale.set(Math.max(0.001, r), Math.max(0.001, r), Math.max(0.001, r * 0.9)); bubble.material.uniforms.uOpacity.value = 0.85 * Math.min(1, bk) * f;
        if (t > 0.3 && t < 0.36) fx.shake(0.02, 0.15);
      }
      if (motif === "cross") {
        const c = 1 - easeOut(seg(t, 0, 0.55));
        parts[0].scale.setScalar(0.8 + 0.4 * c); parts[0].rotation.z = t * 3; parts[0].material.opacity = 0.9 * k * f;
        for (let q = 1; q < parts.length; q++) {
          const m = parts[q], a = m.userData.a + t * 1.2, dd = 0.3 + 0.9 * c;
          m.position.set(X + Math.cos(a) * (dd + 0.15), Math.sin(a) * (dd + 0.15), 0.5); m.rotation.z = a; m.scale.set(0.3, 0.05, 1); m.material.opacity = 0.95 * k * f;
        }
        glow.position.z = 0.5; glow.scale.setScalar(0.25 + 0.6 * (1 - c)); glow.material.opacity = t > 0.5 ? 0.7 * f : 0;
      }
      if (motif === "heart") {
        const p = Math.pow(Math.max(0, Math.sin(t * 7)), 6);
        icon.scale.setScalar((1.5 + 0.5 * p) * k); icon.material.opacity = (0.65 + 0.35 * p) * k * f;
        glow.position.z = 0.88; glow.scale.setScalar(0.6 + 0.4 * p); glow.material.opacity = 0.5 * p * f;
        if (p > 0.9 && Math.random() < 0.5) for (let i = 0; i < 10; i++) { const a = rand(0, TAU); extra.emit({ x: X + Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: 0.9, vx: Math.cos(a) * 1, vy: Math.sin(a) * 1, drag: 2, ttl: 0.5, size: 0.07, size1: 0, color: C("#ff9ab0") }); }
      }
      if (motif === "leaves" && t < DUR - 0.6) for (let i = 0; i < 3; i++) {
        const a = t * 9 + i * (TAU / 3), h = (t * 1.2 + i * 0.3) % 1.4;
        extra.emit({ x: X + Math.cos(a + h * 3) * 0.35, y: Math.sin(a + h * 3) * 0.35, z: 0.05 + h, ttl: 0.6, size: rand(0.09, 0.14), size1: 0.04, color: Math.random() < 0.7 ? C("#8ee05a") : C("#c8a060") });
      }
      if (motif === "stars" && t < 0.8) for (let i = 0; i < 7; i++) { const a = rand(0, TAU), sp = rand(0.5, 1.6); extra.emit({ x: X, y: 0, z: 0.5, vx: Math.cos(a) * sp * 1.4, vy: Math.sin(a) * sp * 1.4, vz: rand(0.2, 1.2), drag: 1.5, ttl: 0.9, size: rand(0.13, 0.2), size1: 0, color: new THREE.Color().setHSL(Math.random(), 0.9, 0.7) }); }
      if (motif === "stitch" && t < 1.4) for (let i = 0; i < 4; i++) { const a = t * 10 + i * (TAU / 4); extra.emit({ x: X + Math.cos(a) * 0.6, y: Math.sin(a) * 0.6, z: 0.25, ttl: 0.6, size: 0.14, size1: 0, color: C("#ffe39a") }); }
      if (motif === "tremor") {
        pool.scale.setScalar(0.3 + 1.8 * easeOut(seg(t, 0, 0.7))); pool.material.opacity = 0.45 * (1 - seg(t, 0, 0.9));
        if (t > 0.05 && t < 0.1) fx.shake(0.06, 0.6);
        if (t < 0.9 && Math.random() < 0.7) { const a = rand(0, TAU), r = rand(0.3, 1.2); extra.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.03, vz: rand(0.5, 1.2), grav: -4, ttl: 0.5, size: 0.06, size1: 0.02, color: C("#a08a70"), alpha: 1 }); }
      }
    },
  };
}

// แสงเริงระบำ: ลูกแสง 4 ดวงลอยวนเหนือจุด
function spLights(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const orbs = [0, 1, 2, 3].map((i) => ({ m: fx.add(plane(T.glow, i % 2 ? cs[0] : cs[1], 0.45, 0)), ph: i * Math.PI / 2 }));
  const dust = fx.particles(200);
  return {
    duration: 4.5,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.5, 4.3);
      for (const o of orbs) {
        const a = t * 0.9 + o.ph, r = 0.75 + 0.15 * Math.sin(t * 2 + o.ph);
        o.m.position.set(X + Math.cos(a) * r, Math.sin(a) * r, 0.6 + 0.12 * Math.sin(t * 3 + o.ph));
        o.m.scale.setScalar(0.45 * (1 + 0.15 * Math.sin(t * 7 + o.ph))); o.m.material.opacity = k * f;
        if (Math.random() < 0.8 * f) dust.emit({ x: o.m.position.x, y: o.m.position.y, z: o.m.position.z, vz: -0.15, ttl: 0.8, size: 0.12, size1: 0, color: cs[0] });
      }
    },
  };
}

// มือเวท: มือโปร่งแสงเรืองแสงลอยมา ค้างสักพัก แล้วจาง
function spHand(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const mat = fx.track(new THREE.MeshBasicMaterial({ color: cs[1], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const g = new THREE.Group(); g.position.set(X, 0, 0.5); fx.root.add(g);
  g.add(new THREE.Mesh(fx.track(new THREE.CircleGeometry(0.16, 20)), mat));
  [[-0.12, 0.2, 0.05, 0.16], [-0.04, 0.24, 0.045, 0.2], [0.04, 0.24, 0.045, 0.2], [0.11, 0.2, 0.04, 0.16]].forEach(([x, y, w, h]) => { const f = new THREE.Mesh(fx.track(new THREE.PlaneGeometry(w, h)), mat); f.position.set(x, y + h / 2 - 0.08, 0); g.add(f); });
  const th = new THREE.Mesh(fx.track(new THREE.PlaneGeometry(0.05, 0.14)), mat); th.position.set(-0.17, 0.0, 0); th.rotation.z = 0.7; g.add(th);
  const glow = fx.add(plane(T.glow, cs[1], 0.5, 0)); glow.position.set(X, 0, 0.49);
  const dust = fx.particles(150);
  return {
    duration: 3.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 2.4, 3.0);
      g.position.z = 0.5 + 0.06 * Math.sin(t * 2.5); g.rotation.z = Math.sin(t * 1.5) * 0.15 - Math.PI / 2;
      g.scale.setScalar((0.6 + 0.4 * k) * 2.6); mat.opacity = 0.75 * k * f; glow.scale.setScalar(1.2); glow.material.opacity = 0.5 * k * f;
      if (Math.random() < 0.5 * f) dust.emit({ x: X + rand(-0.15, 0.15), y: rand(-0.15, 0.15), z: 0.45, vz: -0.2, ttl: 0.6, size: 0.04, size1: 0, color: cs[0] });
    },
  };
}

// กระซิบส่งสาร: สายประกายโค้งจากผู้ร่ายไปเป้า
function spWhisper(fx, el) {
  const cs = elc(el);
  const L = fx.travel || 0, from = L >= 0.5 ? 0 : -3, to = L >= 0.5 ? L : 0;
  const ps = fx.particles(500);
  const FLY = Math.max(0.4, Math.min(1.2, (to - from) / 10));
  return {
    duration: FLY + 0.9,
    update(t) {
      if (t > FLY) return;
      for (let i = 0; i < 14; i++) {
        const k = Math.min(1, t / FLY - rand(0, 0.08));
        const x = from + (to - from) * k, y = Math.sin(k * Math.PI * 3) * 0.12, z = 0.4 + Math.sin(k * Math.PI) * 0.3;
        ps.emit({ x, y, z, vx: rand(-0.05, 0.05), vy: rand(-0.05, 0.05), vz: rand(-0.05, 0.05), ttl: rand(0.6, 1.0), size: rand(0.1, 0.16), size1: 0, color: pick3(cs) });
      }
    },
  };
}

// ภาพลวงเล็ก: ลูกบาศก์ 5 ฟุตสีรุ้งระยิบ ขอบเรืองเปลี่ยนสีวน ภาพบิดเบี้ยวเหมือนภาพลวงตา
function spIllusion(fx, el) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const fill = fx.add(plane(T.square, C("#9fd8ff"), 0.5, 0)); fill.position.set(X, 0, 0.012);
  const edges = [[0, 0.5, 1, 0.03], [0, -0.5, 1, 0.03], [0.5, 0, 0.03, 1], [-0.5, 0, 0.03, 1]].map(([x, y, w, h]) => { const m = fx.add(plane(T.glow, C("#ffffff"), 1, 0)); m.position.set(X + x, y, 0.02); m.scale.set(w / 2 + 0.05, h / 2 + 0.05, 1); return m; });
  const rings = [0, 1].map(() => fx.add(plane(T.ring, C("#ffffff"), 0.6, 0)));
  const shimmer = fx.particles(600);
  const col = new THREE.Color();
  return {
    duration: 3.4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 2.6, 3.2);
      fill.material.color.setHSL((t * 0.25) % 1, 0.7, 0.6); fill.material.opacity = (0.3 + 0.1 * Math.sin(t * 6)) * k * f;
      edges.forEach((m, i) => { m.material.color.setHSL((t * 0.4 + i * 0.25) % 1, 0.9, 0.7); m.material.opacity = 0.95 * k * f; });
      rings.forEach((m, i) => { m.position.set(X, 0, 0.3 + i * 0.3); m.rotation.z = t * (i ? -1 : 1); m.scale.setScalar(0.55 + 0.08 * Math.sin(t * 4 + i)); m.material.color.setHSL((t * 0.3 + i * 0.5) % 1, 0.8, 0.7); m.material.opacity = 0.5 * k * f; });
      for (let i = 0; i < 4; i++) if (Math.random() < 0.9 * f) shimmer.emit({ x: X + rand(-0.5, 0.5), y: rand(-0.5, 0.5), z: rand(0.05, 1), vz: rand(-0.1, 0.3), ttl: rand(0.4, 0.8), size: rand(0.08, 0.14), size1: 0, color: col.setHSL(Math.random(), 0.85, 0.75).clone() });
    },
  };
}

// พลังธรรมชาติ/ธาตุ: druidcraft = ใบไม้หมุนวน + กลิ่นดอกไม้ · elementalism = ลูกธาตุ 4 สีโคจรแล้วแตก
function spNature(fx, kind) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const cols = kind === "elements" ? ["#ff7a1a", "#3fb3ff", "#e8f6ff", "#b08a50"].map((h) => C(h)) : [C("#8ee05a"), C("#c8ff8a"), C("#ffd0e8"), C("#c8a060")];
  const orbs = kind === "elements" ? cols.map((c, i) => ({ m: fx.add(plane(T.glow, c, 0.42, 0)), ph: i * Math.PI / 2, c })) : [];
  const ps = fx.particles(500);
  let popped = false;
  return {
    duration: 2.2,
    update(t) {
      if (kind === "elements") {
        for (const o of orbs) {
          const a = t * 5 + o.ph, r = 0.7 * (1 - seg(t, 0.8, 1.1));
          o.m.position.set(X + Math.cos(a) * r, Math.sin(a) * r, 0.5); o.m.material.opacity = t < 1.1 ? easeOut(seg(t, 0, 0.3)) : 0;
          if (t < 1.1) ps.emit({ x: o.m.position.x, y: o.m.position.y, z: 0.5, ttl: 0.45, size: 0.16, size1: 0, color: o.c });
        }
        if (!popped && t >= 1.1) { popped = true; fx.flash(0.15, 0.2); for (let i = 0; i < 180; i++) { const a = rand(0, TAU), sp = rand(0.6, 2.2); ps.emit({ x: X, y: 0, z: 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(-0.2, 0.8), drag: 1.5, ttl: 0.8, size: 0.14, size1: 0, color: cols[i % 4] }); } }
      } else if (t < 1.5) {
        for (let i = 0; i < 7; i++) { const a = rand(0, TAU), r = rand(0.1, 0.7); ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: rand(0.3, 0.7), ttl: rand(0.9, 1.3), size: rand(0.12, 0.2), size1: 0.05, color: cols[(Math.random() * 4) | 0] }); }
      }
    },
  };
}

// Sorcerous Burst: ลูกพลังธาตุสุ่ม (ไม่ระบุ = สุ่มทุกครั้ง)
const SB_ELS = ["acid", "cold", "fire", "lightning", "poison", "psychic", "thunder"];

const CANTRIP_FX = {
  sp_acid_splash: (fx) => spBurst(fx, "acid"),
  sp_chill_touch: (fx) => spTouch(fx, "necrotic"),
  sp_dancing_lights: (fx) => spLights(fx, "radiant"),
  sp_druidcraft: (fx) => spNature(fx, "leaves"),
  sp_eldritch_blast: (fx) => spBolt(fx, "force", { style: "beam" }),
  sp_elementalism: (fx) => spNature(fx, "elements"),
  sp_fire_bolt: (fx) => spBolt(fx, "fire", { style: "orb", speed: 18 }),
  sp_guidance: (fx) => spBuff(fx, "arcane", "eye"),
  sp_light: (fx) => spBuff(fx, "radiant", "orb"),
  sp_mage_hand: (fx) => spHand(fx, "arcane"),
  sp_mending: (fx) => spBuff(fx, "arcane", "stitch"),
  sp_message: (fx) => spWhisper(fx, "arcane"),
  sp_minor_illusion: (fx) => spIllusion(fx, "arcane"),
  sp_poison_spray: (fx) => spBolt(fx, "poison", { style: "spray" }),
  sp_prestidigitation: (fx) => spBuff(fx, "arcane", "stars"),
  sp_produce_flame: (fx) => spBolt(fx, "fire", { style: "orb", speed: 12, size: 1.1 }),
  sp_ray_of_frost: (fx) => spBolt(fx, "cold", { style: "ray" }),
  sp_resistance: (fx) => spBuff(fx, "arcane", "shield"),
  sp_sacred_flame: (fx) => spPillar(fx, "radiant"),
  sp_shillelagh: (fx) => spBuff(fx, "nature", "leaves"),
  sp_shocking_grasp: (fx) => spTouch(fx, "lightning"),
  sp_sorcerous_burst: (fx) => spBolt(fx, fx.tint && EL[fx.tint] ? fx.tint : SB_ELS[(Math.random() * SB_ELS.length) | 0], { style: "orb", speed: 16 }),
  sp_spare_the_dying: (fx) => spBuff(fx, "radiant", "heart"),
  sp_starry_wisp: (fx) => spBolt(fx, "radiant", { style: "orb", speed: 14, size: 0.9 }),
  sp_thaumaturgy: (fx) => spBuff(fx, "thunder", "tremor"),
  sp_true_strike: (fx) => spBuff(fx, "radiant", "cross"),
  sp_vicious_mockery: (fx) => spMind(fx, "psychic"),
};
Object.assign(SPELL_FX, CANTRIP_FX);

// ===================== Spell FX · แม่แบบเพิ่มสำหรับเวทระดับ 1 =====================
// กรวยจากผู้ร่ายไปทาง +x ยาว len ช่อง กว้าง ~53° (Burning Hands = ไฟ, Color Spray = แสงรุ้ง)
function spCone(fx, el, len, rainbow) {
  const T = textures(), cs = elc(el);
  const half = 0.46;
  const ps = fx.particles(2400), smoke = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
  const fan = fx.add(plane(T.glow, cs[1], 1, 0)); fan.position.set(len * 0.5, 0, 0.02);
  const rune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); rune.position.set(0, 0, 0.015);
  const col = new THREE.Color();
  return {
    duration: 1.9,
    update(t) {
      const k = easeOut(seg(t, 0, 0.12)), f = 1 - seg(t, 0.55, 1.1);
      rune.scale.setScalar(0.5 * k); rune.rotation.z = t * 3; rune.material.opacity = 0.8 * k * (1 - seg(t, 0.5, 0.9));
      fan.scale.set(len * 0.55 * k, len * 0.42 * k, 1); fan.material.opacity = 0.35 * k * f;
      if (t > 0.05 && t < 0.08) fx.shake(0.06, 0.3);
      if (t < 0.6) for (let i = 0; i < 34; i++) {
        const a = rand(-half, half), sp = rand(0.8, 1.1) * len / 0.48;
        const c = rainbow ? col.setHSL(Math.random(), 1, 0.5).clone() : pick3(cs);
        ps.emit({ x: rand(0, 0.15), y: rand(-0.05, 0.05), z: 0.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rainbow ? rand(-0.2, 0.3) : rand(0, 0.8), ttl: rand(0.42, 0.52), size: rand(0.14, 0.26) * (0.6 + len * 0.15), size1: rainbow ? 0.1 : 0.05, color: c, alpha: rainbow ? 0.55 : 1 });
      }
      if (!rainbow && t < 0.7 && Math.random() < 0.8) { const a = rand(-half, half), r = rand(0.3, 1) * len; smoke.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.3, vz: 0.4, ttl: 1.3, size: 0.3, size1: 0.9, color: C("#2a211c"), alpha: 0.4 }); }
    },
  };
}

// ลูกบาศก์/สี่เหลี่ยม size ช่อง · fromSelf = เริ่มจากหน้าผู้ร่ายไปทาง +x (Thunderwave) · kind กำหนดหน้าตา
function spCube(fx, el, size, kind, fromSelf) {
  const T = textures(), cs = elc(el);
  const X = fromSelf ? size / 2 + 0.5 : (fx.travel >= 0.5 ? fx.travel : 0);
  const h = size / 2;
  const fill = fx.add(plane(T.square, cs[1], 1, 0)); fill.position.set(X, 0, 0.012); fill.scale.set(h, h, 1);
  const edges = [[0, h, 2 * h, 0.04], [0, -h, 2 * h, 0.04], [h, 0, 0.04, 2 * h], [-h, 0, 0.04, 2 * h]].map(([x, y, w, hh]) => { const m = fx.add(plane(T.glow, cs[0], 1, 0)); m.position.set(X + x, y, 0.02); m.scale.set(w / 2 + 0.05, hh / 2 + 0.05, 1); return m; });
  const ps = fx.particles(1600), smoke = fx.particles(300, { tex: T.smoke, blending: THREE.NormalBlending });
  const wave = [0, 1, 2].map(() => fx.add(plane(T.glow, cs[0], 1, 0)));
  const persistent = kind === "web" || kind === "fog" || kind === "vines" || kind === "grease" || kind === "faerie" || kind === "ward" || kind === "image" || kind === "rain";
  const DUR = persistent ? 4.5 : 1.6;
  // เถาวัลย์: เส้นเถาสีเขียวเข้มงอกคดเคี้ยวบนพื้น + ใบไม้
  const vines = [];
  if (kind === "vines") {
    for (let i = 0; i < Math.round(size * size * 2.5 + 3); i++) {
      const m = fx.add(plane(T.glow, Math.random() < 0.5 ? C("#4a9a2a") : C("#2f6b1a"), 1, 0, THREE.NormalBlending));
      m.position.set(X + rand(-h, h) * 0.9, rand(-h, h) * 0.9, 0.015); m.rotation.z = rand(0, Math.PI);
      m.userData = { l: rand(0.35, 0.7) * Math.min(1.5, size / 2 + 0.4), d: rand(0, 0.5), w: rand(0.05, 0.08), sp: rand(1, 3) };
      vines.push(m);
    }
  }
  // ใยแมงมุม: เส้นใยขาวพาดไขว้ทั่วพื้นที่
  if (kind === "web") {
    for (let i = 0; i < Math.round(size * 5 + 6); i++) {
      const m = fx.add(plane(T.glow, C("#f4f4f0"), 1, 0, THREE.NormalBlending));
      m.position.set(X + rand(-h, h) * 0.5, rand(-h, h) * 0.5, 0.02 + i * 0.0005); m.rotation.z = rand(0, Math.PI);
      m.userData = { l: size * rand(0.35, 0.5), d: rand(0, 0.4), w: 0.018, sp: 0 };
      vines.push(m);
    }
  }
  const vmat = vines.length ? { set opacity(v) { for (const m of vines) m.userData.op = v; } } : null;
  let fired = false;
  return {
    duration: DUR,
    update(t) {
      const k = easeOut(seg(t, 0, 0.3)), f = 1 - seg(t, DUR - 1.0, DUR - 0.2);
      const base = kind === "grease" ? 0.55 : kind === "fog" ? 0 : kind === "thunder" ? 0.25 : 0.18;
      fill.material.opacity = base * k * f;
      if (kind === "grease") fill.material.color.setRGB(0.35 + 0.1 * Math.sin(t * 3), 0.3, 0.12);
      for (const m of edges) m.material.opacity = (kind === "fog" ? 0.15 : 0.75) * k * f;
      if (kind === "thunder") {
        if (!fired && t > 0.05) { fired = true; fx.shake(0.14, 0.4); fx.flash(0.2, 0.2); }
        wave.forEach((m, i) => { const w = seg(t, i * 0.08, 0.45 + i * 0.08); m.position.set(0.5 + size * easeOut(w), 0, 0.3); m.scale.set(0.12, h * (0.6 + 0.4 * w), 1); m.material.opacity = 0.9 * (1 - w); });
        if (t < 0.45) for (let i = 0; i < 20; i++) ps.emit({ x: 0.5, y: rand(-h, h), z: rand(0.05, 0.6), vx: rand(3, 6) * size / 3, vy: rand(-0.4, 0.4), drag: 2, ttl: rand(0.3, 0.5), size: rand(0.08, 0.15), size1: 0, color: pick3(cs) });
      }
      if (kind === "fog" && t < DUR - 1) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * h * 0.9; smoke.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0, 0.4), vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.1), vz: 0.05, ttl: rand(1.8, 2.6), size: 0.7 * Math.max(1, size / 3), size1: 1.6 * Math.max(1, size / 3), color: C("#dfe6ea"), alpha: 0.42 }); }
      if (kind === "faerie" && t < DUR - 0.8) for (let i = 0; i < 6; i++) ps.emit({ x: X + rand(-h, h), y: rand(-h, h), z: rand(0.05, 0.8), vz: rand(-0.1, 0.2), ttl: rand(0.6, 1), size: rand(0.08, 0.14), size1: 0, color: new THREE.Color().setHSL([0.75, 0.3, 0.12][(Math.random() * 3) | 0], 0.9, 0.7) });
      if (kind === "ward" && t < DUR - 0.8) { const a = t * 3; for (let i = 0; i < 4; i++) ps.emit({ x: X + Math.cos(a + i * 1.57) * h, y: Math.sin(a + i * 1.57) * h, z: 0.3, ttl: 0.6, size: 0.12, size1: 0, color: cs[0] }); }
      if (kind === "image" && t < DUR - 0.8) for (let i = 0; i < 3; i++) ps.emit({ x: X + rand(-h, h), y: rand(-h, h), z: rand(0.05, 1), ttl: 0.6, size: 0.1, size1: 0, color: new THREE.Color().setHSL(Math.random(), 0.8, 0.75) });
      if (kind === "rain" && t < DUR - 1) for (let i = 0; i < 12; i++) ps.emit({ x: X + rand(-h, h), y: rand(-h, h), z: 2, vz: -4, ttl: 0.5, size: 0.05, size1: 0.03, color: C("#9fe0ff") });
      if (kind === "grease" && Math.random() < 0.3 * f) ps.emit({ x: X + rand(-h, h), y: rand(-h, h), z: 0.02, vz: 0.1, ttl: 0.8, size: 0.08, size1: 0.12, color: C("#d0b060") });
      for (const v of vines) { const g = easeOut(seg(t, v.userData.d, v.userData.d + 0.5)); v.scale.set(Math.max(0.001, v.userData.l * g), v.userData.w, 1); v.rotation.z += Math.sin(t * v.userData.sp) * 0.003; v.material.opacity = 0.85 * g * f; }
      if (kind === "vines" && t < DUR - 1 && Math.random() < 0.6) ps.emit({ x: X + rand(-h, h), y: rand(-h, h), z: 0.03, vz: rand(0.1, 0.3), ttl: 0.8, size: rand(0.08, 0.12), size1: 0.04, color: C("#8ee05a") });
    },
  };
}

// ลูกดอกพลัง 3 ดอกโค้งไปหาเป้า (Magic Missile)
function spMissiles(fx, el, n = 3) {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0, from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0;
  const darts = Array.from({ length: n }, (_, i) => ({ c: comet(fx, cs, 0.35), d: i * 0.1, side: (i - (n - 1) / 2) * 1.6 }));
  const trail = fx.particles(1200);
  const hits = darts.map(() => elementHit(fx, el, 0.55));
  const FLY = Math.max(0.35, Math.min(0.9, (to - from) / 12));
  const fired = darts.map(() => false);
  const P = (k, side) => new THREE.Vector3(from + (to - from) * k, Math.sin(k * Math.PI) * side, 0.35 + Math.sin(k * Math.PI) * 0.6);
  return {
    duration: FLY + 1.4,
    update(t) {
      darts.forEach((dd, i) => {
        const k = seg(t, dd.d, dd.d + FLY), on = k > 0 && k < 1 ? 1 : 0;
        const p = P(k, dd.side), q = P(Math.min(1, k + 0.02), dd.side);
        dd.c.g.rotation.z = Math.atan2(q.y - p.y, q.x - p.x);
        dd.c.set(p.x, p.z, on, t); dd.c.g.position.y = p.y;
        if (on) for (let j = 0; j < 6; j++) trail.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2), ttl: rand(0.2, 0.4), size: rand(0.1, 0.18), size1: 0.01, color: pick3(cs) });
        if (!fired[i] && k >= 1) { fired[i] = true; hits[i].fire(to + rand(-0.1, 0.1), rand(-0.1, 0.1), 0.35, t); }
        hits[i].update(t);
      });
    },
  };
}

// รอยสาป/เครื่องหมายลอยเหนือเป้า (Hex = ดวงตาสาปเขียวม่วง, Hunter's Mark = เป้าเล็งแดง, Bane = โซ่ดำ)
function spMark(fx, el, kind) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const sig = fx.add(plane(T.sigil, cs[1], 0.01, 0)); sig.position.set(X, 0, 1.0);
  const ring = fx.add(plane(T.ring, cs[0], 0.01, 0)); ring.position.set(X, 0, 0.02);
  const glow = fx.add(plane(T.glow, cs[1], 0.01, 0)); glow.position.set(X, 0, 1.0);
  const drip = fx.particles(500);
  const bars = kind === "target" ? [0, 1, 2, 3].map((i) => { const m = fx.add(plane(T.glow, cs[0], 1, 0)); m.userData.a = i * Math.PI / 2 + Math.PI / 4; return m; }) : [];
  return {
    duration: 2.6,
    update(t) {
      const k = easeOutBack(seg(t, 0, 0.4)), f = 1 - seg(t, 1.9, 2.5);
      sig.scale.setScalar(Math.max(0.001, 1.15 * k)); sig.rotation.z = t * (kind === "eye" ? -1.5 : 2); sig.material.opacity = 0.95 * Math.min(1, k) * f;
      sig.position.z = 1.0 - 0.6 * easeOut(seg(t, 0.4, 0.9));
      glow.position.z = sig.position.z - 0.01; glow.scale.setScalar(1.3 + 0.1 * Math.sin(t * 6)); glow.material.opacity = 0.6 * Math.min(1, k) * f;
      const rk = seg(t, 0.85, 1.4); ring.scale.setScalar(0.2 + 1.3 * easeOut(rk)); ring.material.opacity = t > 0.85 ? 0.8 * (1 - rk) : 0;
      if (t > 0.85 && t < 0.9) { fx.shake(0.04, 0.2); fx.flash(0.1, 0.15); }
      if (t < 1.9) for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = rand(0.1, 0.6); drip.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: sig.position.z, vz: kind === "eye" ? -rand(0.4, 0.8) : rand(0.2, 0.5), ttl: rand(0.5, 0.9), size: rand(0.07, 0.12), size1: 0.02, color: pick3(cs) }); }
      for (const b of bars) { const c = 1 - easeOut(seg(t, 0.2, 0.8)), a = b.userData.a, d = 0.35 + 0.8 * c; b.position.set(X + Math.cos(a) * d, Math.sin(a) * d, 0.5); b.rotation.z = a; b.scale.set(0.25, 0.05, 1); b.material.opacity = 0.95 * Math.min(1, k) * f; }
    },
  };
}

// สไมท์: อาวุธลุกเป็นแสงแล้วฟาดลง (แสงวาบ เสาแสง คลื่นกระแทก ตามธาตุ)
function spSmite(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const H = Math.min(4, fx.zCap);
  const blade = fx.add(plane(T.glow, cs[0], 1, 0));
  const col = fx.add(beam(cs[1], 0)); col.position.x = X; col.scale.set(0.001, 0.001, H);
  const hit = elementHit(fx, el, 1.4);
  const HIT = 0.35; let fired = false;
  return {
    duration: 1.8,
    update(t) {
      // ดาบแสงฟาดจากบนลงล่าง (ยืดยาวแล้วกวาดลง)
      const sw = seg(t, 0.05, HIT);
      blade.position.set(X - 0.6 + 0.6 * sw, 0, 0.6 + 1.6 * (1 - sw)); blade.rotation.z = -0.9 + 0.9 * sw; blade.scale.set(0.9, 0.08, 1); blade.material.opacity = t < HIT + 0.05 ? 0.95 * seg(t, 0, 0.1) : 0;
      const ck = seg(t, HIT, HIT + 0.1), cf = 1 - seg(t, HIT + 0.2, HIT + 0.8);
      col.scale.set(0.45 * ck + 0.001, 0.45 * ck + 0.001, H); col.material.opacity = 0.8 * ck * cf;
      if (!fired && t >= HIT) { fired = true; hit.fire(X, 0, 0.3, t); fx.shake(0.12, 0.35); fx.flash(0.3, 0.25); }
      hit.update(t);
    },
  };
}

// สัมผัส/ตรวจจับ: คลื่นเรดาร์แผ่จากตัวผู้ร่ายถึงรัศมี R ช่อง (Detect Magic 30 ฟุต ฯลฯ)
function spScan(fx, el, R = 6) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const rings = [0, 1, 2].map(() => { const m = fx.add(plane(T.ring, cs[1], 0.01, 0)); m.position.set(X, 0, 0.02); return m; });
  const eye = fx.add(plane(T.sigil, cs[0], 0.01, 0)); eye.position.set(X, 0, 0.015);
  const glints = fx.particles(400);
  return {
    duration: 2.6,
    update(t) {
      const k = easeOut(seg(t, 0, 0.3)), f = 1 - seg(t, 1.9, 2.5);
      eye.scale.setScalar(0.6 * k); eye.rotation.z = t; eye.material.opacity = 0.85 * k * f;
      rings.forEach((m, i) => { const w = ((t * 0.7 + i / 3) % 1); m.scale.setScalar(0.2 + R * w); m.material.opacity = 0.6 * (1 - w) * k * f; });
      if (Math.random() < 0.7 * f) { const a = rand(0, TAU), r = rand(0.5, R); glints.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: 0.3, ttl: 0.6, size: 0.1, size1: 0, color: cs[0] }); }
    },
  };
}

// อัญเชิญ: ประตูวงเวทหมุน แสงพุ่ง แล้วร่างวิญญาณ (ลูกแสงมีปีก/กล่องลอย) ปรากฏ
function spSummon(fx, el, kind) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const gate = fx.add(plane(T.sigil, cs[1], 0.01, 0)); gate.position.set(X, 0, 0.015);
  const col = fx.add(beam(cs[1], 0)); col.position.x = X; col.scale.set(0.001, 0.001, 2);
  const body = fx.add(plane(T.glow, cs[0], 0.01, 0));
  const wings = kind === "familiar" ? [1, -1].map((s) => { const m = fx.add(plane(T.glow, cs[1], 1, 0)); m.userData.s = s; return m; }) : [];
  const disk = kind === "disk" ? fx.add(plane(T.ring, cs[0], 0.01, 0)) : null;
  const ps = fx.particles(600);
  return {
    duration: 3.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 2.4, 3.0);
      gate.scale.setScalar(1.4 * k); gate.rotation.z = t * 2; gate.material.opacity = 0.9 * k * (1 - seg(t, 1.2, 2.0));
      const ck = seg(t, 0.4, 0.55), cf = 1 - seg(t, 0.7, 1.3);
      col.scale.set(0.35 * ck + 0.001, 0.35 * ck + 0.001, 2); col.material.opacity = 0.7 * ck * cf;
      if (t > 0.45 && t < 0.5) fx.flash(0.15, 0.2);
      const bk = easeOutBack(seg(t, 0.5, 0.9)), z = 0.5 + 0.08 * Math.sin(t * 3);
      body.position.set(X, 0, kind === "disk" ? 0.4 : z); body.scale.setScalar(Math.max(0.001, (kind === "servant" ? 0.6 : 0.5) * bk)); body.material.opacity = 0.45 * Math.min(1, bk) * f;
      for (const w of wings) { const fl = Math.sin(t * 14) * 0.4; w.position.set(X, w.userData.s * 0.22, z); w.rotation.z = w.userData.s * (0.6 + fl); w.scale.set(0.45 * bk, 0.11, 1); w.material.opacity = 0.8 * Math.min(1, bk) * f; }
      if (disk) { disk.position.set(X, 0, 0.35); disk.scale.setScalar(Math.max(0.001, 0.9 * bk)); disk.rotation.z = t; disk.material.opacity = 0.9 * Math.min(1, bk) * f; }
      if (t < 1.2) for (let i = 0; i < 5; i++) { const a = rand(0, TAU), r = rand(0.2, 0.9); ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: rand(0.6, 1.4), ttl: rand(0.5, 0.9), size: rand(0.07, 0.12), size1: 0, color: pick3(cs) }); }
    },
  };
}

// โล่พลังหกเหลี่ยมโผล่หน้าผู้ร่าย (Shield) / ชุดเกราะเวท (Mage Armor)
function spWard(fx, el, kind) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const bub = fx.add(fresnelSphere(EL[el] ? EL[el][1] : "#9fd8ff", 0)); bub.position.set(X, 0, 0);
  const hex = [];
  for (let i = 0; i < 6; i++) { const m = fx.add(plane(T.glow, cs[0], 1, 0)); m.userData.a = (i / 6) * TAU; hex.push(m); }
  const ps = fx.particles(300);
  return {
    duration: 2.2,
    update(t) {
      const k = easeOutBack(seg(t, 0, 0.25)), f = 1 - seg(t, 1.5, 2.1);
      const r = (kind === "armor" ? 0.55 : 0.85) * k;
      bub.scale.set(Math.max(0.001, r), Math.max(0.001, r), Math.max(0.001, r * (kind === "armor" ? 1.4 : 0.9))); bub.material.uniforms.uOpacity.value = 1.0 * Math.min(1, k) * f;
      for (const m of hex) { const a = m.userData.a + t * 0.8, rr = r * 0.95; m.position.set(X + Math.cos(a) * rr, Math.sin(a) * rr, 0.45); m.rotation.z = a + Math.PI / 2; m.scale.set(rr * 0.56, 0.07, 1); m.material.opacity = 0.9 * Math.min(1, k) * f; }
      if (t > 0.2 && t < 0.25) { fx.flash(0.12, 0.15); fx.shake(0.04, 0.2); }
      if (t < 1.3 && Math.random() < 0.8) { const a = rand(0, TAU); ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.8), vz: 0.3, ttl: 0.6, size: 0.08, size1: 0, color: cs[0] }); }
    },
  };
}

const L1_FX = {
  sp_alarm: (fx) => spCube(fx, "arcane", 4, "ward"),
  sp_animal_friendship: (fx) => spBuff(fx, "nature", "leaves"),
  sp_bane: (fx) => spMark(fx, "necrotic", "chain"),
  sp_bless: (fx) => spBuff(fx, "radiant", "eye"),
  sp_burning_hands: (fx) => spCone(fx, "fire", 3),
  sp_charm_person: (fx) => spBuff(fx, "psychic", "stars"),
  sp_chromatic_orb: (fx) => spBolt(fx, fx.tint && EL[fx.tint] ? fx.tint : ["acid", "cold", "fire", "lightning", "poison", "thunder"][(Math.random() * 6) | 0], { style: "orb", speed: 14, size: 1.3 }),
  sp_color_spray: (fx) => spCone(fx, "arcane", 3, true),
  sp_command: (fx) => spMind(fx, "radiant"),
  sp_comprehend_languages: (fx) => spScan(fx, "arcane", 2),
  sp_create_or_destroy_water: (fx) => spCube(fx, "cold", 6, "rain"),
  sp_cure_wounds: (fx) => SPELL_FX.heal(fx),
  sp_detect_evil_and_good: (fx) => spScan(fx, "radiant", 6),
  sp_detect_magic: (fx) => spScan(fx, "arcane", 6),
  sp_detect_poison_and_disease: (fx) => spScan(fx, "poison", 6),
  sp_disguise_self: (fx) => spIllusion(fx, "arcane"),
  sp_dissonant_whispers: (fx) => spMind(fx, "psychic"),
  sp_divine_favor: (fx) => spBuff(fx, "radiant", "cross"),
  sp_divine_smite: (fx) => spSmite(fx, "radiant"),
  sp_ensnaring_strike: (fx) => spCube(fx, "nature", 1, "vines"),
  sp_entangle: (fx) => spCube(fx, "nature", 4, "vines"),
  sp_expeditious_retreat: (fx) => spBuff(fx, "arcane", "leaves"),
  sp_faerie_fire: (fx) => spCube(fx, "arcane", 4, "faerie"),
  sp_false_life: (fx) => spBuff(fx, "necrotic", "heart"),
  sp_feather_fall: (fx) => spBuff(fx, "arcane", "stars"),
  sp_find_familiar: (fx) => spSummon(fx, "arcane", "familiar"),
  sp_floating_disk: (fx) => spSummon(fx, "force", "disk"),
  sp_fog_cloud: (fx) => spCube(fx, "cold", 8, "fog"),
  sp_goodberry: (fx) => spNature(fx, "leaves"),
  sp_grease: (fx) => spCube(fx, "acid", 2, "grease"),
  sp_guiding_bolt: (fx) => spBolt(fx, "radiant", { style: "orb", speed: 16, size: 1.4 }),
  sp_healing_word: (fx) => SPELL_FX.heal(fx),
  sp_hellish_rebuke: (fx) => spPillar(fx, "fire"),
  sp_heroism: (fx) => spBuff(fx, "radiant", "shield"),
  sp_hex: (fx) => spMark(fx, "poison", "eye"),
  sp_hideous_laughter: (fx) => spMind(fx, "psychic"),
  sp_hunters_mark: (fx) => spMark(fx, "fire", "target"),
  sp_ice_knife: (fx) => spBolt(fx, "cold", { style: "orb", speed: 18, size: 1.1 }),
  sp_identify: (fx) => spScan(fx, "arcane", 1.5),
  sp_illusory_script: (fx) => spBuff(fx, "arcane", "stitch"),
  sp_inflict_wounds: (fx) => spTouch(fx, "necrotic"),
  sp_jump: (fx) => spBuff(fx, "arcane", "tremor"),
  sp_longstrider: (fx) => spBuff(fx, "nature", "leaves"),
  sp_mage_armor: (fx) => spWard(fx, "arcane", "armor"),
  sp_magic_missile: (fx) => spMissiles(fx, "force", 3),
  sp_protection_from_evil_and_good: (fx) => spBuff(fx, "radiant", "shield"),
  sp_purify_food_and_drink: (fx) => spBuff(fx, "radiant", "stars"),
  sp_ray_of_sickness: (fx) => spBolt(fx, "poison", { style: "ray" }),
  sp_sanctuary: (fx) => spWard(fx, "radiant", "shield"),
  sp_searing_smite: (fx) => spSmite(fx, "fire"),
  sp_shield: (fx) => spWard(fx, "force", "shield"),
  sp_shield_of_faith: (fx) => spBuff(fx, "radiant", "shield"),
  sp_silent_image: (fx) => spCube(fx, "arcane", 3, "image"),
  sp_sleep: (fx) => spCube(fx, "psychic", 2, "faerie"),
  sp_speak_with_animals: (fx) => spScan(fx, "nature", 2),
  sp_thunderwave: (fx) => spCube(fx, "thunder", 3, "thunder", true),
  sp_unseen_servant: (fx) => spSummon(fx, "arcane", "servant"),
};
Object.assign(SPELL_FX, L1_FX);

// ===================== Spell FX · แม่แบบเพิ่มสำหรับเวทระดับ 2 =====================
// เส้นตรงจากผู้ร่าย (Gust of Wind ยาว 60 ฟุต กว้าง 10 ฟุต): ลมกรรโชกเป็นเส้นพัดไปทาง +x
function spLine(fx, el, len, wid) {
  const T = textures(), cs = elc(el);
  const ps = fx.particles(2000), dust = fx.particles(200, { tex: T.smoke, blending: THREE.NormalBlending });
  const band = fx.add(plane(T.square, cs[1], 1, 0)); band.position.set(len / 2 + 0.3, 0, 0.012);
  const streaks = Array.from({ length: 10 }, () => ({ m: fx.add(plane(T.glow, cs[0], 1, 0)), y: rand(-wid / 2, wid / 2), d: rand(0, 1), sp: rand(0.8, 1.3) }));
  return {
    duration: 3.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.3)), f = 1 - seg(t, 2.4, 3.0);
      band.scale.set(len / 2 * k, wid / 2, 1); band.material.opacity = 0.12 * k * f;
      for (const s of streaks) { const p = ((t * s.sp + s.d) % 1); s.m.position.set(0.3 + p * len, s.y, 0.3); s.m.scale.set(0.6, 0.025, 1); s.m.material.opacity = 0.8 * Math.sin(p * Math.PI) * k * f; }
      if (t < 2.4) for (let i = 0; i < 12; i++) ps.emit({ x: 0.3, y: rand(-wid / 2, wid / 2), z: rand(0.05, 0.7), vx: rand(5, 8) * len / 12, vy: rand(-0.2, 0.2), ttl: rand(0.6, 1), size: rand(0.05, 0.1), size1: 0.02, color: pick3(cs), alpha: 0.8 });
      if (t < 2.4 && Math.random() < 0.6) dust.emit({ x: rand(0.3, len), y: rand(-wid / 2, wid / 2), z: 0.05, vx: 3, ttl: 0.8, size: 0.2, size1: 0.6, color: C("#cbbfa8"), alpha: 0.3 });
      if (t > 0.05 && t < 0.1) fx.shake(0.04, 0.4);
    },
  };
}

// หลายลำแสงยิงทีละลำ (Scorching Ray 3 ลำ)
function spRays(fx, el, n = 3) {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0, from = L >= 0.5 ? 0 : -4, to = L >= 0.5 ? L : 0, dist = to - from;
  const beams = Array.from({ length: n }, (_, i) => ({ o: fx.add(plane(T.glow, cs[1], 1, 0)), c: fx.add(plane(T.glow, cs[0], 1, 0)), t0: 0.2 + i * 0.22, off: (i - (n - 1) / 2) * 0.15, hit: elementHit(fx, el, 0.8), fired: false }));
  const charge = fx.particles(300), trail = fx.particles(800);
  return {
    duration: 0.2 + n * 0.22 + 1.2,
    update(t) {
      if (t < 0.25) for (let i = 0; i < 8; i++) { const a = rand(0, TAU), r = rand(0.3, 0.6); charge.emit({ x: from + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.35, vx: -Math.cos(a) * r * 4, vy: -Math.sin(a) * r * 4, ttl: 0.2, size: 0.08, size1: 0.01, color: pick3(cs) }); }
      for (const b of beams) {
        const k = easeOut(seg(t, b.t0, b.t0 + 0.08)), f = 1 - seg(t, b.t0 + 0.15, b.t0 + 0.4);
        const ty = b.off * 2, len = dist * k, ang = Math.atan2(ty, dist);
        for (const [m, w, op] of [[b.o, 0.13, 0.85], [b.c, 0.05, 1]]) { m.position.set(from + Math.cos(ang) * len / 2, Math.sin(ang) * len / 2, 0.35); m.rotation.z = ang; m.scale.set(Math.max(0.001, len / 2), w, 1); m.material.opacity = op * f * (k > 0 ? 1 : 0); }
        if (k > 0 && f > 0) for (let i = 0; i < 4; i++) { const q = rand(0, 1) * len; trail.emit({ x: from + Math.cos(ang) * q, y: Math.sin(ang) * q, z: 0.35, vz: 0.4, ttl: 0.35, size: 0.12, size1: 0.02, color: pick3(cs) }); }
        if (!b.fired && t >= b.t0 + 0.08) { b.fired = true; b.hit.fire(to, ty, 0.35, t); }
        b.hit.update(t);
      }
    },
  };
}

// ทรงกลมความมืด / ความเงียบ / ม่านพลัง (Darkness, Silence) รัศมี R ช่อง
function spDome(fx, color, R, kind) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const dark = kind === "dark";
  const disc = fx.add(plane(T.disc, C(color), 0.01, 0, dark ? THREE.NormalBlending : THREE.AdditiveBlending)); disc.position.set(X, 0, 0.03);
  const ring = fx.add(plane(T.ring, C(dark ? "#5a2a9a" : "#cfd8ff"), 0.01, 0)); ring.position.set(X, 0, 0.035);
  const smoke = fx.particles(400, { tex: T.smoke, blending: THREE.NormalBlending }), sp = fx.particles(300);
  return {
    duration: 4.5,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.6, 4.4);
      disc.scale.setScalar(R * 1.05 * k); disc.material.opacity = (dark ? 0.92 : 0.25) * k * f;
      ring.scale.setScalar(R * k); ring.rotation.z = t * 0.3; ring.material.opacity = 0.7 * k * f;
      if (dark && t < 3.6) for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = R * rand(0.85, 1.05); smoke.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vx: Math.cos(a) * 0.15, vy: Math.sin(a) * 0.15, vz: 0.1, ttl: rand(1.2, 1.8), size: 0.4, size1: 0.9, color: C("#0a0410"), alpha: 0.6 }); }
      if (!dark && t < 3.6 && Math.random() < 0.6) { const a = rand(0, TAU), r = R * Math.sqrt(Math.random()); sp.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.4, vz: -0.1, ttl: 1.2, size: 0.08, size1: 0, color: C("#e8eeff") }); }
    },
  };
}

// วาร์ป (Misty Step): หมอกเงินระเบิดที่จุดเดิม แล้วโผล่ที่ปลายทาง
function spTeleport(fx, el) {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0, A = 0, B = L >= 0.5 ? L : 3;
  const mist = fx.particles(500, { tex: T.smoke, blending: THREE.NormalBlending }), sp = fx.particles(600);
  const rings = [A, B].map((x) => { const m = fx.add(plane(T.ring, cs[0], 0.01, 0)); m.position.set(x, 0, 0.03); return m; });
  const trail = fx.particles(300);
  const puff = (x, n) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(0.3, 1.2); mist.emit({ x, y: 0, z: rand(0.1, 0.6), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0, 0.4), drag: 2, ttl: rand(0.8, 1.3), size: 0.3, size1: 0.8, color: C("#d8e4f0"), alpha: 0.6 }); sp.emit({ x, y: 0, z: 0.4, vx: Math.cos(a) * s * 1.5, vy: Math.sin(a) * s * 1.5, vz: rand(0, 1), drag: 1.5, ttl: 0.7, size: 0.09, size1: 0, color: cs[0] }); } };
  let a1 = false, a2 = false;
  return {
    duration: 1.9,
    update(t) {
      if (!a1) { a1 = true; puff(A, 40); fx.flash(0.1, 0.15); }
      if (t < 0.3) for (let i = 0; i < 6; i++) { const k = t / 0.3; trail.emit({ x: A + (B - A) * k + rand(-0.1, 0.1), y: rand(-0.1, 0.1), z: 0.4 + Math.sin(k * Math.PI) * 0.5, ttl: 0.4, size: 0.1, size1: 0, color: cs[1] }); }
      if (!a2 && t > 0.3) { a2 = true; puff(B, 50); fx.shake(0.03, 0.2); }
      rings.forEach((m, i) => { const k = seg(t, i * 0.3, i * 0.3 + 0.5); m.scale.setScalar(0.2 + 1.2 * easeOut(k)); m.material.opacity = 0.8 * (1 - k) * (k > 0 ? 1 : 0); });
    },
  };
}

// ภาพซ้อน 3 ร่าง (Mirror Image) / ภาพพร่า (Blur) / ล่องหน (Invisibility)
function spMirror(fx, el, kind) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const n = kind === "mirror" ? 3 : kind === "blur" ? 4 : 1;
  const ghosts = Array.from({ length: n }, (_, i) => ({ m: fx.add(plane(T.glow, cs[i % 2], 0.4, 0)), r: fx.add(plane(T.ring, cs[0], 0.4, 0)), ph: (i / n) * TAU }));
  const sp = fx.particles(500);
  return {
    duration: 2.6,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 1.9, 2.5);
      for (const g of ghosts) {
        const a = g.ph + t * (kind === "blur" ? 6 : 1.5), d = kind === "invis" ? 0 : (kind === "blur" ? 0.12 : 0.55) * k;
        const x = X + Math.cos(a) * d, y = Math.sin(a) * d;
        g.m.position.set(x, y, 0.4); g.r.position.set(x, y, 0.05);
        const op = kind === "invis" ? (1 - seg(t, 0.4, 1.4)) : 0.6;
        g.m.scale.setScalar(0.45); g.m.material.opacity = op * k * f; g.r.scale.setScalar(0.45); g.r.material.opacity = 0.6 * op * k * f;
      }
      if (t < 1.8) for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = rand(0.2, 0.7); sp.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.8), vz: 0.2, ttl: 0.6, size: 0.08, size1: 0, color: new THREE.Color().setHSL(0.55 + rand(-0.1, 0.1), 0.6, 0.8) }); }
    },
  };
}

const L2_FX = {
  sp_acid_arrow: (fx) => spBolt(fx, "acid", { style: "orb", speed: 15, size: 1.2 }),
  sp_aid: (fx) => spBuff(fx, "radiant", "stars"),
  sp_alter_self: (fx) => spMirror(fx, "arcane", "blur"),
  sp_animal_messenger: (fx) => spSummon(fx, "nature", "familiar"),
  sp_arcane_lock: (fx) => spBuff(fx, "arcane", "stitch"),
  sp_arcanists_magic_aura: (fx) => spBuff(fx, "arcane", "stars"),
  sp_augury: (fx) => spScan(fx, "radiant", 1.5),
  sp_barkskin: (fx) => spWard(fx, "nature", "armor"),
  sp_blindnessdeafness: (fx) => spMark(fx, "necrotic", "eye"),
  sp_blur: (fx) => spMirror(fx, "arcane", "blur"),
  sp_calm_emotions: (fx) => spScan(fx, "psychic", 4),
  sp_continual_flame: (fx) => spBuff(fx, "fire", "orb"),
  sp_darkness: (fx) => spDome(fx, "#050208", 3, "dark"),
  sp_darkvision: (fx) => spBuff(fx, "necrotic", "eye"),
  sp_detect_thoughts: (fx) => spScan(fx, "psychic", 6),
  sp_dragons_breath: (fx) => spCone(fx, fx.tint && EL[fx.tint] ? fx.tint : ["acid", "cold", "fire", "lightning", "poison"][(Math.random() * 5) | 0], 3),
  sp_enhance_ability: (fx) => spBuff(fx, "radiant", "cross"),
  sp_enlargereduce: (fx) => spBuff(fx, "arcane", "tremor"),
  sp_enthrall: (fx) => spMind(fx, "psychic"),
  sp_find_steed: (fx) => spSummon(fx, "radiant", "servant"),
  sp_find_traps: (fx) => spScan(fx, "arcane", 6),
  sp_flame_blade: (fx) => spSmite(fx, "fire"),
  sp_flaming_sphere: (fx) => spBolt(fx, "fire", { style: "orb", speed: 6, size: 1.8 }),
  sp_gentle_repose: (fx) => spBuff(fx, "radiant", "stitch"),
  sp_gust_of_wind: (fx) => spLine(fx, "arcane", 12, 2),
  sp_heat_metal: (fx) => spMark(fx, "fire", "chain"),
  sp_hold_person: (fx) => spMark(fx, "arcane", "chain"),
  sp_invisibility: (fx) => spMirror(fx, "arcane", "invis"),
  sp_knock: (fx) => spBuff(fx, "thunder", "tremor"),
  sp_lesser_restoration: (fx) => SPELL_FX.cleanse(fx),
  sp_levitate: (fx) => spBuff(fx, "arcane", "orb"),
  sp_locate_animals_or_plants: (fx) => spScan(fx, "nature", 8),
  sp_locate_object: (fx) => spScan(fx, "arcane", 8),
  sp_magic_mouth: (fx) => spBuff(fx, "arcane", "stars"),
  sp_magic_weapon: (fx) => spBuff(fx, "arcane", "cross"),
  sp_mind_spike: (fx) => spRays(fx, "psychic", 1),
  sp_mirror_image: (fx) => spMirror(fx, "arcane", "mirror"),
  sp_misty_step: (fx) => spTeleport(fx, "arcane"),
  sp_moonbeam: (fx) => spPillar(fx, "cold"),
  sp_pass_without_trace: (fx) => spDome(fx, "#9fb0a0", 6, "light"),
  sp_phantasmal_force: (fx) => spMind(fx, "psychic"),
  sp_prayer_of_healing: (fx) => SPELL_FX.massheal(fx),
  sp_protection_from_poison: (fx) => spWard(fx, "poison", "armor"),
  sp_ray_of_enfeeblement: (fx) => spBolt(fx, "necrotic", { style: "ray" }),
  sp_rope_trick: (fx) => spSummon(fx, "arcane", "disk"),
  sp_scorching_ray: (fx) => spRays(fx, "fire", 3),
  sp_see_invisibility: (fx) => spBuff(fx, "arcane", "eye"),
  sp_shatter: (fx) => spBurst(fx, "thunder"),
  sp_shining_smite: (fx) => spSmite(fx, "radiant"),
  sp_silence: (fx) => spDome(fx, "#cfd8ff", 4, "light"),
  sp_spider_climb: (fx) => spBuff(fx, "poison", "stitch"),
  sp_spike_growth: (fx) => spCube(fx, "nature", 8, "vines"),
  sp_spiritual_weapon: (fx) => spSmite(fx, "force"),
  sp_suggestion: (fx) => spMind(fx, "psychic"),
  sp_warding_bond: (fx) => spWard(fx, "radiant", "shield"),
  sp_web: (fx) => spCube(fx, "arcane", 4, "web"),
  sp_zone_of_truth: (fx) => spScan(fx, "radiant", 3),
};
Object.assign(SPELL_FX, L2_FX);

// ===================== Spell FX · ระดับ 1 ฉบับสมจริง (ทับแม่แบบเดิมของบางเวท) =====================
// รักษา: แสงทองเขียวหมุนเป็นเกลียวเข้าหาเป้า เสาแสงนุ่ม ดอกแสงบาน ✚ ลอยขึ้น คลื่นพลังชีวิต
function spHeal(fx, power = 1) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const gold = C("#ffe9a0"), green = C("#7dff9a"), white = C("#ffffff"), mint = C("#c8ffd8");
  const col = fx.add(beam(green, 0)); col.position.x = X; col.scale.set(0.001, 0.001, 2.2);
  const sig = fx.add(plane(T.sigil, green, 0.01, 0)); sig.position.set(X, 0, 0.012);
  const bloom = fx.add(plane(T.glow, mint, 0.01, 0)); bloom.position.set(X, 0, 0.45);
  const wave = fx.add(plane(T.ring, gold, 0.01, 0)); wave.position.set(X, 0, 0.02);
  const plus = Array.from({ length: Math.round(5 * power) }, () => { const p = plusMesh(fx, 0x9dffb0, rand(0.1, 0.16)); fx.root.add(p); return { p, a: rand(0, TAU), r: rand(0.2, 0.55), d: rand(0, 0.4), up: rand(0.6, 1.1) }; });
  const spiral = fx.particles(900), motes = fx.particles(500);
  const SP = 0.55;
  return {
    duration: 2.3,
    update(t) {
      const k = easeOut(seg(t, 0, 0.3)), f = 1 - seg(t, 1.5, 2.2);
      sig.scale.setScalar(0.8 * k); sig.rotation.z = t * 1.2; sig.material.opacity = 0.7 * k * f;
      // เกลียวแสงหมุนเข้าหาตัว
      if (t < SP) for (let i = 0; i < 3; i++) {
        const a = t * 14 + i * (TAU / 3), r = 0.9 * (1 - t / SP) + 0.15;
        spiral.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1 + (t / SP) * 0.6, ttl: 0.35, size: rand(0.12, 0.18) * power, size1: 0.02, color: i % 2 ? gold : green });
      }
      const bk = seg(t, SP - 0.05, SP + 0.5);
      bloom.scale.setScalar((0.3 + 0.9 * easeOut(bk)) * power); bloom.material.opacity = t > SP - 0.05 ? 0.85 * (1 - bk) : 0.25 * k;
      const ck = seg(t, SP - 0.1, SP + 0.05), cf = 1 - seg(t, SP + 0.2, SP + 1.0);
      col.scale.set(0.32 * ck * power + 0.001, 0.32 * ck * power + 0.001, 2.2); col.material.opacity = 0.55 * ck * cf;
      const wk = seg(t, SP, SP + 0.7); wave.scale.setScalar(0.2 + 1.4 * power * easeOut(wk)); wave.material.opacity = t > SP ? 0.8 * (1 - wk) : 0;
      if (t > SP && t < SP + 0.05) fx.flash(0.08, 0.2);
      if (t > SP && t < 1.5) for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = rand(0.1, 0.6); motes.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vz: rand(0.6, 1.3), ttl: rand(0.6, 1), size: rand(0.06, 0.1), size1: 0, color: Math.random() < 0.5 ? mint : gold }); }
      for (const q of plus) {
        const kk = seg(t, SP + q.d, SP + q.d + 1.0);
        q.p.position.set(X + Math.cos(q.a) * q.r, Math.sin(q.a) * q.r, 0.3 + q.up * kk);
        q.p.userData.mat.opacity = kk > 0 ? Math.min(1, kk * 6) * (1 - seg(kk, 0.6, 1)) : 0;
      }
    },
  };
}

// กรวยไฟสมจริง: เปลวไฟแบบควันเรืองแสงพุ่งเป็นลิ้น เปลวสว่างแกนกลาง ประกายลอย และรอยไหม้รูปพัดบนพื้น
function spFlameCone(fx, len) {
  const T = textures();
  const cs = elc("fire"), half = 0.46;
  const tongues = fx.particles(1400, { tex: T.smoke }), core = fx.particles(1800), embers = fx.particles(500), smoke = fx.particles(160, { tex: T.smoke, blending: THREE.NormalBlending });
  const scorch = []; for (let i = 0; i < 7; i++) { const m = fx.add(plane(T.disc, C("#1a0d06"), 1, 0, THREE.NormalBlending)); const a = rand(-half, half) * 0.8, r = len * rand(0.35, 0.9); m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.006); m.userData.s = len * rand(0.25, 0.4); scorch.push(m); }
  const heat = fx.add(plane(T.glow, C("#ff7a1a"), 1, 0)); heat.position.set(len * 0.5, 0, 0.02);
  return {
    duration: 2.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.1)), f = 1 - seg(t, 0.55, 1.0);
      heat.scale.set(len * 0.6 * k, len * 0.4 * k, 1); heat.material.opacity = 0.45 * k * f;
      if (t > 0.03 && t < 0.06) { fx.shake(0.08, 0.35); fx.flash(0.12, 0.2); }
      if (t < 0.6) {
        for (let i = 0; i < 14; i++) {
          const a = rand(-half, half), sp = rand(0.8, 1.15) * len / 0.5;
          tongues.emit({ x: rand(0, 0.15), y: rand(-0.05, 0.05), z: 0.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.2, 1.2), ttl: rand(0.45, 0.55), size: rand(0.22, 0.34), size1: 0.6, color: Math.random() < 0.5 ? cs[0] : cs[1], alpha: 0.9 });
        }
        for (let i = 0; i < 34; i++) {
          const a = rand(-half, half), sp = rand(0.75, 1.1) * len / 0.48;
          core.emit({ x: 0.1, y: 0, z: 0.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0, 0.6), ttl: rand(0.42, 0.52), size: rand(0.18, 0.3), size1: 0.05, color: Math.random() < 0.5 ? C("#fff4d0") : cs[0] });
        }
      }
      if (t < 1.2 && Math.random() < 0.9) { const a = rand(-half, half), r = rand(0.3, 1) * len; embers.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0.6, 1.6), ttl: rand(0.8, 1.4), size: 0.05, size1: 0, color: cs[0] }); }
      if (t > 0.2 && t < 1.0 && Math.random() < 0.7) { const a = rand(-half, half), r = rand(0.4, 1) * len; smoke.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.4, vz: 0.5, ttl: 1.5, size: 0.35, size1: 1.1, color: C("#2a211c"), alpha: 0.4 }); }
      for (const m of scorch) { m.scale.setScalar(m.userData.s * easeOut(seg(t, 0.15, 0.5))); m.material.opacity = 0.45 * seg(t, 0.15, 0.4) * (1 - seg(t, 1.4, 2.1)); }
    },
  };
}

// รัศมีพลังรอบตัว: heroism = ออร่าทองลุกขึ้น · speed = เส้นลมพัดรอบตัว + ฝุ่นฟุ้ง · feathers = ขนนกแสงร่วงพลิ้ว
//  berries = ผลเบอร์รีเรืองแสง 10 ลูกโคจร · runes = อักขระโคจรรอบตัว · thorns = เถาหนามพันเป็นเกลียว · mask = หมอกสีหมุนรอบร่าง
function spAura(fx, el, kind) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const sig = fx.add(plane(T.sigil, cs[1], 0.01, 0)); sig.position.set(X, 0, 0.012);
  const glow = fx.add(plane(T.glow, cs[1], 0.01, 0)); glow.position.set(X, 0, 0.3);
  const ps = fx.particles(1500), ps2 = fx.particles(500, { tex: T.smoke });
  const objs = [];
  if (kind === "feathers") for (let i = 0; i < 12; i++) { const m = fx.add(plane(T.glow, i % 3 ? C("#ffffff") : cs[1], 1, 0)); objs.push({ m, x: rand(-0.7, 0.7), y: rand(-0.7, 0.7), z0: rand(1.2, 2.0), sp: rand(0.35, 0.6), ph: rand(0, TAU) }); }
  if (kind === "berries") for (let i = 0; i < 10; i++) { const m = fx.add(plane(T.glow, i % 2 ? C("#d0306a") : C("#8a3ad0"), 0.14, 0)); objs.push({ m, ph: (i / 10) * TAU }); }
  if (kind === "runes") for (let i = 0; i < 8; i++) { const m = fx.add(plane(T.sigil, cs[0], 0.16, 0)); objs.push({ m, ph: (i / 8) * TAU }); }
  if (kind === "thorns") for (let i = 0; i < 3; i++) for (let j = 0; j < 14; j++) { const m = fx.add(plane(T.glow, j % 2 ? C("#3f7a2a") : C("#6aa83a"), 1, 0, THREE.NormalBlending)); objs.push({ m, s: i, j }); }
  const DUR = kind === "berries" ? 3 : 2.4;
  return {
    duration: DUR,
    update(t) {
      const k = easeOut(seg(t, 0, 0.35)), f = 1 - seg(t, DUR - 0.8, DUR - 0.2);
      sig.scale.setScalar(0.7 * k); sig.rotation.z = t; sig.material.opacity = 0.35 * k * f;
      glow.scale.setScalar(0.8 + 0.1 * Math.sin(t * 6)); glow.material.opacity = 0.3 * k * f;
      if (kind === "heroism" && t < DUR - 0.6) for (let i = 0; i < 10; i++) {
        const a = rand(0, TAU), r = rand(0.5, 0.75);
        ps2.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: -Math.cos(a) * 0.15, vy: -Math.sin(a) * 0.15, vz: rand(1, 1.8), ttl: rand(0.5, 0.8), size: rand(0.25, 0.38), size1: 0.05, color: Math.random() < 0.5 ? C("#ffd34a") : C("#fff0b0"), alpha: 0.75 });
      }
      if (kind === "speed" && t < DUR - 0.6) {
        for (let i = 0; i < 6; i++) { const a = t * 10 + i * (TAU / 6), r = 0.8; ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.6), vx: -Math.sin(a) * 2.5, vy: Math.cos(a) * 2.5, drag: 3, ttl: 0.4, size: rand(0.08, 0.12), size1: 0.02, color: Math.random() < 0.5 ? C("#e8f6ff") : cs[1] }); }
        if (Math.random() < 0.5) ps2.emit({ x: X + rand(-0.4, 0.4), y: rand(-0.4, 0.4), z: 0.03, vx: rand(-1, 1), vy: rand(-1, 1), drag: 2, ttl: 0.9, size: 0.2, size1: 0.6, color: C("#8a7a60"), alpha: 0.35 });
      }
      for (const o of objs) {
        if (kind === "feathers") { const z = o.z0 - o.sp * t; o.m.position.set(X + o.x + Math.sin(t * 2 + o.ph) * 0.2, o.y, Math.max(0.05, z)); o.m.rotation.z = Math.sin(t * 3 + o.ph) * 0.8; o.m.scale.set(0.3, 0.09, 1); o.m.material.opacity = 0.9 * k * f; }
        if (kind === "berries") { const a = o.ph + t * 2, r = 0.8 * (1 - 0.6 * seg(t, 1.6, 2.4)); o.m.position.set(X + Math.cos(a) * r, Math.sin(a) * r, 0.4 + 0.1 * Math.sin(t * 4 + o.ph)); o.m.scale.setScalar(0.24 * (1 + 0.2 * Math.sin(t * 8 + o.ph))); o.m.material.opacity = k * f; }
        if (kind === "runes") { const a = o.ph + t * 1.6, r = 0.85; o.m.position.set(X + Math.cos(a) * r, Math.sin(a) * r, 0.4 + 0.1 * Math.sin(t * 3 + o.ph)); o.m.rotation.z = -t * 3; o.m.scale.setScalar(0.28); o.m.material.opacity = 0.9 * k * f; }
        if (kind === "thorns") { const g = seg(t, o.j * 0.025, o.j * 0.025 + 0.2), a = o.j * 0.6 + o.s * (TAU / 3), r = 0.62; o.m.position.set(X + Math.cos(a) * r, Math.sin(a) * r, 0.05 + o.j * 0.05); o.m.rotation.z = a + Math.PI / 2; o.m.scale.set(0.26 * g, 0.06, 1); o.m.material.opacity = 0.9 * g * f; }
      }
      if (kind === "mask" && t < DUR - 0.6) for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.57, r = 0.6; ps2.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.8), ttl: 0.7, size: 0.32, size1: 0.6, color: new THREE.Color().setHSL((t * 0.3 + i * 0.25) % 1, 0.7, 0.6), alpha: 0.55 }); }
      if (kind === "thorns" && t > 0.4 && t < 0.45) { fx.shake(0.06, 0.25); for (let i = 0; i < 40; i++) { const a = rand(0, TAU), s = rand(0.5, 1.6); ps.emit({ x: X, y: 0, z: 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.3, 1.2), grav: -5, ttl: 0.7, size: 0.08, size1: 0.03, color: C("#8ee05a") }); } }
    },
  };
}

// วงเวทเฝ้าระวัง (Alarm): เสาอักขระ 4 มุม คลื่นตรวจจับวิ่งรอบขอบ
function spAlarm(fx, size) {
  const T = textures(), cs = elc("arcane");
  const X = fx.travel >= 0.5 ? fx.travel : 0, h = size / 2;
  const pillars = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => { const b = fx.add(beam(cs[1], 0)); b.position.set(X + x, y, 0); b.scale.set(0.001, 0.001, 1.4); const r = fx.add(plane(T.sigil, cs[0], 0.35, 0)); r.position.set(X + x, y, 0.015); return { b, r }; });
  const edges = [[0, h, 2 * h, 0.03], [0, -h, 2 * h, 0.03], [h, 0, 0.03, 2 * h], [-h, 0, 0.03, 2 * h]].map(([x, y, w, hh]) => { const m = fx.add(plane(T.glow, cs[1], 1, 0)); m.position.set(X + x, y, 0.02); m.scale.set(w / 2 + 0.04, hh / 2 + 0.04, 1); return m; });
  const runner = fx.particles(400);
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 3.2, 3.9);
      pillars.forEach((p, i) => { const g = seg(t, i * 0.1, i * 0.1 + 0.3); p.b.scale.set(0.12 * g + 0.001, 0.12 * g + 0.001, 1.4); p.b.material.opacity = 0.6 * g * f; p.r.rotation.z = t * 2; p.r.material.opacity = 0.9 * g * f; });
      for (const m of edges) m.material.opacity = 0.55 * k * f;
      const per = 8 * h, d = (t * 3 * h) % per;
      const pt = d < 2 * h ? [-h + d, -h] : d < 4 * h ? [h, -h + (d - 2 * h)] : d < 6 * h ? [h - (d - 4 * h), h] : [-h, h - (d - 6 * h)];
      if (t < 3.2) for (let i = 0; i < 4; i++) runner.emit({ x: X + pt[0], y: pt[1], z: 0.1, vz: 0.3, ttl: 0.5, size: 0.14, size1: 0, color: cs[0] });
    },
  };
}

// น้ำ (Create Water): สายฝนตก วงน้ำกระเพื่อมบนพื้น
function spRain(fx, size) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0, h = size / 2;
  const drops = fx.particles(1500), ripples = Array.from({ length: 16 }, () => { const m = fx.add(plane(T.ring, C("#bfe8ff"), 0.01, 0)); m.userData = { x: X + rand(-h, h), y: rand(-h, h), d: rand(0, 1.2) }; return m; });
  const mist = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
  const pool = fx.add(plane(T.square, C("#3f9ad0"), 1, 0)); pool.position.set(X, 0, 0.01);
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.0, 3.8);
      pool.scale.set(h, h, 1); pool.material.opacity = 0.12 * k * f;
      if (t < 3) for (let i = 0; i < 20; i++) drops.emit({ x: X + rand(-h, h), y: rand(-h, h), z: 2.2, vx: 0.3, vz: -6, ttl: 0.36, size: 0.04, size1: 0.03, color: C("#cfeeff"), alpha: 0.8 });
      for (const m of ripples) { const p = ((t + m.userData.d) % 1.2) / 1.2; m.position.set(m.userData.x, m.userData.y, 0.02); m.scale.setScalar(0.05 + 0.35 * p); m.material.opacity = 0.6 * (1 - p) * k * f; }
      if (t < 3 && Math.random() < 0.3) mist.emit({ x: X + rand(-h, h), y: rand(-h, h), z: 0.1, vz: 0.05, ttl: 1.6, size: 0.4, size1: 1, color: C("#dff2ff"), alpha: 0.25 });
    },
  };
}

// คลื่นอสนีสมจริง: ทับ spCube แบบ thunder ด้วยเศษหินปลิว ฝุ่นพุ่ง และวงคลื่นเสียงซ้อน
function spThunderwave(fx, size) {
  const base = spCube(fx, "thunder", size, "thunder", true);
  const T = textures();
  const dust = fx.particles(300, { tex: T.smoke, blending: THREE.NormalBlending }), rocks = fx.particles(200, { blending: THREE.NormalBlending });
  const rings = [0, 1, 2].map(() => fx.add(plane(T.ring, C("#cfd8ff"), 0.01, 0)));
  let fired = false;
  const h = size / 2;
  return {
    duration: base.duration,
    update(t, dt) {
      base.update(t, dt);
      if (!fired && t > 0.05) {
        fired = true;
        for (let i = 0; i < 40; i++) dust.emit({ x: 0.5 + rand(0, 0.3), y: rand(-h, h), z: 0.05, vx: rand(2, 4) * size / 3, vy: rand(-0.5, 0.5), drag: 1.8, ttl: rand(0.8, 1.3), size: 0.3, size1: 0.9, color: C("#b8ad98"), alpha: 0.45 });
        for (let i = 0; i < 50; i++) rocks.emit({ x: 0.6, y: rand(-h, h), z: 0.1, vx: rand(2, 5) * size / 3, vy: rand(-0.8, 0.8), vz: rand(1, 2.5), grav: -8, ttl: rand(0.6, 1), size: rand(0.04, 0.08), size1: 0.03, color: C("#5a4a3a"), alpha: 1 });
      }
      rings.forEach((m, i) => { const k = seg(t, 0.05 + i * 0.1, 0.6 + i * 0.1); m.position.set(0.5, 0, 0.3); m.scale.setScalar(0.2 + size * 0.9 * easeOut(k)); m.material.opacity = 0.7 * (1 - k); });
    },
  };
}

Object.assign(SPELL_FX, {
  sp_cure_wounds: (fx) => spHeal(fx, 1.2),
  sp_healing_word: (fx) => spHeal(fx, 0.9),
  sp_burning_hands: (fx) => spFlameCone(fx, 3),
  sp_thunderwave: (fx) => spThunderwave(fx, 3),
  sp_heroism: (fx) => spAura(fx, "radiant", "heroism"),
  sp_expeditious_retreat: (fx) => spAura(fx, "arcane", "speed"),
  sp_longstrider: (fx) => spAura(fx, "nature", "speed"),
  sp_jump: (fx) => spAura(fx, "arcane", "speed"),
  sp_feather_fall: (fx) => spAura(fx, "arcane", "feathers"),
  sp_goodberry: (fx) => spAura(fx, "nature", "berries"),
  sp_identify: (fx) => spAura(fx, "arcane", "runes"),
  sp_illusory_script: (fx) => spAura(fx, "psychic", "runes"),
  sp_comprehend_languages: (fx) => spAura(fx, "radiant", "runes"),
  sp_ensnaring_strike: (fx) => spAura(fx, "nature", "thorns"),
  sp_disguise_self: (fx) => spAura(fx, "psychic", "mask"),
  sp_alarm: (fx) => spAlarm(fx, 4),
  sp_create_or_destroy_water: (fx) => spRain(fx, 6),
});

// ===================== Spell FX · ระดับ 3 =====================
// ลูกไฟ (Fireball): ลูกไฟเม็ดเล็กพุ่งโค้งจากผู้ร่าย → ระเบิดเป็นทรงกลมเพลิงเต็มรัศมี คลื่นกระแทก เสาเพลิง ควันดำ รอยไหม้
function spFireball(fx, el = "fire") {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0, X = L >= 0.5 ? L : 0, from = L >= 0.5 ? 0 : -4;
  const R = (fx.area && fx.area.r) || 4;
  const FLY = Math.max(0.25, Math.min(0.7, (X - from) / 18 + 0.15));
  const cm = comet(fx, cs, 0.45), trail = fx.particles(900);
  const ball = fx.add(fresnelSphere(EL[el][1], 0)); ball.position.set(X, 0, 0.3);
  const core = fx.add(fresnelSphere(EL[el][0], 0)); core.position.set(X, 0, 0.3);
  const ring = fx.add(plane(T.ring, cs[0], 0.01, 0)); ring.position.set(X, 0, 0.03);
  const ring2 = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring2.position.set(X, 0, 0.035);
  const scorch = fx.add(plane(T.disc, C(el === "fire" ? "#1a0a04" : "#2a4a08"), 0.01, 0, THREE.NormalBlending)); scorch.position.set(X, 0, 0.01);
  const glow = fx.add(plane(T.glow, cs[1], 0.01, 0)); glow.position.set(X, 0, 0.02);
  const flames = fx.particles(2600), embers = fx.particles(700), smoke = fx.particles(260, { tex: T.smoke, blending: THREE.NormalBlending });
  const castRune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); castRune.position.set(from, 0, 0.015);
  let boom = false;
  return {
    duration: FLY + 3.2,
    update(t) {
      const ck = seg(t, 0, FLY);
      castRune.scale.setScalar(0.9 * easeOut(seg(t, 0, 0.2))); castRune.rotation.z = t * 3; castRune.material.opacity = 0.8 * (1 - seg(t, FLY, FLY + 0.4));
      if (t < FLY) {
        const x = from + (X - from) * ck, z = 0.4 + Math.sin(ck * Math.PI) * Math.min(2, (X - from) * 0.15);
        cm.set(x, z, 1, t); cm.g.rotation.y = -Math.atan2(Math.cos(ck * Math.PI) * 0.6, 1);
        for (let i = 0; i < 10; i++) trail.emit({ x: x + rand(-0.06, 0.06), y: rand(-0.06, 0.06), z: z + rand(-0.06, 0.06), vz: rand(0.1, 0.5), ttl: rand(0.25, 0.5), size: rand(0.12, 0.22), size1: 0.02, color: pick3(cs) });
      } else cm.set(X, 0.3, 0, t);
      if (!boom && t >= FLY) {
        boom = true; fx.flash(0.85, 0.5); fx.shake(0.28, 0.8);
        for (let i = 0; i < 1500; i++) {
          const a = rand(0, TAU), up = rand(-0.2, 1), s = rand(0.5, 1.15) * R * 2.2, ch = Math.sqrt(1 - up * up);
          flames.emit({ x: X, y: 0, z: 0.3, vx: Math.cos(a) * ch * s, vy: Math.sin(a) * ch * s, vz: up * s * 0.6 + 0.6, drag: 3.2, ttl: rand(0.6, 1.3), size: rand(0.35, 0.7) * Math.min(1.6, R / 3), size1: 0.06, color: Math.random() < 0.25 ? cs[0] : Math.random() < 0.6 ? cs[1] : cs[2] });
        }
        for (let i = 0; i < 500; i++) { const a = rand(0, TAU), s = rand(1, 3) * R; embers.emit({ x: X, y: 0, z: 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(1, 5), grav: -6, drag: 1.2, ttl: rand(0.8, 1.8), size: rand(0.05, 0.1), size1: 0, color: cs[0] }); }
        for (let i = 0; i < 70; i++) { const a = rand(0, TAU), r = rand(0.2, 0.9) * R; smoke.emit({ x: X + Math.cos(a) * r * 0.4, y: Math.sin(a) * r * 0.4, z: 0.4, vx: Math.cos(a) * r * 0.9, vy: Math.sin(a) * r * 0.9, vz: rand(0.4, 1.2), drag: 1.4, ttl: rand(1.6, 2.6), size: 0.5 * R / 3, size1: 1.6 * R / 3, color: C(el === "fire" ? "#2a1a12" : "#1c2a0c"), alpha: 0.55 }); }
      }
      const e = t - FLY;
      if (e >= 0) {
        const g = easeOut(seg(e, 0, 0.35)), f = 1 - seg(e, 0.3, 1.1);
        const r = Math.max(0.001, R * 0.95 * g);
        ball.scale.set(r, r, r * 0.75); ball.material.uniforms.uOpacity.value = 1.1 * f;
        const rc = Math.max(0.001, R * 0.55 * g * (1 - 0.5 * seg(e, 0.2, 0.9)));
        core.scale.set(rc, rc, rc * 0.75); core.material.uniforms.uOpacity.value = 1.2 * (1 - seg(e, 0.15, 0.8));
        const s1 = seg(e, 0, 0.45), s2 = seg(e, 0.1, 0.7);
        ring.scale.setScalar(0.3 + R * 1.25 * easeOut(s1)); ring.material.opacity = 0.95 * (1 - s1);
        ring2.scale.setScalar(0.3 + R * 1.5 * easeOut(s2)); ring2.material.opacity = 0.7 * (1 - s2);
        scorch.scale.setScalar(R * 1.15 * easeOut(seg(e, 0, 0.3))); scorch.material.opacity = 0.7 * (1 - seg(e, 2.2, 3.1));
        glow.scale.setScalar(R * 2.4 * g); glow.material.opacity = 0.75 * (1 - seg(e, 0.2, 1.6));
        if (e > 0.25 && e < 2.2) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * R; flames.emit({ x: X + Math.cos(a) * rr, y: Math.sin(a) * rr, z: 0.05, vz: rand(0.6, 1.6), ttl: rand(0.35, 0.7), size: rand(0.18, 0.34), size1: 0.02, color: pick3(cs), alpha: 1 - seg(e, 1.2, 2.2) }); }
      }
    },
  };
}

// สายฟ้าฟาด (Lightning Bolt): สายฟ้าหยักยาวเต็มเส้นตรง แตกกิ่ง กะพริบ 3 ระลอก ประกายตามแนว รอยไหม้
function spLightningBolt(fx, len = 20) {
  const T = textures(), cs = elc("lightning");
  const A = new THREE.Vector3(0.3, 0, 0.35), B = new THREE.Vector3(0.3 + len, 0, 0.35);
  const main = [0, 1, 2].map((i) => { const b = new Bolt(i ? cs[1] : cs[0], 40); fx.add(b.line); return b; });
  const forks = Array.from({ length: 10 }, () => { const b = new Bolt(cs[1], 8); fx.add(b.line); return b; });
  const band = fx.add(plane(T.glow, cs[1], 1, 0)); band.position.set(0.3 + len / 2, 0, 0.34);
  const coreB = fx.add(plane(T.glow, cs[0], 1, 0)); coreB.position.set(0.3 + len / 2, 0, 0.36);
  const scar = fx.add(plane(T.square, C("#10142a"), 1, 0, THREE.NormalBlending)); scar.position.set(0.3 + len / 2, 0, 0.01);
  const sparks = fx.particles(1600), mist = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
  const castRune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); castRune.position.set(0, 0, 0.015);
  const STR = [0.25, 0.42, 0.6]; let si = 0;
  const strike = () => {
    main.forEach((b, i) => b.set(A, B, 0.035 + i * 0.012));
    for (const f of forks) { const p = main[0].pts[(Math.random() * 36 + 2) | 0], d = new THREE.Vector3(rand(0.4, 1.6), rand(-1.4, 1.4), rand(-0.2, 0.3)); f.set(p, p.clone().add(d), 0.25); }
    for (const p of main[0].pts) { sparks.emit({ x: p.x, y: p.y, z: p.z, ttl: 0.18, size: 0.45, size1: 0.2, color: cs[1], alpha: 0.8 }); sparks.emit({ x: p.x, y: p.y, z: p.z, ttl: 0.14, size: 0.16, size1: 0.08, color: cs[0] }); }
    for (let i = 0; i < 260; i++) { const p = main[0].pts[(Math.random() * 40) | 0], a = rand(0, TAU), s = rand(0.5, 3); sparks.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0, 2), grav: -5, drag: 1.5, ttl: rand(0.2, 0.5), size: rand(0.05, 0.11), size1: 0, color: Math.random() < 0.5 ? cs[0] : cs[1] }); }
    fx.flash(0.5, 0.2); fx.shake(0.12, 0.25);
  };
  return {
    duration: 2.4,
    update(t) {
      castRune.scale.setScalar(0.9 * easeOut(seg(t, 0, 0.2))); castRune.rotation.z = -t * 4; castRune.material.opacity = 0.85 * (1 - seg(t, 0.7, 1.1));
      if (t < STR[0]) for (let i = 0; i < 10; i++) { const a = rand(0, TAU), r = rand(0.3, 0.7); sparks.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.35, vx: -Math.cos(a) * r * 5, vy: -Math.sin(a) * r * 5, ttl: 0.15, size: 0.07, size1: 0, color: cs[0] }); }
      while (si < STR.length && t >= STR[si]) { strike(); si++; }
      const last = STR[Math.max(0, si - 1)], on = si ? Math.max(0, 1 - (t - last) / 0.16) : 0;
      const tail = 1 - seg(t, 1.2, 1.9);
      main.forEach((b, i) => { b.line.material.opacity = si ? Math.max(on, 0.35 * tail * (i ? 0.5 : 1)) : 0; if (si && Math.random() < 0.4 && t < 1.8) b.set(A, B, 0.03 + i * 0.012); });
      forks.forEach((f) => (f.line.material.opacity = si ? on * 0.9 : 0));
      band.scale.set(len / 2, 0.55, 1); band.material.opacity = si ? 0.55 * Math.max(on, 0.3 * tail) : 0;
      coreB.scale.set(len / 2, 0.14, 1); coreB.material.opacity = si ? 0.9 * Math.max(on, 0.3 * tail) : 0;
      scar.scale.set(len / 2, 0.28, 1); scar.material.opacity = si ? 0.45 * (1 - seg(t, 1.6, 2.4)) : 0;
      if (si && t < 1.6 && Math.random() < 0.5) mist.emit({ x: 0.3 + rand(0, len), y: rand(-0.3, 0.3), z: 0.1, vz: 0.3, ttl: 1, size: 0.3, size1: 0.8, color: C("#6a7090"), alpha: 0.25 });
    },
  };
}

// เรียกสายฟ้า (Call Lightning): เมฆพายุทมึนก่อตัวเหนือจุด แล้วสายฟ้าฟาดลงกลางวง
function spCallLightning(fx) {
  const T = textures(), cs = elc("lightning");
  const X = fx.travel >= 0.5 ? fx.travel : 0, H = Math.min(6, fx.zCap);
  const R = (fx.area && fx.area.r) || 1;
  const cloud = fx.particles(500, { tex: T.smoke, blending: THREE.NormalBlending }), glowc = fx.particles(200, { tex: T.smoke });
  const bolts = [0, 1, 2].map(() => { const b = new Bolt(cs[0], 22); b.line.material.opacity = 0; fx.add(b.line); return b; });
  const shadow = fx.add(plane(T.disc, C("#05060c"), 0.01, 0, THREE.NormalBlending)); shadow.position.set(X, 0, 0.01);
  const mark = fx.add(plane(T.ring, cs[1], 0.01, 0)); mark.position.set(X, 0, 0.02);
  const hit = elementHit(fx, "lightning", 1.1 * Math.max(1, R));
  const HIT = 0.9; let fired = false;
  return {
    duration: 2.8,
    update(t) {
      const k = easeOut(seg(t, 0, 0.7)), f = 1 - seg(t, 2.0, 2.7);
      if (t < 2.0) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 2.6; cloud.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: H + rand(-0.3, 0.3), vx: -Math.sin(a) * 0.4, vy: Math.cos(a) * 0.4, ttl: rand(0.9, 1.4), size: 0.9, size1: 1.6, color: C(Math.random() < 0.5 ? "#1c1f2e" : "#2c3046"), alpha: 0.75 * k }); }
      if (t < 2.0 && Math.random() < 0.25) { const a = rand(0, TAU), r = rand(0, 2); glowc.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: H, ttl: 0.12, size: 1.2, size1: 1.8, color: cs[2], alpha: 0.7 }); }
      shadow.scale.setScalar(2.8 * k); shadow.material.opacity = 0.35 * k * f;
      mark.scale.setScalar(R * (0.9 + 0.1 * Math.sin(t * 20))); mark.material.opacity = 0.8 * seg(t, 0.3, HIT) * (1 - seg(t, HIT + 0.2, HIT + 0.8));
      if (!fired && t >= HIT) { fired = true; hit.fire(X, 0, 0.1, t); fx.flash(0.75, 0.3); fx.shake(0.2, 0.4); }
      const on = fired ? Math.max(0, 1 - (t - HIT) / 0.35) : 0;
      bolts.forEach((b, i) => { if (on > 0) b.set(new THREE.Vector3(X + rand(-0.4, 0.4), rand(-0.4, 0.4), H), new THREE.Vector3(X + rand(-0.15, 0.15) * i, rand(-0.15, 0.15) * i, 0.05), 0.08); b.line.material.opacity = on * (i ? 0.6 : 1); });
      hit.update(t);
    },
  };
}

// วิญญาณพิทักษ์ (Spirit Guardians): วิญญาณเรืองแสงโคจรรอบผู้ร่ายเต็มรัศมี ม่านแสงทอง
function spSpiritGuard(fx, el = "radiant") {
  const T = textures(), cs = elc(el);
  const R = (fx.area && fx.area.r) || 3, X = fx.travel >= 0.5 ? fx.travel : 0;
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.03);
  const sig = fx.add(plane(T.sigil, cs[2], 0.01, 0)); sig.position.set(X, 0, 0.02);
  const disc = fx.add(plane(T.disc, cs[2], 0.01, 0)); disc.position.set(X, 0, 0.015);
  const N = 8, sp = Array.from({ length: N }, (_, i) => ({ h: fx.add(plane(T.glow, cs[0], 1, 0)), b: fx.add(plane(T.glow, cs[1], 1, 0)), w: [1, -1].map(() => fx.add(plane(T.glow, cs[1], 1, 0))), a: (i / N) * TAU, rr: rand(0.7, 0.95) }));
  const trail = fx.particles(1600), motes = fx.particles(500);
  return {
    duration: 4.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.6)), f = 1 - seg(t, 3.4, 4.1);
      ring.scale.setScalar(R * k); ring.rotation.z = -t * 0.4; ring.material.opacity = 0.75 * k * f;
      sig.scale.setScalar(R * 0.95 * k); sig.rotation.z = t * 0.25; sig.material.opacity = 0.35 * k * f;
      disc.scale.setScalar(R * 1.05 * k); disc.material.opacity = 0.12 * k * f;
      for (const s of sp) {
        const a = s.a + t * 1.6, r = R * s.rr * k, x = X + Math.cos(a) * r, y = Math.sin(a) * r, z = 0.6 + 0.2 * Math.sin(t * 4 + s.a * 3);
        s.h.position.set(x, y, z + 0.25); s.h.scale.setScalar(0.28); s.h.material.opacity = k * f;
        s.b.position.set(x, y, z); s.b.scale.set(0.22, 0.42, 1); s.b.rotation.z = a; s.b.material.opacity = 0.8 * k * f;
        s.w.forEach((w, j) => { const fl = 0.5 + 0.5 * Math.sin(t * 12 + s.a); w.position.set(x + Math.cos(a + (j ? -1.6 : 1.6)) * 0.22, y + Math.sin(a + (j ? -1.6 : 1.6)) * 0.22, z + 0.1); w.rotation.z = a + (j ? -0.6 : 0.6); w.scale.set(0.35 * (0.6 + 0.4 * fl), 0.08, 1); w.material.opacity = 0.7 * k * f; });
        if (t < 3.4) trail.emit({ x, y, z, vz: 0.15, ttl: 0.6, size: 0.16, size1: 0.02, color: pick3(cs), alpha: 0.8 });
      }
      if (t < 3.4) for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; motes.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: rand(0.3, 0.8), ttl: 1, size: 0.07, size1: 0, color: cs[0] }); }
    },
  };
}

// พายุ/เมฆในพื้นที่วงกลม: sleet = ลูกเห็บโปรยหนาแน่นพื้นน้ำแข็ง · stink = เมฆพิษเขียวพวยพุ่ง · daylight = แสงอาทิตย์จ้าทั้งวง
function spStorm(fx, kind) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const R = (fx.area && fx.area.r) || 4;
  const el = kind === "sleet" ? "cold" : kind === "stink" ? "poison" : kind === "ember" ? "fire" : "radiant", cs = elc(el);
  const floor = fx.add(plane(T.disc, cs[kind === "daylight" ? 1 : 2], 0.01, 0)); floor.position.set(X, 0, 0.012);
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.02);
  const fog = fx.particles(700, { tex: T.smoke, blending: kind === "daylight" ? THREE.AdditiveBlending : THREE.NormalBlending }), ps = fx.particles(2400);
  const sun = kind === "daylight" ? fx.add(plane(T.glow, cs[0], 1, 0)) : null; if (sun) sun.position.set(X, 0, Math.min(4, fx.zCap));
  return {
    duration: 4.4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.6)), f = 1 - seg(t, 3.5, 4.3), live = t < 3.5;
      floor.scale.setScalar(R * 1.05 * k); floor.material.opacity = (kind === "daylight" ? 0.3 : 0.35) * k * f;
      ring.scale.setScalar(R * k); ring.rotation.z = t * 0.2; ring.material.opacity = 0.6 * k * f;
      if (sun) { sun.scale.setScalar(3 + 0.3 * Math.sin(t * 6)); sun.material.opacity = 0.9 * k * f; }
      if (!live) return;
      const area = R * R;
      for (let i = 0; i < Math.min(14, 2 + area * 0.25); i++) {
        const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R, x = X + Math.cos(a) * r, y = Math.sin(a) * r;
        if (kind === "sleet") ps.emit({ x: x + 0.6, y: y + 0.3, z: rand(2.5, 3.5), vx: -1.2, vy: -0.6, vz: -6, ttl: 0.5, size: rand(0.04, 0.08), size1: 0.03, color: Math.random() < 0.5 ? cs[0] : cs[1] });
        else if (kind === "stink") ps.emit({ x, y, z: 0.1, vz: rand(0.1, 0.4), ttl: 1, size: 0.06, size1: 0, color: cs[1] });
        else if (kind === "ember") ps.emit({ x, y, z: rand(0.1, 1.5), vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(0.3, 1.2), ttl: 0.8, size: rand(0.06, 0.14), size1: 0, color: pick3(cs) });
        else ps.emit({ x, y, z: rand(1.5, 3), vz: -rand(1.5, 3), ttl: 0.6, size: 0.06, size1: 0.02, color: cs[0] });
      }
      for (let i = 0; i < Math.min(6, 1 + area * 0.1); i++) {
        const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R * 0.95;
        const col = kind === "sleet" ? C(Math.random() < 0.5 ? "#c8d8e8" : "#e8f4ff") : kind === "stink" ? C(Math.random() < 0.5 ? "#6b8a1a" : "#a8c83a") : kind === "ember" ? C(Math.random() < 0.6 ? "#2a1a14" : "#7a2a10") : C("#fff4c0");
        fog.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.8), vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2), vz: rand(0.05, 0.3), ttl: rand(1.2, 2), size: 0.5 + R * 0.08, size1: 1 + R * 0.15, color: col, alpha: kind === "daylight" ? 0.15 : 0.5 * k });
      }
    },
  };
}

// ลวดลายสะกดจิต (Hypnotic Pattern): เกลียวสีรุ้งหมุนวนหลายวงในลูกบาศก์
function spHypno(fx, size = 6) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const spirals = Array.from({ length: 7 }, (_, i) => ({ m: fx.add(plane(T.sigil, new THREE.Color().setHSL(i / 7, 0.9, 0.65), 0.01, 0)), x: X + rand(-0.35, 0.35) * size, y: rand(-0.35, 0.35) * size, s: rand(0.8, 1.6), d: i % 2 ? 1 : -1 }));
  const box = fx.add(plane(T.square, C("#ff9af0"), 1, 0)); box.position.set(X, 0, 0.01);
  const ps = fx.particles(1600);
  return {
    duration: 4.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.6)), f = 1 - seg(t, 3.4, 4.1);
      box.scale.set(size / 2 * k, size / 2 * k, 1); box.material.opacity = 0.08 * k * f;
      for (const s of spirals) { s.m.position.set(s.x, s.y, 0.03); s.m.scale.setScalar(s.s * k * (1 + 0.15 * Math.sin(t * 3 + s.x))); s.m.rotation.z = t * 2.2 * s.d; s.m.material.color.setHSL((t * 0.25 + s.x * 0.1) % 1, 0.9, 0.65); s.m.material.opacity = 0.75 * k * f; }
      if (t < 3.4) for (let i = 0; i < 14; i++) { const x = X + rand(-0.5, 0.5) * size, y = rand(-0.5, 0.5) * size, a = rand(0, TAU); ps.emit({ x, y, z: rand(0.1, 1), vx: Math.cos(a) * 0.4, vy: Math.sin(a) * 0.4, ttl: rand(0.5, 1), size: rand(0.06, 0.14), size1: 0, color: new THREE.Color().setHSL(Math.random(), 1, 0.7) }); }
    },
  };
}

// กำแพงลม (Wind Wall): กำแพงลมหมุนพุ่งขึ้นตามแนวเส้น
function spWindWall(fx, len = 10) {
  const T = textures(), cs = elc("arcane");
  const ps = fx.particles(2400), dust = fx.particles(400, { tex: T.smoke, blending: THREE.NormalBlending });
  const band = fx.add(plane(T.square, cs[1], 1, 0)); band.position.set(len / 2 + 0.3, 0, 0.012);
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 3.2, 3.9);
      band.scale.set(len / 2 * k, 0.25, 1); band.material.opacity = 0.25 * k * f;
      if (t < 3.2) for (let i = 0; i < 30; i++) {
        const x = 0.3 + rand(0, len * k), a = rand(0, TAU);
        ps.emit({ x, y: Math.cos(a) * 0.2, z: 0.05, vx: rand(-0.3, 0.3), vy: -Math.sin(a) * 1.5, vz: rand(3, 6), drag: 0.5, ttl: rand(0.4, 0.8), size: rand(0.04, 0.08), size1: 0.02, color: Math.random() < 0.5 ? cs[0] : C("#d8f0ff"), alpha: 0.8 });
      }
      if (t < 3.2 && Math.random() < 0.8) dust.emit({ x: 0.3 + rand(0, len), y: rand(-0.3, 0.3), z: 0.1, vz: rand(1.5, 3), ttl: 1, size: 0.3, size1: 0.9, color: C("#c8c0b0"), alpha: 0.35 });
    },
  };
}

// วงเวทแตกสลาย: counter = ผู้ร่ายยิงแสงตัดเวทของเป้าจนวงเวทแตก · dispel = คลื่นคลายมนตร์ อักขระหลุดลอย
function spUnravel(fx, kind) {
  const T = textures(), cs = elc(kind === "counter" ? "force" : "arcane");
  const L = fx.travel || 0, X = L >= 0.5 ? L : 0, from = L >= 0.5 ? 0 : -4;
  const tgt = fx.add(plane(T.sigil, C("#ff6b9a"), 0.01, 0)); tgt.position.set(X, 0, 0.6);
  const mine = fx.add(plane(T.sigil, cs[1], 0.01, 0)); mine.position.set(from, 0, 0.015);
  const ray = fx.add(plane(T.glow, cs[0], 1, 0)), ring = fx.add(plane(T.ring, cs[0], 0.01, 0)); ring.position.set(X, 0, 0.6);
  const shards = fx.particles(800), runes = fx.particles(300);
  const HIT = kind === "counter" ? 0.45 : 0.6; let broke = false;
  return {
    duration: 2.4,
    update(t) {
      const tk = easeOut(seg(t, 0, 0.3)), tf = broke ? 0 : 1;
      tgt.scale.setScalar(1.3 * tk * (1 + 0.05 * Math.sin(t * 30))); tgt.rotation.z = t * 2; tgt.material.opacity = 0.8 * tk * tf;
      mine.scale.setScalar(1 * easeOut(seg(t, 0, 0.2))); mine.rotation.z = -t * 3; mine.material.opacity = 0.8 * (1 - seg(t, HIT, HIT + 0.5));
      if (kind === "counter") { const on = seg(t, HIT - 0.15, HIT) * (1 - seg(t, HIT + 0.05, HIT + 0.3)), d = X - from; ray.position.set(from + d / 2, 0, 0.6); ray.scale.set(Math.max(0.001, d / 2), 0.1, 1); ray.material.opacity = on; }
      else { const s = seg(t, 0.1, HIT); ring.scale.setScalar(0.2 + 1.4 * easeOut(s)); ring.material.opacity = 0.9 * s * (1 - seg(t, HIT, HIT + 0.3)); }
      if (!broke && t >= HIT) {
        broke = true; fx.flash(0.35, 0.2); fx.shake(0.08, 0.25);
        for (let i = 0; i < 500; i++) { const a = rand(0, TAU), r = rand(0.1, 0.65), s = rand(1, 4); shards.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(-0.5, 1.5), grav: -3, drag: 1.5, ttl: rand(0.5, 1.1), size: rand(0.05, 0.12), size1: 0, color: Math.random() < 0.5 ? C("#ff6b9a") : cs[0] }); }
        for (let i = 0; i < 40; i++) { const a = rand(0, TAU); runes.emit({ x: X + Math.cos(a) * 0.6, y: Math.sin(a) * 0.6, z: 0.6, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6, vz: rand(0.4, 1), drag: 1, ttl: rand(1, 1.6), size: 0.14, size1: 0.02, color: cs[1] }); }
      }
    },
  };
}

// เร่ง/หน่วงเวลา: haste = หน้าปัดนาฬิกาทองหมุนเร็ว เส้นความเร็ว · slow = นาฬิกาทรายม่วงหมุนอืด คลื่นหนืดในลูกบาศก์
function spTime(fx, kind, size = 0) {
  const T = textures(), cs = elc(kind === "haste" ? "radiant" : "psychic");
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const dial = fx.add(plane(T.sigil, cs[1], 0.01, 0)); dial.position.set(X, 0, 0.02);
  const hand = fx.add(plane(T.glow, cs[0], 1, 0)), hand2 = fx.add(plane(T.glow, cs[1], 1, 0));
  const box = size ? fx.add(plane(T.square, cs[2], 1, 0)) : null; if (box) box.position.set(X, 0, 0.01);
  const ps = fx.particles(1400);
  const fast = kind === "haste";
  return {
    duration: 3,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), f = 1 - seg(t, 2.3, 2.9), R = size ? size / 2 : 1;
      dial.scale.setScalar((size ? R * 1.05 : 1.7) * k); dial.rotation.z = fast ? -t * 6 : -t * 0.4; dial.material.opacity = 0.7 * k * f;
      const a1 = fast ? -t * 14 : -t * 0.8, a2 = fast ? -t * 2 : -t * 0.15;
      for (const [m, a, l, w] of [[hand, a1, 0.8, 0.06], [hand2, a2, 0.55, 0.08]]) { m.position.set(X + Math.cos(a) * l * R / 2, Math.sin(a) * l * R / 2, 0.05); m.rotation.z = a; m.scale.set(l * R / 2, w * (size ? 2 : 1), 1); m.material.opacity = 0.95 * k * f; }
      if (box) { box.scale.set(size / 2 * k, size / 2 * k, 1); box.material.opacity = 0.12 * k * f * (0.7 + 0.3 * Math.sin(t * 2)); }
      if (t < 2.3) for (let i = 0; i < 10; i++) {
        const a = rand(0, TAU), r = rand(0.3, 1) * R;
        if (fast) ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.9), vx: -Math.sin(a) * 4, vy: Math.cos(a) * 4, vz: rand(0.5, 1.5), drag: 2, ttl: 0.35, size: 0.08, size1: 0, color: pick3(cs) });
        else ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.3, 1.2), vz: -0.2, ttl: rand(1.2, 1.8), size: 0.1, size1: 0.02, color: pick3(cs), alpha: 0.7 });
      }
    },
  };
}

// สูบชีวิต (Vampiric Touch): มือเงาดำแดงแตะเป้า สายเลือดไหลกลับเข้าผู้ร่าย
function spDrain(fx) {
  const T = textures(), cs = [C("#ffd0d0"), C("#ff2a4a"), C("#4a0010")];
  const L = fx.travel || 0, X = L >= 0.5 ? L : 1.2;
  const hand = spTouch(fx, "necrotic");
  const flow = fx.particles(1400), me = fx.add(plane(T.glow, cs[1], 0.01, 0)); me.position.set(0, 0, 0.4);
  return {
    duration: Math.max(hand.duration, 2.6),
    update(t, dt) {
      hand.update(t, dt);
      if (t > 0.45 && t < 1.9) for (let i = 0; i < 10; i++) { const s = rand(0, 1); flow.emit({ x: X * (1 - s), y: Math.sin(s * Math.PI) * rand(-0.5, 0.5), z: 0.4 + Math.sin(s * Math.PI) * 0.4, vx: -X * 1.4, ttl: Math.min(0.6, (1 - s) * 0.7 + 0.05), size: rand(0.08, 0.16), size1: 0.03, color: pick3(cs) }); }
      me.scale.setScalar(0.9 * seg(t, 0.8, 1.2) * (1 - seg(t, 1.9, 2.5)) * (1 + 0.1 * Math.sin(t * 12))); me.material.opacity = 0.7;
    },
  };
}

const L3_FX = {
  sp_animate_dead: (fx) => spSummon(fx, "necrotic", "servant"),
  sp_beacon_of_hope: (fx) => spAura(fx, "radiant", "heroism"),
  sp_bestow_curse: (fx) => spTouch(fx, "necrotic"),
  sp_blink: (fx) => spTeleport(fx, "force"),
  sp_call_lightning: (fx) => spCallLightning(fx),
  sp_clairvoyance: (fx) => spScan(fx, "arcane", 5),
  sp_conjure_animals: (fx) => spSpiritGuard(fx, "nature"),
  sp_counterspell: (fx) => spUnravel(fx, "counter"),
  sp_create_food_and_water: (fx) => spAura(fx, "nature", "berries"),
  sp_daylight: (fx) => spStorm(fx, "daylight"),
  sp_dispel_magic: (fx) => spUnravel(fx, "dispel"),
  sp_fear: (fx) => spCone(fx, "necrotic", 6),
  sp_fireball: (fx) => spFireball(fx),
  sp_fly: (fx) => spAura(fx, "arcane", "feathers"),
  sp_gaseous_form: (fx) => spCube(fx, "arcane", 2, "fog"),
  sp_glyph_of_warding: (fx) => spWard(fx, "arcane", "ward"),
  sp_haste: (fx) => spTime(fx, "haste"),
  sp_hypnotic_pattern: (fx) => spHypno(fx, 6),
  sp_lightning_bolt: (fx) => spLightningBolt(fx, 20),
  sp_magic_circle: (fx) => spSpiritGuard(fx, "radiant"),
  sp_major_image: (fx) => spCube(fx, "psychic", 4, "image"),
  sp_mass_healing_word: (fx) => SPELL_FX.massheal(fx),
  sp_meld_into_stone: (fx) => spBuff(fx, "nature", "tremor"),
  sp_nondetection: (fx) => spMirror(fx, "arcane", "invis"),
  sp_phantom_steed: (fx) => spSummon(fx, "psychic", "servant"),
  sp_plant_growth: (fx) => spCube(fx, "nature", 8, "vines"),
  sp_protection_from_energy: (fx) => spWard(fx, fx.tint && EL[fx.tint] ? fx.tint : "fire", "armor"),
  sp_remove_curse: (fx) => SPELL_FX.cleanse(fx),
  sp_revivify: (fx) => SPELL_FX.revive(fx),
  sp_sending: (fx) => spWhisper(fx, "arcane"),
  sp_sleet_storm: (fx) => spStorm(fx, "sleet"),
  sp_slow: (fx) => spTime(fx, "slow", 8),
  sp_speak_with_dead: (fx) => spWhisper(fx, "necrotic"),
  sp_speak_with_plants: (fx) => spNature(fx, "plants"),
  sp_spirit_guardians: (fx) => spSpiritGuard(fx, "radiant"),
  sp_stinking_cloud: (fx) => spStorm(fx, "stink"),
  sp_tiny_hut: (fx) => spWard(fx, "force", "ward"),
  sp_tongues: (fx) => spWhisper(fx, "radiant"),
  sp_vampiric_touch: (fx) => spDrain(fx),
  sp_water_breathing: (fx) => spRain(fx, 3),
  sp_water_walk: (fx) => spAura(fx, "cold", "speed"),
  sp_wind_wall: (fx) => { const a = spWindWall(fx, 10), b = spLine(fx, "arcane", 10, 1); return { duration: 4, update(t, dt) { a.update(t, dt); b.update(t, dt); } }; },
};
Object.assign(SPELL_FX, L3_FX);

// ===================== Spell FX · ระดับ 4 =====================
// หนวดดำ (Black Tentacles): หนวดเงาดำม่วงโผล่จากพื้นบิดตัวทั่วสี่เหลี่ยม
function spTentacles(fx, size = 4) {
  const T = textures(), cs = elc("necrotic");
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const pool = fx.add(plane(T.disc, C("#0a0210"), 0.01, 0, THREE.NormalBlending)); pool.position.set(X, 0, 0.01);
  const box = fx.add(plane(T.square, cs[1], 1, 0)); box.position.set(X, 0, 0.012);
  const N = 12, SEG = 18;
  const tents = Array.from({ length: N }, () => ({ x: X + rand(-0.45, 0.45) * size, y: rand(-0.45, 0.45) * size, ph: rand(0, TAU), len: rand(0.9, 1.6), d: rand(0, TAU), t0: rand(0, 0.6),
    segs: Array.from({ length: SEG }, (_, j) => fx.add(plane(T.disc, j % 3 === 0 ? C("#7a3ac0") : C("#160420"), 1, 0, THREE.NormalBlending))), rim: Array.from({ length: SEG }, () => fx.add(plane(T.glow, cs[1], 1, 0))) }));
  const ooze = fx.particles(800, { tex: T.smoke, blending: THREE.NormalBlending }), sp = fx.particles(600);
  return {
    duration: 4.4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.5, 4.3);
      pool.scale.setScalar(size * 0.75 * k); pool.material.opacity = 0.85 * k * f;
      box.scale.set(size / 2 * k, size / 2 * k, 1); box.material.opacity = 0.1 * k * f;
      for (const q of tents) {
        const g = easeOut(seg(t, q.t0, q.t0 + 0.5)) * f;
        q.segs.forEach((m, j) => {
          const u = j / (SEG - 1), r = q.len * u * g, w = Math.sin(t * 3 + q.ph + u * 4) * 0.5 * u;
          const a = q.d + w;
          m.position.set(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, 0.05 + u * 0.6 * g);
          m.scale.setScalar(Math.max(0.001, (0.22 - 0.16 * u) * g)); m.material.opacity = 0.95 * g; const rm = q.rim[j]; rm.position.copy(m.position); rm.position.z -= 0.01; rm.scale.setScalar(Math.max(0.001, (0.4 - 0.26 * u) * g)); rm.material.opacity = 0.35 * g;
        });
      }
      if (t < 3.5) for (let i = 0; i < 5; i++) { const x = X + rand(-0.5, 0.5) * size, y = rand(-0.5, 0.5) * size; ooze.emit({ x, y, z: 0.05, vz: 0.15, ttl: rand(1, 1.6), size: 0.3, size1: 0.7, color: C("#14051e"), alpha: 0.6 }); sp.emit({ x, y, z: 0.1, vz: rand(0.3, 0.8), ttl: 0.8, size: 0.07, size1: 0, color: cs[0] }); }
    },
  };
}

// พายุน้ำแข็ง (Ice Storm): ก้อนน้ำแข็งใหญ่ตกกระหน่ำในวงกลม แตกกระจาย พื้นน้ำแข็ง
function spIceStorm(fx) {
  const T = textures(), cs = elc("cold");
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = (fx.area && fx.area.r) || 4, H = Math.min(5, fx.zCap);
  const floor = fx.add(plane(T.disc, cs[2], 0.01, 0)); floor.position.set(X, 0, 0.012);
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.02);
  const cloud = fx.particles(400, { tex: T.smoke, blending: THREE.NormalBlending });
  const geo = new THREE.OctahedronGeometry(1, 0), mat = iceMaterial();
  const rocks = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(geo, mat); m.visible = false; fx.root.add(m); const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R * 0.95; return { m, x: X + Math.cos(a) * r, y: Math.sin(a) * r, t0: rand(0.3, 2.2), s: rand(0.12, 0.28), hit: false }; });
  const shards = fx.particles(1600), mist = fx.particles(200, { tex: T.smoke });
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.2, 3.9);
      floor.scale.setScalar(R * 1.05 * k); floor.material.opacity = 0.35 * k * f;
      ring.scale.setScalar(R * k); ring.material.opacity = 0.6 * k * f;
      if (t < 2.6) for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; cloud.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: H, ttl: 1.2, size: 0.8, size1: 1.4, color: C("#8090a8"), alpha: 0.55 }); }
      for (const q of rocks) {
        const u = (t - q.t0) / 0.45;
        if (u < 0 || q.hit) { q.m.visible = false; continue; }
        if (u >= 1) {
          q.hit = true; q.m.visible = false; fx.shake(0.05, 0.12);
          for (let i = 0; i < 50; i++) { const a = rand(0, TAU), s = rand(0.6, 2.5); shards.emit({ x: q.x, y: q.y, z: 0.1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.5, 2.5), grav: -8, ttl: rand(0.3, 0.6), size: rand(0.05, 0.11), size1: 0.02, color: Math.random() < 0.5 ? cs[0] : cs[1] }); }
          for (let i = 0; i < 4; i++) mist.emit({ x: q.x, y: q.y, z: 0.1, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), ttl: 0.8, size: 0.3, size1: 0.8, color: cs[1], alpha: 0.4 });
          continue;
        }
        q.m.visible = true; q.m.position.set(q.x + 0.8 * (1 - u), q.y, H * (1 - u)); q.m.scale.set(q.s, q.s, q.s * 1.5); q.m.rotation.set(t * 5, t * 3, 0);
        shards.emit({ x: q.m.position.x, y: q.y, z: q.m.position.z, ttl: 0.2, size: q.s * 1.4, size1: 0, color: cs[1], alpha: 0.6 });
      }
    },
  };
}

// กำแพงไฟ (Wall of Fire): กำแพงเปลวไฟลุกโชนตามแนวเส้น
function spFireWall(fx, len = 12) {
  const T = textures(), cs = elc("fire");
  const flames = fx.particles(3200), smoke = fx.particles(300, { tex: T.smoke, blending: THREE.NormalBlending });
  const glow = fx.add(plane(T.square, cs[1], 1, 0)); glow.position.set(0.3 + len / 2, 0, 0.012);
  const pal = [C("#fff2b0"), C("#ffb02a"), C("#ff6a10"), C("#e8340f"), C("#ffd36b")];
  return {
    duration: 4.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.4, 4.1), reach = len * k;
      glow.scale.set(reach / 2, 0.45, 1); glow.position.x = 0.3 + reach / 2; glow.material.opacity = 0.5 * f;
      if (t < 3.4) for (let i = 0; i < 40; i++) {
        const x = 0.3 + rand(0, reach), tall = Math.random() < 0.2;
        flames.emit({ x, y: rand(-0.15, 0.15), z: 0.05, vx: rand(-0.2, 0.2), vy: rand(-0.3, 0.3), vz: rand(1.2, tall ? 3.4 : 2.2), drag: 0.6, ttl: rand(0.35, 0.7), size: rand(0.25, tall ? 0.6 : 0.42), size1: 0.04, color: pal ? pal[(Math.random() * pal.length) | 0] : pick3(cs) });
      }
      if (t < 3.4 && Math.random() < 0.6) smoke.emit({ x: 0.3 + rand(0, reach), y: rand(-0.2, 0.2), z: 1.4, vz: 0.6, ttl: 1.4, size: 0.4, size1: 1.1, color: C("#2a1a12"), alpha: 0.4 });
      if (t > 0.05 && t < 0.1) fx.shake(0.06, 0.3);
    },
  };
}

// เนรเทศ (Banishment): วงประตูมิติหมุนใต้เป้า ร่างเป้าถูกดูดหายลงไป แล้วประตูปิด
function spBanish(fx, el = "radiant") {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const rift = fx.add(plane(T.disc, C("#05000a"), 0.01, 0, THREE.NormalBlending)); rift.position.set(X, 0, 0.012);
  const r1 = fx.add(plane(T.sigil, cs[1], 0.01, 0)); r1.position.set(X, 0, 0.02);
  const r2 = fx.add(plane(T.ring, cs[0], 0.01, 0)); r2.position.set(X, 0, 0.025);
  const pillar = fx.add(beam(cs[1], 0)); pillar.position.x = X;
  const ps = fx.particles(1200);
  return {
    duration: 2.8,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 1.8, 2.5);
      rift.scale.setScalar(1.1 * k * f); rift.material.opacity = 0.9 * k;
      r1.scale.setScalar(1.6 * k * f + 0.001); r1.rotation.z = t * 4; r1.material.opacity = 0.9 * k;
      r2.scale.setScalar(1.3 * k * (1 + 0.1 * Math.sin(t * 20)) * f + 0.001); r2.material.opacity = 0.8 * k;
      const pk = seg(t, 0.4, 0.7) * (1 - seg(t, 1.2, 1.8)); pillar.scale.set(0.45 * pk + 0.001, 0.45 * pk + 0.001, Math.min(4, fx.zCap)); pillar.material.opacity = 0.8 * pk;
      if (t < 1.8) for (let i = 0; i < 14; i++) { const a = rand(0, TAU), r = rand(0.6, 1.4); ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 1.2), vx: -Math.cos(a) * r * 2 - Math.sin(a) * 2, vy: -Math.sin(a) * r * 2 + Math.cos(a) * 2, vz: -0.8, drag: 0.5, ttl: 0.45, size: 0.09, size1: 0, color: pick3(cs) }); }
      if (t > 1.75 && t < 1.8) { fx.flash(0.3, 0.2); fx.shake(0.06, 0.2); }
    },
  };
}

const L4_FX = {
  sp_arcane_eye: (fx) => spLights(fx, "arcane"),
  sp_aura_of_life: (fx) => spSpiritGuard(fx, "radiant"),
  sp_banishment: (fx) => spBanish(fx, "radiant"),
  sp_black_tentacles: (fx) => spTentacles(fx, 4),
  sp_blight: (fx) => spPillar(fx, "necrotic"),
  sp_charm_monster: (fx) => spBuff(fx, "psychic", "stars"),
  sp_compulsion: (fx) => spMind(fx, "psychic"),
  sp_confusion: (fx) => spHypno(fx, 4),
  sp_conjure_minor_elementals: (fx) => spSpiritGuard(fx, fx.tint && EL[fx.tint] ? fx.tint : "fire"),
  sp_conjure_woodland_beings: (fx) => spSpiritGuard(fx, "nature"),
  sp_control_water: (fx) => spRain(fx, 8),
  sp_death_ward: (fx) => spWard(fx, "radiant", "armor"),
  sp_dimension_door: (fx) => spTeleport(fx, "force"),
  sp_divination: (fx) => spScan(fx, "radiant", 4),
  sp_dominate_beast: (fx) => spMark(fx, "psychic", "chain"),
  sp_fabricate: (fx) => spBuff(fx, "arcane", "stitch"),
  sp_faithful_hound: (fx) => spSummon(fx, "force", "servant"),
  sp_fire_shield: (fx) => spWard(fx, fx.tint === "cold" ? "cold" : "fire", "armor"),
  sp_freedom_of_movement: (fx) => spAura(fx, "arcane", "speed"),
  sp_giant_insect: (fx) => spSummon(fx, "nature", "servant"),
  sp_greater_invisibility: (fx) => spMirror(fx, "arcane", "invis"),
  sp_guardian_of_faith: (fx) => spSummon(fx, "radiant", "servant"),
  sp_hallucinatory_terrain: (fx) => spCube(fx, "nature", 8, "image"),
  sp_ice_storm: (fx) => spIceStorm(fx),
  sp_locate_creature: (fx) => spScan(fx, "nature", 6),
  sp_phantasmal_killer: (fx) => spMind(fx, "psychic"),
  sp_polymorph: (fx) => spIllusion(fx, "arcane"),
  sp_private_sanctum: (fx) => spDome(fx, "#cfd8ff", 6, "light"),
  sp_resilient_sphere: (fx) => spWard(fx, "force", "shield"),
  sp_secret_chest: (fx) => spSummon(fx, "arcane", "disk"),
  sp_stone_shape: (fx) => spBuff(fx, "nature", "tremor"),
  sp_stoneskin: (fx) => spWard(fx, "nature", "armor"),
  sp_vitriolic_sphere: (fx) => spFireball(fx, "acid"),
  sp_wall_of_fire: (fx) => spFireWall(fx, 12),
};
Object.assign(SPELL_FX, L4_FX);

// ===================== Spell FX · ระดับ 5 =====================
// เสาเพลิงศักดิ์สิทธิ์ (Flame Strike): เสาไฟผสมแสงทองกว้างกระหน่ำลงจากฟ้า ระเบิดเป็นวงไฟ
function spFlameStrike(fx) {
  const T = textures(), cf = elc("fire"), cr = elc("radiant");
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = (fx.area && fx.area.r) || 2, H = Math.min(7, fx.zCap);
  const col = fx.add(beam(cf[1], 0)), inner = fx.add(beam(cr[0], 0)); col.position.x = X; inner.position.x = X;
  const mark = fx.add(plane(T.sigil, cr[2], 0.01, 0)); mark.position.set(X, 0, 0.015);
  const ring = fx.add(plane(T.ring, cf[0], 0.01, 0)); ring.position.set(X, 0, 0.03);
  const scorch = fx.add(plane(T.disc, C("#1a0a04"), 0.01, 0, THREE.NormalBlending)); scorch.position.set(X, 0, 0.01);
  const fl = fx.particles(3000), gl = fx.particles(600), smoke = fx.particles(150, { tex: T.smoke, blending: THREE.NormalBlending });
  const HIT = 0.55; let hit = false;
  return {
    duration: 3.2,
    update(t) {
      const mk = easeOut(seg(t, 0, HIT));
      mark.scale.setScalar(R * 1.1 * mk); mark.rotation.z = t * 1.5; mark.material.opacity = 0.85 * mk * (1 - seg(t, 1.6, 2.4));
      if (t < HIT) for (let i = 0; i < 8; i++) { const a = rand(0, TAU), r = rand(0, R); gl.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: H * rand(0.5, 1), vz: -rand(3, 6), ttl: 0.4, size: 0.08, size1: 0, color: cr[0] }); }
      const dk = seg(t, HIT - 0.1, HIT), df = 1 - seg(t, HIT + 0.5, HIT + 1.4);
      col.scale.set(R * 0.9 * dk + 0.001, R * 0.9 * dk + 0.001, H); col.material.opacity = 0.75 * dk * df;
      inner.scale.set(R * 0.4 * dk + 0.001, R * 0.4 * dk + 0.001, H); inner.material.opacity = 0.3 * dk * df;
      if (!hit && t >= HIT) {
        hit = true; fx.flash(0.7, 0.4); fx.shake(0.22, 0.6);
        for (let i = 0; i < 1100; i++) { const a = rand(0, TAU), s = rand(0.5, 1.2) * R * 2.6; fl.emit({ x: X, y: 0, z: 0.15, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.2, 2.5), drag: 3, ttl: rand(0.5, 1.1), size: rand(0.3, 0.55), size1: 0.05, color: Math.random() < 0.3 ? cr[1] : pick3(cf) }); }
        for (let i = 0; i < 40; i++) { const a = rand(0, TAU), r = rand(0.3, 1) * R; smoke.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.3, vx: Math.cos(a), vy: Math.sin(a), vz: rand(0.5, 1.2), drag: 1, ttl: rand(1.4, 2.2), size: 0.5, size1: 1.4, color: C("#2a1a12"), alpha: 0.5 }); }
      }
      if (t > HIT - 0.1 && t < HIT + 1.2) for (let i = 0; i < 26; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R * 0.95; fl.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: H * rand(0.2, 1), vz: -rand(4, 8), ttl: 0.35, size: rand(0.25, 0.45), size1: 0.1, color: Math.random() < 0.35 ? cr[0] : pick3(cf) }); }
      const s = seg(t, HIT, HIT + 0.5); ring.scale.setScalar(0.3 + R * 1.6 * easeOut(s)); ring.material.opacity = hit ? 0.9 * (1 - s) : 0;
      scorch.scale.setScalar(R * 1.1 * easeOut(seg(t, HIT, HIT + 0.3))); scorch.material.opacity = hit ? 0.6 * (1 - seg(t, 2.4, 3.2)) : 0;
    },
  };
}

// กรวยเยือกแข็ง (Cone of Cold): ลมหิมะพุ่งเป็นกรวยใหญ่ หนามน้ำแข็งงอกขึ้นทั่วกรวย
function spFrostCone(fx, len = 12) {
  const base = spCone(fx, "cold", len);
  const geo = new THREE.OctahedronGeometry(1, 0), mat = iceMaterial();
  const sp = Array.from({ length: 34 }, () => { const u = Math.sqrt(Math.random()), a = rand(-0.42, 0.42), m = new THREE.Mesh(geo, mat); m.visible = false; fx.root.add(m); return { m, x: Math.cos(a) * u * len, y: Math.sin(a) * u * len, t0: 0.08 + u * 0.4, h: rand(0.5, 1.1) * (0.6 + u), w: rand(0.18, 0.32) * (0.7 + u), r: rand(-0.4, 0.4) }; });
  const mist = fx.particles(300, { tex: textures().smoke });
  const frost = fx.add(plane(textures().glow, C("#bfe8ff"), 1, 0)); frost.position.set(len * 0.5, 0, 0.015);
  return {
    duration: 3.4,
    update(t, dt) {
      base.update(t, dt);
      const f = 1 - seg(t, 2.6, 3.3);
      frost.scale.set(len * 0.55 * easeOut(seg(t, 0.05, 0.5)), len * 0.42 * easeOut(seg(t, 0.05, 0.5)), 1); frost.material.opacity = 0.4 * f;
      for (const q of sp) {
        const g = easeOut(seg(t, q.t0, q.t0 + 0.2)) * f;
        q.m.visible = g > 0.01; q.m.position.set(q.x, q.y, q.h * g * 0.5); q.m.scale.set(q.w * g + 0.001, q.w * g + 0.001, q.h * g + 0.001); q.m.rotation.set(q.r, q.r * 0.5, q.r * 2);
      }
      if (t > 0.3 && t < 2.6 && Math.random() < 0.7) { const u = Math.random(), a = rand(-0.42, 0.42); mist.emit({ x: Math.cos(a) * u * len, y: Math.sin(a) * u * len, z: 0.1, vz: 0.2, ttl: 1.2, size: 0.4, size1: 1, color: C("#bfe8ff"), alpha: 0.3 }); }
    },
  };
}

// ฝูงแมลง (Insect Plague): แมลงนับพันบินวนหึ่งทั่ววงกลม
function spSwarm(fx) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = (fx.area && fx.area.r) || 4;
  const shade = fx.add(plane(T.disc, C("#0c0a04"), 0.01, 0, THREE.NormalBlending)); shade.position.set(X, 0, 0.01);
  const N = 420, bugs = Array.from({ length: N }, () => ({ a: rand(0, TAU), r: Math.sqrt(Math.random()) * R, w: rand(1.5, 4) * (Math.random() < 0.5 ? 1 : -1), z: rand(0.1, 1.2), ph: rand(0, TAU) }));
  const ps = fx.particles(N * 2 + 50, { blending: THREE.NormalBlending }), glint = fx.particles(400);
  return {
    duration: 4.2,
    update(t) {
      const k = easeOut(seg(t, 0, 0.7)), f = 1 - seg(t, 3.4, 4.1);
      shade.scale.setScalar(R * 1.05 * k); shade.material.opacity = 0.6 * k * f;
      if (f <= 0) return;
      for (const b of bugs) {
        const a = b.a + t * b.w / Math.max(0.5, b.r), r = b.r * k + Math.sin(t * 7 + b.ph) * 0.15;
        const x = X + Math.cos(a) * r, y = Math.sin(a) * r, z = b.z + Math.sin(t * 9 + b.ph) * 0.12;
        ps.emit({ x, y, z, ttl: 0.04, size: 0.17, size1: 0.17, color: C("#4a3a12"), alpha: 0.95 * f });
      }
      if (Math.random() < 0.7) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; glint.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.2, 1), vx: rand(-1, 1), vy: rand(-1, 1), ttl: 0.3, size: 0.06, size1: 0, color: C("#d8ff7a") }); }
    },
  };
}

// มือยักษ์เวท (Arcane Hand): กำปั้นพลังขนาดใหญ่โผล่กลางอากาศแล้วทุบลงที่เป้า
function spFist(fx, el = "force") {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const fist = fx.add(plane(glyphTex("fist"), cs[1], 1, 0)), halo = fx.add(plane(T.glow, cs[1], 1, 0));
  const ring = fx.add(plane(T.ring, cs[0], 0.01, 0)); ring.position.set(X, 0, 0.03);
  const crack = fx.add(plane(glyphTex("crack"), cs[0], 1, 0)); crack.position.set(X, 0, 0.02);
  const ps = fx.particles(900), dust = fx.particles(120, { tex: T.smoke, blending: THREE.NormalBlending });
  const HIT = 0.75; let hit = false;
  return {
    duration: 2.4,
    update(t) {
      const appear = easeOut(seg(t, 0, 0.35)), wind = seg(t, 0.35, 0.55), down = seg(t, 0.55, HIT), f = 1 - seg(t, 1.5, 2.1);
      const z = 2.2 + wind * 0.6 - down * 2.6;
      fist.position.set(X, 0, Math.max(0.3, z)); halo.position.copy(fist.position);
      fist.scale.setScalar(1.6 * appear); fist.material.opacity = appear * f; fist.rotation.z = -fx.root.rotation.z;
      halo.scale.setScalar(2.4 * appear); halo.material.opacity = 0.5 * appear * f;
      if (!hit && t >= HIT) {
        hit = true; fx.flash(0.4, 0.25); fx.shake(0.25, 0.5);
        for (let i = 0; i < 500; i++) { const a = rand(0, TAU), s = rand(1, 5); ps.emit({ x: X, y: 0, z: 0.2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.5, 3), grav: -6, drag: 1.5, ttl: rand(0.4, 0.8), size: rand(0.06, 0.14), size1: 0, color: pick3(cs) }); }
        for (let i = 0; i < 26; i++) { const a = rand(0, TAU); dust.emit({ x: X + Math.cos(a) * 0.5, y: Math.sin(a) * 0.5, z: 0.1, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, drag: 2, ttl: 1.2, size: 0.4, size1: 1.1, color: C("#a89880"), alpha: 0.5 }); }
      }
      const s = seg(t, HIT, HIT + 0.45); ring.scale.setScalar(0.2 + 2.2 * easeOut(s)); ring.material.opacity = hit ? 0.9 * (1 - s) : 0;
      crack.scale.setScalar(1.8); crack.rotation.z = -fx.root.rotation.z; crack.material.opacity = hit ? 0.9 * (1 - seg(t, 1.4, 2.3)) : 0;
    },
  };
}

// กำแพงตามแนวเส้น: force = แผ่นพลังใสเรืองแสงเป็นช่องๆ · stone = แท่งหินโผล่ขึ้นจากพื้นเรียงกัน
function spWallPanel(fx, kind, len = 20) {
  const T = textures(), cs = elc(kind === "stone" || kind === "thorns" ? "nature" : kind === "ice" ? "cold" : "force");
  const n = Math.max(4, Math.round(len / 2)) * (kind === "thorns" ? 3 : 1);
  const stone = kind === "stone" ? new THREE.MeshStandardMaterial({ color: 0x8a7e6a, roughness: 0.9, flatShading: true }) : kind === "ice" ? iceMaterial() : kind === "thorns" ? new THREE.MeshStandardMaterial({ color: 0x2f5a1a, emissive: 0x0c2006, roughness: 0.7, flatShading: true }) : null;
  const geo = kind === "thorns" ? new THREE.ConeGeometry(0.5, 1, 5).rotateX(Math.PI / 2) : kind === "ice" ? new THREE.OctahedronGeometry(0.7, 0) : new THREE.BoxGeometry(1, 1, 1);
  const thin = kind === "thorns" ? 0.35 : kind === "ice" ? 0.8 : 0.95;
  const panels = Array.from({ length: n }, (_, i) => {
    const x = 0.5 + (i + 0.5) * (len / n);
    if (stone) { const m = new THREE.Mesh(geo, stone); const y = kind === "thorns" ? rand(-0.45, 0.45) : 0; m.position.set(x, y, 0); if (kind === "thorns") m.rotation.set(rand(-0.5, 0.5), rand(-0.5, 0.5), 0); m.visible = false; fx.root.add(m); return { m, x, y, t0: i * (kind === "thorns" ? 0.014 : 0.04), h: kind === "thorns" ? rand(0.6, 1.3) : rand(1.1, 1.6) }; }
    const m = fx.add(plane(T.square, cs[1], 1, 0)); m.position.set(x, 0, 0.02); const e = fx.add(plane(T.glow, cs[0], 1, 0)); e.position.set(x, 0, 0.03); return { m, e, x, t0: i * 0.04 };
  });
  const ps = fx.particles(1200), dust = fx.particles(300, { tex: T.smoke, blending: THREE.NormalBlending });
  return {
    duration: 4,
    update(t) {
      const f = 1 - seg(t, 3.2, 3.9);
      for (const p of panels) {
        const g = easeOut(seg(t, p.t0, p.t0 + 0.3));
        if (stone) { p.m.visible = g * f > 0.01; p.m.scale.set(len / n * thin * (kind === "thorns" ? 3 : 1), kind === "stone" ? 0.5 : 0.6, p.h * g * f + 0.001); p.m.position.z = p.h * g * f / 2; if (g > 0 && g < 1 && Math.random() < 0.5) dust.emit({ x: p.x, y: rand(-0.4, 0.4), z: 0.1, vx: rand(-0.3, 0.3), vy: rand(-0.8, 0.8), vz: 0.4, ttl: 1, size: 0.3, size1: 0.8, color: C(kind === "ice" ? "#d8f0ff" : "#a89880"), alpha: 0.5 }); continue; }
        p.m.scale.set(len / n / 2 * 0.95 * g, 0.14 * g, 1); p.m.material.opacity = (0.5 + 0.2 * Math.sin(t * 6 + p.x)) * g * f;
        p.e.scale.set(len / n / 2 * g, 0.4 * g, 1); p.e.material.opacity = 0.35 * g * f;
        if (g > 0 && f > 0 && Math.random() < 0.3) ps.emit({ x: p.x + rand(-0.5, 0.5), y: rand(-0.08, 0.08), z: rand(0.1, 1.5), vz: 0.3, ttl: 0.6, size: 0.07, size1: 0, color: cs[0] });
      }
    },
  };
}

const L5_FX = {
  sp_animate_objects: (fx) => spSummon(fx, "force", "servant"),
  sp_antilife_shell: (fx) => spWard(fx, "nature", "shield"),
  sp_arcane_hand: (fx) => spFist(fx, "force"),
  sp_awaken: (fx) => spNature(fx, "plants"),
  sp_cloudkill: (fx) => spStorm(fx, "stink"),
  sp_commune: (fx) => spPillar(fx, "radiant"),
  sp_commune_with_nature: (fx) => spScan(fx, "nature", 6),
  sp_cone_of_cold: (fx) => spFrostCone(fx, 12),
  sp_conjure_elemental: (fx) => spSpiritGuard(fx, fx.tint && EL[fx.tint] ? fx.tint : "fire"),
  sp_contact_other_plane: (fx) => spMind(fx, "psychic"),
  sp_contagion: (fx) => spTouch(fx, "poison"),
  sp_creation: (fx) => spBuff(fx, "arcane", "stitch"),
  sp_dispel_evil_and_good: (fx) => spBanish(fx, "radiant"),
  sp_dominate_person: (fx) => spMark(fx, "psychic", "chain"),
  sp_dream: (fx) => spMind(fx, "psychic"),
  sp_flame_strike: (fx) => spFlameStrike(fx),
  sp_geas: (fx) => spMark(fx, "radiant", "chain"),
  sp_greater_restoration: (fx) => SPELL_FX.cleanse(fx),
  sp_hallow: (fx) => spDome(fx, "#fff0b0", 6, "light"),
  sp_hold_monster: (fx) => spMark(fx, "arcane", "chain"),
  sp_insect_plague: (fx) => spSwarm(fx),
  sp_legend_lore: (fx) => spScan(fx, "arcane", 4),
  sp_mass_cure_wounds: (fx) => SPELL_FX.massheal(fx),
  sp_mislead: (fx) => spMirror(fx, "arcane", "mirror"),
  sp_modify_memory: (fx) => spMind(fx, "psychic"),
  sp_passwall: (fx) => spTeleport(fx, "arcane"),
  sp_planar_binding: (fx) => spMark(fx, "force", "chain"),
  sp_raise_dead: (fx) => SPELL_FX.revive(fx),
  sp_reincarnate: (fx) => SPELL_FX.revive(fx),
  sp_scrying: (fx) => spScan(fx, "cold", 5),
  sp_seeming: (fx) => spIllusion(fx, "psychic"),
  sp_summon_dragon: (fx) => spSummon(fx, fx.tint && EL[fx.tint] ? fx.tint : "fire", "servant"),
  sp_telekinesis: (fx) => spHand(fx, "force"),
  sp_telepathic_bond: (fx) => spWhisper(fx, "psychic"),
  sp_teleportation_circle: (fx) => spWard(fx, "arcane", "ward"),
  sp_tree_stride: (fx) => spTeleport(fx, "nature"),
  sp_wall_of_force: (fx) => spWallPanel(fx, "force", 20),
  sp_wall_of_stone: (fx) => spWallPanel(fx, "stone", 20),
};
Object.assign(SPELL_FX, L5_FX);

// ===================== Spell FX · ระดับ 6 =====================
// สายฟ้าลูกโซ่ (Chain Lightning): สายฟ้าฟาดเป้าหลัก แล้วกระโดดต่อไปอีก 3 จุดรอบๆ
function spChainLightning(fx) {
  const cs = elc("lightning");
  const L = fx.travel || 0, X = L >= 0.5 ? L : 3;
  const pts = [[0, 0], [X, 0]];
  for (let i = 0; i < 3; i++) { const a = rand(0, TAU), d = rand(2, 4.5), p = pts[pts.length - 1]; pts.push([p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]); }
  const segs = pts.slice(1).map((p, i) => ({ a: pts[i], b: p, t0: 0.15 + i * 0.16, bolts: [0, 1].map(() => { const b = new Bolt(cs[0], 18); b.line.material.opacity = 0; fx.add(b.line); return b; }), hit: elementHit(fx, "lightning", i ? 0.8 : 1.2), fired: false }));
  const glow = fx.particles(1600);
  return {
    duration: 0.15 + 4 * 0.16 + 1.4,
    update(t) {
      for (const s of segs) {
        const on = t >= s.t0 ? Math.max(0, 1 - (t - s.t0) / 0.5) : 0;
        if (on > 0) {
          s.bolts.forEach((b, j) => { b.set(new THREE.Vector3(s.a[0], s.a[1], 0.4), new THREE.Vector3(s.b[0], s.b[1], 0.4), 0.08 + j * 0.04); b.line.material.opacity = on * (j ? 0.6 : 1); });
          for (const p of s.bolts[0].pts) if (Math.random() < 0.5) glow.emit({ x: p.x, y: p.y, z: p.z, ttl: 0.12, size: 0.35, size1: 0.15, color: cs[1], alpha: 0.7 * on });
        } else s.bolts.forEach((b) => (b.line.material.opacity = 0));
        if (!s.fired && t >= s.t0) { s.fired = true; s.hit.fire(s.b[0], s.b[1], 0.3, t); fx.flash(0.35, 0.15); fx.shake(0.1, 0.2); }
        s.hit.update(t);
      }
    },
  };
}

// สลายธาตุ (Disintegrate): ลำแสงเขียวบางคมพุ่งใส่เป้า เป้าสลายเป็นผงฝุ่นปลิว
function spDisintegrate(fx) {
  const T = textures(), cs = [C("#f0ffe0"), C("#7aff3a"), C("#1f8a10")];
  const L = fx.travel || 0, X = L >= 0.5 ? L : 3;
  const rO = fx.add(plane(T.glow, cs[1], 1, 0)), rI = fx.add(plane(T.glow, cs[0], 1, 0));
  const rune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); rune.position.set(0, 0, 0.015);
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.4);
  const dust = fx.particles(1600), sp = fx.particles(600);
  const FIRE = 0.35; let burst = false;
  return {
    duration: 2.8,
    update(t) {
      rune.scale.setScalar(0.9 * easeOut(seg(t, 0, 0.25))); rune.rotation.z = t * 5; rune.material.opacity = 0.9 * (1 - seg(t, 1.1, 1.5));
      if (t < FIRE) for (let i = 0; i < 8; i++) { const a = rand(0, TAU), r = rand(0.3, 0.7); sp.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.4, vx: -Math.cos(a) * r * 5, vy: -Math.sin(a) * r * 5, ttl: 0.15, size: 0.07, size1: 0, color: cs[1] }); }
      const on = seg(t, FIRE, FIRE + 0.05) * (1 - seg(t, FIRE + 0.7, FIRE + 1));
      for (const [m, w, o] of [[rO, 0.16, 0.9], [rI, 0.05, 1]]) { m.position.set(X / 2, 0, 0.4); m.scale.set(X / 2, w * (1 + 0.2 * Math.sin(t * 60)), 1); m.material.opacity = o * on; }
      if (on > 0) for (let i = 0; i < 4; i++) { const q = rand(0, X); sp.emit({ x: q, y: rand(-0.04, 0.04), z: 0.4, vz: 0.3, ttl: 0.3, size: 0.08, size1: 0, color: cs[0] }); }
      const rs = seg(t, FIRE, FIRE + 0.9); ring.scale.setScalar(0.4 + 0.5 * Math.sin(rs * Math.PI)); ring.material.opacity = 0.8 * Math.sin(rs * Math.PI);
      if (t > FIRE && t < FIRE + 0.9) for (let i = 0; i < 18; i++) { const a = rand(0, TAU), r = rand(0, 0.45); dust.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.1, 0.8), vx: rand(0.3, 1.2), vy: rand(-0.4, 0.4), vz: rand(0.3, 1.2), drag: 0.8, ttl: rand(0.8, 1.5), size: rand(0.04, 0.09), size1: 0, color: Math.random() < 0.4 ? cs[1] : C("#c8c0a0") }); }
      if (!burst && t > FIRE + 0.9) { burst = true; fx.flash(0.3, 0.2); for (let i = 0; i < 300; i++) { const a = rand(0, TAU), s = rand(0.5, 2.5); dust.emit({ x: X, y: 0, z: 0.4, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0, 1.5), drag: 1.5, ttl: rand(0.6, 1.2), size: rand(0.04, 0.09), size1: 0, color: C("#c8c0a0") }); } }
    },
  };
}

// ลำแสงสุริยะ (Sunbeam): ลำแสงอาทิตย์หนาจ้าพุ่งยาวจากมือ
function spSunbeam(fx, len = 12) {
  const T = textures(), cs = elc("radiant");
  const bO = fx.add(plane(T.glow, cs[2], 1, 0)), bM = fx.add(plane(T.glow, cs[1], 1, 0)), bI = fx.add(plane(T.glow, cs[0], 1, 0));
  const rune = fx.add(plane(T.sigil, cs[1], 0.01, 0)); rune.position.set(0, 0, 0.015);
  const ps = fx.particles(2000), rays = fx.particles(300);
  return {
    duration: 2.6,
    update(t) {
      const k = easeOut(seg(t, 0.1, 0.3)), f = 1 - seg(t, 1.6, 2.2), reach = len * k;
      rune.scale.setScalar(1.1 * easeOut(seg(t, 0, 0.2))); rune.rotation.z = t * 2; rune.material.opacity = 0.9 * f;
      for (const [m, w, o] of [[bO, 0.85, 0.5], [bM, 0.45, 0.8], [bI, 0.15, 1]]) { m.position.set(0.3 + reach / 2, 0, 0.4); m.scale.set(Math.max(0.001, reach / 2), w * (1 + 0.08 * Math.sin(t * 40)), 1); m.material.opacity = o * k * f; }
      if (k > 0 && t < 1.6) for (let i = 0; i < 24; i++) { const q = rand(0.3, 0.3 + reach); ps.emit({ x: q, y: rand(-0.4, 0.4), z: 0.4, vx: rand(2, 5), vy: rand(-0.6, 0.6), vz: rand(0, 0.8), ttl: rand(0.3, 0.6), size: rand(0.07, 0.15), size1: 0, color: pick3(cs) }); }
      if (t > 0.3 && t < 0.35) { fx.flash(0.4, 0.3); fx.shake(0.1, 0.4); }
      if (t < 1.6 && Math.random() < 0.6) { const a = rand(0, TAU); rays.emit({ x: 0, y: 0, z: 0.4, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, ttl: 0.3, size: 0.15, size1: 0, color: cs[0] }); }
    },
  };
}

// วงมรณะ (Circle of Death): คลื่นพลังความตายสีดำม่วงแผ่ออกเป็นวงใหญ่ หมอกกะโหลกลอยขึ้น
function spDeathWave(fx, el = "necrotic") {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = (fx.area && fx.area.r) || 12;
  const core = fx.add(plane(T.sigil, cs[1], 0.01, 0)); core.position.set(X, 0, 0.02);
  const rings = [0, 1, 2].map((i) => { const m = fx.add(plane(T.ring, i ? cs[1] : cs[0], 0.01, 0)); m.position.set(X, 0, 0.03 + i * 0.005); return m; });
  const dark = fx.add(plane(T.disc, C(el === "necrotic" ? "#0a0410" : "#fff6d0"), 0.01, 0, el === "necrotic" ? THREE.NormalBlending : THREE.AdditiveBlending)); dark.position.set(X, 0, 0.01);
  const smoke = fx.particles(700, { tex: T.smoke, blending: THREE.NormalBlending }), sp = fx.particles(1500);
  return {
    duration: 3.6,
    update(t) {
      const ck = easeOut(seg(t, 0, 0.5)), cf = 1 - seg(t, 2.4, 3.2);
      core.scale.setScalar(2.2 * ck); core.rotation.z = -t * 2; core.material.opacity = 0.9 * ck * cf;
      rings.forEach((m, i) => { const s = seg(t, 0.5 + i * 0.15, 1.5 + i * 0.15); m.scale.setScalar(0.3 + R * easeOut(s)); m.material.opacity = 0.9 * (s > 0 ? 1 - s * s : 0); });
      const ds = seg(t, 0.5, 1.6); dark.scale.setScalar(R * 1.05 * easeOut(ds)); dark.material.opacity = 0.45 * ds * cf;
      if (t > 0.5 && t < 1.7) { const r = R * easeOut(seg(t, 0.5, 1.5)); for (let i = 0; i < 40; i++) { const a = rand(0, TAU); sp.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, vz: rand(0.3, 1.5), drag: 1.5, ttl: rand(0.4, 0.8), size: rand(0.1, 0.2), size1: 0, color: pick3(cs) }); } for (let i = 0; i < 6; i++) { const a = rand(0, TAU); smoke.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vz: rand(0.3, 0.8), ttl: rand(1.2, 1.8), size: 0.5, size1: 1.3, color: C(el === "necrotic" ? "#140620" : "#fff0c0"), alpha: el === "necrotic" ? 0.6 : 0.25 }); } }
      if (t > 0.5 && t < 0.55) { fx.flash(0.3, 0.3); fx.shake(0.18, 0.6); }
    },
  };
}

// กำแพงใบมีด (Blade Barrier): ใบมีดพลังหมุนวนคมกริบเรียงเป็นแนวกำแพง
function spBlades(fx, len = 20) {
  const T = textures(), cs = elc("force");
  const N = Math.round(len * 2.2), bl = Array.from({ length: N }, (_, i) => ({ m: fx.add(plane(T.glow, i % 3 ? cs[0] : cs[1], 1, 0)), x: 0.5 + rand(0, len), y: rand(-0.35, 0.35), z: rand(0.2, 1.4), w: rand(8, 16) * (Math.random() < 0.5 ? 1 : -1), ph: rand(0, TAU), t0: rand(0, 0.4) }));
  const band = fx.add(plane(T.square, cs[2], 1, 0)); band.position.set(0.5 + len / 2, 0, 0.012);
  const sp = fx.particles(1500);
  return {
    duration: 4.2,
    update(t) {
      const f = 1 - seg(t, 3.4, 4.1);
      band.scale.set(len / 2, 0.4, 1); band.material.opacity = 0.18 * easeOut(seg(t, 0, 0.4)) * f;
      for (const b of bl) {
        const g = easeOut(seg(t, b.t0, b.t0 + 0.3)) * f, a = b.ph + t * b.w;
        b.m.position.set(b.x + Math.cos(a) * 0.15, b.y + Math.sin(a) * 0.15, b.z); b.m.rotation.z = a; b.m.scale.set(0.35 * g, 0.03, 1); b.m.material.opacity = 0.95 * g;
        if (g > 0.5 && Math.random() < 0.08) sp.emit({ x: b.m.position.x, y: b.m.position.y, z: b.z, vx: -Math.sin(a) * 2, vy: Math.cos(a) * 2, ttl: 0.2, size: 0.06, size1: 0, color: cs[0] });
      }
    },
  };
}

const L6_FX = {
  sp_blade_barrier: (fx) => spBlades(fx, 20),
  sp_chain_lightning: (fx) => spChainLightning(fx),
  sp_circle_of_death: (fx) => spDeathWave(fx),
  sp_conjure_fey: (fx) => spSummon(fx, "psychic", "servant"),
  sp_contingency: (fx) => spWard(fx, "arcane", "ward"),
  sp_create_undead: (fx) => spSummon(fx, "necrotic", "servant"),
  sp_disintegrate: (fx) => spDisintegrate(fx),
  sp_eyebite: (fx) => spMind(fx, "necrotic"),
  sp_find_the_path: (fx) => spScan(fx, "radiant", 5),
  sp_flesh_to_stone: (fx) => spMark(fx, "nature", "chain"),
  sp_forbiddance: (fx) => spDome(fx, "#fff0b0", 8, "light"),
  sp_freezing_sphere: (fx) => spFireball(fx, "cold"),
  sp_globe_of_invulnerability: (fx) => spWard(fx, "force", "shield"),
  sp_guards_and_wards: (fx) => spWard(fx, "arcane", "ward"),
  sp_harm: (fx) => spPillar(fx, "necrotic"),
  sp_heal: (fx) => SPELL_FX.divine(fx),
  sp_heroes_feast: (fx) => spAura(fx, "radiant", "berries"),
  sp_instant_summons: (fx) => spTeleport(fx, "arcane"),
  sp_irresistible_dance: (fx) => spMind(fx, "psychic"),
  sp_magic_jar: (fx) => spMind(fx, "necrotic"),
  sp_mass_suggestion: (fx) => spScan(fx, "psychic", 6),
  sp_move_earth: (fx) => spBuff(fx, "nature", "tremor"),
  sp_planar_ally: (fx) => spSummon(fx, "radiant", "servant"),
  sp_programmed_illusion: (fx) => spCube(fx, "psychic", 6, "image"),
  sp_sunbeam: (fx) => spSunbeam(fx, 12),
  sp_transport_via_plants: (fx) => spTeleport(fx, "nature"),
  sp_true_seeing: (fx) => spBuff(fx, "arcane", "eye"),
  sp_wall_of_ice: (fx) => spWallPanel(fx, "ice", 20),
  sp_wall_of_thorns: (fx) => spWallPanel(fx, "thorns", 12),
  sp_wind_walk: (fx) => spCube(fx, "arcane", 3, "fog"),
  sp_word_of_recall: (fx) => spTeleport(fx, "radiant"),
};
Object.assign(SPELL_FX, L6_FX);

// ===================== Spell FX · ระดับ 7 =====================
// พายุเพลิง (Fire Storm): เสาไฟพวยพุ่งขึ้นจากพื้นหลายจุดต่อเนื่องในพื้นที่
function spFireStorm(fx, n = 6) {
  const T = textures(), cs = elc("fire");
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const cols = Array.from({ length: n }, (_, i) => ({ x: X + (i ? rand(-2.2, 2.2) : 0), y: i ? rand(-2.2, 2.2) : 0, t0: 0.1 + i * 0.12, mark: fx.add(plane(T.square, cs[2], 1, 0)), fired: false }));
  cols.forEach((c) => c.mark.position.set(c.x, c.y, 0.012));
  const fl = fx.particles(3600), smoke = fx.particles(240, { tex: T.smoke, blending: THREE.NormalBlending }), emb = fx.particles(600);
  return {
    duration: 3.6,
    update(t) {
      for (const c of cols) {
        const k = seg(t, c.t0 - 0.1, c.t0), f = 1 - seg(t, c.t0 + 1.4, c.t0 + 2.2);
        c.mark.scale.set(1, 1, 1); c.mark.material.opacity = 0.35 * k * f;
        if (!c.fired && t >= c.t0) { c.fired = true; fx.shake(0.1, 0.2); fx.flash(0.15, 0.15); }
        if (c.fired && f > 0) for (let i = 0; i < 26; i++) fl.emit({ x: c.x + rand(-0.9, 0.9), y: c.y + rand(-0.9, 0.9), z: 0.05, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(2, 4.5), drag: 0.5, ttl: rand(0.35, 0.75), size: rand(0.3, 0.6), size1: 0.05, color: pick3(cs), alpha: f });
        if (c.fired && f > 0 && Math.random() < 0.4) smoke.emit({ x: c.x, y: c.y, z: 2, vz: 0.8, ttl: 1.4, size: 0.6, size1: 1.5, color: C("#2a1a12"), alpha: 0.45 });
        if (c.fired && f > 0 && Math.random() < 0.6) emb.emit({ x: c.x + rand(-1, 1), y: c.y + rand(-1, 1), z: 1, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(1, 3), grav: -2, ttl: 1, size: 0.06, size1: 0, color: cs[0] });
      }
    },
  };
}

// นิ้วมรณะ (Finger of Death): ลำพลังดำม่วงจากนิ้ว เป้าโดนดูดชีวิต วิญญาณกะโหลกลอยขึ้น
function spFingerDeath(fx) {
  const T = textures(), cs = elc("necrotic");
  const L = fx.travel || 0, X = L >= 0.5 ? L : 3;
  const bolts = [0, 1, 2].map(() => { const b = new Bolt(cs[0], 20); b.line.material.opacity = 0; fx.add(b.line); return b; });
  const rO = fx.add(plane(T.glow, cs[1], 1, 0));
  const skull = fx.add(plane(glyphTex("skull"), cs[0], 1, 0)), sh = fx.add(plane(T.glow, cs[1], 1, 0));
  const smoke = fx.particles(500, { tex: T.smoke, blending: THREE.NormalBlending }), sp = fx.particles(800);
  const FIRE = 0.3;
  return {
    duration: 2.8,
    update(t) {
      const on = seg(t, FIRE, FIRE + 0.05) * (1 - seg(t, FIRE + 0.5, FIRE + 0.8));
      bolts.forEach((b, i) => { if (on > 0) b.set(new THREE.Vector3(0.3, 0, 0.4), new THREE.Vector3(X, 0, 0.4), 0.04 + i * 0.03); b.line.material.opacity = on * (i ? 0.6 : 1); });
      rO.position.set(X / 2, 0, 0.4); rO.scale.set(X / 2, 0.22, 1); rO.material.opacity = 0.7 * on;
      if (t < FIRE) for (let i = 0; i < 8; i++) { const a = rand(0, TAU), r = rand(0.3, 0.6); sp.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.4, vx: -Math.cos(a) * r * 4, vy: -Math.sin(a) * r * 4, ttl: 0.15, size: 0.08, size1: 0, color: cs[0] }); }
      if (t > FIRE && t < FIRE + 1.2) for (let i = 0; i < 6; i++) { const a = rand(0, TAU), r = rand(0, 0.5); smoke.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.2, vz: rand(0.4, 1), ttl: rand(0.8, 1.3), size: 0.3, size1: 0.9, color: C("#14051e"), alpha: 0.7 }); }
      const sk = seg(t, FIRE + 0.4, FIRE + 1.0), sf = 1 - seg(t, FIRE + 1.6, FIRE + 2.3);
      skull.position.set(X, 0, 0.6 + 1.2 * seg(t, FIRE + 0.4, FIRE + 2.3)); skull.rotation.z = -fx.root.rotation.z; skull.scale.setScalar(1.4 * easeOut(sk)); skull.material.opacity = sk * sf;
      sh.position.copy(skull.position); sh.scale.setScalar(2 * easeOut(sk)); sh.material.opacity = 0.4 * sk * sf;
      if (t > FIRE && t < FIRE + 0.05) { fx.flash(0.3, 0.2); fx.shake(0.12, 0.3); }
    },
  };
}

// กรงพลัง (Forcecage): ซี่กรงพลังเรืองแสงตกลงมาครอบเป็นลูกบาศก์
function spForcecage(fx, size = 4) {
  const T = textures(), cs = elc("force");
  const X = fx.travel >= 0.5 ? fx.travel : 0, h = size / 2;
  const bars = [];
  for (let i = 0; i <= 6; i++) { const u = -h + (i / 6) * size; for (const [x, y] of [[u, -h], [u, h], [-h, u], [h, u]]) bars.push({ m: fx.add(plane(T.glow, cs[0], 1, 0)), x: X + x, y }); }
  const edge = [0, 1, 2, 3].map((i) => { const m = fx.add(plane(T.square, cs[1], 1, 0)); const v = i < 2; m.position.set(X + (v ? (i ? h : -h) : 0), v ? 0 : i === 2 ? h : -h, 0.02); m.userData.v = v; return m; });
  const floor = fx.add(plane(T.square, cs[2], 1, 0)); floor.position.set(X, 0, 0.01);
  const sp = fx.particles(600);
  return {
    duration: 4,
    update(t) {
      const drop = easeOut(seg(t, 0, 0.35)), f = 1 - seg(t, 3.2, 3.9);
      bars.forEach((b, i) => { b.m.position.set(b.x, b.y, 0.2 + 1.8 * (1 - drop)); b.m.scale.setScalar(0.22); b.m.material.opacity = 0.9 * drop * f * (0.8 + 0.2 * Math.sin(t * 8 + i)); });
      edge.forEach((m) => { m.scale.set(m.userData.v ? 0.04 : h, m.userData.v ? h : 0.04, 1); m.material.opacity = 0.9 * drop * f; });
      floor.scale.set(h, h, 1); floor.material.opacity = 0.12 * drop * f;
      if (t > 0.35 && t < 0.4) { fx.shake(0.15, 0.3); fx.flash(0.2, 0.15); for (let i = 0; i < 200; i++) { const b = bars[(Math.random() * bars.length) | 0], a = rand(0, TAU); sp.emit({ x: b.x, y: b.y, z: 0.1, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, vz: rand(0, 1), ttl: 0.5, size: 0.08, size1: 0, color: cs[0] }); } }
    },
  };
}

// แรงโน้มถ่วงกลับด้าน (Reverse Gravity): ทุกอย่างในวงลอยพุ่งขึ้นฟ้า เศษหินฝุ่นลอยวน
function spReverseGrav(fx) {
  const T = textures(), cs = elc("arcane");
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = Math.min(10, (fx.area && fx.area.r) || 6);
  const ring = fx.add(plane(T.ring, cs[1], 0.01, 0)); ring.position.set(X, 0, 0.02);
  const sig = fx.add(plane(T.sigil, cs[2], 0.01, 0)); sig.position.set(X, 0, 0.015);
  const rocks = fx.particles(1400, { blending: THREE.NormalBlending }), sp = fx.particles(900), dust = fx.particles(200, { tex: T.smoke, blending: THREE.NormalBlending });
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.2, 3.9);
      ring.scale.setScalar(R * k); ring.rotation.z = t * 0.5; ring.material.opacity = 0.8 * k * f;
      sig.scale.setScalar(R * k); sig.rotation.z = -t * 0.3; sig.material.opacity = 0.3 * k * f;
      if (t < 3.2) {
        for (let i = 0; i < 12; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; rocks.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vz: rand(1.5, 4), grav: 2, ttl: rand(0.8, 1.4), size: rand(0.06, 0.16), size1: 0.04, color: C(Math.random() < 0.5 ? "#6a5a48" : "#8a7a62") }); }
        for (let i = 0; i < 8; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; sp.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vz: rand(2, 5), ttl: 0.8, size: 0.06, size1: 0, color: pick3(cs) }); }
        if (Math.random() < 0.5) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; dust.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vz: 1.2, ttl: 1.2, size: 0.4, size1: 1, color: C("#a89880"), alpha: 0.35 }); }
      }
    },
  };
}

// สายรุ้งมรณะ (Prismatic Spray): ลำแสง 7 สีแผ่เป็นกรวย
function spPrismatic(fx, len = 12) {
  const T = textures();
  const base = spCone(fx, "arcane", len, true);
  const hues = ["#ff3030", "#ff8a1a", "#ffe030", "#3aff5a", "#3a9aff", "#6a3aff", "#d03aff"];
  const rays = hues.map((h, i) => ({ m: fx.add(plane(T.glow, C(h), 1, 0)), a: (i / 6 - 0.5) * 0.8, t0: 0.05 + i * 0.05 }));
  return {
    duration: 2.4,
    update(t, dt) {
      base.update(t, dt);
      for (const r of rays) { const k = easeOut(seg(t, r.t0, r.t0 + 0.2)), f = 1 - seg(t, 0.9, 1.5), l = len * k; r.m.position.set(Math.cos(r.a) * l / 2, Math.sin(r.a) * l / 2, 0.35); r.m.rotation.z = r.a; r.m.scale.set(Math.max(0.001, l / 2), 0.14, 1); r.m.material.opacity = 0.9 * k * f; }
    },
  };
}

const L7_FX = {
  sp_arcane_sword: (fx) => spSmite(fx, "force"),
  sp_conjure_celestial: (fx) => spPillar(fx, "radiant"),
  sp_delayed_blast_fireball: (fx) => spFireball(fx, "fire"),
  sp_divine_word: (fx) => spDeathWave(fx, "radiant"),
  sp_etherealness: (fx) => spMirror(fx, "arcane", "invis"),
  sp_finger_of_death: (fx) => spFingerDeath(fx),
  sp_fire_storm: (fx) => spFireStorm(fx, 6),
  sp_forcecage: (fx) => spForcecage(fx, 4),
  sp_magnificent_mansion: (fx) => spWard(fx, "arcane", "ward"),
  sp_mirage_arcane: (fx) => spCube(fx, "nature", 8, "image"),
  sp_plane_shift: (fx) => spBanish(fx, "arcane"),
  sp_prismatic_spray: (fx) => spPrismatic(fx, 12),
  sp_project_image: (fx) => spMirror(fx, "arcane", "mirror"),
  sp_regenerate: (fx) => SPELL_FX.heal(fx),
  sp_resurrection: (fx) => SPELL_FX.revive(fx),
  sp_reverse_gravity: (fx) => spReverseGrav(fx),
  sp_sequester: (fx) => spMirror(fx, "arcane", "invis"),
  sp_simulacrum: (fx) => spMirror(fx, "cold", "mirror"),
  sp_symbol: (fx) => spWard(fx, "necrotic", "ward"),
  sp_teleport: (fx) => spTeleport(fx, "force"),
};
Object.assign(SPELL_FX, L7_FX);

// ===================== Spell FX · ระดับ 8–9 =====================
// ฝนดาวตก (Meteor Swarm): ลูกอุกกาบาต 4 ลูกพุ่งลงจากฟ้าเฉียงๆ ระเบิดเป็นวงเพลิงทีละลูก
function spMeteorSwarm(fx) {
  const T = textures(), cs = elc("fire");
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = Math.min(8, (fx.area && fx.area.r) || 8), H = Math.min(9, fx.zCap);
  const spots = [[0, 0], [R * 0.9, R * 0.5], [-R * 0.7, R * 0.8], [R * 0.2, -R * 1.0]].map(([dx, dy], i) => ({ x: X + dx, y: dy, t0: 0.15 + i * 0.28, cm: comet(fx, cs, 1.1), ball: fx.add(fresnelSphere(EL.fire[1], 0)), ring: fx.add(plane(T.ring, cs[0], 0.01, 0)), scorch: fx.add(plane(T.disc, C("#1a0a04"), 0.01, 0, THREE.NormalBlending)), boom: false }));
  spots.forEach((s) => { s.ball.position.set(s.x, s.y, 0.3); s.ring.position.set(s.x, s.y, 0.03); s.scorch.position.set(s.x, s.y, 0.01); });
  const fl = fx.particles(4000), trail = fx.particles(1600), smoke = fx.particles(300, { tex: T.smoke, blending: THREE.NormalBlending }), deb = fx.particles(800, { blending: THREE.NormalBlending });
  const FALL = 0.55, r = R * 0.5;
  return {
    duration: 0.15 + 3 * 0.28 + FALL + 2.6,
    update(t) {
      for (const s of spots) {
        const u = (t - s.t0) / FALL;
        if (u >= 0 && u < 1) {
          const x = s.x - 3 * (1 - u), z = H * (1 - u);
          s.cm.set(x, z, 1, t); s.cm.g.position.y = s.y; s.cm.g.rotation.y = Math.atan2(H, 3);
          for (let i = 0; i < 12; i++) trail.emit({ x: x + rand(-0.15, 0.15), y: s.y + rand(-0.15, 0.15), z: z + rand(-0.1, 0.1), vz: 0.3, ttl: rand(0.3, 0.6), size: rand(0.2, 0.4), size1: 0.04, color: pick3(cs) });
        } else s.cm.set(s.x, 0.2, 0, t);
        if (!s.boom && u >= 1) {
          s.boom = true; fx.flash(0.6, 0.35); fx.shake(0.3, 0.6);
          for (let i = 0; i < 700; i++) { const a = rand(0, TAU), sp = rand(0.5, 1.2) * r * 2.4; fl.emit({ x: s.x, y: s.y, z: 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 3), drag: 3, ttl: rand(0.6, 1.2), size: rand(0.35, 0.7), size1: 0.06, color: pick3(cs) }); }
          for (let i = 0; i < 150; i++) { const a = rand(0, TAU), sp = rand(1, 4); deb.emit({ x: s.x, y: s.y, z: 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(2, 5), grav: -10, ttl: rand(0.6, 1.1), size: rand(0.06, 0.14), size1: 0.04, color: C("#3a2a1e") }); }
          for (let i = 0; i < 30; i++) { const a = rand(0, TAU); smoke.emit({ x: s.x + Math.cos(a) * r * 0.4, y: s.y + Math.sin(a) * r * 0.4, z: 0.4, vx: Math.cos(a) * r * 0.6, vy: Math.sin(a) * r * 0.6, vz: rand(0.5, 1.2), drag: 1.2, ttl: rand(1.6, 2.4), size: 0.6, size1: 1.8, color: C("#2a1a12"), alpha: 0.55 }); }
        }
        const e = t - s.t0 - FALL;
        if (e >= 0) {
          const g = easeOut(seg(e, 0, 0.3)), f = 1 - seg(e, 0.25, 1);
          const bs = Math.max(0.001, r * 0.9 * g); s.ball.scale.set(bs, bs, bs * 0.7); s.ball.material.uniforms.uOpacity.value = f;
          const rs = seg(e, 0, 0.5); s.ring.scale.setScalar(0.3 + r * 1.6 * easeOut(rs)); s.ring.material.opacity = 0.9 * (1 - rs);
          s.scorch.scale.setScalar(r * 1.1 * g); s.scorch.material.opacity = 0.65 * (1 - seg(e, 1.8, 2.5));
        }
      }
    },
  };
}

// แผ่นดินไหว (Earthquake): พื้นสั่นต่อเนื่อง รอยแยกร้าวแผ่ออก เศษหินกระเด็น ฝุ่นตลบ
function spEarthquake(fx) {
  const T = textures();
  const X = fx.travel >= 0.5 ? fx.travel : 0, R = Math.min(12, (fx.area && fx.area.r) || 12);
  const cracks = Array.from({ length: 7 }, (_, i) => { const m = fx.add(plane(glyphTex("crack"), C("#ff7a2a"), 1, 0)); m.position.set(X + (i ? rand(-0.6, 0.6) * R : 0), i ? rand(-0.6, 0.6) * R : 0, 0.02); m.rotation.z = rand(0, TAU); m.userData.s = i ? rand(1.2, 2) : 2.8; m.userData.t0 = i * 0.25; return m; });
  const ring = fx.add(plane(T.ring, C("#c8a070"), 0.01, 0)); ring.position.set(X, 0, 0.03);
  const deb = fx.particles(1500, { blending: THREE.NormalBlending }), dust = fx.particles(500, { tex: T.smoke, blending: THREE.NormalBlending });
  return {
    duration: 4.4,
    update(t) {
      const f = 1 - seg(t, 3.6, 4.3);
      if (t < 3.4 && Math.floor(t * 6) !== Math.floor((t - 0.016) * 6)) fx.shake(0.18, 0.2);
      cracks.forEach((m) => { const g = easeOut(seg(t, m.userData.t0, m.userData.t0 + 0.4)); m.scale.setScalar(m.userData.s * g + 0.001); m.material.opacity = 0.5 * g * f * (0.7 + 0.3 * Math.sin(t * 9 + m.userData.s * 5)); });
      const rs = (t * 0.8) % 1; ring.scale.setScalar(R * rs + 0.1); ring.material.opacity = 0.5 * (1 - rs) * f;
      if (t < 3.4) {
        for (let i = 0; i < 10; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; deb.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.05, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(1, 3.5), grav: -10, ttl: rand(0.4, 0.8), size: rand(0.06, 0.16), size1: 0.04, color: C(Math.random() < 0.5 ? "#5a4a38" : "#7a6a52") }); }
        for (let i = 0; i < 3; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; dust.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: 0.1, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: 0.4, ttl: rand(1.2, 2), size: 0.6, size1: 1.6, color: C("#a89070"), alpha: 0.45 }); }
      }
    },
  };
}

// สึนามิ (Tsunami): กำแพงน้ำยักษ์ก่อตัวแล้วซัดไปข้างหน้าตามแนวเส้น ฟองคลื่นแตกกระจาย
function spTsunami(fx, len = 20, wid = 6) {
  const T = textures(), cs = elc("cold");
  const water = fx.particles(4000), foam = fx.particles(1500), mist = fx.particles(300, { tex: T.smoke });
  const band = fx.add(plane(T.square, C("#1a5a9a"), 1, 0, THREE.NormalBlending));
  return {
    duration: 4.2,
    update(t) {
      const rise = easeOut(seg(t, 0, 0.6)), push = seg(t, 0.6, 3.2), f = 1 - seg(t, 3.2, 4);
      const front = 0.5 + len * 0.15 + len * 0.75 * push;
      band.position.set((0.5 + front) / 2, 0, 0.012); band.scale.set(Math.max(0.001, (front - 0.5) / 2), wid / 2, 1); band.material.opacity = 0.35 * rise * f;
      if (t < 3.2) for (let i = 0; i < 50; i++) { const y = rand(-wid / 2, wid / 2); water.emit({ x: front + rand(-0.6, 0.2), y, z: rand(0, 2.5) * rise, vx: rand(1, 3), vz: rand(0.5, 2), grav: -5, ttl: rand(0.3, 0.6), size: rand(0.25, 0.5), size1: 0.1, color: Math.random() < 0.6 ? cs[2] : cs[1], alpha: 0.85 }); }
      if (t < 3.2) for (let i = 0; i < 24; i++) foam.emit({ x: front + rand(-0.2, 0.4), y: rand(-wid / 2, wid / 2), z: rand(1.5, 3) * rise, vx: rand(1.5, 3), vz: rand(0.5, 2), grav: -6, ttl: rand(0.3, 0.6), size: rand(0.08, 0.18), size1: 0, color: cs[0] });
      if (t < 3.2 && Math.random() < 0.7) mist.emit({ x: front, y: rand(-wid / 2, wid / 2), z: 2, vx: 1, vz: 0.5, ttl: 1, size: 0.8, size1: 1.8, color: cs[1], alpha: 0.3 });
      if (t > 0.6 && Math.floor(t * 3) !== Math.floor((t - 0.016) * 3) && t < 3.2) fx.shake(0.12, 0.3);
    },
  };
}

// วาจาสังหาร (Power Word Kill/Stun/Heal): อักขระพลังขนาดใหญ่ปรากฏเหนือเป้าแล้วกระแทกลง
function spPowerWord(fx, el) {
  const T = textures(), cs = elc(el);
  const X = fx.travel >= 0.5 ? fx.travel : 0;
  const rune = fx.add(plane(T.sigil, cs[1], 0.01, 0)), ring = fx.add(plane(T.ring, cs[0], 0.01, 0)); ring.position.set(X, 0, 0.03);
  const col = fx.add(beam(cs[1], 0)); col.position.x = X;
  const ps = fx.particles(1200);
  const HIT = 0.7; let hit = false;
  return {
    duration: 2.6,
    update(t) {
      const k = easeOut(seg(t, 0, 0.4)), down = seg(t, 0.4, HIT), f = 1 - seg(t, 1.6, 2.3);
      rune.position.set(X, 0, 2.4 * (1 - down) + 0.03); rune.scale.setScalar(1.6 * k * (1 + 0.6 * (1 - down) * 0)); rune.rotation.z = t * 3; rune.material.opacity = 0.95 * k * f;
      if (t < HIT) for (let i = 0; i < 10; i++) { const a = rand(0, TAU), r = rand(1, 2); ps.emit({ x: X + Math.cos(a) * r, y: Math.sin(a) * r, z: rune.position.z, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, ttl: 0.3, size: 0.08, size1: 0, color: cs[0] }); }
      if (!hit && t >= HIT) { hit = true; fx.flash(0.6, 0.3); fx.shake(0.25, 0.5); for (let i = 0; i < 600; i++) { const a = rand(0, TAU), s = rand(1, 5); ps.emit({ x: X, y: 0, z: 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0, 2), drag: 2, ttl: rand(0.4, 0.9), size: rand(0.08, 0.16), size1: 0, color: pick3(cs) }); } }
      const s = seg(t, HIT, HIT + 0.5); ring.scale.setScalar(0.3 + 3 * easeOut(s)); ring.material.opacity = hit ? 0.9 * (1 - s) : 0;
      const ck = seg(t, HIT - 0.05, HIT) * (1 - seg(t, HIT + 0.1, HIT + 0.7)); col.scale.set(0.6 * ck + 0.001, 0.6 * ck + 0.001, Math.min(5, fx.zCap)); col.material.opacity = 0.8 * ck;
    },
  };
}

// หยุดเวลา (Time Stop): โดมเทาซีดแผ่ออก หน้าปัดนาฬิกายักษ์หยุดนิ่ง อนุภาคค้างกลางอากาศ
function spTimeStop(fx) {
  const T = textures(), cs = [C("#ffffff"), C("#c8d0e8"), C("#6a7090")];
  const R = 6;
  const dome = fx.add(plane(T.disc, cs[1], 0.01, 0)), ring = fx.add(plane(T.ring, cs[0], 0.01, 0)), dial = fx.add(plane(T.sigil, cs[0], 0.01, 0));
  dome.position.z = 0.01; ring.position.z = 0.03; dial.position.z = 0.02;
  const hand = fx.add(plane(T.glow, cs[0], 1, 0)), hand2 = fx.add(plane(T.glow, cs[0], 1, 0));
  const frozen = []; const ps = fx.particles(400);
  return {
    duration: 4,
    update(t) {
      const k = easeOut(seg(t, 0, 0.5)), f = 1 - seg(t, 3.2, 3.9);
      dome.scale.setScalar(R * k); dome.material.opacity = 0.2 * k * f;
      ring.scale.setScalar(R * k); ring.material.opacity = 0.8 * k * f;
      dial.scale.setScalar(2.4 * k); dial.rotation.z = t < 0.5 ? -t * 10 : -5; dial.material.opacity = 0.7 * k * f;
      const a1 = t < 0.5 ? -t * 20 : -10, a2 = t < 0.5 ? -t * 2 : -1;
      for (const [m, a, l] of [[hand, a1, 1.1], [hand2, a2, 0.7]]) { m.position.set(Math.cos(a) * l / 2, Math.sin(a) * l / 2, 0.05); m.rotation.z = a; m.scale.set(l / 2, 0.05, 1); m.material.opacity = 0.95 * k * f; }
      if (t > 0.3 && t < 0.6) for (let i = 0; i < 20; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * R; ps.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(0.2, 1.5), ttl: 3.2, size: rand(0.05, 0.1), size1: 0.05, color: cs[Math.random() < 0.5 ? 0 : 1], alpha: 0.9 }); }
      if (t > 0.48 && t < 0.52) fx.flash(0.35, 0.3);
    },
  };
}

const L8_FX = {
  sp_animal_shapes: (fx) => spIllusion(fx, "nature"),
  sp_antimagic_field: (fx) => spWard(fx, "force", "shield"),
  sp_antipathysympathy: (fx) => spMark(fx, "psychic", "chain"),
  sp_befuddlement: (fx) => spMind(fx, "psychic"),
  sp_clone: (fx) => spMirror(fx, "arcane", "mirror"),
  sp_control_weather: (fx) => spCallLightning(fx),
  sp_demiplane: (fx) => spBanish(fx, "arcane"),
  sp_dominate_monster: (fx) => spMark(fx, "psychic", "chain"),
  sp_earthquake: (fx) => spEarthquake(fx),
  sp_glibness: (fx) => spWhisper(fx, "radiant"),
  sp_holy_aura: (fx) => spSpiritGuard(fx, "radiant"),
  sp_incendiary_cloud: (fx) => spStorm(fx, "ember"),
  sp_maze: (fx) => spBanish(fx, "psychic"),
  sp_mind_blank: (fx) => spWard(fx, "psychic", "shield"),
  sp_power_word_stun: (fx) => spPowerWord(fx, "psychic"),
  sp_sunburst: (fx) => spFireball(fx, "radiant"),
  sp_tsunami: (fx) => spTsunami(fx, 20, 6),
  sp_astral_projection: (fx) => spMirror(fx, "arcane", "invis"),
  sp_foresight: (fx) => spBuff(fx, "radiant", "eye"),
  sp_gate: (fx) => spBanish(fx, "arcane"),
  sp_imprisonment: (fx) => spForcecage(fx, 2),
  sp_mass_heal: (fx) => SPELL_FX.massheal(fx),
  sp_meteor_swarm: (fx) => spMeteorSwarm(fx),
  sp_power_word_heal: (fx) => SPELL_FX.divine(fx),
  sp_power_word_kill: (fx) => spPowerWord(fx, "necrotic"),
  sp_prismatic_wall: (fx) => spWallPanel(fx, "force", 18),
  sp_shapechange: (fx) => spIllusion(fx, "arcane"),
  sp_storm_of_vengeance: (fx) => spCallLightning(fx),
  sp_time_stop: (fx) => spTimeStop(fx),
  sp_true_polymorph: (fx) => spIllusion(fx, "arcane"),
  sp_true_resurrection: (fx) => SPELL_FX.revive(fx),
  sp_weird: (fx) => spDeathWave(fx, "psychic"),
  sp_wish: (fx) => spPillar(fx, "arcane"),
};
Object.assign(SPELL_FX, L8_FX);

// ===================== Town Doors · ประตูวาร์ปเคลื่อนไหว =====================
// in  = ประตูเวทผุดขึ้น บานประตูเปิดออก แสงพุ่ง วังวนดูดประกายเข้าไป แล้วปิดหาย
// out = ประตูปรากฏพร้อมเปิดอยู่ แสงระเบิดออก ประกายพุ่งออกมา บานประตูปิดลง แล้วสลาย
let DOOR_TEX = null;
function doorTextures() {
  if (DOOR_TEX) return DOOR_TEX;
  const arch = (g, x0, y0, w, h) => { g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0, y0 + w / 2); g.arc(x0 + w / 2, y0 + w / 2, w / 2, Math.PI, 0); g.lineTo(x0 + w, y0 + h); g.closePath(); };
  DOOR_TEX = {
    // กรอบซุ้มประตูหินแกะสลักเรืองแสงทอง
    frame: canvasTex(256, 384, (g, W, H) => {
      g.lineJoin = "round";
      arch(g, 18, 14, W - 36, H - 26); g.fillStyle = "#3a2c4a"; g.fill();
      g.globalCompositeOperation = "destination-out"; arch(g, 40, 36, W - 80, H - 50); g.fill(); g.globalCompositeOperation = "source-over";
      g.shadowColor = "#ffcf6a"; g.shadowBlur = 22; g.lineWidth = 16; g.strokeStyle = "#ffd88a"; arch(g, 18, 14, W - 36, H - 26); g.stroke();
      g.shadowBlur = 0; g.lineWidth = 5; g.strokeStyle = "#fff4cf"; arch(g, 18, 14, W - 36, H - 26); g.stroke();
      g.lineWidth = 3; g.strokeStyle = "#c06bff"; arch(g, 40, 36, W - 80, H - 50); g.stroke();
      g.fillStyle = "#ffe6a8"; g.font = "bold 20px serif"; g.textAlign = "center";
      const runes = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ";
      for (let i = 0; i < 12; i++) { const a = Math.PI + (i / 11) * Math.PI, r = (W - 60) / 2; g.fillText(runes[i], W / 2 + Math.cos(a) * r, 14 + (W - 36) / 2 + Math.sin(a) * r + 8); }
      g.fillStyle = "#ffd88a"; g.beginPath(); g.moveTo(W / 2, 4); g.lineTo(W / 2 + 14, 22); g.lineTo(W / 2, 40); g.lineTo(W / 2 - 14, 22); g.closePath(); g.fill();
    }),
    // ช่องประตู: แสงวังวนข้างใน
    hole: canvasTex(256, 384, (g, W, H) => {
      arch(g, 40, 36, W - 80, H - 50); g.save(); g.clip();
      const gr = g.createRadialGradient(W / 2, H * 0.58, 4, W / 2, H * 0.58, H * 0.55);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.18, "#fff0b8"); gr.addColorStop(0.45, "#c06bff"); gr.addColorStop(1, "#2a0a4a");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 4;
      for (let i = 0; i < 5; i++) { g.beginPath(); for (let k = 0; k <= 80; k++) { const t = k / 80, a = i * 1.26 + t * 9, r = t * H * 0.42; const x = W / 2 + Math.cos(a) * r * 0.7, y = H * 0.58 + Math.sin(a) * r; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.restore();
    }),
    // บานประตูไม้ (ครึ่งซ้าย/ขวา) มีอักขระเรืองแสง
    leaf: [0, 1].map((side) => canvasTex(88, 384, (g, W, H) => {
      const full = 176, x0 = side ? -88 : 0;
      g.save(); g.translate(x0, 0); arch(g, 0, 36, full, H - 50); g.restore();
      g.save(); g.clip();
      const wood = g.createLinearGradient(0, 0, W, 0); wood.addColorStop(0, side ? "#5a3418" : "#7a4a22"); wood.addColorStop(1, side ? "#7a4a22" : "#5a3418");
      g.fillStyle = wood; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(30,15,5,0.6)"; g.lineWidth = 3; for (let x = 14; x < W; x += 22) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, H); g.stroke(); }
      g.fillStyle = "#2a1a0e"; for (const y of [H * 0.32, H * 0.72]) g.fillRect(0, y, W, 12);
      g.fillStyle = "#d8a84a"; for (const y of [H * 0.32, H * 0.72]) for (let x = 8; x < W; x += 30) { g.beginPath(); g.arc(x, y + 6, 4, 0, Math.PI * 2); g.fill(); }
      g.shadowColor = "#c06bff"; g.shadowBlur = 14; g.fillStyle = "#e7c4ff"; g.font = "bold 34px serif"; g.textAlign = "center";
      g.fillText(side ? "ᛟ" : "ᛞ", W / 2, H * 0.55);
      g.shadowBlur = 0; g.fillStyle = "#ffd88a"; g.beginPath(); g.arc(side ? 16 : W - 16, H * 0.6, 7, 0, Math.PI * 2); g.fill();
      g.restore();
    })),
  };
  return DOOR_TEX;
}
function warpDoor(fx, mode) {
  const T = textures(), D = doorTextures();
  const cs = [C("#fff4cf"), C("#ffcf6a"), C("#c06bff")];
  const OUT = mode === "out";
  const Wd = 0.5, Hd = 0.75, Y0 = 0.2;          // ครึ่งกว้าง/ครึ่งสูงของประตู (หน่วยช่อง) และยกขึ้นจากจุดกลาง
  const g = new THREE.Group(); fx.root.add(g);
  const mk = (tex, color, w, h, z, blend) => { const m = plane(tex, color, 1, 0, blend); m.scale.set(w, h, 1); m.position.set(0, Y0, z); g.add(m); return m; };
  const floorRing = fx.add(plane(T.sigil, cs[2], 0.01, 0)); floorRing.position.z = 0.012;
  const floorGlow = fx.add(plane(T.glow, cs[1], 0.01, 0)); floorGlow.position.z = 0.01;
  const halo = mk(T.glow, cs[2], 1.2, 1.45, 0.02);
  const hole = mk(D.hole, C("#ffffff"), Wd, Hd, 0.03, THREE.NormalBlending);
  const vortex = mk(T.sigil, cs[0], 0.3, 0.3, 0.035); vortex.position.y = Y0 + 0.05;
  const leafL = mk(D.leaf[0], C("#ffffff"), Wd * 0.34, Hd, 0.04, THREE.NormalBlending);
  const leafR = mk(D.leaf[1], C("#ffffff"), Wd * 0.34, Hd, 0.04, THREE.NormalBlending);
  const frame = mk(D.frame, C("#ffffff"), Wd, Hd, 0.05, THREE.NormalBlending);
  const OHW = Wd * 176 / 256;                      // ครึ่งกว้างของช่องประตู
  const rays = fx.particles(300), sparks = fx.particles(900), dust = fx.particles(200, { tex: T.smoke });
  const DUR = 2.1;
  return {
    duration: DUR,
    update(t) {
      g.rotation.z = -fx.root.rotation.z;
      // ผุดขึ้น / สลาย
      const rise = OUT ? easeOut(seg(t, 0, 0.25)) : easeOut(seg(t, 0, 0.35));
      const vanish = 1 - seg(t, DUR - 0.45, DUR);
      const vis = rise * vanish;
      g.scale.set(0.6 + 0.4 * rise, (0.2 + 0.8 * rise) * (0.85 + 0.15 * vanish), 1);
      g.position.y = -0.15 * (1 - rise);
      for (const m of [frame, leafL, leafR]) m.material.opacity = vis;
      // เปิด/ปิดบานประตู (0 = ปิด, 1 = เปิดสุด): in เปิดช่วง 0.35–0.8 แล้วค้าง · out เปิดอยู่แล้วปิดช่วง 1.1–1.5
      const open = OUT ? 1 - easeOut(seg(t, 1.1, 1.5)) : easeOut(seg(t, 0.35, 0.8)) * (1 - easeOut(seg(t, 1.45, 1.8)));
      const lw = (OHW / 2) * Math.max(0.05, 1 - open * 0.9);   // บานแคบลงเข้าหาบานพับ = หมุนเปิดเข้าข้างใน
      leafL.scale.x = lw; leafL.position.x = -OHW + lw;
      leafR.scale.x = lw; leafR.position.x = OHW - lw;
      leafL.position.y = leafR.position.y = Y0;
      const light = open * vis;
      hole.material.opacity = Math.min(1, light * 1.2);
      vortex.material.opacity = light * 0.9; vortex.rotation.z = (OUT ? -1 : 1) * t * 6; vortex.scale.setScalar(0.27 + 0.05 * Math.sin(t * 9));
      halo.material.opacity = 0.65 * light * (0.85 + 0.15 * Math.sin(t * 13));
      floorRing.scale.setScalar(0.95 * rise); floorRing.rotation.z = t * 1.8; floorRing.material.opacity = 0.8 * vis;
      floorGlow.scale.setScalar(1.25 * rise); floorGlow.material.opacity = 0.45 * vis;
      // ประกาย: in = ถูกดูดเข้าช่องประตู · out = พุ่งออกมา
      if (light > 0.2 && t < DUR - 0.4) for (let i = 0; i < 10; i++) {
        const a = rand(0, TAU), r = rand(0.55, 0.95);
        if (OUT) sparks.emit({ x: rand(-0.12, 0.12), y: Y0 + rand(-0.2, 0.25), z: 0.06, vx: Math.cos(a) * rand(0.6, 1.8), vy: Math.sin(a) * rand(0.6, 1.8), drag: 2, ttl: rand(0.4, 0.8), size: rand(0.03, 0.06), size1: 0, color: Math.random() < 0.5 ? cs[1] : cs[2] });
        else sparks.emit({ x: Math.cos(a) * r, y: Y0 + Math.sin(a) * r, z: 0.06, vx: -Math.cos(a) * r * 2.4, vy: -Math.sin(a) * r * 2.4, ttl: 0.4, size: rand(0.03, 0.055), size1: 0.01, color: Math.random() < 0.5 ? cs[0] : cs[2] });
      }
      if (light > 0.5 && Math.random() < 0.5) { const a = rand(-0.7, 0.7) - Math.PI / 2; rays.emit({ x: 0, y: Y0 - 0.12, z: 0.02, vx: Math.cos(a) * 1.3, vy: Math.sin(a) * 1.3, ttl: 0.35, size: 0.14, size1: 0.03, color: cs[1], alpha: 0.6 }); }
      if (t < 0.4 && Math.random() < 0.6) dust.emit({ x: rand(-0.4, 0.4), y: rand(-0.06, 0.06), z: 0.02, vy: rand(-0.25, 0.06), ttl: 0.9, size: 0.12, size1: 0.3, color: C("#d8c8f0"), alpha: 0.35 });
      if (Math.abs(t - (OUT ? 0.15 : 0.6)) < 0.017) fx.flash(0.25, 0.25);
    },
  };
}
// วงวาร์ปค้างที่ประตู (บอกผู้เล่นว่าตรงนี้เข้าวาร์ปได้): วงเวทหมุน แสงวังวนเต้นช้าๆ ประกายลอยขึ้น ค้างจนกว่าจะ release
function warpIdle(fx) {
  const T = textures(), cs = [C("#fff4cf"), C("#ffcf6a"), C("#c06bff")];
  const ring = fx.add(plane(T.ring, cs[2], 0.01, 0)); ring.position.z = 0.012;
  const sig = fx.add(plane(T.sigil, cs[2], 0.01, 0)); sig.position.z = 0.014;
  const sig2 = fx.add(plane(T.sigil, cs[1], 0.01, 0)); sig2.position.z = 0.016;
  const core = fx.add(plane(T.glow, cs[1], 0.01, 0)); core.position.z = 0.018;
  const halo = fx.add(plane(T.glow, cs[2], 0.01, 0)); halo.position.z = 0.01;
  const motes = fx.particles(260), swirl = fx.particles(200);
  const E = () => (fx.endAt != null ? fx.endAt : Infinity);
  let acc = 0, last = 0;
  return {
    get duration() { return E() + 0.6; },
    update(t) {
      const k = easeOut(seg(t, 0, 0.6)) * (1 - seg(t, E(), E() + 0.5));
      const p = 0.5 + 0.5 * Math.sin(t * 2.2);
      ring.scale.setScalar(0.5 * k); ring.material.opacity = (0.55 + 0.25 * p) * k;
      sig.scale.setScalar(0.46 * k); sig.rotation.z = t * 0.8; sig.material.opacity = 0.6 * k;
      sig2.scale.setScalar(0.3 * k); sig2.rotation.z = -t * 1.4; sig2.material.opacity = 0.5 * k;
      core.scale.setScalar((0.22 + 0.05 * p) * k); core.material.opacity = (0.45 + 0.3 * p) * k;
      halo.scale.setScalar(0.75 * k); halo.material.opacity = 0.22 * k;
      const dt = Math.min(0.1, t - last); last = t; acc += dt;
      if (k > 0.3 && E() === Infinity) while (acc > 0.06) {
        acc -= 0.06;
        const a = rand(0, TAU), r = rand(0.15, 0.42);
        motes.emit({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0.03, vz: rand(0.2, 0.5), vy: rand(0.05, 0.2), ttl: rand(0.8, 1.4), size: rand(0.025, 0.05), size1: 0, color: Math.random() < 0.5 ? cs[1] : cs[2] });
        const b = rand(0, TAU); swirl.emit({ x: Math.cos(b) * 0.45, y: Math.sin(b) * 0.45, z: 0.02, vx: -Math.cos(b) * 0.7 - Math.sin(b) * 0.5, vy: -Math.sin(b) * 0.7 + Math.cos(b) * 0.5, ttl: 0.55, size: 0.035, size1: 0.01, color: cs[0], alpha: 0.8 });
      }
    },
  };
}
Object.assign(SPELL_FX, { warpdoor_in: (fx) => warpDoor(fx, "in"), warpdoor_out: (fx) => warpDoor(fx, "out"), warp_idle: (fx) => warpIdle(fx) });

// ===================== Spell FX · สัญลักษณ์ลายเส้นนีออนตามบริบทเวท =====================
// สัญลักษณ์ทุกตัววาดเองในกล่อง 100×100 (คำสั่งแบบ SVG ย่อ: M L Q C Z และ O = วงกลม cx cy r)
const GLYPHS = {
  owl: "M38 50 Q20 40 6 46 Q20 52 24 60 Q30 58 38 58 M62 50 Q80 40 94 46 Q80 52 76 60 Q70 58 62 58 M50 28 C38 28 34 42 38 56 C41 66 46 72 50 74 C54 72 59 66 62 56 C66 42 62 28 50 28 Z M41 32 L38 22 L46 29 M59 32 L62 22 L54 29 O44 42 5 O56 42 5 M48 48 L50 53 L52 48 M46 74 L44 80 M54 74 L56 80",
  horse: "M30 85 L34 60 Q30 45 38 30 L36 18 L44 26 Q54 20 64 26 Q78 34 84 50 Q86 56 80 58 L70 56 Q62 54 58 60 L56 85 M38 30 Q30 40 32 55 M42 28 Q34 42 36 58 O62 36 2.5 O80 52 1.5",
  paw: "M50 58 C36 58 34 76 50 78 C66 76 64 58 50 58 Z O32 46 6 O44 36 6 O56 36 6 O68 46 6",
  heart: "M50 80 C30 64 18 50 22 36 C26 24 42 22 50 36 C58 22 74 24 78 36 C82 50 70 64 50 80 Z",
  skull: "M50 18 C30 18 22 32 24 48 C25 56 30 60 32 62 L32 72 L42 72 L42 78 L58 78 L58 72 L68 72 L68 62 C70 60 75 56 76 48 C78 32 70 18 50 18 Z O40 46 7 O60 46 7 M50 54 L46 62 L54 62 Z M44 72 L44 78 M50 72 L50 78 M56 72 L56 78",
  eye: "M10 50 Q50 14 90 50 Q50 86 10 50 Z O50 50 14 O50 50 5 M50 18 L50 10 M30 26 L24 18 M70 26 L76 18",
  chain: "M14 42 L30 42 C38 42 38 58 30 58 L14 58 C6 58 6 42 14 42 Z M50 34 C58 34 58 66 50 66 C42 66 42 34 50 34 Z M70 42 L86 42 C94 42 94 58 86 58 L70 58 C62 58 62 42 70 42 Z M34 50 L66 50",
  lock: "M36 46 L36 34 C36 18 64 18 64 34 L64 46 M28 46 L72 46 L72 82 L28 82 Z O50 60 5 M50 64 L50 72",
  unlock: "M36 46 L36 34 C36 18 64 18 64 28 M28 46 L72 46 L72 82 L28 82 Z O50 60 5 M50 64 L50 72",
  hammer: "M28 20 L64 20 L64 36 L28 36 Z M64 24 L76 24 L76 32 L64 32 M44 36 L44 84 L52 84 L52 36",
  sword: "M50 10 L56 22 L56 66 L44 66 L44 22 Z M32 66 L68 66 L68 72 L32 72 Z M47 72 L47 86 L53 86 L53 72 O50 90 4 M50 18 L50 62",
  shield: "M50 14 L80 24 L78 52 C74 70 62 80 50 88 C38 80 26 70 22 52 L20 24 Z M50 24 L70 31 L68 52 C65 64 58 72 50 78 C42 72 35 64 32 52 L30 31 Z",
  feather: "M30 86 Q34 50 70 14 Q80 40 60 62 Q46 76 30 86 Z M30 86 L66 22 M44 62 L36 58 M52 50 L44 44 M58 38 L52 32",
  berries: "O40 56 9 O58 52 9 O50 70 9 M50 40 Q52 28 60 22 M56 26 Q70 20 72 30 Q62 34 56 26 Z",
  hand: "M34 88 L32 60 L26 46 C24 40 30 38 33 44 L38 54 L38 22 C38 16 45 16 45 22 L45 46 L46 16 C46 10 53 10 53 16 L53 46 L55 20 C55 14 62 14 62 20 L61 48 L64 30 C64 24 71 24 71 30 L68 66 C66 78 60 86 56 88 Z",
  lips: "M14 50 Q30 30 50 40 Q70 30 86 50 Q70 74 50 72 Q30 74 14 50 Z M14 50 Q50 58 86 50",
  speech: "M16 24 L84 24 L84 64 L46 64 L30 80 L32 64 L16 64 Z O36 44 3 O50 44 3 O64 44 3",
  book: "M50 30 Q34 22 14 26 L14 78 Q34 74 50 82 Q66 74 86 78 L86 26 Q66 22 50 30 Z M50 30 L50 82 M22 40 L42 42 M22 52 L42 54 M58 42 L78 40 M58 54 L78 52",
  moon: "M60 14 C36 18 24 40 30 62 C36 82 60 90 78 80 C58 78 44 62 46 44 C48 30 54 20 60 14 Z M72 30 L74 36 L80 38 L74 40 L72 46 L70 40 L64 38 L70 36 Z",
  sun: "O50 50 16 M50 14 L50 26 M50 74 L50 86 M14 50 L26 50 M74 50 L86 50 M24 24 L33 33 M67 67 L76 76 M76 24 L67 33 M33 67 L24 76",
  snow: "M50 12 L50 88 M17 31 L83 69 M17 69 L83 31 M44 18 L50 24 L56 18 M44 82 L50 76 L56 82 M20 40 L26 36 L24 28 M80 60 L74 64 L76 72 M20 60 L26 64 L24 72 M80 40 L74 36 L76 28",
  bolt: "M58 10 L28 54 L48 54 L40 90 L74 42 L54 42 L64 10 Z",
  flame: "M50 88 C30 86 22 70 28 54 C32 44 40 40 40 28 C48 34 52 42 52 50 C56 44 58 38 56 30 C70 40 78 56 74 70 C70 82 62 88 50 88 Z M50 86 C42 84 40 74 44 66 C46 62 50 60 50 54 C56 60 60 68 58 76 C56 82 54 86 50 86 Z",
  drop: "M50 12 C40 32 26 48 26 62 C26 78 38 88 50 88 C62 88 74 78 74 62 C74 48 60 32 50 12 Z M38 64 Q40 74 48 78",
  leaf: "M20 80 Q30 30 80 20 Q74 70 20 80 Z M20 80 Q48 52 70 30",
  spider: "O50 46 8 O50 62 11 M44 42 Q30 30 22 34 M44 46 Q28 42 18 48 M44 54 Q28 58 20 68 M44 58 Q32 68 28 82 M56 42 Q70 30 78 34 M56 46 Q72 42 82 48 M56 54 Q72 58 80 68 M56 58 Q68 68 72 82",
  wing: "M20 70 Q30 30 80 20 Q76 34 66 40 Q74 44 70 52 Q60 54 52 54 Q58 60 52 66 Q36 70 20 70 Z",
  target: "O50 50 26 O50 50 6 M50 14 L50 34 M50 66 L50 86 M14 50 L34 50 M66 50 L86 50",
  mask: "M14 38 Q50 26 86 38 Q86 64 66 70 Q56 72 50 62 Q44 72 34 70 Q14 64 14 38 Z M28 46 Q34 40 42 46 Q34 52 28 46 Z M58 46 Q66 40 72 46 Q66 52 58 46 Z",
  note: "M40 74 L40 24 L74 16 L74 66 M40 34 L74 26 O32 76 9 O66 68 9",
  star: "M50 12 L59 38 L86 38 L64 54 L72 82 L50 66 L28 82 L36 54 L14 38 L41 38 Z",
  cloud: "M24 70 C10 70 10 50 24 48 C24 32 44 28 50 40 C56 26 80 30 76 48 C90 48 90 70 76 70 Z",
  feet: "M40 30 C30 30 28 52 34 60 C38 66 46 64 46 56 C46 46 50 30 40 30 Z O38 22 3 O45 20 3 M62 52 C52 52 50 74 56 82 C60 88 68 86 68 78 C68 68 72 52 62 52 Z O60 44 3 O67 42 3",
  brain: "M50 22 C40 14 26 20 26 32 C16 36 16 52 24 56 C20 66 30 76 40 72 C44 80 50 78 50 72 Z M50 22 C60 14 74 20 74 32 C84 36 84 52 76 56 C80 66 70 76 60 72 C56 80 50 78 50 72 M34 38 Q40 44 36 50 M66 38 Q60 44 64 50",
  bell: "M50 16 C36 16 30 30 30 44 L30 62 L22 72 L78 72 L70 62 L70 44 C70 30 64 16 50 16 Z O50 78 5 M46 16 L46 10 L54 10 L54 16",
  lens: "O44 42 20 M58 56 L82 80",
  needle: "M24 76 L76 24 M70 22 L78 30 M24 76 Q40 90 50 70 Q60 50 76 64",
  candle: "M40 50 L60 50 L60 86 L40 86 Z M50 44 C42 40 44 28 50 20 C56 28 58 40 50 44 Z",
  ghost: "M30 86 L30 44 C30 22 70 22 70 44 L70 86 L63 78 L57 86 L50 78 L43 86 L37 78 Z O42 46 4 O58 46 4",
  rope: "M50 88 Q40 78 50 68 Q60 58 50 48 Q40 38 50 28 Q60 18 50 10 O50 8 4",
  arrow: "M14 50 L80 50 M66 38 L82 50 L66 62 M14 50 L22 42 M14 50 L22 58",
  bang: "M44 16 L56 16 L53 62 L47 62 Z O50 76 6",
  laugh: "O50 50 32 M34 56 Q50 74 66 56 Z M36 40 Q40 34 44 40 M56 40 Q60 34 64 40",
  crack: "M50 50 L20 18 M50 50 L84 22 M50 50 L88 66 M50 50 L58 88 M50 50 L14 70 M32 32 L40 24 M70 34 L62 26 M72 60 L80 52 M54 72 L64 72 M28 60 L32 70",
  tree: "M50 88 L50 56 M50 66 L38 58 M50 62 L62 52 M50 14 C30 14 22 34 30 46 C22 56 34 66 44 60 C48 66 56 66 58 60 C68 66 80 56 72 46 C80 34 70 14 50 14 Z",
  dragon: "M14 60 L34 52 L40 38 L52 44 L62 34 L60 46 L80 48 L90 58 L78 62 L84 70 L66 68 L52 74 L34 70 Z O60 52 3 M40 38 L36 26 M52 44 L54 30",
  web: "M50 10 L50 90 M10 50 L90 50 M22 22 L78 78 M78 22 L22 78 M50 30 L64 36 L70 50 L64 64 L50 70 L36 64 L30 50 L36 36 Z M50 18 L73 27 L82 50 L73 73 L50 82 L27 73 L18 50 L27 27 Z",
  up: "M50 86 L50 20 M34 36 L50 18 L66 36 M34 58 L50 42 L66 58",
  holy: "M44 14 L56 14 L56 38 L80 38 L80 50 L56 50 L56 88 L44 88 L44 50 L20 50 L20 38 L44 38 Z",
  plus: "M42 18 L58 18 L58 42 L82 42 L82 58 L58 58 L58 82 L42 82 L42 58 L18 58 L18 42 L42 42 Z",
  mirror: "O50 42 22 M50 64 L50 86 M38 86 L62 86 M40 32 Q46 26 54 28",
  wind: "M14 36 L60 36 C72 36 72 20 60 22 M14 52 L78 52 C92 52 92 72 78 70 M14 68 L50 68 C60 68 60 82 50 80",
  muted: "M24 40 L38 40 L54 26 L54 74 L38 60 L24 60 Z M64 38 L84 62 M84 38 L64 62",
  dark: "O50 50 30 M50 20 C34 30 34 70 50 80 C40 70 40 30 50 20 Z",
  hourglass: "M30 16 L70 16 L70 22 C70 38 54 44 54 50 C54 56 70 62 70 78 L70 84 L30 84 L30 78 C30 62 46 56 46 50 C46 44 30 38 30 22 Z",
  scale: "M50 16 L50 84 M30 84 L70 84 M20 30 L80 30 M20 30 L10 56 L30 56 Z M80 30 L70 56 L90 56 Z",
  orb: "O50 50 28 O50 50 18 M30 30 Q40 22 50 22",
  vine: "M20 86 C30 60 60 70 50 46 C42 28 70 24 80 14 M44 64 Q34 58 32 50 M58 38 Q66 40 70 34",
  wolf: "M22 30 L30 12 L40 28 Q50 24 60 28 L70 12 L78 30 Q84 44 76 58 L58 82 Q50 88 42 82 L24 58 Q16 44 22 30 Z M36 46 L44 50 M64 46 L56 50 M44 70 L50 76 L56 70 Q50 66 44 70 Z",
  mountain: "M8 82 L36 30 L48 50 L62 22 L92 82 Z M30 42 L36 30 L42 40 M56 34 L62 22 L68 34",
  storm: "M24 50 C10 50 10 30 24 28 C24 12 44 8 50 20 C56 6 80 10 76 28 C90 28 90 50 76 50 Z M52 54 L40 72 L52 72 L44 90 M30 56 L26 66 M70 56 L66 66",
  clock: "O50 50 34 M50 50 L50 26 M50 50 L66 60 M50 16 L50 22 M84 50 L78 50 M50 84 L50 78 M16 50 L22 50",
  tent: "M10 82 L50 18 L90 82 Z M50 18 L50 82 M38 82 L50 58 L62 82",
  wings: "M50 40 Q30 20 8 26 Q18 34 16 42 Q24 44 22 52 Q34 54 44 50 Z M50 40 Q70 20 92 26 Q82 34 84 42 Q76 44 78 52 Q66 54 56 50 Z O50 48 6",
  fang: "M18 30 Q50 18 82 30 L74 36 L66 64 L58 38 L42 38 L34 64 L26 36 Z",
  fireburst: "O50 50 14 M50 8 L50 26 M50 74 L50 92 M8 50 L26 50 M74 50 L92 50 M20 20 L33 33 M67 67 L80 80 M80 20 L67 33 M33 67 L20 80",
  rune: "O50 50 36 O50 50 26 M50 14 L50 86 M18 32 L82 68 M18 68 L82 32",
  frog: "M30 70 C14 70 14 50 26 44 C22 30 36 24 42 34 L58 34 C64 24 78 30 74 44 C86 50 86 70 70 70 Z O38 36 4 O62 36 4 M38 56 Q50 64 62 56 M26 70 L16 82 M74 70 L84 82",
  tentacle: "M30 88 C30 60 54 60 50 40 C46 22 66 14 74 24 C80 32 70 40 64 34 M54 88 C56 72 70 70 72 56 M16 88 C16 74 26 70 24 58",
  wave: "M8 60 C20 40 34 40 40 56 C46 70 60 70 66 54 C72 40 86 40 92 56 M8 78 C20 62 34 62 40 74 C46 84 60 84 66 72 C72 62 86 62 92 74 M58 30 C66 18 82 20 84 34 C76 30 70 34 70 42",
  question: "M34 32 C34 14 66 14 66 32 C66 46 50 46 50 62 L50 66 O50 80 5",
  bug: "O50 30 9 O50 58 18 M50 40 L50 76 M34 50 L18 42 M34 60 L16 62 M36 70 L20 82 M66 50 L82 42 M66 60 L84 62 M64 70 L80 82 M44 22 L38 12 M56 22 L62 12",
  chest: "M18 46 L82 46 L82 82 L18 82 Z M18 46 L18 36 Q50 16 82 36 L82 46 M44 52 L56 52 L56 62 L44 62 Z",
  deadtree: "M50 88 L50 50 M50 64 L32 46 L26 30 M32 46 L18 42 M50 56 L68 40 L72 24 M68 40 L82 36 M50 50 L46 26 L50 14 M30 88 L70 88",
  hound: "M20 60 L30 40 L28 26 L40 34 Q54 30 64 38 L84 40 L88 48 L74 52 L70 70 L60 70 L58 58 L40 60 L36 74 L26 74 Z O42 42 2.5",
  bubble: "O50 50 34 M30 38 Q36 26 50 24 O50 50 8",
  fist: "M28 46 L28 30 C28 24 36 24 36 30 L36 44 L36 26 C36 20 45 20 45 26 L45 44 L45 24 C45 18 54 18 54 24 L54 44 L54 28 C54 22 63 22 63 28 L63 50 C68 46 74 50 70 56 L62 70 C58 78 52 82 44 82 L38 82 C32 82 28 76 28 70 Z",
  swarm: "O30 30 3 O60 24 3 O72 46 3 O40 54 3 O56 70 3 O26 74 3 O80 76 3 M26 30 L22 26 M34 30 L38 26 M56 24 L52 20 M64 24 L68 20 M36 54 L32 50 M44 54 L48 50 M52 70 L48 66 M60 70 L64 66",
  scroll: "M26 20 L74 20 L74 76 Q74 86 64 86 L22 86 Q14 86 14 78 L26 78 Z M26 20 Q16 20 16 28 Q16 34 26 34 M34 36 L64 36 M34 48 L64 48 M34 60 L56 60",
  wall: "M10 30 L90 30 L90 80 L10 80 Z M10 47 L90 47 M10 63 L90 63 M36 30 L36 47 M64 30 L64 47 M22 47 L22 63 M50 47 L50 63 M78 47 L78 63 M36 63 L36 80 M64 63 L64 80",
  pillar: "M30 14 L70 14 L66 22 L34 22 Z M36 22 L36 78 M64 22 L64 78 M50 22 L50 78 M28 78 L72 78 L76 86 L24 86 Z",
  blades: "M50 50 L50 12 L58 30 Z M50 50 L88 50 L70 58 Z M50 50 L50 88 L42 70 Z M50 50 L12 50 L30 42 Z O50 50 6",
  dancer: "O50 18 7 M50 26 L50 56 M50 34 L30 22 M50 34 L72 44 M50 56 L34 82 M50 56 L64 70 L78 66",
  statue: "M34 86 L66 86 L62 78 L38 78 Z M42 78 L42 56 L36 40 Q50 30 64 40 L58 56 L58 78 O50 22 8",
  feast: "M14 64 L86 64 Q86 82 50 82 Q14 82 14 64 Z M30 64 Q30 44 50 44 Q70 44 70 64 M50 44 L50 36 O50 32 4 M20 86 L80 86",
  portal: "O50 50 32 O50 50 22 O50 50 12 M50 18 Q66 30 62 50",
  cage: "M20 20 L80 20 L80 84 L20 84 Z M32 20 L32 84 M44 20 L44 84 M56 20 L56 84 M68 20 L68 84 M20 14 L80 14",
  prism: "M50 14 L84 76 L16 76 Z M50 14 L50 76 M84 76 L94 70 M84 76 L96 80 M84 76 L92 88",
  house: "M14 46 L50 16 L86 46 M22 40 L22 84 L78 84 L78 40 M42 84 L42 62 L58 62 L58 84 M30 50 L38 50 L38 58 L30 58 Z M62 50 L70 50 L70 58 L62 58 Z",
  downup: "M30 86 L30 22 M18 34 L30 20 L42 34 M70 14 L70 78 M58 66 L70 80 L82 66",
  finger: "M40 88 L40 52 L32 44 C28 38 34 34 38 40 L42 46 L42 18 C42 12 50 12 50 18 L50 46 M50 40 C50 34 58 34 58 40 L58 48 M58 44 C58 38 66 38 66 44 L66 66 C66 78 58 88 50 88 Z",
  meteor: "O62 62 18 M50 50 L14 14 M56 46 L28 10 M46 56 L10 28 M56 56 L60 66 L70 62",
  quake: "M8 50 L20 50 L26 34 L34 66 L42 26 L50 74 L58 30 L66 62 L74 40 L80 50 L92 50",
  word: "M18 26 L82 26 M18 26 L18 74 L82 74 L82 26 M32 40 L44 60 L50 46 L56 60 L68 40",
  infinity: "M50 50 C40 30 14 30 14 50 C14 70 40 70 50 50 C60 30 86 30 86 50 C86 70 60 70 50 50 Z",
  genie: "M50 14 L54 30 L70 34 L54 38 L50 54 L46 38 L30 34 L46 30 Z M26 70 Q50 58 74 70 Q66 84 50 84 Q34 84 26 70 Z M74 70 L86 64",
  door: "M30 86 L30 20 Q50 8 70 20 L70 86 Z O60 54 3",
};
// แปลงคำสั่งเป็นเส้น (polylines) ในหน่วย -0.5..0.5 (แกน y ขึ้นบน)
const GLYPH_CACHE = {};
function glyphLines(name) {
  if (GLYPH_CACHE[name]) return GLYPH_CACHE[name];
  const src = GLYPHS[name] || GLYPHS.star;
  const tok = src.match(/[MLQCZO]|-?\d*\.?\d+/g) || [];
  const lines = []; let cur = null, i = 0, px = 0, py = 0, sx = 0, sy = 0;
  const P = (x, y) => [x / 100 - 0.5, 0.5 - y / 100];
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    const c = tok[i++];
    if (c === "M") { px = num(); py = num(); sx = px; sy = py; cur = [P(px, py)]; lines.push(cur); }
    else if (c === "L") { px = num(); py = num(); cur.push(P(px, py)); }
    else if (c === "Q") { const x1 = num(), y1 = num(), x = num(), y = num(); for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; cur.push(P(u * u * px + 2 * u * t * x1 + t * t * x, u * u * py + 2 * u * t * y1 + t * t * y)); } px = x; py = y; }
    else if (c === "C") { const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num(); for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; cur.push(P(u * u * u * px + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x, u * u * u * py + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y)); } px = x; py = y; }
    else if (c === "Z") { cur.push(P(sx, sy)); px = sx; py = sy; }
    else if (c === "O") { const cx = num(), cy = num(), r = num(); const ln = []; for (let k = 0; k <= 24; k++) { const a = (k / 24) * TAU; ln.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); } lines.push(ln); }
  }
  // จุดสุ่มตัวอย่างตามเส้นระยะเท่ากัน (สำหรับวาดทีละเส้น)
  const pts = [];
  for (const ln of lines) for (let k = 1; k < ln.length; k++) {
    const a = ln[k - 1], b = ln[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 0.012));
    for (let j = 0; j < n; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  return (GLYPH_CACHE[name] = { lines, pts });
}
const GLYPH_TEX = {};
function glyphTex(name) {
  if (GLYPH_TEX[name]) return GLYPH_TEX[name];
  const { lines } = glyphLines(name);
  return (GLYPH_TEX[name] = canvasTex(256, 256, (g, s) => {
    g.lineCap = "round"; g.lineJoin = "round";
    const stroke = (w, a, blur) => {
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.shadowColor = "rgba(255,255,255,0.9)"; g.shadowBlur = blur;
      for (const ln of lines) { g.beginPath(); ln.forEach(([x, y], k) => { const X = (x + 0.5) * s, Y = (0.5 - y) * s; k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
    };
    stroke(14, 0.25, 18); stroke(6, 0.85, 8); stroke(2.5, 1, 0);
  }));
}

// สัญลักษณ์ลอยขึ้นมา: เส้นแสงวาดตัวเองทีละเส้น (หัวปากกาประกาย) → ภาพคมชัดเรืองแสงเต้นเบาๆ → สลายเป็นประกายลอยขึ้น
function glyphFX(fx, name, el, o = {}) {
  const T = textures(), cs = elc(el);
  const L = fx.travel || 0;
  const X = o.at === "caster" ? 0 : L >= 0.5 ? L : 0;
  const S = o.size || 1.3, Z = o.z || 0.9, D = o.delay || 0, DRAW = o.draw || 0.5, HOLD = o.hold || 1.1;
  const { pts } = glyphLines(name);
  const g = new THREE.Group(); g.position.set(X, 0, Z); fx.root.add(g);
  const img = plane(glyphTex(name), cs[0], 0.5, 0); img.scale.setScalar(S / 2); g.add(img);
  const halo = plane(T.glow, cs[1], 0.5, 0); halo.scale.setScalar(S * 0.75); halo.position.z = -0.01; g.add(halo);
  const pen = fx.particles(Math.min(2400, pts.length * 3 + 200)), dust = fx.particles(600);
  let drawn = 0, dissolved = false;
  const END = D + DRAW + HOLD;
  const world = (p) => {           // จุดในสัญลักษณ์ → พิกัด root (หักการหมุนของ root ให้สัญลักษณ์ตั้งตรงเสมอ)
    const r = -fx.root.rotation.z, c = Math.cos(r), s = Math.sin(r);
    const x = p[0] * S, y = p[1] * S;
    return [X + x * c - y * s, x * s + y * c];
  };
  return {
    duration: END + 1.0,
    update(t) {
      g.rotation.z = -fx.root.rotation.z;
      const lt = t - D;
      if (lt < 0) { img.material.opacity = 0; halo.material.opacity = 0; return; }
      // วาดเส้นทีละจุด
      const want = Math.min(pts.length, Math.floor((lt / DRAW) * pts.length));
      for (; drawn < want; drawn++) {
        const [x, y] = world(pts[drawn]);
        pen.emit({ x, y, z: Z, ttl: Math.max(0.2, DRAW - lt + 0.35), size: 0.07 * S, size1: 0.05 * S, color: cs[1] });
        if (drawn % 3 === 0) pen.emit({ x, y, z: Z + 0.01, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0, 0.4), ttl: 0.35, size: 0.06 * S, size1: 0, color: cs[0] });
      }
      const show = seg(lt, DRAW * 0.7, DRAW + 0.15), fade = 1 - seg(lt, DRAW + HOLD - 0.25, DRAW + HOLD + 0.2);
      const pulse = 1 + 0.06 * Math.sin(t * 7);
      img.material.opacity = show * fade * (0.85 + 0.15 * Math.sin(t * 9));
      img.scale.setScalar((S / 2) * pulse * (1 + 0.15 * (1 - fade)));
      halo.material.opacity = 0.45 * show * fade;
      g.position.z = Z + (o.rise || 0.25) * seg(lt, DRAW, DRAW + HOLD) ;
      if (o.flap) img.scale.y = (S / 2) * (1 - 0.18 * Math.abs(Math.sin(t * 9)));
      if (!dissolved && lt > DRAW + HOLD - 0.15) {
        dissolved = true;
        for (let k = 0; k < pts.length; k += 2) { const [x, y] = world(pts[k]); dust.emit({ x, y, z: g.position.z, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(0.4, 1.2), drag: 1.5, ttl: rand(0.5, 0.9), size: 0.06 * S, size1: 0, color: Math.random() < 0.5 ? cs[0] : cs[1] }); }
      }
    },
  };
}
// รวมเอฟเฟกต์เดิม + สัญลักษณ์
function withGlyph(base, name, el, o) {
  return (fx) => {
    const a = base(fx), b = glyphFX(fx, name, el, o);
    return { get duration() { return Math.max(a.duration, b.duration); }, update(t, dt) { a.update(t, dt); b.update(t, dt); } };
  };
}
// [สัญลักษณ์, ธาตุสี, ตัวเลือก] · at: caster = เหนือผู้ร่าย, ไม่ระบุ = เหนือเป้า/จุดที่ร่าย · delay = เริ่มวาดหลังเอฟเฟกต์หลัก
const SPELL_GLYPHS = {
  // Cantrip
  sp_acid_splash: ["drop", "acid", { delay: 0.35 }], sp_chill_touch: ["skull", "necrotic", { delay: 0.1 }], sp_dancing_lights: ["star", "radiant", {}],
  sp_druidcraft: ["leaf", "nature", {}], sp_eldritch_blast: ["eye", "force", { at: "caster", draw: 0.25, hold: 0.5 }], sp_elementalism: ["orb", "arcane", {}],
  sp_fire_bolt: ["flame", "fire", { at: "caster", draw: 0.25, hold: 0.45 }], sp_guidance: ["star", "arcane", {}], sp_light: ["candle", "radiant", {}],
  sp_mage_hand: ["hand", "arcane", { delay: 0.2 }], sp_mending: ["needle", "arcane", {}], sp_message: ["speech", "arcane", { at: "caster" }],
  sp_minor_illusion: ["mask", "psychic", {}], sp_poison_spray: ["skull", "poison", { at: "caster", draw: 0.25, hold: 0.5 }], sp_prestidigitation: ["star", "arcane", {}],
  sp_produce_flame: ["flame", "fire", { at: "caster", draw: 0.3, hold: 0.5 }], sp_ray_of_frost: ["snow", "cold", { at: "caster", draw: 0.25, hold: 0.5 }], sp_resistance: ["shield", "arcane", {}],
  sp_sacred_flame: ["sun", "radiant", { delay: 0.2 }], sp_shillelagh: ["tree", "nature", {}], sp_shocking_grasp: ["bolt", "lightning", { delay: 0.05 }],
  sp_sorcerous_burst: ["star", "arcane", { at: "caster", draw: 0.25, hold: 0.45 }], sp_spare_the_dying: ["heart", "radiant", {}], sp_starry_wisp: ["star", "radiant", { at: "caster", draw: 0.25, hold: 0.45 }],
  sp_thaumaturgy: ["eye", "thunder", {}], sp_true_strike: ["target", "radiant", {}], sp_vicious_mockery: ["laugh", "psychic", { delay: 0.1 }],
  // ระดับ 1
  sp_alarm: ["bell", "arcane", {}], sp_animal_friendship: ["paw", "nature", {}], sp_bane: ["chain", "necrotic", { size: 1.7, z: 1.5, delay: 0.3 }], sp_bless: ["holy", "radiant", {}],
  sp_burning_hands: ["flame", "fire", { at: "caster", draw: 0.3, hold: 0.5 }], sp_charm_person: ["heart", "psychic", {}], sp_chromatic_orb: ["orb", "arcane", { at: "caster", draw: 0.3, hold: 0.5 }],
  sp_color_spray: ["star", "psychic", { at: "caster", draw: 0.25, hold: 0.5 }], sp_command: ["bang", "radiant", {}], sp_comprehend_languages: ["book", "radiant", {}],
  sp_create_or_destroy_water: ["drop", "cold", {}], sp_cure_wounds: ["plus", "nature", { delay: 0.5 }], sp_detect_evil_and_good: ["eye", "radiant", {}],
  sp_detect_magic: ["eye", "arcane", {}], sp_detect_poison_and_disease: ["skull", "poison", {}], sp_disguise_self: ["mask", "psychic", {}],
  sp_dissonant_whispers: ["lips", "psychic", {}], sp_divine_favor: ["sword", "radiant", {}], sp_divine_smite: ["holy", "radiant", { delay: 0.3 }],
  sp_ensnaring_strike: ["vine", "nature", {}], sp_entangle: ["vine", "nature", {}], sp_expeditious_retreat: ["feet", "arcane", {}],
  sp_faerie_fire: ["star", "psychic", {}], sp_false_life: ["skull", "necrotic", {}], sp_feather_fall: ["feather", "arcane", {}],
  sp_find_familiar: ["owl", "arcane", { size: 2.4, z: 1.4, delay: 0.5, flap: true, hold: 1.6 }], sp_floating_disk: ["orb", "force", { delay: 0.5 }], sp_fog_cloud: ["cloud", "cold", {}],
  sp_goodberry: ["berries", "nature", {}], sp_grease: ["drop", "acid", {}], sp_guiding_bolt: ["holy", "radiant", { at: "caster", draw: 0.3, hold: 0.5 }],
  sp_healing_word: ["plus", "nature", { delay: 0.45 }], sp_hellish_rebuke: ["flame", "fire", {}], sp_heroism: ["shield", "radiant", {}],
  sp_hex: ["eye", "poison", { size: 1.6, z: 1.5, delay: 0.3 }], sp_hideous_laughter: ["laugh", "psychic", {}], sp_hunters_mark: ["target", "fire", { size: 1.6, z: 1.5, delay: 0.3 }],
  sp_ice_knife: ["snow", "cold", { at: "caster", draw: 0.25, hold: 0.5 }], sp_identify: ["lens", "arcane", {}], sp_illusory_script: ["book", "psychic", {}],
  sp_inflict_wounds: ["skull", "necrotic", { delay: 0.1 }], sp_jump: ["up", "arcane", {}], sp_longstrider: ["feet", "nature", {}],
  sp_mage_armor: ["shield", "arcane", {}], sp_magic_missile: ["arrow", "force", { at: "caster", draw: 0.3, hold: 0.5 }], sp_protection_from_evil_and_good: ["holy", "radiant", {}],
  sp_purify_food_and_drink: ["drop", "radiant", {}], sp_ray_of_sickness: ["skull", "poison", { at: "caster", draw: 0.25, hold: 0.5 }], sp_sanctuary: ["shield", "radiant", {}],
  sp_searing_smite: ["flame", "fire", { delay: 0.3 }], sp_shield: ["shield", "force", { draw: 0.25, hold: 0.8 }], sp_shield_of_faith: ["shield", "radiant", {}],
  sp_silent_image: ["mask", "arcane", {}], sp_sleep: ["moon", "psychic", {}], sp_speak_with_animals: ["paw", "nature", {}],
  sp_thunderwave: ["crack", "thunder", { at: "caster", draw: 0.25, hold: 0.5 }], sp_unseen_servant: ["ghost", "arcane", { size: 1.8, z: 1.4, delay: 0.5 }],
  // ระดับ 2
  sp_acid_arrow: ["arrow", "acid", { at: "caster", draw: 0.3, hold: 0.5 }], sp_aid: ["heart", "radiant", {}], sp_alter_self: ["mask", "arcane", {}],
  sp_animal_messenger: ["owl", "nature", { size: 2.2, z: 1.4, delay: 0.5, flap: true }], sp_arcane_lock: ["lock", "arcane", {}], sp_arcanists_magic_aura: ["mask", "arcane", {}],
  sp_augury: ["hourglass", "radiant", {}], sp_barkskin: ["tree", "nature", {}], sp_blindnessdeafness: ["eye", "necrotic", { size: 1.6, z: 1.5, delay: 0.3 }],
  sp_blur: ["mirror", "arcane", {}], sp_calm_emotions: ["heart", "psychic", {}], sp_continual_flame: ["candle", "fire", {}],
  sp_darkness: ["dark", "necrotic", { size: 1.8 }], sp_darkvision: ["eye", "necrotic", {}], sp_detect_thoughts: ["brain", "psychic", {}],
  sp_dragons_breath: ["dragon", "fire", { at: "caster", size: 1.6, draw: 0.35, hold: 0.6 }], sp_enhance_ability: ["star", "radiant", {}], sp_enlargereduce: ["up", "arcane", {}],
  sp_enthrall: ["note", "psychic", {}], sp_find_steed: ["horse", "radiant", { size: 2.4, z: 1.4, delay: 0.5, hold: 1.6 }], sp_find_traps: ["lens", "arcane", {}],
  sp_flame_blade: ["sword", "fire", {}], sp_flaming_sphere: ["flame", "fire", { at: "caster", draw: 0.3, hold: 0.5 }], sp_gentle_repose: ["skull", "radiant", {}],
  sp_gust_of_wind: ["wind", "arcane", { at: "caster" }], sp_heat_metal: ["hammer", "fire", { size: 1.6, z: 1.5, delay: 0.3 }], sp_hold_person: ["chain", "arcane", { size: 1.7, z: 1.5, delay: 0.3 }],
  sp_invisibility: ["ghost", "arcane", {}], sp_knock: ["unlock", "thunder", {}], sp_lesser_restoration: ["plus", "cold", { delay: 0.6 }],
  sp_levitate: ["up", "arcane", {}], sp_locate_animals_or_plants: ["paw", "nature", {}], sp_locate_object: ["lens", "arcane", {}],
  sp_magic_mouth: ["lips", "arcane", {}], sp_magic_weapon: ["sword", "arcane", {}], sp_mind_spike: ["brain", "psychic", { delay: 0.4 }],
  sp_mirror_image: ["mirror", "arcane", {}], sp_misty_step: ["cloud", "arcane", { at: "caster", draw: 0.25, hold: 0.4 }], sp_moonbeam: ["moon", "cold", {}],
  sp_pass_without_trace: ["feet", "nature", {}], sp_phantasmal_force: ["brain", "psychic", {}], sp_prayer_of_healing: ["holy", "radiant", {}],
  sp_protection_from_poison: ["shield", "poison", {}], sp_ray_of_enfeeblement: ["skull", "necrotic", { at: "caster", draw: 0.25, hold: 0.5 }], sp_rope_trick: ["rope", "arcane", {}],
  sp_scorching_ray: ["flame", "fire", { at: "caster", draw: 0.25, hold: 0.5 }], sp_see_invisibility: ["eye", "arcane", {}], sp_shatter: ["crack", "thunder", { delay: 0.35 }],
  sp_shining_smite: ["sun", "radiant", { delay: 0.3 }], sp_silence: ["muted", "arcane", { size: 1.6 }], sp_spider_climb: ["spider", "poison", {}],
  sp_spike_growth: ["vine", "nature", { size: 1.6 }], sp_spiritual_weapon: ["hammer", "force", { size: 1.5 }], sp_suggestion: ["speech", "psychic", {}],
  sp_warding_bond: ["chain", "radiant", {}], sp_web: ["web", "arcane", { size: 1.6 }], sp_zone_of_truth: ["scale", "radiant", { size: 1.5 }],
  // ระดับ 3
  sp_animate_dead: ["skull", "necrotic", { size: 1.8, z: 1.3, delay: 0.5 }], sp_beacon_of_hope: ["sun", "radiant", { size: 1.6 }], sp_bestow_curse: ["eye", "necrotic", { size: 1.6, z: 1.5, delay: 0.3 }],
  sp_blink: ["star", "force", { at: "caster", draw: 0.25, hold: 0.5 }], sp_call_lightning: ["storm", "lightning", { size: 2, z: 2.2 }], sp_clairvoyance: ["eye", "arcane", { size: 1.6 }],
  sp_conjure_animals: ["wolf", "nature", { size: 2.4, z: 1.5, delay: 0.4, hold: 1.6 }], sp_counterspell: ["crack", "force", { size: 1.5, delay: 0.45, draw: 0.25, hold: 0.6 }], sp_create_food_and_water: ["berries", "nature", {}],
  sp_daylight: ["sun", "radiant", { size: 2.2, z: 1.6 }], sp_dispel_magic: ["rune", "arcane", { size: 1.5, delay: 0.5 }], sp_fear: ["skull", "necrotic", { at: "caster", size: 1.6, draw: 0.3, hold: 0.6 }],
  sp_fireball: ["fireburst", "fire", { at: "caster", draw: 0.25, hold: 0.4 }], sp_fly: ["wings", "arcane", { size: 1.8, flap: true }], sp_gaseous_form: ["cloud", "arcane", {}],
  sp_glyph_of_warding: ["rune", "arcane", { size: 1.6 }], sp_haste: ["clock", "radiant", { size: 1.6 }], sp_hypnotic_pattern: ["eye", "psychic", { size: 2 }],
  sp_lightning_bolt: ["bolt", "lightning", { at: "caster", draw: 0.2, hold: 0.5 }], sp_magic_circle: ["rune", "radiant", { size: 1.8 }], sp_major_image: ["mask", "psychic", { size: 1.6 }],
  sp_mass_healing_word: ["plus", "nature", { delay: 0.5 }], sp_meld_into_stone: ["mountain", "nature", { size: 1.6 }], sp_nondetection: ["mask", "arcane", {}],
  sp_phantom_steed: ["horse", "psychic", { size: 2.4, z: 1.4, delay: 0.5, hold: 1.6 }], sp_plant_growth: ["tree", "nature", { size: 2 }], sp_protection_from_energy: ["shield", "fire", { size: 1.5 }],
  sp_remove_curse: ["unlock", "radiant", { delay: 0.6 }], sp_revivify: ["heart", "radiant", { delay: 0.8, size: 1.6 }], sp_sending: ["speech", "arcane", { at: "caster" }],
  sp_sleet_storm: ["snow", "cold", { size: 2, z: 1.8 }], sp_slow: ["hourglass", "psychic", { size: 1.8 }], sp_speak_with_dead: ["skull", "necrotic", {}],
  sp_speak_with_plants: ["leaf", "nature", {}], sp_spirit_guardians: ["wings", "radiant", { at: "caster", size: 1.8 }], sp_stinking_cloud: ["skull", "poison", { size: 1.8, z: 1.4 }],
  sp_tiny_hut: ["tent", "force", { size: 1.6 }], sp_tongues: ["speech", "radiant", {}], sp_vampiric_touch: ["fang", "necrotic", { size: 1.5, delay: 0.2 }],
  sp_water_breathing: ["drop", "cold", {}], sp_water_walk: ["feet", "cold", {}], sp_wind_wall: ["wind", "arcane", { at: "caster", size: 1.6 }],
  // ระดับ 4
  sp_arcane_eye: ["eye", "arcane", { size: 1.6 }], sp_aura_of_life: ["heart", "radiant", { at: "caster", size: 1.6 }], sp_banishment: ["door", "radiant", { size: 1.6, delay: 0.4 }],
  sp_black_tentacles: ["tentacle", "necrotic", { size: 1.8, z: 1.4 }], sp_blight: ["deadtree", "necrotic", { size: 1.6, delay: 0.3 }], sp_charm_monster: ["heart", "psychic", { size: 1.6 }],
  sp_compulsion: ["arrow", "psychic", {}], sp_confusion: ["question", "psychic", { size: 1.8 }], sp_conjure_minor_elementals: ["flame", "fire", { at: "caster", size: 1.6 }],
  sp_conjure_woodland_beings: ["tree", "nature", { at: "caster", size: 1.6 }], sp_control_water: ["wave", "cold", { size: 2 }], sp_death_ward: ["skull", "radiant", {}],
  sp_dimension_door: ["door", "force", { draw: 0.3, hold: 0.6 }], sp_divination: ["star", "radiant", { size: 1.6 }], sp_dominate_beast: ["paw", "psychic", { size: 1.6, z: 1.5, delay: 0.3 }],
  sp_fabricate: ["hammer", "arcane", {}], sp_faithful_hound: ["hound", "force", { size: 2.2, z: 1.4, delay: 0.5, hold: 1.6 }], sp_fire_shield: ["shield", "fire", { at: "caster", size: 1.5 }],
  sp_freedom_of_movement: ["unlock", "arcane", {}], sp_giant_insect: ["bug", "nature", { size: 2.2, z: 1.4, delay: 0.5, hold: 1.6 }], sp_greater_invisibility: ["ghost", "arcane", { size: 1.6 }],
  sp_guardian_of_faith: ["sword", "radiant", { size: 2, z: 1.4, delay: 0.5, hold: 1.6 }], sp_hallucinatory_terrain: ["mountain", "nature", { size: 2 }], sp_ice_storm: ["snow", "cold", { size: 2, z: 2 }],
  sp_locate_creature: ["lens", "nature", {}], sp_phantasmal_killer: ["skull", "psychic", { size: 1.8, z: 1.5, delay: 0.3 }], sp_polymorph: ["frog", "arcane", { size: 1.8, delay: 0.3 }],
  sp_private_sanctum: ["lock", "force", { size: 1.8 }], sp_resilient_sphere: ["bubble", "force", { size: 1.5 }], sp_secret_chest: ["chest", "arcane", { size: 1.6, delay: 0.4 }],
  sp_stone_shape: ["mountain", "nature", {}], sp_stoneskin: ["shield", "nature", { size: 1.5 }], sp_vitriolic_sphere: ["drop", "acid", { at: "caster", draw: 0.25, hold: 0.4 }],
  sp_wall_of_fire: ["flame", "fire", { at: "caster", size: 1.6 }],
  // ระดับ 5
  sp_animate_objects: ["sword", "force", { size: 1.8, z: 1.4, delay: 0.4 }], sp_antilife_shell: ["shield", "nature", { at: "caster", size: 1.6 }], sp_arcane_hand: ["fist", "force", { size: 1.3, delay: 0.9, draw: 0.25, hold: 0.6 }],
  sp_awaken: ["tree", "nature", { size: 1.8 }], sp_cloudkill: ["skull", "poison", { size: 2, z: 1.6 }], sp_commune: ["holy", "radiant", { size: 1.6 }],
  sp_commune_with_nature: ["leaf", "nature", { size: 1.6 }], sp_cone_of_cold: ["snow", "cold", { at: "caster", draw: 0.25, hold: 0.5 }], sp_conjure_elemental: ["flame", "fire", { size: 2.2, z: 1.5, delay: 0.4, hold: 1.6 }],
  sp_contact_other_plane: ["eye", "psychic", { size: 1.8 }], sp_contagion: ["skull", "poison", { delay: 0.1 }], sp_creation: ["star", "arcane", { size: 1.5 }],
  sp_dispel_evil_and_good: ["holy", "radiant", { size: 1.6, delay: 0.4 }], sp_dominate_person: ["brain", "psychic", { size: 1.6, z: 1.5, delay: 0.3 }], sp_dream: ["moon", "psychic", { size: 1.6 }],
  sp_flame_strike: ["sun", "fire", { size: 1.8, z: 2.2, delay: 0.1 }], sp_geas: ["scroll", "radiant", { size: 1.6, z: 1.5, delay: 0.3 }], sp_greater_restoration: ["plus", "radiant", { delay: 0.6 }],
  sp_hallow: ["holy", "radiant", { size: 2 }], sp_hold_monster: ["chain", "arcane", { size: 1.8, z: 1.5, delay: 0.3 }], sp_insect_plague: ["swarm", "poison", { size: 2, z: 1.8 }],
  sp_legend_lore: ["book", "arcane", { size: 1.6 }], sp_mass_cure_wounds: ["plus", "nature", { delay: 0.5, size: 1.6 }], sp_mislead: ["mask", "arcane", {}],
  sp_modify_memory: ["brain", "psychic", { size: 1.6 }], sp_passwall: ["door", "arcane", { size: 1.6 }], sp_planar_binding: ["rune", "force", { size: 1.8 }],
  sp_raise_dead: ["heart", "radiant", { delay: 0.8, size: 1.6 }], sp_reincarnate: ["leaf", "nature", { delay: 0.8, size: 1.6 }], sp_scrying: ["eye", "cold", { size: 1.6 }],
  sp_seeming: ["mask", "psychic", { size: 1.6 }], sp_summon_dragon: ["dragon", "fire", { size: 2.6, z: 1.6, delay: 0.5, hold: 1.6 }], sp_telekinesis: ["hand", "force", { size: 1.5 }],
  sp_telepathic_bond: ["brain", "psychic", {}], sp_teleportation_circle: ["rune", "arcane", { size: 1.8 }], sp_tree_stride: ["tree", "nature", { at: "caster" }],
  sp_wall_of_force: ["wall", "force", { at: "caster", size: 1.6 }], sp_wall_of_stone: ["wall", "nature", { at: "caster", size: 1.6 }],
  // ระดับ 6
  sp_blade_barrier: ["blades", "force", { at: "caster", size: 1.6 }], sp_chain_lightning: ["bolt", "lightning", { at: "caster", draw: 0.2, hold: 0.5 }], sp_circle_of_death: ["skull", "necrotic", { size: 2.4, z: 1.8 }],
  sp_conjure_fey: ["star", "psychic", { size: 2, z: 1.4, delay: 0.5 }], sp_contingency: ["hourglass", "arcane", { size: 1.5 }], sp_create_undead: ["skull", "necrotic", { size: 2, z: 1.4, delay: 0.5 }],
  sp_disintegrate: ["crack", "acid", { size: 1.4, delay: 1.2, draw: 0.25, hold: 0.5 }], sp_eyebite: ["eye", "necrotic", { size: 1.6 }], sp_find_the_path: ["arrow", "radiant", { size: 1.5 }],
  sp_flesh_to_stone: ["statue", "nature", { size: 1.6, z: 1.5, delay: 0.3 }], sp_forbiddance: ["shield", "radiant", { size: 2 }], sp_freezing_sphere: ["snow", "cold", { at: "caster", draw: 0.25, hold: 0.4 }],
  sp_globe_of_invulnerability: ["bubble", "force", { at: "caster", size: 1.8 }], sp_guards_and_wards: ["lock", "arcane", { size: 1.6 }], sp_harm: ["skull", "necrotic", { size: 1.6, delay: 0.3 }],
  sp_heal: ["plus", "radiant", { delay: 0.8, size: 1.8 }], sp_heroes_feast: ["feast", "radiant", { size: 1.8 }], sp_instant_summons: ["chest", "arcane", {}],
  sp_irresistible_dance: ["dancer", "psychic", { size: 1.8, z: 1.4, delay: 0.3 }], sp_magic_jar: ["ghost", "necrotic", { size: 1.6 }], sp_mass_suggestion: ["speech", "psychic", { size: 1.8 }],
  sp_move_earth: ["mountain", "nature", { size: 1.8 }], sp_planar_ally: ["wings", "radiant", { size: 2.2, z: 1.4, delay: 0.5, flap: true }], sp_programmed_illusion: ["mask", "psychic", { size: 1.8 }],
  sp_sunbeam: ["sun", "radiant", { at: "caster", size: 1.5, draw: 0.25, hold: 0.6 }], sp_transport_via_plants: ["tree", "nature", {}], sp_true_seeing: ["eye", "arcane", { size: 1.6 }],
  sp_wall_of_ice: ["snow", "cold", { at: "caster", size: 1.6 }], sp_wall_of_thorns: ["vine", "nature", { at: "caster", size: 1.6 }], sp_wind_walk: ["wind", "arcane", {}],
  sp_word_of_recall: ["portal", "radiant", { at: "caster" }],
  // ระดับ 7
  sp_arcane_sword: ["sword", "force", { size: 1.8, z: 1.4 }], sp_conjure_celestial: ["wings", "radiant", { size: 2.4, z: 1.8, flap: true }], sp_delayed_blast_fireball: ["fireburst", "fire", { at: "caster", draw: 0.25, hold: 0.5 }],
  sp_divine_word: ["bang", "radiant", { size: 2, z: 1.6 }], sp_etherealness: ["ghost", "arcane", { size: 1.6 }], sp_finger_of_death: ["finger", "necrotic", { at: "caster", size: 1.4, draw: 0.25, hold: 0.5 }],
  sp_fire_storm: ["flame", "fire", { size: 2.2, z: 2.2 }], sp_forcecage: ["cage", "force", { size: 1.8, z: 1.6, delay: 0.4 }], sp_magnificent_mansion: ["house", "arcane", { size: 1.8 }],
  sp_mirage_arcane: ["mountain", "nature", { size: 2.2 }], sp_plane_shift: ["portal", "arcane", { size: 1.6, delay: 0.4 }], sp_prismatic_spray: ["prism", "arcane", { at: "caster", draw: 0.25, hold: 0.5 }],
  sp_project_image: ["mirror", "arcane", { size: 1.6 }], sp_regenerate: ["heart", "nature", { delay: 0.6, size: 1.6 }], sp_resurrection: ["holy", "radiant", { delay: 0.8, size: 1.8 }],
  sp_reverse_gravity: ["downup", "arcane", { size: 2.2, z: 2 }], sp_sequester: ["lock", "arcane", {}], sp_simulacrum: ["mirror", "cold", { size: 1.6 }],
  sp_symbol: ["rune", "necrotic", { size: 1.8 }], sp_teleport: ["portal", "force", { at: "caster", size: 1.5 }],
  // ระดับ 8–9
  sp_animal_shapes: ["paw", "nature", { size: 1.8 }], sp_antimagic_field: ["muted", "force", { at: "caster", size: 1.6 }], sp_antipathysympathy: ["heart", "psychic", { size: 1.6 }],
  sp_befuddlement: ["brain", "psychic", { size: 1.8, delay: 0.4 }], sp_clone: ["mirror", "arcane", { size: 1.6 }], sp_control_weather: ["storm", "lightning", { size: 2.2, z: 2.2 }],
  sp_demiplane: ["door", "arcane", { size: 1.8, delay: 0.4 }], sp_dominate_monster: ["chain", "psychic", { size: 1.8, z: 1.5, delay: 0.3 }], sp_earthquake: ["quake", "nature", { size: 2.4, z: 1.8 }],
  sp_glibness: ["lips", "radiant", { at: "caster" }], sp_holy_aura: ["holy", "radiant", { at: "caster", size: 1.8 }], sp_incendiary_cloud: ["flame", "fire", { size: 2, z: 1.8 }],
  sp_maze: ["question", "psychic", { size: 1.8, delay: 0.4 }], sp_mind_blank: ["brain", "psychic", {}], sp_power_word_stun: ["word", "psychic", { size: 1.8, z: 1.6, delay: 0.7 }],
  sp_sunburst: ["sun", "radiant", { at: "caster", draw: 0.25, hold: 0.5 }], sp_tsunami: ["wave", "cold", { at: "caster", size: 1.8 }],
  sp_astral_projection: ["ghost", "arcane", { size: 1.8 }], sp_foresight: ["eye", "radiant", { size: 1.6 }], sp_gate: ["portal", "arcane", { size: 2.2, delay: 0.4 }],
  sp_imprisonment: ["cage", "arcane", { size: 1.8, z: 1.6, delay: 0.4 }], sp_mass_heal: ["plus", "radiant", { delay: 0.5, size: 2 }], sp_meteor_swarm: ["meteor", "fire", { size: 2.4, z: 2.4, draw: 0.4, hold: 1 }],
  sp_power_word_heal: ["word", "radiant", { size: 1.6, delay: 0.7 }], sp_power_word_kill: ["skull", "necrotic", { size: 2, z: 1.6, delay: 0.7 }], sp_prismatic_wall: ["prism", "arcane", { at: "caster", size: 1.6 }],
  sp_shapechange: ["dragon", "arcane", { at: "caster", size: 1.8 }], sp_storm_of_vengeance: ["storm", "thunder", { size: 2.6, z: 2.4 }], sp_time_stop: ["hourglass", "radiant", { at: "caster", size: 2 }],
  sp_true_polymorph: ["frog", "arcane", { size: 1.8, delay: 0.3 }], sp_true_resurrection: ["infinity", "radiant", { delay: 0.8, size: 1.8 }], sp_weird: ["skull", "psychic", { size: 2.2, z: 1.8 }],
  sp_wish: ["genie", "arcane", { size: 2.2, z: 1.8 }],
};
for (const [id, [name, el, o]] of Object.entries(SPELL_GLYPHS)) if (SPELL_FX[id]) SPELL_FX[id] = withGlyph(SPELL_FX[id], name, el, o);

export const SPELL_IDS = Object.keys(SPELL_FX);

// ===============================================================
//  Stage — canvas โปร่งใสเต็มจอ + กล้อง 3D มองลงตรงๆ
//  พื้น (z=0) ตรงกับพิกเซลบนจอพอดี ของที่สูงขึ้นจะดูมีมิติ/พาราแลกซ์
// ===============================================================
export function createStage(parent = document.body, zIndex = null) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  Object.assign(renderer.domElement.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
  if (zIndex != null) renderer.domElement.style.zIndex = String(zIndex);
  parent.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  scene.add(sun, sun.target);

  const FOV = 35;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10);
  let W = 1, H = 1, D = 1;
  function resize() {
    W = window.innerWidth || 1; H = window.innerHeight || 1;
    renderer.setSize(W, H, false);
    D = (H / 2) / Math.tan((FOV * Math.PI) / 360);
    camera.aspect = W / H;
    camera.near = D * 0.02; camera.far = D * 4;
    camera.position.set(W / 2, H / 2, D);
    camera.lookAt(W / 2, H / 2, 0);
    camera.updateProjectionMatrix();
    sun.position.set(W / 2 - D, H / 2 + D, D * 1.5);
    sun.target.position.set(W / 2, H / 2, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  // แสงวาบเต็มจอ (div ซ้อนบน canvas) + จอสั่น
  const flashEl = document.createElement("div");
  Object.assign(flashEl.style, { position: "fixed", inset: "0", pointerEvents: "none", opacity: "0" });
  if (zIndex != null) flashEl.style.zIndex = String(zIndex);
  parent.appendChild(flashEl);
  const flashes = [], shakes = [];

  // เจาะรูตรงโทเคน: วาดภาพ 3D ลงผ้าใบ 2D แล้วลบพื้นที่ที่เป็นรูปโทเคนออก → โทเคนของ Owlbear ที่อยู่ข้างใต้โผล่ขึ้นมา
  // (เอฟเฟกต์จึงดูอยู่ "หลัง" โทเคน และยังเคารพหมอก/การซ่อนของ Owlbear เพราะเราแค่เปิดให้เห็นของจริงข้างใต้)
  let holesFn = null, out = null, octx = null;
  function ensureOut() {
    if (out) return;
    out = document.createElement("canvas");
    Object.assign(out.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    if (zIndex != null) out.style.zIndex = String(zIndex);
    parent.insertBefore(out, flashEl);
    octx = out.getContext("2d");
    renderer.domElement.style.visibility = "hidden";
  }
  function composite() {
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (out.width !== pw || out.height !== ph) { out.width = pw; out.height = ph; }
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = "source-over";
    octx.clearRect(0, 0, pw, ph);
    octx.drawImage(renderer.domElement, 0, 0, pw, ph);
    let holes = [];
    try { holes = holesFn() || []; } catch { holes = []; }
    if (!holes.length) return;
    octx.globalCompositeOperation = "destination-out";
    for (const q of holes) {
      if (!q.img || !q.img.complete || !q.img.naturalWidth) continue;
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.translate(q.x, q.y); octx.rotate(q.rot); octx.scale(q.fx, q.fy);
      try { octx.drawImage(q.img, -q.ox, -q.oy, q.w, q.h); } catch { /* ignore */ }
    }
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = "source-over";
  }

  const effects = [];
  const stage = {
    onIdle: null,
    // fn() คืนรายการโทเคนบนจอ [{img, x, y, rot(rad), fx, fy(±1), ox, oy, w, h}] (px) ให้เอฟเฟกต์อยู่หลังโทเคน
    setHoles(fn) { holesFn = fn; if (fn) ensureOut(); },
    get count() { return effects.length; },

    // sx, sy = ตำแหน่งบนจอ (px, มุมซ้ายบน), rpx = รัศมีเป็น px, angle = องศา (ตามเข็มนาฬิกาจากทิศตะวันออก)
    // follow (ถ้ามี) = ฟังก์ชันคืน {sx, sy, rpx} ทุกเฟรม ใช้ตามแผนที่ที่เลื่อน/ซูม (คืน null = ซ่อน)
    // persist = เวทค้าง (ตอนนี้ใช้กับ Ice Wall) จนกว่าจะเรียก handle.release() · startAt = เริ่มเล่นจากวินาทีนี้ (ข้ามช่วงก่อตัว)
    // area (ถ้ามี) = { kind: "cells", cells: [[x,y],...] } ในหน่วยรัศมี · ใช้กับพื้นที่แบบบล็อก
    cast({ spell, sx, sy, rpx, angle = 0, travel = 0, follow = null, persist = false, startAt = 0, area = null, tint = null, weapon = null }) {
      const build = SPELL_FX[spell];
      if (!build) { console.warn("unknown spell", spell); return null; }
      const root = new THREE.Group();
      scene.add(root);
      const tracked = [];
      const parts = [];
      const handleRef = { h: null };
      const fx = {
        root,
        zCap: (0.75 * D) / Math.max(1, rpx),
        travel, // ระยะเคลื่อนที่ เป็นหน่วยรัศมี
        persist,
        area,
        weapon, // อาวุธ D&D ที่เลือก (โมเดล + ธาตุ)
        tint,   // สีที่ผู้เล่นเลือก (hex) สำหรับเอฟเฟกต์ที่เปลี่ยนสีได้
        endAt: null,
        add(o) { root.add(o); return o; },
        // strength 0..1, dur วินาที — แสงวาบรอบจุดเวท
        flash(strength = 0.6, dur = 0.4) { flashes.push({ h: handleRef.h, s: strength, dur, t: 0 }); },
        // amp = ความแรงเป็นหน่วยรัศมี (จำกัดไม่เกิน 22px)
        shake(amp = 0.15, dur = 0.5) { shakes.push({ h: handleRef.h, amp, dur, t: 0 }); },
        track(x) { tracked.push(x); return x; },
        particles(max, opts) { const p = new Particles(max, opts); root.add(p.points); parts.push(p); return p; },
      };
      const handle = {
        sx, sy, rpx, angle, t: Math.max(0, startAt), root, parts, tracked, follow,
        release() { if (fx.endAt == null) fx.endAt = handle.t; },
        setView(nsx, nsy, nrpx) { handle.sx = nsx; handle.sy = nsy; handle.rpx = nrpx; },
      };
      handleRef.h = handle;
      handle.logic = elementLayer(fx, build(fx));
      effects.push(handle);
      return handle;
    },
  };

  function place(h) {
    h.root.position.set(h.sx, H - h.sy, 0);
    h.root.rotation.z = -(h.angle * Math.PI) / 180;
    h.root.scale.setScalar(Math.max(0.001, h.rpx));
  }
  function dispose(h) {
    scene.remove(h.root);
    h.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    for (const x of h.tracked) x.dispose?.();
  }

  let last = performance.now(), dirty = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (let i = effects.length - 1; i >= 0; i--) {
      const h = effects[i];
      h.t += dt;
      if (h.follow) {
        const v = h.follow();
        h.root.visible = !!v;
        if (v) { h.sx = v.sx; h.sy = v.sy; h.rpx = v.rpx; }
      }
      place(h);
      h.logic.update(h.t, dt);
      let alive = 0;
      for (const p of h.parts) {
        p.mat.uniforms.uPx.value = h.rpx;
        p.mat.uniforms.uD.value = D;
        p.mat.uniforms.uDpr.value = dpr;
        p.update(dt);
        alive += p.aliveCount;
      }
      if (h.t > h.logic.duration && (alive === 0 || h.t > h.logic.duration + 2)) {
        dispose(h);
        effects.splice(i, 1);
        if (effects.length === 0 && stage.onIdle) stage.onIdle();
      }
    }
    // จอสั่น: เลื่อนกล้องแบบสุ่ม แรงสุดตอนแรกแล้วค่อยๆ หาย
    let sx = 0, sy = 0;
    for (let i = shakes.length - 1; i >= 0; i--) {
      const q = shakes[i]; q.t += dt;
      if (q.t >= q.dur || !q.h.root.visible) { shakes.splice(i, 1); continue; }
      const a = Math.min(22, q.amp * q.h.rpx) * Math.pow(1 - q.t / q.dur, 2);
      sx += rand(-a, a); sy += rand(-a, a);
    }
    camera.position.set(W / 2 + sx, H / 2 + sy, D);
    // แสงวาบ
    let fa = 0, fxp = W / 2, fyp = H / 2;
    for (let i = flashes.length - 1; i >= 0; i--) {
      const q = flashes[i]; q.t += dt;
      if (q.t >= q.dur) { flashes.splice(i, 1); continue; }
      if (!q.h.root.visible) continue;
      const a = q.s * Math.pow(1 - q.t / q.dur, 1.5);
      if (a > fa) { fa = a; fxp = q.h.sx; fyp = q.h.sy; }
    }
    if (fa > 0.003) {
      flashEl.style.background = `radial-gradient(circle at ${fxp}px ${fyp}px, rgba(255,250,225,1) 0%, rgba(255,200,90,.75) 22%, rgba(255,150,40,.25) 55%, rgba(255,140,40,0) 85%)`;
      flashEl.style.opacity = String(fa);
    } else if (flashEl.style.opacity !== "0") flashEl.style.opacity = "0";
    // ไม่มีเวทเล่นอยู่ = ไม่ต้องวาด (ประหยัดแบตมือถือ) แต่ล้างจอหนึ่งครั้งหลังเวทสุดท้ายจบ
    if (effects.length || dirty) { renderer.render(scene, camera); if (holesFn) composite(); }
    dirty = effects.length > 0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return stage;
}

// โมเดลอาวุธเดิม (ใช้ในหน้าดูโมเดล weapons.html)
export const BASE_WEAPON_MODELS = {
  quarterstaff: buildQuarterstaff, spear: buildSpear, battleaxe: buildAxe,
  longsword: buildSword, morningstar: buildMorningstar, warhammer: buildHammer, shield: buildShield,
};
