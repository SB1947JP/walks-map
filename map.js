// Shared map code for every map in this repo. Each map page sets window.MAP_CONFIG first:
//   title     – heading in the corner box
//   metaFile  – the JSON file with names, links and colours (next to the page)
//   kinds     – route types, each { id, label, colour, shades?: { light, dark } }
//   default   – the kind used when neither the JSON nor the GPX file says
// Data paths are relative to the page, so each map keeps its own gpx/ folder and JSON file.
(function () {
const CFG = window.MAP_CONFIG;
const BASE = document.currentScript.src; // shared files (like edo/) are found next to map.js
const KINDS = Object.fromEntries(CFG.kinds.map(k => [k.id, k]));
const loaded = [];

// Default view (Chubu) until routes are loaded.
const map = L.map("map", { zoomControl: true }).setView([35.4, 137.3], 8);

const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const GSI_ATTR = '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>';
const gsi = (name, ext, maxZoom) => L.tileLayer(`https://cyberjapandata.gsi.go.jp/xyz/${name}/{z}/{x}/{y}.${ext}`, { maxZoom, attribution: GSI_ATTR });
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
const ESRI_ATTR = 'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';

const OFM_ATTR = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Data from ' + OSM_ATTR;
const baseMaps = {
  // Pale and quiet, drawn live in the browser so place names stay sharp on any screen.
  "Simple": L.maplibreGL({ style: "https://tiles.openfreemap.org/styles/positron", attribution: OFM_ATTR }),
  "Simple (classic)": L.layerGroup([
    L.tileLayer(ESRI + "World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, attribution: ESRI_ATTR }),
    L.tileLayer(ESRI + "World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16 })
  ]),
  "Street": L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: OSM_ATTR }),
  "Topographic": L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxZoom: 17,
    attribution: 'Map data ' + OSM_ATTR + ', SRTM | Style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
  }),
  "GSI 地理院 Standard": gsi("std", "png", 18),
  "GSI 地理院 Pale": gsi("pale", "png", 18),
  "GSI 地理院 Aerial photo": gsi("seamlessphoto", "jpg", 18)
};

// Remember each visitor's choices (falls back quietly if storage is blocked).
const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
};
(baseMaps[store.get("walks-map-style-v2")] || baseMaps["Simple"]).addTo(map);
map.on("baselayerchange", e => store.set("walks-map-style-v2", e.name));

// Railways and stations as a see-through layer that works on top of any map style.
const overlays = {
  "Railways & stations": L.tileLayer("https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png", {
    maxZoom: 19, subdomains: "abc", opacity: 0.7, className: "rail-tiles",
    attribution: 'Railways &copy; <a href="https://www.openrailwaymap.org/">OpenRailwayMap</a> (CC-BY-SA)'
  })
};
// Edo-period highways and post towns, adapted from chizutodesign's Edo-Era Journey Planner.
// Drawn in its own pane underneath the routes, and only downloaded when switched on.
const EDO_NAME = "Edo highways (江戸街道)";
const EDO_ATTR = 'Edo highways: <a href="https://maps.chizutodesign.com/edo-routing/" target="_blank">chizutodesign</a> ' +
  '(<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank">CC BY-SA 4.0</a>), from 『江戸主要街道データセット』『江戸宿場データセット』 ' +
  '(<a href="https://codh.rois.ac.jp/historical-gis/edo-road/" target="_blank">ROIS-DS CODH</a>, CC BY 4.0)';
