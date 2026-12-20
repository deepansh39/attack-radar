# Attack Radar

> Live, global attack intelligence on a page — web (Layer 7) and network DDoS (Layer 3) attacks by country and attack type, powered by the Cloudflare Radar API.

[![CI](https://github.com/deepansh39/attack-radar/actions/workflows/ci.yml/badge.svg)](https://github.com/deepansh39/attack-radar/actions/workflows/ci.yml)
[![CodeQL](https://github.com/deepansh39/attack-radar/actions/workflows/codeql.yml/badge.svg)](https://github.com/deepansh39/attack-radar/actions/workflows/codeql.yml)
[![gitleaks](https://github.com/deepansh39/attack-radar/actions/workflows/gitleaks.yml/badge.svg)](https://github.com/deepansh39/attack-radar/actions/workflows/gitleaks.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Live demo:** **https://attack-radar.pages.dev**

![Attack Radar dashboard](docs/images/dashboard-dark.webp)

## What it does

Attack Radar turns Cloudflare Radar's free attack feeds into a single, self-hosted
dashboard you can actually read:

- **World choropleth** shaded by each country's share of attack activity (sqrt
  scale), target or origin perspective, click for detail.
- **24-hour activity trend** and a **history chart** (24h / 3 days / 7 days) from
  stored snapshots.
- **Attack-type breakdown** — L7 managed-rule categories (SQLi, XSS, command
  injection…) mapped to the **OWASP Top 10 (2021)**, and L3 vectors (SYN/UDP
  flood…). Click a type for a plain-English explanation.
- **Spike detection** — countries whose share jumped ≥50% above their recent
  baseline, updated every 5 minutes.
- **Shareable views** (layer, country, range in the URL), **CSV + PNG export**,
  dark/light themes, auto-refresh with countdown and pause, full keyboard access,
  a data-table alternative to the map, and responsive down to 360px.

Values are **shares of observed activity** (Cloudflare Radar returns percentages
and normalised scores), not absolute attack counts — the UI labels them honestly.

## Architecture

Static frontend (`/public`, plain JS, no build step) + one Cloudflare Pages
Function (`/functions/api/dashboard.js`) that proxies the Radar API. KV stores
hourly history. Every library, font, and the GeoJSON are self-hosted under
`/public/vendor`, so the browser makes **zero third-party requests** and CSP can
be `default-src 'self'`.

```mermaid
flowchart LR
  B[Browser /public] -- GET /api/dashboard --> F[Pages Function]
  F -- Bearer token, server-only --> R[(Cloudflare Radar API)]
  F -- read/write hourly snapshots --> KV[(KV: HISTORY)]
  R --> F
  F -- JSON + security headers --> B
  B -- escape + render --> U[Map · Charts · Table]
```

## Radar API endpoints used

All under `https://api.cloudflare.com/client/v4/radar/attacks`, `format=json`,
`dateRange=1d`:

| Endpoint | Purpose | Verified shape |
|---|---|---|
| `layer7/timeseries` | L7 24h activity (MIN0_MAX) | `result.serie_0.timestamps/values` |
| `layer7/top/locations/target` | L7 targeted countries (%) | `result.top_0[]` |
| `layer7/top/locations/origin` | L7 origin countries (%) | `result.top_0[]` |
| `layer7/timeseries_groups/managed_rules` | L7 attack categories (%) | `result.serie_0` per-category arrays |
| `layer7/summary/mitigation_product` | L7 mitigation products | `result.summary_0` (fetched defensively) |
| `layer3/timeseries` | L3 24h activity (MIN0_MAX) | `result.serie_0.timestamps/values` |
| `layer3/top/locations/target` | L3 targeted countries (%) | `result.top_0[]` |
| `layer3/top/locations/origin` | L3 origin countries (%) | `result.top_0[]` |
| `layer3/summary/vector` | L3 attack vectors | `result.summary_0` (fetched defensively) |
| `layer7|layer3/top/locations/target` (dateStart/dateEnd, last 3h) | Spike "now" share | `result.top_0[]` |

The parsers read real metadata (`normalization`, `aggInterval`, `lastUpdated`,
`units`) and degrade gracefully on empty/malformed responses or endpoint 404s.

## Setup & deploy

1. **Token.** Cloudflare dashboard → My Profile → API Tokens → Create Token →
   *Account* → *Radar* → **Read**. Least privilege.
2. **KV.** Workers & Pages → KV → create a namespace (e.g. `ATTACK_RADAR_HISTORY`).
3. **Project.**
   ```bash
   npm install        # dev only (wrangler)
   npm run dev        # local: wrangler pages dev public --kv HISTORY
   npm test           # node --test
   ```
4. **Bindings** (Cloudflare dashboard → Pages project → Settings → Functions):
   - KV namespace binding: variable `HISTORY` → your namespace.
   - Environment variable / secret: `RADAR_TOKEN` → your token (mark as encrypted/secret).
   Or use `wrangler.toml` (see this repo) and `wrangler pages secret put RADAR_TOKEN`.
5. **Deploy.**
   ```bash
   npm run deploy     # wrangler pages deploy public
   ```

The token is read from `env.RADAR_TOKEN` server-side only. It never appears in the
browser, the response body, headers, or git (`.dev.vars` is gitignored; gitleaks
runs in CI).

## Security

This project doubles as application-security evidence. Full detail in:
- **[docs/threat-model.md](docs/threat-model.md)** — assets, trust boundaries,
  data-flow diagram, STRIDE table.
- **[docs/security-testing.md](docs/security-testing.md)** — self-pentest with
  evidence: XSS through every API field, token leakage, cache poisoning,
  CSP/headers, supply-chain pinning, findings-and-fixes table.
- **[SECURITY.md](SECURITY.md)** — how to report vulnerabilities.

Headlines: strict CSP with no `unsafe-inline`/`unsafe-eval`, zero third-party
requests, all API data HTML-escaped, 5-min edge cache on a fixed key (no
cache-busting), vendored libs pinned by SHA-256, `npm audit` review pending, 34 unit tests.

## Known limitations

- Cloudflare Radar data is observed through Cloudflare's network — not a census
  of every attack on the internet. Country origin attribution for L3 reflects
  Cloudflare's methodology, not definitive attacker geolocation.
- `mitigation_product` and `layer3/summary/vector` were not in the captured
  fixtures; they are fetched defensively and render an empty state if absent.
- No per-IP rate limiting on the Pages free tier (roadmap: Cloudflare WAF rule).
- History begins empty on first deploy and fills one snapshot per hour (168 max).

## Roadmap

- Cloudflare WAF rate-limiting rule on `/api/*`.
- OWASP ZAP baseline scan wired into CI post-deploy.
- Per-country 3h mini-trend inside the spike list.
- Optional origin→target attack-pair view.

## License

MIT — see [LICENSE](LICENSE). Cloudflare Radar API data is © Cloudflare, licensed
**CC BY-NC 4.0**; this project is non-commercial and attributes Cloudflare in the
UI and docs.

## About the author

_Deepanshu_ — B.Tech CSE graduate focused on AI-application security, web
penetration testing, and bug bounty. This project demonstrates API integration,
secure frontend engineering, threat modelling, and self-pentesting for a
public portfolio.

- GitHub: [@deepansh39](https://github.com/deepansh39)
- _[medium:https://medium.com/@deepanshuladwal29]_

> Replace `deepansh39` throughout this file before publishing.
