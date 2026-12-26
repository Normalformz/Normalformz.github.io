// Worker เล็ก ๆ ของ owlbear-fx: ไฟล์ทั้งหมดยังเสิร์ฟเป็นเว็บนิ่งเหมือนเดิม (ไฟล์ที่มีอยู่จะไม่มาถึงที่นี่)
// /turn → ขอ TURN ชั่วคราวจาก Cloudflare Realtime ให้ Scene Music (ช่วยมือถือ/เน็ต 4G ที่ต่อตรงไม่ได้)
// ต้องตั้ง secret ใน Cloudflare: TURN_KEY_ID และ TURN_KEY_API_TOKEN (ไม่มี = ตอบแค่ STUN)
const CORS = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json", "Cache-Control": "no-store" };
const STUN = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/turn") {
      if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return new Response(JSON.stringify({ iceServers: STUN, turn: false, why: "no-secret" }), { headers: CORS });
      try {
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
          method: "POST", headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl: 86400 }),
        });
        if (!r.ok) return new Response(JSON.stringify({ iceServers: STUN, turn: false, why: "cf-" + r.status }), { headers: CORS });
        const j = await r.json();
        const ice = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
        return new Response(JSON.stringify({ iceServers: [...STUN, ...ice], turn: ice.length > 0 }), { headers: CORS });
      } catch (e) {
        return new Response(JSON.stringify({ iceServers: STUN, turn: false, why: "error" }), { headers: CORS });
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Not found", { status: 404 });
  },
};
