// ค่าที่ใช้ร่วมกันของ Spell FX
import { SPELL_LIST } from "./data.js";
export { SPELL_LIST };
export const SX = "th.spell-fx";
export const TOOL_ID = `${SX}/tool`;
export const MODE_ID = `${SX}/cast`;
export const CHANNEL = `${SX}/cast`;
const SEL_KEY = `${SX}/sel-v1`, FAV_KEY = `${SX}/fav-v1`, CLS_KEY = `${SX}/cls-v1`;
// เวทที่ร่ายด้วย Bonus Action (กฎ 2024)
export const BONUS = new Set([
  "sp_shillelagh", "sp_produce_flame",
  "sp_divine_favor", "sp_divine_smite", "sp_ensnaring_strike", "sp_expeditious_retreat", "sp_healing_word", "sp_hex",
  "sp_hunters_mark", "sp_jump", "sp_sanctuary", "sp_searing_smite", "sp_shield_of_faith",
  "sp_barkskin", "sp_dragons_breath", "sp_flame_blade", "sp_magic_weapon", "sp_misty_step", "sp_shining_smite", "sp_spiritual_weapon",
  "sp_mass_healing_word", "sp_divine_word",
]);
export const spellById = (id) => SPELL_LIST.find((s) => s.id === id) || null;
export function loadSel() { try { const v = localStorage.getItem(SEL_KEY); return spellById(v) ? v : null; } catch { return null; } }
export function saveSel(id) { try { localStorage.setItem(SEL_KEY, id); } catch { /* ignore */ } }
export function loadFav() { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch { return new Set(); } }
export function saveFav(set) { try { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); } catch { /* ignore */ } }
const MULT_KEY = `${SX}/mult-v1`;
export function loadMult() { try { const v = parseFloat(localStorage.getItem(MULT_KEY)); return v >= 0.5 && v <= 3 ? v : 1; } catch { return 1; } }
export function saveMult(v) { try { localStorage.setItem(MULT_KEY, String(v)); } catch { /* ignore */ } }
export function loadCls() { try { return localStorage.getItem(CLS_KEY) || "all"; } catch { return "all"; } }
export function saveCls(v) { try { localStorage.setItem(CLS_KEY, v); } catch { /* ignore */ } }
// รัศมีพื้นที่ (ช่องกริด) ของเวท · เวทเป้าเดียว = 0
export const areaCells = (sp, multiplier = 5) => (sp && sp.size && (sp.shape === "sphere" || sp.shape === "cylinder") ? sp.size / multiplier : 0);
export const CLASSES = [
  ["all", "ทั้งหมด"], ["bard", "Bard"], ["cleric", "Cleric"], ["druid", "Druid"], ["paladin", "Paladin"], ["ranger", "Ranger"],
  ["sorcerer", "Sorcerer"], ["warlock", "Warlock"], ["wizard", "Wizard"],
];
export const DT_ICON = { "ไฟ": "🔥", "เย็น": "❄️", "สายฟ้า": "⚡", "กรด": "🧪", "พิษ": "☠️", "เนโครติก": "💀", "เรเดียนท์": "✨", "ฟอร์ซ": "🔮", "พลังจิต": "💜", "เสียง": "🔊" };
