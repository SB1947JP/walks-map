"""One-off import: Edo highways and post towns from chizutodesign's Edo-Era Journey Planner.

Source: https://maps.chizutodesign.com/edo-routing/ (CC BY-SA 4.0), built on ROIS-DS CODH
datasets (CC BY 4.0). Writes edo/roads.geojson and edo/stations.geojson.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

URL = "https://maps.chizutodesign.com/edo-routing/"
# Identify the importer honestly; if the site turns automated requests away, we stop.
UA = "walks-map Edo import (+https://github.com/SB1947JP/walks-map)"


def fail(msg):
    # ::error:: lines show as public annotations on the run page.
    print(f"::error::{msg}")
    sys.exit(1)


def fetch():
    try:
        req = urllib.request.Request(URL, headers={"User-Agent": UA})
        return urllib.request.urlopen(req, timeout=120).read().decode("utf-8")
    except urllib.error.HTTPError as e:
        fail(f"Download refused: HTTP {e.code} {e.reason}")
    except Exception as e:
        fail(f"Download failed: {e}")


html = fetch()
print(f"downloaded {len(html)} characters")


def grab(name):
    m = re.search(r"\bconst " + name + r"\s*=", html)
    if not m:
        fail(f"Could not find const {name} in page ({len(html)} chars)")
    start = m.end()
    end = html.find("\nconst ", start)
    end2 = html.find("</script>", start)
    end = min(e for e in (end, end2) if e != -1)
    try:
        return json.loads(html[start:end].strip().rstrip(";"))
    except Exception as e:
        fail(f"Could not parse {name}: {e}; ends with {html[end - 80:end]!r}")


RL, N, E = grab("RL"), grab("N"), grab("E")
print(f"lines {len(RL)}, towns {len(N)}, sections {len(E)}")

# The towns chizutodesign shows as major (name, province), copied from their map.
MAJOR = {
    ("箱館", "蝦夷地"), ("松前城下", "蝦夷地"), ("弘前城下", "陸奥国"), ("盛岡城下", "陸中国"),
    ("久保田城跡", "出羽国"), ("若松城下", "陸奥国"), ("山形城下", "出羽国"), ("高田城下", "越後国"),
    ("村上", "越後国"), ("善光寺町", "信濃国"), ("水戸城跡", "常陸国"), ("甲府城下", "甲斐国"),
    ("名古屋城下", "尾張国"), ("下諏訪宿", "信濃国"), ("伊勢神宮内宮", "伊勢国"), ("津", "伊勢国"),
    ("福井", "越前国"), ("金沢", "加賀国"), ("京", ""), ("大坂", "摂津国"), ("和歌山城下", "紀伊国"),
    ("徳島", "阿波国"), ("松山", "伊予国"), ("高松", "讃岐国"), ("高知", "土佐国"), ("姫路", "播磨国"),
    ("岡山城下", "備前国"), ("広島城下", "安芸国"), ("鳥取城下", ""), ("松江城下", ""), ("小倉", "豊前国"),
    ("府内", "豊後国"), ("長崎", "肥前国"), ("佐賀", "肥前国"), ("熊本城下", "肥後国"), ("鹿児島城", "薩摩国"),
    ("仙台", "陸前国"), ("日光山", "下野国"), ("成田山", "下総国"), ("小田原", "相模国"), ("駿府", "駿河国"),
    ("江戸", "武蔵国"), ("宇都宮宿", "下野国"), ("高崎宿", "上野国"), ("白河宿", "磐城国"), ("三厩宿", "陸奥国"),
}

roads = []
for e in E:
    a, b, km, road = e[0], e[1], e[2], e[3]
    geom = e[4] if len(e) > 4 else None
    sea = len(e) > 5 and bool(e[5])
    # Same rule as chizutodesign's map: a section either lists its own coordinates,
    # or points into a road line as [line, from, to].
    if isinstance(geom, list) and geom and isinstance(geom[0], list):
        coords = geom
        kind = "sea" if sea else "road"
    elif isinstance(geom, list) and len(geom) == 3:
        li, i0, i1 = geom
        coords = RL[li][min(i0, i1): max(i0, i1) + 1]
        kind = "sea" if sea else "road"
    else:
        coords = [[N[a][4], N[a][5]], [N[b][4], N[b][5]]]
        kind = "sea" if sea else "gap"
    if len(coords) < 2:
        continue
    roads.append({"type": "Feature", "properties": {"road": road, "kind": kind, "km": km},
                  "geometry": {"type": "LineString", "coordinates": coords}})

stations = []
for n in N:
    name, yomi, kuni, pref, lon, lat, typ = n[:7]
    romaji = n[7] if len(n) > 7 else ""
    stations.append({"type": "Feature",
                     "properties": {"name": name, "romaji": romaji, "province": kuni,
                                    "major": (name, kuni) in MAJOR or typ == 5},
                     "geometry": {"type": "Point", "coordinates": [lon, lat]}})

out = Path("edo")
out.mkdir(exist_ok=True)
sep = (",", ":")
(out / "roads.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": roads}, ensure_ascii=False, separators=sep), encoding="utf-8")
(out / "stations.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": stations}, ensure_ascii=False, separators=sep), encoding="utf-8")
print(f"roads {len(roads)} ({sum(r['properties']['kind'] != 'road' for r in roads)} sea/gap), "
      f"stations {len(stations)} ({sum(s['properties']['major'] for s in stations)} major)")