map.createPane("edo").style.zIndex = 350;
const edoRenderer = L.canvas({ pane: "edo", padding: 0.5 });
const edoMinor = L.layerGroup();
const edo = L.layerGroup();
overlays[EDO_NAME] = edo;
let edoLoaded = false;
const shortName = s => String(s || "").replace(/-(j[oō]ka|shuku|juku|j[oō]seki|j[oō]shi|machi)$/i, "");
async function loadEdo() {
  if (edoLoaded) return;
  edoLoaded = true;
  try {
    const [roads, stations] = await Promise.all(["edo/roads.geojson", "edo/stations.geojson"].map(f => fetch(new URL(f, BASE)).then(r => r.json())));
    L.geoJSON(roads, {
      renderer: edoRenderer, interactive: false,
      style: f => f.properties.kind === "road"
        ? { color: "#5b7392", weight: 3, opacity: 0.9 }
        : { color: "#5b7392", weight: 2, opacity: 0.9, dashArray: "4 6" }
    }).addTo(edo);
    for (const f of stations.features) {
      const p = f.properties, [lon, lat] = f.geometry.coordinates;
      const m = L.circleMarker([lat, lon], {
        pane: "edo", renderer: edoRenderer, radius: p.major ? 5 : 3,
        color: "#1c3a5e", weight: p.major ? 2 : 1.4, fillColor: "#fff", fillOpacity: 1
      });
      if (p.major) m.bindTooltip(`${esc(shortName(p.romaji) || p.name)} <span lang="ja">${esc(p.name)}</span>`, { permanent: true, direction: "right", offset: [6, 0], className: "edo-label" }).addTo(edo);
      else m.bindTooltip(`${esc(p.romaji)} <span lang="ja">${esc(p.name)}</span>`, { direction: "top", offset: [0, -4] }).addTo(edoMinor);
    }
    edoZoom();
  } catch (err) { edoLoaded = false; console.warn("Edo layer failed to load", err); }
}
// Major-town labels from zoom 7, small post towns from zoom 9, so the overview stays clean.
function edoZoom() {
  const z = map.getZoom();
  map.getContainer().classList.toggle("hide-edo-labels", z < 7);
  if (map.hasLayer(edo) && z >= 9) edoMinor.addTo(map); else map.removeLayer(edoMinor);
}
map.on("zoomend", edoZoom);

const overlayKey = name => name === EDO_NAME ? "walks-map-edo" : "walks-map-rail";
map.on("overlayadd", e => {
  store.set(overlayKey(e.name), "1");
  if (e.name === EDO_NAME) { map.attributionControl.addAttribution(EDO_ATTR); loadEdo().then(edoZoom); }
});
map.on("overlayremove", e => {
  store.set(overlayKey(e.name), "0");
  if (e.name === EDO_NAME) { map.attributionControl.removeAttribution(EDO_ATTR); map.removeLayer(edoMinor); }
});
if (store.get("walks-map-rail") === "1") overlays["Railways & stations"].addTo(map);

L.control.layers(baseMaps, overlays, { position: "topright" }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);
// Switch the Edo layer back on for visitors who left it on (after the control exists, so the tick box matches).
if (store.get("walks-map-edo") === "1") edo.addTo(map);

// Corner box: title, a tick box per kind, totals. On narrow screens it folds away behind a "Key" button.
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const panel = document.createElement("div");
panel.className = "panel";
panel.innerHTML = `<button type="button" class="panel-toggle" aria-expanded="false" aria-controls="panel-body">Key</button>` +
  `<div class="panel-body" id="panel-body"><h1>${esc(CFG.title)}</h1>` + CFG.kinds.map(k => {
  const bg = k.shades ? `linear-gradient(90deg,${k.shades.dark} 50%,${k.shades.light} 50%)` : k.colour;
  return `<label><input type="checkbox" data-kind="${k.id}" checked><span class="swatch" style="background:${bg}"></span>${esc(k.label)} <span data-count="${k.id}"></span></label>`;
}).join("") + `<div class="totals" id="totals"></div></div><div class="msg" id="msg"></div>`;
document.body.appendChild(panel);

const toggle = panel.querySelector(".panel-toggle");
const openPanel = open => { panel.classList.toggle("open", open); toggle.setAttribute("aria-expanded", open); };
toggle.addEventListener("click", () => openPanel(!panel.classList.contains("open")));
map.on("click", () => openPanel(false)); // tapping the map closes it again

