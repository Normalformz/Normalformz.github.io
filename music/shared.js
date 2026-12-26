// Scene Music (ถ่ายทอดเสียงสดจากแท็บของ GM) · ค่าที่ใช้ร่วมกันระหว่างแผง GM แถบฟังเสียง background และหน้าต่าง relay
export const ID = "th.scene-music";
export const STATE = `${ID}/state`;     // room metadata: เพลงที่กำลังเล่น (ทุกคนอ่าน)
export const LISTEN_POP = `${ID}/listen`;
// ถ่ายทอดเสียงสดจากแท็บของ GM (WebRTC) · สัญญาณผ่าน OBR.broadcast ช่องนี้ · state.live = { sid, since } ตอนกำลังถ่ายทอด
export const RTC = `${ID}/rtc`;
export const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
// v2.2: ขอ TURN จาก worker (/turn) → ต่อได้แม้มือถือ/4G ที่ต่อตรงไม่ได้ · ไม่ได้ = ใช้ STUN อย่างเดียวเหมือนเดิม
let iceP = null;
export function getIce() {
  if (!iceP) iceP = fetch(new URL("/turn", import.meta.url), { cache: "no-store" }).then((r) => r.json())
    .then((j) => { if (!j.turn) console.warn("Scene Music: no TURN", j.why); return Array.isArray(j.iceServers) && j.iceServers.length ? j.iceServers : ICE; })
    .catch(() => ICE);
  setTimeout(() => { iceP = null; }, 6 * 3600e3);   // ขอใหม่ทุก 6 ชม.
  return iceP;
}
// รอให้เก็บ ICE ครบ (ส่ง SDP ทีเดียว ไม่ต้องส่งทีละ candidate)
export const iceDone = (pc, ms = 5000) => new Promise((res) => { if (pc.iceGatheringState === "complete") return res(); const f = () => { if (pc.iceGatheringState === "complete") { pc.removeEventListener("icegatheringstatechange", f); res(); } }; pc.addEventListener("icegatheringstatechange", f); setTimeout(res, ms); });
export const plainSdp = (d) => ({ type: d.type, sdp: d.sdp });

export const uid = () => Math.random().toString(36).slice(2, 9);
// สถานะ: on (false = GM ปิดเสียงทุกคน), vol 0–1, live = { sid, since } ตอนกำลังถ่ายทอด
export const emptyState = () => ({ tracks: [], rev: 0 });
