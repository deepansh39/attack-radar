# Security Policy

## Reporting a vulnerability

If you believe you have found a security vulnerability in **Attack Radar**,
please report it responsibly. Do **not** open a public GitHub issue.

- **Email:** security@<your-domain> _(replace with your real contact before publishing)_
- **PGP:** _(add a key fingerprint if you publish one)_
- **Preferred format:** a concise description, steps to reproduce, and the impact.
  Screenshots or HTTP traces are welcome.

## Scope

In scope:

- The Attack Radar frontend (`/public`) and the `/api/dashboard` Pages Function.
- The static security headers, CSP, and client-side rendering.
- Anything that lets an attacker read the `RADAR_TOKEN`, inject scripts into the
  page, poison the cache, or degrade the service for others.

Out of scope:

- The Cloudflare Radar API and Cloudflare's platform (report those to Cloudflare).
- Vulnerabilities in third-party libraries already disclosed upstream — report
  them to the upstream maintainer; we will update the pinned vendored copy.
- Findings from automated scanners that cannot be reproduced manually.
- Social engineering, physical attacks, or denial of service via volumetric
  network floods against Cloudflare's edge.

## Safe harbour

Attack Radar is a non-commercial, public portfolio project. Good-faith security
research that follows this policy and does not harm the service or other users
is welcome and will not be pursued legally. Specifically:

- Test only against your own deployment or the public demo URL.
- Do not access or modify other users' data (there are no user accounts or
  user data stores, but do not attempt to enumerate or read KV).
- Do not attempt to extract the `RADAR_TOKEN` from the server (report the class
  of issue with a proof that does not require exfiltrating the secret).
- Stop and report immediately if you encounter live credentials or token
  leakage; do not store or redistribute them.
- Avoid degraded availability for other users (rate-limit your own requests).

## Response time

- **Acknowledgement:** within 72 hours.
- **Initial assessment:** within 7 days.
- **Fix or mitigation:** depends on severity; Critical/High targeted for the
  next release, Low/Informational batched.
- You will be credited in the release notes / commit unless you prefer otherwise.

## Disclosure

Please allow a reasonable window for a fix before any public disclosure. We will
coordinate a publication date with you. Coordinated disclosure is preferred over
full immediate disclosure.
