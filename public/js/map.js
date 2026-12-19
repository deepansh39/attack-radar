// Leaflet choropleth — no tile layer (zero third-party requests).
// Countries joined on GeoJSON ISO_A2_EH. Fill uses a sqrt scale of share/max.
import { $, escapeHtml, fmtPct, cssVar } from './ui.js';

const RAMP = [
  ['#102838', 0], ['#0b5f73', 0.25], ['#5ad8ec', 0.5], ['#ffb547', 0.75], ['#ff5468', 1]
];

let map;
let geoLayer;
let geojson = null;
let ready = false;
let selectCb = null;
let colors = {};   // code -> { value, name }
let maxVal = 1;
let pulseLayer;

export async function initMap(onSelect) {
  selectCb = onSelect;
  map = L.map('map', {
    center: [25, 12],
    zoom: 2,
    minZoom: 1,
    maxZoom: 6,
    worldCopyJump: true,
    attributionControl: false,
    zoomControl: true,
    preferCanvas: false
  });

  const res = await fetch('/vendor/data/countries.geojson');
  geojson = await res.json();

  geoLayer = L.geoJson(geojson, { style, onEachFeature }).addTo(map);
  ready = true;
  buildLegend();
  pulses();
}

// Ping markers on the five most targeted countries (placed on each country's largest landmass).
function pulses() {
  if (!ready) return;
  if (pulseLayer) pulseLayer.clearLayers(); else pulseLayer = L.layerGroup().addTo(map);
  const top = Object.entries(colors).sort((a, b) => b[1].value - a[1].value).slice(0, 5).map(([c]) => c);
  geoLayer.eachLayer((layer) => {
    const rank = top.indexOf(layer.feature.properties.ISO_A2_EH);
    if (rank < 0) return;
    const polys = layer.getLatLngs();
    const multi = Array.isArray(polys[0][0]);
    const ring = multi ? polys.reduce((a, b) => (b[0].length > a[0].length ? b : a))[0] : polys[0];
    L.marker(L.latLngBounds(ring).getCenter(), {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'fx-pulse' + (rank === 0 ? ' is-top' : ''), html: '<i></i><i></i>', iconSize: [0, 0] })
    }).addTo(pulseLayer);
  });
}

export function updateMap(countries) {
  colors = {};
  maxVal = 0;
  for (const c of countries || []) {
    if (!c || !c.code) continue;
    colors[c.code] = { value: Number(c.value) || 0, name: c.name || c.code };
    if (colors[c.code].value > maxVal) maxVal = colors[c.code].value;
  }
  if (maxVal <= 0) maxVal = 1;
  if (ready) { geoLayer.setStyle(style); pulses(); }
}

export function focusCountry(code) {
  if (!ready || !code) return;
  geoLayer.eachLayer((layer) => {
    if (layer.feature.properties.ISO_A2_EH === code) {
      try { map.fitBounds(layer.getBounds(), { maxZoom: 4, padding: [24, 24] }); } catch { /* skip */ }
    }
  });
}

export function countryName(code) {
  if (colors[code]) return colors[code].name;
  if (!geojson) return code;
  for (const f of geojson.features) {
    if (f.properties.ISO_A2_EH === code) return f.properties.NAME || code;
  }
  return code;
}

export function hasCountry(code) {
  return !!colors[code];
}

function valFor(code) {
  const c = colors[code];
  return c ? c.value : null;
}

function style(feature) {
  const code = feature.properties.ISO_A2_EH;
  const val = valFor(code);
  const has = val !== null && val > 0;
  const frac = has ? Math.sqrt(val / maxVal) : 0;
  return {
    fillColor: colorFor(frac),
    weight: 1,
    color: cssVar('--map-line') || '#2a3a52',
    fillOpacity: has ? 0.9 : 0.1,
    opacity: 0.6
  };
}

function onEachFeature(feature, layer) {
  const code = feature.properties.ISO_A2_EH;
  const name = feature.properties.NAME || code;
  layer.on({
    mouseover: (e) => { e.target.setStyle({ weight: 2, color: cssVar('--accent') || '#5ad8ec', dashArray: '' }); e.target.bringToFront(); },
    mouseout: (e) => { geoLayer.resetStyle(e.target); },
    click: () => { if (selectCb) selectCb(code, name); }
  });
  layer.bindTooltip(() => {
    const c = colors[code];
    const share = c ? fmtPct(c.value) : 'no data';
    return `<strong>${escapeHtml(name)}</strong><br>Share: ${escapeHtml(share)}`;
  }, { className: 'attack-tooltip', sticky: true });
}

function colorFor(frac) {
  const f = Math.max(0, Math.min(1, frac));
  for (let i = 1; i < RAMP.length; i++) {
    if (f <= RAMP[i][1]) {
      const [c0, p0] = RAMP[i - 1];
      const [c1, p1] = RAMP[i];
      const t = p1 === p0 ? 0 : (f - p0) / (p1 - p0);
      return mix(c0, c1, t);
    }
  }
  return RAMP[RAMP.length - 1][0];
}

function mix(a, b, t) {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function hexToRgb(h) {
  const s = h.replace('#', '');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildLegend() {
  const host = $('#map-legend');
  if (!host) return;
  host.replaceChildren();
  const stops = RAMP.map(([c, p]) => `${c} ${Math.round(p * 100)}%`).join(',');
  const lo = document.createElement('span');
  lo.textContent = 'Lower';
  const bar = document.createElement('span');
  bar.className = 'legend-bar';
  bar.style.background = `linear-gradient(90deg, ${stops})`; // CSSOM, CSP-safe
  const hi = document.createElement('span');
  hi.textContent = 'Higher';
  host.append(lo, bar, hi);
}