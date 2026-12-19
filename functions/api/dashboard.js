// GET /api/dashboard — single aggregated attack snapshot.
// GET only (405 otherwise). Ignores the query string and uses a fixed cache
// key to prevent cache poisoning / cache-busting. Caches 5 minutes.
import { fetchRadar } from '../_lib/radar.js';
import { computeSpikes } from '../_lib/spikes.js';
import { loadHistory, saveHistory, shouldAppend, buildSnapshot, trimHistory } from '../_lib/history.js';
import { jsonResponse, errorResponse, methodNotAllowed } from '../_lib/security.js';

const CACHE_KEY = 'https://cache.local/attack-radar:dashboard:v1';
const CACHE_TTL = 300;

export async function onRequestGet(context) {
  const { env, caches, waitUntil } = context;
  const cache = caches?.default;
  const cacheReq = new Request(CACHE_KEY, { method: 'GET' });

  if (cache) {
    try {
      const cached = await cache.match(cacheReq);
      if (cached) return cached;
    } catch {
      /* cache read failed — fall through to a fresh fetch */
    }
  }

  const token = env?.RADAR_TOKEN;
  if (!token) return errorResponse(500, 'Dashboard is not configured.');

  let radar;
  try {
    radar = await fetchRadar(token);
  } catch {
    return errorResponse(502, 'Failed to reach the attack data provider.');
  }

  let history = [];
  try {
    history = await loadHistory(env?.HISTORY);
  } catch {
    history = [];
  }

  const spikes = computeSpikes(history, radar.spikesNow);

  // Lazily append one hourly snapshot.
  if (shouldAppend(history)) {
    const next = trimHistory([...history, buildSnapshot(radar)]);
    history = next;
    if (env?.HISTORY) waitUntil?.(saveHistory(env.HISTORY, next));
  }

  const body = {
    updated: radar.updated,
    l7: radar.l7,
    l3: radar.l3,
    spikes,
    history
  };

  const res = jsonResponse(body, { maxAge: CACHE_TTL });
  if (cache) waitUntil?.(cache.put(cacheReq, res.clone()));
  return res;
}

export async function onRequestPost() { return methodNotAllowed(); }
export async function onRequestPut() { return methodNotAllowed(); }
export async function onRequestPatch() { return methodNotAllowed(); }
export async function onRequestDelete() { return methodNotAllowed(); }
