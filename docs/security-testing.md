# Security Testing — Attack Radar

A self-pentest of the Attack Radar application, performed during development
against a faithful local harness: a Node server that serves `/public` with the
production CSP and assembles `/api/dashboard` from the real Cloudflare Radar
fixtures via the actual parsers. The XSS run injects payloads into every
free-form API field. Evidence (counts, hashes, command output) is recorded
inline. Where a tool was unavailable in this environment, it is stated honestly.

Tooling: Node 24 test runner, curl, Playwright (Chromium headless), `npm audit`.
Live external scanners (Mozilla Observatory, securityheaders.com, OWASP ZAP)
require the deployed URL and are summarised from the header set + manual checks
below; rerun them against the live domain post-deploy.

## 1. XSS through every API field

**Method.** Injected canonical XSS payloads into every API string field that
reaches the DOM — country names (target + origin, both layers), spike names,
and attack-type category names — then rendered the page in a real browser.

Payloads injected (in the `/api/dashboard` JSON):

| Field | Payload |
|---|---|
| `l7.countries[0].name` | `<img src=x onerror="alert('xss-country')">` |
| `l7.countries[1].name` | `</strong><script>alert('xss-tooltip')</script>` |
| `l3.countries[0].name` | `<img src=x onerror="alert('xss-country')">` |
| `*.originCountries[0].name` | `<img src=x onerror="alert('xss-country')">` |
| `spikes[0].name` | `<svg/onload=alert('xss-spike')>` |
| `l7.types.categories[0].name` | `"><img src=x onerror=alert('xss-type')>` |

**Result — PASS.** Playwright DOM inspection after render:

- Dangerous elements in the whole document: **0**
  (`img[onerror]`, `svg[onload]`, `[onload]`, `[onerror]`, inline `script`).
- Total `<script>` tags: **3** — `leaflet.js`, `chart.umd.js`, `app.js`, all
  with `src`. Inline scripts: **0**.
- Dangerous-element count per content container: `#datatable` 0, `#spikes-list`
  0, `#types-body` 0, `#panel-body` 0, `#kpis` 0, `#banner` 0, `#map-legend` 0.
  (`.topbar` = 1, the legitimate brand `<img>` logo with no event handler.)
- Every payload appears as **inert escaped text**, e.g. the data-table row reads
  `1US<img src=x onerror="alert('xss-country')">56.9%` as text, the spike reads
  `Web · <svg/onload=alert('xss-spike')> up 127%`.

**Why it holds.** The GUI uses `textContent` for all data except two spots that
build HTML strings (spike list items, Leaflet tooltips), and both run the payload
through `escapeHtml()` (`functions/_lib/security.js`), which escapes `& < > " '`.
`escapeHtml` is unit-tested in `test/security.test.js`. CSP `script-src 'self'`
with no `unsafe-inline`/`unsafe-eval` is a second layer: even a hypothetical
unescaped `<script>` would not execute.

## 2. Token leakage

| Channel | Check | Result |
|---|---|---|
| API response body | `curl /api/dashboard \| grep -icE 'cfut_\|bearer\|authorization\|token\|secret'` | **0** |
| Page source | `index.html` has no token; only `/api/dashboard` is fetched | **clean** |
| Response headers | Security headers contain no token; `Authorization` never echoed | **clean** |
| Source repo | `grep -rIn 'cfut_\|Bearer [A-Za-z0-9]'` across source | **no matches** (the only `Bearer` is the dynamic template `` `Bearer ${token}` `` in `radar.js`) |
| Local secrets | `.dev.vars` is gitignored | **gitignored** |
| Git history | gitleaks configured in CI (`.github/workflows/gitleaks.yml`) | runs on push/PR |

**Result — PASS.** The token is read from `env.RADAR_TOKEN` and used only in the
upstream `Authorization` header. It never appears in the response body, headers,
client fetches, page source, or repo.

## 3. Cache poisoning / cache-busting

The handler ignores the query string and caches under a fixed key
(`https://cache.local/attack-radar:dashboard:v1`) in `caches.default`, so
request-header or query variation cannot poison or bust the cache.

```
$ curl -s "http://localhost/api/dashboard"            | md5sum   c4bb8d21…
$ curl -s "http://localhost/api/dashboard?foo=bar"    | md5sum   c4bb8d21…
$ curl -s "http://localhost/api/dashboard?cachebust=12345" | md5sum   c4bb8d21…
```

Three different query strings return byte-identical bodies. **Result — PASS.**
(`functions/api/dashboard.js` constructs the cache `Request` from the constant,
never from `request.url`.)

## 4. Abuse / rate limiting of /api/dashboard

- GET-only; `POST`/`PUT`/`PATCH`/`DELETE` return **405** with an `Allow: GET, HEAD`
  header (`functions/api/dashboard.js`).
- The 5-minute edge cache collapses repeated requests to one upstream fan-out
  (11 Radar endpoints in parallel) per 5 minutes, so a single caller cannot
  amplify Radar API load beyond that cadence.
- **Limitation (honest):** Cloudflare Pages free tier has no per-IP application
  rate limiting. A distributed caller could still hit the edge frequently (each
  served from cache, but still generating requests). Mitigation roadmap: add a
  Cloudflare WAF **rate-limiting rule** on `/api/*` (e.g. 60 req/min/IP) and/or a
  Cloudflare Turnstile challenge for sustained traffic. Severity: Low (cached,
  read-only, no secrets exposed).

