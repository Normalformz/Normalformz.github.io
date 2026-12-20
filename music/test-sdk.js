// SDK จำลองสำหรับ test.html (ทดสอบตัวเล่นเพลงนอก Owlbear)
const q = new URLSearchParams(location.search);
const v = q.get("yt") || "1sGAcFx7rsc";
const st = { "th.scene-music/state": { tracks: [{ key: "t1", title: "ทดสอบ YouTube", src: { type: "yt", v, list: "" }, cat: "explore", vol: 0.8, loop: true, startedAt: Date.now() }], fade: 1, rev: 1, on: true, vol: 0.8 } };
const log = (...a) => { (window.__smlog = window.__smlog || []).push(a.join(" ")); console.log("[SM]", ...a); };
const noop = () => () => {};
export default {
  onReady: (f) => setTimeout(f, 20),
  room: { getMetadata: async () => st, onMetadataChange: noop, setMetadata: async () => {} },
  popover: { setHeight: async (id, h) => { log("setHeight", h); document.body.style.height = h + "px"; }, setWidth: async (id, w) => { log("setWidth", w); document.body.style.width = w + "px"; } },
  player: { getRole: async () => "PLAYER" },
};
