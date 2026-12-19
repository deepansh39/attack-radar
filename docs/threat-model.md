# Threat Model — Attack Radar

Attack Radar is a static frontend (`/public`) plus one Cloudflare Pages Function
(`/api/dashboard`) that proxies the Cloudflare Radar API. There are no user
accounts, no database of user data, and no inbound data submission. This
document records the assets, trust boundaries, data flow, and a STRIDE analysis.

## Assets

| Asset | Sensitivity | Where |
|---|---|---|
| Cloudflare Radar API token (`RADAR_TOKEN`) | **Critical** — read-only Radar token; abuse could exhaust quota or read attack stats | Pages secret; server-side only |
| Aggregated attack statistics (country shares, attack-type %) | Low — public aggregate data from Cloudflare Radar | Radar API → response → KV history |
| KV history (`HISTORY` namespace, key `hist`) | Low — 168 hourly snapshots of top-25 country shares | Cloudflare KV, server-side only |
| Dashboard integrity (no XSS / injection) | Medium — defacement or script injection would harm trust | Browser DOM |
| Site availability | Low — free-tier static site | Cloudflare Pages edge |

No personally identifiable information is collected, stored, or transmitted.
There is no login, no cookies, and no analytics.

## Trust boundaries

1. **Cloudflare Radar API (external, trusted data source) ⇄ Pages Function (server).**
   The function holds the token and is the only thing that talks to Radar.
2. **Pages Function ⇄ Browser (untrusted client).** All JSON returned to the
   browser is treated as untrusted for rendering. The browser cannot reach the
   token or KV directly.
3. **Browser ⇄ User.** The user can edit the URL, localStorage (theme, "seen"
   flag), and DevTools. None of this is trusted by the server — the server
   ignores the query string entirely.
4. **KV ⇄ Function.** KV is reachable only from the function (server-side binding).

## Data-flow diagram

```mermaid
flowchart LR
  U([User browser]) -- "GET /api/dashboard" --> F["Pages Function<br/>api/dashboard.js"]
  F -- "Bearer token (server only)" --> R[(Cloudflare Radar API)]
  F -- read/write snapshots --> KV[(KV: HISTORY)]
  R --> F
  F -- "JSON {l7,l3,spikes,history}<br/>+ security headers" --> U
  U -- "escape + render" --> V["DOM: map, charts, table"]
  V -- "all third-party libs self-hosted under /vendor" --> V
```

No path exists for the token to reach the browser: the function reads it from
`env.RADAR_TOKEN`, uses it only in the upstream `Authorization` header, and
never includes it in the response body, headers, or logs.

## STRIDE

| Threat class | Component | Scenario | Mitigation |
|---|---|---|---|
| **S**poofing | Radar API | Attacker impersonates Radar upstream | TLS to `api.cloudflare.com`; token verified server-side; only the function calls Radar |
| **S**poofing | Function | User sends a forged request to extract data | GET-only endpoint; no user identity required/used; no auth state to spoof |
| **T**ampering | API response in browser | Malicious Radar data (or MITM) alters the page | TLS; every API string is HTML-escaped / `textContent` before rendering (see security-testing.md XSS section) |
| **T**ampering | Cache | Cache poisoning via query-string or header variation | Fixed cache key; query string ignored; `Vary` not needed because the response is identical regardless of request headers |
| **R**epudiation | — | N/A — no user actions are logged or attributed; nothing to repudiate | Out of scope |
| **I**nfo disclosure | Token | Token leaks to browser/logs/git | Token never in response body/headers; not logged; `.dev.vars` gitignored; no hardcoded token in repo (grep verified); gitleaks in CI |
| **I**nfo disclosure | Error details | Stack trace leaks internals | Errors return generic `{error}` with 5xx, no stack traces (`security.js errorResponse`) |
| **D**enial of service | `/api/dashboard` | Caller hammers the endpoint | 5-minute edge cache (`caches.default`) collapses repeated requests to one upstream fan-out per 5 min; GET-only; 405 otherwise. Per-IP rate limiting is a documented limitation/roadmap (Cloudflare WAF rate-limiting rules) |
| **E**levation of privilege | Function / KV | User reaches KV or token from the browser | KV and `env.RADAR_TOKEN` are server-side bindings, not exposed to client scripts; CSP `connect-src 'self'` blocks exfiltration to attacker origins |

## Out of scope

- The Cloudflare Radar API and Cloudflare's infrastructure (platform-owned).
- The user's device, browser extensions, local network, and DNS.
- Attacks that require an authenticated victim session (there are none).
- Availability guarantees beyond Cloudflare's free-tier best-effort.
- Integrity of third-party libraries beyond pinning and self-hosting (see
  `docs/security-testing.md` supply-chain section).

## Assumptions

- Cloudflare Pages correctly enforces `public/_headers` and function secrets.
- The Radar API token has least privilege (Account > Radar > Read only).
- The browser implements CSP and same-origin policy correctly.