const groups = {}, stats = {};
for (const k of CFG.kinds) { groups[k.id] = L.featureGroup().addTo(map); stats[k.id] = { n: 0, km: 0 }; }
panel.querySelectorAll("[data-kind]").forEach(cb => cb.addEventListener("change", () => {
  const g = groups[cb.dataset.kind];
  cb.checked ? g.addTo(map) : map.removeLayer(g);
}));

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) return fallback;
    return await r.json();
  } catch (e) { return fallback; }
}

function kindFrom(...texts) {
  const t = texts.filter(Boolean).join(" ").toLowerCase();
  for (const k of CFG.kinds) if (t.split(/\s+/).includes(k.id)) return k.id;
  if (/hik/.test(t) && KINDS.hike) return "hike";
  if (/walk/.test(t) && KINDS.walk) return "walk";
  if (/(ride|cycl|bik)/.test(t) && KINDS.ride) return "ride";
  return "";
}

// Read one GPX file: tracks (and routes) into lines, plus any metadata in the file.
function parseGPX(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const first = (el, tag) => el && el.getElementsByTagName(tag)[0];
  const txt = (el, tag) => { const n = first(el, tag); return n ? n.textContent.trim() : ""; };
  const meta = first(doc, "metadata");
  const trk = first(doc, "trk") || first(doc, "rte");

  const segments = [];
  const collect = nodes => Array.from(nodes).map(p => {
    const e = first(p, "ele");
    return { lat: +p.getAttribute("lat"), lon: +p.getAttribute("lon"), ele: e ? +e.textContent : null, time: txt(p, "time") };
  }).filter(p => isFinite(p.lat) && isFinite(p.lon));
  for (const seg of doc.getElementsByTagName("trkseg")) segments.push(collect(seg.getElementsByTagName("trkpt")));
  for (const rte of doc.getElementsByTagName("rte")) segments.push(collect(rte.getElementsByTagName("rtept")));

  const link = first(meta, "link") || first(trk, "link");
  const firstTime = segments.flat().find(p => p.time)?.time || txt(meta, "time");
  return {
    segments: segments.filter(s => s.length > 1),
    title: txt(meta, "name") || txt(trk, "name"),
    description: txt(meta, "desc") || txt(trk, "desc"),
    url: link ? link.getAttribute("href") : "",
    date: firstTime ? firstTime.slice(0, 10) : "",
    type: kindFrom(txt(trk, "type"), txt(meta, "keywords"))
  };
}

function distanceKm(seg) {
  let m = 0;
  for (let i = 1; i < seg.length; i++) m += L.latLng(seg[i - 1].lat, seg[i - 1].lon).distanceTo(L.latLng(seg[i].lat, seg[i].lon));
  return m / 1000;
}

// Elevation gain, ignoring small GPS wobbles (counts climbs only once they pass 5 m).
function gainM(seg) {
  const e = seg.map(p => p.ele).filter(v => v !== null && isFinite(v));
  if (e.length < 2) return null;
  let gain = 0, base = e[0];
  for (const v of e) {
    if (v - base >= 5) { gain += v - base; base = v; }
    else if (v < base) base = v;
  }
  return Math.round(gain);
}

