// ค่าที่ใช้ร่วมกันของ Minigame Hub
export const MG = "th.minigame-hub";
export const CH_START = `${MG}/start`;       // DM → ผู้เล่น: เริ่มเกม
export const CH_RESULT = `${MG}/result`;     // ผู้เล่น → ทุกคน: ส่งคะแนน
export const CH_ANNOUNCE = `${MG}/announce`; // DM → ทุกคน: ประกาศผล
export const PLAY_MODAL = `${MG}/play`;
export const BASE = "/minigames";

export const GAMES = [
  { id: "archery", title: "ยิงธนูต้านลม", icon: "🏹", file: "archery.html", desc: "ยิง 5 ลูก เล็งชดเชยแรงลม · เต็ม 50", max: 50 },
  { id: "darts", title: "ปาเป้าในโรงเตี๊ยม", icon: "🎯", file: "darts.html", desc: "ปา 5 ดอก ยิ่งดื่มยิ่งมือสั่น", max: null },
];

// ผลของรอบล่าสุด เก็บในเครื่อง DM (background เขียน, popover อ่าน)
const KEY = `${MG}/results-v1`;
export function loadResults() {
  try { return JSON.parse(localStorage.getItem(KEY) || "null") || { session: null, game: null, targets: [], results: [] }; }
  catch { return { session: null, game: null, targets: [], results: [] }; }
}
export function saveResults(r) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ }
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
