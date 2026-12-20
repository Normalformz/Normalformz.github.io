// Scene Music · ค่าที่ใช้ร่วมกันระหว่างหน้าต่าง GM หน้าต่างฟังเพลง และ background
export const ID = "th.scene-music";
export const STATE = `${ID}/state`;     // room metadata: เพลงที่กำลังเล่น (ทุกคนอ่าน)
export const LIB = `${ID}/lib`;         // room metadata: คลังเพลงของ GM
export const SCENE = `${ID}/scene`;     // scene metadata: เพลย์ลิสต์ประจำซีน
export const LISTEN_POP = `${ID}/listen`;
// ถ่ายทอดเสียงสดจากแท็บของ GM (WebRTC) · สัญญาณผ่าน OBR.broadcast ช่องนี้ · state.live = { sid, since } ตอนกำลังถ่ายทอด
export const RTC = `${ID}/rtc`;
export const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
// รอให้เก็บ ICE ครบ (ส่ง SDP ทีเดียว ไม่ต้องส่งทีละ candidate)
export const iceDone = (pc, ms = 3000) => new Promise((res) => { if (pc.iceGatheringState === "complete") return res(); const f = () => { if (pc.iceGatheringState === "complete") { pc.removeEventListener("icegatheringstatechange", f); res(); } }; pc.addEventListener("icegatheringstatechange", f); setTimeout(res, ms); });
export const plainSdp = (d) => ({ type: d.type, sdp: d.sdp });

export const CATS = [
  { id: "explore", icon: "🧭", th: "สำรวจ" },
  { id: "combat", icon: "⚔️", th: "ต่อสู้" },
  { id: "boss", icon: "💀", th: "บอส" },
  { id: "town", icon: "🏘️", th: "เมือง/โรงเตี๊ยม" },
  { id: "tense", icon: "🕯️", th: "ลึกลับ/ตึงเครียด" },
  { id: "sad", icon: "🌙", th: "เศร้า/สงบ" },
  { id: "ambient", icon: "🌧️", th: "เสียงบรรยากาศ" },
];
export const catOf = (id) => CATS.find((c) => c.id === id) || CATS[0];

// แยกลิงก์: YouTube (วิดีโอ/เพลย์ลิสต์) หรือไฟล์เสียงตรง
export function parseSource(url) {
  url = (url || "").trim();
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const u = new URL(url, location.origin);
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, "");
    if (host === "youtu.be") return { type: "yt", v: u.pathname.slice(1).split("/")[0], list: u.searchParams.get("list") || "" };
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      let v = u.searchParams.get("v") || "";
      const m = u.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{6,})/); if (m) v = m[1];
      const list = u.searchParams.get("list") || "";
      if (v || list) return { type: "yt", v, list };
    }
    // Google Drive: แปลงลิงก์แชร์เป็นลิงก์ดาวน์โหลดตรง
    if (host === "drive.google.com") { const id = (u.pathname.match(/\/d\/([\w-]+)/) || [])[1] || u.searchParams.get("id"); if (id) return { type: "file", url: `https://drive.google.com/uc?export=download&id=${id}` }; }
    // Dropbox: บังคับให้เป็นไฟล์ตรง
    if (host.endsWith("dropbox.com")) { u.searchParams.delete("dl"); u.searchParams.set("raw", "1"); return { type: "file", url: u.toString() }; }
    return { type: "file", url: u.toString() };
  } catch { return null; }
}

export const uid = () => Math.random().toString(36).slice(2, 9);
// สถานะเริ่มต้น: tracks = [{ key, title, src, cat, vol, loop, startedAt }], fade = วินาทีเฟด
export const emptyState = () => ({ tracks: [], fade: 2.5, rev: 0 });
