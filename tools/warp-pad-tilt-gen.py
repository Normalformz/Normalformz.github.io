# วงวาร์ปแบบแท่นแสงสีฟ้า + ลำแสงพุ่งเฉียงขึ้นซ้าย · วน 4 วิพอดี (ทุกการเคลื่อนไหวมีคาบหาร 4 ลงตัว)
import numpy as np, cv2, sys, os, math
mode = sys.argv[1]            # idle | in | out
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
W, H = 512, 640; CX, CY = 256, 520; R = 150.0
TILT = float(os.environ.get('TILT', '0.42'))  # อัตราส่วนสูง/กว้างของแท่นเมื่อมองเฉียง
FPS = 30; DUR = 4.0 if mode == "idle" else 2.2
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dx, dy = xx - CX, yy - CY
dyt = dy / TILT
rr = np.sqrt(dx * dx + dyt * dyt); th = np.arctan2(dyt, dx)
# ทิศลำแสง: ขึ้นบนเอียงซ้าย
ang = math.radians(-90); ux, uy = math.cos(ang), math.sin(ang)
U = dx * ux + dy * uy; V = -dx * uy + dy * ux; L = 600.0
BLUE = np.array([255, 170, 70], np.float32) / 255   # BGR ฟ้า
CYAN = np.array([255, 230, 140], np.float32) / 255
WHITE = np.array([255, 250, 235], np.float32) / 255
def g(x, s): return np.exp(-(x * x) / (2 * s * s))
# ---- แท่นทึบ (โลหะเข้ม) ----
TH = 10.0  # ความหนาขอบแท่น (px)
top_a = np.clip((R * 1.02 - rr) / 2.0, 0, 1)
side = np.zeros_like(top_a)
for k in range(1, int(TH) + 1):
    rk = np.sqrt(dx * dx + ((dy - k) / TILT) ** 2)
    side = np.maximum(side, np.clip((R * 1.02 - rk) / 2.0, 0, 1))
solid_a = np.maximum(top_a, side) * 0.9
solid = np.zeros((H, W, 3), np.float32); solid[:] = (0.16, 0.11, 0.07)  # BGR น้ำเงินเข้ม
solid = np.where((top_a < 0.5)[..., None] & (side > 0)[..., None], np.array([0.09, 0.06, 0.04], np.float32), solid)
for rk, b in [(0.98, 0.10), (0.72, 0.07), (0.55, 0.06)]:
    solid += (g(rr - rk * R, 1.2) * b)[..., None]
# ---- อักขระรอบวง: เส้นสั้นสุ่ม 24 ตัว ----
glyph_canvas = np.zeros((H, W), np.uint8)
def draw_glyphs(img, rot, rad, n, size, seed):
    rs = np.random.default_rng(seed)
    for i in range(n):
        a = rot + 2 * math.pi * i / n
        cx, cy = CX + rad * math.cos(a), CY + rad * math.sin(a)
        ca, sa = math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)
        segs = rs.integers(2, 5)
        for _ in range(segs):
            p = rs.uniform(-1, 1, 4) * size
            x1, y1 = cx + p[0] * ca - p[1] * sa, cy + p[0] * sa + p[1] * ca
            x2, y2 = cx + p[2] * ca - p[3] * sa, cy + p[2] * sa + p[3] * ca
            cv2.line(img, (int(x1 * 4), int(y1 * 4)), (int(x2 * 4), int(y2 * 4)), 255, 1, cv2.LINE_AA, shift=2)
