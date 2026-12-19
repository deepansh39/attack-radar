// Cloudflare Radar client + parsers. Parsers are pure functions of the JSON
// (tested directly against the saved fixtures); fetchRadar assembles the
// dashboard by calling all endpoints in parallel.
//
// Real response shapes (from test/fixtures):
//  - timeseries:        result.serie_0.timestamps[] + result.serie_0.values[]  (MIN0_MAX)
//  - managed rules:     result.serie_0.timestamps[] + result.serie_0.<Category>[]  (PERCENTAGE)
//  - countries:         result.top_0[] { origin/targetCountryAlpha2, ...Name, value, rank }  (PERCENTAGE)
//  - summary (inferred):result.summary_0 { name: "valueStr" }

import { enrichType } from './owasp.js';

const BASE = 'https://api.cloudflare.com/client/v4/radar/attacks';

const toNum = (v) => {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const unitLabel = (units) => {
  if (!Array.isArray(units) || !units.length) return null;
  return units[0]?.value || null;
};

const rangeLabel = (dateRange) => {
  if (!Array.isArray(dateRange) || !dateRange[0]) return null;
  return { start: dateRange[0].startTime || null, end: dateRange[0].endTime || null };
};

const metaFrom = (parsed) => ({
  normalization: parsed.normalization,
  unit: parsed.unit,
  lastUpdated: parsed.lastUpdated,
  dateRange: parsed.dateRange
});

export function isRadarOk(json) {
  return !!(json && json.success === true && Array.isArray(json.errors) && json.errors.length === 0);
}

// --- timeseries: serie_0.timestamps + serie_0.values ---
export function parseTimeseries(json) {
  const result = json?.result;
  const meta = result?.meta || {};
  const serie = result?.serie_0 || {};
  const ts = Array.isArray(serie.timestamps) ? serie.timestamps : [];
  const vals = Array.isArray(serie.values) ? serie.values : [];
  const points = [];
  for (let i = 0; i < ts.length; i++) {
    const v = toNum(vals[i]);
    if (ts[i] != null && v !== null) points.push({ t: ts[i], v });
  }
  return {
    points,
    normalization: meta.normalization || null,
    aggInterval: meta.aggInterval || null,
    lastUpdated: meta.lastUpdated || null,
    unit: unitLabel(meta.units),
    dateRange: rangeLabel(meta.dateRange)
  };
}

// --- managed rules: serie_0.timestamps + one array per category ---
export function parseManagedRules(json) {
  const result = json?.result;
  const meta = result?.meta || {};
  const serie = result?.serie_0 || {};
  const ts = Array.isArray(serie.timestamps) ? serie.timestamps : [];
  const categories = [];
  for (const name of Object.keys(serie)) {
    if (name === 'timestamps' || name === 'values') continue;
    const arr = serie[name];
    if (!Array.isArray(arr)) continue;
    const points = [];
    let sum = 0;
    let n = 0;
    for (let i = 0; i < ts.length; i++) {
      const v = toNum(arr[i]);
      if (ts[i] != null && v !== null) {
        points.push({ t: ts[i], v });
        sum += v;
        n += 1;
      }
    }
    const mean = n > 0 ? sum / n : null;
    const info = enrichType(name);
    categories.push({ name, points, mean, owasp: info.owasp, explanation: info.explanation });
  }
  categories.sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
  return {
    categories,
    normalization: meta.normalization || null,
    aggInterval: meta.aggInterval || null,
    lastUpdated: meta.lastUpdated || null,
    unit: unitLabel(meta.units),
    dateRange: rangeLabel(meta.dateRange)
  };
}

// L7 attack types: adapts to either the managed-rules timeseries shape
// (serie_0 + per-category arrays) or a flat summary_0, whichever the
// endpoint returns.
export function parseAttackTypes(json) {
  const result = json?.result;
  if (result?.serie_0 && Array.isArray(result.serie_0.timestamps)) {
    return parseManagedRules(json);
  }
  if (result?.summary_0) {
    const s = parseSummary(json);
    return {
      categories: s.items.map((it) => {
        const info = enrichType(it.name);
        return { name: it.name, points: [], mean: it.value, owasp: info.owasp, explanation: info.explanation };
      }),
      normalization: s.normalization,
      aggInterval: null,
      lastUpdated: s.lastUpdated,
      unit: s.unit,
      dateRange: null
    };
  }
  return { categories: [], normalization: null, aggInterval: null, lastUpdated: null, unit: null, dateRange: null };
}

// --- countries: top_0[] with origin/target fields ---
export function parseCountries(json, direction = 'target') {
  const result = json?.result;
  const meta = result?.meta || {};
  const top = Array.isArray(result?.top_0) ? result.top_0 : [];
  const codeKey = direction === 'origin' ? 'originCountryAlpha2' : 'targetCountryAlpha2';
  const nameKey = direction === 'origin' ? 'originCountryName' : 'targetCountryName';
  const countries = [];
  for (const row of top) {
    const code = row[codeKey];
    const value = toNum(row.value);
    if (code && value !== null) {
      countries.push({
        code,
        name: row[nameKey] || code,
        value,
        rank: Number.isFinite(row.rank) ? row.rank : null
      });
    }
  }
  countries.sort((a, b) => b.value - a.value);
  return {
    countries,
    direction,
    normalization: meta.normalization || null,
    unit: unitLabel(meta.units),
    lastUpdated: meta.lastUpdated || null,
    dateRange: rangeLabel(meta.dateRange)
  };
}

// --- summary: summary_0 { name: "valueStr" } (mitigation_product, l3 vector) ---
export function parseSummary(json) {
  const result = json?.result;
  const meta = result?.meta || {};
  const summary = result?.summary_0;
  const items = [];
  if (summary && typeof summary === 'object' && !Array.isArray(summary)) {
    for (const [name, raw] of Object.entries(summary)) {
      const value = toNum(raw);
      if (value !== null) items.push({ name, value });
    }
  }
  items.sort((a, b) => b.value - a.value);
  return {
    items,
    normalization: meta.normalization || null,
    lastUpdated: meta.lastUpdated || null,
    unit: unitLabel(meta.units)
  };
}

// Tail of the series + 1h change, for the banner/KPI ("activity up N% this hour").
export function recentActivity(parsed) {
  const pts = parsed?.points || [];
  if (!pts.length) return { latest: null, change1h: null, normalization: parsed?.normalization, unit: parsed?.unit };
  const latest = pts[pts.length - 1];
  const tLatest = Date.parse(latest.t);
  let prev = null;
  for (let i = pts.length - 2; i >= 0; i--) {
    if (tLatest - Date.parse(pts[i].t) >= 55 * 60 * 1000) { prev = pts[i]; break; }
  }
  const change1h = prev && prev.v ? ((latest.v - prev.v) / prev.v) * 100 : null;
  return { latest, change1h, normalization: parsed.normalization, unit: parsed.unit };
}

function latestLastUpdated(parsedList) {
  let best = null;
  for (const p of parsedList) {
    const lu = p?.lastUpdated;
    if (lu && (!best || lu > best)) best = lu;
  }
  return best;
}

async function fetchEndpoint(token, path) {
  const url = path.includes('://') ? path : `${BASE}/${path}`;
  const full = url.includes('format=json') ? url : `${url}${url.includes('?') ? '&' : '?'}format=json`;
  const res = await fetch(full, {
    headers: { Authorization: `Bearer ${token}` },
    cf: { cacheTtl: 300 }
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { ok: res.ok, status: res.status, json };
}

// Fetch every endpoint in parallel; a single failure leaves that field empty.
export async function fetchRadar(token) {
  const now = new Date();
  const end = now.toISOString();
  const start = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString();

  const endpoints = {
    l7Series:   'layer7/timeseries?dateRange=1d&aggInterval=1h',
    l7Target:   'layer7/top/locations/target?dateRange=1d&limit=100',
    l7Origin:   'layer7/top/locations/origin?dateRange=1d&limit=100',
    l7Rules:    'layer7/timeseries_groups/managed_rules?dateRange=1d',
    l7Mitig:    'layer7/summary/mitigation_product?dateRange=1d',
    l3Series:   'layer3/timeseries?dateRange=1d&aggInterval=1h',
    l3Target:   'layer3/top/locations/target?dateRange=1d&limit=100',
    l3Origin:   'layer3/top/locations/origin?dateRange=1d&limit=100',
    l3Vector:   'layer3/summary/vector?dateRange=1d',
    l7Target3h: `layer7/top/locations/target?dateStart=${start}&dateEnd=${end}&limit=100`,
    l3Target3h: `layer3/top/locations/target?dateStart=${start}&dateEnd=${end}&limit=100`
  };

  const entries = Object.entries(endpoints);
  const settled = await Promise.all(entries.map(async ([k, p]) => {
    try {
      return [k, await fetchEndpoint(token, p)];
    } catch {
      return [k, { ok: false, status: 0, json: null }];
    }
  }));
  const map = Object.fromEntries(settled);

  const l7Series = parseTimeseries(map.l7Series.json);
  const l7Target = parseCountries(map.l7Target.json, 'target');
  const l7Origin = parseCountries(map.l7Origin.json, 'origin');
  const l7Types = parseAttackTypes(map.l7Rules.json);
  const l7Mitig = parseSummary(map.l7Mitig.json);
  const l3Series = parseTimeseries(map.l3Series.json);
  const l3Target = parseCountries(map.l3Target.json, 'target');
  const l3Origin = parseCountries(map.l3Origin.json, 'origin');
  const l3Types = parseSummary(map.l3Vector.json);
  const l7Now3h = parseCountries(map.l7Target3h.json, 'target');
  const l3Now3h = parseCountries(map.l3Target3h.json, 'target');

  const updated = latestLastUpdated([l7Series, l7Target, l3Series, l3Target, l7Types]);

  return {
    updated,
    l7: {
      series: l7Series,
      countries: l7Target.countries,
      originCountries: l7Origin.countries,
      countryMeta: metaFrom(l7Target),
      recent: recentActivity(l7Series),
      types: l7Types,
      mitigation: l7Mitig
    },
    l3: {
      series: l3Series,
      countries: l3Target.countries,
      originCountries: l3Origin.countries,
      countryMeta: metaFrom(l3Target),
      recent: recentActivity(l3Series),
      types: l3Types
    },
    spikesNow: { l7: l7Now3h.countries, l3: l3Now3h.countries }
  };
}