function popupHTML(w) {
  const bits = [KINDS[w.type].label.replace(/s$/, "")];
  if (w.region) bits.push(w.region);
  if (w.date) bits.push(w.date);
  if (w.km) bits.push(w.km.toFixed(1) + " km");
  if (w.gain) bits.push("↑ " + w.gain + " m");
  return `<div class="pop">
    ${w._img ? `<div class="pop-img">${w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">` : ""}<img src="${esc(w._img)}" alt="">${w.url ? "</a>" : ""}</div>`
      : (w._img === undefined && (w.url || w.image) ? '<div class="pop-img"></div>' : "")}
    <h2>${esc(w.title)}</h2>
    <div class="meta">${esc(bits.join(" · "))}</div>
    ${w.description ? `<p>${esc(w.description)}</p>` : ""}
    ${w.url ? `<p><a href="${esc(w.url)}" target="_blank" rel="noopener">Read the post →</a></p>` : ""}
  </div>`;
}

// The post's featured image, fetched from WordPress when a popup first opens (cached after that).
// An "image" in the JSON file overrides it. No post or no image: the popup just shows text.
const POPUP_OPTS = { minWidth: 260, maxWidth: 280 };
const imgCache = new Map();
function featuredImage(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  const job = (async () => {
    try {
      const u = new URL(url);
      const slug = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
      if (!slug) return null;
      const r = await fetch(`https://public-api.wordpress.com/wp/v2/sites/${u.hostname}/posts?slug=${encodeURIComponent(slug)}&_fields=jetpack_featured_media_url`);
      if (!r.ok) return null;
      const src = (await r.json())[0]?.jetpack_featured_media_url;
      return src ? src.split("?")[0] + "?w=640&ssl=1" : null;
    } catch (e) { return null; }
  })();
  imgCache.set(url, job);
  return job;
}
// The image goes into the popup's own content (w._img), so it survives the popup redrawing itself.
// w._img: undefined = not looked up yet, null = none, string = image address.
async function fillImage(popup, w) {
  if (w._img !== undefined || w._loading) return;
  w._loading = true;
  const src = w.image || (w.url ? await featuredImage(w.url) : null);
  w._loading = false;
  w._img = src || null;
  popup.setContent(popupHTML(w));
  const img = popup.getElement()?.querySelector(".pop-img img");
  if (img) img.addEventListener("error", () => { w._img = null; popup.setContent(popupHTML(w)); }, { once: true });
}
const withImage = (layer, w) => layer.bindPopup(popupHTML(w), POPUP_OPTS).on("popupopen", e => fillImage(e.popup, w));

const resolveKind =(...c) => { for (const x of c) { const k = String(x || "").toLowerCase(); if (KINDS[k]) return k; } return CFG.default; };

