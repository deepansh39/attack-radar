## Summary
<!-- What does this PR change and why? -->

## Checklist
- [ ] `npm test` and `npm run lint` pass
- [ ] No new third-party requests (any new lib is vendored under `public/vendor` with a pinned version + SHA-256 recorded in `docs/security-testing.md`)
- [ ] CSP stays strict (no `unsafe-inline`/`unsafe-eval`, no inline handlers/styles; API strings use `textContent` or `escapeHtml`)
- [ ] No secrets or tokens committed
- [ ] Conventional commit messages used

## Security impact
<!-- If this touches auth, the API, headers, or rendering of API data, explain what was checked. None → say "None". -->
