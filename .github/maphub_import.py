"""One-off import: fetch the MapHub map, write one GPX per route and fill walks.json."""
import json
import re
import unicodedata
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

MAP_ID = "169303"
GENERIC = {"hiking", "walking", "other"}

req = urllib.request.Request(
    f"https://maphub.net/json/map_load/{MAP_ID}",
    data=b"{}",
    headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
    method="POST",
)
data = json.load(urllib.request.urlopen(req, timeout=120))
features = data["geojson"]["features"]
print(f"MapHub returned {len(features)} features")


def slug(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-").lower()


gpx_dir = Path("gpx")
gpx_dir.mkdir(exist_ok=True)
walks_path = Path("walks.json")
walks = json.loads(walks_path.read_text() or "{}") if walks_path.exists() else {}

seen_coords = set()
used = set(p.name for p in gpx_dir.glob("*.gpx"))
written = 0

for f in features:
    geom = f.get("geometry") or {}
    if geom.get("type") != "LineString":
        print("Skipping non-line feature", f.get("id"))
        continue
    coords = geom["coordinates"]
    key = json.dumps(coords)
    p = f.get("properties") or {}
    title = (p.get("title") or "").strip() or f"Route {f.get('id')}"
    if key in seen_coords:
        print("Skipping duplicate track:", title)
        continue
    seen_coords.add(key)

    base = slug(title) or f"route-{f.get('id')}"
    name = base + ".gpx"
    if name in used:
        name = f"{base}-{f.get('id')}.gpx"
    used.add(name)

    kind = "hike" if (p.get("stroke") or "").lower() == "#cc1b15" else "walk"
    url = (p.get("url") or "").replace("://seanbreslin.net/", "://seanbreslin.jp/")
    desc = (p.get("description") or "").strip()
    if desc.lower() in GENERIC:
        desc = ""

    meta = [f"    <name>{escape(title)}</name>"]
    if desc:
        meta.append(f"    <desc>{escape(desc)}</desc>")
    if url:
        meta.append(f"    <link href={quoteattr(url)}><text>Blog post</text></link>")
    pts = "\n".join(f'      <trkpt lat="{c[1]}" lon="{c[0]}"/>' for c in coords)
    gpx = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<gpx version="1.1" creator="MapHub import" xmlns="http://www.topografix.com/GPX/1/1">\n'
        "  <metadata>\n" + "\n".join(meta) + "\n  </metadata>\n"
        f"  <trk>\n    <name>{escape(title)}</name>\n    <type>{kind}</type>\n    <trkseg>\n"
        f"{pts}\n    </trkseg>\n  </trk>\n</gpx>\n"
    )
    (gpx_dir / name).write_text(gpx, encoding="utf-8")

    entry = {"title": title, "type": kind}
    if desc:
        entry["description"] = desc
    if url:
        entry["url"] = url
    walks[name] = entry
    written += 1

walks_path.write_text(json.dumps(walks, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Wrote {written} GPX files and updated walks.json")
