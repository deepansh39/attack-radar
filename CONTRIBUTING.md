# Contributing to Attack Radar

Thanks for considering a contribution! Attack Radar is a small, dependency-light
project — please keep changes in that spirit.

## Getting started

```bash
git clone <repo>
cd attack-radar
npm install        # dev dependency: wrangler
npm run dev        # local server at http://localhost:8787
npm test           # node --test test/*.test.js
npm run lint       # node --check on all JS
```

You do **not** need a Cloudflare Radar token to develop or run tests. The parsers
are pure functions tested against saved fixtures in `test/fixtures/`. For a live
local data check, add a `.dev.vars` file with `RADAR_TOKEN=...` (this file is
gitignored — never commit it).

## Project layout

```
public/            static frontend (plain JS, no build)
  css/ js/ vendor/  app, styles, self-hosted libs + GeoJSON
  _headers          CSP + security headers
functions/
  _lib/             radar.js (parsers+fetch), spikes.js, history.js, owasp.js, security.js
  api/dashboard.js  the single GET endpoint
test/               fixture-based unit tests (Node test runner)
docs/               threat model + security testing
```

## Before you open a PR

1. **Tests and lint pass:** `npm test && npm run lint`.
2. **No new third-party requests.** If you add a library, vendor it under
   `public/vendor` with a pinned version and record its SHA-256 in
   `docs/security-testing.md`. Do not load anything from a CDN.
3. **Keep CSP strict.** No `unsafe-inline`/`unsafe-eval`, no inline event
   handlers, no inline `style=` attributes. Use `textContent` or `escapeHtml()`
   for any API-derived string that must become HTML.
4. **No secrets.** Never commit a token. `.dev.vars` stays gitignored.
5. **Conventional commits:** `feat:`, `fix:`, `docs:`, `test:`, `ci:`,
   `refactor:`, `chore:`.

## Security issues

Do **not** open a public issue for security problems — see [SECURITY.md](SECURITY.md).

## Code style

- ESM (`type: "module"`). Pure functions for anything testable.
- Sentence-case labels, plain language in the UI.
- Minimal comments — only where the logic is non-obvious.
