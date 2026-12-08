/* Background page: runs on every client in the room.
   - opens the transparent full-screen FX overlay
   - builds local Dynamic Fog walls / door walls / map lights from the placed Hawkhaven map
   - player vision lights (context menu) and the GM door tool */
import { SDK_URL, ID, K, BASE, loadMap, wallSegments, doorSegment } from "./common.js";
const { default: OBR, buildWall, buildLight } = await import(SDK_URL);

const OVERLAY = ID + "/overlay";
let role = "PLAYER", mapState = null, doorState = null, md = null;
let staticIds = [], doorIds = new Map(), lightIds = [], visionIds = new Map();

const W = (x1, y1, x2, y2, id) =>
  buildWall().id(id).position({ x: 0, y: 0 }).points([{ x: x1, y: y1 }, { x: x2, y: y2 }])
    .doubleSided(true).blocking(true).zIndex(1).build();

async function clearLocal(ids) {
  if (ids.length) try { await OBR.scene.local.deleteItems(ids); } catch (e) {}
}

async function rebuildStatic() {
  await clearLocal([...staticIds, ...doorIds.values(), ...lightIds]);
  staticIds = []; doorIds = new Map(); lightIds = [];
  md = null;
  if (!mapState || !mapState.id) return;
  md = await loadMap(mapState.id);
  const { x: X0, y: Y0, G } = mapState, items = [];
  wallSegments(md).forEach((s, n) => {
    const id = `${ID}/w/${n}`; staticIds.push(id);
    items.push(W(X0 + s[0] * G, Y0 + s[1] * G, X0 + s[2] * G, Y0 + s[3] * G, id));
  });
  md.lights.forEach((l, n) => {
    const id = `${ID}/l/${n}`; lightIds.push(id);
    items.push(buildLight().id(id).position({ x: X0 + l[0] * G, y: Y0 + l[1] * G })
      .attenuationRadius(Math.max(1, l[2]) * G).sourceRadius(0).falloff(1)
      .lightType("SECONDARY").zIndex(1).build());
  });
  for (let i = 0; i < items.length; i += 400) await OBR.scene.local.addItems(items.slice(i, i + 400));
  await syncDoors();
}

function openSet() {
  if (!md) return new Set();
  if (doorState && doorState.mapId === mapState.id) return new Set(doorState.open || []);
  return new Set(md.doors.map((d, i) => (d[3] ? i : -1)).filter((i) => i >= 0));
}

async function syncDoors() {
  if (!md || !mapState) return;
  const open = openSet(), { x: X0, y: Y0, G } = mapState, add = [], del = [];
  md.doors.forEach((d, i) => {
    const shut = !open.has(i), has = doorIds.has(i);
    if (shut && !has) {
      const s = doorSegment(d), id = `${ID}/d/${i}`;
      doorIds.set(i, id); add.push(W(X0 + s[0] * G, Y0 + s[1] * G, X0 + s[2] * G, Y0 + s[3] * G, id));
    } else if (!shut && has) { del.push(doorIds.get(i)); doorIds.delete(i); }
  });
  if (del.length) await clearLocal(del);
  if (add.length) await OBR.scene.local.addItems(add);
}

/* player vision: PRIMARY light attached to characters that carry the vision metadata */
async function syncVision(items) {
  if (!mapState) { await clearLocal([...visionIds.values()].map((v) => v.id)); visionIds.clear(); return; }
  const G = mapState.G, want = new Map();
  for (const it of items) {
    const r = it.metadata && it.metadata[K.vision];
    if (r) want.set(it.id, { r, it });
  }
  const del = [], add = [];
  for (const [tid, v] of visionIds) if (!want.has(tid) || want.get(tid).r !== v.r) { del.push(v.id); visionIds.delete(tid); }
  for (const [tid, w] of want) if (!visionIds.has(tid)) {
    const id = `${ID}/v/${tid}`;
    visionIds.set(tid, { id, r: w.r });
    add.push(buildLight().id(id).position(w.it.position).attachedTo(tid)
      .attenuationRadius(w.r * G).sourceRadius(0).falloff(0.6).lightType("PRIMARY").zIndex(1).build());
  }
  if (del.length) await clearLocal(del);
  if (add.length) await OBR.scene.local.addItems(add);
}

