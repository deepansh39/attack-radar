// Spike detection: compare a country's attack share over the last 3 hours
// ("now") against the mean of its share across the previous hourly snapshots
// ("base"). Flag when share >= minShare (1%) and the increase >= minPct (50%).

const round = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);

export function computeSpikes(history, nowShares, opts = {}) {
  const minShare = opts.minShare ?? 1;
  const minPct = opts.minPct ?? 50;
  const baseCount = opts.baseCount ?? 6;
  const out = [];

  for (const layer of ['l7', 'l3']) {
    const now = nowShares?.[layer] || [];
    if (!Array.isArray(now)) continue;

    // Baseline = up to the last `baseCount` hourly snapshots before now.
    const snaps = history
      .filter((h) => h && Array.isArray(h[layer]))
      .slice(-baseCount);
    if (snaps.length < 2) continue; // not enough baseline yet

    for (const c of now) {
      const nowVal = Number(c.value);
      if (!Number.isFinite(nowVal) || nowVal < minShare) continue;

      let sum = 0;
      let n = 0;
      for (const s of snaps) {
        const found = s[layer].find((x) => x.code === c.code);
        sum += found && Number.isFinite(found.value) ? found.value : 0;
        n += 1;
      }
      const base = n ? sum / n : 0;

      let pct;
      if (base > 0) {
        pct = ((nowVal - base) / base) * 100;
        if (pct < minPct) continue;
      } else {
        // Was absent/zero before and is now meaningful — a "new" spike.
        pct = null;
      }

      out.push({
        layer,
        code: c.code,
        name: c.name || c.code,
        now: round(nowVal),
        base: round(base),
        pct
      });
    }
  }

  // Newly-seen spikes (pct === null) rank first, then by percentage increase.
  out.sort((a, b) => {
    if (a.pct === null && b.pct === null) return b.now - a.now;
    if (a.pct === null) return -1;
    if (b.pct === null) return 1;
    return b.pct - a.pct;
  });
  return out.slice(0, 10);
}
