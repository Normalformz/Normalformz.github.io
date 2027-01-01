// Overlay โปร่งใสเต็มจอ มี 2 แบบ
//  - fx.html?c=...    เล่นเวท 1 ครั้งแล้วปิดตัวเอง
//  - fx.html?walls=1  วาด Ice Wall ทุกอันที่ค้างอยู่ในฉาก (เปิด/ปิดโดย background)
// ทั้งสองแบบตามตำแหน่งบนแผนที่ตลอด แม้ผู้เล่นจะเลื่อนหรือซูม
import OBR from "@owlbear-rodeo/sdk";
import { createStage } from "./effects.js?v=2.33.0";
import { trackTokens } from "./tokens.js?v=2.33.0";
import { wallsFromMeta, SOUND_CH, SOUNDS, SPELLS } from "./spells.js?v=2.33.0";

const params = new URLSearchParams(location.search);
const wallsMode = params.get("walls") === "1";
let cast = null;
try { cast = JSON.parse(params.get("c")); } catch { cast = null; }
const modalId = cast ? `th.invoker-fx/fx-${cast.id}` : null;

function close() {
  if (modalId) OBR.modal.close(modalId).catch(() => {});
}

// ตำแหน่ง/ซูมของ viewport ล่าสุด: screen = world * scale + position
const view = { x: 0, y: 0, s: 1, ok: false };
function pollView(stop) {
  let busy = false;
  (function tick() {
    if (stop()) return;
    if (!busy) {
      busy = true;
      Promise.all([OBR.viewport.getPosition(), OBR.viewport.getScale()])
        .then(([p, s]) => { view.x = p.x; view.y = p.y; view.s = s; view.ok = true; })
        .catch(() => {})
        .finally(() => { busy = false; });
    }
    requestAnimationFrame(tick);
  })();
}
const follow = (c) => () => (view.ok ? { sx: c.x * view.s + view.x, sy: c.y * view.s + view.y, rpx: c.r * view.s } : null);

OBR.onReady(async () => {
  const stage = createStage(document.body);
  // Attack FX ทุกหมวดอยู่บนโทเคน · Spell FX: เวทพื้นที่อยู่หลังโทเคน (cast.top = false)
  const sp = cast && SPELLS.find((x) => x.id === cast.spell);
  // เวท Invoker (รวม Ice Wall / ทางไฟ Meteor ที่ค้างในฉาก) อยู่บนโทเคนด้วย
  const onTop = wallsMode || (sp && (sp.cat === "melee" || sp.cat === "ranged" || sp.cat === "heal" || sp.cat === "spell")) || (cast && cast.top);
  if (!onTop) stage.setHoles(trackTokens(OBR, view));

  if (wallsMode) {
    const live = {}; // id → handle
    pollView(() => false);
    const sync = (walls) => {
      for (const [id, c] of Object.entries(walls)) {
        if (live[id] || !c || typeof c.x !== "number") continue;
        const fresh = Date.now() - (+c.t || 0) < 4000; // เพิ่งร่าย = เล่นช่วงงอกขึ้นด้วย
        if (fresh && SOUNDS[c.spell]) OBR.broadcast.sendMessage(SOUND_CH, { spell: c.spell }, { destination: "LOCAL" }).catch(() => {});
        const spell = c.spell || "icewall";
        live[id] = stage.cast({
          spell, angle: +c.angle || 0, travel: +c.travel || 0, sx: 0, sy: 0, rpx: 1,
          persist: true, startAt: fresh ? 0 : spell === "icewall" ? 3 : 30, follow: follow(c),
        });
      }
      for (const id of Object.keys(live)) {
        if (!walls[id]) { live[id]?.release(); delete live[id]; }
      }
    };
    try { sync(wallsFromMeta(await OBR.scene.getMetadata())); } catch { /* ยังไม่มีฉาก */ }
    OBR.scene.onMetadataChange((m) => sync(wallsFromMeta(m)));
    return;
  }

  if (!cast) { close(); return; }
  const safety = setTimeout(close, 12000); // กันค้าง
  let done = false;
  stage.onIdle = () => { done = true; clearTimeout(safety); close(); };
  pollView(() => done);
  const handle = stage.cast({
    spell: cast.spell, angle: cast.angle || 0, travel: cast.travel || 0, area: cast.area || null, tint: cast.tint || null, weapon: cast.weapon || null,
    sx: innerWidth / 2, sy: innerHeight / 2, rpx: 1, follow: follow(cast),
  });
  if (!handle) { close(); return; }
  // สั่งเสียงตอนภาพเริ่มเล่นจริง (หลังหน้าต่างเอฟเฟกต์โหลดเสร็จ) จังหวะจึงตรงกับภาพ
  if (SOUNDS[cast.spell]) OBR.broadcast.sendMessage(SOUND_CH, { spell: cast.spell }, { destination: "LOCAL" }).catch(() => {});
});

