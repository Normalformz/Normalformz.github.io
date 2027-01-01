// ทำงานเบื้องหลังตลอดเวลาในห้อง:
//  - สร้างเครื่องมือ "Invoker FX" + โหมดร่าย
//  - คลิก = ร่ายตรงนั้นด้วยทิศเดิม / กดค้างแล้วลาก = เล็งทิศ ปล่อยแล้วร่าย
//  - ส่งคำสั่งร่ายให้ทุกคนในห้อง แล้วเปิด overlay โปร่งใสเล่นเอฟเฟกต์ 3D
import OBR, { buildLine } from "@owlbear-rodeo/sdk";
import { WEAPONS, SPELLS, TOOL_ID, MODE_ID, CHANNEL, WALL_MODAL, SOUND_POP, loadSettings, saveSettings, radiusFor, travelFor, getWalls, setWalls, wallsFromMeta } from "./spells.js?v=2.33.1";

const ICON = new URL("/icon.svg", location.origin).href;
const AIM_COLOR = "#ff8a2a";

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

async function gridInfo() {
  let dpi = 150, multiplier = 5;
  try {
    const [d, scale] = await Promise.all([OBR.scene.grid.getDpi(), OBR.scene.grid.getScale()]);
    dpi = d || dpi;
    multiplier = scale?.parsed?.multiplier || multiplier;
  } catch (e) {
    console.warn("[Invoker FX] อ่านค่า grid ไม่ได้ ใช้ค่าเริ่มต้น", e);
  }
  return { dpi, multiplier };
}

// angleOverride: องศาจากการลาก (ถ้ามี) — 0° = ขวา, 90° = ลง · dragDist: ระยะที่ลาก (พิกัดฉาก)
async function castAt(pos, angleOverride, dragDist = 0) {
  if (!pos) return;
  const s = loadSettings();
  const spell = SPELLS.find((x) => x.id === s.spell) || SPELLS[0];
  if (typeof angleOverride === "number") {
    s.angle = Math.round(((angleOverride % 360) + 360) % 360);
    saveSettings(s); // จำทิศล่าสุดไว้ให้แถบเลื่อนใน popover ด้วย
  }
  const { dpi, multiplier } = await gridInfo();
  if (spell.attack) {
    // การโจมตี: 1 หน่วย = 1 ช่อง × ตัวคูณ · travel = ระยะผู้โจมตี→เป้า (หน่วยเดียวกัน)
    const r = dpi * s.mult;
    const cast = { id: newId(), spell: spell.id, weapon: (WEAPONS.find((w) => w.id === s.weapon && w.acts.some((x) => x[1] === spell.id)) || {}).id || null, x: pos.x, y: pos.y, r, angle: s.angle, travel: dragDist > 0 ? dragDist / r : 0 };
    OBR.broadcast.sendMessage(CHANNEL, cast).catch((e) => console.warn(e));
    play(cast);
    return;
  }
  const radiusUnits = radiusFor(s, spell.id);
  const cast = {
    id: newId(),
    spell: spell.id,
    x: pos.x,
    y: pos.y,
    r: (radiusUnits / multiplier) * dpi * s.mult, // รัศมีในพิกัดฉาก
    angle: spell.directional || (spell.fromCaster && dragDist > 0) ? s.angle : 0,
    // ระยะเคลื่อนที่ในหน่วยรัศมี (คงระยะจริงไว้แม้ปรับตัวคูณ)
    travel: spell.travelFt ? travelFor(s, spell.id) / (radiusUnits * s.mult) : 0,
  };
  // เวทที่ออกจากตัวผู้ร่าย (E.M.P.): ลากจากผู้ร่าย → จุดระเบิด · travel = ระยะลากในหน่วยรัศมี (เอฟเฟกต์วาดจุดระเบิดที่ปลายทาง)
  if (spell.fromCaster && dragDist > 0) cast.travel = dragDist / cast.r;
  // Ice Wall: บันทึกลงฉาก ค้างอยู่จนกว่ามีคนกดลบ (overlay ของทุกคนจะวาดให้เอง)
  if (spell.persist || spell.id === "icewall") {
    cast.t = Date.now();
    try {
      const walls = await getWalls(OBR);
      walls[cast.id] = cast;
      await setWalls(OBR, walls);
    } catch (e) {
      OBR.notification.show("บันทึกเวทค้างไม่สำเร็จ ลองเปิดฉากก่อน", "ERROR").catch(() => {});
    }
    return;
  }
  // ส่งให้คนอื่นในห้อง + เล่นที่เครื่องตัวเอง
  OBR.broadcast.sendMessage(CHANNEL, cast).catch((e) => console.warn(e));
  play(cast);
}

function play(cast) {
  if (!cast || !cast.id) return;
  const url = "/fx.html?c=" + encodeURIComponent(JSON.stringify(cast));
  OBR.modal.open({
    id: `th.invoker-fx/fx-${cast.id}`,
    url,
    fullScreen: true,
    hideBackdrop: true,
    hidePaper: true,
    disablePointerEvents: true,
  });
}

