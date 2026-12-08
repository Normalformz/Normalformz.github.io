/* Shared constants and helpers for the Hawkhaven Owlbear extension */
export const SDK_URL = "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3/+esm";
export const ID = "com.hawkhaven.st";
export const K = {
  map: ID + "/map",        // scene metadata: {id, x, y, G}
  doors: ID + "/doors",    // scene metadata: {mapId, open:[door index...]}
  fx: ID + "/fx",          // scene metadata: effect state (see panel.js)
  vision: ID + "/vision",  // item metadata on a character: radius in cells
  tile: ID + "/tile",      // item metadata on map tiles
};
export const BASE = new URL("../", import.meta.url).href;
export const MAPS = [
  { id: "hk00", n: "S1 · ฮอว์กเฮเวน" },
  { id: "hl00", n: "S2 · H-LAB" },
  { id: "hs00", n: "S3 · Final Night" },
  { id: "hv00", n: "S4 · Curse of 001" },
];
const MD = {};
export async function loadMap(id) {
  if (!MD[id]) MD[id] = fetch(BASE + "maps/" + id + ".json").then((r) => r.json());
  return MD[id];
}
/* run-length 0/1 list -> Uint8Array */
export function unrle(rl, n) {
  const a = new Uint8Array(n);
  let p = 0, v = 0;
  for (const run of rl) { if (v) a.fill(1, p, Math.min(n, p + run)); p += run; v ^= 1; }
  return a;
}
/* wall segments in cell units: [x1,y1,x2,y2] from the solid grid (edges between solid and open cells, merged) */
export function wallSegments(md) {
  const C = md.cols, R = md.rows, S = unrle(md.solid, C * R), at = (c, r) => (c < 0 || r < 0 || c >= C || r >= R ? 0 : S[r * C + c]);
  const segs = [];
  for (let r = 0; r <= R; r++) {
    let start = -1;
    for (let c = 0; c <= C; c++) {
      const e = c < C && at(c, r - 1) !== at(c, r);
      if (e && start < 0) start = c;
      if (!e && start >= 0) { segs.push([start, r, c, r]); start = -1; }
    }
  }
  for (let c = 0; c <= C; c++) {
    let start = -1;
    for (let r = 0; r <= R; r++) {
      const e = r < R && at(c - 1, r) !== at(c, r);
      if (e && start < 0) start = r;
      if (!e && start >= 0) { segs.push([c, start, c, r]); start = -1; }
    }
  }
  return segs;
}
export function doorSegment(d) {
  const [c, r, o] = d;
  return o === "h" ? [c, r + 0.5, c + 1, r + 0.5] : [c + 0.5, r, c + 0.5, r + 1];
}
export const stampKey = (o) => JSON.stringify(o ?? null);
