// ติดตามโทเคนในฉาก (ชั้น CHARACTER / MOUNT) แล้วคืนตำแหน่งบนจอ ให้ stage เจาะรูเอฟเฟกต์ตรงโทเคน
// view = { x, y, s, ok } ตำแหน่ง/ซูม viewport ล่าสุด (screen = world * s + pos)
const LAYERS = new Set(["CHARACTER", "MOUNT"]);
// opts.maxCells = ไม่เจาะรูให้รูปที่ใหญ่เกินกี่ช่อง (เช่น ภาพแผนที่ในบ้านที่วางไว้ชั้น Character)
export function trackTokens(OBR, view, opts = {}) {
  let dpi = 150;
  let toks = [];
  const imgs = new Map();   // url → Image
  const imgFor = (url) => {
    let im = imgs.get(url);
    if (!im) { im = new Image(); im.decoding = "async"; im.src = url; imgs.set(url, im); }
    return im;
  };
  const sync = (items) => {
    const cells = (it) => (Math.max(it.image.width || 0, it.image.height || 0) / (it.grid.dpi || 1)) * Math.max(Math.abs(it.scale?.x ?? 1), Math.abs(it.scale?.y ?? 1));
    toks = (items || []).filter((it) => it.type === "IMAGE" && LAYERS.has(it.layer) && it.visible !== false && it.image && it.image.url && it.grid && (!opts.maxCells || cells(it) <= opts.maxCells));
    toks.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    for (const t of toks) imgFor(t.image.url);
  };
  const refreshDpi = () => OBR.scene.grid.getDpi().then((d) => { if (d) dpi = d; }).catch(() => {});
  refreshDpi();
  OBR.scene.items.getItems().then(sync).catch(() => {});
  OBR.scene.items.onChange(sync);
  OBR.scene.grid.onChange?.(() => refreshDpi());
  return () => {
    if (!view.ok || !toks.length) return [];
    const out = [];
    for (const t of toks) {
      const k = (dpi / (t.grid.dpi || dpi)) * view.s;          // พิกเซลภาพ → พิกเซลจอ
      const sx = t.scale?.x ?? 1, sy = t.scale?.y ?? 1;
      out.push({
        img: imgFor(t.image.url),
        x: t.position.x * view.s + view.x, y: t.position.y * view.s + view.y,
        rot: ((t.rotation || 0) * Math.PI) / 180,
        fx: sx < 0 ? -1 : 1, fy: sy < 0 ? -1 : 1,
        ox: (t.grid.offset?.x || 0) * k * Math.abs(sx), oy: (t.grid.offset?.y || 0) * k * Math.abs(sy),
        w: t.image.width * k * Math.abs(sx), h: t.image.height * k * Math.abs(sy),
      });
    }
    return out;
  };
}