async function loadTrack(file, extra) {
  const r = await fetch("gpx/" + encodeURIComponent(file));
  if (!r.ok) throw new Error(file + ": " + r.status);
  const g = parseGPX(await r.text());
  if (!g.segments.length) throw new Error(file + ": no track points");

  const w = {
    title: extra.title || g.title || file.replace(/\.gpx$/i, ""),
    description: extra.description ?? g.description,
    url: extra.url ?? g.url,
    date: extra.date || g.date,
    region: extra.region,
    image: extra.image,
    type: resolveKind(extra.type, g.type),
    km: g.segments.reduce((a, s) => a + distanceKm(s), 0),
    gain: (() => { const v = g.segments.map(gainM).filter(x => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; })()
  };

  const colour = extra.colour || KINDS[w.type].colour;
  const coords = g.segments.map(s => s.map(p => [p.lat, p.lon]));
  const line = L.polyline(coords, { color: colour, weight: 4, opacity: 0.85 });
  // Wider invisible line underneath so routes are easy to tap on a phone.
  const hit = L.polyline(coords, { color: colour, weight: 16, opacity: 0 });
  const layer = withImage(L.featureGroup([hit, line]), w);
  layer.on("mouseover", () => line.setStyle({ weight: 7, opacity: 1 }));
  layer.on("mouseout", () => line.setStyle({ weight: 4, opacity: 0.85 }));
  layer.addTo(groups[w.type]);

  const ends = g.segments.flatMap(s => [s[0], s[s.length - 1]]).map(p => L.latLng(p.lat, p.lon));
  loaded.push({ w, line, extra, ends });
  stats[w.type].n++;
  stats[w.type].km += w.km;
}

// A route with no GPX file yet: a pin at its lat/lon.
function addPin(key, extra) {
  const w = { title: extra.title || key, description: extra.description, url: extra.url, date: extra.date, region: extra.region, image: extra.image, type: resolveKind(extra.type) };
  const colour = extra.colour || KINDS[w.type].colour;
  withImage(L.circleMarker([extra.lat, extra.lon], { radius: 7, color: "#fff", weight: 2, fillColor: colour, fillOpacity: 0.95 }), w)
    .addTo(groups[w.type]);
  stats[w.type].n++;
}

// Kinds with two shades alternate: an explicit "colour" or "shade" wins; otherwise a route
// takes the shade its touching neighbours use least, so joined-up sections alternate.
function alternateShades() {
  for (const k of CFG.kinds.filter(k => k.shades)) {
    const items = loaded.filter(x => x.w.type === k.id);
    for (const x of items) {
      if (x.extra.colour) x.colour = x.extra.colour;
      else if (k.shades[x.extra.shade]) { x.shade = x.extra.shade; x.colour = k.shades[x.shade]; }
    }
    const touching = (a, b) => a.ends.some(p => b.ends.some(q => p.distanceTo(q) < 1000));
    const auto = items.filter(x => !x.colour).sort((a, b) => (a.w.date || "").localeCompare(b.w.date || "") || a.w.title.localeCompare(b.w.title));
    let toggle = "dark";
    for (const x of auto) {
      const near = items.filter(y => y !== x && y.shade && touching(x, y));
      const lights = near.filter(y => y.shade === "light").length;
      const darks = near.length - lights;
      if (near.length) x.shade = lights < darks ? "light" : (darks < lights ? "dark" : (near[near.length - 1].shade === "light" ? "dark" : "light"));
      else { x.shade = toggle; toggle = toggle === "dark" ? "light" : "dark"; }
      x.colour = k.shades[x.shade];
    }
    for (const x of items) x.line.setStyle({ color: x.colour });
  }
}

function updatePanel() {
  for (const k of CFG.kinds) panel.querySelector(`[data-count="${k.id}"]`).textContent = stats[k.id].n ? `(${stats[k.id].n})` : "";
  const km = Object.values(stats).reduce((a, s) => a + s.km, 0);
  document.getElementById("totals").textContent = km ? `${Math.round(km).toLocaleString()} km in total` : "";
}

(async function init() {
  // A changing query string skips the 10-minute cache, so newly added routes and links show at once.
  const fresh = "?t=" + Date.now();
  const files = (await getJSON("gpx/index.json" + fresh, null)) || [];
  const extras = await getJSON(CFG.metaFile + fresh, {});
  const msg = document.getElementById("msg");
  const pins = Object.entries(extras).filter(([k, v]) => !files.includes(k) && isFinite(v.lat) && isFinite(v.lon));
  if (!files.length && !pins.length) { msg.textContent = "No routes added yet."; return; }

  const results = await Promise.allSettled(files.map(f => loadTrack(f, extras[f] || {})));
  const failed = results.filter(r => r.status === "rejected");
  failed.forEach(r => console.warn(r.reason));
  if (failed.length) msg.textContent = `${failed.length} file(s) couldn't be read.`;
  for (const [k, v] of pins) addPin(k, v);

  alternateShades();
  updatePanel();
  fitAll();
})();

// Show every route. When embedded in a page, the frame can still be settling its size when
// the map starts, so redraw and re-centre whenever the size changes, until the visitor moves the map.
function fitAll() {
  const all = L.featureGroup(Object.values(groups));
  if (all.getBounds().isValid()) map.fitBounds(all.getBounds(), { padding: [20, 20], animate: false });
}
let visitorMoved = false;
["mousedown", "touchstart", "wheel", "keydown"].forEach(ev => map.getContainer().addEventListener(ev, () => { visitorMoved = true; }, { passive: true }));
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    const el = map.getContainer();
    if (!el.clientWidth || !el.clientHeight) return;
    map.invalidateSize({ animate: false });
    if (!visitorMoved) fitAll();
  }).observe(map.getContainer());
}
})();
