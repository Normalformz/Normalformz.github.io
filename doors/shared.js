// Town Doors · ค่าที่ใช้ร่วมกัน
export const ID = "th.town-doors";
export const META = `${ID}/door`;          // item metadata ของจุดประตู: { pair, name, side: "A"|"B" }
export const LABEL = `${ID}/label`;          // item metadata ของป้ายชื่อประตู
export const FX_CH = `${ID}/fx`;           // broadcast: เอฟเฟกต์ + จอเลื่อนตาม
export const TOOL = `${ID}/tool`, MODE = `${ID}/place`, NAV = `${ID}/nav`, MOVE = `${ID}/move`;
export const isDoor = (it) => !!(it.metadata && it.metadata[META]);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const SHOW = `${ID}/idle`;              // scene metadata: false = ซ่อนวงวาร์ปที่ประตู
export const FOGM = `${ID}/fog`;              // scene metadata: false = วาดวงวาร์ปทับทุกอย่างแบบเดิม (หมอกไม่บัง)
export const VIEW = `${ID}/view`;            // scene metadata: "tilt" (ค่าเริ่มต้น แท่นมุมเฉียง) | "top" (มองจากบน)
// ประตูข้ามซีน
export const SCENE = `${ID}/scene`;          // scene metadata: { id, name } ของซีนนี้
export const LINKS = `${ID}/links`;          // room metadata: { [link]: { name, A?: { scene, sceneName }, B?: {...} } }
export const PENDING = `${ID}/pending`;      // room metadata: [{ id, link, to, from, name, fromScene, items: [...] }]
export const isX = (it) => !!(it.metadata && it.metadata[META] && it.metadata[META].x);
export const OUTLINE = `${ID}/outline`;      // scene metadata: true = GM เห็นวงประของจุดประตู (ค่าเริ่มต้น: ไม่เห็น)