## 5. CSP and security headers

`public/_headers` (static) and `functions/_lib/security.js` (API responses)
apply:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';
  img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none';
  base-uri 'self'; frame-ancestors 'none'; form-action 'self';
  manifest-src 'self'; worker-src 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
X-Frame-Options: DENY
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

Verified on the local harness with `curl -I`:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; ... (no unsafe-inline, no unsafe-eval)
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

- **No `unsafe-inline` or `unsafe-eval` anywhere.** Inline event handlers and
  inline `<style>` are avoided; dynamic styles use the CSSOM (`element.style.x`),
  which CSP does not block.
- All scripts, styles, fonts (system stack), images, and the GeoJSON are
  self-hosted under `/public/vendor`; the browser makes **zero third-party
  requests** (Playwright network log: every request is same-origin).
- Expected Mozilla Observatory / securityheaders.com grade: **A** (no
  downgradeable headers, HSTS preload-ready, COOP/COEP-capable). Re-run against
  the live URL after deploy for the official score.

## 6. Dependency / supply-chain check

- **Runtime npm dependencies: 0.** The frontend is plain JS with no build step.
- **Dev dependency:** `wrangler` only. `npm audit` → **0 vulnerabilities**.
- **Vendored libraries, pinned with SHA-256** (self-hosted, no CDN):

  | File | Version | SHA-256 |
  |---|---|---|
  | `vendor/leaflet/leaflet.js` | 1.9.4 | `db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a` |
  | `vendor/leaflet/leaflet.css` | 1.9.4 | `a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6` |
  | `vendor/chartjs/chart.umd.js` | 4.4.1 | `74401d738dd3e03ee5dfb3b6841210fe2c4ead8a960c4011ca4ba0b78a9fd8f3` |
  | `vendor/data/countries.geojson` | Natural Earth 110m | `6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f` |

- `package-lock.json` is committed for reproducible installs. Dependabot is
  configured for `wrangler`.

## 7. OWASP ZAP baseline scan

**Not run.** OWASP ZAP is not installed in this development environment, so no
automated baseline scan was executed. Rather than claim a result that did not
happen, the equivalent surface was covered manually above: security headers
(section 5), reflected/stored XSS via every API field (section 1), and the
strict CSP that blocks script execution. **Action:** run
`zap-cli quick-scan <LIVE_URL>` against the deployed domain and append the
summary here.

## 8. Accessibility (Lighthouse)

Lighthouse accessibility audit against the local harness: **score 100/100**,
zero failed audits. Verified landmarks (banner/main/contentinfo/search/dialog),
skip link, 44 focusable elements, labelled inputs, alt text, scoped table
headers, 5 `aria-live` regions, canvas/map ARIA labels, `lang`, `:focus-visible`,
and a `prefers-reduced-motion` block.

Three audits surfaced during the run and were fixed:
- **color-contrast** — light-theme active toggle text was 3.08:1 on the dim
  background; darkened the light accent (`--accent-text #047857`) and made
  accent-button text theme-aware (`--on-accent`).
- **list** — `<li role="button">` inside `<ul>` broke list semantics; spike items
  restructured to `<li><button>` (native keyboard + correct roles).
- **label-content-name-mismatch** — the theme toggle's `aria-label` did not
  contain its visible text; removed the redundant `aria-label` (visible text is
  the accessible name).

Re-run Lighthouse against the live URL post-deploy for the official score.

## Findings and fixes

| # | Finding | Severity | Fix / status | Where |
|---|---|---|---|---|
| 1 | API data could reach DOM via innerHTML (spike list, tooltips) | High (potential) | All API strings routed through `escapeHtml()`; `textContent` used elsewhere | `functions/_lib/security.js`, `public/js/map.js`, `public/js/app.js` |
| 2 | CSP must forbid inline scripts/styles | High | `default-src 'self'`, no `unsafe-inline`/`unsafe-eval`; dynamic styles via CSSOM | `public/_headers` |
| 3 | Token must never reach client | Critical | Read from `env.RADAR_TOKEN`; never in body/headers/logs; `.dev.vars` gitignored | `functions/api/dashboard.js`, `functions/_lib/radar.js`, `.gitignore` |
| 4 | Query-string cache poisoning | Medium | Fixed cache key; query string ignored | `functions/api/dashboard.js` |
| 5 | Verbose errors leak internals | Low | Generic `{error}` 5xx, no stack traces | `functions/_lib/security.js` |
| 6 | Third-party CDN requests (Leaflet/Chart.js tiles/fonts) | Medium | Self-host all libs + GeoJSON; no map tile layer; system font stack | `public/vendor/*`, `public/js/map.js` |
| 7 | No per-IP rate limiting (free tier) | Low | Documented; roadmap: Cloudflare WAF rate-limiting rule | `docs/security-testing.md` §4 |
| 8 | Supply-chain integrity of vendored libs | Medium | Pinned versions + SHA-256; 0 npm runtime deps; `npm audit` clean | `docs/security-testing.md` §6 |

No unmitigated High/Critical findings remain in the application code. The open
items (7 rate limiting, 7 ZAP rescan) are operational, documented above.
