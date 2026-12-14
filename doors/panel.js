import OBR, { buildShape } from "@owlbear-rodeo/sdk";
import { META, LABEL, TOOL, MODE, NAV, MOVE, FX_CH, SHOW, FOGM, VIEW, SCENE, LINKS, PENDING, OUTLINE, isDoor, isX } from "./shared.js?v=1.18.2";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let doors = [], labels = [], dragging = false, pending = false;

async function jump(p) {
  const [w, h, s] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight(), OBR.viewport.getScale()]);
  OBR.viewport.animateTo({ position: { x: -p.x * s + w / 2, y: -p.y * s + h / 2 }, scale: s });
}
// จุดประตูใหม่ที่เหมือนตัวเดิม (ขนาด ตำแหน่ง ชื่อ คู่ การผูก) แต่ไม่ติดล็อก
function shapeLike(d, all) {
  const m = d.metadata[META], s = Math.abs((d.scale && d.scale.x) || 1), w = d.width || 135;
  const parent = d.attachedTo && (!all || all.some((i) => i.id === d.attachedTo)) ? d.attachedTo : undefined;
  return buildShape().shapeType("CIRCLE").width(w).height(w).position(d.position).scale({ x: s, y: s })
    .fillColor(m.side === "A" ? "#c06bff" : "#ffb03a").fillOpacity($("outline").checked ? 0.35 : 0).strokeColor("#ffffff").strokeOpacity($("outline").checked ? 0.8 : 0).strokeWidth(4).strokeDash([12, 8])
    .layer("PROP").locked(false).visible(d.visible).name(d.name || `🚪 ${m.name}`)
    .attachedTo(parent).disableAttachmentBehavior(["LOCKED"])
    .zIndex(Date.now()).metadata({ [META]: { ...m } }).build();
}
// ---------- ประตูข้ามซีน ----------
let sceneInfo = null, links = {}, pend = [];
const xDest = (link, side) => { const o = (links[link] || {})[side === "A" ? "B" : "A"]; return o ? `ไปซีน "${esc(o.sceneName)}"` : `ยังไม่ได้วางปลายทาง · เปิดซีนปลายทางแล้วกด "วางปลายทางที่นี่"`; };
async function dropEnd(link, side) {
  const rm = await OBR.room.getMetadata(); const nl = { ...(rm[LINKS] || {}) };
  if (!nl[link]) return;
  const l = { ...nl[link] }; delete l[side];
  if (!l.A && !l.B) delete nl[link]; else nl[link] = l;
  await OBR.room.setMetadata({ [LINKS]: nl });
}
function renderX() {
  const ae = document.activeElement;
  if (!(ae && ae.id === "sname")) $("sname").value = (sceneInfo && sceneInfo.name) || "";
  const here = sceneInfo && sceneInfo.id;
  const open = Object.entries(links).filter(([, l]) => (l.A ? 1 : 0) + (l.B ? 1 : 0) === 1 && (l.A || l.B).scene !== here);
  $("xopen").innerHTML = open.length ? open.map(([k, l]) => `<div class="xrow"><span>↪ <b>${esc(l.name)}</b> <span class="tag">จากซีน "${esc((l.A || l.B).sceneName)}"</span></span><button class="btn sm2" data-end="${k}" type="button">วางปลายทางที่นี่</button></div>`).join("") : "";
  $("xopen").querySelectorAll("[data-end]").forEach((b) => b.addEventListener("click", () => { const l = links[b.dataset.end]; OBR.broadcast.sendMessage(FX_CH, { kind: "splace", link: b.dataset.end, end: l.A ? "B" : "A", name: l.name }, { destination: "LOCAL" }); }));
  $("xpend").innerHTML = pend.length ? `<div class="tag">ตัวละครที่รอข้ามซีน</div>` + pend.map((e) => { const d = (links[e.link] || {})[e.to]; return `<div class="xrow"><span>⏳ <b>${esc(e.name)}</b> <span class="tag">→ ${d ? `ซีน "${esc(d.sceneName)}"` : "ปลายทางถูกลบ"}</span></span><button class="btn sm2" data-back="${e.id}" type="button" title="ส่งกลับไปประตูต้นทาง">ส่งกลับ</button></div>`; }).join("") : "";
  $("xpend").querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", async () => {
    const rm = await OBR.room.getMetadata();
    const list = (rm[PENDING] || []).map((e) => e.id === b.dataset.back ? { ...e, to: e.from, from: e.to } : e);
    await OBR.room.setMetadata({ [PENDING]: list });
    OBR.notification.show("ตัวละครจะกลับไปโผล่ที่ประตูต้นทาง เมื่อซีนนั้นเปิดอยู่", "INFO");
  }));
}
let lastSig = "", expanded = null;
const VERSION = "1.18.2";
const xShort = (link, side) => { const o = (links[link] || {})[side === "A" ? "B" : "A"]; return o ? `→ ${o.sceneName}` : "ยังไม่มีปลายทาง"; };
function render(force) {
  const sig = JSON.stringify(doors.map((d) => [d.id, d.metadata[META].name, d.metadata[META].side, d.metadata[META].pair, Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100), d.visible, d.metadata[META].rot || 0, !!d.metadata[META].hid]).sort());
  if (!force && sig === lastSig) return;
  const ae = document.activeElement;
  if (dragging || (ae && ae.classList && ae.classList.contains("name"))) { pending = true; return; }
  pending = false; lastSig = sig;
  const pairs = {};
  for (const d of doors) (pairs[d.metadata[META].pair] ||= {})[d.metadata[META].side] = d;
  const keys = Object.keys(pairs).sort((a, b) => (+!!(pairs[a].A || pairs[a].B).metadata[META].x - +!!(pairs[b].A || pairs[b].B).metadata[META].x) || (pairs[a].A || pairs[a].B).metadata[META].name.localeCompare((pairs[b].A || pairs[b].B).metadata[META].name, "th", { numeric: true }));
  const card = (k) => {
    const p = pairs[k], any = p.A || p.B, xl = any.metadata[META].x, ok = (p.A && p.B) || xl;
    const side = (sd) => { const d = p[sd]; if (!d) return ""; const pct = Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100), rot = Math.round(+d.metadata[META].rot || 0);
      return `<div class="side" data-side="${sd}"><span class="lbl"><i class="dot ${xl ? "X" : sd}"></i>${xl ? "ประตู" : `ฝั่ง ${sd === "A" ? 1 : 2}`}</span><button class="ico" data-pick type="button" title="ไปที่ประตูและเลือกไว้">🎯</button><button class="ico" data-mv type="button" title="ย้าย: ลากหรือคลิกจุดใหม่บนแผนที่">✥</button><button class="ico eye${d.metadata[META].hid ? " off" : ""}" data-hid type="button" title="${d.metadata[META].hid ? "ซ่อนจากผู้เล่นอยู่ · กดเพื่อให้ผู้เล่นเห็น" : "ผู้เล่นเห็นวงวาร์ปนี้ · กดเพื่อซ่อน"}">${d.metadata[META].hid ? "🙈" : "👁"}</button><input type="range" min="25" max="400" step="5" value="${pct}" title="ขนาด" /><span class="pct">${pct}%</span></div><div class="rot" data-side="${sd}"><span class="lbl sm">↻ หมุน</span><input type="range" min="0" max="359" step="1" value="${rot}" title="หมุนวงวาร์ป" /><span class="pct">${rot}°</span></div>`; };
    const sizes = [p.A, p.B].filter(Boolean).map((d) => Math.round(Math.abs((d.scale && d.scale.x) || 1) * 100) + "%").join(" · ");
    const st = xl ? `<span class="st x">${esc(xShort(xl, any.metadata[META].side))}</span>` : ok ? `<span class="st">${sizes}</span>` : `<span class="st bad">ขาดฝั่ง 2</span>`;
    const nh = [p.A, p.B].filter((d) => d && d.metadata[META].hid).length;
    return `<div class="pair${expanded === k ? " open" : ""}" data-pair="${k}"><button class="sum" type="button"><i class="dot ${xl ? "X" : ok ? "A" : "bad"}"></i><span class="nm">${nh ? `<span class="hidtag" title="ซ่อนจากผู้เล่น">🙈${xl || nh === 2 ? "" : nh}</span> ` : ""}${esc(any.metadata[META].name)}</span>${st}<span class="chev">›</span></button><div class="body">
      <div class="head"><input class="name" value="${esc(any.metadata[META].name)}" maxlength="40" /><button class="ico warn" data-del type="button" title="ลบประตูนี้">🗑</button></div>
      ${side("A")}${side("B")}
      ${xl ? `<div class="xinfo">🌀 ${xDest(xl, any.metadata[META].side)}</div>` : ok ? `<div class="foot"><span class="tag">ขนาดทั้งคู่</span><button class="ico" data-both="-1" type="button" title="เล็กลงทั้ง 2 ฝั่ง">－</button><button class="ico" data-both="1" type="button" title="ใหญ่ขึ้นทั้ง 2 ฝั่ง">＋</button></div>` : `<span class="tag bad">ยังวางไม่ครบ 2 ฝั่ง · กด "วางคู่ใหม่" แล้วคลิกอีกจุด หรือกด 🗑</span>`}</div></div>`;
  };
  const q = ($("find").value || "").trim().toLowerCase();
  const nameOf = (k) => (pairs[k].A || pairs[k].B).metadata[META].name;
  const isXk = (k) => !!(pairs[k].A || pairs[k].B).metadata[META].x;
  const normal = keys.filter((k) => !isXk(k)), xs = keys.filter(isXk);
  const shown = normal.filter((k) => !q || nameOf(k).toLowerCase().includes(q));
  $("find").classList.toggle("hide", normal.length < 6);
  $("list").innerHTML = shown.length ? shown.map(card).join("") : `<div class="empty">${normal.length ? "ไม่พบประตูชื่อนี้" : "ยังไม่มีประตู · กด \"＋ วางคู่ใหม่\" แล้วคลิก 2 จุด"}</div>`;
  $("xlist").innerHTML = xs.length ? xs.map(card).join("") : `<div class="empty">ยังไม่มีประตูข้ามซีนในซีนนี้</div>`;
  $("cnt").textContent = normal.length ? normal.length : "";
  $("xcnt").textContent = xs.length + pend.length ? (pend.length ? `${xs.length} · ⏳${pend.length}` : xs.length) : "";
  const setScale = async (ids, fn) => {
    const before = new Map(doors.filter((d) => ids.includes(d.id)).map((d) => [d.id, d]));
    const want = new Map([...before].map(([id, d]) => [id, Math.max(0.25, Math.min(4, fn(Math.abs((d.scale && d.scale.x) || 1))))]));
    try {
      await Promise.race([OBR.scene.items.updateItems(ids, (list) => { for (const it of list) { const v = want.get(it.id); it.scale = { x: v, y: v }; it.locked = false; } }), new Promise((r) => setTimeout(r, 2500))]);
      await new Promise((r) => setTimeout(r, 300));
      const now = await OBR.scene.items.getItems(ids);
      const bad = [...before.values()].filter((d) => { const n = now.find((x) => x.id === d.id); return !n || Math.abs(Math.abs(n.scale.x) - want.get(d.id)) > 0.01; });
      if (bad.length) { // Owlbear ไม่ยอมแก้ไอเท็มเดิม → สร้างจุดประตูใหม่ด้วยขนาดใหม่
        const fresh = bad.map((d) => { const it = shapeLike(d); it.scale = { x: want.get(d.id), y: want.get(d.id) }; return it; });
        await OBR.scene.items.deleteItems(bad.map((d) => d.id));
        await OBR.scene.items.addItems(fresh);
      }
      OBR.notification.show("ปรับขนาดประตูแล้ว", "SUCCESS");
    } catch (e) { OBR.notification.show("ปรับขนาดไม่ได้: " + (e && e.message || e), "ERROR"); }
  };
  document.querySelectorAll("#list .pair, #xlist .pair").forEach((el) => {
    const p = pairs[el.dataset.pair];
    el.querySelector(".sum").addEventListener("click", () => {
      const was = el.classList.contains("open");
      document.querySelectorAll(".pair.open").forEach((x) => x.classList.remove("open"));
      if (!was) el.classList.add("open");
      expanded = was ? null : el.dataset.pair;
    });
    el.querySelectorAll(".side").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), pct = row.querySelector(".pct");
      row.querySelector("[data-pick]").addEventListener("click", async () => {
        jump(d.position).catch(() => {});
        OBR.tool.activateTool("rodeo.owlbear.tool/move").catch(() => {});
        OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) { it.zIndex = Date.now(); it.locked = false; } }).catch(() => {}); // ยกขึ้นบนสุด กันภาพบ้านบังตอนลาก
        try { await OBR.player.select([d.id], true); OBR.notification.show(`เลือกประตูฝั่ง ${row.dataset.side === "A" ? 1 : 2} แล้ว · ลากมุมกรอบเพื่อย่อ/ขยาย`, "INFO"); }
        catch (e) { OBR.notification.show("เลือกประตูไม่ได้: " + (e && e.message || e) + " · ลองกด 🔧 สร้างจุดประตูใหม่", "ERROR"); }
      });
      row.querySelector("[data-hid]").addEventListener("click", () => {
        const v = !d.metadata[META].hid;
        OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) it.metadata[META] = { ...it.metadata[META], hid: v }; })
          .then(() => OBR.notification.show(v ? "ซ่อนวงวาร์ปนี้จากผู้เล่นแล้ว (ยังวาร์ปได้)" : "ผู้เล่นเห็นวงวาร์ปนี้แล้ว", "INFO"))
          .catch((e) => OBR.notification.show("เปลี่ยนไม่ได้: " + (e && e.message || e), "ERROR"));
      });
      row.querySelector("[data-mv]").addEventListener("click", () => { jump(d.position).catch(() => {}); OBR.broadcast.sendMessage(FX_CH, { kind: "pick", id: d.id }, { destination: "LOCAL" }); });
      row.querySelectorAll("[data-sz]").forEach((b) => b.addEventListener("click", () => setScale([d.id], (v) => v * (b.dataset.sz === "1" ? 1.2 : 1 / 1.2))));
      range.addEventListener("pointerdown", () => (dragging = true));
      range.addEventListener("input", () => { pct.textContent = range.value + "%"; });
      range.addEventListener("change", () => { dragging = false; setScale([d.id], () => range.value / 100); });
    });
    el.querySelectorAll(".rot").forEach((row) => {
      const d = p[row.dataset.side], range = row.querySelector("input"), lab = row.querySelector(".pct");
      range.addEventListener("pointerdown", () => (dragging = true));
      range.addEventListener("input", () => { lab.textContent = range.value + "°"; });
      range.addEventListener("change", () => {
        dragging = false;
        OBR.scene.items.updateItems([d.id], (l) => { for (const it of l) it.metadata[META] = { ...it.metadata[META], rot: +range.value }; }).catch((e) => OBR.notification.show("หมุนไม่ได้: " + (e && e.message || e), "ERROR"));
      });
    });
    el.querySelectorAll("[data-both]").forEach((b) => b.addEventListener("click", () => setScale([p.A, p.B].filter(Boolean).map((d) => d.id), (v) => v * (b.dataset.both === "1" ? 1.2 : 1 / 1.2))));
    el.querySelector("[data-del]").addEventListener("click", () => { const xd = [p.A, p.B].filter(Boolean).find(isX); if (xd) dropEnd(xd.metadata[META].x, xd.metadata[META].side); }, { capture: true });
    el.querySelector("[data-del]").addEventListener("click", () => OBR.scene.items.deleteItems([...[p.A, p.B].filter(Boolean).map((d) => d.id), ...labels.filter((l) => l.metadata[LABEL].pair === el.dataset.pair).map((l) => l.id)]));
    el.querySelector("input.name").addEventListener("change", (e) => {
      const name = e.target.value.trim() || "ประตู";
      OBR.scene.items.updateItems([p.A, p.B].filter(Boolean).map((d) => d.id), (list) => { for (const it of list) { const m = it.metadata[META]; m.name = name; it.name = `🚪 ${name} (${m.side === "A" ? "ฝั่ง 1" : "ฝั่ง 2"})`; } });
    });
  });
  $("show").checked = doors.length > 0 && doors.every((d) => d.visible);
}
document.addEventListener("pointerup", () => { if (dragging) { dragging = false; } if (pending) setTimeout(() => render(true), 50); });
document.addEventListener("focusout", () => { if (pending) setTimeout(() => render(true), 50); });
$("rebuild").addEventListener("click", async () => {
  if (!doors.length) return;
  OBR.notification.show("กำลังสร้างจุดประตูใหม่…", "INFO");
  try {
    const all = await OBR.scene.items.getItems();
    const dpi = await OBR.scene.grid.getDpi();
    const fresh = doors.map((d) => shapeLike(d, all));
    await OBR.scene.items.deleteItems(doors.map((d) => d.id));
    await OBR.scene.items.addItems(fresh);
    OBR.notification.show(`สร้างจุดประตูใหม่ ${fresh.length} จุดแล้ว`, "SUCCESS");
  } catch (e) { OBR.notification.show("สร้างใหม่ไม่ได้: " + (e && e.message || e), "ERROR"); }
});
let tab = "doors";
try { tab = localStorage.getItem("td-tab") || "doors"; } catch { /* ignore */ }
function showTab(t) {
  tab = t;
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("hide", s.id !== "tab-" + t));
  try { localStorage.setItem("td-tab", t); } catch { /* ignore */ }
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
showTab(tab);
$("find").addEventListener("input", () => render(true));
$("place").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MODE); });
$("move").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, MOVE); });
$("nav").addEventListener("click", async () => { await OBR.tool.activateTool(TOOL); await OBR.tool.activateMode(TOOL, NAV); });
$("idle").addEventListener("change", (e) => OBR.scene.setMetadata({ [SHOW]: e.target.checked }));
$("fog").addEventListener("change", (e) => OBR.scene.setMetadata({ [FOGM]: e.target.checked }));
$("outline").addEventListener("change", (e) => OBR.scene.setMetadata({ [OUTLINE]: e.target.checked }));
$("tilt").addEventListener("change", (e) => OBR.scene.setMetadata({ [VIEW]: e.target.checked ? "tilt" : "top" }));
$("attach").addEventListener("click", () => OBR.broadcast.sendMessage(FX_CH, { kind: "attach" }, { destination: "ALL" }));
$("show").addEventListener("change", (e) => OBR.scene.items.updateItems([...doors, ...labels].map((d) => d.id), (l) => { for (const it of l) it.visible = e.target.checked; }));