# ---- อนุภาคบนลำแสง ----
NP = 46
pp_phase = rng.uniform(0, 1, NP); pp_v = rng.normal(0, 0.35, NP); pp_sz = rng.uniform(1.2, 2.6, NP); pp_sp = rng.integers(1, 3, NP)
NM = 22
m_phase = rng.uniform(0, 1, NM); m_ang = rng.uniform(0, 2 * math.pi, NM)
frames = int(FPS * DUR)
for f in range(frames):
    t = f / FPS; T = t / 4.0  # 0..1 ต่อรอบ
    # ระดับพลัง (in/out)
    if mode == "idle": P, flash = 1.0, 0.0
    elif mode == "in":
        P = 1.6 * min(1, t / 0.9) ** 2 if t < 0.9 else 1.6 * max(0, 1 - (t - 0.9) / 1.0)
        flash = math.exp(-((t - 0.95) / 0.12) ** 2)
        fade = 1.0 if t < 1.4 else max(0, 1 - (t - 1.4) / 0.8)
    else:
        P = 1.8 * math.exp(-t / 0.6)
        flash = math.exp(-((t - 0.08) / 0.12) ** 2)
        fade = 1.0 if t < 1.4 else max(0, 1 - (t - 1.4) / 0.8)
    if mode == "idle": fade = 1.0
    pulse = 1 + 0.12 * math.sin(2 * math.pi * t / 2) + 0.06 * math.sin(2 * math.pi * t / 1)
    light = np.zeros((H, W, 3), np.float32)
    # แสงพื้นรอบแท่น
    light += (g(rr, R * 0.75) * 0.12 * P)[..., None] * BLUE
    BASE = 1.0 if mode == 'idle' else 0.0
    # วงแหวนเส้น
    for rk, b, s in [(0.95, 0.9, 1.6), (0.76, 0.7, 1.3), (0.60, 0.35, 1.0)]:
        light += (g(rr - rk * R, s) * b * pulse * min(P, 1.6) * max(BASE, 0.5 * flash))[..., None] * CYAN
    # ส่วนโค้งวงใน 6 ชิ้น หมุนสวนทาง (60° ต่อ 4 วิ)
    rot_in = -2 * math.pi / 6 * T
    seg = (np.cos(6 * (th - rot_in)) > 0.35).astype(np.float32)
    light += (g(rr - 0.47 * R, 2.2) * seg * 0.8 * pulse * BASE)[..., None] * BLUE
    # อักขระ หมุน 1 ช่อง (15°) ต่อ 4 วิ
    # ขอบแสงเรือง ๆ รอบวง (แทนอักขระ) · มีคลื่นสว่างวิ่งรอบวง 1 รอบต่อ 4 วิ
    wave = 0.75 + 0.25 * np.cos(th - 2 * math.pi * T)
    band = g(rr - 0.86 * R, 0.07 * R) * 0.75 + g(rr - 0.95 * R, 0.035 * R) * 0.6
    light += (band * wave * pulse * min(P, 1.5) * max(BASE, 0.8 * flash))[..., None] * CYAN
    # แกนกลางสว่าง
    core = g(rr, R * 0.085 * pulse * (1 + 0.4 * (P - 1))) * 1.5 * P + g(rr, R * 0.22) * 0.35 * P
    light += core[..., None] * WHITE * 0.8 + (g(rr, R * 0.2) * 0.45 * P)[..., None] * BLUE
    # ลำแสง: กว้างขึ้นตามระยะ จางตอนปลาย มีริ้วกระพริบ
    alongs = np.clip(U, 0, None)
    width = R * 0.09 + alongs * 0.10
    lenfade = np.clip(1 - alongs / L, 0, 1) ** 1.6 * (U > -R * 0.1)
    beam = g(V, width) * lenfade * 0.72 * (0.9 + 0.1 * math.sin(2 * math.pi * T * 8)) * P
    streak = 0
    for k, (off, w, fq) in enumerate([(-0.35, 0.06, 4), (0.1, 0.05, 8), (0.42, 0.07, 4)]):
        streak = streak + g(V - off * width, width * w + 1.0) * lenfade * (0.5 + 0.5 * math.sin(2 * math.pi * T * fq + k * 2.1)) * 0.6
    light += (beam + streak * P)[..., None] * (BLUE * 0.7 + CYAN * 0.3)
    light += (g(V, width * 0.25) * lenfade ** 2 * 0.5 * P)[..., None] * WHITE
    # อนุภาคไหลขึ้นตามลำแสง
    dots = np.zeros((H, W), np.float32)
    for i in range(NP):
        q = (pp_phase[i] + T * pp_sp[i]) % 1.0
        u = q * L * 0.85; wv = R * 0.09 + u * 0.10
        v = pp_v[i] * wv
        x, y = CX + u * ux - v * uy, CY + u * uy + v * ux
        b = math.sin(math.pi * q) * (0.6 + 0.4 * P)
        cv2.circle(dots, (int(x * 4), int(y * 4)), int(pp_sz[i] * 4), b, -1, cv2.LINE_AA, shift=2)
    # ประกายรอบวง ลอยออกแล้วจาง
    for i in range(NM):
        q = (m_phase[i] + T) % 1.0
        rad = R * (0.6 + 0.5 * q); a = m_ang[i] + 0.3 * q
        x, y = CX + rad * math.cos(a), CY + rad * math.sin(a) * TILT - q * R * 0.5
        cv2.circle(dots, (int(x * 4), int(y * 4)), 6, math.sin(math.pi * q) * 0.8, -1, cv2.LINE_AA, shift=2)
    light += cv2.GaussianBlur(dots, (0, 0), 1.0)[..., None] * (CYAN * 0.6 + WHITE * 0.4) * 1.4
    # แสงวาบ (in/out)
    if flash > 0.001:
        light += (g(rr, R * (0.35 + 0.35 * flash)) * 0.7 * flash)[..., None] * WHITE + (g(rr, R * 0.7) * 0.2 * flash)[..., None] * BLUE
        light += (g(V, R * 0.16 + np.clip(U, 0, None) * 0.08) * np.clip(1 - np.clip(U, 0, None) / (L * 1.1), 0, 1) * (U > -R * 0.2) * 0.45 * flash)[..., None] * CYAN
    # bloom ที่ขนาดเล็ก
    small = cv2.resize(light, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    bloom = cv2.resize(cv2.GaussianBlur(small, (0, 0), 4), (W, H), interpolation=cv2.INTER_LINEAR)
    edge = np.clip(np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) / 40.0, 0, 1)[..., None]
    light = (light + bloom * 0.55) * fade * edge
    sa = solid_a * fade * (1.0 if mode == 'idle' else 0.0)
    # รวม: แท่นทึบ + แสงแบบบวก (premultiplied) → RGBA
    Lm = np.clip(light.max(axis=2), 0, 1)
    a = np.clip(sa + Lm * (1 - sa), 0, 1)
    prem = solid * sa[..., None] + light
    rgb = np.where(a[..., None] > 1e-4, prem / np.maximum(a[..., None], 1e-4), 0)
    rgba = np.dstack([np.clip(rgb, 0, 1) * 255, a * 255]).astype(np.uint8)
    cv2.imwrite(f"{out}/f{f:04d}.png", rgba)
print(frames)