// ---------- overlay ของ Ice Wall ที่ค้างอยู่ ----------
let wallsOpen = false, closeTimer = null;
function syncWalls(walls) {
  const n = Object.keys(walls).length;
  if (n > 0) {
    clearTimeout(closeTimer); closeTimer = null;
    if (!wallsOpen) {
      wallsOpen = true;
      OBR.modal.open({ id: WALL_MODAL, url: "/fx.html?walls=1", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true });
    }
  } else if (wallsOpen && !closeTimer) {
    // รอให้กำแพงจมลงพื้นจนจบก่อนปิด
    closeTimer = setTimeout(() => { wallsOpen = false; closeTimer = null; OBR.modal.close(WALL_MODAL).catch(() => {}); }, 1400);
  }
}
async function onSceneReady(ready) {
  if (ready) syncWalls(await getWalls(OBR));
  else if (wallsOpen) { wallsOpen = false; clearTimeout(closeTimer); closeTimer = null; OBR.modal.close(WALL_MODAL).catch(() => {}); }
}

// ---------- หน้าต่างเสียงเล็กๆ มุมขวาล่าง ----------
// เบราว์เซอร์ยอมให้เล่นเสียงเฉพาะหน้าที่ผู้เล่นเคยกด → ให้ผู้เล่นกด "เปิดเสียง" ในหน้าต่างนี้ 1 ครั้ง แล้วหน้าต่างนี้เป็นตัวเล่นเสียงทั้งหมด
async function openSoundPopover() {
  try {
    const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
    await OBR.popover.open({
      id: SOUND_POP, url: "/sound.html", width: 210, height: 56,
      anchorReference: "POSITION", anchorPosition: { left: w - 12, top: h - 70 },
      anchorOrigin: { horizontal: "RIGHT", vertical: "BOTTOM" }, transformOrigin: { horizontal: "RIGHT", vertical: "BOTTOM" },
      disableClickAway: true,
    });
  } catch (e) { console.warn("เปิดหน้าต่างเสียงไม่ได้", e); }
}

// ---------- การเล็งทิศด้วยการลาก ----------
let aim = null; // { start, end, lineId, minDist }

async function clearAim() {
  const id = aim?.lineId;
  aim = null;
  if (id) await OBR.scene.local.deleteItems([id]).catch(() => {});
}

let lastDpi = 150;

async function startAim(pos) {
  if (!pos) return;
  await clearAim();
  // ตั้งค่า aim ทันที กันกรณีปล่อยเมาส์เร็วกว่าที่เส้นจะสร้างเสร็จ
  const mine = { start: pos, end: pos, lineId: null, minDist: lastDpi * 0.3 };
  aim = mine;
  const s = loadSettings();
  const spell = SPELLS.find((x) => x.id === s.spell);
  if (!spell?.directional && !spell?.attack && !spell?.fromCaster) return; // เวทไม่มีทิศ ไม่ต้องโชว์เส้นเล็ง
  const { dpi } = await gridInfo();
  lastDpi = dpi;
  if (aim !== mine) return;
  mine.minDist = dpi * 0.3;
  const line = buildLine()
    .startPosition(pos)
    .endPosition(pos)
    .strokeColor(AIM_COLOR)
    .strokeWidth(Math.max(4, dpi * 0.06))
    .strokeOpacity(0.9)
    .strokeDash([dpi * 0.15, dpi * 0.1])
    .layer("RULER")
    .locked(true)
    .disableHit(true)
    .build();
  line.endPosition = mine.end; // ถ้าลากไปแล้วระหว่างรอ
  await OBR.scene.local.addItems([line]).catch((e) => console.warn(e));
  if (aim === mine) mine.lineId = line.id;
  else OBR.scene.local.deleteItems([line.id]).catch(() => {});
}

function moveAim(pos) {
  if (!aim || !pos) return;
  aim.end = pos;
  if (!aim.lineId) return;
  OBR.scene.local
    .updateItems([aim.lineId], (items) => { for (const it of items) it.endPosition = pos; })
    .catch(() => {});
}

async function endAim(pos) {
  if (!aim) return;
  const { start, minDist } = aim;
  const end = pos || aim.end;
  await clearAim();
  const dx = end.x - start.x, dy = end.y - start.y;
  // ลากสั้นมาก = นับเป็นคลิก ใช้ทิศเดิม
  if (Math.hypot(dx, dy) < minDist) castAt(start);
  else castAt(start, (Math.atan2(dy, dx) * 180) / Math.PI, Math.hypot(dx, dy));
}

OBR.onReady(async () => {
  await OBR.tool.create({
    id: TOOL_ID,
    icons: [{ icon: ICON, label: "Attack FX" }],
    defaultMode: MODE_ID,
  });
  await OBR.tool.createMode({
    id: MODE_ID,
    icons: [{ icon: ICON, label: "โจมตี: ลากจากผู้โจมตีไปเป้า (เวท: คลิก/ลากเล็งทิศ)", filter: { activeTools: [TOOL_ID] } }],
    cursors: [{ cursor: "crosshair" }],
    onToolClick(_context, event) {
      castAt(event.pointerPosition);
    },
    onToolDragStart(_context, event) {
      startAim(event.pointerPosition);
    },
    onToolDragMove(_context, event) {
      moveAim(event.pointerPosition);
    },
    onToolDragEnd(_context, event) {
      endAim(event.pointerPosition);
    },
    onToolDragCancel() {
      clearAim();
    },
    onDeactivate() {
      clearAim();
    },
  });
  OBR.broadcast.onMessage(CHANNEL, (event) => play(event.data));
  openSoundPopover();
  OBR.scene.onReadyChange(onSceneReady);
  OBR.scene.onMetadataChange((m) => syncWalls(wallsFromMeta(m)));
  onSceneReady(await OBR.scene.isReady().catch(() => false));
});