OBR.onReady(async () => {
  const gm = (await OBR.player.getRole()) === "GM";
  $(gm ? "gm" : "player").classList.remove("hide");
  if (!gm) return;
  // ตรวจว่าตัวทำงานเบื้องหลังเป็นเวอร์ชันเดียวกับแผง (กันไฟล์เก่าค้างในแคช)
  let bgv = null;
  OBR.broadcast.onMessage(FX_CH, (e) => { if (e.data && e.data.kind === "ver") { bgv = e.data.v; $("stale").classList.toggle("hide", bgv === VERSION); } });
  OBR.broadcast.sendMessage(FX_CH, { kind: "ver?" }, { destination: "LOCAL" }).catch(() => {});
  setTimeout(() => { if (bgv !== VERSION) { $("stale").textContent = `⚠️ ส่วนเสริมยังทำงานด้วยไฟล์เก่า (${bgv || "ไม่ตอบ"}) · ปิดแท็บ Owlbear แล้วเปิดห้องใหม่`; $("stale").classList.remove("hide"); } }, 1500);
  const roomUI = (m) => { links = m[LINKS] || {}; pend = m[PENDING] || []; renderX(); render(true); };
  OBR.room.getMetadata().then(roomUI).catch(() => {});
  OBR.room.onMetadataChange(roomUI);
  const sceneUI = (m) => { sceneInfo = m[SCENE] || null; renderX(); };
  OBR.scene.getMetadata().then(sceneUI).catch(() => {});
  OBR.scene.onMetadataChange(sceneUI);
  $("sname").addEventListener("change", async (e) => {
    const name = e.target.value.trim() || "ซีนนี้";
    const m = await OBR.scene.getMetadata(); const s = { ...(m[SCENE] || { id: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) }), name };
    await OBR.scene.setMetadata({ [SCENE]: s });
    const rm = await OBR.room.getMetadata(); const nl = JSON.parse(JSON.stringify(rm[LINKS] || {}));
    for (const l of Object.values(nl)) for (const k of ["A", "B"]) if (l[k] && l[k].scene === s.id) l[k].sceneName = name;
    await OBR.room.setMetadata({ [LINKS]: nl });
  });
  $("xnew").addEventListener("click", () => {
    const n = Object.keys(links).length + 1;
    const name = ($("xname").value || "").trim() || `ทางข้ามซีน ${n}`;
    $("xname").value = "";
    OBR.broadcast.sendMessage(FX_CH, { kind: "splace", link: Math.random().toString(36).slice(2, 10), end: "A", name }, { destination: "LOCAL" });
  });
  const isLabel = (i) => !!(i.metadata && i.metadata[LABEL]);
  const load = async (ready) => { const all = ready ? await OBR.scene.items.getItems() : []; doors = all.filter(isDoor); labels = all.filter(isLabel); render(); };
  OBR.scene.onReadyChange(load);
  OBR.scene.items.onChange((items) => { doors = items.filter(isDoor); labels = items.filter(isLabel); render(); });
  load(await OBR.scene.isReady().catch(() => false));
  const idleUI = (m) => { $("idle").checked = m[SHOW] !== false; $("fog").checked = m[FOGM] !== false; $("tilt").checked = m[VIEW] !== "top"; $("outline").checked = m[OUTLINE] === true; };
  OBR.scene.getMetadata().then(idleUI).catch(() => {});
  OBR.scene.onMetadataChange(idleUI);
});