async function openOverlay() {
  try {
    await OBR.modal.open({ id: OVERLAY, url: BASE + "overlay.html", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true });
  } catch (e) { console.warn("overlay", e); }
}

async function onScene() {
  const meta = await OBR.scene.getMetadata();
  const m = meta[K.map] || null, d = meta[K.doors] || null;
  const mapChanged = JSON.stringify(m) !== JSON.stringify(mapState);
  mapState = m; doorState = d;
  if (mapChanged) await rebuildStatic(); else await syncDoors();
  await syncVision(await OBR.scene.items.getItems((it) => it.layer === "CHARACTER"));
}

function menus() {
  const eye = BASE + "eye.svg";
  OBR.contextMenu.create({
    id: ID + "/vision",
    icons: [
      { icon: eye, label: "👁 มองเห็น 6 ช่อง", filter: { every: [{ key: "layer", value: "CHARACTER" }, { key: ["metadata", K.vision], value: undefined }] } },
      { icon: eye, label: "🙈 ปิดการมองเห็น", filter: { every: [{ key: "layer", value: "CHARACTER" }] } },
    ],
    async onClick(ctx) {
      const turnOn = ctx.items.every((it) => it.metadata[K.vision] === undefined);
      await OBR.scene.items.updateItems(ctx.items.map((i) => i.id), (its) => {
        for (const it of its) { if (turnOn) it.metadata[K.vision] = 6; else delete it.metadata[K.vision]; }
      });
    },
  });
  OBR.contextMenu.create({
    id: ID + "/vision12",
    icons: [{ icon: eye, label: "🔦 มองเห็น 12 ช่อง", filter: { every: [{ key: "layer", value: "CHARACTER" }] } }],
    async onClick(ctx) {
      await OBR.scene.items.updateItems(ctx.items.map((i) => i.id), (its) => { for (const it of its) it.metadata[K.vision] = 12; });
    },
  });
  /* GM door tool: click near a door to open / close it */
  const TOOL = ID + "/door-tool", MODE = ID + "/door-mode", door = BASE + "door.svg";
  OBR.tool.create({ id: TOOL, icons: [{ icon: door, label: "ประตู Hawkhaven", filter: { roles: ["GM"] } }], defaultMode: MODE });
  OBR.tool.createMode({
    id: MODE,
    icons: [{ icon: door, label: "เปิด / ปิดประตู", filter: { activeTools: [TOOL] } }],
    cursors: [{ cursor: "pointer" }],
    async onToolClick(_ctx, ev) {
      if (!md || !mapState) return;
      const { x: X0, y: Y0, G } = mapState, p = ev.pointerPosition;
      let best = -1, bd = 1e9;
      md.doors.forEach((d, i) => {
        const dd = Math.hypot(X0 + (d[0] + 0.5) * G - p.x, Y0 + (d[1] + 0.5) * G - p.y);
        if (dd < bd) { bd = dd; best = i; }
      });
      if (best < 0 || bd > G * 1.2) return;
      const open = openSet();
      if (open.has(best)) open.delete(best); else open.add(best);
      await OBR.scene.setMetadata({ [K.doors]: { mapId: mapState.id, open: [...open] } });
    },
  });
}

OBR.onReady(async () => {
  role = await OBR.player.getRole();
  menus();
  const start = async () => { await openOverlay(); await onScene(); };
  if (await OBR.scene.isReady()) await start();
  OBR.scene.onReadyChange(async (ready) => { if (ready) await start(); else { staticIds = []; doorIds = new Map(); lightIds = []; visionIds.clear(); mapState = null; } });
  OBR.scene.onMetadataChange(() => onScene());
  OBR.scene.items.onChange((items) => syncVision(items.filter((it) => it.layer === "CHARACTER")));
});
