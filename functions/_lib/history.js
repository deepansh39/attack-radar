// KV-backed hourly history. One snapshot per hour, last 168 kept.
// Snapshots store the top 25 country shares per layer — enough for the
// spike baseline and the 24h/3d/7d history chart, small enough for KV.

const KEY = 'hist';
const MAX = 168;
const HOUR_MS = 60 * 60 * 1000;

export async function loadHistory(kv) {
  if (!kv) return [];
  try {
    const raw = await kv.get(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function saveHistory(kv, list) {
  if (!kv) return;
  await kv.put(KEY, JSON.stringify(trimHistory(list)));
}

export function trimHistory(list, max = MAX) {
  if (!Array.isArray(list)) return [];
  if (list.length <= max) return list;
  return list.slice(list.length - max);
}

// Append lazily: only when the newest snapshot is at least ~55 minutes old.
export function shouldAppend(history, now = Date.now()) {
  if (!history.length) return true;
  const last = history[history.length - 1];
  const lastTs = typeof last.ts === 'number' ? last.ts : Date.parse(last.ts);
  if (!Number.isFinite(lastTs)) return true;
  return now - lastTs >= 55 * 60 * 1000;
}

export function buildSnapshot(radar, now = Date.now()) {
  const top = (countries, n) =>
    (Array.isArray(countries) ? countries : []).slice(0, n).map((c) => ({ code: c.code, name: c.name, value: c.value }));
  return {
    ts: now,
    l7: top(radar?.l7?.countries, 25),
    l3: top(radar?.l3?.countries, 25)
  };
}

export const HISTORY_KEY = KEY;
export const HISTORY_MAX = MAX;
export const HOUR_INTERVAL_MS = HOUR_MS;
