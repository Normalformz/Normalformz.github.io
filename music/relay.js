// หน้าต่างจับเสียงแท็บของ GM (เปิดจากแผง Scene Music บนคอม) · ไม่ได้อยู่ใน Owlbear จึงคุยผ่าน MessagePort ที่แผงส่งมา ไปยัง background ของ GM
import { getIce, iceDone, plainSdp } from "./shared.js?v=2.2.0";
const $ = (id) => document.getElementById(id);
let port = null, stream = null, track = null, sid = null, lastPong = 0;
const peers = new Map();   // connectionId ผู้เล่น → RTCPeerConnection
function show(text, cls = "") { $("st").textContent = text; $("st").className = "st " + cls; }
function ui() {
  $("go").disabled = !port || !!track;
  $("stop").disabled = !track;
  if (!port) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return show("อุปกรณ์นี้จับเสียงแท็บไม่ได้ ใช้ Chrome หรือ Edge บนคอมพิวเตอร์", "err");
  if (!track) return show("พร้อมแล้ว กด 📡 เลือกแท็บ");
  const n = [...peers.values()].filter((pc) => pc.connectionState === "connected").length;
  show(`🟢 กำลังถ่ายทอดเสียง · ผู้เล่นที่ได้ยิน ${n} คน`, "on");
}
function count() { ui(); try { port && port.postMessage({ t: "count", n: [...peers.values()].filter((pc) => pc.connectionState === "connected").length }); } catch { /* ignore */ } }
// เสียงคุณภาพดี: Opus สเตอริโอ 128 kbps
function hiFi(sdp) { const m = sdp.match(/a=rtpmap:(\d+) opus\/48000/i); if (!m) return sdp; return sdp.replace(new RegExp(`a=fmtp:${m[1]} ([^\\r\\n]*)`), (all, p) => `a=fmtp:${m[1]} ${p};stereo=1;sprop-stereo=1;maxaveragebitrate=128000`); }
async function offerTo(id) {
  if (!track) return;
  try { peers.get(id) && peers.get(id).close(); } catch { /* ignore */ }
  const pc = new RTCPeerConnection({ iceServers: await getIce() }); peers.set(id, pc);
  pc.addTrack(track, new MediaStream([track]));
  pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") { if (peers.get(id) === pc) peers.delete(id); } count(); };
  const off = await pc.createOffer(); off.sdp = hiFi(off.sdp);
  await pc.setLocalDescription(off); await iceDone(pc);
  port.postMessage({ t: "offer", to: id, sid, sdp: plainSdp(pc.localDescription) });
}
function onPort(e) {
  const m = e.data || {};
  if (m.t === "pong") lastPong = Date.now();
  else if (m.t === "join" && m.sid === sid) offerTo(m.from).catch(() => {});
  else if (m.t === "answer" && m.sid === sid) { const pc = peers.get(m.from); if (pc && pc.signalingState === "have-local-offer") pc.setRemoteDescription(m.sdp).catch(() => {}); }
  else if (m.t === "stop") stop(false);
}
async function start() {
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: "include", selfBrowserSurface: "exclude", surfaceSwitching: "include" });
  } catch { return show("ยกเลิกการเลือกแท็บ ลองใหม่ได้", "err"); }
  track = stream.getAudioTracks()[0];
  if (!track) { stream.getTracks().forEach((t) => t.stop()); stream = null; return show("ไม่มีเสียงมาด้วย · ตอนเลือกแท็บให้ติ๊ก 'แชร์เสียงของแท็บ' ด้วย", "err"); }
  track.onended = () => stop(true);
  stream.getVideoTracks().forEach((t) => (t.onended = () => stop(true)));
  meter();
  sid = Math.random().toString(36).slice(2, 10);
  port.postMessage({ t: "start", sid });
  ui();
}
function stop(tell = true) {
  if (tell) try { port && port.postMessage({ t: "stop" }); } catch { /* ignore */ }
  peers.forEach((pc) => { try { pc.close(); } catch { /* ignore */ } }); peers.clear();
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null; track = null; sid = null; $("lv").value = 0; ui();
}
// แถบระดับเสียง ให้เห็นว่ามีเสียงเข้ามาจริง
function meter() {
  try {
    const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(new MediaStream([track])).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const loop = () => { if (!track) { ac.close(); return; } an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2; $("lv").value = Math.min(1, Math.sqrt(s / buf.length) * 4); requestAnimationFrame(loop); };
    loop();
  } catch { /* ignore */ }
}
addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || !e.data.smPort || !e.ports[0]) return;
  try { port && port.close(); } catch { /* ignore */ }
  port = e.ports[0]; port.onmessage = onPort; port.start(); lastPong = Date.now();
  if (sid) port.postMessage({ t: "start", sid });   // เชื่อมใหม่ระหว่างถ่ายทอด
  ui();
});
setInterval(() => {
  if (!port) return;
  try { port.postMessage({ t: "ping" }); } catch { /* ignore */ }
  if (Date.now() - lastPong > 7000) { show("⚠️ หลุดจาก Owlbear · เปิดแผง Scene Music แล้วกด 📡 เริ่มถ่ายทอด อีกครั้ง", "err"); }
}, 2000);
$("go").addEventListener("click", start);
$("stop").addEventListener("click", () => stop(true));
addEventListener("beforeunload", () => stop(true));
try { opener && opener.postMessage({ smRelayReady: 1 }, location.origin); } catch { /* ignore */ }
setTimeout(() => { if (!port) show("เปิดหน้านี้จากปุ่ม 📡 ในแผง Scene Music ของ Owlbear", "err"); }, 6000);
