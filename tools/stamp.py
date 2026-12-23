# ใส่ ?v=<เวอร์ชัน> ให้ไฟล์ของส่วนเสริม กันเบราว์เซอร์/เครือข่ายมือถือใช้ไฟล์เก่าที่แคชไว้
# ใช้: python3 tools/stamp.py doors
import json, re, sys, pathlib
d = pathlib.Path(sys.argv[1]); m = json.loads((d / "manifest.json").read_text()); v = m["version"]
q = lambda s: re.sub(r"\?v=[0-9.]+", "", s) + f"?v={v}"
m["background_url"] = q(m["background_url"])
if "action" in m and "popover" in m["action"]: m["action"]["popover"] = q(m["action"]["popover"])
(d / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
for f in d.glob("*.html"):
    t = f.read_text()
    t = re.sub(r'(<script type="module" src="\./[\w-]+\.js)(\?v=[0-9.]+)?"', lambda mm: f'{mm.group(1)}?v={v}"', t)
    t = re.sub(r'(src="\./[\w-]+\.html\?embed=1)(&v=[0-9.]+)?"', lambda mm: f'{mm.group(1)}&v={v}"', t)
    f.write_text(t)
for f in d.glob("*.js"):
    t = f.read_text()
    t = re.sub(r'(from "\.\.?/[\w-]+\.js)(\?v=[0-9.]+)?"', lambda mm: f'{mm.group(1)}?v={v}"', t)
    t = re.sub(r'(url: "/doors/overlay\.html)(\?v=[0-9.]+)?"', lambda mm: f'{mm.group(1)}?v={v}"', t)
    t = re.sub(r'const VERSION = "[0-9.]+";', f'const VERSION = "{v}";', t)
    f.write_text(t)
print("stamped", d, v)
# ลิงก์ติดตั้งแบบสั้น: สำเนา manifest ไว้ที่ราก (path ใน manifest เป็นแบบ /โฟลเดอร์/... จึงใช้ได้เหมือนเดิม)
SHORT = {"lights": "light.json"}
if d.name in SHORT:
    (d.parent / SHORT[d.name]).write_text((d / "manifest.json").read_text())
    print("short link /" + SHORT[d.name])
